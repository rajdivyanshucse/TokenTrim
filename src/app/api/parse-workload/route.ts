import { NextRequest, NextResponse } from "next/server";
import {
  intakeSchema,
  MAX_INTAKE_INPUT_LENGTH,
  parseWorkloadRequestSchema,
  WORKLOAD_INTAKE_SYSTEM_PROMPT,
} from "@/lib/intakeSchema";

export const maxDuration = 30;

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT_MAX_REQUESTS = 10;
const DEFAULT_DAILY_SPEND_CAP_USD = 5.0;
const REQUEST_TIMEOUT_MS = 20_000;

// Conservative pricing per 1M tokens for the intake parser models
const INTAKE_MODEL_RATES = {
  "gpt-4o-mini": { inputPer1M: 0.15, outputPer1M: 0.6 },
  "gemini-flash-lite-latest": { inputPer1M: 0.1, outputPer1M: 0.4 },
  "gemini-flash-latest": { inputPer1M: 0.3, outputPer1M: 2.5 },
} as const;

type GeminiIntakeModel = "gemini-flash-lite-latest" | "gemini-flash-latest";
const TRANSIENT_RETRY_DELAY_MS = 800;

// Conservative pre-flight estimate (~1,200 system+user input tokens, ~500 output tokens)
const ESTIMATED_MAX_CALL_COST_USD = 0.002;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

interface DailySpendTracker {
  utcDate: string;
  spendUsd: number;
}

interface GlobalIntakeState {
  ipBuckets: Map<string, RateLimitBucket>;
  dailySpend: DailySpendTracker;
}

const globalForIntake = globalThis as typeof globalThis & {
  __tokentrimIntakeState?: GlobalIntakeState;
};

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getIntakeState(): GlobalIntakeState {
  if (!globalForIntake.__tokentrimIntakeState) {
    globalForIntake.__tokentrimIntakeState = {
      ipBuckets: new Map(),
      dailySpend: { utcDate: getUtcDateKey(), spendUsd: 0 },
    };
  }
  const state = globalForIntake.__tokentrimIntakeState;
  const today = getUtcDateKey();
  if (state.dailySpend.utcDate !== today) {
    state.dailySpend = { utcDate: today, spendUsd: 0 };
  }
  return state;
}

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

function getDailySpendCapUsd(): number {
  const raw = process.env.DAILY_AI_SPEND_CAP_USD;
  if (!raw) return DEFAULT_DAILY_SPEND_CAP_USD;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_DAILY_SPEND_CAP_USD;
}

function sanitizeErrorDetails(raw: string): string {
  return raw
    .replace(/([?&]key=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1[REDACTED]")
    .slice(0, 600);
}

function fallbackJson(
  error: string,
  status: number,
  headers?: Record<string, string>,
  details?: string
) {
  return NextResponse.json(
    {
      ok: false,
      fallbackToManual: true,
      error,
      ...(details ? { details: sanitizeErrorDetails(details) } : {}),
    },
    { status, headers }
  );
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

interface LlmCallResult {
  content: string;
  costUsd: number;
  modelUsed: string;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAiIntake(
  apiKey: string,
  userInput: string
): Promise<LlmCallResult> {
  const model = process.env.OPENAI_INTAKE_MODEL?.trim() || "gpt-4o-mini";
  const response = await fetchWithTimeout(
    "https://api.openai.com/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 900,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: WORKLOAD_INTAKE_SYSTEM_PROMPT },
          { role: "user", content: userInput },
        ],
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error("OpenAI API error:", response.status, errorText);
    throw new Error(
      `OpenAI API responded with status ${response.status}: ${errorText}`
    );
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI API returned an empty completion.");
  }

  const promptTokens =
    payload.usage?.prompt_tokens ??
    Math.ceil((WORKLOAD_INTAKE_SYSTEM_PROMPT.length + userInput.length) / 4);
  const completionTokens =
    payload.usage?.completion_tokens ?? Math.ceil(content.length / 4);
  const rates = INTAKE_MODEL_RATES["gpt-4o-mini"];
  const costUsd =
    (promptTokens * rates.inputPer1M + completionTokens * rates.outputPer1M) /
    1_000_000;

  return { content, costUsd, modelUsed: model };
}

async function invokeGeminiModel(
  apiKey: string,
  userInput: string,
  model: GeminiIntakeModel
): Promise<
  | { ok: true; result: LlmCallResult }
  | { ok: false; status: number; errorText: string }
> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: WORKLOAD_INTAKE_SYSTEM_PROMPT }],
      },
      contents: [{ role: "user", parts: [{ text: userInput }] }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    return { ok: false, status: response.status, errorText };
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
    };
  };

  const content = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) {
    throw new Error(`Gemini API (${model}) returned an empty response.`);
  }

  const promptTokens =
    payload.usageMetadata?.promptTokenCount ??
    Math.ceil((WORKLOAD_INTAKE_SYSTEM_PROMPT.length + userInput.length) / 4);
  const completionTokens =
    payload.usageMetadata?.candidatesTokenCount ?? Math.ceil(content.length / 4);
  const rates = INTAKE_MODEL_RATES[model];
  const costUsd =
    (promptTokens * rates.inputPer1M + completionTokens * rates.outputPer1M) /
    1_000_000;

  return { ok: true, result: { content, costUsd, modelUsed: model } };
}

async function callGeminiIntake(
  apiKey: string,
  userInput: string
): Promise<LlmCallResult> {
  const primary = await invokeGeminiModel(
    apiKey,
    userInput,
    "gemini-flash-lite-latest"
  );
  if (primary.ok) {
    return primary.result;
  }

  if (primary.status === 503 || primary.status === 429) {
    console.warn(
      `Gemini primary model returned ${primary.status}; waiting ${TRANSIENT_RETRY_DELAY_MS}ms and retrying with gemini-flash-latest.`
    );
    await new Promise((resolve) =>
      setTimeout(resolve, TRANSIENT_RETRY_DELAY_MS)
    );

    const fallback = await invokeGeminiModel(
      apiKey,
      userInput,
      "gemini-flash-latest"
    );
    if (fallback.ok) {
      return fallback.result;
    }

    console.error(
      "Gemini API error (fallback):",
      fallback.status,
      fallback.errorText
    );
    throw new Error(
      `Gemini API responded with status ${fallback.status}: ${fallback.errorText}`
    );
  }

  console.error("Gemini API error:", primary.status, primary.errorText);
  throw new Error(
    `Gemini API responded with status ${primary.status}: ${primary.errorText}`
  );
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return fallbackJson(
      "Invalid JSON request body. Please use the manual workload form below.",
      400
    );
  }

  const bodyCheck = parseWorkloadRequestSchema.safeParse(rawBody);
  if (!bodyCheck.success) {
    const firstIssue = bodyCheck.error.issues[0]?.message;
    return fallbackJson(
      firstIssue ||
        `Workload description must be 1–${MAX_INTAKE_INPUT_LENGTH} characters.`,
      400
    );
  }

  const userInput = bodyCheck.data.input;
  const state = getIntakeState();
  const now = Date.now();

  // Prune expired IP buckets opportunistically to keep memory bounded
  for (const [ip, bucket] of state.ipBuckets.entries()) {
    if (bucket.resetAt <= now) {
      state.ipBuckets.delete(ip);
    }
  }

  // 1. In-memory IP rate limiting (10 requests / hour per IP)
  const clientIp = getClientIp(request);
  const existingBucket = state.ipBuckets.get(clientIp);
  if (existingBucket && existingBucket.resetAt > now) {
    if (existingBucket.count >= RATE_LIMIT_MAX_REQUESTS) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((existingBucket.resetAt - now) / 1000)
      );
      return fallbackJson(
        "AI intake rate limit reached (10 requests/hour). Please fill in or edit the manual workload form below.",
        429,
        { "Retry-After": String(retryAfterSec) }
      );
    }
    existingBucket.count += 1;
  } else {
    state.ipBuckets.set(clientIp, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
  }

  // 2. Daily spend cap check ($5/day default)
  const spendCapUsd = getDailySpendCapUsd();
  if (state.dailySpend.spendUsd + ESTIMATED_MAX_CALL_COST_USD > spendCapUsd) {
    return fallbackJson(
      `Daily AI intake budget cap ($${spendCapUsd.toFixed(2)}/day) reached. Please enter your workload manually below.`,
      429
    );
  }

  // 3. Server-side provider key check
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!openAiKey && !geminiKey) {
    return fallbackJson(
      "AI intake is currently unconfigured (missing server API key). Please use the manual workload form below.",
      503
    );
  }

  // 4. Call fast/cheap LLM with strict timeout and fallback handling
  let llmResult: LlmCallResult;
  try {
    llmResult = openAiKey
      ? await callOpenAiIntake(openAiKey, userInput)
      : await callGeminiIntake(geminiKey!, userInput);
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    const details = error instanceof Error ? error.message : String(error);
    return fallbackJson(
      isTimeout
        ? "AI intake timed out. Please enter or adjust your workload lines manually below."
        : "AI intake service is temporarily unavailable. Please use the manual workload form below.",
      isTimeout ? 504 : 502,
      undefined,
      details
    );
  }

  // Record estimated spend for the day
  state.dailySpend.spendUsd += llmResult.costUsd;

  // 5. Parse & validate strictly with intakeSchema
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonFences(llmResult.content));
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    return fallbackJson(
      "AI intake returned unreadable JSON. Please enter your workload manually below.",
      422,
      undefined,
      details
    );
  }

  const validation = intakeSchema.safeParse(parsedJson);
  if (!validation.success) {
    const details = validation.error.issues
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");
    return fallbackJson(
      "AI intake output did not match the workload schema. Please review or enter fields manually below.",
      422,
      undefined,
      details
    );
  }

  return NextResponse.json({
    ok: true,
    modelUsed: llmResult.modelUsed,
    data: validation.data,
  });
}

# TokenTrim — AI Workload Intake Prompt & Schema Documentation

This document records the exact system prompt, strict Zod validation schema, structural design rationale, and a real parsing edge case resolved in TokenTrim's `/api/parse-workload` intake pipeline ([`src/lib/intakeSchema.ts`](src/lib/intakeSchema.ts) and [`src/app/api/parse-workload/route.ts`](src/app/api/parse-workload/route.ts)).

---

## 1. Exact System Prompt

Defined as `WORKLOAD_INTAKE_SYSTEM_PROMPT` in [`src/lib/intakeSchema.ts`](src/lib/intakeSchema.ts):

```text
You are TokenTrim's structured workload parser. Convert the user's plain-English description of their LLM API usage into a single valid JSON object matching this exact schema — return ONLY raw JSON with no markdown fences or extra keys.

Schema:
{
  "workloads": [
    {
      "id": "line-1",
      "provider": "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "groq",
      "modelId": "<exact catalog modelId>",
      "monthlyRequests": <integer >= 1>,
      "avgInputTokens": <integer >= 1>,
      "avgOutputTokens": <integer >= 0>,
      "taskType": "chat" | "classification" | "summarisation" | "code" | "rag" | "agentic",
      "qualityRequirement": "frontier" | "good-enough" | "cheapest",
      "repeatedPrefixShare": <number 0.0 to 1.0>,
      "batchEligibleShare": <number 0.0 to 1.0>
    }
  ],
  "inferredFields": [
    { "lineId": "line-1", "field": "<one of the 9 editable fields below>" }
  ]
}

Editable field names allowed in inferredFields:
"provider", "modelId", "monthlyRequests", "avgInputTokens", "avgOutputTokens", "taskType", "qualityRequirement", "repeatedPrefixShare", "batchEligibleShare"

Supported provider + modelId pairs (you MUST pick exclusively from this list; map legacy names like GPT-4o -> gpt-5, Claude 3.5/3.7 Sonnet -> claude-sonnet-5-5, Claude Opus -> claude-opus-5-5, Gemini Pro -> gemini-2.5-pro, and record "modelId" in inferredFields whenever mapped or guessed):
- provider: "openai", modelId: "gpt-5" (GPT-5, flagship)
- provider: "openai", modelId: "gpt-5-mini" (GPT-5 mini, mid-tier)
- provider: "openai", modelId: "gpt-5-nano" (GPT-5 nano, small)
- provider: "anthropic", modelId: "claude-opus-5-5" (Claude Opus 5.5, flagship)
- provider: "anthropic", modelId: "claude-sonnet-5-5" (Claude Sonnet 5.5, mid-tier)
- provider: "anthropic", modelId: "claude-haiku-5-5" (Claude Haiku 5.5, small)
- provider: "google", modelId: "gemini-2.5-pro" (Gemini 2.5 Pro, flagship)
- provider: "google", modelId: "gemini-2.5-flash" (Gemini 2.5 Flash, mid-tier)
- provider: "google", modelId: "gemini-2.5-flash-lite" (Gemini 2.5 Flash-Lite, small)
- provider: "mistral", modelId: "mistral-large-latest" (Mistral Large 4, flagship)
- provider: "mistral", modelId: "mistral-small-latest" (Mistral Small 4, mid-tier)
- provider: "mistral", modelId: "ministral-3b-2512" (Ministral 3 3B, small)
- provider: "deepseek", modelId: "deepseek-v4-pro" (DeepSeek V4 Pro, flagship)
- provider: "deepseek", modelId: "deepseek-flash" (DeepSeek V4.1 Flash, mid-tier)
- provider: "deepseek", modelId: "deepseek-chat" (DeepSeek V3.2 (Legacy), small)
- provider: "groq", modelId: "llama-3.3-70b-versatile" (Llama 3.3 70B Versatile, flagship)
- provider: "groq", modelId: "meta-llama/llama-4-scout-17b-16e-instruct" (Llama 4 Scout 17B 16E, mid-tier)
- provider: "groq", modelId: "llama-3.1-8b-instant" (Llama 3.1 8B Instant, small)

Strict Rules:
1. Extract separate workload lines if the user describes multiple distinct features or models (id: "line-1", "line-2", ...).
2. repeatedPrefixShare and batchEligibleShare MUST be decimal fractions between 0.0 and 1.0 (e.g., 60% -> 0.6, never 60).
3. Whenever a field is NOT explicitly stated by the user (or when a legacy model name is mapped to a catalog modelId), choose a realistic conservative default AND add { "lineId": "<id>", "field": "<field>" } to inferredFields.
4. Reasonable defaults when omitted: avgInputTokens=1000, avgOutputTokens=300, qualityRequirement="good-enough", repeatedPrefixShare=0, batchEligibleShare=0.
5. Never invent extra JSON keys or return prose outside the JSON object.
```

---

## 2. Exact Zod Schema (`src/lib/intakeSchema.ts`)

```ts
export const workloadLineSchema = z
  .strictObject({
    id: z.string().trim().min(1).max(64),
    provider: z.enum(PROVIDER_IDS),
    modelId: z.string().trim().min(1).max(100),
    monthlyRequests: z.number().finite().int().min(1).max(1_000_000_000),
    avgInputTokens: z.number().finite().int().min(1).max(2_000_000),
    avgOutputTokens: z.number().finite().int().min(0).max(500_000),
    taskType: z.enum(TASK_TYPES),
    qualityRequirement: z.enum(QUALITY_REQUIREMENTS),
    repeatedPrefixShare: z.number().finite().min(0).max(1),
    batchEligibleShare: z.number().finite().min(0).max(1),
  })
  .superRefine((line, ctx) => {
    const model = getModelById(line.modelId);
    if (!model) {
      ctx.addIssue({
        code: "custom",
        path: ["modelId"],
        message: `Unknown modelId "${line.modelId}". Must match one of the supported catalog models.`,
      });
      return;
    }
    if (model.provider !== line.provider) {
      ctx.addIssue({
        code: "custom",
        path: ["modelId"],
        message: `Model "${line.modelId}" belongs to provider "${model.provider}", not "${line.provider}".`,
      });
    }
  });

export const inferredFieldEntrySchema = z.strictObject({
  lineId: z.string().trim().min(1).max(64),
  field: z.enum(WORKLOAD_LINE_FIELDS),
});

export const parsedWorkloadResponseSchema = z
  .strictObject({
    workloads: z.array(workloadLineSchema).min(1).max(20),
    inferredFields: z.array(inferredFieldEntrySchema),
  })
  .superRefine((data, ctx) => {
    const validLineIds = new Set(data.workloads.map((w) => w.id));
    data.inferredFields.forEach((entry, index) => {
      if (!validLineIds.has(entry.lineId)) {
        ctx.addIssue({
          code: "custom",
          path: ["inferredFields", index, "lineId"],
          message: `inferredFields entry references unknown lineId "${entry.lineId}".`,
        });
      }
    });
  });
```

---

## 3. Why the Prompt Is Structured This Way

1. **Dynamic Catalog Grounding (`CATALOG_PROMPT_LIST`):** Generating the supported `(provider, modelId)` pairs directly from `LLM_MODELS` guarantees the intake prompt can never drift out of sync with [`src/data/models.ts`](src/data/models.ts) or [`src/lib/costEngine.ts`](src/lib/costEngine.ts).
2. **Explicit `inferredFields` Audit Trail:** Plain-English descriptions almost always omit token averages, quality requirements, or caching shares. Requiring `{ lineId, field }` entries lets [`WorkloadForm.tsx`](src/components/WorkloadForm.tsx) badge every guessed field with an **"Inferred"** pill so engineers never mistake an LLM guess for ground truth.
3. **Deterministic Defaults + `temperature: 0` + JSON Mode:** Fixing `temperature: 0` and providing concrete defaults (`avgInputTokens=1000`, `avgOutputTokens=300`, `qualityRequirement="good-enough"`) keeps parses consistent and low-latency on cheap intake models (`gpt-4o-mini` / `gemini-2.5-flash`).
4. **Strict `.strictObject()` + `.superRefine()` Gate:** The calculation engine remains 100% deterministic; the LLM is strictly an untrusted translator at the edge, and any malformed output cleanly falls back to manual entry via `intakeSchema.safeParse()`.

---

## 4. Edge Case That Broke an Earlier Attempt & Fix

### Breaking Input
> `"We run 500k monthly support chats on GPT-4o with 60% repeated system prompts and 30% async batch."`

### What Broke
1. **Unmapped legacy model ID:** Without an inline catalog list and explicit alias instructions, the intake model emitted `"modelId": "gpt-4o"`, which was missing from TokenTrim's 18-model catalog (`gpt-5` / `gpt-5-mini` / `gpt-5-nano`), causing `optimizeWorkloadLine` to throw an unknown-model error.
2. **Percentage vs. decimal fraction mismatch:** When the user wrote `"60% repeated system prompts"` and `"30% async batch"`, the model emitted `"repeatedPrefixShare": 60` and `"batchEligibleShare": 30` instead of `0.6` and `0.3` (even though `WorkloadLine` expects `0.0–1.0` fractions).

### How We Fixed It
1. **Prompt-level fix:** Embedded the exact 18 `provider` + `modelId` pairs directly in `WORKLOAD_INTAKE_SYSTEM_PROMPT` with explicit alias rules (`GPT-4o -> gpt-5`, flagging `"modelId"` in `inferredFields`), and added an explicit numeric scale rule (`60% -> 0.6, never 60`).
2. **Schema-level fix:** Added `.min(0).max(1)` bounds on `repeatedPrefixShare` and `batchEligibleShare`, plus `.superRefine()` verification that `getModelById(line.modelId)` exists and matches `line.provider`, backed by regression tests in [`tests/intakeSchema.test.ts`](tests/intakeSchema.test.ts).

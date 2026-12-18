import { z } from "zod";
import { getModelById, LLM_MODELS } from "@/data/models";
import {
  PROVIDER_IDS,
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
  type WorkloadLine,
} from "@/types/workload";

export const MAX_INTAKE_INPUT_LENGTH = 1000;

export const WORKLOAD_LINE_FIELDS = [
  "provider",
  "modelId",
  "monthlyRequests",
  "avgInputTokens",
  "avgOutputTokens",
  "taskType",
  "qualityRequirement",
  "repeatedPrefixShare",
  "batchEligibleShare",
] as const;

export type WorkloadLineField = (typeof WORKLOAD_LINE_FIELDS)[number];

export const parseWorkloadRequestSchema = z.strictObject({
  input: z
    .string()
    .trim()
    .min(1, "Please describe your LLM workload before parsing.")
    .max(
      MAX_INTAKE_INPUT_LENGTH,
      `Description must be ${MAX_INTAKE_INPUT_LENGTH} characters or fewer.`
    ),
});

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

export type InferredFieldEntry = z.infer<typeof inferredFieldEntrySchema>;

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

/** Alias matching the API route and test specification. */
export const intakeSchema = parsedWorkloadResponseSchema;

export type ParsedWorkloadResponse = {
  workloads: WorkloadLine[];
  inferredFields: InferredFieldEntry[];
};

const CATALOG_PROMPT_LIST = LLM_MODELS.map(
  (m) => `- provider: "${m.provider}", modelId: "${m.id}" (${m.name}, ${m.tier})`
).join("\n");

/**
 * Exact system prompt sent to the intake LLM to convert plain-English workload
 * descriptions into strict ParsedWorkloadResponse JSON.
 */
export const WORKLOAD_INTAKE_SYSTEM_PROMPT = `You are TokenTrim's structured workload parser. Convert the user's plain-English description of their LLM API usage into a single valid JSON object matching this exact schema — return ONLY raw JSON with no markdown fences or extra keys.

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
${CATALOG_PROMPT_LIST}

Strict Rules:
1. Extract separate workload lines if the user describes multiple distinct features or models (id: "line-1", "line-2", ...).
2. repeatedPrefixShare and batchEligibleShare MUST be decimal fractions between 0.0 and 1.0 (e.g., 60% -> 0.6, never 60).
3. Whenever a field is NOT explicitly stated by the user (or when a legacy model name is mapped to a catalog modelId), choose a realistic conservative default AND add { "lineId": "<id>", "field": "<field>" } to inferredFields.
4. Reasonable defaults when omitted: avgInputTokens=1000, avgOutputTokens=300, qualityRequirement="good-enough", repeatedPrefixShare=0, batchEligibleShare=0.
5. Never invent extra JSON keys or return prose outside the JSON object.`;

import type { LLMModel, ProviderId } from "@/types/workload";

/**
 * Curated 18-model pricing and quality dataset (flagship, mid-tier, and small
 * for each of the 6 supported providers), verified against published provider
 * pricing pages on 2026-12-16. See PRICING_SOURCES.md and MODEL_TIERS.md.
 */
export const LLM_MODELS: readonly LLMModel[] = [
  // =========================================================================
  // OpenAI
  // =========================================================================
  {
    id: "gpt-5",
    name: "GPT-5",
    provider: "openai",
    tier: "flagship",
    inputPricePer1M: 1.25,
    outputPricePer1M: 10.0,
    cacheWritePer1M: 1.25,
    cacheReadPer1M: 0.125,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 10,
      classification: 10,
      summarisation: 10,
      code: 10,
      rag: 10,
      agentic: 10,
    },
  },
  {
    id: "gpt-5-mini",
    name: "GPT-5 mini",
    provider: "openai",
    tier: "mid-tier",
    inputPricePer1M: 0.25,
    outputPricePer1M: 2.0,
    cacheWritePer1M: 0.25,
    cacheReadPer1M: 0.025,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 8,
      classification: 9,
      summarisation: 8,
      code: 8,
      rag: 8,
      agentic: 8,
    },
  },
  {
    id: "gpt-5-nano",
    name: "GPT-5 nano",
    provider: "openai",
    tier: "small",
    inputPricePer1M: 0.05,
    outputPricePer1M: 0.4,
    cacheWritePer1M: 0.05,
    cacheReadPer1M: 0.005,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 6,
      classification: 8,
      summarisation: 7,
      code: 6,
      rag: 6,
      agentic: 5,
    },
  },

  // =========================================================================
  // Anthropic
  // =========================================================================
  {
    id: "claude-opus-5-5",
    name: "Claude Opus 5.5",
    provider: "anthropic",
    tier: "flagship",
    inputPricePer1M: 4.0,
    outputPricePer1M: 20.0,
    cacheWritePer1M: 5.0,
    cacheReadPer1M: 0.2,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 10,
      classification: 10,
      summarisation: 10,
      code: 10,
      rag: 10,
      agentic: 10,
    },
  },
  {
    id: "claude-sonnet-5-5",
    name: "Claude Sonnet 5.5",
    provider: "anthropic",
    tier: "mid-tier",
    inputPricePer1M: 2.0,
    outputPricePer1M: 10.0,
    cacheWritePer1M: 2.5,
    cacheReadPer1M: 0.1,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 9,
      classification: 9,
      summarisation: 9,
      code: 9,
      rag: 9,
      agentic: 9,
    },
  },
  {
    id: "claude-haiku-5-5",
    name: "Claude Haiku 5.5",
    provider: "anthropic",
    tier: "small",
    inputPricePer1M: 0.1,
    outputPricePer1M: 0.5,
    cacheWritePer1M: 0.125,
    cacheReadPer1M: 0.01,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 7,
      classification: 8,
      summarisation: 8,
      code: 7,
      rag: 7,
      agentic: 6,
    },
  },

  // =========================================================================
  // Google Gemini
  // =========================================================================
  {
    id: "gemini-2.5-pro",
    name: "Gemini 2.5 Pro",
    provider: "google",
    tier: "flagship",
    inputPricePer1M: 1.25,
    outputPricePer1M: 10.0,
    cacheWritePer1M: 1.25,
    cacheReadPer1M: 0.125,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 9,
      classification: 9,
      summarisation: 9,
      code: 9,
      rag: 10,
      agentic: 9,
    },
  },
  {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    provider: "google",
    tier: "mid-tier",
    inputPricePer1M: 0.3,
    outputPricePer1M: 2.5,
    cacheWritePer1M: 0.3,
    cacheReadPer1M: 0.03,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 8,
      classification: 9,
      summarisation: 8,
      code: 7,
      rag: 8,
      agentic: 7,
    },
  },
  {
    id: "gemini-2.5-flash-lite",
    name: "Gemini 2.5 Flash-Lite",
    provider: "google",
    tier: "small",
    inputPricePer1M: 0.1,
    outputPricePer1M: 0.4,
    cacheWritePer1M: 0.1,
    cacheReadPer1M: 0.01,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 6,
      classification: 8,
      summarisation: 7,
      code: 6,
      rag: 6,
      agentic: 5,
    },
  },

  // =========================================================================
  // Mistral
  // =========================================================================
  {
    id: "mistral-large-latest",
    name: "Mistral Large 4",
    provider: "mistral",
    tier: "flagship",
    inputPricePer1M: 0.7,
    outputPricePer1M: 2.1,
    cacheWritePer1M: 0.7,
    cacheReadPer1M: 0.07,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 9,
      classification: 9,
      summarisation: 9,
      code: 8,
      rag: 9,
      agentic: 8,
    },
  },
  {
    id: "mistral-small-latest",
    name: "Mistral Small 4",
    provider: "mistral",
    tier: "mid-tier",
    inputPricePer1M: 0.15,
    outputPricePer1M: 0.6,
    cacheWritePer1M: null,
    cacheReadPer1M: null,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 7,
      classification: 8,
      summarisation: 8,
      code: 7,
      rag: 7,
      agentic: 6,
    },
  },
  {
    id: "ministral-3b-2512",
    name: "Ministral 3 3B",
    provider: "mistral",
    tier: "small",
    inputPricePer1M: 0.1,
    outputPricePer1M: 0.1,
    cacheWritePer1M: null,
    cacheReadPer1M: null,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 5,
      classification: 7,
      summarisation: 6,
      code: 4,
      rag: 5,
      agentic: 3,
    },
  },

  // =========================================================================
  // DeepSeek
  // =========================================================================
  {
    id: "deepseek-v4-pro",
    name: "DeepSeek V4 Pro",
    provider: "deepseek",
    tier: "flagship",
    inputPricePer1M: 1.32,
    outputPricePer1M: 3.96,
    cacheWritePer1M: 1.32,
    cacheReadPer1M: 0.044,
    batchDiscountPercent: 0,
    qualityScores: {
      chat: 9,
      classification: 9,
      summarisation: 9,
      code: 9,
      rag: 9,
      agentic: 9,
    },
  },
  {
    id: "deepseek-flash",
    name: "DeepSeek V4.1 Flash",
    provider: "deepseek",
    tier: "mid-tier",
    inputPricePer1M: 0.3,
    outputPricePer1M: 1.2,
    cacheWritePer1M: 0.3,
    cacheReadPer1M: 0.006,
    batchDiscountPercent: 0,
    qualityScores: {
      chat: 8,
      classification: 9,
      summarisation: 8,
      code: 8,
      rag: 8,
      agentic: 8,
    },
  },
  {
    id: "deepseek-chat",
    name: "DeepSeek V3.2 (Legacy)",
    provider: "deepseek",
    tier: "small",
    inputPricePer1M: 0.28,
    outputPricePer1M: 0.42,
    cacheWritePer1M: 0.28,
    cacheReadPer1M: 0.028,
    batchDiscountPercent: 0,
    qualityScores: {
      chat: 7,
      classification: 8,
      summarisation: 7,
      code: 7,
      rag: 7,
      agentic: 6,
    },
  },

  // =========================================================================
  // Groq (Llama)
  // =========================================================================
  {
    id: "llama-3.3-70b-versatile",
    name: "Llama 3.3 70B Versatile",
    provider: "groq",
    tier: "flagship",
    inputPricePer1M: 0.59,
    outputPricePer1M: 0.79,
    cacheWritePer1M: null,
    cacheReadPer1M: null,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 8,
      classification: 8,
      summarisation: 8,
      code: 7,
      rag: 8,
      agentic: 7,
    },
  },
  {
    id: "meta-llama/llama-4-scout-17b-16e-instruct",
    name: "Llama 4 Scout 17B 16E",
    provider: "groq",
    tier: "mid-tier",
    inputPricePer1M: 0.11,
    outputPricePer1M: 0.34,
    cacheWritePer1M: null,
    cacheReadPer1M: null,
    batchDiscountPercent: 0,
    qualityScores: {
      chat: 7,
      classification: 8,
      summarisation: 7,
      code: 7,
      rag: 7,
      agentic: 6,
    },
  },
  {
    id: "llama-3.1-8b-instant",
    name: "Llama 3.1 8B Instant",
    provider: "groq",
    tier: "small",
    inputPricePer1M: 0.05,
    outputPricePer1M: 0.08,
    cacheWritePer1M: null,
    cacheReadPer1M: null,
    batchDiscountPercent: 50,
    qualityScores: {
      chat: 5,
      classification: 7,
      summarisation: 6,
      code: 4,
      rag: 5,
      agentic: 3,
    },
  },
] as const;

export const MODELS_BY_ID: ReadonlyMap<string, LLMModel> = new Map(
  LLM_MODELS.map((model) => [model.id, model])
);

export function getModelById(modelId: string): LLMModel | undefined {
  return MODELS_BY_ID.get(modelId);
}

export function getModelsByProvider(provider: ProviderId): LLMModel[] {
  return LLM_MODELS.filter((model) => model.provider === provider);
}

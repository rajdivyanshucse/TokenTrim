/**
 * Core domain types for TokenTrim (LLM Cost Optimizer for Meterline).
 */

export const PROVIDER_IDS = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "groq",
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

export const MODEL_TIERS = ["flagship", "mid-tier", "small"] as const;

export type ModelTier = (typeof MODEL_TIERS)[number];

export const TASK_TYPES = [
  "chat",
  "classification",
  "summarisation",
  "code",
  "rag",
  "agentic",
] as const;

export type TaskType = (typeof TASK_TYPES)[number];

export const QUALITY_REQUIREMENTS = [
  "frontier",
  "good-enough",
  "cheapest",
] as const;

export type QualityRequirement = (typeof QUALITY_REQUIREMENTS)[number];

/** Integer quality rating on a 1–10 scale per task type. */
export type QualityScore = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type TaskQualityScores = Record<TaskType, QualityScore>;

export interface LLMModel {
  /** Exact provider API model identifier (e.g. "gpt-5", "claude-sonnet-5-5"). */
  id: string;
  /** Human-readable display name. */
  name: string;
  provider: ProviderId;
  tier: ModelTier;
  /** Standard input price in USD per 1,000,000 tokens. */
  inputPricePer1M: number;
  /** Standard output price in USD per 1,000,000 tokens. */
  outputPricePer1M: number;
  /**
   * Effective USD per 1,000,000 input tokens on a cache-miss write when
   * prompt caching is enabled (e.g. 1.25x base input on Anthropic 5m TTL,
   * or equal to `inputPricePer1M` for providers with automatic/zero-premium
   * prefix caching). `null` if prompt caching is unsupported for this model.
   */
  cacheWritePer1M: number | null;
  /**
   * USD per 1,000,000 cached input tokens read on a cache hit.
   * `null` if prompt caching is unsupported for this model.
   */
  cacheReadPer1M: number | null;
  /**
   * Percentage discount (0–100) applied to asynchronous Batch API requests
   * (e.g. 50 for a 50% discount; 0 when no Batch API tier exists).
   */
  batchDiscountPercent: number;
  /** Benchmark-grounded task quality ratings (1–10) for each workload task type. */
  qualityScores: TaskQualityScores;
}

export interface WorkloadLine {
  id: string;
  provider: ProviderId;
  modelId: string;
  /** Total API requests per month (must be >= 0). */
  monthlyRequests: number;
  /** Mean prompt/input tokens per request (must be >= 0). */
  avgInputTokens: number;
  /** Mean completion/output tokens per request (must be >= 0). */
  avgOutputTokens: number;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  /**
   * Fraction of input tokens (0.0–1.0) that belong to a repeatable prefix
   * eligible for prompt caching (e.g. system prompt, tool schemas, static RAG docs).
   */
  repeatedPrefixShare: number;
  /**
   * Fraction of monthly requests (0.0–1.0) that are latency-tolerant and
   * eligible for asynchronous Batch API execution.
   */
  batchEligibleShare: number;
}

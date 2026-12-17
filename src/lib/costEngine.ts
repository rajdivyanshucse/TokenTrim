import { LLM_MODELS } from "@/data/models";
import type {
  LLMModel,
  ModelTier,
  ProviderId,
  QualityRequirement,
  QualityScore,
  TaskType,
  WorkloadLine,
} from "@/types/workload";

/** Minimum quality score (1–10) required for each QualityRequirement tier. */
export const QUALITY_THRESHOLDS: Readonly<Record<QualityRequirement, number>> = {
  frontier: 9,
  "good-enough": 7,
  cheapest: 5,
};

/**
 * Conservative share of requests assumed safe to route to the provider's
 * smallest model per task type when the primary model is not already small.
 */
export const SMART_ROUTING_EASY_SHARES: Readonly<Record<TaskType, number>> = {
  chat: 0.4,
  rag: 0.4,
  summarisation: 0.35,
  classification: 0.5,
  code: 0.2,
  agentic: 0.2,
};

const SMART_ROUTING_REASONING: Readonly<Record<TaskType, string>> = {
  chat: "40% of general chat turns are routine greetings, FAQs, or short clarifications that a small model handles reliably.",
  rag: "40% of RAG queries are straightforward single-fact extractions over retrieved passages.",
  summarisation:
    "35% of summarisation payloads are short or single-topic documents with low synthesis complexity.",
  classification:
    "50% of classification items match high-confidence patterns suitable for a compact classifier.",
  code: "20% of coding requests are simple boilerplate, formatting, or docstring edits safe for a small model.",
  agentic:
    "20% of agentic steps are lightweight status checks or simple schema formatting rather than multi-step planning.",
};

/**
 * Assumed cache hit ratio on the repeated prefix share once requests repeat
 * (> 1 monthly request). Remaining repeated-prefix tokens pay `cacheWritePer1M`
 * to account for periodic cache population and TTL refreshes.
 */
export const DEFAULT_CACHE_HIT_RATE = 0.9;

/** Flat Meterline Committed Capacity discount applied after all technical levers. */
export const METERLINE_COMMITTED_DISCOUNT_RATE = 0.2;

export interface LeverSavingsBreakdown {
  modelDowngrade: number;
  promptCaching: number;
  batchPricing: number;
  smartRouting: number;
  meterlineCommittedCapacity: number;
}

export interface SmartRoutingAssumptions {
  targetModelId: string | null;
  targetModelName: string | null;
  policyEasyShare: number;
  appliedEasyShare: number;
  reasoning: string;
}

export interface ModelAlternative {
  modelId: string;
  name: string;
  provider: ProviderId;
  tier: ModelTier;
  qualityScore: QualityScore;
  inputPricePer1M: number;
  outputPricePer1M: number;
  estimatedMonthlyCost: number;
  monthlySavingsVsCurrent: number;
  tradeOff: string;
}

export interface WorkloadLineBreakdown {
  lineId: string;
  currentModel: LLMModel;
  recommendedModel: LLMModel;
  currentMonthlyCost: number;
  optimizedMonthlyCost: number;
  totalMonthlySavings: number;
  annualSavings: number;
  savingsByLever: LeverSavingsBreakdown;
  smartRouting: SmartRoutingAssumptions;
  alternatives: ModelAlternative[];
}

export interface OptimizationResult {
  lines: WorkloadLineBreakdown[];
  totalCurrentMonthlySpend: number;
  totalOptimizedMonthlySpend: number;
  totalMonthlySavings: number;
  totalAnnualSavings: number;
  savingsPercentage: number;
  savingsByLever: LeverSavingsBreakdown;
}

function clampShare(value: number, fieldName: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`${fieldName} must be a finite number between 0 and 1 (got ${value}).`);
  }
  return value;
}

function assertNonNegativeFinite(value: number, fieldName: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${fieldName} must be a non-negative finite number (got ${value}).`);
  }
  return value;
}

function computeBaselineMonthlyCost(
  model: LLMModel,
  inputTokensM: number,
  outputTokensM: number
): number {
  return inputTokensM * model.inputPricePer1M + outputTokensM * model.outputPricePer1M;
}

function computePromptCachingCost(
  model: LLMModel,
  inputTokensM: number,
  outputTokensM: number,
  repeatedPrefixShare: number,
  monthlyRequests: number
): number {
  const baseline = computeBaselineMonthlyCost(model, inputTokensM, outputTokensM);
  if (
    model.cacheReadPer1M === null ||
    model.cacheWritePer1M === null ||
    repeatedPrefixShare <= 0 ||
    monthlyRequests <= 1 ||
    inputTokensM <= 0
  ) {
    return baseline;
  }

  const effectivePrefixRate =
    (1 - DEFAULT_CACHE_HIT_RATE) * model.cacheWritePer1M +
    DEFAULT_CACHE_HIT_RATE * model.cacheReadPer1M;

  const cachedInputCost =
    inputTokensM *
    ((1 - repeatedPrefixShare) * model.inputPricePer1M +
      repeatedPrefixShare * effectivePrefixRate);

  const optimizedCost = cachedInputCost + outputTokensM * model.outputPricePer1M;
  return Math.min(baseline, optimizedCost);
}

function computePostBatchCost(
  model: LLMModel,
  inputTokensM: number,
  outputTokensM: number,
  repeatedPrefixShare: number,
  batchEligibleShare: number,
  monthlyRequests: number
): number {
  const afterCaching = computePromptCachingCost(
    model,
    inputTokensM,
    outputTokensM,
    repeatedPrefixShare,
    monthlyRequests
  );
  const batchRate = model.batchDiscountPercent / 100;
  if (batchRate <= 0 || batchEligibleShare <= 0) {
    return afterCaching;
  }
  return afterCaching * (1 - batchEligibleShare * batchRate);
}

function buildTradeOffSummary(
  candidate: LLMModel,
  currentModel: LLMModel,
  taskType: TaskType
): string {
  const candidateScore = candidate.qualityScores[taskType];
  const currentScore = currentModel.qualityScores[taskType];
  const qualityDiff = candidateScore - currentScore;

  const qualityNote =
    qualityDiff === 0
      ? `Matches ${currentModel.name} (${candidateScore}/10) on ${taskType}`
      : qualityDiff > 0
        ? `+${qualityDiff} quality (${candidateScore}/10 vs ${currentScore}/10) on ${taskType}`
        : `${qualityDiff} quality (${candidateScore}/10 vs ${currentScore}/10) on ${taskType}`;

  const capabilityNotes: string[] = [];
  if (candidate.cacheReadPer1M !== null) {
    capabilityNotes.push("prompt caching");
  }
  if (candidate.batchDiscountPercent > 0) {
    capabilityNotes.push(`${candidate.batchDiscountPercent}% batch`);
  }
  const features =
    capabilityNotes.length > 0 ? `supports ${capabilityNotes.join(" & ")}` : "no caching/batch discount";

  return `${qualityNote}; ${candidate.tier} tier; ${features}.`;
}

function selectRecommendedModel(
  currentModel: LLMModel,
  models: readonly LLMModel[],
  taskType: TaskType,
  qualityRequirement: QualityRequirement,
  inputTokensM: number,
  outputTokensM: number
): LLMModel {
  const minScore = QUALITY_THRESHOLDS[qualityRequirement];
  const currentCost = computeBaselineMonthlyCost(currentModel, inputTokensM, outputTokensM);
  const currentMeetsQuality = currentModel.qualityScores[taskType] >= minScore;

  const eligible = models.filter((m) => m.qualityScores[taskType] >= minScore);
  if (eligible.length === 0) {
    return currentModel;
  }

  const sorted = [...eligible].sort((a, b) => {
    const costDiff =
      computeBaselineMonthlyCost(a, inputTokensM, outputTokensM) -
      computeBaselineMonthlyCost(b, inputTokensM, outputTokensM);
    if (Math.abs(costDiff) > 1e-12) {
      return costDiff;
    }
    const scoreDiff = b.qualityScores[taskType] - a.qualityScores[taskType];
    if (scoreDiff !== 0) {
      return scoreDiff;
    }
    if (a.id === currentModel.id) return -1;
    if (b.id === currentModel.id) return 1;
    return a.provider === currentModel.provider ? -1 : 1;
  });

  const cheapestEligible = sorted[0];
  const cheapestCost = computeBaselineMonthlyCost(
    cheapestEligible,
    inputTokensM,
    outputTokensM
  );

  if (currentMeetsQuality && cheapestCost >= currentCost - 1e-12) {
    return currentModel;
  }

  return cheapestEligible;
}

function findProvidersSmallestModel(
  provider: ProviderId,
  models: readonly LLMModel[],
  inputTokensM: number,
  outputTokensM: number
): LLMModel | undefined {
  const smallModels = models.filter(
    (m) => m.provider === provider && m.tier === "small"
  );
  if (smallModels.length === 0) {
    return undefined;
  }
  return [...smallModels].sort(
    (a, b) =>
      computeBaselineMonthlyCost(a, inputTokensM, outputTokensM) -
      computeBaselineMonthlyCost(b, inputTokensM, outputTokensM)
  )[0];
}

export function optimizeWorkloadLine(
  line: WorkloadLine,
  models: readonly LLMModel[] = LLM_MODELS
): WorkloadLineBreakdown {
  const monthlyRequests = assertNonNegativeFinite(line.monthlyRequests, "monthlyRequests");
  const avgInputTokens = assertNonNegativeFinite(line.avgInputTokens, "avgInputTokens");
  const avgOutputTokens = assertNonNegativeFinite(line.avgOutputTokens, "avgOutputTokens");
  const repeatedPrefixShare = clampShare(line.repeatedPrefixShare, "repeatedPrefixShare");
  const batchEligibleShare = clampShare(line.batchEligibleShare, "batchEligibleShare");

  const currentModel = models.find((m) => m.id === line.modelId);
  if (!currentModel) {
    throw new Error(`Unknown modelId "${line.modelId}" on workload line "${line.id}".`);
  }

  const inputTokensM = (monthlyRequests * avgInputTokens) / 1_000_000;
  const outputTokensM = (monthlyRequests * avgOutputTokens) / 1_000_000;

  // Baseline current monthly spend from published per-token prices
  const currentMonthlyCost = computeBaselineMonthlyCost(
    currentModel,
    inputTokensM,
    outputTokensM
  );

  // Lever 1: Model Downgrade
  const recommendedModel = selectRecommendedModel(
    currentModel,
    models,
    line.taskType,
    line.qualityRequirement,
    inputTokensM,
    outputTokensM
  );
  const costAfterDowngrade = computeBaselineMonthlyCost(
    recommendedModel,
    inputTokensM,
    outputTokensM
  );
  const modelDowngradeSavings = currentMonthlyCost - costAfterDowngrade;

  // Lever 2: Prompt Caching (strictly on the recommended model, never the replaced model)
  const costAfterCaching = computePromptCachingCost(
    recommendedModel,
    inputTokensM,
    outputTokensM,
    repeatedPrefixShare,
    monthlyRequests
  );
  const promptCachingSavings = costAfterDowngrade - costAfterCaching;

  // Lever 3: Batch Pricing (on remaining cost after caching)
  const batchDiscountRate = recommendedModel.batchDiscountPercent / 100;
  const batchPricingSavings =
    costAfterCaching * batchEligibleShare * Math.max(0, Math.min(1, batchDiscountRate));
  const costAfterBatch = costAfterCaching - batchPricingSavings;

  // Lever 4: Smart Routing (conservative share routed to provider's smallest model)
  const policyEasyShare = SMART_ROUTING_EASY_SHARES[line.taskType];
  const smallestProviderModel = findProvidersSmallestModel(
    recommendedModel.provider,
    models,
    inputTokensM,
    outputTokensM
  );

  let appliedEasyShare = 0;
  let smartRoutingSavings = 0;
  let routingReasoning = SMART_ROUTING_REASONING[line.taskType];

  if (!smallestProviderModel) {
    routingReasoning = `No small-tier model is available for provider "${recommendedModel.provider}"; smart routing disabled (0% split).`;
  } else if (
    recommendedModel.tier === "small" ||
    recommendedModel.id === smallestProviderModel.id
  ) {
    routingReasoning = `Workload is already on ${recommendedModel.provider}'s small tier (${recommendedModel.name}); 0% additional smart-routing split applied (policy reference: ${Math.round(policyEasyShare * 100)}% for ${line.taskType}).`;
  } else {
    const smallestEffectiveCost = computePostBatchCost(
      smallestProviderModel,
      inputTokensM,
      outputTokensM,
      repeatedPrefixShare,
      batchEligibleShare,
      monthlyRequests
    );
    if (smallestEffectiveCost < costAfterBatch) {
      appliedEasyShare = policyEasyShare;
      smartRoutingSavings = appliedEasyShare * (costAfterBatch - smallestEffectiveCost);
      routingReasoning = `${Math.round(appliedEasyShare * 100)}% easy-request split routed to ${smallestProviderModel.name}: ${SMART_ROUTING_REASONING[line.taskType]}`;
    } else {
      routingReasoning = `${smallestProviderModel.name} does not reduce post-caching/batch cost below ${recommendedModel.name}; 0% smart-routing split applied.`;
    }
  }

  const costAfterSmartRouting = costAfterBatch - smartRoutingSavings;

  // Lever 5: Meterline Committed Capacity (flat 20% discount on optimized list price)
  const meterlineSavings = costAfterSmartRouting * METERLINE_COMMITTED_DISCOUNT_RATE;
  const optimizedMonthlyCost = costAfterSmartRouting - meterlineSavings;

  const totalMonthlySavings = currentMonthlyCost - optimizedMonthlyCost;
  const annualSavings = totalMonthlySavings * 12;

  // Top 3 alternative models meeting qualityRequirement (excluding currentModel)
  const minScore = QUALITY_THRESHOLDS[line.qualityRequirement];
  const alternatives: ModelAlternative[] = models
    .filter(
      (m) => m.id !== currentModel.id && m.qualityScores[line.taskType] >= minScore
    )
    .map((m) => {
      const estimatedMonthlyCost = computeBaselineMonthlyCost(
        m,
        inputTokensM,
        outputTokensM
      );
      return {
        modelId: m.id,
        name: m.name,
        provider: m.provider,
        tier: m.tier,
        qualityScore: m.qualityScores[line.taskType],
        inputPricePer1M: m.inputPricePer1M,
        outputPricePer1M: m.outputPricePer1M,
        estimatedMonthlyCost,
        monthlySavingsVsCurrent: currentMonthlyCost - estimatedMonthlyCost,
        tradeOff: buildTradeOffSummary(m, currentModel, line.taskType),
      };
    })
    .sort((a, b) => {
      const diff = a.estimatedMonthlyCost - b.estimatedMonthlyCost;
      if (Math.abs(diff) > 1e-12) return diff;
      return b.qualityScore - a.qualityScore;
    })
    .slice(0, 3);

  return {
    lineId: line.id,
    currentModel,
    recommendedModel,
    currentMonthlyCost,
    optimizedMonthlyCost,
    totalMonthlySavings,
    annualSavings,
    savingsByLever: {
      modelDowngrade: modelDowngradeSavings,
      promptCaching: promptCachingSavings,
      batchPricing: batchPricingSavings,
      smartRouting: smartRoutingSavings,
      meterlineCommittedCapacity: meterlineSavings,
    },
    smartRouting: {
      targetModelId: smallestProviderModel?.id ?? null,
      targetModelName: smallestProviderModel?.name ?? null,
      policyEasyShare,
      appliedEasyShare,
      reasoning: routingReasoning,
    },
    alternatives,
  };
}

export function calculateOptimization(
  workloads: readonly WorkloadLine[],
  models: readonly LLMModel[] = LLM_MODELS
): OptimizationResult {
  const lines = workloads.map((line) => optimizeWorkloadLine(line, models));

  const savingsByLever: LeverSavingsBreakdown = {
    modelDowngrade: 0,
    promptCaching: 0,
    batchPricing: 0,
    smartRouting: 0,
    meterlineCommittedCapacity: 0,
  };

  let totalCurrentMonthlySpend = 0;
  let totalOptimizedMonthlySpend = 0;

  for (const line of lines) {
    totalCurrentMonthlySpend += line.currentMonthlyCost;
    totalOptimizedMonthlySpend += line.optimizedMonthlyCost;
    savingsByLever.modelDowngrade += line.savingsByLever.modelDowngrade;
    savingsByLever.promptCaching += line.savingsByLever.promptCaching;
    savingsByLever.batchPricing += line.savingsByLever.batchPricing;
    savingsByLever.smartRouting += line.savingsByLever.smartRouting;
    savingsByLever.meterlineCommittedCapacity +=
      line.savingsByLever.meterlineCommittedCapacity;
  }

  const totalMonthlySavings = totalCurrentMonthlySpend - totalOptimizedMonthlySpend;
  const totalAnnualSavings = totalMonthlySavings * 12;
  const savingsPercentage =
    totalCurrentMonthlySpend > 0
      ? (totalMonthlySavings / totalCurrentMonthlySpend) * 100
      : 0;

  return {
    lines,
    totalCurrentMonthlySpend,
    totalOptimizedMonthlySpend,
    totalMonthlySavings,
    totalAnnualSavings,
    savingsPercentage,
    savingsByLever,
  };
}

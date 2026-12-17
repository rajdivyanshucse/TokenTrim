import { describe, expect, it } from "vitest";
import { LLM_MODELS } from "@/data/models";
import {
  calculateOptimization,
  optimizeWorkloadLine,
  SMART_ROUTING_EASY_SHARES,
} from "@/lib/costEngine";
import type { WorkloadLine } from "@/types/workload";

describe("TokenTrim deterministic costEngine", () => {
  it("calculates basic monthly cost accurately from published per-token rates", () => {
    const line: WorkloadLine = {
      id: "line-basic",
      provider: "openai",
      modelId: "gpt-5",
      monthlyRequests: 100_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
      taskType: "chat",
      qualityRequirement: "frontier",
      repeatedPrefixShare: 0,
      batchEligibleShare: 0,
    };

    const result = optimizeWorkloadLine(line, LLM_MODELS);

    // 200M input * $1.25 + 50M output * $10.00 = $250 + $500 = $750
    expect(result.currentMonthlyCost).toBeCloseTo(750, 6);
    expect(result.alternatives).toHaveLength(3);
  });

  it("prevents double-counting by applying prompt caching to the downgraded model, never the replaced model", () => {
    const line: WorkloadLine = {
      id: "line-no-double-count",
      provider: "anthropic",
      modelId: "claude-opus-5-5",
      monthlyRequests: 1_000_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 100,
      taskType: "summarisation",
      qualityRequirement: "good-enough",
      repeatedPrefixShare: 0.8,
      batchEligibleShare: 0,
    };

    const result = optimizeWorkloadLine(line, LLM_MODELS);

    // Baseline on Opus 5.5: 2000M * $4.00 + 100M * $20.00 = $10,000
    expect(result.currentMonthlyCost).toBeCloseTo(10_000, 6);

    // Cheapest model with summarisation >= 7 is gpt-5-nano ($0.05 in / $0.40 out)
    // 2000M * $0.05 + 100M * $0.40 = $140 -> downgrade savings = $9,860
    expect(result.recommendedModel.id).toBe("gpt-5-nano");
    expect(result.savingsByLever.modelDowngrade).toBeCloseTo(9_860, 6);

    // Caching runs on gpt-5-nano ($0.05 in, $0.05 write, $0.005 read; 90% hit / 10% write)
    // Effective prefix rate = 0.1 * 0.05 + 0.9 * 0.005 = 0.0095
    // Cached input cost = 2000 * (0.2 * 0.05 + 0.8 * 0.0095) = $35.20
    // Caching savings = $100 - $35.20 = $64.80 (must NOT be calculated on Opus's $8,000 input cost)
    expect(result.savingsByLever.promptCaching).toBeCloseTo(64.8, 6);
    expect(result.savingsByLever.promptCaching).toBeLessThan(140);

    // Already on small tier -> smart routing does not apply twice
    expect(result.savingsByLever.smartRouting).toBe(0);

    const leverSum =
      result.savingsByLever.modelDowngrade +
      result.savingsByLever.promptCaching +
      result.savingsByLever.batchPricing +
      result.savingsByLever.smartRouting +
      result.savingsByLever.meterlineCommittedCapacity;
    expect(leverSum).toBeCloseTo(result.totalMonthlySavings, 6);
  });

  it("applies batch pricing strictly to the batchEligibleShare of remaining post-caching cost", () => {
    const line: WorkloadLine = {
      id: "line-batch",
      provider: "groq",
      modelId: "llama-3.1-8b-instant",
      monthlyRequests: 1_000_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 1_000,
      taskType: "classification",
      qualityRequirement: "good-enough",
      repeatedPrefixShare: 0,
      batchEligibleShare: 0.4,
    };

    const result = optimizeWorkloadLine(line, LLM_MODELS);

    // 1000M * $0.05 + 1000M * $0.08 = $130; already cheapest eligible for classification >= 7
    expect(result.currentMonthlyCost).toBeCloseTo(130, 6);
    expect(result.savingsByLever.modelDowngrade).toBe(0);
    expect(result.savingsByLever.promptCaching).toBe(0);

    // 50% batch discount applied ONLY to 40% eligible share = $130 * 0.4 * 0.5 = $26
    expect(result.savingsByLever.batchPricing).toBeCloseTo(26, 6);

    // Remaining list cost = $104; Meterline 20% = $20.80 -> optimized = $83.20
    expect(result.savingsByLever.meterlineCommittedCapacity).toBeCloseTo(20.8, 6);
    expect(result.optimizedMonthlyCost).toBeCloseTo(83.2, 6);
  });

  it("returns honest minimal or zero technical savings for already-optimal workloads under $50/month", () => {
    const smallOptimalLine: WorkloadLine = {
      id: "line-small-optimal",
      provider: "groq",
      modelId: "llama-3.1-8b-instant",
      monthlyRequests: 200_000,
      avgInputTokens: 500,
      avgOutputTokens: 200,
      taskType: "classification",
      qualityRequirement: "cheapest",
      repeatedPrefixShare: 0,
      batchEligibleShare: 0,
    };

    const result = optimizeWorkloadLine(smallOptimalLine, LLM_MODELS);

    // 100M * $0.05 + 40M * $0.08 = $8.20/month (< $50)
    expect(result.currentMonthlyCost).toBeCloseTo(8.2, 6);
    expect(result.currentMonthlyCost).toBeLessThan(50);
    expect(result.recommendedModel.id).toBe("llama-3.1-8b-instant");
    expect(result.savingsByLever.modelDowngrade).toBe(0);
    expect(result.savingsByLever.promptCaching).toBe(0);
    expect(result.savingsByLever.batchPricing).toBe(0);
    expect(result.savingsByLever.smartRouting).toBe(0);
    expect(result.smartRouting.appliedEasyShare).toBe(0);
    // Only Meterline 20% committed capacity discount ($1.64) applies
    expect(result.savingsByLever.meterlineCommittedCapacity).toBeCloseTo(1.64, 6);
    expect(result.totalMonthlySavings).toBeCloseTo(1.64, 6);

    const zeroLine: WorkloadLine = { ...smallOptimalLine, id: "line-zero", monthlyRequests: 0 };
    const zeroResult = optimizeWorkloadLine(zeroLine, LLM_MODELS);
    expect(zeroResult.currentMonthlyCost).toBe(0);
    expect(zeroResult.optimizedMonthlyCost).toBe(0);
    expect(zeroResult.totalMonthlySavings).toBe(0);
  });

  it("applies the flat 20% Meterline Committed Capacity discount on top of optimized list price", () => {
    const line: WorkloadLine = {
      id: "line-meterline",
      provider: "openai",
      modelId: "gpt-5",
      monthlyRequests: 500_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "code",
      qualityRequirement: "frontier",
      repeatedPrefixShare: 0.5,
      batchEligibleShare: 0.2,
    };

    const result = optimizeWorkloadLine(line, LLM_MODELS);

    // Confirm Smart Routing uses conservative 20% easy-request split for code
    expect(result.smartRouting.policyEasyShare).toBe(SMART_ROUTING_EASY_SHARES.code);
    expect(result.smartRouting.reasoning.length).toBeGreaterThan(20);

    const postRoutingCost =
      result.currentMonthlyCost -
      result.savingsByLever.modelDowngrade -
      result.savingsByLever.promptCaching -
      result.savingsByLever.batchPricing -
      result.savingsByLever.smartRouting;

    expect(result.savingsByLever.meterlineCommittedCapacity).toBeCloseTo(
      postRoutingCost * 0.2,
      6
    );
    expect(result.optimizedMonthlyCost).toBeCloseTo(postRoutingCost * 0.8, 6);
  });

  it("aggregates multi-line workloads accurately across monthly, annual, and per-lever totals", () => {
    const workloads: WorkloadLine[] = [
      {
        id: "w-chat",
        provider: "openai",
        modelId: "gpt-5",
        monthlyRequests: 400_000,
        avgInputTokens: 1_500,
        avgOutputTokens: 400,
        taskType: "chat",
        qualityRequirement: "good-enough",
        repeatedPrefixShare: 0.3,
        batchEligibleShare: 0,
      },
      {
        id: "w-code",
        provider: "anthropic",
        modelId: "claude-opus-5-5",
        monthlyRequests: 150_000,
        avgInputTokens: 3_000,
        avgOutputTokens: 800,
        taskType: "code",
        qualityRequirement: "frontier",
        repeatedPrefixShare: 0.6,
        batchEligibleShare: 0.25,
      },
      {
        id: "w-rag",
        provider: "google",
        modelId: "gemini-2.5-pro",
        monthlyRequests: 300_000,
        avgInputTokens: 4_000,
        avgOutputTokens: 300,
        taskType: "rag",
        qualityRequirement: "good-enough",
        repeatedPrefixShare: 0.5,
        batchEligibleShare: 0.5,
      },
    ];

    const summary = calculateOptimization(workloads, LLM_MODELS);

    expect(summary.lines).toHaveLength(3);

    const expectedCurrent = summary.lines.reduce(
      (sum, l) => sum + l.currentMonthlyCost,
      0
    );
    const expectedOptimized = summary.lines.reduce(
      (sum, l) => sum + l.optimizedMonthlyCost,
      0
    );

    expect(summary.totalCurrentMonthlySpend).toBeCloseTo(expectedCurrent, 6);
    expect(summary.totalOptimizedMonthlySpend).toBeCloseTo(expectedOptimized, 6);
    expect(summary.totalMonthlySavings).toBeCloseTo(
      expectedCurrent - expectedOptimized,
      6
    );
    expect(summary.totalAnnualSavings).toBeCloseTo(
      summary.totalMonthlySavings * 12,
      6
    );

    const summedLevers =
      summary.savingsByLever.modelDowngrade +
      summary.savingsByLever.promptCaching +
      summary.savingsByLever.batchPricing +
      summary.savingsByLever.smartRouting +
      summary.savingsByLever.meterlineCommittedCapacity;

    expect(summedLevers).toBeCloseTo(summary.totalMonthlySavings, 6);
    expect(summary.savingsByLever.modelDowngrade).toBeCloseTo(
      summary.lines.reduce((s, l) => s + l.savingsByLever.modelDowngrade, 0),
      6
    );
    expect(summary.savingsByLever.promptCaching).toBeCloseTo(
      summary.lines.reduce((s, l) => s + l.savingsByLever.promptCaching, 0),
      6
    );
    expect(summary.savingsByLever.batchPricing).toBeCloseTo(
      summary.lines.reduce((s, l) => s + l.savingsByLever.batchPricing, 0),
      6
    );
    expect(summary.savingsByLever.smartRouting).toBeCloseTo(
      summary.lines.reduce((s, l) => s + l.savingsByLever.smartRouting, 0),
      6
    );
    expect(summary.savingsByLever.meterlineCommittedCapacity).toBeCloseTo(
      summary.lines.reduce(
        (s, l) => s + l.savingsByLever.meterlineCommittedCapacity,
        0
      ),
      6
    );

    for (const lineResult of summary.lines) {
      expect(lineResult.alternatives.length).toBeGreaterThan(0);
      expect(lineResult.alternatives.length).toBeLessThanOrEqual(3);
      for (const alt of lineResult.alternatives) {
        expect(alt.tradeOff.length).toBeGreaterThan(0);
      }
    }
  });
});

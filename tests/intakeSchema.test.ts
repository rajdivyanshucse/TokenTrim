import { describe, expect, it } from "vitest";
import {
  intakeSchema,
  MAX_INTAKE_INPUT_LENGTH,
  parseWorkloadRequestSchema,
} from "@/lib/intakeSchema";

describe("intakeSchema validation", () => {
  it("parses valid multi-line LLM JSON output with inferredFields accurately", () => {
    const validLlmOutput = {
      workloads: [
        {
          id: "line-1",
          provider: "openai",
          modelId: "gpt-5",
          monthlyRequests: 500_000,
          avgInputTokens: 1_500,
          avgOutputTokens: 350,
          taskType: "chat",
          qualityRequirement: "good-enough",
          repeatedPrefixShare: 0.6,
          batchEligibleShare: 0,
        },
        {
          id: "line-2",
          provider: "anthropic",
          modelId: "claude-opus-5-5",
          monthlyRequests: 200_000,
          avgInputTokens: 1_000,
          avgOutputTokens: 300,
          taskType: "classification",
          qualityRequirement: "good-enough",
          repeatedPrefixShare: 0,
          batchEligibleShare: 1.0,
        },
      ],
      inferredFields: [
        { lineId: "line-1", field: "qualityRequirement" },
        { lineId: "line-1", field: "batchEligibleShare" },
        { lineId: "line-2", field: "avgInputTokens" },
        { lineId: "line-2", field: "avgOutputTokens" },
      ],
    };

    const parsed = intakeSchema.safeParse(validLlmOutput);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.workloads).toHaveLength(2);
      expect(parsed.data.workloads[0]?.modelId).toBe("gpt-5");
      expect(parsed.data.inferredFields).toHaveLength(4);
    }
  });

  it("rejects malformed, out-of-range, and unsupported-model LLM output", () => {
    // Case A: Percentage 60 instead of fraction 0.6
    const percentageOutOfRange = intakeSchema.safeParse({
      workloads: [
        {
          id: "line-1",
          provider: "openai",
          modelId: "gpt-5",
          monthlyRequests: 100_000,
          avgInputTokens: 1_000,
          avgOutputTokens: 200,
          taskType: "chat",
          qualityRequirement: "good-enough",
          repeatedPrefixShare: 60,
          batchEligibleShare: 0.2,
        },
      ],
      inferredFields: [],
    });
    expect(percentageOutOfRange.success).toBe(false);

    // Case B: Legacy unmapped modelId outside the 18-model catalog
    const unmappedModel = intakeSchema.safeParse({
      workloads: [
        {
          id: "line-1",
          provider: "openai",
          modelId: "gpt-4o",
          monthlyRequests: 100_000,
          avgInputTokens: 1_000,
          avgOutputTokens: 200,
          taskType: "chat",
          qualityRequirement: "good-enough",
          repeatedPrefixShare: 0.5,
          batchEligibleShare: 0.2,
        },
      ],
      inferredFields: [],
    });
    expect(unmappedModel.success).toBe(false);

    // Case C: Provider and modelId mismatch
    const mismatchedProvider = intakeSchema.safeParse({
      workloads: [
        {
          id: "line-1",
          provider: "openai",
          modelId: "claude-opus-5-5",
          monthlyRequests: -50,
          avgInputTokens: 1_000,
          avgOutputTokens: 200,
          taskType: "code",
          qualityRequirement: "frontier",
          repeatedPrefixShare: 0.2,
          batchEligibleShare: 0,
        },
      ],
      inferredFields: [],
    });
    expect(mismatchedProvider.success).toBe(false);
  });

  it("fails safely via safeParse when required fields are missing so UI falls back to manual mode", () => {
    // Missing avgInputTokens & inferredFields
    const missingRequired = intakeSchema.safeParse({
      workloads: [
        {
          id: "line-1",
          provider: "google",
          modelId: "gemini-2.5-pro",
          monthlyRequests: 50_000,
          avgOutputTokens: 300,
          taskType: "rag",
          qualityRequirement: "frontier",
          repeatedPrefixShare: 0.4,
          batchEligibleShare: 0.1,
        },
      ],
    });
    expect(missingRequired.success).toBe(false);

    // Empty workloads array
    const emptyWorkloads = intakeSchema.safeParse({
      workloads: [],
      inferredFields: [],
    });
    expect(emptyWorkloads.success).toBe(false);

    // inferredFields referencing non-existent lineId
    const danglingInferredRef = intakeSchema.safeParse({
      workloads: [
        {
          id: "line-1",
          provider: "google",
          modelId: "gemini-2.5-pro",
          monthlyRequests: 50_000,
          avgInputTokens: 1_500,
          avgOutputTokens: 300,
          taskType: "rag",
          qualityRequirement: "frontier",
          repeatedPrefixShare: 0.4,
          batchEligibleShare: 0.1,
        },
      ],
      inferredFields: [{ lineId: "line-99", field: "avgInputTokens" }],
    });
    expect(danglingInferredRef.success).toBe(false);
  });

  it("enforces the 1,000-character intake request limit and non-empty text", () => {
    expect(parseWorkloadRequestSchema.safeParse({ input: "   " }).success).toBe(
      false
    );
    expect(
      parseWorkloadRequestSchema.safeParse({
        input: "a".repeat(MAX_INTAKE_INPUT_LENGTH + 1),
      }).success
    ).toBe(false);
    expect(
      parseWorkloadRequestSchema.safeParse({
        input: "500k chat requests/mo on GPT-5",
      }).success
    ).toBe(true);
  });
});

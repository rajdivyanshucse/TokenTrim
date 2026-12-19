import { describe, expect, it } from "vitest";
import { createReportRequestSchema } from "@/lib/reportSchema";

const SAMPLE_WORKLOAD = [
  {
    id: "line-1",
    provider: "openai" as const,
    modelId: "gpt-5",
    monthlyRequests: 100_000,
    avgInputTokens: 1_500,
    avgOutputTokens: 300,
    taskType: "chat" as const,
    qualityRequirement: "good-enough" as const,
    repeatedPrefixShare: 0.4,
    batchEligibleShare: 0.2,
  },
];

describe("createReportRequestSchema", () => {
  it("accepts a valid report payload with email and optional metadata", () => {
    const parsed = createReportRequestSchema.safeParse({
      workloads: SAMPLE_WORKLOAD,
      email: "alex@meterline.ai",
      companyName: "Meterline",
      role: "VP Engineering",
      spendBand: "$10k - $50k/mo",
      intent: "full-report",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("alex@meterline.ai");
      expect(parsed.data.companyName).toBe("Meterline");
    }
  });

  it("rejects invalid email addresses and empty workload lists", () => {
    const badEmail = createReportRequestSchema.safeParse({
      workloads: SAMPLE_WORKLOAD,
      email: "not-an-email",
    });
    expect(badEmail.success).toBe(false);

    const emptyWorkloads = createReportRequestSchema.safeParse({
      workloads: [],
      email: "alex@meterline.ai",
    });
    expect(emptyWorkloads.success).toBe(false);
  });
});

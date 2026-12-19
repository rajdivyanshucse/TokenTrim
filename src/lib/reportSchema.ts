import { z } from "zod";
import { workloadLineSchema } from "@/lib/intakeSchema";

export const SPEND_BANDS = [
  "Under $1k/mo",
  "$1k - $10k/mo",
  "$10k - $50k/mo",
  "$50k+/mo",
] as const;

export type SpendBand = (typeof SPEND_BANDS)[number];

export const createReportRequestSchema = z.strictObject({
  workloads: z.array(workloadLineSchema).min(1).max(20),
  results: z.unknown().optional(),
  email: z.string().trim().email("Please enter a valid work email address.").max(254),
  companyName: z.string().trim().max(120).optional().default(""),
  role: z.string().trim().max(100).optional().default(""),
  spendBand: z.string().trim().max(60).optional().default(""),
  intent: z.enum(["full-report", "price-drop-alert"]).optional().default("full-report"),
});

export type CreateReportRequest = z.infer<typeof createReportRequestSchema>;

export interface PublicReportRecord {
  id: string;
  workload: z.infer<typeof workloadLineSchema>[];
  results: unknown;
  createdAt: string;
}

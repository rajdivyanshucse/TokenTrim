import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  formatCurrency,
  ResultsDashboard,
} from "@/components/ResultsDashboard";
import { calculateOptimization, type OptimizationResult } from "@/lib/costEngine";
import { workloadLineSchema } from "@/lib/intakeSchema";
import { getAppBaseUrl, getSupabaseAdmin } from "@/lib/supabaseAdmin";
import type { WorkloadLine } from "@/types/workload";
import { z } from "zod";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const storedWorkloadsSchema = z.array(workloadLineSchema).min(1);

interface AnonymizedReportData {
  id: string;
  workloads: WorkloadLine[];
  results: OptimizationResult;
  createdAt: string | null;
}

/**
 * Fetches a saved report by ID from Supabase while strictly stripping ALL PII
 * (`email`, `company_name`, `role`, `spend_band` are never selected or returned).
 */
async function fetchAnonymizedReport(
  id: string
): Promise<AnonymizedReportData | null> {
  if (!UUID_REGEX.test(id)) {
    return null;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from("reports")
    .select("id, workload, results, created_at")
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const parsedWorkloads = storedWorkloadsSchema.safeParse(data.workload);
  const workloads: WorkloadLine[] = parsedWorkloads.success
    ? parsedWorkloads.data
    : [];

  // Recompute deterministically when workloads are present so public output is
  // guaranteed clean and never carries accidental extra fields.
  const results =
    workloads.length > 0
      ? calculateOptimization(workloads)
      : (data.results as OptimizationResult);

  if (!results || typeof results.totalAnnualSavings !== "number") {
    return null;
  }

  return {
    id: String(data.id),
    workloads,
    results,
    createdAt: typeof data.created_at === "string" ? data.created_at : null,
  };
}

interface ReportPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: ReportPageProps): Promise<Metadata> {
  const { id } = await params;
  const report = await fetchAnonymizedReport(id);
  const baseUrl = getAppBaseUrl();
  const ogImageUrl = `${baseUrl}/api/og?id=${encodeURIComponent(id)}`;

  if (!report) {
    return {
      title: "Report Not Found | TokenTrim",
      description:
        "This TokenTrim LLM cost optimization report could not be found.",
    };
  }

  const monthlySavings = formatCurrency(report.results.totalMonthlySavings);
  const annualSavings = formatCurrency(report.results.totalAnnualSavings);
  const title = `TokenTrim Audit: ${annualSavings}/yr Projected LLM Savings`;
  const description = `Optimises monthly LLM spend from ${formatCurrency(report.results.totalCurrentMonthlySpend)} to ${formatCurrency(report.results.totalOptimizedMonthlySpend)} (${monthlySavings}/mo saved across ${report.results.lines.length} workload${report.results.lines.length === 1 ? "" : "s"}).`;
  const reportUrl = `${baseUrl}/r/${encodeURIComponent(id)}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      url: reportUrl,
      siteName: "TokenTrim by Meterline",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `TokenTrim Audit saving ${annualSavings} annually`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

async function PublicReportContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const report = await fetchAnonymizedReport(id);
  if (!report) {
    notFound();
  }

  const baseUrl = getAppBaseUrl();
  const shareUrl = `${baseUrl}/r/${report.id}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            Anonymized Public Report &middot; Contact &amp; Company Details
            Stripped
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            LLM Cost Optimization Audit
          </h1>
          {report.createdAt ? (
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Generated{" "}
              {new Intl.DateTimeFormat("en-US", {
                dateStyle: "medium",
              }).format(new Date(report.createdAt))}
            </p>
          ) : null}
        </div>
      </div>

      <ResultsDashboard
        result={report.results}
        workloads={report.workloads}
        isPublicReport
        shareUrl={shareUrl}
      />
    </div>
  );
}

export default function PublicReportPage({ params }: ReportPageProps) {
  return (
    <div className="min-h-screen bg-zinc-50 font-sans text-zinc-900 dark:bg-black dark:text-zinc-100">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 font-mono text-sm font-bold text-white">
              TT
            </span>
            <div>
              <p className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                TokenTrim
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                LLM Cost Optimizer by Meterline
              </p>
            </div>
          </Link>
          <Link
            href="/"
            className="min-h-10 inline-flex items-center rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            New Optimization Audit
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              Loading optimization report…
            </div>
          }
        >
          <PublicReportContent params={params} />
        </Suspense>
      </main>
    </div>
  );
}

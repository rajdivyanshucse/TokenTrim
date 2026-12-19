"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  OptimizationResult,
  WorkloadLineBreakdown,
} from "@/lib/costEngine";
import type { ProviderId, TaskType, WorkloadLine } from "@/types/workload";

const PROVIDER_NAMES: Record<ProviderId, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  groq: "Groq",
};

const TASK_NAMES: Record<TaskType, string> = {
  chat: "Chat / Support",
  classification: "Classification",
  summarisation: "Summarisation",
  code: "Code Generation",
  rag: "RAG / Q&A",
  agentic: "Agentic Workflows",
};

const LEVER_COLORS = [
  "#059669",
  "#0d9488",
  "#0284c7",
  "#4f46e5",
  "#10b981",
] as const;

function useIsClient(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

export function formatCurrency(amount: number): string {
  const abs = Math.abs(amount);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: abs > 0 && abs < 100 ? 2 : 0,
    maximumFractionDigits: abs > 0 && abs < 100 ? 2 : 0,
  }).format(amount);
}

function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: value >= 10_000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
}

function buildOneSentenceReason(
  line: WorkloadLineBreakdown,
  sourceLine?: WorkloadLine
): string {
  const taskLabel = sourceLine
    ? TASK_NAMES[sourceLine.taskType]
    : "this workload";
  const qualityLabel = sourceLine?.qualityRequirement ?? "target";

  const activeLevers: string[] = [];
  if (line.savingsByLever.promptCaching > 0.01) {
    activeLevers.push("prompt caching");
  }
  if (line.savingsByLever.batchPricing > 0.01) {
    activeLevers.push("async batch pricing");
  }
  if (line.savingsByLever.smartRouting > 0.01) {
    activeLevers.push(
      `routing ${Math.round(line.smartRouting.appliedEasyShare * 100)}% of easy requests to ${line.smartRouting.targetModelName ?? "a small model"}`
    );
  }
  if (line.savingsByLever.meterlineCommittedCapacity > 0.01) {
    activeLevers.push("Meterline's 20% committed capacity discount");
  }

  const leverPhrase =
    activeLevers.length > 0 ? ` combined with ${activeLevers.join(", ")}` : "";

  if (line.currentModel.id !== line.recommendedModel.id) {
    return `Switching from ${line.currentModel.name} to ${line.recommendedModel.name} satisfies your ${qualityLabel} quality bar for ${taskLabel}${leverPhrase}, saving ${formatCurrency(line.totalMonthlySavings)}/mo.`;
  }

  if (activeLevers.length > 0) {
    return `${line.currentModel.name} is already the lowest-cost model meeting your ${qualityLabel} bar for ${taskLabel}, with savings driven by ${activeLevers.join(", ")}.`;
  }

  return `${line.currentModel.name} is already operating at minimum cost for your ${qualityLabel} quality bar and current workload parameters.`;
}

interface ResultsDashboardProps {
  result: OptimizationResult;
  workloads?: readonly WorkloadLine[];
  isPublicReport?: boolean;
  shareUrl?: string;
}

export function ResultsDashboard({
  result,
  workloads,
  isPublicReport = false,
  shareUrl,
}: ResultsDashboardProps) {
  const isClient = useIsClient();
  const [copiedLink, setCopiedLink] = useState(false);

  // Price-drop alert state for low-savings (< $50/mo) workloads
  const [alertEmail, setAlertEmail] = useState("");
  const [alertStatus, setAlertStatus] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const [alertSubmitting, setAlertSubmitting] = useState(false);

  const workloadById = new Map((workloads ?? []).map((w) => [w.id, w]));

  const leverChartData = [
    {
      name: "Model Downgrade",
      shortName: "Downgrade",
      savings: Number(result.savingsByLever.modelDowngrade.toFixed(2)),
    },
    {
      name: "Prompt Caching",
      shortName: "Caching",
      savings: Number(result.savingsByLever.promptCaching.toFixed(2)),
    },
    {
      name: "Batch Pricing",
      shortName: "Batch",
      savings: Number(result.savingsByLever.batchPricing.toFixed(2)),
    },
    {
      name: "Smart Routing",
      shortName: "Routing",
      savings: Number(result.savingsByLever.smartRouting.toFixed(2)),
    },
    {
      name: "Committed Capacity",
      shortName: "Meterline 20%",
      savings: Number(
        result.savingsByLever.meterlineCommittedCapacity.toFixed(2)
      ),
    },
  ];

  async function handleCopyShareLink() {
    if (!shareUrl || typeof navigator === "undefined") return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  }

  async function handlePriceDropSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!workloads || workloads.length === 0) return;

    setAlertSubmitting(true);
    setAlertStatus(null);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workloads,
          results: result,
          email: alertEmail.trim(),
          intent: "price-drop-alert",
        }),
      });
      const payload = (await response.json()) as {
        id?: string;
        shareUrl?: string;
        error?: string;
      };
      if (!response.ok) {
        setAlertStatus({
          tone: "error",
          message:
            payload.error ||
            "Could not subscribe right now. Please try again later.",
        });
        return;
      }
      setAlertStatus({
        tone: "success",
        message: payload.shareUrl
          ? `Subscribed! We'll notify ${alertEmail.trim()} when provider rates drop. Snapshot saved at ${payload.shareUrl}`
          : `Subscribed! We'll notify ${alertEmail.trim()} when provider rates drop for your stack.`,
      });
      setAlertEmail("");
    } catch {
      setAlertStatus({
        tone: "error",
        message: "Network error while saving alert preference.",
      });
    } finally {
      setAlertSubmitting(false);
    }
  }

  const isHighSavings = result.totalMonthlySavings > 1000;
  const isAlreadyEfficient = result.totalMonthlySavings < 50;

  return (
    <div className="space-y-8">
      {/* Optional Share Header */}
      {shareUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-5 py-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              Shareable Audit Report
            </p>
            <p className="truncate font-mono text-sm text-zinc-700 dark:text-zinc-300">
              {shareUrl}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="min-h-11 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              {copiedLink ? "Copied Link" : "Copy Share Link"}
            </button>
            {isPublicReport ? (
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                Run Your Own Audit
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Headline Metrics */}
      <section aria-label="Cost optimization headline summary">
        <dl className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
            <dt className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Current Monthly Spend
            </dt>
            <dd className="mt-2 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-zinc-50">
              {formatCurrency(result.totalCurrentMonthlySpend)}
            </dd>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Published on-demand list pricing
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6 shadow-xs dark:border-emerald-900 dark:bg-emerald-950/30">
            <dt className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              Optimised Monthly Spend
            </dt>
            <dd className="mt-2 text-3xl font-bold tracking-tight text-emerald-700 sm:text-4xl dark:text-emerald-400">
              {formatCurrency(result.totalOptimizedMonthlySpend)}
            </dd>
            <p className="mt-1 text-xs text-emerald-800/80 dark:text-emerald-300/80">
              Saving {formatCurrency(result.totalMonthlySavings)}/mo (
              {result.savingsPercentage.toFixed(1)}%)
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-900 bg-zinc-950 p-6 text-white shadow-xs dark:border-emerald-700 dark:bg-zinc-900">
            <dt className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Annual Savings
            </dt>
            <dd className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {formatCurrency(result.totalAnnualSavings)}
            </dd>
            <p className="mt-1 text-xs text-zinc-300">
              12-month projected net reduction
            </p>
          </div>
        </dl>
      </section>

      {/* Conditional CTA */}
      {isHighSavings ? (
        <section
          aria-label="Meterline enterprise consultation"
          className="flex flex-col justify-between gap-4 rounded-2xl border border-emerald-400 bg-linear-to-r from-emerald-950 to-zinc-900 p-6 text-white shadow-sm md:flex-row md:items-center"
        >
          <div className="max-w-2xl space-y-1.5">
            <span className="inline-flex items-center rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
              High-Impact Opportunity (&gt; $1,000/mo)
            </span>
            <h2 className="text-xl font-bold text-white">
              Unlock {formatCurrency(result.totalAnnualSavings)}/yr in Verified
              Savings with Meterline
            </h2>
            <p className="text-sm text-zinc-300">
              At your volume, Meterline&apos;s committed capacity routing and
              prompt-caching gateway can lock in these reductions without code
              rewrites.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <a
              href={`mailto:founders@meterline.ai?subject=${encodeURIComponent(
                `TokenTrim Audit: ${formatCurrency(result.totalAnnualSavings)}/yr savings`
              )}`}
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Book a Call with Meterline
            </a>
          </div>
        </section>
      ) : null}

      {isAlreadyEfficient ? (
        <section
          aria-label="Efficiency assessment and price-drop alert"
          className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-900/70"
        >
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-1.5">
              <span className="inline-flex items-center rounded-full border border-zinc-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                Already Cost-Efficient (&lt; $50/mo savings)
              </span>
              <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                Your Current Setup Is Already Lean
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Total addressable savings are only{" "}
                {formatCurrency(result.totalMonthlySavings)}/mo right now, so a
                migration is not worth engineering overhead yet. Want a ping
                when providers cut prices on your models?
              </p>
            </div>

            {!isPublicReport && workloads && workloads.length > 0 ? (
              <form
                onSubmit={(e) => void handlePriceDropSignup(e)}
                className="flex w-full max-w-md flex-col gap-2 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <label
                    htmlFor="price-drop-email"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Tell me when prices drop for my stack
                  </label>
                  <input
                    id="price-drop-email"
                    name="priceDropEmail"
                    type="email"
                    required
                    value={alertEmail}
                    onChange={(e) => setAlertEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="mt-1 min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={alertSubmitting}
                  className="min-h-11 shrink-0 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  {alertSubmitting ? "Saving…" : "Notify Me"}
                </button>
              </form>
            ) : null}
          </div>

          {alertStatus ? (
            <p
              role={alertStatus.tone === "error" ? "alert" : "status"}
              aria-live="polite"
              className={
                alertStatus.tone === "success"
                  ? "mt-3 text-sm font-medium text-emerald-700 dark:text-emerald-400"
                  : "mt-3 text-sm font-medium text-red-700 dark:text-red-400"
              }
            >
              {alertStatus.message}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Recharts Savings by Lever Bar Chart */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              Monthly Savings by Optimisation Lever
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Calculated sequentially in strict order (Downgrade &rarr; Caching
              &rarr; Batch &rarr; Smart Routing &rarr; Meterline 20%) to prevent
              double-counting.
            </p>
          </div>
        </div>

        <div
          className="mt-6 h-[300px] w-full"
          role="img"
          aria-label="Bar chart showing monthly dollar savings from each optimization lever"
        >
          {isClient ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart
                data={leverChartData}
                margin={{ top: 12, right: 16, left: 8, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                <XAxis
                  dataKey="shortName"
                  tick={{ fontSize: 12, fill: "#52525b" }}
                  axisLine={{ stroke: "#d4d4d8" }}
                />
                <YAxis
                  tickFormatter={(val: number) => `$${val.toLocaleString()}`}
                  tick={{ fontSize: 12, fill: "#52525b" }}
                  axisLine={{ stroke: "#d4d4d8" }}
                  width={78}
                />
                <Tooltip
                  formatter={(value) => [
                    formatCurrency(Number(value ?? 0)),
                    "Monthly Savings",
                  ]}
                  labelFormatter={(label, payload) =>
                    payload?.[0]?.payload?.name ?? String(label)
                  }
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#d4d4d8",
                    fontSize: "13px",
                  }}
                />
                <Bar dataKey="savings" radius={[8, 8, 0, 0]}>
                  {leverChartData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={LEVER_COLORS[idx % LEVER_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-xl bg-zinc-100 text-sm text-zinc-500 dark:bg-zinc-900">
              Loading lever breakdown chart…
            </div>
          )}
        </div>

        {/* Screen-reader & quick-scan numerical legend */}
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-5 dark:border-zinc-800">
          {leverChartData.map((item) => (
            <div key={item.name} className="space-y-0.5">
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                {item.name}
              </dt>
              <dd className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {formatCurrency(item.savings)}/mo
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Per-Line Breakdown Cards & Top 3 Alternatives Table */}
      <section className="space-y-6">
        <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
          Per-Workload Recommendations ({result.lines.length})
        </h2>

        {result.lines.map((line, index) => {
          const sourceLine = workloadById.get(line.lineId);
          const tableCaptionId = `alt-table-caption-${line.lineId}`;

          return (
            <article
              key={line.lineId}
              className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-4 lg:flex-row lg:items-center dark:border-zinc-800">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      Line #{index + 1}
                    </span>
                    {sourceLine ? (
                      <>
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {TASK_NAMES[sourceLine.taskType]}
                        </span>
                        <span className="text-xs text-zinc-500 dark:text-zinc-400">
                          {formatCompactNumber(sourceLine.monthlyRequests)}{" "}
                          reqs/mo &middot; {sourceLine.avgInputTokens} in /{" "}
                          {sourceLine.avgOutputTokens} out tokens
                        </span>
                      </>
                    ) : null}
                  </div>

                  <p className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                    {line.currentModel.name} (
                    {formatCurrency(line.currentMonthlyCost)}/mo) &rarr;{" "}
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {line.recommendedModel.name} (
                      {formatCurrency(line.optimizedMonthlyCost)}/mo)
                    </span>
                  </p>
                </div>

                <div className="shrink-0 rounded-xl bg-emerald-50 px-4 py-2.5 text-left lg:text-right dark:bg-emerald-950/40">
                  <p className="text-xs font-medium uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                    Line Savings
                  </p>
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(line.totalMonthlySavings)}/mo
                  </p>
                  <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                    {formatCurrency(line.annualSavings)}/yr
                  </p>
                </div>
              </div>

              {/* One-sentence rationale */}
              <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                {buildOneSentenceReason(line, sourceLine)}
              </p>

              {/* Smart Routing Split Disclosure */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Smart Routing Split:
                </span>{" "}
                {line.smartRouting.reasoning}
              </div>

              {/* Top 3 Model Options Comparison Table */}
              <div>
                <h3
                  id={tableCaptionId}
                  className="mb-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                >
                  Top 3 Eligible Alternative Models
                </h3>
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby={tableCaptionId}
                  className="overflow-x-auto rounded-xl border border-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-zinc-800"
                >
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <caption className="sr-only">
                      Top 3 alternative models for {line.lineId}
                    </caption>
                    <thead className="bg-zinc-100 text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                      <tr>
                        <th scope="col" className="px-4 py-3">
                          Model
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Quality Tier
                        </th>
                        <th scope="col" className="px-4 py-3">
                          List Price ($/1M)
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Est. Monthly Cost
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Trade-off
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 bg-white dark:divide-zinc-800 dark:bg-zinc-950">
                      {line.alternatives.map((alt) => (
                        <tr key={alt.modelId}>
                          <th
                            scope="row"
                            className="px-4 py-3 font-semibold whitespace-nowrap text-zinc-900 dark:text-zinc-100"
                          >
                            {alt.name}{" "}
                            <span className="font-normal text-zinc-500 dark:text-zinc-400">
                              ({PROVIDER_NAMES[alt.provider]})
                            </span>
                          </th>
                          <td className="px-4 py-3 whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                            <span className="capitalize">{alt.tier}</span> &middot;{" "}
                            <span className="font-mono">{alt.qualityScore}/10</span>
                          </td>
                          <td className="px-4 py-3 font-mono whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                            ${alt.inputPricePer1M} / ${alt.outputPricePer1M}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold whitespace-nowrap text-zinc-900 dark:text-zinc-100">
                            {formatCurrency(alt.estimatedMonthlyCost)}/mo
                          </td>
                          <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                            {alt.tradeOff}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}

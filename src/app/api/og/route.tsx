import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import type { OptimizationResult } from "@/lib/costEngine";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatUsd(amount: number): string {
  const abs = Math.abs(amount);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: abs > 0 && abs < 100 ? 2 : 0,
    maximumFractionDigits: abs > 0 && abs < 100 ? 2 : 0,
  }).format(amount);
}

export async function GET(request: NextRequest) {
  const reportId = request.nextUrl.searchParams.get("id")?.trim();

  let currentMonthly: number | null = null;
  let optimizedMonthly: number | null = null;
  let monthlySavings: number | null = null;
  let annualSavings: number | null = null;
  let savingsPct: number | null = null;
  let lineCount: number | null = null;

  if (reportId && UUID_REGEX.test(reportId)) {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      // Strictly select only non-PII `results` column
      const { data } = await supabase
        .from("reports")
        .select("results")
        .eq("id", reportId)
        .maybeSingle();

      const results = data?.results as Partial<OptimizationResult> | undefined;
      if (
        results &&
        typeof results.totalMonthlySavings === "number" &&
        typeof results.totalAnnualSavings === "number"
      ) {
        currentMonthly =
          typeof results.totalCurrentMonthlySpend === "number"
            ? results.totalCurrentMonthlySpend
            : null;
        optimizedMonthly =
          typeof results.totalOptimizedMonthlySpend === "number"
            ? results.totalOptimizedMonthlySpend
            : null;
        monthlySavings = results.totalMonthlySavings;
        annualSavings = results.totalAnnualSavings;
        savingsPct =
          typeof results.savingsPercentage === "number"
            ? results.savingsPercentage
            : null;
        lineCount = Array.isArray(results.lines) ? results.lines.length : null;
      }
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#09090b",
          color: "#fafafa",
          padding: "56px 64px",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top Brand Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "12px",
                backgroundColor: "#059669",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "22px",
                fontWeight: 700,
                color: "#ffffff",
              }}
            >
              TT
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "28px", fontWeight: 700 }}>
                TokenTrim
              </span>
              <span style={{ fontSize: "16px", color: "#a1a1aa" }}>
                LLM Cost Optimizer by Meterline
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              borderRadius: "9999px",
              border: "1px solid #065f46",
              backgroundColor: "#022c22",
              padding: "8px 18px",
              fontSize: "16px",
              color: "#6ee7b7",
              fontWeight: 600,
            }}
          >
            {lineCount !== null
              ? `Anonymized Audit · ${lineCount} Workload${lineCount === 1 ? "" : "s"}`
              : "Deterministic LLM Cost Audit"}
          </div>
        </div>

        {/* Center Savings Hero */}
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <span
            style={{
              fontSize: "20px",
              color: "#34d399",
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "1.5px",
            }}
          >
            Projected Cost Savings
          </span>

          {monthlySavings !== null && annualSavings !== null ? (
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: "24px",
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: "76px", fontWeight: 800, color: "#ffffff" }}>
                {formatUsd(annualSavings)}/yr
              </span>
              <span style={{ fontSize: "34px", fontWeight: 600, color: "#6ee7b7" }}>
                ({formatUsd(monthlySavings)}/mo
                {savingsPct !== null ? ` · ${savingsPct.toFixed(1)}% off` : ""})
              </span>
            </div>
          ) : (
            <div style={{ fontSize: "64px", fontWeight: 800, color: "#ffffff" }}>
              Cut LLM Spend Without Guesswork
            </div>
          )}
        </div>

        {/* Bottom Metric Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #27272a",
            paddingTop: "28px",
          }}
        >
          {currentMonthly !== null && optimizedMonthly !== null ? (
            <div style={{ display: "flex", gap: "48px" }}>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: "15px", color: "#a1a1aa" }}>
                  Current Monthly Spend
                </span>
                <span style={{ fontSize: "28px", fontWeight: 700 }}>
                  {formatUsd(currentMonthly)}/mo
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: "15px", color: "#a1a1aa" }}>
                  Optimised Monthly Spend
                </span>
                <span
                  style={{
                    fontSize: "28px",
                    fontWeight: 700,
                    color: "#34d399",
                  }}
                >
                  {formatUsd(optimizedMonthly)}/mo
                </span>
              </div>
            </div>
          ) : (
            <span style={{ fontSize: "20px", color: "#d4d4d8" }}>
              18 Models · 6 Providers · Zero Double-Counting
            </span>
          )}

          <span style={{ fontSize: "18px", color: "#71717a" }}>
            tokentrim.meterline.ai
          </span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}

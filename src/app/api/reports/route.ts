import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { calculateOptimization } from "@/lib/costEngine";
import { createReportRequestSchema } from "@/lib/reportSchema";
import { getAppBaseUrl, getSupabaseAdmin } from "@/lib/supabaseAdmin";

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT_MAX_REQUESTS = 10;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const globalForReports = globalThis as typeof globalThis & {
  __tokentrimReportRateLimits?: Map<string, RateLimitBucket>;
};

function getRateLimitBuckets(): Map<string, RateLimitBucket> {
  if (!globalForReports.__tokentrimReportRateLimits) {
    globalForReports.__tokentrimReportRateLimits = new Map();
  }
  return globalForReports.__tokentrimReportRateLimits;
}

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

function formatUsd(amount: number): string {
  const abs = Math.abs(amount);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: abs > 0 && abs < 100 ? 2 : 0,
    maximumFractionDigits: abs > 0 && abs < 100 ? 2 : 0,
  }).format(amount);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeErrorDetails(raw: string): string {
  return raw
    .replace(/([?&]key=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/(Bearer\s+|re_)[A-Za-z0-9._-]+/gi, "$1[REDACTED]")
    .slice(0, 600);
}

export async function POST(request: NextRequest) {
  // 1. In-memory IP rate limiting (10 requests / hour per IP)
  const now = Date.now();
  const buckets = getRateLimitBuckets();
  for (const [ip, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(ip);
    }
  }

  const clientIp = getClientIp(request);
  const existing = buckets.get(clientIp);
  if (existing && existing.resetAt > now) {
    if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
      const retryAfter = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000)
      );
      return NextResponse.json(
        {
          error:
            "Too many report requests from this IP. Please try again later.",
        },
        { status: 429, headers: { "Retry-After": String(retryAfter) } }
      );
    }
    existing.count += 1;
  } else {
    buckets.set(clientIp, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  }

  // 2. Parse & validate request body with Zod
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch (error) {
    return NextResponse.json(
      {
        error: "Invalid JSON request body.",
        details: sanitizeErrorDetails(
          error instanceof Error ? error.message : String(error)
        ),
      },
      { status: 400 }
    );
  }

  const parsed = createReportRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      { error: firstIssue?.message || "Invalid report submission payload." },
      { status: 400 }
    );
  }

  const { workloads, email, companyName, role, spendBand, intent } = parsed.data;

  // Recompute deterministically on the server so saved reports cannot be spoofed
  const authoritativeResults = calculateOptimization(workloads);

  // 3. Persist to Supabase `reports` table
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "Report storage is not configured on this server (missing Supabase credentials).",
        details:
          "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.",
      },
      { status: 503 }
    );
  }

  const reportId = crypto.randomUUID();
  try {
    const { error: insertError } = await supabase.from("reports").insert({
      id: reportId,
      email,
      company_name: companyName || null,
      role: role || null,
      spend_band: spendBand || null,
      workload: workloads,
      results: authoritativeResults,
    });

    if (insertError) {
      console.error("Supabase insert error:", insertError);
      const rawDetails = [
        insertError.code ? `[${insertError.code}]` : "",
        insertError.message,
        insertError.hint ? `(${insertError.hint})` : "",
      ]
        .filter(Boolean)
        .join(" ");
      return NextResponse.json(
        {
          error: "Failed to save report to Supabase. Please try again.",
          details: sanitizeErrorDetails(rawDetails || String(insertError)),
        },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error("Supabase insert exception:", error);
    return NextResponse.json(
      {
        error: "Failed to save report to Supabase. Please try again.",
        details: sanitizeErrorDetails(
          error instanceof Error ? error.message : String(error)
        ),
      },
      { status: 500 }
    );
  }

  const baseUrl = getAppBaseUrl(request.nextUrl.origin);
  const shareUrl = `${baseUrl}/r/${reportId}`;

  // 4. Send transactional email via Resend
  let emailSent = false;
  let emailNotice: string | undefined;
  let emailDetails: string | undefined;

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    try {
      const resend = new Resend(resendApiKey);
      const fromAddress =
        process.env.RESEND_FROM_EMAIL?.trim() ||
        "TokenTrim <onboarding@resend.dev>";
      const monthlySavings = formatUsd(authoritativeResults.totalMonthlySavings);
      const annualSavings = formatUsd(authoritativeResults.totalAnnualSavings);
      const safeShareUrl = escapeHtml(shareUrl);

      const subject =
        intent === "price-drop-alert"
          ? "TokenTrim: Stack Price-Drop Alerts Enabled + Audit Link"
          : `Your TokenTrim LLM Audit: ${annualSavings}/yr Projected Savings`;

      const { error: resendError } = await resend.emails.send({
        from: fromAddress,
        to: email,
        subject,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; color: #18181b; line-height: 1.6;">
            <h1 style="font-size: 20px; margin-bottom: 8px;">TokenTrim Cost Optimization Report</h1>
            <p style="color: #52525b; margin-top: 0;">
              ${
                intent === "price-drop-alert"
                  ? "We've recorded your stack for price-drop alerts and saved your current baseline audit."
                  : `Your deterministic audit identified <strong>${escapeHtml(monthlySavings)}/month</strong> (<strong>${escapeHtml(annualSavings)}/year</strong>) in potential LLM spend savings.`
              }
            </p>
            <p style="margin: 24px 0;">
              <a href="${safeShareUrl}" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 20px; border-radius: 8px;">
                View Shareable Report
              </a>
            </p>
            <p style="font-size: 13px; color: #71717a;">
              Direct link: <a href="${safeShareUrl}">${safeShareUrl}</a><br/>
              Note: Shared links strip your email and company name automatically.
            </p>
          </div>
        `,
      });

      if (resendError) {
        console.error("Resend API error:", resendError);
        emailNotice =
          "Report saved, but email delivery failed in current Resend configuration.";
        emailDetails = sanitizeErrorDetails(
          resendError.message || String(resendError)
        );
      } else {
        emailSent = true;
      }
    } catch (error) {
      console.error("Resend exception:", error);
      emailNotice =
        "Report saved, but transactional email could not be delivered.";
      emailDetails = sanitizeErrorDetails(
        error instanceof Error ? error.message : String(error)
      );
    }
  } else {
    emailNotice =
      "Report saved, but RESEND_API_KEY is not configured so no email was sent.";
  }

  return NextResponse.json(
    {
      id: reportId,
      shareUrl,
      emailSent,
      ...(emailNotice ? { emailNotice } : {}),
      ...(emailDetails ? { details: emailDetails } : {}),
    },
    { status: 201 }
  );
}

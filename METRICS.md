# TokenTrim — Product & Growth Metrics

## North Star Metric (Not DAU)
**Monthly Qualified Savings Identified (`$/mo` across unique saved audits with `>= $1,000/mo` addressable savings).**

Daily Active Users (DAU) is the wrong North Star for TokenTrim: LLM cost auditing is an episodic FinOps workflow, not a daily habit. An engineering lead who runs one accurate audit, saves `$8,000/month`, and books a Meterline call is a massive success even if they never revisit the calculator for 90 days. Measuring qualified monthly dollars of addressable waste surfaced directly tracks real customer value delivered and Meterline pipeline creation.

---

## 3 Core Input Metrics
1. **Audit Completion Rate (`%`):** Share of landing-page visitors who submit `"Calculate Savings"` with valid workload lines (measures intake friction across AI parsing vs. manual entry).
2. **Report Save & Share Rate (`%`):** Share of completed audits that click `"Save & Email Shareable Report"` (`/api/reports`) or copy `/r/[id]` (measures trust in the deterministic math and internal champion sharing).
3. **High-Savings Call Conversion (`%`):** Share of `> $1,000/month` savings reports that click **"Book a Call with Meterline"** (measures alignment between TokenTrim's recommendations and commercial demand).

---

## What to Instrument First
Instrument five lightweight, PII-free events before any paid promotion:
1. `intake_parsed` (`success | fallback`, `lineCount`, `inferredFieldCount`, `latencyMs`)
2. `savings_calculated` (`lineCount`, `currentMonthlySpend`, `totalMonthlySavings`, `topLever`)
3. `report_saved` (`intent: full-report | price-drop-alert`, `totalMonthlySavings`)
4. `cta_clicked` (`ctaType: book-call | price-drop-alert | copy-share-link`)
5. `public_report_viewed` (`reportId`, `referrer`)

---

## Pivot Trigger Metric
If, after **500 completed audits** from usage-based API teams, **fewer than 5%** of `> $1,000/month` audits click `"Book a Call"` **OR** **fewer than 10%** of all completed audits save/share a report, stop investing in the standalone web calculator. Pivot to either:
- **(a) Automated GitHub/CI Cost Linter:** Scanning LLM SDK calls in pull requests before code ships, or
- **(b) Direct Meterline Gateway Shadow Proxy:** Zero-config telemetry auditing without manual form entry.

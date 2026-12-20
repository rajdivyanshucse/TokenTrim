# TokenTrim & Meterline — Unit Economics

## Meterline Customer LTV Assumptions
TokenTrim acts as a high-intent diagnostic wedge for **Meterline** (LLM routing, caching gateway, and committed-capacity platform). Because TokenTrim targets usage-based engineering teams rather than consumer subscribers, LTV is modeled conservatively on mid-market API spenders:

- **Average pre-optimization customer LLM spend:** `$10,000/month` (`$120,000/year`).
- **Average addressable savings via TokenTrim:** `45%` (`$4,500/month` saved; `$5,500/month` net spend).
- **Meterline monetization (ARPA):** `$750/month` (`$9,000` ACV), reflecting a platform fee plus committed-capacity margin (~`16.7%` of customer savings delivered, leaving the customer with `$3,750/month` net savings—a 5x ROI).
- **Gross Margin:** `75%` after gateway infrastructure, telemetry storage, and support costs.
- **Gross Profit per Customer per Month:** `$750 × 0.75 = $562.50/month`.
- **Average Retention:** `24 months` (`~4.17%` monthly logo churn; low switching cost is offset by embedded routing and committed capacity contracts).
- **Customer LTV (Gross-Profit Basis):** `$562.50 × 24 = $13,500` (`$18,000` revenue LTV).

## CAC by GTM Channel
- **Organic Communities (Show HN, LangChain Discord, `r/LocalLLaMA`):** `$0` media spend; ~30 hours/month founder engineering/content time valued at `$150/hr` (`$4,500`) yielding ~18 customers/quarter (`6/month`) -> **`~$750` blended CAC** (early months drop toward **`~$250` CAC** once Show HN / SEO articles compound).
- **Anonymized Outbound Teardowns (YC/startup Slack & LinkedIn):** ~2 hours of tailored audit prep per prospect at `$150/hr` with a `25%` call-to-close -> **`~$1,200` CAC** (reserved for `> $10k/mo` spend accounts).
- **Meterline Routed Gateway Telemetry Upsell (Meterline-Only Channel):** Automated waste reports sent to active free/sandbox gateway users incur near-zero marginal acquisition cost -> **`~$100` CAC** (email/automation overhead only).

## Report -> Call -> Paid Conversion Funnel Math
For every **1,000 completed TokenTrim audits**:
1. **Saved & Emailed Reports (`/r/[id]`):** `25%` save and share internally = **250 reports**.
2. **Qualified High-Savings Leads (`> $1,000/mo` CTA triggered):** `30%` of saved reports = **75 qualified leads**.
3. **Booked Meterline Calls:** `25%` of qualified leads book a call = **18.75 (~19) calls**.
4. **Closed-Won Paid Customers:** `30%` close rate = **~5.6 (~6) new paying customers per 1,000 audits** (`0.56%` end-to-end audit-to-paid conversion).

At `$562.50/month` gross profit per customer and `~$500` blended CAC across organic + gateway channels, **CAC payback is under 1 month (`0.89 months`)**, with a **27:1 LTV:CAC ratio** (leaving ample room for paid acquisition once organic saturates).

## What Must Be True to Reach $1M ARR in 18 Months
At `$9,000` ACV (`$750/month`), `$1,000,000 ARR` requires **112 active paying customers** at Month 18. Accounting for `~15%` cumulative churn over 18 months, Meterline must close **~130 gross new customers** (`~7.2` new customers/month on average, ramping from `2/month` in Q1 to `12/month` by Q6).

Four conditions must hold true:
1. **Audit Throughput:** TokenTrim must reach **~2,100 completed audits/month** by Month 12 (or capture higher-ACV `$24k/yr` enterprise accounts requiring only `42` net logos).
2. **Quality Confidence:** Teams must verify that recommended downgrades (`good-enough` / `cheapest`) hold on their real evals, sustaining the `30%` call-to-paid close rate.
3. **Gateway Lock-In:** At least `50%` of customers must adopt Meterline's gateway (for automatic caching/smart routing) rather than manually copy-pasting model IDs.
4. **Spend Expansion Offset:** Net dollar retention stays `>= 105%` as customers' AI token volume grows faster than per-token price deflation.

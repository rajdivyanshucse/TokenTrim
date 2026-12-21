## Day 1
2026-12-16
**Hours worked:** 2
**Shipped today:** Initialized Next.js TypeScript project, defined core workload types, compiled 18-model dataset across 6 providers, and documented PRICING_SOURCES.md and MODEL_TIERS.md.
**Learned:** How prompt caching and batch discounts vary significantly across providers (e.g., Anthropic cache write vs read pricing vs OpenAI automatic prefix caching).
**Stuck on:** Deciding objective quality tier cutoffs across 6 distinct task types without overcomplicating the schema.
**Tomorrow:** Implement the deterministic cost calculation engine (`costEngine.ts`) with strict lever ordering to prevent double-counting, plus unit tests and GitHub Actions CI.

## Day 2
2026-12-17
**Hours worked:** 2
**Shipped today:** Implemented the deterministic `costEngine.ts` with 5-lever sequential ordering, installed Vitest with unit tests in `tests/costEngine.test.ts`, and added GitHub Actions CI (`.github/workflows/ci.yml`).
**Learned:** Enforcing strict lever ordering (downgrade -> caching on recommended model -> batch on remaining cost -> smart routing -> Meterline 20% discount) mathematically guarantees zero double-counting via telescoping sums.
**Stuck on:** Calibrating prompt cache hit-rate assumptions for providers with cache-write surcharges (like Anthropic) without overstating savings on low-frequency workloads.
**Tomorrow:** Build the interactive TokenTrim UI components and workload editor in Next.js App Router wired to `calculateOptimization`.

## Day 3
2026-12-18
**Hours worked:** 3
**Shipped today:** Built multi-line manual workload form with localStorage persistence, plain-English AI intake API route (/api/parse-workload) with Zod schema validation, IP rate limiting, $5/day spend cap, graceful fallback to manual form, 3 intake validation unit tests, and PROMPTS.md.
**Learned:** How to separate LLM parsing from deterministic cost calculation and handle invalid/missing LLM outputs safely without breaking the user flow.
**Stuck on:** Tuning the intake prompt so it flags inferred token counts clearly without hallucinating unsupported model IDs.
**Tomorrow:** Build the Results Dashboard UI with headline savings, lever breakdown chart, Supabase/Neon lead capture + Resend email, and shareable /r/[id] URL with dynamic OG image.

## Day 4
2026-12-19
**Hours worked:** 3
**Shipped today:** Built the Results Dashboard UI with Recharts lever breakdown, conditional >$1,000 and <$50 CTAs, Supabase lead/report storage, Resend transactional email route (/api/reports), public shareable URL (/r/[id]) stripping PII, and dynamic OG image (/api/og).
**Learned:** How to strip sensitive fields on public share routes and generate dynamic social preview cards using next/og.
**Stuck on:** Making sure the Recharts responsive container renders cleanly without hydration warnings on mobile.
**Tomorrow:** Complete 2 remaining real customer conversations, write all 5 entrepreneurial docs (GTM, UNIT_ECONOMICS, CUSTOMER_CONVERSATIONS, LANDING_COPY, METRICS), and ship one UI improvement based on interview feedback.

## Day 5
2026-12-20
**Hours worked:** 2
**Shipped today:** Drafted GTM.md, UNIT_ECONOMICS.md, LANDING_COPY.md, and METRICS.md based on real user research insights (excluding flat-rate freelancers from ICP). Started CUSTOMER_CONVERSATIONS.md with Conversation 1 (Aditya Wagh).
**Learned:** Freelancers on fixed consumer plans (Claude Pro/ChatGPT Plus) don't track token spend; TokenTrim's true ICP is teams on pay-per-token production API billing.
**Stuck on:** Waiting on 2 more replies from LinkedIn outreach to complete all 3 real customer conversations.
**Tomorrow:** Complete remaining 2 customer interviews, deploy to Vercel, run Lighthouse audit, finalize ARCHITECTURE.md, TESTS.md, RETRO.md, README.md, record demo video, and submit.

## Day 6
2026-12-21
**Hours worked:** 4
**Shipped today:** Debugged and fixed production `/api/parse-workload` (resolved 503 missing env, 502/404 model mismatch, and 504 timeout by switching to `gemini-flash-lite-latest` with `maxDuration = 30`, verified ~1.4s 200 OK response). Verified mobile Lighthouse scores (100/96/100/100) and finalized ARCHITECTURE.md, TESTS.md, RETRO.md, and README.md.
**Learned:** How to inspect Vercel runtime logs, benchmark model endpoints directly via PowerShell, and bound LLM latency in serverless routes without hurting graceful fallback UX.
**Stuck on:** Pinned Gemini model IDs returning 404 on the `v1beta` endpoint and `gemini-flash-latest` hitting Vercel timeouts before switching to `gemini-flash-lite-latest`.
**Tomorrow:** Assignment submitted — rotate test API key and prepare to walk through the codebase and unit economics in Round 2.

# TokenTrim — LLM Cost Optimizer by Meterline

TokenTrim is a deterministic LLM cost auditing tool built for **engineering leads, CTOs, and technical founders running production AI workloads on usage-based, pay-per-token API billing**. Enter workloads in plain English or via the multi-line editor to model savings across 18 real models and 6 providers without double-counting—and generate anonymized, shareable `/r/[id]` optimization reports.

- **Live App (Vercel):** https://tokentrim.vercel.app *(replace with your deployed production URL if different)*
- **Demo Walkthrough:** [Watch Demo Video](YOUR_VIDEO_LINK)

---

## Screenshots

| Landing & Workload Intake Form | Deterministic Results Dashboard |
| :---: | :---: |
| ![TokenTrim landing form](screenshots/landing-form.png) | ![TokenTrim results dashboard](screenshots/results-dashboard.png) |

| Shareable Anonymized Report (`/r/[id]`) | Mobile Lighthouse Audit |
| :---: | :---: |
| ![TokenTrim shareable report](screenshots/shareable-report.png) | ![TokenTrim mobile Lighthouse scores](screenshots/lighthouse-mobile.png) |

---

## Quick Start

### 1. Install & Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 2. Run Automated Tests, Lint & Typecheck

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

### 3. Environment Variables

Create `.env.local` (locally) or configure these in **Vercel → Project Settings → Environment Variables** (never commit real secrets):

```bash
# AI Intake Parser (configure at least one; falls back to manual entry if unset)
GEMINI_API_KEY=your_gemini_api_key
# OPENAI_API_KEY=your_openai_api_key
DAILY_AI_SPEND_CAP_USD=5

# Supabase Report Storage (`reports` table — see supabase/reports_schema.sql)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# Resend Transactional Email
RESEND_API_KEY=re_your_resend_api_key
RESEND_FROM_EMAIL=TokenTrim <reports@yourdomain.com>

# Canonical App URL for /r/[id] links and Open Graph image URLs
NEXT_PUBLIC_APP_URL=https://your-deployment.vercel.app
```

*(Create the `reports` table in Supabase using [`supabase/reports_schema.sql`](supabase/reports_schema.sql) before saving live reports.)*

### 4. Deploy to Vercel

1. Push this repository to GitHub (`main` runs CI via [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).
2. Import the `tokentrim` directory in Vercel (`Framework Preset: Next.js`).
3. Add the environment variables above to **Production** and **Preview** environments and deploy.

---

## Key Decisions & Trade-offs

1. **Strict Sequential Lever Ordering vs. Multiplicative / Parallel Discounts:** Applied `Model Downgrade -> Prompt Caching (on recommended model) -> Batch Pricing -> Smart Routing -> Meterline 20% Committed Capacity` in [`src/lib/costEngine.ts`](src/lib/costEngine.ts). Parallel discounts look larger on paper but double-count savings; sequential telescoping guarantees `currentSpend - sum(levers) === optimizedSpend`.
2. **LLM Isolated to Intake Only (Never Cost Math):** Plain-English parsing in `/api/parse-workload` outputs structured JSON validated by `intakeSchema.safeParse()`, flagging guessed fields with `"Inferred"` badges in `WorkloadForm.tsx`. Keeping LLMs out of pricing math eliminates arithmetic hallucinations and falls back seamlessly to manual entry on timeouts or rate/spend caps.
3. **Server-Side Recomputation & Column-Projected Public Reports:** `POST /api/reports` ignores client-calculated totals and recomputes `calculateOptimization(workloads)` on the server before saving, preventing tampered OG savings cards. Public `/r/[id]` pages select only `id, workload, results, created_at` so `email`, `company_name`, `role`, and `spend_band` never reach the RSC payload.
4. **`useSyncExternalStore` for `localStorage` Persistence:** Hydrating `localStorage` inside `useEffect` violates React 19's `react-hooks/set-state-in-effect` rule and risks hydration mismatches. Implementing a tiny `useSyncExternalStore` wrapper in `WorkloadForm.tsx` keeps SSR/CSR hydration deterministic and adds cross-tab synchronization with zero extra dependencies.
5. **In-Memory Rate & Spend Caps for MVP Velocity:** `/api/parse-workload` and `/api/reports` use `globalThis` in-memory IP buckets and a `$5/day` UTC spend tracker instead of introducing Redis on Day 3. This keeps the MVP zero-ops and easy to swap for Upstash Redis when scaling across serverless regions (documented in [`ARCHITECTURE.md`](ARCHITECTURE.md)).

---

## Documentation Index

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — System diagram, data flow, cost guardrails, and 10k/day scaling plan
- [`PRICING_SOURCES.md`](PRICING_SOURCES.md) — Verified 2026-12-16 pricing across 18 models and 6 providers
- [`MODEL_TIERS.md`](MODEL_TIERS.md) — Quality tier cutoffs and benchmark anchors
- [`PROMPTS.md`](PROMPTS.md) — Exact intake system prompt, Zod schema, and edge-case fixes
- [`TESTS.md`](TESTS.md) — Automated Vitest suite breakdown (`npm test`)
- [`GTM.md`](GTM.md), [`UNIT_ECONOMICS.md`](UNIT_ECONOMICS.md), [`METRICS.md`](METRICS.md), [`LANDING_COPY.md`](LANDING_COPY.md), [`CUSTOMER_CONVERSATIONS.md`](CUSTOMER_CONVERSATIONS.md) — Product & go-to-market docs
- [`RETRO.md`](RETRO.md) & [`BUILD_LOG.md`](BUILD_LOG.md) — Engineering retrospective and 6-day build log

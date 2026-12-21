# TokenTrim — LLM Cost Optimizer by Meterline

TokenTrim is a deterministic LLM cost auditing tool built for **engineering leads, CTOs, and technical founders running production AI workloads on usage-based, pay-per-token API billing**. Describe workloads in plain English or enter them in the multi-line editor to model savings across 18 real models and 6 providers without double-counting—and generate anonymized, shareable `/r/[id]` optimization reports.

- **Live App (Vercel):** [https://token-trim-alpha.vercel.app](https://token-trim-alpha.vercel.app)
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

### 2. Run Automated Tests, Lint, Typecheck & Build

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

### 3. Environment Variables

Create `.env.local` locally or configure these in **Vercel → Project Settings → Environment Variables** (never commit real secrets):

```bash
# AI Intake Parser (configure GEMINI_API_KEY or OPENAI_API_KEY; falls back to manual entry if unset)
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
NEXT_PUBLIC_APP_URL=https://token-trim-alpha.vercel.app
```

*(Create the `reports` table in Supabase using [`supabase/reports_schema.sql`](supabase/reports_schema.sql) before saving live reports.)*

### 4. Deploy to Vercel

1. Push this repository to GitHub (`main` runs CI via [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).
2. Import the `tokentrim` repository in Vercel (`Framework Preset: Next.js`).
3. Add the environment variables above to **Production** and **Preview** environments and deploy.

---

## Decisions

1. **Strict Sequential Lever Ordering vs. Parallel Discounts:** Applied `Model Downgrade -> Prompt Caching (on recommended model) -> Batch Pricing -> Smart Routing -> Meterline 20% Committed Capacity` in [`src/lib/costEngine.ts`](src/lib/costEngine.ts). Parallel discounts inflate headline numbers by double-counting; sequential telescoping guarantees `currentSpend - sum(levers) === optimizedSpend`.
2. **LLM Isolated to Intake Only (`gemini-flash-lite-latest`) vs. AI-Computed Pricing:** Plain-English parsing in `/api/parse-workload` outputs structured JSON validated by `intakeSchema.safeParse()`, flagging guessed values with `"Inferred"` badges in `WorkloadForm.tsx`. Choosing `gemini-flash-lite-latest` with `responseMimeType: "application/json"` and `maxDuration = 30` keeps latency around `~1.4s` while guaranteeing zero LLM arithmetic hallucinations and falling back cleanly to manual entry on error.
3. **Server-Side Recomputation & Column-Projected Public Reports:** `POST /api/reports` ignores client-supplied totals and recomputes `calculateOptimization(workloads)` on the server before saving, preventing spoofed `/api/og` cards. Public `/r/[id]` pages select only `id, workload, results, created_at` so `email`, `company_name`, `role`, and `spend_band` never enter the RSC payload.
4. **`useSyncExternalStore` over `useEffect` for `localStorage` Persistence:** Hydrating `localStorage` inside `useEffect` triggers React 19's `react-hooks/set-state-in-effect` error and risks hydration mismatches. Implementing a `useSyncExternalStore` store in `WorkloadForm.tsx` keeps SSR/CSR hydration clean and adds cross-tab synchronization with zero dependencies.
5. **In-Memory Rate & Spend Caps for MVP Velocity vs. Redis:** `/api/parse-workload` and `/api/reports` use `globalThis` in-memory IP buckets and a `$5/day` UTC spend cap instead of adding Redis infrastructure on Day 3. This keeps the MVP zero-ops while preserving a clean swap path to Upstash Redis at 10k reports/day (detailed in [`ARCHITECTURE.md`](ARCHITECTURE.md)).

---

## Documentation Index

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — System diagram, data flow, cost/latency guardrails, and 10k/day scaling plan
- [`PRICING_SOURCES.md`](PRICING_SOURCES.md) — Verified 2026-12-16 pricing across 18 models and 6 providers
- [`MODEL_TIERS.md`](MODEL_TIERS.md) — Quality tier cutoffs and benchmark anchors
- [`PROMPTS.md`](PROMPTS.md) — Exact intake system prompt, Zod schema, and edge-case fixes
- [`TESTS.md`](TESTS.md) — Automated Vitest suite breakdown (`npm test`)
- [`GTM.md`](GTM.md), [`UNIT_ECONOMICS.md`](UNIT_ECONOMICS.md), [`METRICS.md`](METRICS.md), [`LANDING_COPY.md`](LANDING_COPY.md), [`CUSTOMER_CONVERSATIONS.md`](CUSTOMER_CONVERSATIONS.md) — Product & go-to-market docs
- [`RETRO.md`](RETRO.md) & [`BUILD_LOG.md`](BUILD_LOG.md) — Engineering retrospective and 6-day build log

# TokenTrim — System Architecture

TokenTrim is a deterministic LLM cost optimization web application built with Next.js App Router, TypeScript, Tailwind CSS, Supabase, Resend, and Vercel.

---

## 1. System Diagram

```mermaid
flowchart LR
  Browser["Browser Client (WorkloadForm & ResultsDashboard)"]
  LS["Browser localStorage (tokentrim.workload.v1)"]
  ParseAPI["POST /api/parse-workload (maxDuration=30, Rate Limit, $5/day Cap)"]
  AI["Gemini AI Intake (gemini-flash-lite-latest, ~1.4s JSON)"]
  Zod["Zod Gate (intakeSchema.safeParse)"]
  Engine["Deterministic costEngine.ts (5-Lever Math)"]
  ReportsAPI["POST /api/reports (Server Recompute + Lead Save)"]
  DB["Supabase Postgres (reports table)"]
  Resend["Resend Transactional Email"]
  SharePage["GET /r/[id] (PII-Stripped Public Report)"]
  OG["GET /api/og (next/og ImageResponse)"]

  Browser <-->|Sync state| LS
  Browser -->|Plain-English text| ParseAPI
  ParseAPI -->|Capped 1000-char prompt + 20s AbortController| AI
  AI -->|Raw JSON| Zod
  Zod -->|Validated WorkloadLine[] + inferredFields| Browser
  Browser -->|Workload lines| Engine
  Engine -->|OptimizationResult| Browser
  Browser -->|Workloads + email + optional meta| ReportsAPI
  ReportsAPI -->|Authoritative recalc| Engine
  ReportsAPI -->|Insert full row| DB
  ReportsAPI -->|Email /r/[id] link| Resend
  SharePage -->|Select non-PII columns only| DB
  SharePage -->|Render public audit| Engine
  SharePage -->|og:image metadata| OG
  OG -->|Select results only| DB
```

---

## 2. Step-by-Step Data Flow

1. **Plain-English Intake (Optional):** A user enters up to `1,000` characters in `WorkloadForm.tsx` and clicks **Parse Workload**, or configures workload lines directly in the manual editor (persisted via `useSyncExternalStore` in `localStorage`).
2. **Server Guardrails & Gemini Parsing (`/api/parse-workload`):**
   - Validates input length (`<= 1,000` chars) with `parseWorkloadRequestSchema`.
   - Enforces an in-memory IP rate limit (`10` requests/hour per IP) and a UTC daily AI spend cap (`DAILY_AI_SPEND_CAP_USD`, default `$5.00/day`).
   - Calls Gemini `gemini-flash-lite-latest` (`v1beta` `generateContent` with `responseMimeType: "application/json"`, `temperature: 0`, `maxOutputTokens: 1024`) inside a `20,000 ms` `AbortController` timeout and `export const maxDuration = 30;` Vercel function budget (or `gpt-4o-mini` if `OPENAI_API_KEY` is configured).
3. **Strict Zod Gate (`src/lib/intakeSchema.ts`):** Strips any accidental code fences, parses JSON, and validates strictly with `intakeSchema.safeParse()`, enforcing `[0, 1]` share bounds, exact 18-model catalog membership (`getModelById`), provider-model alignment, and valid `inferredFields` line references. Any timeout, HTTP error, missing key, or validation failure returns `{ ok: false, fallbackToManual: true }` so the UI drops seamlessly into manual entry.
4. **Deterministic Cost Engine (`src/lib/costEngine.ts`):** Clicking **Calculate Savings** runs `calculateOptimization()` synchronously in strict sequential lever order (`Model Downgrade -> Prompt Caching on recommended model -> Batch Pricing on remaining cost -> Smart Routing -> Meterline 20% Committed Capacity`) with zero LLM involvement. `ResultsDashboard.tsx` renders headline savings, a Recharts lever bar chart, per-line cards, top-3 alternatives tables, and conditional CTAs (`> $1,000/mo` Book a Call; `< $50/mo` price-drop alert).
5. **Report Persistence & Email (`/api/reports`):** Validates the lead-capture payload with `createReportRequestSchema`, enforces IP rate limiting (`10`/hour), **recomputes `calculateOptimization(workloads)` on the server** so figures cannot be spoofed, inserts into Supabase `reports` with a generated UUID, emails the shareable link via Resend, and returns `{ id, shareUrl }`.
6. **Anonymized Public Sharing (`/r/[id]` & `/api/og`):** `/r/[id]/page.tsx` queries Supabase selecting **only** `id, workload, results, created_at` (never `email`, `company_name`, `role`, or `spend_band`), wraps dynamic data fetching inside `<Suspense>` for Next.js 16 Cache Components, and points Open Graph / Twitter metadata to `/api/og?id=<id>` (`ImageResponse` PNG).

---

## 3. Stack Justification

- **Next.js 16 (App Router) + TypeScript:** Co-locates server API routes, SSR public share pages (`/r/[id]`), and dynamic `next/og` image generation in a single repository with end-to-end type safety across `WorkloadLine` and `OptimizationResult`.
- **Tailwind CSS:** Delivers rapid, responsive layouts and accessible form/table states (`focus-visible`, `user-invalid`) with minimal CSS bundle overhead.
- **Supabase (Postgres):** Provides managed Postgres `jsonb` storage for structured `workload` and `results` snapshots with strict column-level projection on public reads.
- **Resend:** Clean TypeScript SDK for reliable transactional delivery of shareable report links without maintaining SMTP infrastructure.
- **Vercel:** Zero-config Next.js deployment, automatic preview environments, and edge-cached static shells for `/` and `/r/[id]`.

---

## 4. Bounding LLM Cost & Latency

- **Input Cap:** `MAX_INTAKE_INPUT_LENGTH = 1000` enforced in both `<textarea maxLength={1000}>` and `parseWorkloadRequestSchema`.
- **IP Rate Limiting:** `10` AI parse requests/hour/IP (`429` with `Retry-After`).
- **Hard Daily Spend Cap:** In-memory UTC daily tracker enforces `DAILY_AI_SPEND_CAP_USD` (`$5.00/day` default) pre-flight and accumulates token spend post-call (`429` once exceeded).
- **Fast Model + Bounded Timeouts:** Uses `gemini-flash-lite-latest` (`~1.4s` structured JSON response with `responseMimeType: "application/json"`), backed by `export const maxDuration = 30;` and a `20,000 ms` `AbortController` timeout (`fetchWithTimeout`).
- **Graceful Fallback & Zero AI in Cost Math:** Missing API keys, upstream errors, timeouts, or Zod rejections return structured fallback JSON so users continue immediately in the manual form; LLMs never compute token prices, discounts, or savings.

---

## 5. Scaling to 10,000 Reports / Day

At `10,000` reports/day (`~7` reports/min average, `50+` req/min bursts), the current MVP bottlenecks would be upgraded as follows:
1. **Upstash / Redis Rate Limiting & Spend Tracking:** Replace in-memory `globalThis` `Map`s with **Upstash Redis** sliding-window counters so IP limits and the `$5/day` AI spend cap stay consistent across horizontally scaled serverless instances.
2. **Database Indexing & Read Replicas:** Add B-tree indexes on `reports(created_at desc)` and `reports(email)`, route `/r/[id]` and `/api/og` reads through **Supavisor** connection pooling or Postgres read replicas, and enforce Row Level Security (RLS).
3. **CDN Caching for OG Images:** Because saved `/r/[id]` reports are immutable snapshots, add `Cache-Control: public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400` on `/api/og?id=...` so Twitter/LinkedIn crawlers hit Vercel's CDN rather than re-rendering `resvg` PNGs.
4. **Background Queue for Resend Emails:** Offload Resend email dispatch to an async queue (e.g., **Upstash QStash** or **Inngest**) so `POST /api/reports` returns `{ id, shareUrl }` immediately after the Supabase write without blocking on third-party email latency, with automatic retries on transient failures.

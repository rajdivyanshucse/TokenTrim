# TokenTrim — Automated Test Suite

TokenTrim uses **Vitest** (`vitest run`) configured via [`vitest.config.ts`](vitest.config.ts) with `@/*` path resolution to `./src/*`. All tests are pure, deterministic, and require zero network or external database calls.

## Command to Run

```bash
npm test
```

*(Also executed automatically on every push to `main` in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) alongside `npm run lint` and `npx tsc --noEmit`.)*

---

## Test Inventory (`3` Files, `12` Tests Total)

### 1. [`tests/costEngine.test.ts`](tests/costEngine.test.ts) — `6` tests
Validates [`src/lib/costEngine.ts`](src/lib/costEngine.ts) against the 18-model catalog in [`src/data/models.ts`](src/data/models.ts):

1. **Basic monthly cost accuracy:** Verifies `100,000` requests on `gpt-5` (`2,000` input / `500` output tokens) equals `$750.00/mo` (`$250` input + `$500` output) and returns 3 eligible alternative comparisons.
2. **No double-counting proof (highlighted):** Starts on `claude-opus-5-5` (`$10,000/mo` baseline) for `summarisation` (`good-enough`), proves Lever 1 downgrades to `gpt-5-nano` (`$140/mo`, `$9,860` saved), and proves Lever 2 calculates prompt caching strictly on `gpt-5-nano`'s `$100` input cost (`$64.80` saved, `< $140`)—**never** on Opus's `$8,000` input spend—while asserting that all 5 levers sum exactly to `totalMonthlySavings`.
3. **Partial-share batch pricing:** Verifies `batchDiscountPercent` (`50%`) applies solely to `batchEligibleShare` (`40%`) of post-caching remaining cost (`$130 * 0.4 * 0.5 = $26`), followed by Meterline's 20% discount (`$83.20` final).
4. **Already-optimal / low-spend honesty (`< $50/mo`):** Verifies an `$8.20/mo` workload already on `llama-3.1-8b-instant` returns `$0` for downgrade, caching, batch, and smart routing (`appliedEasyShare === 0`), leaving only Meterline's 20% committed capacity (`$1.64`), plus `$0` total on zero-request lines.
5. **Meterline 20% committed capacity & Smart Routing disclosure:** Verifies `smartRouting.policyEasyShare` (`0.2` for `code`), non-empty routing reasoning, and exact `20%` Meterline discount on the post-routing list cost (`optimizedMonthlyCost === postRoutingCost * 0.8`).
6. **Multi-line aggregation:** Aggregates 3 distinct workloads (`chat`, `code`, `rag`) and verifies `totalCurrentMonthlySpend`, `totalOptimizedMonthlySpend`, `totalMonthlySavings`, `totalAnnualSavings` (`12x`), per-lever sums across lines, and top-3 alternative trade-off descriptions.

### 2. [`tests/intakeSchema.test.ts`](tests/intakeSchema.test.ts) — `4` tests
Validates [`src/lib/intakeSchema.ts`](src/lib/intakeSchema.ts) (`intakeSchema` / `parsedWorkloadResponseSchema` and `parseWorkloadRequestSchema`):

1. **Valid multi-line LLM JSON parsing (highlighted):** Parses a 2-line JSON response with `inferredFields` referencing valid `lineId` and field names.
2. **Rejecting malformed / out-of-range LLM output (highlighted):** Rejects percentage values outside `[0, 1]` (`repeatedPrefixShare: 60`), unmapped legacy model IDs (`"gpt-4o"`), negative `monthlyRequests`, and provider/model mismatches (`provider: "openai"` with `modelId: "claude-opus-5-5"`).
3. **Missing-field fallback safety (highlighted):** Confirms `intakeSchema.safeParse()` fails cleanly without throwing when required fields (`avgInputTokens`, `inferredFields`) are omitted, `workloads` is empty, or `inferredFields` references an unknown `lineId`—enabling `/api/parse-workload` to fall back to manual entry.
4. **Input cap validation:** Verifies `parseWorkloadRequestSchema` rejects whitespace-only text and inputs exceeding `1,000` characters (`MAX_INTAKE_INPUT_LENGTH`).

### 3. [`tests/reportSchema.test.ts`](tests/reportSchema.test.ts) — `2` tests
Validates [`src/lib/reportSchema.ts`](src/lib/reportSchema.ts) (`createReportRequestSchema`):

1. **Valid report submission:** Accepts valid `workloads`, `email`, and optional `companyName`, `role`, `spendBand`, and `intent`.
2. **Invalid email & empty workload rejection:** Rejects malformed email strings and empty `workloads: []` arrays before touching Supabase or Resend.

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

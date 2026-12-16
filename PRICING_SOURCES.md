# TokenTrim — Provider Pricing Sources

All prices below are in **USD per 1,000,000 (1M) tokens** and reflect standard on-demand API list rates verified on **2026-12-16**. These figures are encoded in [`src/data/models.ts`](src/data/models.ts).

---

## Summary Table (Checked 2026-12-16)

| Provider | Model | API Model ID | Tier | Input ($/1M) | Output ($/1M) | Cache Write ($/1M) | Cache Read ($/1M) | Batch Discount |
| :--- | :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| OpenAI | GPT-5 | `gpt-5` | flagship | 1.250 | 10.000 | 1.250 | 0.125 | 50% |
| OpenAI | GPT-5 mini | `gpt-5-mini` | mid-tier | 0.250 | 2.000 | 0.250 | 0.025 | 50% |
| OpenAI | GPT-5 nano | `gpt-5-nano` | small | 0.050 | 0.400 | 0.050 | 0.005 | 50% |
| Anthropic | Claude Opus 5.5 | `claude-opus-5-5` | flagship | 4.000 | 20.000 | 5.000 | 0.200 | 50% |
| Anthropic | Claude Sonnet 5.5 | `claude-sonnet-5-5` | mid-tier | 2.000 | 10.000 | 2.500 | 0.100 | 50% |
| Anthropic | Claude Haiku 5.5 | `claude-haiku-5-5` | small | 0.100 | 0.500 | 0.125 | 0.010 | 50% |
| Google | Gemini 2.5 Pro | `gemini-2.5-pro` | flagship | 1.250 | 10.000 | 1.250 | 0.125 | 50% |
| Google | Gemini 2.5 Flash | `gemini-2.5-flash` | mid-tier | 0.300 | 2.500 | 0.300 | 0.030 | 50% |
| Google | Gemini 2.5 Flash-Lite | `gemini-2.5-flash-lite` | small | 0.100 | 0.400 | 0.100 | 0.010 | 50% |
| Mistral | Mistral Large 4 | `mistral-large-latest` | flagship | 0.700 | 2.100 | 0.700 | 0.070 | 50% |
| Mistral | Mistral Small 4 | `mistral-small-latest` | mid-tier | 0.150 | 0.600 | — | — | 50% |
| Mistral | Ministral 3 3B | `ministral-3b-2512` | small | 0.100 | 0.100 | — | — | 50% |
| DeepSeek | DeepSeek V4 Pro | `deepseek-v4-pro` | flagship | 1.320 | 3.960 | 1.320 | 0.044 | 0% |
| DeepSeek | DeepSeek V4.1 Flash | `deepseek-flash` | mid-tier | 0.300 | 1.200 | 0.300 | 0.006 | 0% |
| DeepSeek | DeepSeek V3.2 (Legacy) | `deepseek-chat` | small | 0.280 | 0.420 | 0.280 | 0.028 | 0% |
| Groq | Llama 3.3 70B Versatile | `llama-3.3-70b-versatile` | flagship | 0.590 | 0.790 | — | — | 50% |
| Groq | Llama 4 Scout 17B 16E | `meta-llama/llama-4-scout-17b-16e-instruct` | mid-tier | 0.110 | 0.340 | — | — | 0% |
| Groq | Llama 3.1 8B Instant | `llama-3.1-8b-instant` | small | 0.050 | 0.080 | — | — | 50% |

---

## Provider Notes & Official Sources

### 1. OpenAI
- **Official Pricing Pages:**
  - https://openai.com/api/pricing/
  - https://platform.openai.com/docs/pricing
- **Checked:** `2026-12-16`
- **Pricing Mechanics:**
  - **Prompt Caching:** Automatic prefix caching for matching prompt prefixes (>= 1,024 tokens). There is no cache-write surcharge (`cacheWritePer1M === inputPricePer1M`), and cache reads receive a 90% discount across the GPT-5 family (`$0.125`, `$0.025`, `$0.005` per 1M).
  - **Batch API:** Flat 50% discount on input and output tokens for asynchronous 24-hour completion jobs.

### 2. Anthropic
- **Official Pricing Pages:**
  - https://www.anthropic.com/pricing
  - https://platform.claude.com/docs/en/about-claude/pricing
- **Checked:** `2026-12-16`
- **Pricing Mechanics:**
  - **Prompt Caching:** Explicit `cache_control` breakpoints. Standard 5-minute TTL cache writes incur a **1.25x** base input multiplier (`$5.00` Opus 5.5, `$2.50` Sonnet 5.5, `$0.125` Haiku 5.5). Cache reads receive a 90%–95% discount (`$0.20` Opus 5.5, `$0.10` Sonnet 5.5, `$0.01` Haiku 5.5).
  - **Claude Haiku 5.5 Context Tier:** TokenTrim models the standard `<= 100K` prompt tier (`$0.10` input / `$0.50` output); prompts exceeding 100K tokens shift to `$0.50` / `$2.50`.
  - **Message Batches API:** Flat 50% discount on standard input, output, and cache-write token rates.

### 3. Google Gemini
- **Official Pricing Page:**
  - https://ai.google.dev/gemini-api/docs/pricing
- **Checked:** `2026-12-16`
- **Pricing Mechanics:**
  - **Tiered Context:** Gemini 2.5 Pro rates shown are for the standard `<= 200K` token prompt tier (`$1.25` input / `$10.00` output; prompts `> 200K` double input to `$2.50` and raise output to `$15.00`).
  - **Context Caching:** Cached reads cost 10% of standard input (`$0.125` Pro, `$0.03` Flash, `$0.01` Flash-Lite). Note that explicit context caches also incur hourly storage fees (`$1.00–$4.50` per 1M tokens/hour) omitted from per-token unit rates.
  - **Batch API:** Flat 50% cost reduction on input and output tokens within a 24-hour asynchronous window.

### 4. Mistral AI
- **Official Pricing Pages:**
  - https://mistral.ai/pricing
  - https://docs.mistral.ai/platform/pricing
- **Checked:** `2026-12-16`
- **Pricing Mechanics:**
  - **Prompt Caching:** Supported on Mistral Large 4 via `prompt_cache_key` at 10% of standard input (`$0.07` vs `$0.70`), with no write surcharge. Not modeled (`null`) for Mistral Small 4 and Ministral 3 3B.
  - **Batch API:** Flat 50% discount on asynchronous batch jobs.

### 5. DeepSeek
- **Official Pricing Page:**
  - https://api-docs.deepseek.com/quick_start/pricing
- **Checked:** `2026-12-16`
- **Pricing Mechanics:**
  - **Peak vs. Off-Peak Rates:** DeepSeek uses time-of-day pricing. TokenTrim stores **Peak** list rates as the conservative baseline (`deepseek-v4-pro`: `$1.32` / `$3.96`; `deepseek-flash`: `$0.30` / `$1.20`). **Off-peak** hours (all times outside Mon–Fri `01:00–04:00` and `06:00–10:00` UTC, including weekends and Chinese public holidays) are **50% cheaper** (`$0.66` / `$1.98` for Pro; `$0.15` / `$0.60` for Flash).
  - **Automatic Context Caching:** Cache hits cost `$0.044` (Pro) and `$0.006` (Flash) during peak hours (`$0.022` and `$0.003` off-peak), with no write surcharge.
  - **Batch API:** DeepSeek does not provide a separate asynchronous Batch API (`batchDiscountPercent: 0`); teams achieve a 50% reduction by scheduling non-urgent jobs in off-peak UTC windows.
  - **Legacy Baseline (`deepseek-chat`):** DeepSeek retired the legacy `deepseek-chat` (V3.2) endpoint on 2026-07-24 in favor of `deepseek-flash`; it is retained at its final published V3.2 rate (`$0.28` input / `$0.42` output / `$0.028` cache hit) to model legacy migration workloads.

### 6. Groq (Llama)
- **Official Pricing & Batch Docs:**
  - https://groq.com/pricing
  - https://console.groq.com/docs/models
  - https://console.groq.com/docs/batch
- **Checked:** `2026-12-16`
- **Pricing Mechanics:**
  - **Prompt Caching:** Groq's automatic 50% prompt-caching discount applies only to select non-Llama models (such as `openai/gpt-oss-*`), so `cacheWritePer1M` and `cacheReadPer1M` are `null` across all three Groq Llama entries.
  - **Batch API:** Groq offers a flat 50% Batch API discount (24h–7d completion window) for `llama-3.3-70b-versatile` and `llama-3.1-8b-instant`. `meta-llama/llama-4-scout-17b-16e-instruct` is not listed as Batch-supported in Groq's Batch API docs (`batchDiscountPercent: 0`). *(Note: `meta-llama/llama-4-maverick-17b-128e-instruct` was deprecated on Groq in March 2026 and is excluded.)*

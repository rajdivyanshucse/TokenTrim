# TokenTrim — Landing Page Copy

## Hero Section
- **Headline (8 words):** Cut Your LLM Bill Without Breaking Production Quality
- **Subheadline (17 words):** Audit 18 models across 6 providers in 60 seconds—with deterministic model downgrades, caching, batching, and routing math.
- **Primary CTA:** Calculate My Savings

---

## Mocked Social Proof Block
> **[MOCKED SOCIAL PROOF — Placeholder Copy for Assignment Review]**
>
> *"TokenTrim showed us 72% of our Claude Opus spend was simple classification. Switching that single line to GPT-5 nano plus prompt caching cut our monthly AI bill by $6,400."*
> — **Maya Chen**, VP of Engineering at Northstar Ops *(Mocked)*
>
> *"Every other calculator double-counted caching on top of flagship prices. TokenTrim's strict lever ordering matched our actual finance forecast within 4%."*
> — **David Okafor**, CTO at LedgerFlow *(Mocked)*
>
> **Mocked Metric Strip:** `$1.4M+` annualized waste audited · `18` verified models · `0` double-counted levers *(Mocked)*

---

## Frequently Asked Questions (5 FAQs)

### 1. Is my data stored?
Your workload inputs are stored locally in your browser's `localStorage` so you don't lose edits on refresh. When you use the optional Plain-English AI Intake, your description is sent over HTTPS for single-turn parsing and is not stored in our database. Your workload is only saved to our database (Supabase) when you explicitly click **"Save & Email Shareable Report"**, and public `/r/[id]` links strip your email, company name, role, and spend band completely so only anonymized models, token volumes, and savings appear.

### 2. How accurate is this?
Every calculation is 100% deterministic—no LLM guesses the math. Prices come directly from published provider rate cards (`PRICING_SOURCES.md`, verified 2026-12-16) across 18 models, and optimizations apply in strict sequential order (Model Downgrade → Prompt Caching on the recommended model → Batch Pricing → Smart Routing → Meterline Committed Capacity) so savings never double-count. Real-world bills can still vary slightly based on actual cache TTL hit rates, prompt-length tier cutoffs (such as >100K/200K long-context rates), and provider storage fees.

### 3. Will downgrading models break my production prompts?
TokenTrim never blindly swaps to the cheapest model. Each of the 18 models is scored `1–10` per task type against public benchmarks (LMSYS Chatbot Arena, Artificial Analysis, SWE-bench, and MMLU-Pro) and filtered by your chosen quality bar (`frontier >= 9`, `good-enough >= 7`, `cheapest >= 5`). Tiny models are intentionally blocked from complex `code` and `agentic` workloads even on the `cheapest` setting, and every line shows the top 3 eligible alternatives with explicit trade-offs so you can validate on your own eval suite.

### 4. Why does TokenTrim say my setup is already efficient under $50/month?
Because engineering time costs more than a `$12/month` API optimization. If your workload is already running on a small model or total addressable savings fall below `$50/month`, we tell you honestly instead of pitching a migration or a sales call—and offer an optional price-drop email alert instead.

### 5. How does Meterline deliver the extra 20% Committed Capacity discount?
Meterline pools committed enterprise capacity across major LLM providers and passes a flat 20% discount on top of your optimized list price through a drop-in gateway endpoint, without locking your codebase into a single model vendor.

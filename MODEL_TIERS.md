# TokenTrim — Model Quality Tiers & Benchmark Rationale

TokenTrim recommends cheaper model replacements only when a candidate model satisfies a workload line's `qualityRequirement` for its specific `taskType`. Every model in [`src/data/models.ts`](src/data/models.ts) carries a `1–10` `QualityScore` across six task types:

- `chat`
- `classification`
- `summarisation`
- `code`
- `rag`
- `agentic`

---

## 1. Objective Tier Cutoffs

To avoid per-model special-casing inside the cost engine, `QualityRequirement` maps deterministically to minimum `QualityScore` thresholds:

| `QualityRequirement` | Minimum Score (`qualityScores[taskType]`) | Intended Use Case |
| :--- | :---: | :--- |
| **`frontier`** | `>= 9` | Customer-facing flagship assistants, autonomous coding agents, high-stakes multi-step reasoning where any drop in capability is unacceptable. |
| **`good-enough`** | `>= 7` | Production workflows where strong instruction-following and reliability matter, but frontier marginal gains do not justify 4x–20x token spend. |
| **`cheapest`** | `>= 5` | High-volume classification, routing, lightweight extraction, and draft summarisation. Enforces a `>= 5` floor so tiny models are excluded from tasks where they reliably fail (e.g. multi-file `code` or `agentic` tool loops). |

---

## 2. Public Benchmark Anchors

Scores are calibrated against four public, independently maintained evaluation suites rather than vendor marketing claims:

1. **LMSYS Chatbot Arena (LMArena)** (`https://lmarena.ai`)
   - **Signals used:** Overall Elo and Coding/Hard-Prompt slices.
   - **Primary impact:** Anchors `chat` and `summarisation` relative ordering between proprietary flagships (GPT-5, Claude Opus 5.5, Gemini 2.5 Pro) and mid-tier/open-weight alternatives (Claude Sonnet 5.5, DeepSeek V4.1 Flash, Mistral Large 4, Llama 3.3 70B).
2. **Artificial Analysis Intelligence & Speed Index** (`https://artificialanalysis.ai`)
   - **Signals used:** Composite Intelligence Index, reasoning vs. non-reasoning split, and cost-adjusted capability frontiers.
   - **Primary impact:** Differentiates compact reasoning-capable models (`gpt-5-mini`, `deepseek-flash`, `gemini-2.5-flash`) from pure low-latency edge models (`gpt-5-nano`, `ministral-3b-2512`, `llama-3.1-8b-instant`).
3. **SWE-bench (Verified / Live)** (`https://www.swebench.com`)
   - **Signals used:** Autonomous issue resolution and multi-step patch verification inside agent harnesses.
   - **Primary impact:** Drives the steep separation in `code` and `agentic` scores. Flagship reasoning models (`9–10`) and Claude Sonnet 5.5 (`9`) sustain reliable multi-turn tool calls, while small dense models (`3B–8B`) fall below the `>= 5` floor (`3–4`) due to context drift and patch-syntax errors.
4. **MMLU-Pro** (`https://huggingface.co/datasets/TIGER-Lab/MMLU-Pro`)
   - **Signals used:** 10-choice multi-discipline reasoning accuracy under heavy distractors (replacing saturated 4-choice MMLU).
   - **Primary impact:** Anchors `rag` grounding and `classification` precision, where structured label selection and distractor resistance matter more than open-ended prose style.

---

## 3. Task-by-Task Reasoning

- **`chat`:** Penalizes repetitive phrasing and poor nuance on open-ended turns. Frontier (`9–10`) covers GPT-5, Opus 5.5, Sonnet 5.5, Gemini 2.5 Pro, Mistral Large 4, and DeepSeek V4 Pro. Mid-tier (`7–8`) covers Flash, GPT-5 mini, Llama 3.3 70B, Haiku 5.5, Mistral Small 4, and Llama 4 Scout.
- **`classification`:** Structured taxonomy routing and JSON label assignment saturate much earlier than open-ended generation. Even `gpt-5-nano`, `gemini-2.5-flash-lite`, `claude-haiku-5-5`, `mistral-small-latest`, and `llama-4-scout` reach `8` (`good-enough`), while `3B`/`8B` models reach `7` — making classification the #1 lever for aggressive model downgrades.
- **`summarisation`:** Requires factual faithfulness over long documents without dropping edge clauses. Models with strong long-context grounding (`>= 7`) qualify for `good-enough`, while `3B`/`8B` models drop to `6` (`cheapest` only) due to higher omission rates on dense multi-page inputs.
- **`code`:** Heavily weighted by SWE-bench Verified and multi-file edit reliability. `gpt-5`, `claude-opus-5-5` (`10`), and `claude-sonnet-5-5`, `gemini-2.5-pro`, `deepseek-v4-pro` (`9`) form the `frontier` tier. `ministral-3b-2512` and `llama-3.1-8b-instant` score `4` and are intentionally blocked even under `cheapest` recommendations.
- **`rag`:** Measures strict adherence to retrieved context chunks and refusal when evidence is absent. Long-context leaders (`gpt-5`, `claude-opus-5-5`, `gemini-2.5-pro`) score `10`; mid-tier models score `7–8`; ultra-small models (`5–6`) remain eligible only under `cheapest`.
- **`agentic`:** The strictest dimension — requires deterministic tool-calling schemas, multi-step state tracking, and error recovery. Only `gpt-5`, `claude-opus-5-5` (`10`), and `claude-sonnet-5-5`, `gemini-2.5-pro`, `deepseek-v4-pro` (`9`) qualify for `frontier`. `gpt-5-mini` and `deepseek-flash` (`8`) cover `good-enough`, while `3B`/`8B` models (`3`) are excluded altogether.

---

## 4. Full 18-Model Score Matrix

| Model | Provider | Tier | `chat` | `classification` | `summarisation` | `code` | `rag` | `agentic` |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| GPT-5 | OpenAI | flagship | 10 | 10 | 10 | 10 | 10 | 10 |
| GPT-5 mini | OpenAI | mid-tier | 8 | 9 | 8 | 8 | 8 | 8 |
| GPT-5 nano | OpenAI | small | 6 | 8 | 7 | 6 | 6 | 5 |
| Claude Opus 5.5 | Anthropic | flagship | 10 | 10 | 10 | 10 | 10 | 10 |
| Claude Sonnet 5.5 | Anthropic | mid-tier | 9 | 9 | 9 | 9 | 9 | 9 |
| Claude Haiku 5.5 | Anthropic | small | 7 | 8 | 8 | 7 | 7 | 6 |
| Gemini 2.5 Pro | Google | flagship | 9 | 9 | 9 | 9 | 10 | 9 |
| Gemini 2.5 Flash | Google | mid-tier | 8 | 9 | 8 | 7 | 8 | 7 |
| Gemini 2.5 Flash-Lite | Google | small | 6 | 8 | 7 | 6 | 6 | 5 |
| Mistral Large 4 | Mistral | flagship | 9 | 9 | 9 | 8 | 9 | 8 |
| Mistral Small 4 | Mistral | mid-tier | 7 | 8 | 8 | 7 | 7 | 6 |
| Ministral 3 3B | Mistral | small | 5 | 7 | 6 | 4 | 5 | 3 |
| DeepSeek V4 Pro | DeepSeek | flagship | 9 | 9 | 9 | 9 | 9 | 9 |
| DeepSeek V4.1 Flash | DeepSeek | mid-tier | 8 | 9 | 8 | 8 | 8 | 8 |
| DeepSeek V3.2 (Legacy) | DeepSeek | small | 7 | 8 | 7 | 7 | 7 | 6 |
| Llama 3.3 70B Versatile | Groq | flagship | 8 | 8 | 8 | 7 | 8 | 7 |
| Llama 4 Scout 17B 16E | Groq | mid-tier | 7 | 8 | 7 | 7 | 7 | 6 |
| Llama 3.1 8B Instant | Groq | small | 5 | 7 | 6 | 4 | 5 | 3 |

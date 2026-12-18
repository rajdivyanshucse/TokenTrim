"use client";

import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { getModelsByProvider } from "@/data/models";
import { calculateOptimization, type OptimizationResult } from "@/lib/costEngine";
import {
  MAX_INTAKE_INPUT_LENGTH,
  parsedWorkloadResponseSchema,
  type InferredFieldEntry,
  type WorkloadLineField,
} from "@/lib/intakeSchema";
import {
  PROVIDER_IDS,
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
  type ProviderId,
  type QualityRequirement,
  type TaskType,
  type WorkloadLine,
} from "@/types/workload";

const STORAGE_KEY = "tokentrim.workload.v1";

const PROVIDER_LABELS: Record<ProviderId, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google Gemini",
  mistral: "Mistral AI",
  deepseek: "DeepSeek",
  groq: "Groq (Llama)",
};

const TASK_LABELS: Record<TaskType, string> = {
  chat: "Chat / Support",
  classification: "Classification / Routing",
  summarisation: "Summarisation",
  code: "Code Generation",
  rag: "RAG / Q&A",
  agentic: "Agentic Workflows",
};

const QUALITY_LABELS: Record<QualityRequirement, string> = {
  frontier: "Frontier (score >= 9)",
  "good-enough": "Good-Enough (score >= 7)",
  cheapest: "Cheapest Viable (score >= 5)",
};

const SAMPLE_PROMPT =
  "We run 500k monthly customer support chats on GPT-5 (~1500 input tokens, 350 output tokens) with a 60% repeated system prompt, plus 200k nightly document classification calls on Claude Opus 5.5 that can run async batch.";

function createDefaultLine(index = 1): WorkloadLine {
  return {
    id: `line-${index}`,
    provider: "openai",
    modelId: "gpt-5",
    monthlyRequests: 250_000,
    avgInputTokens: 1_200,
    avgOutputTokens: 350,
    taskType: "chat",
    qualityRequirement: "good-enough",
    repeatedPrefixShare: 0.4,
    batchEligibleShare: 0.2,
  };
}

interface StoredState {
  plainText: string;
  lines: WorkloadLine[];
  inferredFields: InferredFieldEntry[];
}

const DEFAULT_STORED_STATE: StoredState = {
  plainText: "",
  lines: [createDefaultLine(1)],
  inferredFields: [],
};

let memoryFallbackState: StoredState = DEFAULT_STORED_STATE;
let cachedRaw: string | null | undefined;
let cachedParsed: StoredState = DEFAULT_STORED_STATE;
const storageListeners = new Set<() => void>();

function notifyStorageListeners() {
  for (const listener of storageListeners) {
    listener();
  }
}

function subscribeToWorkloadStore(listener: () => void): () => void {
  storageListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      cachedRaw = undefined;
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    storageListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getClientSnapshot(): StoredState {
  if (typeof window === "undefined") {
    return DEFAULT_STORED_STATE;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return memoryFallbackState;
    }
    if (raw === cachedRaw) {
      return cachedParsed;
    }
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    const validated = parsedWorkloadResponseSchema.safeParse({
      workloads: parsed.lines,
      inferredFields: parsed.inferredFields ?? [],
    });
    const nextState: StoredState = {
      plainText:
        typeof parsed.plainText === "string"
          ? parsed.plainText.slice(0, MAX_INTAKE_INPUT_LENGTH)
          : "",
      lines: validated.success
        ? validated.data.workloads
        : DEFAULT_STORED_STATE.lines,
      inferredFields: validated.success ? validated.data.inferredFields : [],
    };
    cachedRaw = raw;
    cachedParsed = nextState;
    return nextState;
  } catch {
    return memoryFallbackState;
  }
}

function getServerSnapshot(): StoredState {
  return DEFAULT_STORED_STATE;
}

function updateWorkloadStore(updater: (prev: StoredState) => StoredState) {
  const next = updater(getClientSnapshot());
  memoryFallbackState = next;
  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedParsed = next;
  } catch {
    cachedRaw = undefined;
    cachedParsed = next;
  }
  notifyStorageListeners();
}

function clearWorkloadStore() {
  memoryFallbackState = DEFAULT_STORED_STATE;
  cachedRaw = null;
  cachedParsed = DEFAULT_STORED_STATE;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  notifyStorageListeners();
}

function toInferredSetMap(
  entries: readonly InferredFieldEntry[]
): Record<string, Set<WorkloadLineField>> {
  const map: Record<string, Set<WorkloadLineField>> = {};
  for (const entry of entries) {
    if (!map[entry.lineId]) {
      map[entry.lineId] = new Set();
    }
    map[entry.lineId].add(entry.field);
  }
  return map;
}

function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: amount < 100 ? 2 : 0,
    maximumFractionDigits: amount < 100 ? 2 : 0,
  }).format(amount);
}

interface FieldLabelProps {
  htmlFor: string;
  label: string;
  isInferred?: boolean;
}

function FieldLabel({ htmlFor, label, isInferred }: FieldLabelProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <label
        htmlFor={htmlFor}
        className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
      >
        {label}
      </label>
      {isInferred ? (
        <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-300">
          Inferred
        </span>
      ) : null}
    </div>
  );
}

const INPUT_CLASS =
  "w-full min-h-11 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 user-invalid:border-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";

export function WorkloadForm() {
  const formHeadingId = useId();
  const intakeInputId = useId();
  const intakeHelpId = useId();

  const stored = useSyncExternalStore(
    subscribeToWorkloadStore,
    getClientSnapshot,
    getServerSnapshot
  );

  const { plainText, lines, inferredFields } = stored;
  const inferredMap = useMemo(
    () => toInferredSetMap(inferredFields),
    [inferredFields]
  );

  const [isParsing, setIsParsing] = useState(false);
  const [parseNotice, setParseNotice] = useState<{
    tone: "success" | "fallback";
    message: string;
  } | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [savedPreview, setSavedPreview] = useState<OptimizationResult | null>(null);

  function updateLine<K extends keyof WorkloadLine>(
    lineId: string,
    field: K,
    value: WorkloadLine[K]
  ) {
    setFormError(null);
    setSavedPreview(null);
    updateWorkloadStore((prev) => {
      const nextLines = prev.lines.map((line) => {
        if (line.id !== lineId) return line;
        if (field === "provider") {
          const nextProvider = value as ProviderId;
          const providerModels = getModelsByProvider(nextProvider);
          const firstModelId = providerModels[0]?.id ?? line.modelId;
          return { ...line, provider: nextProvider, modelId: firstModelId };
        }
        return { ...line, [field]: value };
      });
      const clearedFields = new Set<string>(
        field === "provider" ? ["provider", "modelId"] : [field]
      );
      const nextInferred = prev.inferredFields.filter(
        (entry) => !(entry.lineId === lineId && clearedFields.has(entry.field))
      );
      return { ...prev, lines: nextLines, inferredFields: nextInferred };
    });
  }

  function handleAddLine() {
    setFormError(null);
    setSavedPreview(null);
    updateWorkloadStore((prev) => {
      const existingIds = new Set(prev.lines.map((l) => l.id));
      let nextIdx = prev.lines.length + 1;
      while (existingIds.has(`line-${nextIdx}`)) {
        nextIdx += 1;
      }
      return { ...prev, lines: [...prev.lines, createDefaultLine(nextIdx)] };
    });
  }

  function handleRemoveLine(lineId: string) {
    setFormError(null);
    setSavedPreview(null);
    updateWorkloadStore((prev) => {
      if (prev.lines.length <= 1) return prev;
      return {
        ...prev,
        lines: prev.lines.filter((l) => l.id !== lineId),
        inferredFields: prev.inferredFields.filter(
          (entry) => entry.lineId !== lineId
        ),
      };
    });
  }

  function handleReset() {
    setParseNotice(null);
    setFormError(null);
    setSavedPreview(null);
    clearWorkloadStore();
  }

  async function handleParseWorkload() {
    const trimmed = plainText.trim();
    if (!trimmed) {
      setParseNotice({
        tone: "fallback",
        message:
          "Enter a short plain-English workload description first, or fill in the manual form below.",
      });
      return;
    }

    setIsParsing(true);
    setParseNotice(null);
    setFormError(null);
    setSavedPreview(null);

    try {
      const response = await fetch("/api/parse-workload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: trimmed }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        modelUsed?: string;
        data?: {
          workloads: WorkloadLine[];
          inferredFields: InferredFieldEntry[];
        };
      };

      if (!response.ok || !payload.ok || !payload.data) {
        setParseNotice({
          tone: "fallback",
          message:
            payload.error ||
            "AI intake could not parse your description. Please use or edit the manual workload form below.",
        });
        return;
      }

      const validated = parsedWorkloadResponseSchema.safeParse(payload.data);
      if (!validated.success) {
        setParseNotice({
          tone: "fallback",
          message:
            "AI intake returned unexpected values. Please configure your workload manually below.",
        });
        return;
      }

      updateWorkloadStore((prev) => ({
        ...prev,
        lines: validated.data.workloads,
        inferredFields: validated.data.inferredFields,
      }));
      const inferredCount = validated.data.inferredFields.length;
      setParseNotice({
        tone: "success",
        message: `Populated ${validated.data.workloads.length} workload line${validated.data.workloads.length === 1 ? "" : "s"} (${inferredCount} inferred field${inferredCount === 1 ? "" : "s"} highlighted for review).`,
      });
    } catch {
      setParseNotice({
        tone: "fallback",
        message:
          "Network error reaching AI intake. You can continue seamlessly with the manual workload form below.",
      });
    } finally {
      setIsParsing(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const validated = parsedWorkloadResponseSchema.safeParse({
      workloads: lines,
      inferredFields,
    });

    if (!validated.success) {
      const issue = validated.error.issues[0];
      setFormError(
        issue?.message ||
          "Please verify all workload line fields before calculating savings."
      );
      setSavedPreview(null);
      return;
    }

    try {
      const result = calculateOptimization(validated.data.workloads);
      setSavedPreview(result);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Unable to calculate savings for the provided workload."
      );
    }
  }

  return (
    <div className="space-y-8">
      {/* Section 1: Plain-English AI Intake */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              1. Describe Your Workload (Optional AI Intake)
            </h2>
            <p
              id={intakeHelpId}
              className="mt-1 text-sm text-zinc-600 dark:text-zinc-400"
            >
              Paste your monthly volume, models, and task types in plain English
              (max {MAX_INTAKE_INPUT_LENGTH.toLocaleString()} characters). We
              will highlight any guessed fields before you calculate.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              updateWorkloadStore((prev) => ({
                ...prev,
                plainText: SAMPLE_PROMPT,
              }))
            }
            className="min-h-11 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            Load Example
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={intakeInputId}
              className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Plain-English Workload Description
            </label>
            <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {plainText.length} / {MAX_INTAKE_INPUT_LENGTH}
            </span>
          </div>

          <textarea
            id={intakeInputId}
            name="plainEnglishWorkload"
            rows={4}
            maxLength={MAX_INTAKE_INPUT_LENGTH}
            aria-describedby={intakeHelpId}
            value={plainText}
            onChange={(e) => {
              const value = e.target.value.slice(0, MAX_INTAKE_INPUT_LENGTH);
              updateWorkloadStore((prev) => ({ ...prev, plainText: value }));
            }}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                (e.metaKey || e.ctrlKey) &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void handleParseWorkload();
              }
            }}
            placeholder="e.g. 1M requests/month on Claude Opus 5.5 for coding with ~2500 input tokens, 600 output tokens, and 50% shared system prompt."
            className="w-full rounded-xl border border-zinc-300 bg-white p-3.5 text-base text-zinc-900 shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => void handleParseWorkload()}
              disabled={isParsing}
              className="min-h-12 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {isParsing ? "Parsing Workload…" : "Parse Workload"}
            </button>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Tip: Press Ctrl/Cmd + Enter to parse, or edit lines manually below.
            </span>
          </div>

          {parseNotice ? (
            <div
              role={parseNotice.tone === "fallback" ? "alert" : "status"}
              aria-live="polite"
              className={
                parseNotice.tone === "success"
                  ? "rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                  : "rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
              }
            >
              {parseNotice.message}
            </div>
          ) : null}
        </div>
      </section>

      {/* Section 2: Multi-Line Manual Workload Form */}
      <form
        onSubmit={handleSubmit}
        aria-labelledby={formHeadingId}
        className="space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id={formHeadingId}
              className="text-lg font-semibold text-zinc-950 dark:text-zinc-50"
            >
              2. Workload Lines
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Review or configure each production workload line. Changes save
              automatically in your browser.
              {inferredFields.length > 0 ? (
                <span className="ml-1 font-medium text-amber-700 dark:text-amber-300">
                  ({inferredFields.length} inferred field
                  {inferredFields.length === 1 ? "" : "s"} marked for review)
                </span>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="min-h-11 rounded-lg border border-zinc-300 px-3.5 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={handleAddLine}
              className="min-h-11 rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
            >
              + Add Workload Line
            </button>
          </div>
        </div>

        <div className="space-y-6">
          {lines.map((line, index) => {
            const providerModels = getModelsByProvider(line.provider);
            const inferredForLine = inferredMap[line.id];
            const prefixId = `workload-${line.id}`;

            return (
              <fieldset
                key={line.id}
                className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-5 dark:border-zinc-800 dark:bg-zinc-900/50"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
                  <legend className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Workload Line #{index + 1}
                  </legend>
                  {lines.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(line.id)}
                      className="min-h-10 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 dark:border-zinc-700 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      Remove Line #{index + 1}
                    </button>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {/* Provider */}
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel
                      htmlFor={`${prefixId}-provider`}
                      label="Provider"
                      isInferred={inferredForLine?.has("provider")}
                    />
                    <select
                      id={`${prefixId}-provider`}
                      name={`${prefixId}-provider`}
                      value={line.provider}
                      onChange={(e) =>
                        updateLine(
                          line.id,
                          "provider",
                          e.target.value as ProviderId
                        )
                      }
                      className={INPUT_CLASS}
                    >
                      {PROVIDER_IDS.map((pid) => (
                        <option key={pid} value={pid}>
                          {PROVIDER_LABELS[pid]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Model */}
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel
                      htmlFor={`${prefixId}-model`}
                      label="Model"
                      isInferred={inferredForLine?.has("modelId")}
                    />
                    <select
                      id={`${prefixId}-model`}
                      name={`${prefixId}-model`}
                      value={line.modelId}
                      onChange={(e) =>
                        updateLine(line.id, "modelId", e.target.value)
                      }
                      className={INPUT_CLASS}
                    >
                      {providerModels.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.name} (${model.inputPricePer1M}/$
                          {model.outputPricePer1M} per 1M)
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Task Type */}
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel
                      htmlFor={`${prefixId}-task`}
                      label="Task Type"
                      isInferred={inferredForLine?.has("taskType")}
                    />
                    <select
                      id={`${prefixId}-task`}
                      name={`${prefixId}-task`}
                      value={line.taskType}
                      onChange={(e) =>
                        updateLine(
                          line.id,
                          "taskType",
                          e.target.value as TaskType
                        )
                      }
                      className={INPUT_CLASS}
                    >
                      {TASK_TYPES.map((task) => (
                        <option key={task} value={task}>
                          {TASK_LABELS[task]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Monthly Requests */}
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel
                      htmlFor={`${prefixId}-requests`}
                      label="Monthly Requests"
                      isInferred={inferredForLine?.has("monthlyRequests")}
                    />
                    <input
                      id={`${prefixId}-requests`}
                      name={`${prefixId}-requests`}
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={line.monthlyRequests}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateLine(
                          line.id,
                          "monthlyRequests",
                          Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0
                        );
                      }}
                      className={INPUT_CLASS}
                    />
                  </div>

                  {/* Avg Input Tokens */}
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel
                      htmlFor={`${prefixId}-input-tokens`}
                      label="Avg Input Tokens"
                      isInferred={inferredForLine?.has("avgInputTokens")}
                    />
                    <input
                      id={`${prefixId}-input-tokens`}
                      name={`${prefixId}-input-tokens`}
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={line.avgInputTokens}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateLine(
                          line.id,
                          "avgInputTokens",
                          Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0
                        );
                      }}
                      className={INPUT_CLASS}
                    />
                  </div>

                  {/* Avg Output Tokens */}
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel
                      htmlFor={`${prefixId}-output-tokens`}
                      label="Avg Output Tokens"
                      isInferred={inferredForLine?.has("avgOutputTokens")}
                    />
                    <input
                      id={`${prefixId}-output-tokens`}
                      name={`${prefixId}-output-tokens`}
                      type="number"
                      min={0}
                      step={1}
                      required
                      value={line.avgOutputTokens}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateLine(
                          line.id,
                          "avgOutputTokens",
                          Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0
                        );
                      }}
                      className={INPUT_CLASS}
                    />
                  </div>

                  {/* Quality Requirement */}
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel
                      htmlFor={`${prefixId}-quality`}
                      label="Quality Requirement"
                      isInferred={inferredForLine?.has("qualityRequirement")}
                    />
                    <select
                      id={`${prefixId}-quality`}
                      name={`${prefixId}-quality`}
                      value={line.qualityRequirement}
                      onChange={(e) =>
                        updateLine(
                          line.id,
                          "qualityRequirement",
                          e.target.value as QualityRequirement
                        )
                      }
                      className={INPUT_CLASS}
                    >
                      {QUALITY_REQUIREMENTS.map((req) => (
                        <option key={req} value={req}>
                          {QUALITY_LABELS[req]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Repeated Prefix Share % */}
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel
                      htmlFor={`${prefixId}-prefix-share`}
                      label="Repeated Prefix Share (%)"
                      isInferred={inferredForLine?.has("repeatedPrefixShare")}
                    />
                    <input
                      id={`${prefixId}-prefix-share`}
                      name={`${prefixId}-prefix-share`}
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      required
                      value={Math.round(line.repeatedPrefixShare * 100)}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        const clamped = Number.isFinite(pct)
                          ? Math.min(100, Math.max(0, pct))
                          : 0;
                        updateLine(line.id, "repeatedPrefixShare", clamped / 100);
                      }}
                      className={INPUT_CLASS}
                    />
                  </div>

                  {/* Batch Eligible Share % */}
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel
                      htmlFor={`${prefixId}-batch-share`}
                      label="Batch Eligible Share (%)"
                      isInferred={inferredForLine?.has("batchEligibleShare")}
                    />
                    <input
                      id={`${prefixId}-batch-share`}
                      name={`${prefixId}-batch-share`}
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      required
                      value={Math.round(line.batchEligibleShare * 100)}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        const clamped = Number.isFinite(pct)
                          ? Math.min(100, Math.max(0, pct))
                          : 0;
                        updateLine(line.id, "batchEligibleShare", clamped / 100);
                      }}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </fieldset>
            );
          })}
        </div>

        {formError ? (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
          >
            {formError}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-200 pt-5 dark:border-zinc-800">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {lines.length} workload line{lines.length === 1 ? "" : "s"} configured
            &middot; Persisted locally in browser storage
          </p>
          <button
            type="submit"
            className="min-h-12 rounded-xl bg-emerald-600 px-6 py-3 text-base font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            Calculate Savings
          </button>
        </div>
      </form>

      {/* Live Deterministic Preview (ready for Day 4's dedicated results page) */}
      {savedPreview ? (
        <section
          aria-live="polite"
          className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-6 dark:border-emerald-800 dark:bg-emerald-950/30"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-emerald-950 dark:text-emerald-100">
              Workload Saved &mdash; Deterministic Savings Snapshot
            </h2>
            <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
              Full lever &amp; alternative breakdown page coming in Day 4
            </span>
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-white p-4 shadow-xs dark:bg-zinc-900">
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Current Monthly Spend
              </dt>
              <dd className="mt-1 text-2xl font-bold text-zinc-950 dark:text-zinc-50">
                {formatUsd(savedPreview.totalCurrentMonthlySpend)}
              </dd>
            </div>
            <div className="rounded-xl bg-white p-4 shadow-xs dark:bg-zinc-900">
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Optimized Monthly Spend
              </dt>
              <dd className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                {formatUsd(savedPreview.totalOptimizedMonthlySpend)}
              </dd>
            </div>
            <div className="rounded-xl bg-white p-4 shadow-xs dark:bg-zinc-900">
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Projected Annual Savings
              </dt>
              <dd className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                {formatUsd(savedPreview.totalAnnualSavings)} (
                {savedPreview.savingsPercentage.toFixed(1)}%)
              </dd>
            </div>
          </dl>
        </section>
      ) : null}
    </div>
  );
}

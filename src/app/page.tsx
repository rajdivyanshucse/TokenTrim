import { WorkloadForm } from "@/components/WorkloadForm";

export default function Home() {
  return (
    <div className="min-h-screen bg-zinc-50 font-sans text-zinc-900 dark:bg-black dark:text-zinc-100">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 font-mono text-sm font-bold text-white">
              TT
            </span>
            <div>
              <p className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                TokenTrim
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                LLM Cost Optimizer by Meterline
              </p>
            </div>
          </div>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            18 Models &middot; 6 Providers
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8 max-w-3xl">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-zinc-50">
            Benchmark &amp; Optimize Your Monthly LLM Spend
          </h1>
          <p className="mt-3 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
            Describe your AI workloads in plain English or enter them directly
            below. TokenTrim evaluates deterministic model downgrades, prompt
            caching, async batch pricing, smart routing, and Meterline committed
            capacity without double-counting.
          </p>
        </div>

        <WorkloadForm />
      </main>
    </div>
  );
}

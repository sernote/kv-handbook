import { useState } from 'react';
import type { Locale } from '@/i18n';
import e1Data from '@/data/benchmarks/e1-vllm-apc.json';

interface Props {
  locale: Locale;
}

type TabMode = 'sweep' | 'drift';
type MetricMode = 'ttft' | 'speedup';
type BlockFilter = 'both' | 16 | 32;

export default function BenchmarkE1Chart({ locale }: Props) {
  const isRu = locale === 'ru';
  const [tab, setTab] = useState<TabMode>('sweep');
  const [metric, setMetric] = useState<MetricMode>('ttft');
  const [blockFilter, setBlockFilter] = useState<BlockFilter>(16);

  const sweepRows = e1Data.block_sweep.filter((r) =>
    blockFilter === 'both' ? true : r.block_size === blockFilter,
  );
  const maxColdMs = Math.max(...e1Data.block_sweep.map((r) => r.cold_ttft_ms));
  const maxSpeedup = Math.max(...e1Data.block_sweep.map((r) => r.speedup));
  const maxDriftMs = Math.max(...e1Data.drift_probe_4k.map((r) => Math.max(r.ttft_ms, r.cold_baseline_ms)));

  return (
    <figure className="wide-breakout rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="text-xs font-bold tracking-wider uppercase text-[var(--color-evict)]">
            {isRu ? 'Эксперимент E1 · Реальный замер GPU' : 'Experiment E1 · Live GPU Measurement'}
          </div>
          <h3 className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
            {tab === 'sweep'
              ? isRu
                ? 'vLLM APC: холодный prefill против тёплого кэша (1K–16K)'
                : 'vLLM APC: Cold Prefill vs Warm Prefix Cache (1K–16K)'
              : isRu
                ? 'Цена мутации 1 токена в префиксе 4K (block_size = 16)'
                : '1-Token Mid-Prefix Drift Penalty at 4K Tokens (block_size = 16)'}
          </h3>
        </div>

        <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('sweep')}
            className={`cursor-pointer rounded-md px-3 py-1.5 transition ${
              tab === 'sweep'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {isRu ? 'Холодный vs Тёплый' : 'Cold vs Warm'}
          </button>
          <button
            type="button"
            onClick={() => setTab('drift')}
            className={`cursor-pointer rounded-md px-3 py-1.5 transition ${
              tab === 'drift'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {isRu ? 'Дрейф 1 токена (4K)' : '1-Token Drift (4K)'}
          </button>
        </div>
      </div>

      {tab === 'sweep' ? (
        <div className="mt-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[var(--text-muted)]">block_size:</span>
              {([16, 32, 'both'] as BlockFilter[]).map((bf) => (
                <button
                  key={String(bf)}
                  type="button"
                  onClick={() => setBlockFilter(bf)}
                  className={`cursor-pointer rounded-md border px-2 py-0.5 font-mono font-semibold ${
                    blockFilter === bf
                      ? 'border-[var(--color-hit)] bg-[var(--color-hit-soft)] text-[var(--color-hit)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {bf === 'both' ? (isRu ? 'Оба' : 'Both') : bf}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMetric('ttft')}
                className={`cursor-pointer rounded-md border px-2.5 py-0.5 font-semibold ${
                  metric === 'ttft'
                    ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                TTFT (ms)
              </button>
              <button
                type="button"
                onClick={() => setMetric('speedup')}
                className={`cursor-pointer rounded-md border px-2.5 py-0.5 font-semibold ${
                  metric === 'speedup'
                    ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {isRu ? 'Ускорение (×)' : 'Speedup (×)'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {sweepRows.map((row) => {
              const coldPct = Math.max(2, (row.cold_ttft_ms / maxColdMs) * 100);
              const warmPct = Math.max(2, (row.warm_p50_ms / maxColdMs) * 100);
              const spdPct = Math.max(4, (row.speedup / maxSpeedup) * 100);

              return (
                <div
                  key={`${row.block_size}-${row.prefix_tokens}`}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                    <span className="font-bold text-[var(--text-primary)]">
                      {(row.prefix_tokens / 1024).toFixed(0)}K tokens
                      <span className="ml-2 rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                        bs={row.block_size}
                      </span>
                    </span>
                    <span className="font-bold text-[var(--color-hit)]">{row.speedup}× faster</span>
                  </div>

                  {metric === 'ttft' ? (
                    <div className="space-y-1.5 text-[11px] font-mono">
                      <div className="flex items-center gap-2">
                        <span className="w-16 shrink-0 text-[var(--color-write)]">Cold</span>
                        <div className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${coldPct}%`, backgroundColor: 'var(--color-write)' }}
                          />
                        </div>
                        <span className="w-20 shrink-0 text-right text-[var(--text-primary)]">
                          {row.cold_ttft_ms.toFixed(1)} ms
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-16 shrink-0 text-[var(--color-hit)]">Warm p50</span>
                        <div className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${warmPct}%`, backgroundColor: 'var(--color-hit)' }}
                          />
                        </div>
                        <span className="w-20 shrink-0 text-right text-[var(--text-primary)]">
                          {row.warm_p50_ms.toFixed(1)} ms
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-[11px] font-mono">
                      <span className="w-16 shrink-0 text-[var(--color-hit)]">Speedup</span>
                      <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${spdPct}%`, backgroundColor: 'var(--color-hit)' }}
                        />
                      </div>
                      <span className="w-20 shrink-0 text-right font-bold text-[var(--color-hit)]">
                        {row.speedup}×
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-xs text-[var(--text-secondary)]">
            {isRu
              ? `Базовый прогретый 4K-префикс: тёплый TTFT = ${e1Data.drift_probe_4k[0].warm_baseline_ms} мс, холодный = ${e1Data.drift_probe_4k[0].cold_baseline_ms} мс. Сдвиг единственной мутации к концу линейно возвращает выигрыш кэша:`
              : `Warmed 4K prefix baseline: warm TTFT = ${e1Data.drift_probe_4k[0].warm_baseline_ms} ms, cold = ${e1Data.drift_probe_4k[0].cold_baseline_ms} ms. Moving a single 1-token mutation later linearly recovers prefill savings:`}
          </p>

          {e1Data.drift_probe_4k.map((pt) => {
            const pct = Math.max(3, (pt.ttft_ms / maxDriftMs) * 100);
            const barColor =
              pt.offset_pct <= 25
                ? 'var(--color-drift)'
                : pt.offset_pct <= 75
                  ? 'var(--color-write)'
                  : 'var(--color-hit)';

            return (
              <div
                key={pt.offset_pct}
                className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3 py-2.5 font-mono text-xs"
              >
                <span className="w-28 shrink-0 text-[var(--text-primary)]">
                  @{pt.offset_pct}% <span className="text-[var(--text-muted)]">(tok {pt.mutated_token_idx})</span>
                </span>
                <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: barColor }} />
                </div>
                <span className="w-20 shrink-0 text-right font-bold" style={{ color: barColor }}>
                  {pt.ttft_ms.toFixed(1)} ms
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Provenance Footer */}
      <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 font-mono text-[11px] text-[var(--text-muted)]">
        <span>
          {e1Data.gpu_name} ({Math.round(e1Data.gpu_vram_mb / 1024)} GB) · vLLM {e1Data.vllm_version} · {e1Data.model}
        </span>
        <span>{e1Data.timestamp_utc.slice(0, 10)} · notebooks/e1_vllm_apc_block_sweep.py</span>
      </figcaption>
    </figure>
  );
}

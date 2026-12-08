import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';

interface Props {
  locale: Locale;
}

type GpuId = 'l4' | 'h100' | 'b200';
type ModelId = 'qwen3-8b-bf16' | 'qwen3-8b-fp8' | 'llama3-70b-bf16' | 'deepseek-v3-mla';
type TierId = 'dram-pcie5' | 'nvme-mflashkv' | 'rdma-400g' | 'object-s3';

interface GpuSpec {
  id: GpuId;
  label: string;
  effTflops: number; // effective BF16 prefill TFLOPS (~55% MFU)
}

interface ModelSpec {
  id: ModelId;
  label: string;
  kvKiBPerTok: number;
  activeParamsB: number;
  attnFactor: number; // relative quadratic attention cost factor
}

interface TierSpec {
  id: TierId;
  labelEn: string;
  labelRu: string;
  effGBps: number;
  setupMs: number;
}

const GPUS: GpuSpec[] = [
  { id: 'l4', label: 'NVIDIA L4', effTflops: 65 },
  { id: 'h100', label: 'NVIDIA H100 SXM', effTflops: 540 },
  { id: 'b200', label: 'NVIDIA B200', effTflops: 1240 },
];

const MODELS: ModelSpec[] = [
  { id: 'qwen3-8b-bf16', label: 'Qwen3-8B · GQA BF16 (144 KiB/tok)', kvKiBPerTok: 144, activeParamsB: 8, attnFactor: 1.0 },
  { id: 'qwen3-8b-fp8', label: 'Qwen3-8B · GQA FP8 (72 KiB/tok)', kvKiBPerTok: 72, activeParamsB: 8, attnFactor: 1.0 },
  { id: 'llama3-70b-bf16', label: 'Llama-3.3-70B · GQA BF16 (320 KiB/tok)', kvKiBPerTok: 320, activeParamsB: 70, attnFactor: 2.2 },
  { id: 'deepseek-v3-mla', label: 'DeepSeek-V3 · MLA BF16 (70 KiB/tok)', kvKiBPerTok: 70, activeParamsB: 37, attnFactor: 1.4 },
];

const TIERS: TierSpec[] = [
  { id: 'dram-pcie5', labelEn: 'CPU DRAM · PCIe Gen5 (48 GB/s)', labelRu: 'CPU DRAM · PCIe Gen5 (48 ГБ/с)', effGBps: 48, setupMs: 1.5 },
  { id: 'nvme-mflashkv', labelEn: 'Local NVMe · MFlashKV (12 GB/s)', labelRu: 'Локальный NVMe · MFlashKV (12 ГБ/с)', effGBps: 12, setupMs: 3.0 },
  { id: 'rdma-400g', labelEn: 'Cluster RDMA 400G (38 GB/s)', labelRu: 'Кластерный RDMA 400G (38 ГБ/с)', effGBps: 38, setupMs: 4.0 },
  { id: 'object-s3', labelEn: 'Object Store / S3 (2.5 GB/s)', labelRu: 'Объектное хранилище S3 (2,5 ГБ/с)', effGBps: 2.5, setupMs: 25.0 },
];

const PLOT_LENGTHS = [2048, 4096, 8192, 16384, 32768, 65536, 131072];

function calcRecomputeMs(tokens: number, model: ModelSpec, gpu: GpuSpec): number {
  // Analytical prefill roofline: 2 * N_active * S (GEMM) + quadratic attention term
  const gemmFlops = 2 * model.activeParamsB * 1e9 * tokens;
  const attnFlops = 2.6e5 * model.attnFactor * tokens * tokens;
  const totalTflops = (gemmFlops + attnFlops) / 1e12;
  return (totalTflops / gpu.effTflops) * 1000.0;
}

function calcRestoreMs(tokens: number, model: ModelSpec, tier: TierSpec): number {
  const bytes = tokens * model.kvKiBPerTok * 1024;
  const gb = bytes / 1e9;
  return tier.setupMs + (gb / tier.effGBps) * 1000.0;
}

export default function OffloadRooflineSimulator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  const [gpuId, setGpuId] = useState<GpuId>('h100');
  const [modelId, setModelId] = useState<ModelId>('llama3-70b-bf16');
  const [tierId, setTierId] = useState<TierId>('dram-pcie5');
  const [prefixK, setPrefixK] = useState<number>(32); // 2K..128K
  const [reuseCount, setReuseCount] = useState<number>(6);

  const gpu = GPUS.find((g) => g.id === gpuId) ?? GPUS[1];
  const model = MODELS.find((m) => m.id === modelId) ?? MODELS[2];
  const tier = TIERS.find((t) => t.id === tierId) ?? TIERS[0];
  const prefixTokens = prefixK * 1024;

  const metrics = useMemo(() => {
    const recomputeMs = calcRecomputeMs(prefixTokens, model, gpu);
    const restoreMs = calcRestoreMs(prefixTokens, model, tier);
    const kvBytes = prefixTokens * model.kvKiBPerTok * 1024;
    const kvGb = kvBytes / (1024 ** 3);
    const offloadWins = restoreMs < recomputeMs;
    const speedup = offloadWins ? recomputeMs / restoreMs : restoreMs / recomputeMs;

    // Find crossover token length (2K..128K)
    let crossoverK: number | null = null;
    for (let k = 2; k <= 128; k += 2) {
      const rMs = calcRecomputeMs(k * 1024, model, gpu);
      const tMs = calcRestoreMs(k * 1024, model, tier);
      if (tMs < rMs) {
        crossoverK = k;
        break;
      }
    }

    const curve = PLOT_LENGTHS.map((len) => ({
      tokens: len,
      recomputeMs: calcRecomputeMs(len, model, gpu),
      restoreMs: calcRestoreMs(len, model, tier),
    }));

    return { recomputeMs, restoreMs, kvGb, offloadWins, speedup, crossoverK, curve };
  }, [prefixTokens, model, gpu, tier]);

  // SVG plot geometry
  const W = 720;
  const H = 270;
  const padL = 66;
  const padR = 28;
  const padT = 22;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxY = Math.max(
    100,
    ...metrics.curve.map((p) => Math.max(p.recomputeMs, p.restoreMs)),
  );
  const yMaxNice = Math.ceil(maxY / 500) * 500;
  const xPos = (tokens: number) => padL + ((tokens - 2048) / (131072 - 2048)) * plotW;
  const yPos = (ms: number) => padT + plotH * (1 - Math.min(1, ms / yMaxNice));

  const recomputeLine = metrics.curve
    .map((p) => `${xPos(p.tokens).toFixed(1)},${yPos(p.recomputeMs).toFixed(1)}`)
    .join(' ');
  const restoreLine = metrics.curve
    .map((p) => `${xPos(p.tokens).toFixed(1)},${yPos(p.restoreMs).toFixed(1)}`)
    .join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMaxNice * f));
  const fmtMs = (v: number) =>
    v >= 1000
      ? `${(v / 1000).toLocaleString(numLocale, { maximumFractionDigits: 2 })} ${isRu ? 'с' : 's'}`
      : `${v.toLocaleString(numLocale, { maximumFractionDigits: 1 })} ${isRu ? 'мс' : 'ms'}`;

  return (
    <figure className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-[10px] font-bold tracking-widest uppercase text-[var(--color-evict)]">
              {isRu ? 'Симулятор № 2 · Рисунок 3.1' : 'Simulator #2 · Figure 3.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? 'Roofline-калькулятор: пересчёт prefill против выгрузки KV'
                : 'Recompute vs Transfer Roofline Explorer'}
            </div>
          </div>
          <span className="font-mono text-[10px] text-[var(--text-muted)]">
            {isRu ? 'Аналитическая модель критического пути' : 'Analytical critical-path model'}
          </span>
        </div>

        {/* Controls Grid */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="block font-mono text-[11px]">
            <span className="mb-1 block text-[var(--text-muted)]">GPU</span>
            <select
              value={gpuId}
              onChange={(e) => setGpuId(e.target.value as GpuId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              {GPUS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block font-mono text-[11px]">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Модель и KV/токен' : 'Model & KV/token'}</span>
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value as ModelId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block font-mono text-[11px]">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Внешний уровень хранения' : 'External storage tier'}</span>
            <select
              value={tierId}
              onChange={(e) => setTierId(e.target.value as TierId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              {TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {isRu ? t.labelRu : t.labelEn}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Sliders */}
        <div className="mt-3.5 grid gap-4 sm:grid-cols-2">
          <label className="block font-mono text-[11px]">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>{isRu ? 'Длина префикса' : 'Prefix length'}</span>
              <span className="font-bold text-[var(--text-primary)] tabular-nums">{prefixK}K tok</span>
            </div>
            <input
              type="range"
              min={2}
              max={128}
              step={2}
              value={prefixK}
              onChange={(e) => setPrefixK(Number(e.target.value))}
              className="w-full accent-[var(--color-evict)]"
            />
          </label>

          <label className="block font-mono text-[11px]">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>{isRu ? 'Повторов на 1 запись' : 'Reads per write'}</span>
              <span className="font-bold text-[var(--text-primary)] tabular-nums">{reuseCount}×</span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={1}
              value={reuseCount}
              onChange={(e) => setReuseCount(Number(e.target.value))}
              className="w-full accent-[var(--color-hit)]"
            />
          </label>
        </div>

        {/* Legend */}
        <div className="mt-4 mb-2 flex flex-wrap items-center gap-4 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-write)]"></span>
            {isRu ? 'Пересчёт prefill на GPU' : 'GPU Prefill Recompute'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-evict)]"></span>
            {isRu ? 'Возврат KV с внешнего уровня' : 'External Tier KV Restore'}
          </span>
          {metrics.crossoverK !== null && (
            <span className="text-[var(--text-muted)]">
              {isRu ? `Точка окупаемости: ~${metrics.crossoverK}K tok` : `Crossover: ~${metrics.crossoverK}K tok`}
            </span>
          )}
        </div>

        {/* SVG Plot */}
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={isRu ? 'График пересчёт против переноса KV' : 'Recompute vs Transfer Roofline'}>
          {yTicks.map((tick) => {
            const y = yPos(tick);
            return (
              <g key={tick}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray={tick === 0 ? undefined : '3 3'} />
                <text x={padL - 8} y={y + 3.5} textAnchor="end" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {tick >= 1000 ? `${(tick / 1000).toFixed(1)}${isRu ? 'с' : 's'}` : `${tick}${isRu ? 'мс' : 'ms'}`}
                </text>
              </g>
            );
          })}

          {[2, 16, 32, 64, 96, 128].map((k) => (
            <text key={k} x={xPos(k * 1024)} y={H - 12} textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace">
              {k}K
            </text>
          ))}

          {/* Selected prefix crosshair */}
          <line
            x1={xPos(prefixTokens)}
            y1={padT}
            x2={xPos(prefixTokens)}
            y2={H - padB}
            stroke="var(--text-primary)"
            strokeWidth="1.2"
            strokeDasharray="3 2"
            opacity="0.65"
          />

          <polyline fill="none" stroke="var(--color-write)" strokeWidth="2.4" points={recomputeLine} />
          <polyline fill="none" stroke="var(--color-evict)" strokeWidth="2.4" points={restoreLine} />

          <circle cx={xPos(prefixTokens)} cy={yPos(metrics.recomputeMs)} r={5.5} fill="var(--color-write)" stroke="var(--bg-surface)" strokeWidth="1.8" />
          <circle cx={xPos(prefixTokens)} cy={yPos(metrics.restoreMs)} r={5.5} fill="var(--color-evict)" stroke="var(--bg-surface)" strokeWidth="1.8" />
        </svg>

        {/* Tabular Telemetry Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 font-mono text-xs tabular-nums">
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Объём KV: ' : 'KV payload: '}</span>
            <strong className="text-[var(--text-primary)]">
              {metrics.kvGb >= 1
                ? `${metrics.kvGb.toLocaleString(numLocale, { maximumFractionDigits: 2 })} ${isRu ? 'ГиБ' : 'GiB'}`
                : `${(metrics.kvGb * 1024).toLocaleString(numLocale, { maximumFractionDigits: 0 })} ${isRu ? 'МиБ' : 'MiB'}`}
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Пересчёт: ' : 'Recompute: '}</span>
            <strong className="text-[var(--color-write)]">{fmtMs(metrics.recomputeMs)}</strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Возврат KV: ' : 'Restore: '}</span>
            <strong className="text-[var(--color-evict)]">{fmtMs(metrics.restoreMs)}</strong>
          </span>
          <span
            className="rounded px-2 py-0.5 font-bold"
            style={{
              backgroundColor: metrics.offloadWins ? 'var(--color-hit-soft)' : 'var(--color-drift-soft)',
              color: metrics.offloadWins ? 'var(--color-hit)' : 'var(--color-drift)',
            }}
          >
            {metrics.offloadWins
              ? isRu
                ? `Выгрузка быстрее (${metrics.speedup.toLocaleString(numLocale, { maximumFractionDigits: 1 })}×)`
                : `Offload wins (${metrics.speedup.toFixed(1)}× faster)`
              : isRu
                ? `Пересчёт быстрее (${metrics.speedup.toLocaleString(numLocale, { maximumFractionDigits: 1 })}×)`
                : `Recompute wins (${metrics.speedup.toFixed(1)}× faster)`}
          </span>
        </div>

        {reuseCount <= 2 && (
          <div className="mt-2.5 rounded-lg border border-[var(--color-write)]/35 bg-[var(--color-write-soft)] px-3 py-2 font-mono text-[11px] text-[var(--text-primary)]">
            {isRu
              ? `Внимание на write path: при ${reuseCount}× повторах трафик записи в хранилище почти не окупается — внешняя выгрузка сжигает PCIe/DRAM/NIC впустую.`
              : `Write-path warning: at ${reuseCount}× reads per write, saving cold prefixes burns PCIe/DRAM/NIC bandwidth with little net payoff.`}
          </div>
        )}
      </div>

      <figcaption className="mt-2.5 font-mono text-[11px] leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 3.1 — Аналитический roofline пересчёта prefill против восстановления KV с внешнего уровня. Показывает, как выбор модели (MLA/FP8), скорость GPU и пропускная способность шины сдвигают точку окупаемости.'
          : 'Figure 3.1 — Analytical roofline comparing GPU prefill recomputation against external-tier KV restoration across GPU compute, model KV footprint (MLA/FP8), and interconnect bandwidth.'}
      </figcaption>
    </figure>
  );
}

import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import {
  ROOFLINE_GPUS,
  ROOFLINE_MODELS,
  ROOFLINE_TIERS,
  calcRecomputeMs,
  calcRestoreMs,
  calcRoofline,
  type GpuId,
  type ModelId,
  type TierId,
} from '@/lib/simulators-math';

interface Props {
  locale: Locale;
}

const PLOT_LENGTHS = [2048, 4096, 8192, 16384, 32768, 65536, 131072];

export default function OffloadRooflineSimulator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  const [gpuId, setGpuId] = useState<GpuId>('h100');
  const [modelId, setModelId] = useState<ModelId>('qwen3-8b-bf16');
  const [tierId, setTierId] = useState<TierId>('object-s3');
  const [prefixK, setPrefixK] = useState<number>(16); // 2K..128K
  const [reuseCount, setReuseCount] = useState<number>(6);

  const prefixTokens = prefixK * 1024;

  const metrics = useMemo(() => {
    const res = calcRoofline(gpuId, modelId, tierId, prefixTokens, reuseCount);
    const curve = PLOT_LENGTHS.map((len) => ({
      tokens: len,
      recomputeMs: calcRecomputeMs(len, res.model, res.gpu),
      restoreMs: calcRestoreMs(len, res.model, res.tier, res.gpu),
    }));
    return { ...res, curve };
  }, [gpuId, modelId, tierId, prefixTokens, reuseCount]);

  // SVG plot geometry
  const W = 720;
  const H = 270;
  const padL = 66;
  const padR = 28;
  const padT = 22;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxY = Math.max(100, ...metrics.curve.map((p) => Math.max(p.recomputeMs, p.restoreMs)));
  const yMaxNice = Math.ceil(maxY / 500) * 500;
  const xPos = (tokens: number) => padL + ((tokens - 2048) / (131072 - 2048)) * plotW;
  const yPos = (ms: number) => padT + plotH * (1 - Math.min(1, ms / yMaxNice));

  const recomputeLine = metrics.curve
    .map((p) => `${xPos(p.tokens).toFixed(1)},${yPos(p.recomputeMs).toFixed(1)}`)
    .join(' ');
  const restoreLine = metrics.curve
    .map((p) => `${xPos(p.tokens).toFixed(1)},${yPos(p.restoreMs).toFixed(1)}`)
    .join(' ');

  // Crossover zone polygons (subtle translucent shading between curves)
  const crossTok = metrics.crossoverTokens;
  const hasInteriorCross = crossTok !== null && crossTok > 2048 && crossTok < 131072;
  const crossX = hasInteriorCross ? xPos(crossTok) : null;
  const crossY = hasInteriorCross ? yPos(calcRecomputeMs(crossTok, metrics.model, metrics.gpu)) : null;

  const betweenPolygon = [
    ...metrics.curve.map((p) => `${xPos(p.tokens).toFixed(1)},${yPos(p.recomputeMs).toFixed(1)}`),
    ...[...metrics.curve].reverse().map((p) => `${xPos(p.tokens).toFixed(1)},${yPos(p.restoreMs).toFixed(1)}`),
  ].join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMaxNice * f));
  const fmtMs = (v: number) =>
    Math.abs(v) >= 1000
      ? `${(v / 1000).toLocaleString(numLocale, { maximumFractionDigits: 2 })} ${isRu ? 'с' : 's'}`
      : `${v.toLocaleString(numLocale, { maximumFractionDigits: 1 })} ${isRu ? 'мс' : 'ms'}`;

  const crossoverLabel =
    metrics.crossoverTokens === null
      ? isRu
        ? '> 128K tok (пересчёт быстрее везде)'
        : '> 128K tok (recompute wins across range)'
      : metrics.crossoverTokens <= 512
        ? isRu
          ? '< 1K tok (выгрузка быстрее почти сразу)'
          : '< 1K tok (offload wins immediately)'
        : isRu
          ? `~${(metrics.crossoverTokens / 1024).toLocaleString(numLocale, { maximumFractionDigits: 1 })}K tok`
          : `~${(metrics.crossoverTokens / 1024).toFixed(1)}K tok`;

  return (
    <figure id="sim-roofline" className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--color-evict)]">
              {isRu ? 'Симулятор № 2 · Рисунок 3.1' : 'Simulator #2 · Figure 3.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? 'Roofline-калькулятор: пересчёт prefill против выгрузки KV'
                : 'Recompute vs Transfer Roofline Explorer'}
            </div>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {isRu ? `Эфф. шина: ${metrics.effGBps} ГБ/с` : `Eff. link: ${metrics.effGBps} GB/s`}
          </span>
        </div>

        {/* Controls Grid */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">GPU</span>
            <select
              value={gpuId}
              onChange={(e) => setGpuId(e.target.value as GpuId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
            >
              {ROOFLINE_GPUS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Модель и KV/токен' : 'Model & KV/token'}</span>
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value as ModelId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
            >
              {ROOFLINE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Внешний уровень хранения' : 'External storage tier'}</span>
            <select
              value={tierId}
              onChange={(e) => setTierId(e.target.value as TierId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
            >
              {ROOFLINE_TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {isRu ? t.labelRu : t.labelEn}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Sliders */}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block font-mono text-xs">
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

          <label className="block font-mono text-xs">
            <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
              <span>{isRu ? 'Повторов чтения на 1 запись (R)' : 'Reads per write (R)'}</span>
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
        <div className="mt-4 mb-2 flex flex-wrap items-center gap-4 font-mono text-xs">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-write)]"></span>
            {isRu ? 'Пересчёт prefill на GPU (сплошная)' : 'GPU Prefill Recompute (solid)'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-evict)]"></span>
            {isRu ? 'Возврат KV с внешнего уровня (пунктир)' : 'External Tier KV Restore (dashed)'}
          </span>
          <span className="text-[var(--text-muted)]">
            {isRu ? `Граница: ${crossoverLabel}` : `Crossover: ${crossoverLabel}`}
          </span>
        </div>

        {/* SVG Plot */}
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={isRu ? 'График пересчёт против переноса KV' : 'Recompute vs Transfer Roofline'}>
          {yTicks.map((tick) => {
            const y = yPos(tick);
            return (
              <g key={tick}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray={tick === 0 ? undefined : '3 3'} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fill="var(--text-muted)" fontSize="11" fontFamily="JetBrains Mono, monospace">
                  {tick >= 1000
                    ? `${(tick / 1000).toLocaleString(numLocale, { maximumFractionDigits: 1 })}${isRu ? 'с' : 's'}`
                    : `${tick}${isRu ? 'мс' : 'ms'}`}
                </text>
              </g>
            );
          })}

          {[2, 16, 32, 64, 96, 128].map((k) => (
            <text key={k} x={xPos(k * 1024)} y={H - 12} textAnchor="middle" fill="var(--text-muted)" fontSize="11" fontFamily="JetBrains Mono, monospace">
              {k}K
            </text>
          ))}

          <polygon
            points={betweenPolygon}
            fill={metrics.offloadWins ? 'var(--color-hit)' : 'var(--color-write)'}
            opacity="0.08"
          />

          {crossX !== null && crossY !== null && (
            <g>
              <line
                x1={crossX}
                y1={padT}
                x2={crossX}
                y2={H - padB}
                stroke="var(--color-hit)"
                strokeWidth="1.2"
                strokeDasharray="4 3"
                opacity="0.7"
              />
              <circle cx={crossX} cy={crossY} r={4.5} fill="var(--color-hit)" stroke="var(--bg-surface)" strokeWidth="1.5" />
            </g>
          )}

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

          <polyline fill="none" stroke="var(--color-write)" strokeWidth="2.5" points={recomputeLine} />
          <polyline fill="none" stroke="var(--color-evict)" strokeWidth="2.5" strokeDasharray="6 4" points={restoreLine} />

          {/* Clickable length hit-targets along the curve */}
          {PLOT_LENGTHS.map((len) => (
            <g
              key={len}
              className="cursor-pointer"
              onClick={() => setPrefixK(Math.round(len / 1024))}
            >
              <rect
                x={xPos(len) - 18}
                y={padT}
                width={36}
                height={plotH}
                fill="transparent"
              />
            </g>
          ))}

          <circle cx={xPos(prefixTokens)} cy={yPos(metrics.recomputeMs)} r={5.5} fill="var(--color-write)" stroke="var(--bg-surface)" strokeWidth="1.8" />
          <circle cx={xPos(prefixTokens)} cy={yPos(metrics.restoreMs)} r={5.5} fill="var(--color-evict)" stroke="var(--bg-surface)" strokeWidth="1.8" />
        </svg>

        {/* Tabular Telemetry Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 font-mono text-xs tabular-nums">
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Объём KV: ' : 'KV payload: '}</span>
            <strong className="text-[var(--text-primary)]">
              {metrics.kvGiB >= 1
                ? `${metrics.kvGiB.toLocaleString(numLocale, { maximumFractionDigits: 2 })} ${isRu ? 'ГиБ' : 'GiB'}`
                : `${(metrics.kvGiB * 1024).toLocaleString(numLocale, { maximumFractionDigits: 0 })} ${isRu ? 'МиБ' : 'MiB'}`}
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Пересчёт: ' : 'Recompute: '}</span>
            <strong className="text-[var(--color-write)]">{fmtMs(metrics.recomputeMs)}</strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Чтение KV: ' : 'Restore: '}</span>
            <strong className="text-[var(--color-evict)]">{fmtMs(metrics.restoreMs)}</strong>
          </span>
          <span
            className="rounded px-2.5 py-1 font-bold"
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

        {/* Amortized Write-Path Balance */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-subtle)]/75 px-4 py-2.5 font-mono text-xs tabular-nums">
          <span className="text-[var(--text-secondary)]">
            {isRu ? `Баланс с учётом записи (${reuseCount}× чтений − запись ${fmtMs(metrics.writeMs)}):` : `Net balance incl. write (${reuseCount}× reads − write ${fmtMs(metrics.writeMs)}):`}
          </span>
          <strong style={{ color: metrics.amortizedPaysOff ? 'var(--color-hit)' : 'var(--color-drift)' }}>
            {metrics.amortizedNetSavingsMs >= 0 ? '+' : '−'}
            {fmtMs(Math.abs(metrics.amortizedNetSavingsMs))}{' '}
            {metrics.amortizedPaysOff
              ? isRu
                ? '(окупается)'
                : '(pays off)'
              : isRu
                ? '(не окупает запись)'
                : '(does not pay off write)'}
          </strong>
        </div>
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 3.1 — Аналитический roofline пересчёта prefill против восстановления полного KV с внешнего уровня (модель 1× GPU с учётом PCIe Gen4/Gen5 и амортизации записи R × (Tпересчёта − Tчтения) − Tзаписи).'
          : 'Figure 3.1 — Analytical roofline comparing GPU prefill recomputation against full-KV restoration from an external tier (1× GPU model with PCIe Gen4/Gen5 caps and write-path amortization R × (T_recompute − T_read) − T_write).'}
      </figcaption>
    </figure>
  );
}

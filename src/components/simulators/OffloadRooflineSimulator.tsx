import { useMemo, useRef, useState } from 'react';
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
import FigureStage from '@/components/figures/FigureStage';
import DeltaBracket from '@/components/figures/DeltaBracket';

interface Props {
  locale: Locale;
}

type StoryPreset = 'gqa-s3' | 'mla-dram' | 'l4-hybrid' | 'custom';
const PLOT_LENGTHS = [2048, 4096, 8192, 16384, 32768, 65536, 131072];

export default function OffloadRooflineSimulator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  const [preset, setPreset] = useState<StoryPreset>('gqa-s3');
  const [gpuId, setGpuId] = useState<GpuId>('h100');
  const [modelId, setModelId] = useState<ModelId>('qwen3-8b-bf16');
  const [tierId, setTierId] = useState<TierId>('object-s3');
  const [prefixK, setPrefixK] = useState<number>(16); // 2..128
  const [reuseCount, setReuseCount] = useState<number>(6);
  const [showHardware, setShowHardware] = useState(false);
  const svgOverlayRef = useRef<SVGRectElement | null>(null);

  function applyPreset(id: Exclude<StoryPreset, 'custom'>) {
    setPreset(id);
    if (id === 'gqa-s3') {
      setGpuId('h100');
      setModelId('qwen3-8b-bf16');
      setTierId('object-s3');
      setPrefixK(16);
      setReuseCount(6);
    } else if (id === 'mla-dram') {
      setGpuId('h100');
      setModelId('kimi-k31-pro');
      setTierId('dram-pcie');
      setPrefixK(32);
      setReuseCount(6);
    } else {
      setGpuId('l4');
      setModelId('qwen4-35b-a3b');
      setTierId('dram-pcie');
      setPrefixK(32);
      setReuseCount(6);
    }
  }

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
  const W = 760;
  const H = 264;
  const padL = 62;
  const padR = 118;
  const padT = 20;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const rawMax = Math.max(100, ...metrics.curve.map((p) => Math.max(p.recomputeMs, p.restoreMs)));
  const niceStep = rawMax > 8000 ? 4000 : rawMax > 3000 ? 1000 : rawMax > 1000 ? 500 : 200;
  const yMaxNice = Math.ceil(rawMax / niceStep) * niceStep;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMaxNice * f));

  const xPos = (tokens: number) => padL + ((tokens - 2048) / (131072 - 2048)) * plotW;
  const yPos = (ms: number) => padT + plotH * (1 - Math.min(1, ms / yMaxNice));

  const recomputeLine = metrics.curve.map((p) => `${xPos(p.tokens).toFixed(1)},${yPos(p.recomputeMs).toFixed(1)}`).join(' ');
  const restoreLine = metrics.curve.map((p) => `${xPos(p.tokens).toFixed(1)},${yPos(p.restoreMs).toFixed(1)}`).join(' ');

  const crossTok = metrics.crossoverTokens;
  const hasInteriorCross = crossTok !== null && crossTok > 2048 && crossTok < 131072;
  const crossX = hasInteriorCross ? xPos(crossTok) : null;
  const crossY = hasInteriorCross ? yPos(calcRecomputeMs(crossTok, metrics.model, metrics.gpu)) : null;

  const fmtMs = (v: number) =>
    Math.abs(v) >= 1000
      ? `${(v / 1000).toLocaleString(numLocale, { maximumFractionDigits: 2 })} ${isRu ? 'с' : 's'}`
      : `${v.toLocaleString(numLocale, { maximumFractionDigits: 1 })} ${isRu ? 'мс' : 'ms'}`;

  function handlePointer(e: React.PointerEvent<SVGRectElement>) {
    if (!svgOverlayRef.current) return;
    const svg = svgOverlayRef.current.ownerSVGElement;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const svgPt = pt.matrixTransform(ctm.inverse());
    const norm = Math.max(0, Math.min(1, (svgPt.x - padL) / plotW));
    const k = Math.round((2 + norm * 126) / 2) * 2;
    setPrefixK(Math.max(2, Math.min(128, k)));
  }

  const diffMs = Math.abs(metrics.recomputeMs - metrics.restoreMs);
  const bracketLabel = metrics.offloadWins
    ? isRu
      ? `выгрузка −${fmtMs(diffMs)}`
      : `offload −${fmtMs(diffMs)}`
    : isRu
      ? `пересчёт −${fmtMs(diffMs)}`
      : `recompute −${fmtMs(diffMs)}`;

  const narrative = metrics.offloadWins
    ? isRu
      ? `На ${prefixK}K токенах чтение KV (${fmtMs(metrics.restoreMs)}) быстрее пересчёта (${fmtMs(metrics.recomputeMs)}) в ${metrics.speedup.toLocaleString(numLocale, { maximumFractionDigits: 1 })}×; при R=${reuseCount} выгрузка ${metrics.amortizedPaysOff ? 'окупает запись' : 'ещё не окупает запись'}.`
      : `At ${prefixK}K tokens, KV restore (${fmtMs(metrics.restoreMs)}) beats recompute (${fmtMs(metrics.recomputeMs)}) by ${metrics.speedup.toFixed(1)}×; at R=${reuseCount} reads, offloading ${metrics.amortizedPaysOff ? 'pays off the write' : 'still loses on write cost'}.`
    : isRu
      ? `На ${prefixK}K токенах пересчёт prefill (${fmtMs(metrics.recomputeMs)}) быстрее чтения с внешнего уровня (${fmtMs(metrics.restoreMs)}) на ${fmtMs(diffMs)} — тяните курсор вправо до пересечения.`
      : `At ${prefixK}K tokens, GPU prefill recompute (${fmtMs(metrics.recomputeMs)}) beats external restore (${fmtMs(metrics.restoreMs)}) by ${fmtMs(diffMs)} — drag right to cross the breakeven point.`;

  const shortGpu = gpuId.toUpperCase();
  const shortModel =
    modelId === 'qwen3-8b-bf16'
      ? 'Qwen3-8B'
      : modelId === 'qwen3-8b-fp8'
        ? 'Qwen3-8B FP8'
        : modelId === 'qwen3-32b-bf16'
          ? 'Qwen3-32B'
          : modelId === 'kimi-k31-pro'
            ? 'Kimi-K3.1-Pro'
            : modelId === 'qwen4-35b-a3b'
              ? 'Qwen4-35B'
              : 'DeepSeek-V4.1';
  const shortTier =
    tierId === 'dram-pcie' ? 'DRAM' : tierId === 'nvme-dense' ? 'NVMe' : tierId === 'rdma-400g' ? 'RDMA' : 'S3';

  return (
    <FigureStage
      id="sim-roofline"
      title={
        isRu
          ? 'Когда загрузка KV с DRAM / NVMe / S3 быстрее пересчёта prefill?'
          : 'When is loading KV from DRAM / NVMe / S3 faster than recomputing prefill?'
      }
      tabs={
        <>
          {(
            [
              ['gqa-s3', isRu ? 'GQA + S3 (пересчёт быстрее)' : 'GQA + S3 (Recompute wins)'],
              ['mla-dram', isRu ? 'Kimi-K3.1 + DRAM (выгрузка быстрее)' : 'Kimi-K3.1 + DRAM (Offload wins)'],
              ['l4-hybrid', isRu ? 'L4 PCIe Gen4 + Qwen4' : 'L4 PCIe Gen4 + Qwen4'],
            ] as [Exclude<StoryPreset, 'custom'>, string][]
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => applyPreset(id)}
              className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
                preset === id
                  ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </>
      }
      settingsToggle={
        <button
          type="button"
          onClick={() => setShowHardware((s) => !s)}
          className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          ⚙ {shortGpu} · {shortModel} · {shortTier} ({metrics.effGBps} {isRu ? 'ГБ/с' : 'GB/s'}) {showHardware ? '▴' : '▾'}
        </button>
      }
      settingsDrawer={
        showHardware ? (
          <div className="space-y-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-3 font-mono text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-14 text-[var(--text-muted)]">GPU:</span>
              {ROOFLINE_GPUS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setPreset('custom');
                    setGpuId(g.id);
                  }}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                    gpuId === g.id
                      ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {g.id.toUpperCase()} ({g.pcieMaxGBps} GB/s)
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-14 text-[var(--text-muted)]">{isRu ? 'Модель:' : 'Model:'}</span>
              {ROOFLINE_MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setPreset('custom');
                    setModelId(m.id);
                  }}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                    modelId === m.id
                      ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label.split(' · ')[0]} ({m.kvKiBPerTok} KiB)
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-14 text-[var(--text-muted)]">{isRu ? 'Уровень:' : 'Tier:'}</span>
              {ROOFLINE_TIERS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setPreset('custom');
                    setTierId(t.id);
                  }}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                    tierId === t.id
                      ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isRu ? t.labelRu.split(' (')[0] : t.labelEn.split(' (')[0]}
                </button>
              ))}
            </div>
          </div>
        ) : undefined
      }
      inspector={
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              {isRu ? 'Префикс:' : 'Prefix:'}{' '}
              <strong className="text-[var(--text-primary)]">{prefixK}K tok</strong> (
              {metrics.kvGiB >= 1
                ? `${metrics.kvGiB.toLocaleString(numLocale, { maximumFractionDigits: 2 })} ${isRu ? 'ГиБ' : 'GiB'}`
                : `${(metrics.kvGiB * 1024).toLocaleString(numLocale, { maximumFractionDigits: 0 })} ${isRu ? 'МиБ' : 'MiB'}`}
              )
            </span>
            <label className="inline-flex items-center gap-2">
              <span className="text-[var(--text-muted)]">{isRu ? 'Чтений/запись R:' : 'Reads/write R:'}</span>
              <input
                type="range"
                min={1}
                max={20}
                step={1}
                value={reuseCount}
                onChange={(e) => setReuseCount(Number(e.target.value))}
                className="w-20 cursor-pointer accent-[var(--color-hit)]"
              />
              <strong className="text-[var(--text-primary)]">{reuseCount}×</strong>
            </label>
          </div>
          <span style={{ color: metrics.amortizedPaysOff ? 'var(--color-hit)' : 'var(--color-drift)' }}>
            <strong>
              {metrics.amortizedNetSavingsMs >= 0 ? '+' : '−'}
              {fmtMs(Math.abs(metrics.amortizedNetSavingsMs))}
            </strong>{' '}
            {metrics.amortizedPaysOff ? (isRu ? '(окупает запись)' : '(pays off write)') : isRu ? '(не окупает запись)' : '(write loss)'}
          </span>
        </>
      }
      narrative={narrative}
      caption={
        isRu
          ? 'Рисунок 3.1 — Тяните вертикальный курсор прямо по графику (2K–128K). Аналитический roofline 1× GPU с потолком PCIe Gen4/Gen5 и отдельной проверкой окупаемости записи R × (Tпересчёта − Tчтения) − Tзаписи.'
          : 'Figure 3.1 — Drag the vertical cursor directly across the chart (2K–128K). Analytical 1× GPU roofline with PCIe Gen4/Gen5 caps and separate write-amortization check R × (T_recompute − T_read) − T_write.'
      }
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label={isRu ? 'График пересчёт против переноса KV' : 'Recompute vs Transfer Roofline'}
      >
        {/* Clean Round Y Gridlines */}
        {yTicks.map((tick) => {
          const y = yPos(tick);
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray={tick === 0 ? undefined : '3 3'} />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {tick >= 1000 ? `${(tick / 1000).toLocaleString(numLocale, { maximumFractionDigits: 1 })}${isRu ? 'с' : 's'}` : `${tick}${isRu ? 'мс' : 'ms'}`}
              </text>
            </g>
          );
        })}

        {/* X Axis Ticks */}
        {[2, 16, 32, 64, 96, 128].map((k) => (
          <text key={k} x={xPos(k * 1024)} y={H - 10} textAnchor="middle" fill="var(--text-muted)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
            {k}K
          </text>
        ))}

        {/* Crossover Marker directly on chart (label pinned to top, clear of Recompute curve) */}
        {crossX !== null && crossY !== null && (
          <g>
            <line x1={crossX} y1={padT} x2={crossX} y2={H - padB} stroke="var(--color-hit)" strokeWidth="1.1" strokeDasharray="4 3" opacity="0.65" />
            <circle cx={crossX} cy={crossY} r={4.5} fill="var(--color-hit)" stroke="var(--bg-page)" strokeWidth="1.5" />
            <text
              x={crossX > W - padR - 64 ? crossX - 6 : crossX + 6}
              y={padT + 11}
              textAnchor={crossX > W - padR - 64 ? 'end' : 'start'}
              fill="var(--color-hit)"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              ≈{(crossTok! / 1024).toLocaleString(numLocale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}K
            </text>
          </g>
        )}

        {/* Primary Curves */}
        <polyline fill="none" stroke="var(--color-write)" strokeWidth="2.4" points={recomputeLine} />
        <polyline fill="none" stroke="var(--color-evict)" strokeWidth="2.4" strokeDasharray="6 4" points={restoreLine} />

        {/* Direct End-of-Line Labels (zero legend needed) */}
        <text
          x={W - padR + 8}
          y={yPos(metrics.curve[metrics.curve.length - 1].recomputeMs) + 3.5}
          fill="var(--color-write)"
          fontSize="10.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          {isRu ? 'Пересчёт' : 'Recompute'}
        </text>
        <text
          x={W - padR + 8}
          y={yPos(metrics.curve[metrics.curve.length - 1].restoreMs) + 3.5}
          fill="var(--color-evict)"
          fontSize="10.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          {isRu ? 'Чтение KV' : 'KV Restore'}
        </text>

        {/* Draggable Vertical Cursor + Visible Thumb Handle + DeltaBracket */}
        <line
          x1={xPos(prefixTokens)}
          y1={padT}
          x2={xPos(prefixTokens)}
          y2={H - padB}
          stroke="var(--text-primary)"
          strokeWidth="1.4"
          strokeDasharray="3 2"
          opacity="0.75"
        />
        {(() => {
          const cx = xPos(prefixTokens);
          const pillW = 62;
          const pillX = Math.max(padL, Math.min(W - padR - pillW, cx - pillW / 2));
          const pillY = H - padB - 22;
          return (
            <g className="cursor-ew-resize">
              <rect
                x={pillX}
                y={pillY}
                width={pillW}
                height={18}
                rx={9}
                fill="var(--text-primary)"
                stroke="var(--bg-page)"
                strokeWidth="1.2"
              />
              <text
                x={pillX + pillW / 2}
                y={pillY + 12.5}
                textAnchor="middle"
                fill="var(--bg-page)"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                {`◄ ${prefixK}K ►`}
              </text>
            </g>
          );
        })()}
        <circle cx={xPos(prefixTokens)} cy={yPos(metrics.recomputeMs)} r={5} fill="var(--color-write)" stroke="var(--bg-page)" strokeWidth="1.6" />
        <circle cx={xPos(prefixTokens)} cy={yPos(metrics.restoreMs)} r={5} fill="var(--color-evict)" stroke="var(--bg-page)" strokeWidth="1.6" />

        {Math.abs(yPos(metrics.recomputeMs) - yPos(metrics.restoreMs)) >= 14 && (
          <DeltaBracket
            x={xPos(prefixTokens) + (prefixK > 96 ? -8 : 8)}
            y1={yPos(metrics.recomputeMs)}
            y2={yPos(metrics.restoreMs)}
            label={bracketLabel}
            side={prefixK > 96 ? 'left' : 'right'}
            tone={metrics.offloadWins ? 'hit' : 'write'}
          />
        )}

        {/* Full-plot Pointer-Capture Drag Overlay */}
        <rect
          ref={svgOverlayRef}
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          fill="transparent"
          className="cursor-ew-resize"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            handlePointer(e);
          }}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pointerType === 'touch') {
              handlePointer(e);
            }
          }}
        />
      </svg>
    </FigureStage>
  );
}

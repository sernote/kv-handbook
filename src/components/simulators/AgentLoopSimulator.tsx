import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import {
  PRICE_OUT_PER_1M,
  PRICE_READ_PER_1M,
  PRICE_WRITE_PER_1M,
  simulateAgentLoop,
  type AgentTurnResult,
  type CompactionPolicy,
} from '@/lib/phase3-simulators-math';
import FigureStage from '@/components/figures/FigureStage';
import ScrubControls, { type ScrubBookmark } from '@/components/figures/ScrubControls';
import { useAutoPlayOnView } from '@/components/figures/useAutoPlayOnView';

interface Props {
  locale: Locale;
}

type BarUnit = 'usd' | 'tokens';

export default function AgentLoopSimulator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  // Start on the dramatic Turn 7 Rolling Window cliff!
  const [compaction, setCompaction] = useState<CompactionPolicy>('rolling-window');
  const [selectedTurn, setSelectedTurn] = useState<number>(7);
  const [barUnit, setBarUnit] = useState<BarUnit>('usd');
  const [mcpDrift, setMcpDrift] = useState(false);
  const [ap15EffortToggle, setAp15EffortToggle] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const stageRef = useRef<HTMLElement | null>(null);

  const { markUserInteracted } = useAutoPlayOnView(stageRef, {
    onAutoState: (shouldPlay) => setIsPlaying(shouldPlay),
  });

  // Compute ALL 3 strategies simultaneously for honest side-by-side cumulative dollar curves
  const allSims = useMemo(() => {
    const rolling = simulateAgentLoop({ mcpDrift, ap15EffortToggle, compaction: 'rolling-window' });
    const compact = simulateAgentLoop({ mcpDrift, ap15EffortToggle, compaction: 'checkpoint-compact' });
    const append = simulateAgentLoop({ mcpDrift, ap15EffortToggle, compaction: 'append-only' });

    const cumCurve = (sim: ReturnType<typeof simulateAgentLoop>, includeSummaryAtTurn9: boolean) => {
      let acc = 0;
      return sim.turns.map((t) => {
        if (includeSummaryAtTurn9 && t.turn === 9) acc += sim.summaryCallCostUsd;
        acc += t.turnCostUsd;
        return acc;
      });
    };

    return {
      rolling,
      compact,
      append,
      cumRolling: cumCurve(rolling, false),
      cumCompact: cumCurve(compact, true),
      cumAppend: cumCurve(append, false),
    };
  }, [mcpDrift, ap15EffortToggle]);

  const sim =
    compaction === 'rolling-window'
      ? allSims.rolling
      : compaction === 'checkpoint-compact'
        ? allSims.compact
        : allSims.append;

  const activeTurn = sim.turns[selectedTurn - 1] ?? sim.turns[0];
  const activeCumUsd =
    compaction === 'rolling-window'
      ? allSims.cumRolling[selectedTurn - 1]
      : compaction === 'checkpoint-compact'
        ? allSims.cumCompact[selectedTurn - 1]
        : allSims.cumAppend[selectedTurn - 1];

  // Auto-play turns 1..15 when scrolled into view
  useEffect(() => {
    if (!isPlaying) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setSelectedTurn((prev) => (prev >= 15 ? 1 : prev + 1));
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const fmtUsd = (v: number, digits = 3) =>
    `$${v.toLocaleString(numLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

  const reasonLabel = (r: AgentTurnResult['reason']) => {
    if (r === 'cold') return isRu ? 'холодный старт' : 'cold start';
    if (r === 'warm') return isRu ? 'тёплое чтение' : 'warm hit';
    if (r === 'mcp') return isRu ? 'сброс: MCP (AP-4)' : 'break: MCP (AP-4)';
    if (r === 'ap15') return isRu ? 'сброс: effort (AP-15)' : 'break: effort (AP-15)';
    if (r === 'rolling') return isRu ? 'сдвиг окна → перезапись 9K' : 'window shift → 9K rewrite';
    return isRu ? 'чекпоинт /compact' : 'checkpoint /compact';
  };

  // Dual-Scale Synchronized SVG Geometry (Shared X-axis Turns 1..15)
  const W = 760;
  const H = 336;
  const padL = 58;
  const padR = 112; // room for direct end-of-line dollar labels
  const plotW = W - padL - padR;

  const topY0 = 22;
  const topH = 112;
  const topBottom = topY0 + topH;

  const botY0 = 176;
  const botH = 122;
  const botBottom = botY0 + botH;

  const slotW = plotW / 15;
  const turnCenterX = (turn: number) => padL + (turn - 0.5) * slotW;

  const maxTurnUsd = Math.max(0.06, ...sim.turns.map((t) => t.turnCostUsd)) * 1.12;
  const maxTurnTok = 36000;
  const maxCumUsd = Math.max(
    0.55,
    allSims.rolling.totalCostUsd,
    allSims.compact.totalCostUsd,
    allSims.append.totalCostUsd,
  ) * 1.08;

  const yTopUsd = (usd: number) => topBottom - (Math.min(usd, maxTurnUsd) / maxTurnUsd) * topH;
  const yTopTok = (tok: number) => topBottom - (Math.min(tok, maxTurnTok) / maxTurnTok) * topH;
  const yBotCum = (usd: number) => botBottom - (Math.min(usd, maxCumUsd) / maxCumUsd) * botH;

  const curvePoints = (arr: number[]) =>
    arr.map((v, i) => `${turnCenterX(i + 1).toFixed(1)},${yBotCum(v).toFixed(1)}`).join(' ');

  const bookmarks: ScrubBookmark[] = [
    { value: 1, label: 'T1', tone: 'neutral' },
    { value: 7, label: isRu ? 'T7 сдвиг' : 'T7 shift', tone: 'drift' },
    { value: 9, label: 'T9 /compact', tone: 'neutral' },
    { value: 15, label: 'T15', tone: 'hit' },
  ];

  const tabs: { id: CompactionPolicy; label: string }[] = [
    {
      id: 'rolling-window',
      label: `${isRu ? 'Скользящее окно' : 'Rolling Window'} (${fmtUsd(allSims.rolling.totalCostUsd)})`,
    },
    {
      id: 'checkpoint-compact',
      label: `Checkpoint /compact (${fmtUsd(allSims.compact.totalCostUsd)})`,
    },
    {
      id: 'append-only',
      label: `${isRu ? 'Append-only' : 'Append-Only'} (${fmtUsd(allSims.append.totalCostUsd)})`,
    },
  ];

  const cachedCostUsd = (activeTurn.cachedRead / 1e6) * PRICE_READ_PER_1M;
  const writeCostUsd = (activeTurn.uncachedWrite / 1e6) * PRICE_WRITE_PER_1M;
  const outCostUsd = (activeTurn.output / 1e6) * PRICE_OUT_PER_1M;

  const narrative = (() => {
    if (activeTurn.reason === 'rolling') {
      return isRu
        ? `Ход ${activeTurn.turn}: окно сдвинулось — перезапись 9K истории стоит ${fmtUsd(writeCostUsd, 4)} (в 9,4× дороже чтения 12K базы за ${fmtUsd(cachedCostUsd, 4)}). Итог 15 ходов: ${fmtUsd(allSims.rolling.totalCostUsd)} против ${fmtUsd(allSims.append.totalCostUsd)}.`
        : `Turn ${activeTurn.turn}: rolling window shifts — rewriting 9K history costs ${fmtUsd(writeCostUsd, 4)} (9.4× pricier than reading the 12K cached base at ${fmtUsd(cachedCostUsd, 4)}).`;
    }
    if (activeTurn.reason === 'compact') {
      return isRu
        ? `Ход 9: вызов /compact стоит ${fmtUsd(sim.summaryCallCostUsd)} один раз, но дальше история снова растёт append-only (${fmtUsd(allSims.compact.totalCostUsd)} за 15 ходов).`
        : `Turn 9: /compact bills ${fmtUsd(sim.summaryCallCostUsd)} once for summarization, then stays append-only (${fmtUsd(allSims.compact.totalCostUsd)} over 15 turns).`;
    }
    if (activeTurn.isBreak) {
      return isRu
        ? `Ход ${activeTurn.turn} (${reasonLabel(activeTurn.reason)}): полный сброс префикса — перезапись ${activeTurn.uncachedWrite.toLocaleString(numLocale)} ток. за ${fmtUsd(writeCostUsd, 4)}.`
        : `Turn ${activeTurn.turn} (${reasonLabel(activeTurn.reason)}): full prefix break — rewriting ${activeTurn.uncachedWrite.toLocaleString(numLocale)} tok costs ${fmtUsd(writeCostUsd, 4)}.`;
    }
    return isRu
      ? `Ход ${activeTurn.turn}: ${activeTurn.cachedRead.toLocaleString(numLocale)} ток. из кэша (${fmtUsd(cachedCostUsd, 4)}) + ${activeTurn.uncachedWrite.toLocaleString(numLocale)} новых (${fmtUsd(writeCostUsd, 4)}). Накоплено ${fmtUsd(activeCumUsd)}.`
      : `Turn ${activeTurn.turn}: ${activeTurn.cachedRead.toLocaleString(numLocale)} cached tok (${fmtUsd(cachedCostUsd, 4)}) + ${activeTurn.uncachedWrite.toLocaleString(numLocale)} new (${fmtUsd(writeCostUsd, 4)}). Cumulative: ${fmtUsd(activeCumUsd)}.`;
  })();

  return (
    <FigureStage
      id="sim-agent-loop"
      stageRef={stageRef}
      title={
        isRu
          ? 'Почему укороченный контекст агента может стоить дороже?'
          : 'Why can a shorter context cost more in an agent loop?'
      }
      tabs={
        <>
          {tabs.map((t) => {
            const active = compaction === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  markUserInteracted();
                  setIsPlaying(false);
                  setCompaction(t.id);
                }}
                className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
                  active
                    ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </>
      }
      settingsToggle={
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => {
                markUserInteracted();
                setBarUnit('usd');
              }}
              className={`cursor-pointer rounded px-2 py-0.5 font-semibold transition ${
                barUnit === 'usd'
                  ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {isRu ? '$ / ход' : '$ / turn'}
            </button>
            <button
              type="button"
              onClick={() => {
                markUserInteracted();
                setBarUnit('tokens');
              }}
              className={`cursor-pointer rounded px-2 py-0.5 font-semibold transition ${
                barUnit === 'tokens'
                  ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {isRu ? 'Токены' : 'Tokens'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              markUserInteracted();
              setShowSettings((s) => !s);
            }}
            className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            ⚙ {isRu ? 'Дрейф' : 'Drift'} {showSettings ? '▴' : '▾'}
          </button>
        </div>
      }
      settingsDrawer={
        showSettings ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 font-mono text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={mcpDrift}
                onChange={(e) => setMcpDrift(e.target.checked)}
                className="accent-[var(--color-drift)]"
              />
              {isRu ? 'Дрейф MCP tools (AP-4, ходы 5 и 10)' : 'MCP Tool Drift (AP-4, turns 5 & 10)'}
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={ap15EffortToggle}
                onChange={(e) => setAp15EffortToggle(e.target.checked)}
                className="accent-[var(--color-drift)]"
              />
              {isRu ? 'Смена effort (AP-15, ходы 4, 8, 12)' : 'Effort Toggle (AP-15, turns 4, 8, 12)'}
            </label>
          </div>
        ) : undefined
      }
      inspector={
        <>
          <span>
            <strong className="text-[var(--text-primary)]">
              {isRu ? `Ход #${activeTurn.turn}` : `Turn #${activeTurn.turn}`}
            </strong>{' '}
            · {reasonLabel(activeTurn.reason)}
          </span>
          <span>
            {isRu ? 'Кэш: ' : 'Cached: '}
            <strong className="text-[var(--color-hit)]">{fmtUsd(cachedCostUsd, 4)}</strong> ·{' '}
            {isRu ? 'Запись: ' : 'Write: '}
            <strong style={{ color: activeTurn.isBreak ? 'var(--color-drift)' : 'var(--color-write)' }}>
              {fmtUsd(writeCostUsd, 4)}
            </strong>{' '}
            · Output: <strong>{fmtUsd(outCostUsd, 4)}</strong>
          </span>
        </>
      }
      narrative={narrative}
      controls={
        <ScrubControls
          value={selectedTurn}
          min={1}
          max={15}
          onChange={(v) => {
            markUserInteracted();
            setIsPlaying(false);
            setSelectedTurn(v);
          }}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            markUserInteracted();
            setIsPlaying((p) => !p);
          }}
          onStepPrev={() => {
            markUserInteracted();
            setIsPlaying(false);
            setSelectedTurn(Math.max(1, selectedTurn - 1));
          }}
          onStepNext={() => {
            markUserInteracted();
            setIsPlaying(false);
            setSelectedTurn(Math.min(15, selectedTurn + 1));
          }}
          unitLabel={isRu ? `ход ${selectedTurn} / 15` : `turn ${selectedTurn} / 15`}
          bookmarks={bookmarks}
          locale={locale}
        />
      }
      caption={
        isRu
          ? 'Рисунок 6.1 — Сверху цена или токены каждого хода, снизу накопленный счёт всех 3 стратегий одновременно ($3/$0,30/$3,75/$15 за 1M токенов). Checkpoint /compact включает $0,039 за суммаризацию на 9-м ходе.'
          : 'Figure 6.1 — Top: per-turn cost or tokens; bottom: all 3 cumulative dollar curves simultaneously ($3/$0.30/$3.75/$15 per 1M tokens). Checkpoint /compact bills $0.039 for its turn-9 summary call.'
      }
    >
      {/* Compact 1-line color legend for stacked bars */}
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-hit)]" />
          {isRu ? 'Кэш (0,1×)' : 'Cached (0.1×)'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-write)]" />
          {isRu ? 'Новая запись (1,25×)' : 'Normal write (1.25×)'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-drift)]" />
          {isRu ? 'Сброс префикса' : 'Prefix break'}
        </span>
        {barUnit === 'usd' && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--text-muted)] opacity-60" />
            Output
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label={isRu ? 'Синхронные графики цены хода и накопленного счёта агента' : 'Synchronized per-turn and cumulative agent loop cost charts'}
      >
        {/* Top Plot Title */}
        <text x={padL} y={13} fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {barUnit === 'usd'
            ? isRu
              ? 'ЦЕНА ЗА ХОД ($ USD: КЭШ 0,1× vs ЗАПИСЬ 1,25× vs OUTPUT)'
              : 'PER-TURN COST ($ USD: CACHED 0.1× vs WRITE 1.25× vs OUTPUT)'
            : isRu
              ? 'ВХОДНЫЕ ТОКЕНЫ ЗА ХОД (КЭШ vs ПЕРЕЗАПИСЬ)'
              : 'PER-TURN INPUT TOKENS (CACHED vs WRITE)'}
        </text>

        {/* Top Y-Axis Gridlines */}
        {(barUnit === 'usd' ? [0, 0.02, 0.04, 0.06] : [0, 12000, 24000, 36000]).map((tick) => {
          const y = barUnit === 'usd' ? yTopUsd(tick) : yTopTok(tick);
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray={tick === 0 ? undefined : '3 3'} />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {barUnit === 'usd'
                  ? `$${tick.toLocaleString(numLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : tick === 0
                    ? '0'
                    : `${tick / 1000}K`}
              </text>
            </g>
          );
        })}

        {/* Vertical Shared Cursor across BOTH Charts */}
        <line
          x1={turnCenterX(selectedTurn)}
          y1={topY0}
          x2={turnCenterX(selectedTurn)}
          y2={botBottom}
          stroke="var(--text-primary)"
          strokeWidth="1.2"
          strokeDasharray="3 2"
          opacity="0.55"
        />

        {/* Top Stacked Bars */}
        {sim.turns.map((t) => {
          const barW = Math.min(24, slotW * 0.62);
          const x = turnCenterX(t.turn) - barW / 2;
          const isSel = selectedTurn === t.turn;

          if (barUnit === 'usd') {
            const cRead = (t.cachedRead / 1e6) * PRICE_READ_PER_1M;
            const cWrite = (t.uncachedWrite / 1e6) * PRICE_WRITE_PER_1M;
            const cOut = (t.output / 1e6) * PRICE_OUT_PER_1M;
            const y0 = topBottom;
            const y1 = yTopUsd(cRead);
            const y2 = yTopUsd(cRead + cWrite);
            const y3 = yTopUsd(cRead + cWrite + cOut);

            return (
              <g
                key={t.turn}
                className="cursor-pointer"
                onClick={() => {
                  markUserInteracted();
                  setIsPlaying(false);
                  setSelectedTurn(t.turn);
                }}
              >
                <rect x={x - 5} y={topY0} width={barW + 10} height={botBottom - topY0} fill="transparent" />
                {cRead > 0 && <rect x={x} y={y1} width={barW} height={Math.max(1.5, y0 - y1)} fill="var(--color-hit)" opacity={isSel ? 1 : 0.78} />}
                <rect
                  x={x}
                  y={y2}
                  width={barW}
                  height={Math.max(2, y1 - y2)}
                  fill={t.isBreak ? 'var(--color-drift)' : 'var(--color-write)'}
                  opacity={isSel ? 1 : 0.85}
                />
                <rect x={x} y={y3} width={barW} height={Math.max(1.5, y2 - y3)} rx="1.5" fill="var(--text-muted)" opacity={isSel ? 0.8 : 0.45} />
              </g>
            );
          }

          const yCached = yTopTok(t.cachedRead);
          const yTotal = yTopTok(t.totalInput);
          return (
            <g
              key={t.turn}
              className="cursor-pointer"
              onClick={() => {
                markUserInteracted();
                setIsPlaying(false);
                setSelectedTurn(t.turn);
              }}
            >
              <rect x={x - 5} y={topY0} width={barW + 10} height={botBottom - topY0} fill="transparent" />
              {t.cachedRead > 0 && <rect x={x} y={yCached} width={barW} height={Math.max(1, topBottom - yCached)} fill="var(--color-hit)" opacity={isSel ? 1 : 0.78} />}
              <rect
                x={x}
                y={yTotal}
                width={barW}
                height={Math.max(2, yCached - yTotal)}
                rx="1.5"
                fill={t.isBreak ? 'var(--color-drift)' : 'var(--color-write)'}
                opacity={isSel ? 1 : 0.85}
              />
            </g>
          );
        })}

        {/* Bottom Plot Title: 3 Simultaneous Cumulative Cost Curves */}
        <text x={padL} y={botY0 - 10} fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {isRu ? 'НАКОПЛЕННЫЙ СЧЁТ ($ USD · ВСЕ 3 СТРАТЕГИИ ОДНОВРЕМЕННО)' : 'CUMULATIVE SESSION COST ($ USD · ALL 3 STRATEGIES TOGETHER)'}
        </text>

        {/* Bottom Y-Axis Gridlines */}
        {[0, 0.2, 0.4, 0.6].map((tick) => {
          if (tick > maxCumUsd) return null;
          const y = yBotCum(tick);
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray={tick === 0 ? undefined : '3 3'} />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace">
                ${tick.toLocaleString(numLocale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              </text>
            </g>
          );
        })}

        {/* 3 Cumulative Lines */}
        <polyline
          fill="none"
          stroke={compaction === 'rolling-window' ? 'var(--color-drift)' : 'var(--text-muted)'}
          strokeWidth={compaction === 'rolling-window' ? '2.5' : '1.4'}
          strokeDasharray={compaction === 'rolling-window' ? undefined : '4 3'}
          opacity={compaction === 'rolling-window' ? 1 : 0.55}
          points={curvePoints(allSims.cumRolling)}
        />
        <polyline
          fill="none"
          stroke={compaction === 'checkpoint-compact' ? 'var(--color-write)' : 'var(--text-muted)'}
          strokeWidth={compaction === 'checkpoint-compact' ? '2.5' : '1.4'}
          strokeDasharray={compaction === 'checkpoint-compact' ? undefined : '4 3'}
          opacity={compaction === 'checkpoint-compact' ? 1 : 0.55}
          points={curvePoints(allSims.cumCompact)}
        />
        <polyline
          fill="none"
          stroke={compaction === 'append-only' ? 'var(--color-hit)' : 'var(--text-muted)'}
          strokeWidth={compaction === 'append-only' ? '2.5' : '1.4'}
          opacity={compaction === 'append-only' ? 1 : 0.55}
          points={curvePoints(allSims.cumAppend)}
        />

        {/* Active Turn Dot on Active Cumulative Curve */}
        <circle
          cx={turnCenterX(selectedTurn)}
          cy={yBotCum(activeCumUsd)}
          r={4.5}
          fill={
            compaction === 'rolling-window'
              ? 'var(--color-drift)'
              : compaction === 'checkpoint-compact'
                ? 'var(--color-write)'
                : 'var(--color-hit)'
          }
          stroke="var(--bg-page)"
          strokeWidth="1.8"
        />

        {/* Direct End-of-Line Labels (no legend needed!) */}
        <text
          x={W - padR + 8}
          y={yBotCum(allSims.rolling.totalCostUsd) + 3.5}
          fill={compaction === 'rolling-window' ? 'var(--color-drift)' : 'var(--text-muted)'}
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
          fontWeight={compaction === 'rolling-window' ? '700' : '500'}
        >
          {fmtUsd(allSims.rolling.totalCostUsd)} {isRu ? 'Окно' : 'Rolling'}
        </text>
        <text
          x={W - padR + 8}
          y={yBotCum(allSims.compact.totalCostUsd) - 2}
          fill={compaction === 'checkpoint-compact' ? 'var(--color-write)' : 'var(--text-muted)'}
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
          fontWeight={compaction === 'checkpoint-compact' ? '700' : '500'}
        >
          {fmtUsd(allSims.compact.totalCostUsd)} /compact
        </text>
        <text
          x={W - padR + 8}
          y={yBotCum(allSims.append.totalCostUsd) + 10}
          fill={compaction === 'append-only' ? 'var(--color-hit)' : 'var(--text-muted)'}
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
          fontWeight={compaction === 'append-only' ? '700' : '500'}
        >
          {fmtUsd(allSims.append.totalCostUsd)} Append
        </text>

        {/* Shared X-Axis Turn Labels */}
        {sim.turns.map((t) => (
          <text
            key={t.turn}
            x={turnCenterX(t.turn)}
            y={botBottom + 16}
            textAnchor="middle"
            fill={selectedTurn === t.turn ? 'var(--text-primary)' : 'var(--text-muted)'}
            fontSize="10.5"
            fontWeight={selectedTurn === t.turn ? '700' : '500'}
            fontFamily="JetBrains Mono, monospace"
          >
            {t.turn}
          </text>
        ))}
      </svg>
    </FigureStage>
  );
}

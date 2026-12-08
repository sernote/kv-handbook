import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import { simulateAgentLoop, type CompactionPolicy } from '@/lib/phase3-simulators-math';

interface Props {
  locale: Locale;
}

export default function AgentLoopSimulator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  const [mcpDrift, setMcpDrift] = useState(false);
  const [ap15EffortToggle, setAp15EffortToggle] = useState(false);
  const [compaction, setCompaction] = useState<CompactionPolicy>('append-only');

  const sim = useMemo(
    () => simulateAgentLoop({ mcpDrift, ap15EffortToggle, compaction }),
    [mcpDrift, ap15EffortToggle, compaction],
  );

  const W = 720;
  const H = 235;
  const padL = 52;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxTokens = 36000;
  const yPos = (tok: number) => padT + plotH * (1 - Math.min(1, tok / maxTokens));

  const compOptions: { id: CompactionPolicy; labelEn: string; labelRu: string }[] = [
    { id: 'append-only', labelEn: 'Append-Only', labelRu: 'Append-only (чистый)' },
    { id: 'rolling-window', labelEn: 'Rolling Window', labelRu: 'Скользящее окно' },
    { id: 'checkpoint-compact', labelEn: 'Checkpoint /compact', labelRu: 'Checkpoint /compact' },
  ];

  return (
    <figure className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--color-hit)]">
              {isRu ? 'Симулятор № 5 · Рисунок 6.1' : 'Simulator #5 · Figure 6.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? 'Таймлайн 15-шагового агентского цикла и compaction'
                : '15-Turn Agent Loop & Compaction Cost Timeline'}
            </div>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {isRu ? '12K база · +1,5K/шаг · $3/$0,30/$3,75/$15' : '12K base · +1.5K/turn · $3/$0.30/$3.75/$15'}
          </span>
        </div>

        {/* Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isRu ? 'Политика compaction' : 'Compaction policy'}>
            {compOptions.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={compaction === c.id}
                onClick={() => setCompaction(c.id)}
                className={`cursor-pointer rounded-full border px-3 py-1.5 font-mono text-xs font-medium transition ${
                  compaction === c.id
                    ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isRu ? c.labelRu : c.labelEn}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={mcpDrift}
                onChange={(e) => setMcpDrift(e.target.checked)}
                className="accent-[var(--color-drift)]"
              />
              {isRu ? 'Дрейф MCP tools (AP-4)' : 'MCP Tool Drift (AP-4)'}
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={ap15EffortToggle}
                onChange={(e) => setAp15EffortToggle(e.target.checked)}
                className="accent-[var(--color-drift)]"
              />
              {isRu ? 'Смена effort (AP-15)' : 'Effort Toggle (AP-15)'}
            </label>
          </div>
        </div>

        {/* Telemetry Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-[var(--border-subtle)] py-3 font-mono text-xs tabular-nums">
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Стоимость 15 шагов: ' : '15-turn cost: '}</span>
            <strong className="text-[var(--text-primary)]">
              ${sim.totalCostUsd.toLocaleString(numLocale, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Эфф. hit rate: ' : 'Effective hit: '}</span>
            <strong style={{ color: sim.effectiveHitPct >= 75 ? 'var(--color-hit)' : 'var(--color-drift)' }}>
              {sim.effectiveHitPct}%
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'К чистому базовому: ' : 'Vs clean baseline: '}</span>
            <strong style={{ color: sim.costMultiplier > 1.35 ? 'var(--color-drift)' : 'var(--color-hit)' }}>
              {sim.costMultiplier.toLocaleString(numLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Сбросов префикса: ' : 'Prefix breaks: '}</span>
            <strong style={{ color: sim.prefixBreaks > 0 ? 'var(--color-drift)' : 'var(--color-hit)' }}>
              {sim.prefixBreaks}
            </strong>
          </span>
        </div>

        {/* Legend */}
        <div className="mt-3 mb-1.5 flex flex-wrap items-center gap-4 font-mono text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-hit)]"></span>
            {isRu ? 'Чтение из кэша (0,1×)' : 'Cached read (0.1×)'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-write)]"></span>
            {isRu ? 'Новый хвост (1,25×)' : 'New suffix write (1.25×)'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-drift)]"></span>
            {isRu ? 'Сброс кэша (полная запись)' : 'Cache break (full rewrite)'}
          </span>
        </div>

        {/* SVG Stacked Bars */}
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={isRu ? 'График токенов по 15 шагам агента' : '15-turn agent token timeline'}>
          {[0, 12000, 24000, 36000].map((tick) => {
            const y = yPos(tick);
            return (
              <g key={tick}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray={tick === 0 ? undefined : '3 3'} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fill="var(--text-muted)" fontSize="11" fontFamily="JetBrains Mono, monospace">
                  {tick === 0 ? '0' : `${tick / 1000}K`}
                </text>
              </g>
            );
          })}

          {sim.turns.map((t, i) => {
            const slotW = plotW / sim.turns.length;
            const barW = Math.min(28, slotW * 0.65);
            const x = padL + i * slotW + (slotW - barW) / 2;
            const yTop = yPos(t.totalInput);
            const yCached = yPos(t.cachedRead);
            const cachedH = Math.max(0, H - padB - yCached);
            const writeH = Math.max(2, yCached - yTop);
            const writeColor = t.isBreak ? 'var(--color-drift)' : 'var(--color-write)';

            return (
              <g key={t.turn}>
                {cachedH > 0 && <rect x={x} y={yCached} width={barW} height={cachedH} fill="var(--color-hit)" opacity="0.88" />}
                <rect x={x} y={yTop} width={barW} height={writeH} rx="2" fill={writeColor} opacity="0.9" />
                <text
                  x={x + barW / 2}
                  y={H - 12}
                  textAnchor="middle"
                  fill={t.isBreak ? 'var(--color-drift)' : 'var(--text-muted)'}
                  fontSize="11"
                  fontWeight={t.isBreak ? '700' : '500'}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {t.turn}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 6.1 — Сравнение стоимости 15-шаговой траектории агента. Скользящее окно сокращает длину промпта, но ломает префикс на каждом шаге и выходит дороже, чем append-only или checkpoint /compact.'
          : 'Figure 6.1 — Cumulative cost of a 15-turn coding agent trajectory. Rolling-window truncation shortens prompts yet breaks the prefix on every turn, costing far more than append-only or checkpoint /compact.'}
      </figcaption>
    </figure>
  );
}

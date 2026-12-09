import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import { simulateAgentLoop, type CompactionPolicy, type AgentTurnResult } from '@/lib/phase3-simulators-math';

interface Props {
  locale: Locale;
}

export default function AgentLoopSimulator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  const [mcpDrift, setMcpDrift] = useState(false);
  const [ap15EffortToggle, setAp15EffortToggle] = useState(false);
  const [compaction, setCompaction] = useState<CompactionPolicy>('append-only');
  const [selectedTurn, setSelectedTurn] = useState<number>(8);

  const sim = useMemo(
    () => simulateAgentLoop({ mcpDrift, ap15EffortToggle, compaction }),
    [mcpDrift, ap15EffortToggle, compaction],
  );
  const activeTurn = sim.turns[selectedTurn - 1] ?? sim.turns[sim.turns.length - 1];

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

  const reasonLabel = (r: AgentTurnResult['reason']) => {
    if (r === 'cold') return isRu ? 'холодный старт' : 'cold start';
    if (r === 'warm') return isRu ? 'тёплое чтение' : 'warm hit';
    if (r === 'mcp') return isRu ? 'сброс: MCP (AP-4)' : 'break: MCP (AP-4)';
    if (r === 'ap15') return isRu ? 'сброс: effort (AP-15)' : 'break: effort (AP-15)';
    if (r === 'rolling') return isRu ? 'сброс хвоста (окно)' : 'history suffix break';
    return isRu ? 'чекпоинт /compact' : 'checkpoint /compact';
  };

  return (
    <figure id="sim-agent-loop" className="wide-breakout my-10">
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
            {isRu ? '12K база · +1,5K/шаг · профиль 0,1×/1,25× ($3/$0,30/$3,75/$15)' : '12K base · +1.5K/turn · generic 0.1×/1.25× ($3/$0.30/$3.75/$15)'}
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
            {sim.summaryCallCostUsd > 0 && (
              <span className="ml-1 text-[var(--text-muted)]">
                ({isRu ? 'вкл. $' : 'incl. $'}
                {sim.summaryCallCostUsd.toLocaleString(numLocale, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} /compact)
              </span>
            )}
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Доля чтений (15 шагов): ' : 'Cached read share (15 turns): '}</span>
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
            {isRu ? 'Перезапись после сброса' : 'Rewrite after prefix break'}
          </span>
        </div>

        {/* SVG Stacked Bars */}
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={isRu ? 'График входных токенов по 15 шагам агента' : 'Per-turn input token breakdown across 15 agent turns'}>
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

            const isSel = selectedTurn === t.turn;

            return (
              <g
                key={t.turn}
                className="cursor-pointer"
                onMouseEnter={() => setSelectedTurn(t.turn)}
                onClick={() => setSelectedTurn(t.turn)}
              >
                <rect x={x - 6} y={padT} width={barW + 12} height={plotH + 22} fill="transparent" />
                {isSel && (
                  <rect
                    x={x - 3}
                    y={yTop - 3}
                    width={barW + 6}
                    height={H - padB - yTop + 6}
                    rx="4"
                    fill="none"
                    stroke="var(--text-primary)"
                    strokeWidth="1.4"
                    strokeDasharray="3 2"
                  />
                )}
                {cachedH > 0 && <rect x={x} y={yCached} width={barW} height={cachedH} fill="var(--color-hit)" opacity={isSel ? '1' : '0.82'} />}
                <rect x={x} y={yTop} width={barW} height={writeH} rx="2" fill={writeColor} opacity={isSel ? '1' : '0.88'} />
                <text
                  x={x + barW / 2}
                  y={H - 12}
                  textAnchor="middle"
                  fill={isSel ? 'var(--text-primary)' : t.isBreak ? 'var(--color-drift)' : 'var(--text-muted)'}
                  fontSize="11"
                  fontWeight={isSel || t.isBreak ? '700' : '500'}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {t.turn}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Live Selected-Turn Inspector Strip */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 font-mono text-xs tabular-nums">
          <span className="font-bold text-[var(--text-primary)]">
            {isRu ? `Шаг #${activeTurn.turn}` : `Turn #${activeTurn.turn}`} · {reasonLabel(activeTurn.reason)}
          </span>
          <span className="text-[var(--text-secondary)]">
            {isRu ? 'Кэш: ' : 'Cached: '}
            <strong className="text-[var(--color-hit)]">{activeTurn.cachedRead.toLocaleString(numLocale)}</strong>
            {' · '}
            {isRu ? 'Запись: ' : 'Write: '}
            <strong style={{ color: activeTurn.isBreak ? 'var(--color-drift)' : 'var(--color-write)' }}>
              {activeTurn.uncachedWrite.toLocaleString(numLocale)}
            </strong>
          </span>
          <span className="font-bold text-[var(--text-primary)]">
            ${activeTurn.turnCostUsd.toLocaleString(numLocale, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
          </span>
        </div>

        {/* Accessible & Mobile-Readable Turn Table */}
        <details className="mt-3 border-t border-[var(--border-subtle)] pt-3">
          <summary className="cursor-pointer font-mono text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            {isRu ? 'Подробная таблица по 15 шагам (токены, причина, цена)' : 'Inspect turn-by-turn breakdown (15 turns)'}
          </summary>
          <div className="mt-2.5 overflow-x-auto">
            <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[var(--text-muted)]">
                  <th className="py-1.5 pr-2">{isRu ? 'Шаг' : 'Turn'}</th>
                  <th className="py-1.5 px-2">{isRu ? 'Всего in' : 'Total in'}</th>
                  <th className="py-1.5 px-2">{isRu ? 'Чтение' : 'Cached'}</th>
                  <th className="py-1.5 px-2">{isRu ? 'Запись' : 'Write'}</th>
                  <th className="py-1.5 px-2">{isRu ? 'Событие' : 'Event'}</th>
                  <th className="py-1.5 pl-2 text-right">{isRu ? 'Цена' : 'Cost'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-secondary)]">
                {sim.turns.map((t) => (
                  <tr key={t.turn}>
                    <td className="py-1 pr-2 font-semibold text-[var(--text-primary)]">{t.turn}</td>
                    <td className="py-1 px-2">{t.totalInput.toLocaleString(numLocale)}</td>
                    <td className="py-1 px-2 text-[var(--color-hit)]">{t.cachedRead.toLocaleString(numLocale)}</td>
                    <td className="py-1 px-2" style={{ color: t.isBreak ? 'var(--color-drift)' : 'var(--color-write)' }}>
                      {t.uncachedWrite.toLocaleString(numLocale)}
                    </td>
                    <td className="py-1 px-2">{reasonLabel(t.reason)}</td>
                    <td className="py-1 pl-2 text-right text-[var(--text-primary)]">
                      ${t.turnCostUsd.toLocaleString(numLocale, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 6.1 — Входные токены по шагам и итоговая стоимость 15-шаговой траектории агента. Даже при сохранении 12K статичного префикса скользящее окно перезаписывает 9K истории на шагах 7–15 ($0,518 против $0,306 в append-only). Checkpoint /compact включает счёт за вызов суммаризации ($0,039 → $0,331) и окупается на более длинных сессиях.'
          : 'Figure 6.1 — Per-turn input token breakdown and total cost of a 15-turn coding agent trajectory. Even when the 12K static prefix stays warm, rolling-window truncation rewrites 9K of history on turns 7–15 ($0.518 vs $0.306 append-only). Checkpoint /compact bills its summary call ($0.039 → $0.331 total), paying off on longer sessions.'}
      </figcaption>
    </figure>
  );
}

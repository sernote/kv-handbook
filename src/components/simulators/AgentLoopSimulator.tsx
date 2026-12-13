import { useMemo, useState, type PointerEvent } from 'react';
import type { Locale } from '@/i18n';
import {
  PRICE_OUT_PER_1M,
  PRICE_READ_PER_1M,
  PRICE_WRITE_PER_1M,
  simulateAgentLoop,
  type CompactionPolicy,
  type AgentTurnResult,
} from '@/lib/phase3-simulators-math';
import FigureStage, { Choices, Settings, usePlotWidth } from '@/components/figures/FigureStage';
import ScrubControls, { usePlayback, type ScrubBookmark } from '@/components/figures/ScrubControls';

const strategies: CompactionPolicy[] = ['append-only', 'rolling-window', 'checkpoint-compact'];
const colors = ['blue', 'orange', 'purple'];
const patterns = [undefined, '7 4', '2 4'];
const fills = ['blue', 'orange', 'neutral', 'purple'];
const count = 15;

function amounts(turn: AgentTurnResult, usd: boolean, summaryCost: number) {
  return usd
    ? [
        (turn.cachedRead * PRICE_READ_PER_1M) / 1e6,
        (turn.uncachedWrite * PRICE_WRITE_PER_1M) / 1e6,
        (turn.output * PRICE_OUT_PER_1M) / 1e6,
        turn.reason === 'compact' ? summaryCost : 0,
      ]
    : [turn.cachedRead, turn.uncachedWrite];
}

export default function AgentLoopSimulator({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [strategy, setStrategy] = useState(1);
  const [turn, setTurn] = useState(7);
  const [unit, setUnit] = useState<'usd' | 'tokens'>('usd');
  const [mcpDrift, setMcp] = useState(false);
  const [ap15EffortToggle, setEffort] = useState(false);
  const [settings, setSettings] = useState(false);
  const [ref, width] = usePlotWidth();
  const { stageRef, playing, pause, toggle } = usePlayback(() => setTurn((t) => (t % count) + 1), 1500);
  const choose = (t: number) => {
    pause();
    setTurn(t);
  };
  const usd = unit === 'usd';
  const names = ['Append-only', ru ? 'Скользящее окно' : 'Rolling window', '/compact'];
  const fmt = (n: number) => n.toLocaleString(locale);
  const money = (n: number, digits = 3) =>
    '$' + n.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const runs = useMemo(
    () =>
      strategies.map((compaction) => {
        const sim = simulateAgentLoop({ compaction, mcpDrift, ap15EffortToggle });
        let cost = 0;
        const cumulative = sim.turns.map((t) => {
          cost += t.turnCostUsd + (t.reason === 'compact' ? sim.summaryCallCostUsd : 0);
          return cost;
        });
        return { ...sim, cumulative };
      }),
    [mcpDrift, ap15EffortToggle],
  );
  const run = runs[strategy];
  const active = run.turns[turn - 1];
  const labels = [
    ru ? 'Чтение' : 'Read',
    ru ? 'Запись' : 'Write',
    ru ? 'Ответ' : 'Output',
    ru ? 'Сжатие' : 'Summary',
  ];
  const parts = amounts(active, usd, run.summaryCallCostUsd);
  const total = parts.reduce((s, n) => s + n, 0);
  const marks: ScrubBookmark[] = [{ value: 1, label: ru ? 'Старт' : 'Start' }];
  if (ap15EffortToggle) marks.push({ value: 4, label: 'Effort', tone: 'drift' });
  if (mcpDrift) marks.push({ value: 5, label: 'MCP', tone: 'drift' });
  if (strategy === 1) marks.push({ value: 7, label: ru ? 'Сдвиг окна' : 'Window shift', tone: 'drift' });
  if (strategy === 2) marks.push({ value: 9, label: '/compact' });
  marks.push({ value: count, label: ru ? 'Итог' : 'Final' });
  const story = {
    cold: ru
      ? 'Кэш пуст. На первом ходу записываем весь вход, включая базовые 12 000 токенов.'
      : 'Empty cache. The first turn writes the whole input, including 12,000 base tokens.',
    warm: ru
      ? 'История осталась прежней. За полную запись платим только для 1 500 новых токенов.'
      : 'History stays intact. Only the 1,500 new tokens incur a write charge.',
    rolling: ru
      ? 'Из окна выпал старый ход. Первые 12 000 токенов по-прежнему совпадают, но все 9 000 токенов истории приходится записать заново.'
      : 'The oldest turn drops out. The first 12,000 tokens still match, but the full 9,000-token history must be written again.',
    compact: ru
      ? `Перед ходом 9 отдельный вызов за ${money(run.summaryCallCostUsd)} сжал историю до 2 000 токенов. Теперь записываем резюме и 1 500 новых токенов.`
      : `A separate ${money(run.summaryCallCostUsd)} call before turn 9 condensed history to 2,000 tokens. This turn writes the summary and 1,500 new tokens.`,
    mcp: ru ? 'Изменился список инструментов MCP.' : 'The MCP tool list changed.',
    ap15: ru ? 'Изменился effort в начале запроса.' : 'The effort setting changed at the start of the request.',
  }[active.reason];

  const origin = width < 430 ? 39 : 52;
  const step = (width - origin - 4) / count;
  const x = (n: number) => origin + step * (n - 0.5);
  const bar = Math.min(31, step * 0.65);
  // Common scales across policies. A changed workload may need a larger price range.
  const maxAmount = Math.max(
    ...runs.flatMap((s) =>
      s.turns.map((t) =>
        usd ? t.turnCostUsd + (t.reason === 'compact' ? s.summaryCallCostUsd : 0) : t.totalInput,
      ),
    ),
  );
  const upper = usd ? Math.ceil(maxAmount / 0.04) * 0.04 : Math.ceil(maxAmount / 10000) * 10000;
  const maxBill = Math.ceil(Math.max(...runs.map((s) => s.totalCostUsd)) / 0.2) * 0.2;
  const h = width < 450 ? 116 : 138;
  const first = 13;
  const second = first + h + 61;
  const numY = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 2 });

  function point(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((((e.clientX - box.left) * width) / box.width - origin) / step) + 1;
    choose(Math.max(1, Math.min(i, count)));
  }

  return (
    <FigureStage
      id="sim-agent-loop"
      locale={locale}
      stageRef={stageRef}
      title={ru ? 'Почему короткая история может стоить дороже?' : 'Why can a shorter history cost more?'}
      settingsToggle={
        <Settings
          open={settings}
          onClick={() => {
            pause();
            setSettings(!settings);
          }}
        >
          MCP{mcpDrift && ' ✓'} · Effort{ap15EffortToggle && ' ✓'}
        </Settings>
      }
      settingsDrawer={
        settings && (
          <div className="lab-options">
            <label>
              <input
                type="checkbox"
                checked={mcpDrift}
                onChange={(e) => {
                  pause();
                  setMcp(e.target.checked);
                }}
              />
              {ru ? 'Смена инструментов MCP' : 'Change MCP tools'} · AP-4 · 5, 10
            </label>
            <label>
              <input
                type="checkbox"
                checked={ap15EffortToggle}
                onChange={(e) => {
                  pause();
                  setEffort(e.target.checked);
                }}
              />
              {ru ? 'Смена effort' : 'Change effort'} · AP-15 · 4, 8, 12
            </label>
          </div>
        )
      }
      tabs={
        <div className="loop-strategies" role="group" aria-label={ru ? 'Цена за 15 ходов' : '15-turn cost'}>
          {runs.map((s, i) => (
            <button
              type="button"
              aria-pressed={strategy === i}
              key={strategies[i]}
              onClick={() => {
                pause();
                setStrategy(i);
              }}
            >
              <span>
                <svg viewBox="0 0 26 8" width="26" height="8" aria-hidden="true">
                  <path d="M0 4H26" stroke={`var(--${colors[i]})`} strokeWidth="3" strokeDasharray={patterns[i]} />
                </svg>
                {names[i]}
              </span>
              <b>{money(s.totalCostUsd)}</b>
            </button>
          ))}
        </div>
      }
      controls={
        <ScrubControls
          value={turn}
          min={1}
          max={count}
          onChange={choose}
          isPlaying={playing}
          onTogglePlay={toggle}
          unitLabel={(ru ? 'Ход ' : 'Turn ') + turn + ' / ' + count}
          bookmarks={marks}
          locale={locale}
        />
      }
      narrative={
        <>
          {story}{' '}
          {(active.reason === 'mcp' || active.reason === 'ap15') &&
            (ru ? (
              <>В этой модели весь вход ({fmt(active.totalInput)} токенов) нужно записать заново.</>
            ) : (
              <>This model rewrites the full input ({fmt(active.totalInput)} tokens).</>
            ))}
        </>
      }
      caption={
        ru
          ? 'Вверху — счёт за 15 ходов для каждой стратегии. Столбцы показывают выбранную стратегию, линии — накопленные расходы всех трёх. Стоимость отдельного вызова /compact включена в девятый ход. Доля чтений и объём входа относятся к 15 основным запросам. ¹ Сравнение с Append-only без смены инструментов и effort.'
          : 'Top row shows the 15-turn cost of each policy. Bars show the selected strategy. Lines track all three cumulative bills. The separate /compact call is billed on turn nine. Input and cache share cover the 15 main requests.'
      }
    >
      <div className="plot-tools">
        <b className="loop-title">
          {ru ? 'Ход' : 'Turn'} {turn} · {usd ? money(total, 4) : fmt(total)}
        </b>
        <Choices<'usd' | 'tokens'>
          value={unit}
          label={ru ? 'Единицы' : 'Units'}
          items={[
            ['usd', ru ? 'Цена, $' : 'Cost, $'],
            ['tokens', ru ? 'Вход, токены' : 'Input tokens'],
          ]}
          onSelect={(v) => {
            pause();
            setUnit(v);
          }}
        />
      </div>
      <div className="fig-legend loop-key">
        {parts.map(
          (n, i) =>
            (i !== 3 || strategy === 2) && (
              <span className={'fig-key ' + fills[i]} key={i}>
                {labels[i]} <b>{usd ? money(n, 4) : fmt(n)}</b>
              </span>
            ),
        )}
      </div>
      <div ref={ref} className="latency-plot loop-plot">
        <svg
          width="100%"
          height={second + h + 28}
          viewBox={`0 0 ${width} ${second + h + 28}`}
          role="img"
          aria-label={
            ru
              ? 'Состав каждого хода и накопленные расходы в долларах'
              : 'Turn breakdown and cumulative spend in dollars'
          }
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            point(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
          }}
        >
          <rect x={x(turn) - step * 0.48} width={step * 0.96} y="2" height={h + 16} rx="3" fill="var(--tint)" />
          {[first, second].map((top, j) => (
            <g key={top}>
              {[0, 0.5, 1].map((r) => (
                <g key={r}>
                  <line
                    x1={origin}
                    x2={width - 4}
                    y1={top + (1 - r) * h}
                    y2={top + (1 - r) * h}
                    stroke="var(--border-subtle)"
                  />
                  <text x={origin - 7} y={top + (1 - r) * h + 4} textAnchor="end">
                    {j === 0 && !usd ? (r * upper) / 1000 + 'K' : numY(r * (j === 0 ? upper : maxBill))}
                  </text>
                </g>
              ))}
              {run.turns.map(
                (t) =>
                  (width > 455 || t.turn % 2 || t.turn === turn) && (
                    <text
                      key={t.turn}
                      x={x(t.turn)}
                      y={top + h + 18}
                      textAnchor="middle"
                      data-selected={turn === t.turn}
                    >
                      {t.turn}
                    </text>
                  ),
              )}
            </g>
          ))}
          {run.turns.map((t) => {
            let offset = first + h;
            return (
              <g key={t.turn} opacity={t.turn === turn ? 1 : 0.8}>
                {amounts(t, usd, run.summaryCallCostUsd).map((n, j) => {
                  const height = (h * n) / upper;
                  offset -= height;
                  return (
                    <rect
                      key={j}
                      x={x(t.turn) - bar / 2}
                      width={bar}
                      y={offset}
                      height={height}
                      fill={`var(--${fills[j]})`}
                    />
                  );
                })}
              </g>
            );
          })}
          <text className="loop-cum" x="0" y={second - 14}>
            {ru ? 'Накопленный счёт, $' : 'Cumulative cost, $'}
          </text>
          <text className="loop-cum" x={width - 4} y={second - 14} textAnchor="end">
            {money(run.cumulative[turn - 1])}
          </text>
          <line
            x1={x(turn)}
            x2={x(turn)}
            y1={second}
            y2={second + h}
            strokeDasharray="3 3"
            stroke="var(--text-muted)"
          />
          {runs
            .map((_, i) => i)
            .sort((a, b) => Number(a === strategy) - Number(b === strategy))
            .map((i) => (
              <g key={i} stroke={`var(--${colors[i]})`} strokeWidth={i === strategy ? 3 : 2} fill="none">
                <polyline
                  points={runs[i].cumulative
                    .map((n, k) => [x(k + 1), second + h - (h * n) / maxBill].join(','))
                    .join(' ')}
                  strokeDasharray={patterns[i]}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                <circle
                  r={i === strategy ? 5 : 3}
                  cx={x(turn)}
                  cy={second + h - (h * runs[i].cumulative[turn - 1]) / maxBill}
                  fill="var(--bg-surface)"
                />
              </g>
            ))}
        </svg>
      </div>
      <dl className="fig-stats">
        <div>
          <dt>{ru ? 'Вход за 15 ходов' : '15-turn input'}</dt>
          <dd>{fmt(run.turns.reduce((s, t) => s + t.totalInput, 0))}</dd>
        </div>
        <div>
          <dt>{ru ? 'Из кэша' : 'Cached input'}</dt>
          <dd>{run.effectiveHitPct}%</dd>
        </div>
        <div>
          <dt>{ru ? 'Разрывы' : 'Breaks'}</dt>
          <dd>{run.prefixBreaks}</dd>
        </div>
        <div>
          <dt>{ru ? 'К Append-only¹' : 'vs clean append'}</dt>
          <dd>
            {run.costMultiplier.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×
          </dd>
        </div>
      </dl>
    </FigureStage>
  );
}

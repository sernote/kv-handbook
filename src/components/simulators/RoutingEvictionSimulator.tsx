import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import {
  ROUTING_SLO_MS,
  runRoutingSim,
  type CapacityId,
  type PolicyId,
  type WorkloadId,
} from '@/lib/simulators-math';
import FigureStage from '@/components/figures/FigureStage';
import ScrubControls, { type ScrubBookmark } from '@/components/figures/ScrubControls';
import { useAutoPlayOnView } from '@/components/figures/useAutoPlayOnView';

interface Props {
  locale: Locale;
}

export default function RoutingEvictionSimulator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  const [policy, setPolicy] = useState<PolicyId>('prefix-pure');
  const [replicas, setReplicas] = useState<2 | 4 | 8>(4);
  const [workload, setWorkload] = useState<WorkloadId>('hot-tenant');
  const [capacity, setCapacity] = useState<CapacityId>('balanced');
  const [showSettings, setShowSettings] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const sim = useMemo(
    () => runRoutingSim(policy, replicas, workload, capacity),
    [policy, replicas, workload, capacity],
  );

  const [frameIdx, setFrameIdx] = useState<number>(() => sim.worstReqIdx);
  const stageRef = useRef<HTMLElement | null>(null);

  const { markUserInteracted } = useAutoPlayOnView(stageRef, {
    onAutoState: (shouldPlay) => setIsPlaying(shouldPlay),
  });

  // Clamp frameIdx safely if totalReqs ever changes
  const safeIdx = Math.max(0, Math.min(sim.frames.length - 1, frameIdx));
  const frame = sim.frames[safeIdx];
  const outcome = sim.outcomes[safeIdx];

  // Auto-play loop across 64 requests (respects prefers-reduced-motion)
  useEffect(() => {
    if (!isPlaying) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev >= sim.frames.length - 1 ? 0 : prev + 1));
    }, 380);
    return () => window.clearInterval(timer);
  }, [isPlaying, sim.frames.length]);

  const policies: { id: PolicyId; labelEn: string; labelRu: string }[] = [
    { id: 'prefix-pure', labelEn: 'Prefix-Aware (Pure)', labelRu: 'Prefix-Aware (чистый)' },
    { id: 'prefix-queue', labelEn: 'Prefix + Queue Weight', labelRu: 'Prefix + вес очереди' },
    { id: 'sticky-session', labelEn: 'Sticky Session', labelRu: 'Sticky Session' },
    { id: 'round-robin', labelEn: 'Round-Robin', labelRu: 'Round-Robin' },
  ];

  const workloadLabel =
    workload === 'hot-tenant'
      ? isRu
        ? 'Горячий тенант'
        : 'Hot-Tenant'
      : workload === 'shared-system'
        ? isRu
          ? 'Общий system'
          : 'Shared System'
        : isRu
          ? '20 диалогов'
          : '20 Multi-Turn';

  const p99Breach = sim.p99 > ROUTING_SLO_MS;

  // Drama bookmarks on the 0..63 scrubber
  const bookmarks: ScrubBookmark[] = useMemo(() => {
    const list: ScrubBookmark[] = [];
    if (sim.firstQueueReqIdx !== null) {
      list.push({ value: sim.firstQueueReqIdx, label: isRu ? 'очередь' : 'queue', tone: 'neutral' });
    }
    if (sim.firstEvictionReqIdx !== null && sim.firstEvictionReqIdx !== sim.firstQueueReqIdx) {
      list.push({ value: sim.firstEvictionReqIdx, label: isRu ? 'вытесн.' : 'evict', tone: 'drift' });
    }
    list.push({
      value: sim.worstReqIdx,
      label: 'p99',
      tone: p99Breach ? 'drift' : 'hit',
    });
    return list;
  }, [sim.firstQueueReqIdx, sim.firstEvictionReqIdx, sim.worstReqIdx, p99Breach, isRu]);

  // Horizontal MoE-style replica tracks geometry
  const W = 760;
  const rowH = replicas === 8 ? 36 : 48;
  const padT = 28;
  const padB = 34;
  const H = padT + replicas * rowH + padB;
  const routerX = 86;
  const routerY = padT + (replicas * rowH) / 2;
  const trackStartX = 196;
  const queueStartX = 234;
  const kvBoxX = 414;
  const kvBoxW = 334;

  const chosenRepFrame = frame.replicas[frame.chosenReplica];
  const chosenOverloaded = chosenRepFrame.queuePrefixes.length >= 5;
  const arcColor = chosenOverloaded
    ? 'var(--color-drift)'
    : frame.isHitAtArrival
      ? 'var(--color-hit)'
      : 'var(--color-write)';

  const narrative = (() => {
    const repName = `R${frame.chosenReplica}`;
    const waitMs = Math.max(0, Math.round(outcome.startMs - outcome.arrivalMs));
    const evCount = frame.replicas.reduce((acc, r) => acc + r.evictedHere.length, 0);
    if (chosenOverloaded) {
      return isRu
        ? `Запрос #${frame.reqIdx} отправлен на перегруженную ${repName} (в очереди ${chosenRepFrame.queuePrefixes.length}): ожидание ${waitMs} мс, итоговый TTFT ${Math.round(outcome.ttftMs)} мс.`
        : `Req #${frame.reqIdx} piles onto overloaded ${repName} (queue depth ${chosenRepFrame.queuePrefixes.length}): waits ${waitMs} ms, hitting ${Math.round(outcome.ttftMs)} ms TTFT.`;
    }
    if (evCount > 0) {
      return isRu
        ? `Запрос #${frame.reqIdx} → ${repName} (${outcome.isHit ? 'HIT 65 мс' : 'cold 520 мс'}). Бюджет KV переполнен: вытеснено ${evCount} преф. из LRU.`
        : `Req #${frame.reqIdx} → ${repName} (${outcome.isHit ? 'warm HIT 65 ms' : 'cold 520 ms'}). KV budget full: ${evCount} prefix evicted from LRU.`;
    }
    return isRu
      ? `Запрос #${frame.reqIdx} (${frame.isHot ? 'горячий префикс' : 'другой префикс'}) → ${repName}: ${outcome.isHit ? 'тёплый KV HIT' : 'холодный prefill'}, TTFT ${Math.round(outcome.ttftMs)} мс.`
      : `Req #${frame.reqIdx} (${frame.isHot ? 'hot prefix' : 'other prefix'}) → ${repName}: ${outcome.isHit ? 'warm KV HIT' : 'cold prefill'}, ${Math.round(outcome.ttftMs)} ms TTFT.`;
  })();

  const isHotPref = (p: string) => p === 'hot-agent-prefix' || p === 'sys-coding';

  return (
    <FigureStage
      id="sim-routing"
      stageRef={stageRef}
      title={
        isRu
          ? 'Почему жёсткая привязка к префиксу взрывает p99?'
          : 'Why does naive prefix pinning blow up p99?'
      }
      tabs={
        <>
          {policies.map((p) => {
            const active = policy === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  markUserInteracted();
                  setIsPlaying(false);
                  setPolicy(p.id);
                }}
                className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
                  active
                    ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isRu ? p.labelRu : p.labelEn}
              </button>
            );
          })}
        </>
      }
      settingsToggle={
        <button
          type="button"
          onClick={() => {
            markUserInteracted();
            setShowSettings((s) => !s);
          }}
          className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          ⚙ N={replicas} · {workloadLabel} · {sim.capSlots} {isRu ? 'сл.' : 'slots'} {showSettings ? '▴' : '▾'}
        </button>
      }
      settingsDrawer={
        showSettings ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 font-mono text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--text-muted)]">{isRu ? 'Реплик:' : 'Replicas:'}</span>
              {([2, 4, 8] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setReplicas(n);
                    setIsPlaying(false);
                  }}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                    replicas === n
                      ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[var(--text-muted)]">{isRu ? 'Профиль:' : 'Workload:'}</span>
              {(
                [
                  ['hot-tenant', isRu ? 'Горячий' : 'Hot-Tenant'],
                  ['shared-system', isRu ? 'Общий sys' : 'Shared Sys'],
                  ['multi-turn', isRu ? '20 диалогов' : '20 Dialogues'],
                ] as [WorkloadId, string][]
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setWorkload(id);
                    setIsPlaying(false);
                  }}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                    workload === id
                      ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[var(--text-muted)]">{isRu ? 'KV-слоты:' : 'KV slots:'}</span>
              {(
                [
                  ['tight', '3 (Cliff)'],
                  ['balanced', '8'],
                  ['generous', '20'],
                ] as [CapacityId, string][]
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setCapacity(id);
                    setIsPlaying(false);
                  }}
                  className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                    capacity === id
                      ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {lbl}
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
              Hit rate:{' '}
              <strong style={{ color: sim.hitRatePct >= 65 ? 'var(--color-hit)' : 'var(--color-write)' }}>
                {sim.hitRatePct}%
              </strong>
            </span>
            <span>
              p50:{' '}
              <strong className="text-[var(--text-primary)]">
                {sim.p50.toLocaleString(numLocale)} {isRu ? 'мс' : 'ms'}
              </strong>
            </span>
            <span>
              {isRu ? 'Вытеснения:' : 'Evictions:'}{' '}
              <strong style={{ color: sim.totalEvictions > 0 ? 'var(--color-drift)' : 'var(--text-primary)' }}>
                {sim.totalEvictions}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              markUserInteracted();
              setIsPlaying(false);
              setFrameIdx(sim.worstReqIdx);
            }}
            className="cursor-pointer rounded border px-2 py-0.5 font-mono text-[11px] font-bold transition hover:opacity-85"
            style={{
              borderColor: p99Breach ? 'var(--color-drift)' : 'var(--color-hit)',
              color: p99Breach ? 'var(--color-drift)' : 'var(--color-hit)',
              backgroundColor: p99Breach ? 'var(--color-drift-soft)' : 'var(--color-hit-soft)',
            }}
            title={isRu ? 'Перейти к худшему запросу p99' : 'Jump to worst p99 request'}
          >
            p99: {sim.p99.toLocaleString(numLocale)} {isRu ? 'мс' : 'ms'} · → #{sim.worstReqIdx}
          </button>
        </>
      }
      narrative={narrative}
      controls={
        <ScrubControls
          value={safeIdx}
          min={0}
          max={sim.frames.length - 1}
          onChange={(v) => {
            markUserInteracted();
            setIsPlaying(false);
            setFrameIdx(v);
          }}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            markUserInteracted();
            setIsPlaying((p) => !p);
          }}
          onStepPrev={() => {
            markUserInteracted();
            setIsPlaying(false);
            setFrameIdx(Math.max(0, safeIdx - 1));
          }}
          onStepNext={() => {
            markUserInteracted();
            setIsPlaying(false);
            setFrameIdx(Math.min(sim.frames.length - 1, safeIdx + 1));
          }}
          unitLabel={`req #${safeIdx} / 63`}
          bookmarks={bookmarks}
          locale={locale}
        />
      }
      caption={
        isRu
          ? 'Рисунок 4.1 — Причинная симуляция 64 запросов: очереди слева от воркеров и физические слоты KV справа. Нажмите на кнопку p99, чтобы увидеть худший запрос, и переключите политику на том же потоке.'
          : 'Figure 4.1 — Causal 64-request simulation: live FIFO queues on the left and physical KV slots on the right. Click the p99 badge to inspect the worst request, then switch policies on the exact same stream.'
      }
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label={isRu ? 'Живая схема multi-replica роутинга и очередей' : 'Live multi-replica routing and queue diagram'}
      >
        {/* Column Headers */}
        <text x={routerX} y={16} textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {isRu ? 'ВХОД' : 'INCOMING'}
        </text>
        <text x={queueStartX + 70} y={16} textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {isRu ? 'ОЧЕРЕДЬ FIFO' : 'FIFO QUEUE'}
        </text>
        <text x={kvBoxX + kvBoxW / 2} y={16} textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {isRu ? `СЛОТЫ KV-КЭША (${sim.capSlots} / реплика)` : `KV CACHE SLOTS (${sim.capSlots} / replica)`}
        </text>

        {/* Left: Incoming Request Node */}
        <g>
          <rect
            x={14}
            y={routerY - 22}
            width={106}
            height={44}
            rx={8}
            fill="var(--bg-surface)"
            stroke={frame.isHot ? 'var(--color-hit)' : 'var(--border-strong)'}
            strokeWidth="1.6"
          />
          <text
            x={67}
            y={routerY - 4}
            textAnchor="middle"
            fill="var(--text-primary)"
            fontSize="11"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            Req #{frame.reqIdx}
          </text>
          <text
            x={67}
            y={routerY + 12}
            textAnchor="middle"
            fill={frame.isHot ? 'var(--color-hit)' : 'var(--text-muted)'}
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
          >
            {frame.isHot ? (isRu ? 'горячий' : 'hot prefix') : isRu ? 'другой' : 'other'}
          </text>
        </g>

        {/* Bezier Routing Arc from Incoming Request to Chosen Replica */}
        {(() => {
          const targetY = padT + frame.chosenReplica * rowH + rowH / 2;
          return (
            <path
              d={`M 120 ${routerY} C 158 ${routerY}, 158 ${targetY}, ${trackStartX - 4} ${targetY}`}
              fill="none"
              stroke={arcColor}
              strokeWidth="2.2"
              strokeDasharray={frame.isHitAtArrival ? undefined : '5 3'}
              style={{ transition: 'd 320ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          );
        })()}

        {/* Horizontal Replica Tracks R0..R_{N-1} */}
        {frame.replicas.map((rep, rIdx) => {
          const cy = padT + rIdx * rowH + rowH / 2;
          const isChosen = frame.chosenReplica === rIdx;
          const qLen = rep.queuePrefixes.length;
          const isOverloaded = qLen >= 5;
          const slotRowH = replicas === 8 ? 26 : 34;
          const slotTop = cy - slotRowH / 2;

          // Physical KV slot squares inside kvBox
          const slotsPerRow = sim.capSlots === 20 ? 10 : sim.capSlots;
          const slotRows = sim.capSlots === 20 ? 2 : 1;
          const slotGap = 4;
          const innerPad = 8;
          const maxSlotW = (kvBoxW - innerPad * 2 - (slotsPerRow - 1) * slotGap) / slotsPerRow;
          const slotSize = Math.min(slotRows === 2 ? 11 : replicas === 8 ? 16 : 22, maxSlotW);

          return (
            <g key={rep.id} style={{ opacity: isChosen ? 1 : 0.72, transition: 'opacity 220ms ease' }}>
              {/* Replica ID */}
              <text
                x={trackStartX + 12}
                y={cy + 4}
                textAnchor="middle"
                fill={isChosen ? 'var(--text-primary)' : 'var(--text-muted)'}
                fontSize="11.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight={isChosen ? '700' : '600'}
              >
                R{rep.id}
              </text>

              {/* Waiting Queue Stack (left of KV container) */}
              <rect
                x={queueStartX}
                y={slotTop}
                width={166}
                height={slotRowH}
                rx={5}
                fill="transparent"
                stroke={isOverloaded ? 'var(--color-drift)' : 'var(--border-subtle)'}
                strokeWidth={isOverloaded ? '1.6' : '1'}
              />
              {rep.queuePrefixes.slice(0, qLen > 9 ? 7 : 9).map((qp, qi) => {
                const sqSize = replicas === 8 ? 9 : 11;
                const qx = queueStartX + 6 + qi * (sqSize + 2.5);
                const qy = cy - sqSize / 2;
                return (
                  <rect
                    key={qi}
                    x={qx}
                    y={qy}
                    width={sqSize}
                    height={sqSize}
                    rx={2}
                    fill={isHotPref(qp) ? 'var(--color-hit)' : 'var(--text-muted)'}
                    opacity={isOverloaded ? 0.95 : 0.78}
                  />
                );
              })}
              {qLen > 9 && (
                <text
                  x={queueStartX + 6 + 7 * ((replicas === 8 ? 9 : 11) + 2.5) + 3}
                  y={cy + 3.5}
                  fill="var(--color-drift)"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  +{qLen - 7}
                </text>
              )}
              <text
                x={queueStartX + 160}
                y={cy + 3.5}
                textAnchor="end"
                fill={isOverloaded ? 'var(--color-drift)' : 'var(--text-muted)'}
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                fontWeight={isOverloaded ? '700' : '500'}
              >
                {qLen > 0 ? `q=${qLen}` : rep.inFlightPrefix ? 'busy' : 'idle'}
              </text>

              {/* Physical KV Cache Container */}
              <rect
                x={kvBoxX}
                y={slotTop}
                width={kvBoxW}
                height={slotRowH}
                rx={6}
                fill="var(--bg-surface)"
                stroke={isChosen ? (isOverloaded ? 'var(--color-drift)' : 'var(--color-hit)') : 'var(--border-strong)'}
                strokeWidth={isChosen ? '1.6' : '1.1'}
              />

              {/* Individual KV Slots */}
              {Array.from({ length: sim.capSlots }).map((_, sIdx) => {
                const pref = rep.lruPrefixes[sIdx];
                const col = sIdx % slotsPerRow;
                const row = Math.floor(sIdx / slotsPerRow);
                const sx = kvBoxX + innerPad + col * (slotSize + slotGap);
                const sy =
                  slotRows === 1
                    ? cy - slotSize / 2
                    : slotTop + 4 + row * (slotSize + 3);
                const filled = Boolean(pref);
                const hot = pref ? isHotPref(pref) : false;

                return (
                  <rect
                    key={sIdx}
                    x={sx}
                    y={sy}
                    width={slotSize}
                    height={slotSize}
                    rx={2.5}
                    fill={filled ? (hot ? 'var(--color-hit)' : 'var(--text-secondary)') : 'transparent'}
                    stroke={filled ? 'none' : 'var(--border-strong)'}
                    strokeWidth={filled ? 0 : 1.1}
                    opacity={filled ? (hot ? 0.92 : 0.55) : 0.7}
                  />
                );
              })}

              {/* Eviction Flash Indicator */}
              {rep.evictedHere.length > 0 && (
                <text
                  x={kvBoxX + kvBoxW - 8}
                  y={cy + 3.5}
                  textAnchor="end"
                  fill="var(--color-drift)"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  ✕ {isRu ? `выт. ${rep.evictedHere.length}` : `evict ${rep.evictedHere.length}`}
                </text>
              )}
            </g>
          );
        })}

        {/* Minimal Bottom Legend */}
        <g fontSize="10" fontFamily="IBM Plex Sans, sans-serif" fill="var(--text-muted)">
          <rect x={trackStartX} y={H - 18} width={10} height={10} rx={2} fill="var(--color-hit)" />
          <text x={trackStartX + 15} y={H - 9}>{isRu ? 'Горячий префикс' : 'Hot prefix'}</text>

          <rect x={trackStartX + 130} y={H - 18} width={10} height={10} rx={2} fill="var(--text-secondary)" opacity="0.55" />
          <text x={trackStartX + 145} y={H - 9}>{isRu ? 'Другой префикс' : 'Other prefix'}</text>

          <rect x={trackStartX + 255} y={H - 18} width={10} height={10} rx={2} fill="transparent" stroke="var(--border-strong)" strokeWidth="1.2" />
          <text x={trackStartX + 270} y={H - 9}>{isRu ? 'Свободный слот KV' : 'Free KV slot'}</text>
        </g>
      </svg>
    </FigureStage>
  );
}

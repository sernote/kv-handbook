import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import {
  ROUTING_SLO_MS,
  runRoutingSim,
  type CapacityId,
  type PolicyId,
  type WorkloadId,
} from '@/lib/simulators-math';

interface Props {
  locale: Locale;
}

export default function RoutingEvictionSimulator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  const [policy, setPolicy] = useState<PolicyId>('prefix-queue');
  const [replicas, setReplicas] = useState<2 | 4 | 8>(4);
  const [workload, setWorkload] = useState<WorkloadId>('hot-tenant');
  const [capacity, setCapacity] = useState<CapacityId>('balanced');

  const sim = useMemo(
    () => runRoutingSim(policy, replicas, workload, capacity),
    [policy, replicas, workload, capacity],
  );

  const policies: { id: PolicyId; labelEn: string; labelRu: string }[] = [
    { id: 'round-robin', labelEn: 'Round-Robin', labelRu: 'Round-Robin' },
    { id: 'sticky-session', labelEn: 'Sticky Session', labelRu: 'Sticky Session' },
    { id: 'prefix-pure', labelEn: 'Prefix-Aware (Pure)', labelRu: 'Prefix-Aware (чистый)' },
    { id: 'prefix-queue', labelEn: 'Prefix + Queue Weight', labelRu: 'Prefix + вес очереди' },
  ];

  const p99Breach = sim.p99 > ROUTING_SLO_MS;

  return (
    <figure id="sim-routing" className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-xs font-bold tracking-wider uppercase text-[var(--color-hit)]">
              {isRu ? 'Симулятор № 3 · Рисунок 4.1' : 'Simulator #3 · Figure 4.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? 'Multi-replica роутинг, перекос очередей и Eviction Cliff'
                : 'Multi-Replica Routing, Queue Skew & The Eviction Cliff'}
            </div>
          </div>

          <div
            className="flex items-center gap-1.5 font-mono text-xs"
            role="group"
            aria-label={isRu ? 'Число реплик' : 'Replica count'}
          >
            <span className="text-[var(--text-muted)]">{isRu ? 'Реплик N:' : 'Replicas N:'}</span>
            {([2, 4, 8] as const).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={replicas === n}
                onClick={() => setReplicas(n)}
                className={`cursor-pointer rounded border px-2.5 py-1 font-semibold transition ${
                  replicas === n
                    ? 'border-[var(--color-hit)] bg-[var(--color-hit-soft)] text-[var(--color-hit)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* Policy Pills */}
        <div
          className="mt-3.5 flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={isRu ? 'Политика маршрутизации' : 'Routing policy'}
        >
          {policies.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={policy === p.id}
              onClick={() => setPolicy(p.id)}
              className={`cursor-pointer rounded-full border px-3 py-1.5 font-mono text-xs font-medium transition ${
                policy === p.id
                  ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isRu ? p.labelRu : p.labelEn}
            </button>
          ))}
        </div>

        {/* Workload & KV Capacity Selectors */}
        <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Профиль нагрузки' : 'Workload profile'}</span>
            <select
              value={workload}
              onChange={(e) => setWorkload(e.target.value as WorkloadId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
            >
              <option value="hot-tenant">
                {isRu ? 'Горячий тенант (70% трафика на 1 префикс)' : 'Hot-Tenant Burst (70% traffic on 1 prefix)'}
              </option>
              <option value="shared-system">
                {isRu ? 'Общий system prompt (независимые сессии)' : 'Shared System + Tools (independent sessions)'}
              </option>
              <option value="multi-turn">
                {isRu ? '20 параллельных диалогов (multi-turn)' : '20 Concurrent Multi-Turn Dialogues'}
              </option>
            </select>
          </label>

          <label className="block font-mono text-xs">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Бюджет KV на реплику' : 'Per-replica KV budget'}</span>
            <select
              value={capacity}
              onChange={(e) => setCapacity(e.target.value as CapacityId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
            >
              <option value="tight">{isRu ? 'Тесный (Eviction Cliff — 3 слота)' : 'Tight (Eviction Cliff — 3 slots)'}</option>
              <option value="balanced">{isRu ? 'Средний (8 слотов)' : 'Balanced (8 slots)'}</option>
              <option value="generous">{isRu ? 'Свободный (20 слотов)' : 'Generous (20 slots)'}</option>
            </select>
          </label>
        </div>

        {/* Routing Outcome Gate Telemetry Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-[var(--border-subtle)] py-3 font-mono text-xs tabular-nums">
          <span>
            <span className="text-[var(--text-muted)]">Hit rate: </span>
            <strong style={{ color: sim.hitRatePct >= 65 ? 'var(--color-hit)' : 'var(--color-write)' }}>
              {sim.hitRatePct}%
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">p50 TTFT: </span>
            <strong className="text-[var(--text-primary)]">
              {sim.p50.toLocaleString(numLocale)} {isRu ? 'мс' : 'ms'}
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">p99 (max/64): </span>
            <strong style={{ color: p99Breach ? 'var(--color-drift)' : 'var(--color-hit)' }}>
              {sim.p99.toLocaleString(numLocale)} {isRu ? 'мс' : 'ms'}
            </strong>
            <span className="ml-1 text-[var(--text-muted)]">(SLO {ROUTING_SLO_MS.toLocaleString(numLocale)})</span>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Вытеснения: ' : 'Evictions: '}</span>
            <strong style={{ color: sim.totalEvictions > 10 ? 'var(--color-evict)' : 'var(--text-primary)' }}>
              {sim.totalEvictions}
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Пик очереди: ' : 'Peak queue: '}</span>
            <strong style={{ color: sim.maxPeakQueue >= 5 ? 'var(--color-drift)' : 'var(--text-primary)' }}>
              {sim.maxPeakQueue}
            </strong>
          </span>
        </div>

        {/* Flat Per-Replica Grid (no nested bordered cards) */}
        <div className={`mt-4 grid gap-2.5 ${replicas === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
          {sim.stats.map((r) => {
            const repHit = r.total > 0 ? Math.round((r.hits / r.total) * 100) : 0;
            const overloaded = r.peakQueue >= 5;
            return (
              <div
                key={r.id}
                className="rounded-lg border px-3 py-2.5 font-mono text-xs tabular-nums"
                style={{
                  backgroundColor: overloaded ? 'var(--color-drift-soft)' : 'var(--bg-surface)',
                  borderColor: overloaded ? 'var(--color-drift)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="text-[var(--text-primary)]">R{r.id}</span>
                  <span style={{ color: repHit >= 65 ? 'var(--color-hit)' : 'var(--text-muted)' }}>
                    {repHit}% hit
                  </span>
                </div>
                <div className="mt-1 text-[var(--text-secondary)]">
                  {isRu ? `${r.total} запр. · пик ${r.peakQueue}` : `${r.total} req · peak ${r.peakQueue}`}
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, r.kvFillPct)}%`,
                      backgroundColor: r.evictions > 2 ? 'var(--color-evict)' : 'var(--color-hit)',
                    }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-xs text-[var(--text-muted)]">
                  <span>KV {r.kvFillPct}%</span>
                  <span>{isRu ? `выт. ${r.evictions}` : `evict ${r.evictions}`}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 4.1 — Дискретно-событийная симуляция 64 запросов (KV становится доступен после завершения prefill; очередь — реальное число активных запросов на воркере; p99 по 64 запросам равен максимуму трассы).'
          : 'Figure 4.1 — Discrete-event simulation of 64 requests (KV becomes reusable only after prefill completes; queue tracks true in-flight FIFO requests; nearest-rank p99 over 64 requests equals the trace maximum).'}
      </figcaption>
    </figure>
  );
}

import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';

interface Props {
  locale: Locale;
}

type PolicyId = 'round-robin' | 'sticky-session' | 'prefix-pure' | 'prefix-queue';
type WorkloadId = 'shared-system' | 'multi-turn' | 'hot-tenant';
type CapacityId = 'tight' | 'balanced' | 'generous';

interface ReplicaStats {
  id: number;
  hits: number;
  total: number;
  evictions: number;
  peakQueue: number;
  kvFillPct: number;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export default function RoutingEvictionSimulator({ locale }: Props) {
  const isRu = locale === 'ru';
  const numLocale = isRu ? 'ru-RU' : 'en-US';

  const [policy, setPolicy] = useState<PolicyId>('prefix-queue');
  const [replicas, setReplicas] = useState<2 | 4 | 8>(4);
  const [workload, setWorkload] = useState<WorkloadId>('hot-tenant');
  const [capacity, setCapacity] = useState<CapacityId>('balanced');

  const sim = useMemo(() => {
    const capSlots = capacity === 'tight' ? 3 : capacity === 'balanced' ? 8 : 20;
    const totalReqs = 64;

    // Build deterministic request stream (sessionId, prefixId, arrivalMs)
    const requests: { session: string; prefix: string; arrivalMs: number }[] = [];
    for (let i = 0; i < totalReqs; i++) {
      const arrivalMs = i * 45;
      if (workload === 'shared-system') {
        // Independent sessions sharing 2 large system prompts
        const prefix = i % 2 === 0 ? 'sys-coding' : 'sys-support';
        requests.push({ session: `sess-${i}`, prefix, arrivalMs });
      } else if (workload === 'multi-turn') {
        // 12 concurrent multi-turn dialogues
        const dlg = i % 12;
        requests.push({ session: `dlg-${dlg}`, prefix: `dlg-${dlg}`, arrivalMs });
      } else {
        // Hot-tenant burst: 70% traffic hits one shared prefix
        const isHot = i % 10 < 7;
        const prefix = isHot ? 'hot-agent-prefix' : `other-${i % 6}`;
        requests.push({ session: isHot ? `user-${i % 8}` : `other-u-${i % 6}`, prefix, arrivalMs });
      }
    }

    const lru: string[][] = Array.from({ length: replicas }, () => []);
    const busyUntil: number[] = Array(replicas).fill(0);
    const activeCount: number[] = Array(replicas).fill(0);
    const stats: ReplicaStats[] = Array.from({ length: replicas }, (_, id) => ({
      id,
      hits: 0,
      total: 0,
      evictions: 0,
      peakQueue: 0,
      kvFillPct: 0,
    }));

    const ttfts: number[] = [];
    let totalHits = 0;

    for (let i = 0; i < requests.length; i++) {
      const req = requests[i];

      // Update active queue count estimate at arrivalMs
      const queueMsAtArrival = busyUntil.map((t) => Math.max(0, t - req.arrivalMs));
      for (let r = 0; r < replicas; r++) {
        activeCount[r] = Math.ceil(queueMsAtArrival[r] / 120);
      }

      let chosen = 0;
      if (policy === 'round-robin') {
        chosen = i % replicas;
      } else if (policy === 'sticky-session') {
        chosen = hashStr(req.session) % replicas;
      } else if (policy === 'prefix-pure') {
        // Pick first replica holding prefix, else deterministic hash of prefix
        const warmIdx = lru.findIndex((cache) => cache.includes(req.prefix));
        chosen = warmIdx !== -1 ? warmIdx : hashStr(req.prefix) % replicas;
      } else {
        // Prefix-aware + queue weight (balances warm hit savings against live queue wait)
        let bestScore = Infinity;
        for (let r = 0; r < replicas; r++) {
          const isWarm = lru[r].includes(req.prefix);
          const estPrefill = isWarm ? 65 : 520;
          const score = queueMsAtArrival[r] + estPrefill;
          if (score < bestScore) {
            bestScore = score;
            chosen = r;
          }
        }
      }

      const cache = lru[chosen];
      const hitIdx = cache.indexOf(req.prefix);
      const isHit = hitIdx !== -1;
      if (isHit) {
        totalHits += 1;
        stats[chosen].hits += 1;
        cache.splice(hitIdx, 1);
        cache.push(req.prefix);
      } else {
        if (cache.length >= capSlots) {
          cache.shift();
          stats[chosen].evictions += 1;
        }
        cache.push(req.prefix);
      }

      const prefillMs = isHit ? 65 : 520;
      const waitMs = queueMsAtArrival[chosen];
      const ttft = waitMs + prefillMs;
      ttfts.push(ttft);

      // Update worker busy timeline (prefill + short decode work)
      busyUntil[chosen] = Math.max(busyUntil[chosen], req.arrivalMs) + prefillMs + 90;
      stats[chosen].total += 1;
      stats[chosen].peakQueue = Math.max(stats[chosen].peakQueue, activeCount[chosen] + 1);
    }

    for (let r = 0; r < replicas; r++) {
      stats[r].kvFillPct = Math.round((lru[r].length / capSlots) * 100);
    }

    const sortedTtft = [...ttfts].sort((a, b) => a - b);
    const p50 = sortedTtft[Math.floor(sortedTtft.length * 0.5)];
    const p99 = sortedTtft[Math.min(sortedTtft.length - 1, Math.ceil(sortedTtft.length * 0.99) - 1)];
    const hitRatePct = Math.round((totalHits / totalReqs) * 100);
    const totalEvictions = stats.reduce((acc, s) => acc + s.evictions, 0);
    const maxPeakQueue = Math.max(...stats.map((s) => s.peakQueue));

    return { stats, p50, p99, hitRatePct, totalEvictions, maxPeakQueue };
  }, [policy, replicas, workload, capacity]);

  const policies: { id: PolicyId; labelEn: string; labelRu: string }[] = [
    { id: 'round-robin', labelEn: 'Round-Robin', labelRu: 'Round-Robin' },
    { id: 'sticky-session', labelEn: 'Sticky Session', labelRu: 'Sticky Session' },
    { id: 'prefix-pure', labelEn: 'Prefix-Aware (Pure)', labelRu: 'Prefix-Aware (чистый)' },
    { id: 'prefix-queue', labelEn: 'Prefix + Queue Weight', labelRu: 'Prefix + вес очереди' },
  ];

  const p99Bad = sim.p99 > 900;

  return (
    <figure className="wide-breakout my-10">
      <div className="figure-canvas overflow-hidden rounded-xl border border-[var(--border-subtle)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="font-mono text-[10px] font-bold tracking-widest uppercase text-[var(--color-hit)]">
              {isRu ? 'Симулятор № 3 · Рисунок 4.1' : 'Simulator #3 · Figure 4.1'}
            </div>
            <div className="mt-0.5 font-editorial text-lg font-bold text-[var(--text-primary)]">
              {isRu
                ? 'Multi-replica роутинг, перекос очередей и Eviction Cliff'
                : 'Multi-Replica Routing, Queue Skew & The Eviction Cliff'}
            </div>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            <span className="text-[var(--text-muted)]">{isRu ? 'Реплик N:' : 'Replicas N:'}</span>
            {([2, 4, 8] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setReplicas(n)}
                className={`cursor-pointer rounded border px-2 py-0.5 font-semibold transition ${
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
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          {policies.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPolicy(p.id)}
              className={`cursor-pointer rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium transition ${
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
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block font-mono text-[11px]">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Профиль нагрузки' : 'Workload profile'}</span>
            <select
              value={workload}
              onChange={(e) => setWorkload(e.target.value as WorkloadId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value="hot-tenant">
                {isRu ? 'Горячий тенант (70% трафика на 1 префикс)' : 'Hot-Tenant Burst (70% traffic on 1 prefix)'}
              </option>
              <option value="shared-system">
                {isRu ? 'Общий system prompt (независимые сессии)' : 'Shared System + Tools (independent sessions)'}
              </option>
              <option value="multi-turn">
                {isRu ? '12 параллельных диалогов (multi-turn)' : '12 Concurrent Multi-Turn Dialogues'}
              </option>
            </select>
          </label>

          <label className="block font-mono text-[11px]">
            <span className="mb-1 block text-[var(--text-muted)]">{isRu ? 'Бюджет KV на реплику' : 'Per-replica KV budget'}</span>
            <select
              value={capacity}
              onChange={(e) => setCapacity(e.target.value as CapacityId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value="tight">{isRu ? 'Тесный (Eviction Cliff — 3 слота)' : 'Tight (Eviction Cliff — 3 slots)'}</option>
              <option value="balanced">{isRu ? 'Средний (8 слотов)' : 'Balanced (8 slots)'}</option>
              <option value="generous">{isRu ? 'Свободный (20 слотов)' : 'Generous (20 slots)'}</option>
            </select>
          </label>
        </div>

        {/* Routing Outcome Gate Telemetry Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-[var(--border-subtle)] py-2.5 font-mono text-xs tabular-nums">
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
            <span className="text-[var(--text-muted)]">p99 TTFT: </span>
            <strong style={{ color: p99Bad ? 'var(--color-drift)' : 'var(--color-hit)' }}>
              {sim.p99.toLocaleString(numLocale)} {isRu ? 'мс' : 'ms'}
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Вытеснения: ' : 'Evictions: '}</span>
            <strong style={{ color: sim.totalEvictions > 10 ? 'var(--color-evict)' : 'var(--text-primary)' }}>
              {sim.totalEvictions}
            </strong>
          </span>
          <span>
            <span className="text-[var(--text-muted)]">{isRu ? 'Пик очереди: ' : 'Peak queue: '}</span>
            <strong style={{ color: sim.maxPeakQueue >= 6 ? 'var(--color-drift)' : 'var(--text-primary)' }}>
              {sim.maxPeakQueue}
            </strong>
          </span>
        </div>

        {/* Per-Replica Grid */}
        <div className={`mt-4 grid gap-2.5 ${replicas === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
          {sim.stats.map((r) => {
            const repHit = r.total > 0 ? Math.round((r.hits / r.total) * 100) : 0;
            const overloaded = r.peakQueue >= 6;
            return (
              <div
                key={r.id}
                className="rounded-lg border p-2.5 font-mono text-[10px] tabular-nums"
                style={{
                  borderColor: overloaded ? 'var(--color-drift)' : 'var(--border-subtle)',
                  backgroundColor: overloaded ? 'var(--color-drift-soft)' : 'var(--bg-surface)',
                }}
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="text-[var(--text-primary)]">Worker R{r.id}</span>
                  <span style={{ color: repHit >= 65 ? 'var(--color-hit)' : 'var(--text-muted)' }}>
                    {repHit}% hit
                  </span>
                </div>
                <div className="mt-1.5 text-[var(--text-secondary)]">
                  {isRu ? `Запросов: ${r.total} · Пик: ${r.peakQueue}` : `Reqs: ${r.total} · Peak Q: ${r.peakQueue}`}
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, r.kvFillPct)}%`,
                      backgroundColor: r.evictions > 2 ? 'var(--color-evict)' : 'var(--color-hit)',
                    }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-[9px] text-[var(--text-muted)]">
                  <span>KV {r.kvFillPct}%</span>
                  <span>{isRu ? `выт. ${r.evictions}` : `evict ${r.evictions}`}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <figcaption className="mt-2.5 font-mono text-[11px] leading-relaxed text-[var(--text-muted)]">
        {isRu
          ? 'Рисунок 4.1 — Детерминированная симуляция 64 запросов на N репликах. Сравните «Prefix-Aware (чистый)» и «Prefix + вес очереди» на профиле «Горячий тенант»: высокий hit rate без учёта очереди легко взрывает p99 TTFT.'
          : 'Figure 4.1 — Deterministic 64-request simulation across N replicas. Compare Pure Prefix-Aware vs Prefix + Queue Weight on Hot-Tenant Burst: high hit rate without queue awareness can blow up p99 TTFT.'}
      </figcaption>
    </figure>
  );
}

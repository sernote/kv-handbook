import { useMemo, useState } from 'react';
import { ArrowRight, CornerDownRight } from 'lucide-react';
import type { Locale } from '@/i18n';
import {
  ROUTING_SLO_MS,
  runRoutingSim,
  type CapacityId,
  type PolicyId,
  type WorkloadId,
} from '@/lib/simulators-math';
import FigureStage, { Choices, Settings } from '@/components/figures/FigureStage';
import ScrubControls, { usePlayback, type ScrubBookmark } from '@/components/figures/ScrubControls';

const policies: PolicyId[] = ['prefix-pure', 'prefix-queue', 'sticky-session', 'round-robin'];

export default function RoutingEvictionSimulator({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [policy, setPolicy] = useState<PolicyId>('prefix-pure');
  const [replicas, setReplicas] = useState<2 | 4 | 8>(4);
  const [workload, setWorkload] = useState<WorkloadId>('hot-tenant');
  const [capacity, setCapacity] = useState<CapacityId>('balanced');
  const [settings, setSettings] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const runs = useMemo(
    () => policies.map((p) => runRoutingSim(p, replicas, workload, capacity)),
    [replicas, workload, capacity],
  );
  const sim = runs[policies.indexOf(policy)];
  const index = cursor ?? sim.worstReqIdx;
  const { stageRef, playing, toggle, pause } = usePlayback(() => setCursor((index + 1) % sim.totalReqs), 700);
  const frame = sim.frames[index];
  const result = sim.outcomes[index];
  const wait = result.startMs - result.arrivalMs;
  const maxLatency = Math.max(ROUTING_SLO_MS * 1.1, ...runs.map((s) => s.p99));
  const maxQueue = Math.max(...runs.map((s) => s.maxPeakQueue));
  const labels = [
    ru ? 'По префиксу' : 'Prefix only',
    ru ? 'Prefix + очередь' : 'Prefix + queue',
    'Sticky session',
    'Round-robin',
  ];
  const ms = ru ? ' мс' : ' ms';
  const fmt = (n: number) => n.toLocaleString(ru ? 'ru-RU' : 'en-US');
  const reset = () => {
    pause();
    setCursor(null);
  };
  const title = ru ? 'Настройки' : 'Settings';
  const bookmarks: ScrubBookmark[] = [{ value: 0, label: ru ? 'Старт' : 'Start' }];
  const firstWait = sim.outcomes.findIndex((o) => o.queueDepthAtArrival > 0);
  if (firstWait !== -1) bookmarks.push({ value: firstWait, label: ru ? 'Первое ожидание' : 'First wait' });
  if (sim.firstEvictionReqIdx !== null)
    bookmarks.push({ value: sim.firstEvictionReqIdx, label: ru ? 'Вытеснение' : 'Eviction', tone: 'drift' });
  bookmarks.push({ value: sim.worstReqIdx, label: 'p99', tone: sim.p99 > ROUTING_SLO_MS ? 'drift' : 'hit' });
  const hot = ru ? 'Горячий тенант' : 'Hot tenant';
  const shared = ru ? 'Общая инструкция' : 'Shared system';
  const multi = ru ? '19 диалогов' : '19 dialogues';
  const evictions = frame.replicas.flatMap((r) => r.evictedHere.map((p) => 'R' + r.id + ' − ' + p));
  const status = frame.isHitAtArrival
    ? ru
      ? 'KV готов при входе'
      : 'KV ready on arrival'
    : ru
      ? 'При входе KV ещё нет'
      : 'KV unavailable on arrival';
  return (
    <FigureStage
      locale={locale}
      stageRef={stageRef}
      id="sim-routing"
      title={ru ? 'Почему растёт p99, хотя кэш срабатывает?' : 'Why can p99 rise even when the cache hits?'}
      tabs={
        <Choices<WorkloadId>
          label={ru ? 'Нагрузка' : 'Workload'}
          value={workload}
          items={[
            ['hot-tenant', hot],
            ['shared-system', shared],
            ['multi-turn', multi],
          ]}
          onSelect={(w) => {
            reset();
            setWorkload(w);
          }}
        />
      }
      settingsToggle={
        <Settings
          open={settings}
          onClick={() => {
            pause();
            setSettings(!settings);
          }}
        >
          {ru ? 'Реплики' : 'Replicas'} × {replicas} · KV × {sim.capSlots}
        </Settings>
      }
      settingsDrawer={
        settings && (
          <div className="lab-options" aria-label={title}>
            <div className="option">
              {ru ? 'Реплики' : 'Replicas'}
              <Choices<2 | 4 | 8>
                label={ru ? 'Реплики' : 'Replicas'}
                items={[
                  [2, '2'],
                  [4, '4'],
                  [8, '8'],
                ]}
                value={replicas}
                onSelect={(n) => {
                  reset();
                  setReplicas(n);
                }}
              />
            </div>
            <div className="option">
              {ru ? 'Слотов KV на реплику' : 'KV slots per replica'}
              <Choices<CapacityId>
                label={ru ? 'Слоты KV' : 'KV slots'}
                value={capacity}
                items={[
                  ['tight', '3'],
                  ['balanced', '8'],
                  ['generous', '20'],
                ]}
                onSelect={(v) => {
                  reset();
                  setCapacity(v);
                }}
              />
            </div>
          </div>
        )
      }
      controls={
        <ScrubControls
          value={index}
          min={0}
          max={sim.totalReqs - 1}
          onChange={(i) => {
            pause();
            setCursor(i);
          }}
          isPlaying={playing}
          onTogglePlay={toggle}
          unitLabel={(ru ? 'Запрос ' : 'Request ') + (index + 1) + ' / ' + sim.totalReqs}
          bookmarks={bookmarks}
          locale={locale}
        />
      }
      narrative={
        <>
          {ru ? (
            <>
              На R{frame.chosenReplica} перед этим запросом — <b>{result.queueDepthAtArrival}</b> в работе и
              очереди. {status}.{' '}
            </>
          ) : (
            <>
              <b>{result.queueDepthAtArrival}</b> jobs ahead on R{frame.chosenReplica}, including any job in
              service. {status}.{' '}
            </>
          )}
          {result.isHit &&
            !frame.isHitAtArrival &&
            (ru
              ? 'Пока запрос ждал, префикс успели подготовить. '
              : 'Another request prepared the prefix during the wait. ')}
          {!result.isHit &&
            frame.isHitAtArrival &&
            (ru ? 'За время ожидания префикс вытеснили. ' : 'The prefix was evicted during the wait. ')}
          {result.ttftMs > ROUTING_SLO_MS ? (
            ru ? (
              <>
                Превышение SLO на{' '}
                <b>
                  {fmt(result.ttftMs - ROUTING_SLO_MS)}
                  {ms}
                </b>
                .
              </>
            ) : (
              <>
                SLO missed by{' '}
                <b>
                  {fmt(result.ttftMs - ROUTING_SLO_MS)}
                  {ms}
                </b>
                .
              </>
            )
          ) : ru ? (
            'Запрос уложился в SLO.'
          ) : (
            'This request met the SLO.'
          )}
        </>
      }
      caption={
        ru
          ? 'Модель FIFO, 64 запроса с интервалом 85 мс. На такой выборке p99 равен максимальному TTFT. Выберите политику, чтобы увидеть её самый медленный запрос. Схема показывает состояние реплик сразу после назначения запроса.'
          : 'FIFO model, 64 arrivals 85 ms apart. With this sample size, p99 equals the maximum TTFT. Select a policy to inspect its slowest request. Replica state is shown immediately after dispatch.'
      }
    >
      <div className="route-policies">
        <div className="fig-label">
          <span>{ru ? 'Политика' : 'Policy'}</span>
          <span className="route-threshold">
            SLO {fmt(ROUTING_SLO_MS)}
            {ms}
          </span>
          <span>p99</span>
          <span>Hit</span>
          <span>p50</span>
          <span>{ru ? 'Вытесн.' : 'Evicted'}</span>
        </div>
        {runs.map((s, i) => (
          <button
            key={policies[i]}
            type="button"
            aria-pressed={policy === policies[i]}
            onClick={() => {
              reset();
              setPolicy(policies[i]);
            }}
          >
            <span>{labels[i]}</span>
            <span className="route-comparison" aria-hidden="true">
              <i
                style={{
                  width: (s.p99 / maxLatency) * 100 + '%',
                  background: s.p99 > ROUTING_SLO_MS ? 'var(--rose)' : 'var(--blue)',
                }}
              />
              <b style={{ left: (ROUTING_SLO_MS / maxLatency) * 100 + '%' }} />
            </span>
            <span data-over={s.p99 > ROUTING_SLO_MS}>
              {fmt(s.p99)}
              {ms}
            </span>
            <span>{s.hitRatePct}%</span>
            <span>
              {fmt(s.p50)}
              {ms}
            </span>
            <span>{s.totalEvictions}</span>
          </button>
        ))}
      </div>
      <div className="route-snapshot">
        <span>
          #{index + 1} · {frame.reqPrefix}
        </span>
        <ArrowRight size={16} />
        <b>R{frame.chosenReplica}</b>
        <span>
          t = {fmt(frame.arrivalMs)}
          {ms}
        </span>
      </div>
      <div className="route-lanes">
        <div className="fig-label">
          <span>GPU</span>
          <span>{ru ? 'В работе + ждут' : 'Serving + waiting'}</span>
          <span>{ru ? 'Слоты KV' : 'KV slots'}</span>
        </div>
        {frame.replicas.map((r) => {
          const active = r.id === frame.chosenReplica;
          const jobs = (r.inFlightPrefix ? [r.inFlightPrefix] : []).concat(r.queuePrefixes);
          const ready = r.readyPrefixes.includes(frame.reqPrefix);
          return (
            <div key={r.id} data-active={active} className="route-worker">
              <span>
                {active && <CornerDownRight size={14} />}R{r.id}
              </span>
              <div>
                <div
                  className="route-tasks"
                  aria-hidden="true"
                  style={{ gridTemplateColumns: 'repeat(' + maxQueue + ',1fr)' }}
                >
                  {jobs.map((job, i) => (
                    <i key={i} title={job} data-new={active && i === jobs.length - 1} />
                  ))}
                </div>
                <span>{jobs.length}</span>
              </div>
              <div>
                <div
                  className="route-kv"
                  aria-hidden="true"
                  style={{ gridTemplateColumns: 'repeat(' + sim.capSlots + ',1fr)' }}
                >
                  {Array.from({ length: sim.capSlots }, (_, i) => {
                    const prefix = r.lruPrefixes[i];
                    return (
                      <i
                        key={i}
                        title={prefix}
                        data-state={
                          !prefix
                            ? 'empty'
                            : !r.readyPrefixes.includes(prefix)
                              ? 'writing'
                              : frame.reqPrefix === prefix
                                ? 'match'
                                : 'other'
                        }
                      />
                    );
                  })}
                </div>
                <span>
                  {r.lruPrefixes.length}/{sim.capSlots}
                </span>
                <span className="sr-only">
                  {ready ? (ru ? 'Префикс готов' : 'Ready prefix') : ru ? 'Нет совпадения' : 'No match'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="fig-legend route-legend">
        <span className="fig-key orange">{ru ? 'Текущий запрос' : 'Current request'}</span>
        <span className="fig-key">{ru ? 'Префикс готов' : 'Ready match'}</span>
        <span className="fig-key purple">{ru ? 'KV пишется' : 'KV writing'}</span>
        <span className="fig-key neutral">{ru ? 'Другой префикс' : 'Other prefix'}</span>
      </div>
      {evictions.length > 0 && (
        <div className="route-evicted">
          {ru ? 'Вытеснено' : 'Evicted'} · {evictions.join(' · ')}
        </div>
      )}
      <div className="route-timing">
        <span>
          {ru ? 'Ожидание' : 'Wait'}{' '}
          <b>
            {fmt(wait)}
            {ms}
          </b>
        </span>
        +
        <span>
          Prefill · {result.isHit ? 'hit' : 'miss'}{' '}
          <b>
            {fmt(result.prefillMs)}
            {ms}
          </b>
        </span>
        =
        <span>
          TTFT{' '}
          <b data-over={result.ttftMs > ROUTING_SLO_MS}>
            {fmt(result.ttftMs)}
            {ms}
          </b>
        </span>
      </div>
      <div className="route-duration" aria-hidden="true">
        <span style={{ width: (wait / result.ttftMs) * 100 + '%' }} />
      </div>
      <div className="fig-caption route-summary">
        p50 · {fmt(sim.p50)}
        {ms}{' '}
        <span>
          {ru ? 'Вытеснения' : 'Evictions'} · {sim.totalEvictions}
        </span>
      </div>
    </FigureStage>
  );
}

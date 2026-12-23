import { useState } from 'react';
import type { Locale } from '@/i18n';
import data from '@/data/benchmarks/e7-streaming-itl.json';
import FigureStage, { Choices } from '@/components/figures/FigureStage';

const [ctrl, cold, warm] = data.conditions;

export default function BenchmarkE7Chart({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [tab, setTab] = useState<'itl' | 'throughput' | 'ttft'>('itl');
  const fmt = (n: number, digits = 1) => n.toLocaleString(locale, { maximumFractionDigits: digits });
  const unit = ru ? 'мс' : 'ms';
  const ms = (n: number, d = 1) => `${fmt(n, d)} ${unit}`;

  const itlBars: [string, number, string][] = [
    [ru ? 'A · Контроль (без 32K)' : 'A · Control (no 32K)', ctrl.bg_itl_summary.p99_ms, 'neutral'],
    [ru ? 'B · Холодный 32K (0%)' : 'B · Cold 32K (0% hit)', cold.bg_itl_summary.p99_ms, 'orange'],
    [ru ? 'C · Тёплый 32K (APC)' : 'C · Warm 32K (APC)', warm.bg_itl_summary.p99_ms, 'blue'],
  ];
  const tpBars: [string, number, string][] = [
    [ru ? 'A · Контроль' : 'A · Control', ctrl.prometheus_deltas.generation_tokens_total, 'neutral'],
    [ru ? 'B · Холодный 32K' : 'B · Cold 32K', cold.prometheus_deltas.generation_tokens_total, 'orange'],
    [ru ? 'C · Тёплый 32K' : 'C · Warm 32K', warm.prometheus_deltas.generation_tokens_total, 'blue'],
  ];
  const ttftBars: [string, number, string][] = [
    [ru ? 'B · Холодный 32K p50' : 'B · Cold 32K p50', cold.pf_ttft_summary!.p50_ms, 'orange'],
    [ru ? 'C · Тёплый 32K p50' : 'C · Warm 32K p50', warm.pf_ttft_summary!.p50_ms, 'blue'],
    [ru ? 'A · Фон p95 (256 ток)' : 'A · BG p95 (256 tok)', ctrl.bg_ttft_summary.p95_ms, 'neutral'],
  ];

  const activeBars = tab === 'itl' ? itlBars : tab === 'throughput' ? tpBars : ttftBars;
  const maxVal = Math.max(...activeBars.map((b) => b[1]));

  const itlSpike = fmt(cold.bg_itl_summary.p99_ms / ctrl.bg_itl_summary.p99_ms, 0);
  const itlDrop = fmt(100 * (1 - warm.bg_itl_summary.p99_ms / cold.bg_itl_summary.p99_ms), 0);
  const tpGain = fmt(warm.prometheus_deltas.generation_tokens_total / cold.prometheus_deltas.generation_tokens_total, 1);
  const ttftGain = fmt(cold.pf_ttft_summary!.p50_ms / warm.pf_ttft_summary!.p50_ms, 0);

  const narrative =
    tab === 'itl'
      ? ru
        ? `При нагрузке ~82% GPU от холодного 32K prefill (бюджет 8 192) p99 ITL соседей вырастает в ${itlSpike} раз (до 574,4 мс). Тёплый APC срезает хвост на ${itlDrop}% (до 17,2 мс — в 2,3 раза выше контроля).`
        : `At ~82% GPU prefill load (8,192 chunk budget), cold 32K arrivals spike neighbor ITL p99 ${itlSpike}× (to 574.4 ms). Warm APC cuts that tail by ${itlDrop}% (to 17.2 ms — still 2.3× above control).`
      : tab === 'throughput'
        ? ru
          ? `На холодном 32K трафике генерация фоновых потоков проседает на 83,5%. С тёплым префиксом пропускная способность восстанавливается в ${tpGain} раза.`
          : `Under cold 32K arrivals, background decode output drops 83.5%. Warm APC restores ${tpGain}× throughput.`
        : ru
          ? `Сами 32K-запросы в живом HTTP-стриминге отвечают в ${ttftGain} раз быстрее: 29,2 мс вместо 1 645,8 мс.`
          : `The 32K requests themselves stream their first token ${ttftGain}× faster: 29.2 ms instead of 1,645.8 ms.`;

  return (
    <FigureStage
      id="exp-e7"
      locale={locale}
      title={
        ru
          ? 'Как холодный prefill бьёт по соседним генерациям?'
          : 'How does cold prefill hit concurrent decodes?'
      }
      tabs={
        <Choices
          label={ru ? 'Метрика' : 'Metric'}
          value={tab}
          onSelect={setTab}
          items={[
            ['itl', ru ? 'ITL p99 соседей' : 'Neighbor ITL p99'],
            ['throughput', ru ? 'Генерация (ток/35 с)' : 'Throughput (tok/35s)'],
            ['ttft', ru ? 'Streaming TTFT' : 'Streaming TTFT'],
          ]}
        />
      }
      narrative={narrative}
      caption={`${data.gpu_name} · ${data.model} · vllm serve (vLLM 0.35.0) · FLASHINFER · block_size=64 · chunked prefill (${fmt(8192, 0)}) · ${data.timestamp_utc.slice(0, 10)}. ${
        ru
          ? '8 фоновых потоков (256→256 ток.) + 18 запросов на 32K каждые 2,0 с. Ошибок HTTP: 0, вытеснений: 0.'
          : '8 concurrent decode streams (256→256 tok) + 18 32K arrivals every 2.0 s. HTTP errors: 0, preemptions: 0.'
      }`}
    >
      <div className="drift-bars metric-bars">
        <div className="fig-label">
          <span>{ru ? 'Сценарий' : 'Condition'}</span>
          <span>
            {tab === 'throughput'
              ? ru
                ? 'Токены за 35 с'
                : 'Tokens / 35 s'
              : `${tab === 'itl' ? 'ITL p99' : 'TTFT'}, ${unit}`}
          </span>
        </div>
        {activeBars.map(([label, value, tone]) => (
          <div key={label}>
            <span>{label}</span>
            <span className="bar">
              <i style={{ width: (100 * value) / maxVal + '%', background: `var(--${tone})` }} />
            </span>
            <strong>{tab === 'throughput' ? fmt(value, 0) : fmt(value)}</strong>
          </div>
        ))}
      </div>
      <dl className="fig-stats" aria-live="polite">
        <div>
          <dt>{ru ? 'Hit ratio (C)' : 'Hit ratio (C)'}</dt>
          <dd>{fmt((warm.prometheus_deltas.prefix_cache_hit_ratio ?? 0) * 100)}%</dd>
        </div>
        <div>
          <dt>{ru ? 'ITL p99 (Prom B→C)' : 'ITL p99 (Prom B→C)'}</dt>
          <dd>
            {fmt(cold.prometheus_deltas.itl_approx_p99_ms ?? 0)} → {fmt(warm.prometheus_deltas.itl_approx_p99_ms ?? 0)}{' '}
            {unit}
          </dd>
        </div>
        <div>
          <dt>{ru ? '32K TTFT p50 (B→C)' : '32K TTFT p50 (B→C)'}</dt>
          <dd>
            {fmt(cold.pf_ttft_summary!.p50_ms)} → {fmt(warm.pf_ttft_summary!.p50_ms)} {unit}
          </dd>
        </div>
        <div>
          <dt>{ru ? 'Ошибки / вытеснения' : 'Errors / preempts'}</dt>
          <dd>0 / 0</dd>
        </div>
      </dl>
      <details className="lab-details">
        <summary>
          {ru ? 'Полная таблица клиентских и серверных метрик' : 'Full client & Prometheus server metrics'}
        </summary>
        <div className="bench-table-scroll">
          <table className="bench-table">
            <thead>
              <tr>
                <th>{ru ? 'Сценарий' : 'Condition'}</th>
                <th>{ru ? 'Фон ITL p95/p99' : 'BG ITL p95/p99'}</th>
                <th>Prom ITL p99</th>
                <th>{ru ? 'Фон. запросов' : 'BG reqs'}</th>
                <th>{ru ? 'Токены' : 'Gen tok'}</th>
              </tr>
            </thead>
            <tbody>
              {[ctrl, cold, warm].map((c) => (
                <tr key={c.name}>
                  <th>
                    {c.name === 'A_control'
                      ? 'A'
                      : c.name === 'B_cold_32k_prefill'
                        ? ru
                          ? 'B (холодный)'
                          : 'B (cold)'
                        : ru
                          ? 'C (тёплый)'
                          : 'C (warm)'}
                  </th>
                  <td>
                    {fmt(c.bg_itl_summary.p95_ms)} / {fmt(c.bg_itl_summary.p99_ms)} {unit}
                  </td>
                  <td>{ms(c.prometheus_deltas.itl_approx_p99_ms ?? 0)}</td>
                  <td>{fmt(c.bg_completed, 0)}</td>
                  <td>{fmt(c.prometheus_deltas.generation_tokens_total, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </FigureStage>
  );
}

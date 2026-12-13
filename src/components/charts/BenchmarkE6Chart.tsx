import { useState } from 'react';
import type { Locale } from '@/i18n';
import data from '@/data/benchmarks/e6-fp8-hybrid.json';
import FigureStage, { Choices } from '@/components/figures/FigureStage';

const { sweep, resolved_block_size: size } = data.part_b_hybrid;
const { comparison } = data.part_a_fp8;
const bf = comparison.find((r) => r.kv_dtype === 'bf16')!;
const fp = comparison.find((r) => r.kv_dtype === 'fp8')!;
const maxBlocks = Math.ceil(Math.max(...sweep.map((row) => row.prefix_tokens)) / size);
const maxTime = Math.max(...sweep.map((r) => r.warm_p50_ms));

export default function BenchmarkE6Chart({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [tab, setTab] = useState<'hybrid' | 'fp8'>('hybrid');
  const [index, setIndex] = useState(1);
  const hybrid = tab === 'hybrid';
  const row = sweep[index];
  const fmt = (value: number, digits = 1) => value.toLocaleString(locale, { maximumFractionDigits: digits });
  const unit = ru ? 'мс' : 'ms';
  const gain = fmt(100 * (fp.kv_cache_tokens / bf.kv_cache_tokens - 1));
  const explanation = !hybrid
    ? ru
      ? `На той же GPU в кэш FP8 поместилось на ${gain}% больше токенов. Время повторного вызова изменилось гораздо меньше.`
      : `FP8 fits ${gain}% more tokens on the same GPU. Warm latency changes much less.`
    : row.tail_tokens_lost
      ? ru
        ? `Из ${fmt(row.prefix_tokens)} токенов ${row.tail_tokens_lost} остались за границей последнего полного блока. Движок считает их снова.`
        : `${row.tail_tokens_lost} of ${fmt(row.prefix_tokens)} tokens fall outside complete blocks. The engine recomputes them.`
      : ru
        ? `Все ${fmt(row.prefix_tokens)} токенов укладываются в полные блоки. Повторный вызов быстрее холодного в ${fmt(row.speedup)} раза.`
        : `All ${fmt(row.prefix_tokens)} tokens fit into full blocks. The warm call is ${fmt(row.speedup)}× faster than the cold one.`;

  return (
    <FigureStage
      id="exp-e6"
      locale={locale}
      title={
        hybrid
          ? ru
            ? 'Почему 576 токенов быстрее, чем 560?'
            : 'Why are 576 tokens faster than 560?'
          : ru
            ? 'Сколько токенов помещается в памяти GPU?'
            : 'How many tokens fit in GPU memory?'
      }
      tabs={
        <Choices
          label={ru ? 'Опыт' : 'Experiment'}
          value={tab}
          onSelect={setTab}
          items={[
            ['hybrid', ru ? 'Граница блока' : 'Block boundary'],
            ['fp8', ru ? 'Ёмкость BF16 и FP8' : 'BF16 vs FP8 capacity'],
          ]}
        />
      }
      narrative={explanation}
      caption={`${data.gpu_name} · ${hybrid ? data.part_b_hybrid.model : data.part_a_fp8.model} · vLLM ${data.vllm_version} · ${data.timestamp_utc.slice(0, 10)}. ${
        ru
          ? 'Замер LLM.generate с одним выходным токеном. 3 холодных и 20 тёплых запусков, суффикс из 32 токенов.'
          : 'LLM.generate with one output token. 3 cold and 20 warm runs, 32-token suffix.'
      }`}
    >
      {hybrid ? (
        <>
          <div className="fig-legend">
            <span className="fig-key">{ru ? `Из кэша · блок по ${size}` : `Cached · ${size} per block`}</span>
            <span className="fig-key orange">{ru ? 'Пересчёт хвоста' : 'Recomputed tail'}</span>
          </div>
          <div className="boundary-rows">
            <div className="boundary-labels">
              <span>{ru ? 'Токены' : 'Tokens'}</span>
              <span>{ru ? 'Блоки KV' : 'KV blocks'}</span>
              <span>{ru ? 'Время повтора' : 'Warm latency'}</span>
              <span>p50, {unit}</span>
            </div>
            {sweep.map((r, idx) => (
              <button key={r.label} type="button" aria-pressed={idx === index} onClick={() => setIndex(idx)}>
                <strong>{fmt(r.prefix_tokens)}</strong>
                <span className="boundary-blocks" style={{ gridTemplateColumns: `repeat(${maxBlocks},1fr)` }}>
                  {Array.from({ length: maxBlocks }, (_, b) => (
                    <span key={b}>
                      {b < r.full_blocks_cached ? (
                        <i />
                      ) : (
                        b === r.full_blocks_cached &&
                        r.tail_tokens_lost > 0 && (
                          <i className="partial" style={{ width: (100 * r.tail_tokens_lost) / size + '%' }} />
                        )
                      )}
                    </span>
                  ))}
                  <span className="sr-only">
                    {ru ? 'Полных блоков' : 'Full blocks'} {r.full_blocks_cached}, {ru ? 'хвост' : 'tail'}{' '}
                    {r.tail_tokens_lost}
                  </span>
                </span>
                <span className="boundary-speed">
                  <i style={{ width: (100 * r.warm_p50_ms) / maxTime + '%' }} />
                </span>
                <span>{fmt(r.warm_p50_ms)}</span>
              </button>
            ))}
          </div>
          <dl className="fig-stats" aria-live="polite">
            <div>
              <dt>{ru ? 'Полных блоков' : 'Full blocks'}</dt>
              <dd>{row.full_blocks_cached}</dd>
            </div>
            <div>
              <dt>{ru ? 'Холодный вызов' : 'Cold call'}</dt>
              <dd>
                {fmt(row.cold_ttft_ms)} {unit}
              </dd>
            </div>
            <div>
              <dt>{ru ? 'Тёплый p50' : 'Warm p50'}</dt>
              <dd>
                {fmt(row.warm_p50_ms)} {unit}
              </dd>
            </div>
            <div>
              <dt>{ru ? 'Тёплый p95' : 'Warm p95'}</dt>
              <dd>
                {fmt(row.warm_p95_ms)} {unit}
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <>
          {[bf, fp].map((r) => (
            <div className="capacity-row" key={r.kv_dtype}>
              <div>
                <span>
                  {r.kv_dtype.toUpperCase()} · {fmt(r.num_gpu_blocks)} {ru ? 'блоков' : 'blocks'}
                </span>
                <strong>
                  {fmt(r.kv_cache_tokens)} {ru ? 'токенов' : 'tokens'}
                </strong>
              </div>
              <span>
                <i
                  style={{
                    width: (100 * r.kv_cache_tokens) / fp.kv_cache_tokens + '%',
                    background: r === bf ? 'var(--neutral)' : 'var(--blue)',
                  }}
                />
              </span>
            </div>
          ))}
          <table className="bench-table">
            <thead>
              <tr>
                <th>KV</th>
                <th>{ru ? 'Токены' : 'Tokens'}</th>
                <th>
                  {ru ? 'Холодный' : 'Cold'}, {unit}
                </th>
                <th>
                  {ru ? 'Тёплый' : 'Warm'} p50 / p95, {unit}
                </th>
              </tr>
            </thead>
            <tbody>
              {[bf, fp].flatMap((r) =>
                r.latencies.map((point) => (
                  <tr key={r.kv_dtype + point.prefix_tokens}>
                    <th>{r.kv_dtype.toUpperCase()}</th>
                    <td>{point.prefix_tokens / 1024}K</td>
                    <td>{fmt(point.cold_ttft_ms)}</td>
                    <td>
                      {fmt(point.warm_p50_ms)} / {fmt(point.warm_p95_ms)}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </>
      )}
    </FigureStage>
  );
}

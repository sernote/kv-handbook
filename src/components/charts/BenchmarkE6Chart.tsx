import { useState } from 'react';
import type { Locale } from '@/i18n';
import data from '@/data/benchmarks/e6-fp8-hybrid.json';
import FigureStage, { Choices } from '@/components/figures/FigureStage';

const { sweep, resolved_block_size: size } = data.part_b_hybrid;
const utilRuns = data.part_a_fp8.util_0_90;
const fixedRuns = data.part_a_fp8.fixed_16gib_control;
const bf = utilRuns.find((r) => r.kv_label === 'bf16')!;
const fp = utilRuns.find((r) => r.kv_label === 'fp8')!;
const bfFix = fixedRuns.find((r) => r.kv_label === 'bf16')!;
const fpFix = fixedRuns.find((r) => r.kv_label === 'fp8')!;
const maxBlocks = Math.ceil(Math.max(...sweep.map((row) => row.prefix_tokens)) / size);
const maxTime = Math.max(...sweep.map((r) => r.warm_p50_ms));

export default function BenchmarkE6Chart({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [tab, setTab] = useState<'hybrid' | 'fp8'>('hybrid');
  const [index, setIndex] = useState(2); // default to B-1 (831)
  const hybrid = tab === 'hybrid';
  const row = sweep[index];
  const fmt = (value: number, digits = 1) => value.toLocaleString(locale, { maximumFractionDigits: digits });
  const timesRu = (s: string) => (s.includes(',') || (/[234]$/.test(s) && !/1[234]$/.test(s)) ? 'раза' : 'раз');
  const unit = ru ? 'мс' : 'ms';
  const gain = fmt(100 * (fp.kv_cache_tokens / bf.kv_cache_tokens - 1), 0);
  const gainFix = fmt(100 * (fpFix.kv_cache_tokens / bfFix.kv_cache_tokens - 1), 0);
  const fullBlocks = Math.floor(row.actual_cached_tokens_p50 / size);
  const tailLost = row.prefix_tokens - row.actual_cached_tokens_p50;

  const explanation = !hybrid
    ? ru
      ? `При одинаковом пуле VRAM FP8 вмещает ровно вдвое (+${gain}%) больше токенов: и при util=0.90, и в контроле на 16 ГиБ (+${gainFix}%).`
      : `FP8 fits exactly twice (+${gain}%) as many tokens in the same VRAM pool — both at util=0.90 and in the fixed 16 GiB control (+${gainFix}%).`
    : tailLost
      ? ru
        ? `Из ${fmt(row.prefix_tokens, 0)} токенов ${fmt(tailLost, 0)} остались за границей последнего полного блока (${size}). Движок пересчитывает их снова.`
        : `${fmt(tailLost, 0)} of ${fmt(row.prefix_tokens, 0)} tokens fall past the last complete ${size}-token block. The engine recomputes them.`
      : ru
        ? `Все ${fmt(row.prefix_tokens, 0)} токенов укладываются в полные блоки по ${size}. Повторный вызов быстрее холодного в ${fmt(row.speedup)} ${timesRu(fmt(row.speedup))}.`
        : `All ${fmt(row.prefix_tokens, 0)} tokens fit into full ${size}-token blocks. The warm call is ${fmt(row.speedup)}× faster than cold.`;

  return (
    <FigureStage
      id="exp-e6"
      locale={locale}
      title={
        hybrid
          ? ru
            ? `Почему ${fmt(size, 0)} токена быстрее, чем ${fmt(size - 1, 0)}?`
            : `Why are ${fmt(size, 0)} tokens faster than ${fmt(size - 1, 0)}?`
          : ru
            ? 'Сколько токенов помещается в BF16 vs FP8 KV?'
            : 'How many tokens fit in BF16 vs FP8 KV?'
      }
      tabs={
        <Choices
          label={ru ? 'Опыт' : 'Experiment'}
          value={tab}
          onSelect={setTab}
          items={[
            ['hybrid', ru ? 'Граница блока (Qwen3.8-27B)' : 'Block boundary (Qwen3.8-27B)'],
            ['fp8', ru ? 'BF16 vs FP8 (Qwen3-4B-2507)' : 'BF16 vs FP8 (Qwen3-4B-2507)'],
          ]}
        />
      }
      narrative={explanation}
      caption={`${data.gpu_name} · ${hybrid ? data.part_b_hybrid.model : data.part_a_fp8.model} · vLLM ${data.vllm_version} · ${data.attention_backend} · ${data.timestamp_utc.slice(0, 10)}. ${
        ru
          ? 'LLM.generate(max_tokens=1), 3 холодных и 20 тёплых запусков, суффикс 32 токена.'
          : 'LLM.generate(max_tokens=1), 3 cold and 20 warm runs, 32-token suffix.'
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
            {sweep.map((r, idx) => {
              const fb = Math.floor(r.actual_cached_tokens_p50 / size);
              const lost = r.prefix_tokens - r.actual_cached_tokens_p50;
              return (
                <button key={r.label} type="button" aria-pressed={idx === index} onClick={() => setIndex(idx)}>
                  <strong>{fmt(r.prefix_tokens, 0)}</strong>
                  <span className="boundary-blocks" style={{ gridTemplateColumns: `repeat(${maxBlocks},1fr)` }}>
                    {Array.from({ length: maxBlocks }, (_, b) => (
                      <span key={b}>
                        {b < fb ? (
                          <i />
                        ) : (
                          b === fb &&
                          lost > 0 && <i className="partial" style={{ width: (100 * lost) / size + '%' }} />
                        )}
                      </span>
                    ))}
                    <span className="sr-only">
                      {ru ? 'Полных блоков' : 'Full blocks'} {fb}, {ru ? 'хвост' : 'tail'} {lost}
                    </span>
                  </span>
                  <span className="boundary-speed">
                    <i style={{ width: (100 * r.warm_p50_ms) / maxTime + '%' }} />
                  </span>
                  <span>{fmt(r.warm_p50_ms)}</span>
                </button>
              );
            })}
          </div>
          <dl className="fig-stats" aria-live="polite">
            <div>
              <dt>{ru ? 'Полных блоков (p50)' : 'Full blocks (p50)'}</dt>
              <dd>{fullBlocks}</dd>
            </div>
            <div>
              <dt>{ru ? 'Холодный вызов' : 'Cold call'}</dt>
              <dd>
                {fmt(row.cold_p50_ms)} {unit}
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
          {row.actual_cached_tokens_min !== row.actual_cached_tokens_p50 && (
            <p className="plot-alt">
              {ru
                ? `На первом тёплом вызове после холодного движок вернул ${fmt(row.actual_cached_tokens_min, 0)} кэшированных токенов, на вызовах 2–20 — ${fmt(row.actual_cached_tokens_p50, 0)}.`
                : `On the first warm call after cold, the engine returned ${fmt(row.actual_cached_tokens_min, 0)} cached tokens, then ${fmt(row.actual_cached_tokens_p50, 0)} on calls 2–20.`}
            </p>
          )}
        </>
      ) : (
        <>
          {[bf, fp].map((r) => (
            <div className="capacity-row" key={r.kv_label}>
              <div>
                <span>
                  {r.kv_label.toUpperCase()} · {fmt(r.num_gpu_blocks, 0)} {ru ? 'блоков' : 'blocks'} (util=0.90)
                </span>
                <strong>
                  {fmt(r.kv_cache_tokens, 0)} {ru ? 'токенов' : 'tokens'}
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
          <p className="plot-alt" style={{ marginTop: 0, marginBottom: 14 }}>
            {ru
              ? `Контроль 16 ГиБ: BF16 ${fmt(bfFix.kv_cache_tokens, 0)} ток. (${fmt(bfFix.num_gpu_blocks, 0)} блоков) → FP8 ${fmt(fpFix.kv_cache_tokens, 0)} ток. (${fmt(fpFix.num_gpu_blocks, 0)} блоков, 2,00×).`
              : `Fixed 16 GiB control: BF16 ${fmt(bfFix.kv_cache_tokens, 0)} tok (${fmt(bfFix.num_gpu_blocks, 0)} blk) → FP8 ${fmt(fpFix.kv_cache_tokens, 0)} tok (${fmt(fpFix.num_gpu_blocks, 0)} blk, 2.00×).`}
          </p>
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
                (r.latencies ?? []).map((point) => (
                  <tr key={r.kv_label + point.prefix_tokens}>
                    <th>{r.kv_label.toUpperCase()}</th>
                    <td>{point.prefix_tokens / 1024}K</td>
                    <td>{fmt(point.cold_p50_ms)}</td>
                    <td>
                      {fmt(point.warm_p50_ms)} / {fmt(point.warm_p95_ms)}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
          <details className="lab-details">
            <summary>
              {ru
                ? `Проверка извлечения из длинного контекста (6 проб): BF16 ${bf.needle_check?.exact_matches}/6 vs FP8 ${fp.needle_check?.exact_matches}/6`
                : `Long-context needle check (6 probes): BF16 ${bf.needle_check?.exact_matches}/6 vs FP8 ${fp.needle_check?.exact_matches}/6`}
            </summary>
            <div>
              {ru
                ? 'BF16 вернул все 6 кодов в точном верхнем регистре. Некалиброванный FP8 (scale=1.0) на 32K@90% выдал код в нижнем регистре (zw-5591-foxtrot), а на 16K@50% продублировал его.'
                : 'BF16 returned all 6 exact uppercase codes. Uncalibrated FP8 (scale=1.0) drifted to lowercase on 32K@90% (zw-5591-foxtrot) and repeated the code on 16K@50%.'}
            </div>
          </details>
        </>
      )}
    </FigureStage>
  );
}

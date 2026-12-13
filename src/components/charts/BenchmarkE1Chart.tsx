import { useState } from 'react';
import type { Locale } from '@/i18n';
import data from '@/data/benchmarks/e1-vllm-apc.json';
import FigureStage, { Choices } from '@/components/figures/FigureStage';
import LatencyPlot, { type Trace } from './LatencyPlot';

const runs = (size: number) => data.block_sweep.filter((r) => r.block_size === size);
const bs16 = runs(16);
const bs32 = runs(32);
const sizes = bs16.map((r) => r.prefix_tokens / 1024);
const tail = data.unaligned_tail_probe.filter((r) => r.prefix_tokens === 4127);

export default function BenchmarkE1Chart({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [sweep, setSweep] = useState(true);
  const [mode, scale] = useState<'log' | 'linear'>('log');
  const [show32, overlay] = useState(false);
  const [index, select] = useState(bs16.length - 1);
  const row = bs16[index];
  const unit = ru ? 'мс' : 'ms';
  const fmt = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 1 });
  const ms = (n: number) => fmt(n) + ' ' + unit;
  const traces: Trace[] = [
    { name: 'cold', color: 'orange', values: bs16.map((r) => r.cold_ttft_ms) },
    { name: 'warm', color: 'blue', values: bs16.map((r) => r.warm_p50_ms), dashed: true },
  ];
  if (show32)
    traces.unshift(
      { name: 'cold32', color: 'purple', values: bs32.map((r) => r.cold_ttft_ms), overlay: true, dashed: true },
      { name: 'warm32', color: 'purple', values: bs32.map((r) => r.warm_p50_ms), overlay: true, dashed: true },
    );
  const drift = data.drift_probe_4k;
  const high = Math.max(...drift.map((d) => d.ttft_ms), drift[0].cold_baseline_ms);
  const narrative = sweep
    ? ru
      ? `При префиксе ${sizes[index]}K и блоке из 16 токенов тёплый вызов в ${fmt(row.speedup)} раза быстрее холодного.`
      : `At ${sizes[index]}K with 16-token blocks, the warm call is ${fmt(row.speedup)}× faster than the cold call.`
    : ru
      ? 'При правке в самом начале задержка близка к холодному вызову. Чем позже расходятся запросы, тем больше работы сохраняется.'
      : 'An edit at the start brings latency close to the cold baseline. Later edits preserve more of the original work.';

  const baselines: [string, number, string][] = [
    [ru ? 'Холодный вызов' : 'Cold baseline', drift[0].cold_baseline_ms, 'neutral'],
    ...drift.map((r): [string, number, string] => [
      `${r.offset_pct}% · #${r.mutated_token_idx}`,
      r.ttft_ms,
      'orange',
    ]),
    [ru ? 'Без правок' : 'No edit', drift[0].warm_baseline_ms, 'blue'],
  ];
  return (
    <FigureStage
      id="exp-e1"
      locale={locale}
      title={
        sweep
          ? ru
            ? 'Как длина префикса влияет на ускорение?'
            : 'How does prefix length affect speedup?'
          : ru
            ? 'Что меняет позиция одного токена?'
            : 'How much does the position of one edit matter?'
      }
      tabs={
        <Choices
          value={sweep ? 0 : 1}
          onSelect={(v) => setSweep(v === 0)}
          label={ru ? 'Опыт' : 'Experiment'}
          items={[
            [0, ru ? 'Холодный и тёплый вызовы' : 'Cold vs warm'],
            [1, ru ? 'Одна правка · 4K' : 'One edit · 4K'],
          ]}
        />
      }
      narrative={narrative}
      caption={`${data.gpu_name} · ${data.model} · vLLM ${data.vllm_version} · CUDA Graphs · ${data.timestamp_utc.slice(0, 10)}. ${
        ru
          ? 'Офлайн-замер LLM.generate с одним выходным токеном и суффиксом из 32 токенов.'
          : 'Offline LLM.generate latency with one output token and a 32-token suffix.'
      } ${
        sweep
          ? ru
            ? '3 холодных и 20 тёплых запусков.'
            : '3 cold and 20 warm runs.'
          : ru
            ? '5 запусков на каждую правку.'
            : '5 runs per edit.'
      }`}
    >
      {sweep ? (
        <>
          <div className="plot-tools">
            <div className="fig-legend">
              <span className="fig-key orange">{ru ? 'Холодный' : 'Cold'}</span>
              <span className="fig-key dashed">{ru ? 'Тёплый p50' : 'Warm p50'}</span>
              <label className="fig-key purple">
                <input type="checkbox" checked={show32} onChange={(e) => overlay(e.target.checked)} />
                {ru ? 'Блок 32' : 'Block 32'}
              </label>
            </div>
            <Choices
              value={mode}
              onSelect={scale}
              label={ru ? 'Шкала осей' : 'Axis scale'}
              items={[
                ['log', 'Log–log'],
                ['linear', ru ? 'Линейная' : 'Linear'],
              ]}
            />
          </div>
          <LatencyPlot
            locale={locale}
            description={narrative}
            mode={mode}
            steps={sizes}
            xTicks={sizes}
            current={index}
            onSelect={select}
            traces={traces}
            yTicks={mode === 'log' ? [50, 100, 250, 500, 1000, 2500, 7000] : [0, 1500, 3000, 4500, 6000, 7500]}
          />
          <div className="plot-tools">
            <Choices
              label={ru ? 'Длина префикса' : 'Prefix length'}
              value={index}
              onSelect={select}
              items={sizes.map((n, i) => [i, n + 'K'])}
            />
            <strong className="speedup">{fmt(row.speedup)}×</strong>
          </div>
          <dl aria-live="polite" className="fig-stats">
            <div>
              <dt>{ru ? 'Префикс' : 'Prefix'}</dt>
              <dd>{fmt(row.prefix_tokens)}</dd>
            </div>
            <div>
              <dt>{ru ? 'Холодный' : 'Cold'}</dt>
              <dd>{ms(row.cold_ttft_ms)}</dd>
            </div>
            <div>
              <dt>{ru ? 'Тёплый p50' : 'Warm p50'}</dt>
              <dd>{ms(row.warm_p50_ms)}</dd>
            </div>
            <div>
              <dt>{ru ? 'Тёплый p95' : 'Warm p95'}</dt>
              <dd>{ms(row.warm_p95_ms)}</dd>
            </div>
          </dl>
          {show32 && (
            <p className="plot-alt">
              {ru ? 'Блок 32' : 'Block 32'} · {ms(bs32[index].cold_ttft_ms)} → {ms(bs32[index].warm_p50_ms)} (p50)
              · {ms(bs32[index].warm_p95_ms)} (p95) · {fmt(bs32[index].speedup)}×
            </p>
          )}
          <details className="lab-details">
            <summary>
              {ru ? 'Что происходит между границами блоков?' : 'What happens between block boundaries?'}
            </summary>
            {tail.map((r) => (
              <div key={r.block_size}>
                {ru
                  ? `Префикс ${fmt(r.prefix_tokens)}, блок ${r.block_size}. Хвост для пересчёта — ${r.expected_tail_loss_tokens} ток.`
                  : `Prefix ${fmt(r.prefix_tokens)}, block ${r.block_size}. The engine recomputes ${r.expected_tail_loss_tokens} trailing tokens.`}{' '}
                p50 · {ms(r.warm_p50_ms)}.
              </div>
            ))}
          </details>
        </>
      ) : (
        <div className="drift-bars">
          <div className="fig-label">
            <span>{ru ? 'Позиция в префиксе' : 'Edit position'}</span>
            <span>
              {ru ? 'Время вызова' : 'Latency'}, {unit}
            </span>
          </div>
          {baselines.map(([label, value, tone]) => (
            <div key={label}>
              <span>{label}</span>
              <span className="bar">
                <i style={{ width: (100 * value) / high + '%', background: `var(--${tone})` }} />
              </span>
              <strong>{fmt(value)}</strong>
            </div>
          ))}
        </div>
      )}
    </FigureStage>
  );
}

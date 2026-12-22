import { useState } from 'react';
import type { Locale } from '@/i18n';
import data from '@/data/benchmarks/e1-vllm-apc.json';
import FigureStage, { Choices } from '@/components/figures/FigureStage';
import LatencyPlot, { type Trace } from './LatencyPlot';

const byBlock = (size: number) => data.block_sweep.filter((r) => r.block_size === size);
const sizes = byBlock(64).map((r) => r.prefix_tokens / 1024);
const tail4159 = data.unaligned_tail_probe.filter((r) => r.prefix_tokens === 4159);
const ctrl = data.large_model_control_64k;

export default function BenchmarkE1Chart({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [tab, setTab] = useState<'sweep' | 'drift'>('sweep');
  const [mode, scale] = useState<'log' | 'linear'>('log');
  const [bs, setBs] = useState<16 | 32 | 64>(64);
  const [compare16, setCompare16] = useState(true);
  const [index, select] = useState(sizes.length - 1);
  const [driftLen, setDriftLen] = useState<'32768' | '4096'>('32768');

  const active = byBlock(bs);
  const bs16 = byBlock(16);
  const row = active[index];
  const unit = ru ? 'мс' : 'ms';
  const fmt = (n: number, digits = 1) => n.toLocaleString(locale, { maximumFractionDigits: digits });
  const timesRu = (s: string) => (s.includes(',') || (/[234]$/.test(s) && !/1[234]$/.test(s)) ? 'раза' : 'раз');
  const ms = (n: number) => fmt(n) + ' ' + unit;

  const traces: Trace[] = [
    { name: 'cold', color: 'orange', values: active.map((r) => r.cold_ttft_ms) },
    { name: 'warm', color: 'blue', values: active.map((r) => r.warm_p50_ms), dashed: true },
  ];
  if (compare16 && bs !== 16) {
    traces.unshift({
      name: 'warm16',
      color: 'purple',
      values: bs16.map((r) => r.warm_p50_ms),
      overlay: true,
      dashed: true,
    });
  }

  const driftData = data.drift_probe.block_size_64[driftLen];
  const driftOffsets = driftData.offsets;
  const high = Math.max(...driftOffsets.map((d) => d.ttft_p50_ms), driftData.cold_baseline_p50_ms);

  const narrative =
    tab === 'sweep'
      ? ru
        ? `При префиксе ${sizes[index]}K и блоке ${bs} тёплый вызов в ${fmt(row.speedup)} ${timesRu(fmt(row.speedup))} быстрее холодного.`
        : `At ${sizes[index]}K with ${bs}-token blocks, the warm call is ${fmt(row.speedup)}× faster than cold.`
      : driftLen === '32768'
        ? ru
          ? 'На 32K цена одного изменённого токена нелинейна: квадратичное внимание делает ранний дрейф намного дороже позднего.'
          : 'At 32K, one mutated token is strongly non-linear: quadratic attention makes early drift far costlier than late drift.'
        : ru
          ? 'На 4K с блоком 64 правка в токене #63 обнуляет кэш (0), а сдвиг на позицию #64 сохраняет первый блок (64).'
          : 'At 4K with block size 64, editing token #63 caches 0 tokens; moving one step right to #64 saves block 0 (64).';

  const driftBars: [string, number, string][] = [
    [ru ? 'Холодная база' : 'Cold baseline', driftData.cold_baseline_p50_ms, 'neutral'],
    ...driftOffsets.map((r): [string, number, string] => [
      `${r.label.replace(/^block\d+_\w+\s*\(([^)]+)\)$/, '$1')} · ${fmt(r.actual_cached_tokens[0], 0)} ${ru ? 'ток' : 'tok'}`,
      r.ttft_p50_ms,
      'orange',
    ]),
    [ru ? 'Без правок' : 'No edit', driftData.warm_baseline_p50_ms, 'blue'],
  ];

  return (
    <FigureStage
      id="exp-e1"
      locale={locale}
      title={
        tab === 'sweep'
          ? ru
            ? 'Как длина префикса и размер блока влияют на ускорение?'
            : 'How do prefix length and block size affect speedup?'
          : ru
            ? `Что меняет позиция одного токена · ${driftLen === '32768' ? '32K' : '4K'}?`
            : `How much does one edit position cost · ${driftLen === '32768' ? '32K' : '4K'}?`
      }
      tabs={
        <Choices
          value={tab}
          onSelect={setTab}
          label={ru ? 'Опыт' : 'Experiment'}
          items={[
            ['sweep', ru ? 'Холодный vs тёплый (1K–64K)' : 'Cold vs warm (1K–64K)'],
            ['drift', ru ? 'Одна правка (4K / 32K)' : 'One edit (4K / 32K)'],
          ]}
        />
      }
      narrative={narrative}
      caption={`${data.gpu_name} · ${data.model} · vLLM ${data.vllm_version} · ${data.attention_backend} · CUDA Graphs · ${data.timestamp_utc.slice(0, 10)}. ${
        tab === 'sweep'
          ? ru
            ? `3 перекрёстных раунда (${data.total_cold_runs_per_point} холодных и ${data.total_warm_runs_per_point} тёплых запусков на точку, суффикс 32 ток.).`
            : `3 crossed rounds (${data.total_cold_runs_per_point} cold and ${data.total_warm_runs_per_point} warm runs per point, 32-token suffix).`
          : ru
            ? `Блок 64, ${data.drift_runs_per_offset} независимых запусков со сбросом кэша на каждое смещение.`
            : `Block size 64, ${data.drift_runs_per_offset} independent runs with cache reset per offset.`
      }`}
    >
      {tab === 'sweep' ? (
        <>
          <div className="plot-tools">
            <div className="fig-legend">
              <span className="fig-key orange">{ru ? 'Холодный' : 'Cold'}</span>
              <span className="fig-key dashed">
                {ru ? `Тёплый p50 · B=${bs}` : `Warm p50 · B=${bs}`}
              </span>
              {bs !== 16 && (
                <label className="fig-key purple">
                  <input type="checkbox" checked={compare16} onChange={(e) => setCompare16(e.target.checked)} />
                  {ru ? 'Сравнить с B=16' : 'Overlay B=16'}
                </label>
              )}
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
            yTicks={mode === 'log' ? [8, 20, 50, 150, 500, 1500, 5000] : [0, 1000, 2000, 3000, 4000, 5000]}
          />
          <div className="plot-tools">
            <Choices
              label={ru ? 'Длина префикса' : 'Prefix length'}
              value={index}
              onSelect={select}
              items={sizes.map((n, i) => [i, n + 'K'])}
            />
            <Choices
              label="block_size"
              value={bs}
              onSelect={setBs}
              items={[
                [16, 'B=16'],
                [32, 'B=32'],
                [64, 'B=64'],
              ]}
            />
            <strong className="speedup">{fmt(row.speedup)}×</strong>
          </div>
          <dl aria-live="polite" className="fig-stats">
            <div>
              <dt>{ru ? 'Кэшировано (факт)' : 'Cached (actual)'}</dt>
              <dd>{fmt(row.warm_cached_min, 0)}</dd>
            </div>
            <div>
              <dt>{ru ? 'Холодный p50' : 'Cold p50'}</dt>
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
          {compare16 && bs !== 16 && (
            <p className="plot-alt">
              B=16 · {ms(bs16[index].cold_ttft_ms)} → {ms(bs16[index].warm_p50_ms)} (p50) · {ms(bs16[index].warm_p95_ms)}{' '}
              (p95) · {fmt(bs16[index].speedup)}×
            </p>
          )}
          <details className="lab-details">
            <summary>
              {ru
                ? 'Хвост на границе 4 159 и контрольный замер 30B @ 64K'
                : 'Unaligned tail at 4,159 & 30B @ 64K control'}
            </summary>
            {tail4159.map((r) => (
              <div key={r.block_size}>
                {ru
                  ? `Префикс 4 159, B=${r.block_size}: кэш ${fmt(r.actual_cached_tokens_min, 0)}, пересчёт хвоста — ${r.expected_tail_loss_tokens} ток.`
                  : `Prefix 4,159, B=${r.block_size}: cached ${fmt(r.actual_cached_tokens_min, 0)}, recomputed tail — ${r.expected_tail_loss_tokens} tok.`}{' '}
                p50 · {ms(r.warm_p50_ms)}.
              </div>
            ))}
            <div>
              {ru
                ? `Контроль ${ctrl.model} (BF16, B=${ctrl.block_size}, 64K): ${ms(ctrl.cold_p50_ms)} → ${ms(ctrl.warm_p50_ms)} p50 (${ms(ctrl.warm_p95_ms)} p95), ускорение ${fmt(ctrl.speedup)}×, кэш ${fmt(ctrl.warm_cached_tokens[0], 0)}.`
                : `Control ${ctrl.model} (BF16, B=${ctrl.block_size}, 64K): ${ms(ctrl.cold_p50_ms)} → ${ms(ctrl.warm_p50_ms)} p50 (${ms(ctrl.warm_p95_ms)} p95), ${fmt(ctrl.speedup)}× speedup, cached ${fmt(ctrl.warm_cached_tokens[0], 0)}.`}
            </div>
          </details>
        </>
      ) : (
        <>
          <div className="plot-tools" style={{ marginBottom: 10 }}>
            <Choices
              label={ru ? 'Длина' : 'Length'}
              value={driftLen}
              onSelect={setDriftLen}
              items={[
                ['32768', '32K'],
                ['4096', '4K'],
              ]}
            />
          </div>
          <div className="drift-bars">
            <div className="fig-label">
              <span>{ru ? 'Позиция · кэшировано' : 'Offset · cached'}</span>
              <span>
                {ru ? 'Время вызова' : 'Latency'}, {unit}
              </span>
            </div>
            {driftBars.map(([label, value, tone]) => (
              <div key={label}>
                <span>{label}</span>
                <span className="bar">
                  <i style={{ width: (100 * value) / high + '%', background: `var(--${tone})` }} />
                </span>
                <strong>{fmt(value)}</strong>
              </div>
            ))}
          </div>
        </>
      )}
    </FigureStage>
  );
}

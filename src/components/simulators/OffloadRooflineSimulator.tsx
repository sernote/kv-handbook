import { useMemo, useState } from 'react';
import type { Locale } from '@/i18n';
import {
  ROOFLINE_GPUS,
  ROOFLINE_MODELS,
  ROOFLINE_TIERS,
  calcRecomputeMs,
  calcRestoreMs,
  calcRoofline,
  type GpuId,
  type ModelId,
  type TierId,
} from '@/lib/simulators-math';
import FigureStage, { Choices, Settings } from '@/components/figures/FigureStage';
import LatencyPlot from '@/components/charts/LatencyPlot';

const presets = [
  { gpu: 'h100', model: 'qwen3-8b-bf16', tier: 'object-s3', size: 16, label: 'H100 · Qwen3 + S3' },
  { gpu: 'h100', model: 'kimi-k31-pro', tier: 'dram-pcie', size: 32, label: 'H100 · Kimi + DRAM' },
  { gpu: 'l4', model: 'qwen4-35b-a3b', tier: 'dram-pcie', size: 32, label: 'L4 · Qwen4 + DRAM' },
] as const;
const tierNames: Record<TierId, string> = {
  'dram-pcie': 'CPU DRAM · PCIe',
  'nvme-dense': 'NVMe SSD',
  'rdma-400g': 'RDMA 400G',
  'object-s3': 'S3',
};
const sizes = Array.from({ length: 64 }, (_, i) => (i + 1) * 2);

function timeTicks(max: number) {
  const magnitude = 10 ** Math.floor(Math.log10(max / 4));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((v) => v >= max / 5)!;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => step * i);
}

export default function OffloadRooflineSimulator({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [gpu, setGpu] = useState<GpuId>(presets[0].gpu);
  const [model, setModel] = useState<ModelId>(presets[0].model);
  const [tier, setTier] = useState<TierId>(presets[0].tier);
  const [size, setSize] = useState<number>(presets[0].size);
  const [reads, setReads] = useState(1);
  const [open, setOpen] = useState(false);
  const active = presets.findIndex((p) => p.gpu === gpu && p.model === model && p.tier === tier);
  const result = calcRoofline(gpu, model, tier, size * 1024, reads);

  // Sample the same formula as the readout, including every selectable point.
  const { compute, restore, ticks } = useMemo(() => {
    const compute = sizes.map((k) => calcRecomputeMs(k * 1024, result.model, result.gpu));
    const restore = sizes.map((k) => calcRestoreMs(k * 1024, result.model, result.tier, result.gpu));
    return { compute, restore, ticks: timeTicks(Math.max(...compute, ...restore)) };
  }, [result.model, result.tier, result.gpu]);
  const fmt = (v: number, digits = 2) => v.toLocaleString(locale, { maximumFractionDigits: digits });
  const time = (v: number) =>
    Math.abs(v) >= 1000 ? fmt(v / 1000) + (ru ? ' с' : ' s') : fmt(v, 1) + (ru ? ' мс' : ' ms');
  const net = result.amortizedNetSavingsMs;
  const faster = result.offloadWins;
  const delta = time(Math.abs(result.recomputeMs - result.restoreMs));
  const crossover = result.crossoverTokens === null ? undefined : result.crossoverTokens / 1024;
  const label = ru
    ? reads === 0
      ? `При R = 0× запись (${time(result.writeMs)}) не используется ни разу — чистая потеря на выгрузку.`
      : `При ${size}K ${faster ? 'чтение' : 'пересчёт'} быстрее на ${delta}. ${
          net > 0
            ? 'Затраты на запись окупились.'
            : faster
              ? 'Пока выгода от чтения не покрывает запись.'
              : 'Каждое повторное чтение увеличивает потери.'
        }`
    : reads === 0
      ? `At R = 0×, the write (${time(result.writeMs)}) is never reused — pure offload overhead.`
      : `At ${size}K, ${faster ? 'restoring KV' : 'recomputation'} is faster by ${delta}. ${
          net > 0
            ? 'The write pays for itself.'
            : faster
              ? 'The reads do not yet pay for the write.'
              : 'Each additional read increases the loss.'
        }`;
  return (
    <FigureStage
      id="sim-roofline"
      locale={locale}
      title={ru ? 'Когда стоит вернуть KV вместо пересчёта?' : 'When does restoring KV beat recomputation?'}
      settingsToggle={
        <Settings open={open} onClick={() => setOpen(!open)}>
          {ru ? 'Конфигурация' : 'Hardware'}
        </Settings>
      }
      tabs={
        <Choices
          label={ru ? 'Сценарий' : 'Scenario'}
          value={active}
          items={presets.map((p, i) => [i, p.label])}
          onSelect={(i) => {
            const p = presets[i];
            setGpu(p.gpu);
            setModel(p.model);
            setTier(p.tier);
            setSize(p.size);
            setReads(1);
          }}
        />
      }
      settingsDrawer={
        open && (
          <div className="lab-options hardware">
            <label>
              GPU
              <select value={gpu} onChange={(e) => setGpu(e.target.value as GpuId)}>
                {ROOFLINE_GPUS.map((g) => (
                  <option value={g.id} key={g.id}>
                    {g.label.split(' (')[0]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {ru ? 'Модель' : 'Model'}
              <select value={model} onChange={(e) => setModel(e.target.value as ModelId)}>
                {ROOFLINE_MODELS.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.label.split(' (')[0]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {ru ? 'Хранилище' : 'Storage'}
              <select value={tier} onChange={(e) => setTier(e.target.value as TierId)}>
                {ROOFLINE_TIERS.map((t) => (
                  <option value={t.id} key={t.id}>
                    {tierNames[t.id]} · {fmt(t.baseGBps)} {ru ? 'ГБ/с' : 'GB/s'}
                  </option>
                ))}
              </select>
            </label>
            <div className="hardware-summary fig-caption">
              <span>{result.model.label}</span>
              <span>
                {fmt(result.gpu.effTflops)} TFLOPS · {ru ? 'предел PCIe' : 'PCIe limit'}{' '}
                {fmt(result.gpu.pcieMaxGBps)} {ru ? 'ГБ/с' : 'GB/s'} · {ru ? 'доступ к данным' : 'setup'}{' '}
                {time(result.tier.setupMs)}
              </span>
            </div>
          </div>
        )
      }
      narrative={label}
      caption={
        ru
          ? 'Расчёт для одной GPU. График сравнивает чтение и пересчёт. Итог за R чтений учитывает ещё одну запись. Для DRAM учитываем предел PCIe.'
          : 'Single-GPU estimate. The chart compares a read with recomputation. Net savings over R reads also include one write. DRAM reads account for the PCIe limit.'
      }
    >
      <div className="plot-tools">
        <div className="fig-legend">
          <span className="fig-key orange">
            {ru ? 'Пересчёт' : 'Recompute'} <b>{time(result.recomputeMs)}</b>
          </span>
          <span className="fig-key dashed">
            {ru ? 'Чтение' : 'Restore'} <b>{time(result.restoreMs)}</b>
          </span>
        </div>
        <span className="fig-label">
          {fmt(result.effGBps)} {ru ? 'ГБ/с' : 'GB/s'} · {fmt(result.kvGiB, 3)} {ru ? 'ГиБ' : 'GiB'}
        </span>
      </div>
      {!open && active === -1 && (
        <p className="fig-caption hardware-custom">
          {gpu.toUpperCase()} · {result.model.label.split(' (')[0]} ·{' '}
          {ru ? result.tier.labelRu : result.tier.labelEn}
        </p>
      )}
      <LatencyPlot
        locale={locale}
        steps={sizes}
        current={sizes.indexOf(size)}
        onSelect={(i) => setSize(sizes[i])}
        description={label}
        xTicks={[2, 16, 32, 64, 96, 128]}
        yTicks={ticks}
        crossover={crossover}
        traces={[
          { name: 'compute', color: 'orange', values: compute },
          { name: 'read', color: 'blue', values: restore, dashed: true },
        ]}
      />
      <div className="paired-inputs">
        <label>
          {ru ? 'Префикс' : 'Prefix'} <b>{size}K</b>
          <input type="range" min="2" max="128" step="2" value={size} onChange={(e) => setSize(+e.target.value)} />
        </label>
        <label>
          {ru ? 'Чтений на запись · R' : 'Reads per write · R'} <b>{reads}×</b>
          <input type="range" min="0" max="20" value={reads} onChange={(e) => setReads(+e.target.value)} />
        </label>
      </div>
      <div className="time-equation" aria-live="polite">
        <div>
          <small>
            {ru ? 'За' : 'Over'} {reads}×
          </small>
          <b>{time(reads * (result.recomputeMs - result.restoreMs))}</b>
        </div>
        <span>−</span>
        <div>
          <small>{ru ? 'Запись' : 'Write'}</small>
          <b>{time(result.writeMs)}</b>
        </div>
        <span>=</span>
        <div>
          <small>{ru ? 'Экономия' : 'Net saved'}</small>
          <b style={{ color: net > 0 ? 'var(--color-hit)' : 'var(--color-drift)' }}>{time(net)}</b>
        </div>
      </div>
    </FigureStage>
  );
}

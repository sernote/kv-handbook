import { useState } from 'react';
import type { Locale } from '@/i18n';
import { calcHonestRoi, type HonestRoiOpts } from '@/lib/phase3-simulators-math';
import FigureStage, { Choices, Settings } from '@/components/figures/FigureStage';
import CostBars from '@/components/charts/CostBars';

const agent: HonestRoiOpts = {
  inputTokens: 8000,
  outputTokens: 1500,
  cacheablePrefixPct: 90,
  priceInPer1M: 3,
  priceOutPer1M: 15,
  writeMult: 1.25,
  readMult: 0.1,
  readsPerWrite: 10,
  monthlyReqsK: 500,
};
const presets = {
  agent,
  churn: { ...agent, outputTokens: 1000, writeMult: 2, readsPerWrite: 1 },
  support: {
    ...agent,
    inputTokens: 6000,
    outputTokens: 300,
    cacheablePrefixPct: 85,
    priceInPer1M: 2,
    priceOutPer1M: 8,
    writeMult: 1,
    readsPerWrite: 25,
    monthlyReqsK: 1000,
  },
};

export default function HonestRoiCalculator({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [values, setValues] = useState<HonestRoiOpts>(agent);
  const [rates, setRates] = useState(false);
  const selected = Object.keys(presets).find((k) => presets[k as keyof typeof presets] === values);
  const roi = calcHonestRoi(values);
  const { writeMult, readMult, priceInPer1M, priceOutPer1M, monthlyReqsK } = values;
  const fmt = (n: number) => n.toLocaleString(locale);
  const pct = (n: number) =>
    n.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  const price = (n: number, digits = 0) =>
    '$' + n.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const loss = roi.monthlyDeltaUsd < -1e-8;
  const even = Math.abs(roi.monthlyDeltaUsd) < 1e-8;
  const noPrefix = values.cacheablePrefixPct === 0;
  const controls: [keyof HonestRoiOpts, string, number, number, number][] = [
    ['inputTokens', ru ? 'Токены на входе' : 'Input tokens', 1000, 32000, 1000],
    ['outputTokens', ru ? 'Токены ответа' : 'Output tokens', 100, 4000, 100],
    ['cacheablePrefixPct', ru ? 'Общий префикс' : 'Shared prefix', 0, 100, 5],
    ['readsPerWrite', ru ? 'Чтений на запись · R' : 'Reads per write · R', 0, 30, 1],
  ];
  const costs = [
    [ru ? 'Обычный вход' : 'Regular input', roi.ordinaryInputTokens, roi.ordinaryInputCost, 'orange'],
    [ru ? 'Запись' : 'Write', roi.writtenInputTokens, roi.writtenInputCost, 'purple'],
    [ru ? 'Чтение' : 'Read', roi.readInputTokens, roi.readInputCost, 'blue'],
    [ru ? 'Ответ' : 'Output', values.outputTokens, roi.outputCost, 'neutral'],
  ] as const;
  const narrative = noPrefix
    ? ru
      ? 'Общего префикса нет. Расходы в обоих вариантах совпадают.'
      : 'With no shared prefix, both bills match.'
    : loss
      ? ru
        ? `При R = ${values.readsPerWrite} скидка за чтения не покрывает наценку за запись. Порог окупаемости — R = ${roi.nMinReads}.`
        : `At R = ${values.readsPerWrite}, read discounts do not cover the write premium. Break-even takes at least ${roi.nMinReads} reads per write.`
      : even
        ? ru
          ? 'Скидка за чтение и надбавка за запись уравновешивают друг друга.'
          : 'Read discounts and the write premium cancel out.'
        : ru
          ? `За месяц счёт снизится с ${price(roi.monthlyUncachedUsd)} до ${price(roi.monthlyCachedUsd)}. Даже если бы весь ввод стал бесплатным, экономия не превысила бы ${pct(roi.maxPossibleSavingsPct)}.`
          : `The monthly bill falls from ${price(roi.monthlyUncachedUsd)} to ${price(roi.monthlyCachedUsd)}. Even free input could save at most ${pct(roi.maxPossibleSavingsPct)}.`;
  return (
    <FigureStage
      locale={locale}
      id="sim-roi"
      title={ru ? 'Сколько сэкономит кэш на всём счёте?' : 'How much of the total bill can caching save?'}
      tabs={
        <Choices
          value={selected ?? 'custom'}
          label={ru ? 'Сценарий' : 'Scenario'}
          items={[
            ['agent', ru ? 'Агент' : 'Agent'],
            ['churn', ru ? 'Дорогая запись · 1 ч' : 'Costly write · 1h'],
            ['support', ru ? 'Поддержка' : 'Support'],
          ]}
          onSelect={(v) => setValues(presets[v as keyof typeof presets])}
        />
      }
      settingsToggle={
        <Settings open={rates} onClick={() => setRates(!rates)}>
          {ru ? 'Тариф' : 'Rates'} · {price(priceInPer1M)} / {price(priceOutPer1M)}
        </Settings>
      }
      settingsDrawer={
        rates && (
          <div className="lab-options roi-rates">
            <label>
              {ru ? 'Вход / ответ за 1 млн' : 'Input / output per 1M'}
              <select
                value={priceInPer1M}
                onChange={(e) => {
                  const p = Number(e.target.value);
                  setValues({ ...values, priceInPer1M: p, priceOutPer1M: p === 3 ? 15 : 8 });
                }}
              >
                <option value={3}>$3 / $15</option>
                <option value={2}>$2 / $8</option>
              </select>
            </label>
            <label>
              {ru ? 'Запись' : 'Write'}
              <select
                value={writeMult}
                onChange={(e) => setValues({ ...values, writeMult: Number(e.target.value) })}
              >
                {[1, 1.25, 2, 2.5].map((n) => (
                  <option value={n} key={n}>
                    {fmt(n)}×
                  </option>
                ))}
              </select>
            </label>
            <label>
              {ru ? 'Чтение' : 'Read'}
              <select
                value={readMult}
                onChange={(e) => setValues({ ...values, readMult: Number(e.target.value) })}
              >
                {[0.025, 0.05, 0.1, 0.25, 0.5].map((n) => (
                  <option value={n} key={n}>
                    {fmt(n)}×
                  </option>
                ))}
              </select>
            </label>
            <label>
              {ru ? 'Запросов в месяц' : 'Monthly requests'}
              <select
                value={monthlyReqsK}
                onChange={(e) => setValues({ ...values, monthlyReqsK: Number(e.target.value) })}
              >
                {[100, 500, 1000, 2000].map((n) => (
                  <option value={n} key={n}>
                    {fmt(n * 1000)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )
      }
      narrative={narrative}
      caption={
        ru
          ? 'Средняя стоимость запроса за один цикл из записи и R чтений. Доля входа из кэша равна доле общего префикса × R / (1 + R). Порог окупаемости — число чтений, при котором расходы уже не превышают исходные.'
          : 'Average request cost over a cycle of one write and R reads. Cached input share equals the shared fraction × R / (1 + R). Break-even means the cost no longer exceeds the uncached price.'
      }
    >
      <CostBars
        locale={locale}
        ordinary={roi.uncachedInputCost}
        input={roi.ordinaryInputCost}
        read={roi.readInputCost}
        write={roi.writtenInputCost}
        output={roi.outputCost}
        digits={4}
      />
      <div className="fig-legend bill-key">
        <span className="fig-key neutral">{ru ? 'Ответ' : 'Output'}</span>
        <span className="fig-key orange">{ru ? 'Обычный вход' : 'Regular input'}</span>
        <span className="fig-key purple">
          {ru ? 'Запись' : 'Write'} {fmt(writeMult)}×
        </span>
        <span className="fig-key">
          {ru ? 'Чтение' : 'Read'} {fmt(readMult)}×
        </span>
      </div>
      <div className="paired-inputs roi-sliders">
        {controls.map(([key, label, min, max, step]) => (
          <label key={key}>
            {label}
            <b>
              {fmt(values[key])}
              {key === 'cacheablePrefixPct' && '%'}
            </b>
            <input
              type="range"
              aria-label={label}
              min={min}
              max={max}
              step={step}
              value={values[key]}
              onChange={(e) => setValues({ ...values, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <dl className="fig-stats">
        <div>
          <dt>
            {loss ? (ru ? 'Доплата в месяц' : 'Monthly premium') : ru ? 'Экономия в месяц' : 'Monthly savings'}
          </dt>
          <dd data-over={loss}>{price(Math.abs(roi.monthlyDeltaUsd))}</dd>
        </div>
        <div>
          <dt>{ru ? 'Из кэша на входе' : 'Cached input'}</dt>
          <dd>{pct(roi.observedReadSharePct)}</dd>
        </div>
        <div>
          <dt>{ru ? 'Ответ в новом счёте' : 'Output in new bill'}</dt>
          <dd>{pct(roi.outputShareAfterCachePct)}</dd>
        </div>
        <div>
          <dt>{ru ? 'Окупаемость · R' : 'Break-even · R'}</dt>
          <dd>{noPrefix ? '—' : roi.nMinReads}</dd>
        </div>
      </dl>
      <details className="lab-details roi-ledger">
        <summary>
          {ru ? 'Из чего складывается счёт' : 'Show cost breakdown'} · {fmt(monthlyReqsK * 1000)}{' '}
          {ru ? 'запросов в месяц' : 'requests per month'}
        </summary>
        <table className="bench-table">
          <thead>
            <tr>
              <th>{ru ? 'С кэшем' : 'With cache'}</th>
              <th>{ru ? 'Токены' : 'Tokens'}</th>
              <th>{ru ? 'Цена' : 'Cost'}</th>
            </tr>
          </thead>
          <tbody>
            {costs.map(([label, n, cost, color]) => (
              <tr key={label}>
                <th scope="row">
                  <span className={'fig-key ' + color}>{label}</span>
                </th>
                <td>{fmt(Math.round(n))}</td>
                <td>{price(cost, 5)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </FigureStage>
  );
}

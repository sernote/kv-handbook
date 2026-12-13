import type { Locale } from '@/i18n';

interface Props {
  locale: Locale;
  ordinary: number;
  output: number;
  input: number;
  write?: number;
  read: number;
  digits?: number;
}

/** Keep output fixed at the origin. Both prices share a scale, including when writes make caching cost more. */
export default function CostBars({ locale, ordinary, input, read, write = 0, output, digits }: Props) {
  const ru = locale === 'ru';
  const total = ordinary + output;
  const cached = output + input + write + read;
  const largest = Math.max(total, cached);
  const fmt = (cost: number) =>
    '$' + cost.toLocaleString(locale, { minimumFractionDigits: digits ?? 2, maximumFractionDigits: digits ?? 5 });
  const change = total ? (100 * (cached - total)) / total : 0;
  const rounded = Math.round(Math.abs(change) * 10) / 10;
  const colors = ['neutral', 'orange', 'purple', 'blue'];
  const rows = [
    [ru ? 'Без кэша' : 'Without cache', total, [output, ordinary, 0, 0]],
    [ru ? 'С кэшем' : 'With cache', cached, [output, input, write, read]],
  ] as const;
  return (
    <div className="bill">
      <div className="bill-chart">
        {rows.map(([label, value, amounts]) => (
          <div key={label} className="bill-row">
            <div>
              <span>{label}</span>
              <strong>{fmt(value)}</strong>
            </div>
            <div className="cost-track" aria-hidden="true">
              {amounts.map((cost, idx) => (
                <span
                  key={idx}
                  style={{
                    width: (largest ? (100 * cost) / largest : 0) + '%',
                    background: `var(--${colors[idx]})`,
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <output className="bill-result">
        <strong data-over={rounded > 0 && change > 0}>
          {rounded === 0 ? '' : change < 0 ? '−' : '+'}
          {rounded.toLocaleString(locale, { minimumFractionDigits: digits ? 1 : 0 })}%
        </strong>
        {ru ? 'к цене без кэша' : 'vs uncached price'}
      </output>
    </div>
  );
}

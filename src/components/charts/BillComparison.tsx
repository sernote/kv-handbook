import CostBars from './CostBars';
import { useState } from 'react';
import type { Locale } from '@/i18n';
import FigureStage, { Choices } from '@/components/figures/FigureStage';

export default function BillComparison({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [tokens, setTokens] = useState(1000);
  // The bars and their legend both take dollars per request.
  const ordinary = (4000 * 2) / 1e6;
  const input = (400 * 2) / 1e6;
  const read = (3600 * 0.2) / 1e6;
  const output = (tokens * 10) / 1e6;
  const total = output + ordinary;
  const cached = output + input + read;
  const saved = total - cached;
  const usd = (value: number) =>
    '$' + value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 5 });
  return (
    <FigureStage
      id="fig-bill"
      locale={locale}
      label={ru ? 'Расчёт на один запрос' : 'Per-request cost'}
      title={ru ? 'Что дают 90% попаданий в кэш?' : 'How much does a 90% hit rate save?'}
      settingsToggle={
        <Choices
          label={ru ? 'Длина ответа' : 'Output length'}
          value={tokens}
          onSelect={setTokens}
          items={[1000, 2500].map((n) => [n, n.toLocaleString(locale) + (ru ? ' на выходе' : ' output tokens')])}
        />
      }
      narrative={
        ru
          ? `Кэш сэкономил ${usd(saved)}. Чем длиннее ответ, тем меньше доля этой экономии в общем счёте.`
          : `The cache saves ${usd(saved)}. As the response grows, those savings cover a smaller share of the bill.`
      }
      caption={
        ru
          ? '4 000 токенов на входе. Обычный ввод стоит $2, чтение из кэша $0,20, вывод $10 за миллион токенов. Без наценки за запись.'
          : '4,000 input tokens. Per million tokens, regular input costs $2, cache reads $0.20 and output $10. No write premium.'
      }
    >
      <CostBars locale={locale} ordinary={ordinary} input={input} read={read} output={output} />
      <div className="fig-legend bill-key">
        <span className="fig-key neutral">
          {ru ? 'Ответ' : 'Output'} {usd(output)}
        </span>
        <span className="fig-key orange">
          {ru ? 'Ввод' : 'Input'} {usd(ordinary)} → {usd(input)}
        </span>
        <span className="fig-key">
          {ru ? 'Чтение' : 'Cache read'} {usd(read)}
        </span>
      </div>
    </FigureStage>
  );
}

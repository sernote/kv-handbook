import { useState } from 'react';
import { ArrowDown } from 'lucide-react';
import type { Locale } from '@/i18n';
import FigureStage from './FigureStage';

const positions = [1, 2, 3, 4, 5, 6];
const cached = 4;

export default function CausalMask({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [query, select] = useState(5);
  const visible = (q: number) =>
    ru
      ? `Q${q} видит ${q === 1 ? 'только первую позицию' : 'позиции 1–' + q}`
      : `Q${q} sees ${q === 1 ? 'position 1 only' : 'positions 1–' + q}`;
  return (
    <FigureStage
      id="fig-mask"
      locale={locale}
      label={ru ? 'Причинная маска' : 'Causal mask'}
      title={ru ? 'Какие токены видит каждая позиция?' : 'Which tokens can each position see?'}
      caption={
        ru
          ? 'Выберите строку Q. Квадрат означает, что позиция доступна для внимания. Вес внимания здесь не показан.'
          : 'Select a Q row. A solid cell means attention is allowed. The diagram does not encode attention weights.'
      }
      narrative={
        query <= cached
          ? ru
            ? 'Токены 5 и 6 находятся правее этой строки. Они не могут изменить вычисленные ранее K и V.'
            : 'Tokens 5 and 6 are in the future for this row. They cannot change the keys and values already computed.'
          : ru
            ? 'Новая позиция читает все четыре старые пары K и V из памяти. Пересчитывать их не нужно.'
            : 'The new position reads all four cached K and V pairs from memory, skipping their recomputation.'
      }
    >
      <div className="causal">
        <div className="causal-map" role="group" aria-label={ru ? 'Позиция запроса Q' : 'Query position Q'}>
          <div aria-hidden="true">
            <span />
            {positions.map((p) => (
              <span key={p}>K{p}</span>
            ))}
          </div>
          {positions.map((q) => (
            <button
              type="button"
              key={q}
              aria-pressed={q === query}
              aria-label={visible(q)}
              onClick={() => select(q)}
            >
              <span>Q{q}</span>
              {positions.map((k) => (
                <i key={k} className={k > q ? 'masked' : k > cached ? 'fresh' : ''} />
              ))}
            </button>
          ))}
        </div>
        <div className="causal-read">
          <strong aria-live="polite">{visible(query)}</strong>
          <div className="kv-pairs" aria-hidden="true">
            {positions.map((k) => (
              <div key={k} className={k > query ? 'masked' : k > cached ? 'fresh' : ''}>
                <span>K{k}</span>
                <span>V{k}</span>
              </div>
            ))}
          </div>
          <ArrowDown size={20} />
          <span>
            {ru ? 'Результат внимания для' : 'Attention output for'} Q{query}
          </span>
          <div className="fig-legend">
            <span className="fig-key">{ru ? 'В кэше' : 'Cached'}</span>
            <span className="fig-key orange">{ru ? 'Новые' : 'New'}</span>
            <span className="fig-key masked">{ru ? 'Скрыты' : 'Masked'}</span>
          </div>
        </div>
      </div>
    </FigureStage>
  );
}

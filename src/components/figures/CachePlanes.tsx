import { useState } from 'react';
import { Cloud, CopyCheck, Cpu, HardDrive, ScanSearch } from 'lucide-react';
import type { Locale } from '@/i18n';
import FigureStage from './FigureStage';

const planes = [
  {
    id: 'gateway_response',
    Icon: CopyCheck,
    ru: [
      'Точный запрос',
      'Шлюз нашёл готовый ответ по точному ключу. Считайте долю запросов, которые шлюз обслужил сам. Счётчиков генерации для них нет.',
    ],
    en: [
      'Exact request',
      'The gateway found a response by its exact key. Count the requests it served directly. These hits have no model generation counters.',
    ],
  },
  {
    id: 'semantic_response',
    Icon: ScanSearch,
    ru: [
      'Похожий вопрос',
      'Кэш вернул ответ на похожий вопрос. Помимо доли попаданий проверяйте, как часто старый ответ не подходит новому запросу.',
    ],
    en: [
      'Similar meaning',
      'A similarity search returned an answer to a related question. Alongside the hit rate, check how often that answer is wrong for the new request.',
    ],
  },
  {
    id: 'provider_prompt',
    Icon: Cloud,
    ru: [
      'Префикс API',
      'Провайдер повторно использовал часть входа и сгенерировал ответ. Долю прочитанных токенов ищите в usage с учётом формата API.',
    ],
    en: [
      'API prefix',
      'The provider reused some input and generated an answer. Check the read fraction in usage using the counting rules for that API.',
    ],
  },
  {
    id: 'engine_kv',
    Icon: Cpu,
    ru: [
      'KV на GPU',
      'Движок нашёл готовые блоки на GPU и пропустил часть prefill. Проверьте, сколько токенов он взял из кэша и когда пришёл первый токен ответа.',
    ],
    en: [
      'KV on GPU',
      'The engine found matching blocks on the GPU and skipped some prefill. Check how many tokens it reused and when the first output token arrived.',
    ],
  },
  {
    id: 'external_kv',
    Icon: HardDrive,
    ru: [
      'Внешний KV',
      'Блоки нашлись вне GPU. Сравните время их поиска и переноса с пересчётом. Само попадание ещё не означает, что ответ придёт быстрее.',
    ],
    en: [
      'External KV',
      'The blocks were found outside GPU memory. Compare lookup and transfer time with recomputation. A hit alone does not guarantee a faster reply.',
    ],
  },
] as const;

// Identical sheets represent a replay. A second ink shows fresh output on the generation path.
function Reply({ fresh }: { fresh: boolean }) {
  return (
    <svg
      className="reply-sheets"
      viewBox="0 0 100 80"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(${8 + 22 * i} ${4 + 14 * i})`}>
          <path d="M0 1H43L56 14V56H0Z" fill="var(--bg-surface)" />
          <path d="M43 1V14H56" fill="var(--tint)" />
          <rect x="8" y="10" width="20" height="5" fill="currentColor" stroke="none" />
          <path d="M8 24H48M8 31H48" />
          <path
            d={fresh && i ? 'M8 38H38M8 45H45' : 'M8 38H48M8 45H23'}
            stroke={fresh && i ? 'var(--orange)' : 'currentColor'}
          />
        </g>
      ))}
    </svg>
  );
}

export default function CachePlanes({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [active, select] = useState(3);
  const picked = planes[active];
  return (
    <FigureStage
      id="fig-planes"
      locale={locale}
      title={ru ? 'Где кэш заменяет генерацию ответа?' : 'Which cache hits skip generation?'}
      narrative={
        <div aria-live="polite">
          <b className="plane-id">{picked.id}</b> {picked[locale][1]}
        </div>
      }
      caption={
        ru
          ? 'Выберите слой. Вверху кэш возвращает готовый ответ, внизу помогает обработать вход. При одном вызове могут сработать несколько слоёв, поэтому их показатели нельзя складывать.'
          : 'Select a layer. The upper routes replay an answer. The lower ones reuse input work. A single call can touch multiple layers, so their hit rates do not add up.'
      }
    >
      <div className="plane-map">
        <div className="fig-label plane-label">
          <span>{ru ? 'Где сработал кэш' : 'Where the hit occurs'}</span>
          <span>{ru ? 'Что получаем' : 'What comes back'}</span>
        </div>
        {[false, true].map((fresh) => {
          const start = fresh ? 2 : 0;
          const group = fresh ? planes.slice(2) : planes.slice(0, 2);
          const height = group.length * 64;
          // Draw the selected line last so the muted paths cannot mask the shared endpoint.
          const paths = group
            .map((_, i) => i)
            .sort((a, b) => Number(a + start === active) - Number(b + start === active));
          const center = height / 2;
          return (
            <div className="plane-group" key={start} data-on={fresh === active >= 2}>
              <div className="plane-switches">
                {group.map(({ Icon, id, ...fields }, i) => (
                  <button
                    type="button"
                    key={id}
                    aria-pressed={start + i === active}
                    onClick={() => select(i + start)}
                  >
                    <Icon size={21} />
                    <span>{fields[locale][0]}</span>
                    <small>{id}</small>
                  </button>
                ))}
              </div>
              <svg
                className="plane-links"
                viewBox={`0 0 154 ${height}`}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {paths.map((i) => (
                  <path
                    key={i}
                    data-on={active === i + start}
                    d={`M0 ${32 + i * 64} H42 C83 ${32 + i * 64} 69 ${center} 112 ${center} H146`}
                  />
                ))}
                <path className="plane-arrow" d={`M138 ${center - 6}l10 6-10 6`} />
              </svg>
              <div className="plane-result">
                <Reply fresh={fresh} />
                <div>
                  <b>{fresh ? (ru ? 'Новый ответ' : 'New response') : ru ? 'Готовый ответ' : 'Stored response'}</b>
                  <span>
                    {fresh
                      ? ru
                        ? 'Модель генерирует текст'
                        : 'The model generates text'
                      : ru
                        ? 'Без генерации'
                        : 'No generation'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </FigureStage>
  );
}

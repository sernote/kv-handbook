import { useState } from 'react';
import { ArrowRight, ArrowUpRight, Cloud } from 'lucide-react';
import type { Locale } from '@/i18n';
import FigureStage, { Choices } from '@/components/figures/FigureStage';
import Hardware from '@/components/figures/Hardware';

type Variant = 'A' | 'B';
type Slug = 'timestamp-in-prompt' | 'agent-session-affinity' | 'agent-api-cache' | 'api-vs-gpu-day';
type Metric = [string, string, string, string, 'hit' | 'drift' | 'neutral'];
interface Comparison {
  title: string;
  labels: [string, string];
  notes: [string, string];
  metrics: Metric[];
}

// Rounded scenario outputs. Show share changes in percentage points and amounts in their native units.
function cases(locale: Locale): Record<Slug, Comparison> {
  const ru = locale === 'ru';
  const cached = ru ? 'Вход из кэша' : 'Cached input';
  const success = ru ? 'Успешные запросы' : 'Success rate';
  const peak = ru ? 'Пик нагрузки' : 'Peak load';
  const cost = ru ? 'Расходы в час' : 'Cost per hour';
  const pts = ru ? ' п. п.' : ' pp';
  const stable = ru ? 'Стабильный префикс' : 'Stable prefix';
  return {
    'timestamp-in-prompt': {
      title: ru ? 'Что меняет время в начале промпта?' : 'What happens when the prompt starts with the time?',
      labels: [stable, ru ? 'Время в начале' : 'Timestamp first'],
      notes: ru
        ? [
            'У запросов общее начало. В модели пул отдаёт 70% входных токенов из кэша.',
            'Первое отличие теперь в начале. Пул заново обрабатывает всю инструкцию и подходит к пределу загрузки. Почасовой тариф остаётся прежним.',
          ]
        : [
            'The requests share a prefix. In this model, the pool serves 70% of input tokens from cache.',
            'The first difference moves to the front. The pool processes the whole instruction again and approaches capacity. Its hourly price stays flat.',
          ],
      metrics: [
        [cached, '70%', '0%', '−70' + pts, 'drift'],
        ['TTFT p95', ru ? '0,28 с' : '0.28 s', ru ? '2,57 с' : '2.57 s', ru ? '+2,29 с' : '+2.29 s', 'drift'],
        [peak, '54%', '97%', '+43' + pts, 'drift'],
        [cost, '$15', '$15', '$0', 'neutral'],
      ],
    },
    'agent-session-affinity': {
      title: ru ? 'Куда отправить шесть ходов одного агента?' : 'Where should six turns of one agent run?',
      labels: ['Round-robin', 'Session affinity'],
      notes: ru
        ? [
            'Узел LLM-1 снова получает запрос агента только на четвёртом ходу. В его локальном кэше нет двух промежуточных шагов.',
            'На каждом ходу агент возвращается на LLM-1. В этом сценарии доля входа из кэша растёт с 62% до 86%, а p95 до первого токена снижается на 80%.',
          ]
        : [
            'LLM-1 only sees the agent again on turn four. Its local cache lacks the two intervening steps.',
            'Each turn returns to LLM-1. In this workload, cached input rises from 62% to 86% and p95 time to first token drops by 80%.',
          ],
      metrics: [
        [cached, '62%', '86%', '+24' + pts, 'hit'],
        ['TTFT p95', '1×', ru ? '0,2×' : '0.2×', '−80%', 'hit'],
        [peak, '100%', '69%', '−31' + pts, 'hit'],
        [success, '61%', '100%', '+39' + pts, 'hit'],
      ],
    },
    'agent-api-cache': {
      title: ru
        ? 'Во сколько обходится смена заголовка на каждом ходу?'
        : 'What does a changing header cost per hour?',
      labels: [stable, ru ? 'Новый заголовок' : 'Changing header'],
      notes: ru
        ? [
            'История растёт в конце. В модели внешний API читает из кэша 88% входных токенов за шесть ходов.',
            'Заголовок меняется перед общей частью. Доля входа из кэша падает до 1%. Запросы по-прежнему успешны, а счёт за час вырастает на 218%.',
          ]
        : [
            'History grows at the end. Across six turns, the modeled API reads 88% of input tokens from cache.',
            'The header changes before the shared prefix. Only 1% of input comes from cache. Requests still succeed, while the hourly bill rises by 218%.',
          ],
      metrics: [
        [cached, '88%', '1%', '−87' + pts, 'drift'],
        [cost, '$255', '$811', '+$556', 'drift'],
        ['TTFT p95', ru ? '10,7 с' : '10.7 s', ru ? '13,0 с' : '13.0 s', ru ? '+2,3 с' : '+2.3 s', 'drift'],
        [success, '100%', '100%', '0' + pts, 'neutral'],
      ],
    },
    'api-vs-gpu-day': {
      title: ru ? 'Что дешевле за сутки — API или своя GPU?' : 'Which costs less over a day, API or GPU?',
      labels: [ru ? 'Внешний API' : 'External API', ru ? 'Своя GPU 24/7' : 'Dedicated GPU 24/7'],
      notes: ru
        ? [
            'Ночью запросов меньше. При оплате за токены вместе с трафиком снижаются и расходы. Средняя стоимость часа за сутки — $3,22.',
            'Своя GPU сокращает p95 до первого токена на 70%, но генерирует медленнее: p95 полного ответа выше на 69%. При средней загрузке 18% она обходится на 55% дороже API: простой тоже оплачивается.',
          ]
        : [
            'Traffic falls at night. Token-based charges follow demand, averaging $3.22 per hour across the day.',
            'The dedicated GPU cuts p95 time to first token by 70% but decodes more slowly, so p95 end-to-end latency is 69% higher. At 18% average utilization it costs 55% more than the API because idle hours are billed too.',
          ],
      metrics: [
        [ru ? 'В среднем за час' : 'Average per hour', ru ? '$3,22' : '$3.22', ru ? '$5,00' : '$5.00', ru ? '+$1,78' : '+$1.78', 'drift'],
        ['TTFT p95', ru ? '0,79 с' : '0.79 s', ru ? '0,24 с' : '0.24 s', ru ? '−0,55 с' : '−0.55 s', 'hit'],
        [ru ? 'Полный ответ p95' : 'End-to-end p95', ru ? '8,8 с' : '8.8 s', ru ? '14,8 с' : '14.8 s', ru ? '+6,0 с' : '+6.0 s', 'drift'],
        [ru ? 'Загрузка GPU' : 'GPU utilization', '—', '18%', '—', 'neutral'],
      ],
    },
  };
}

function Placement({ sticky, ru }: { sticky: boolean; ru: boolean }) {
  const row = (turn: number) => (sticky ? 0 : turn % 3);
  const turns = [0, 1, 2, 3, 4, 5];
  return (
    <div
      className="placement"
      role="img"
      aria-label={
        sticky
          ? ru
            ? 'Все шесть ходов на LLM-1'
            : 'All six turns on LLM-1'
          : ru
            ? 'По очереди на LLM-1, 2, 3 и ещё раз по кругу'
            : 'LLM-1, 2, 3, then back to 1, 2, 3'
      }
    >
      <span className="fig-label">{ru ? 'Ход' : 'Turn'}</span>
      <div className="place-x">
        {turns.map((i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <div className="place-y">
        {[1, 2, 3].map((i) => (
          <span key={i}>LLM-{i}</span>
        ))}
      </div>
      <div className="place-steps">
        <svg viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <path
              key={i}
              d={'M0 ' + (50 + 100 * i) + 'h600'}
              stroke="var(--border-strong)"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <polyline
            key={Number(sticky)}
            pathLength="1"
            points={turns.map((i) => [50 + i * 100, 50 + row(i) * 100].join(',')).join(' ')}
            fill="none"
            stroke="var(--blue)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {turns.map((i) => (
          <i key={i} style={{ gridRow: row(i) + 1, gridColumn: i + 1 }}>
            {i + 1}
          </i>
        ))}
      </div>
    </div>
  );
}

function Example({ slug, alt, ru }: { slug: Slug; alt: boolean; ru: boolean }) {
  if (slug === 'agent-session-affinity') return <Placement sticky={alt} ru={ru} />;
  if (slug === 'api-vs-gpu-day')
    return (
      <div className="day-cost">
        <div>
          {alt ? <Hardware device="gpu" /> : <Cloud size={58} strokeWidth={1.2} />}
          <b>{alt ? 'GPU' : 'API'}</b>
        </div>
        <div className="day-math">
          <span>
            {alt ? '$5' : ru ? '$3,22' : '$3.22'} × 24 {ru ? 'ч' : 'h'}
          </span>
          <strong>{alt ? '$120' : '≈ $77'}</strong>
          <div className="cost-track">
            <span style={{ width: alt ? '100%' : '64.4%', background: alt ? 'var(--orange)' : 'var(--blue)' }} />
          </div>
          <span className="fig-caption">
            {alt
              ? ru
                ? 'Фиксированная ставка, включая простой'
                : 'Flat rate, idle hours included'
              : ru
                ? 'Оплата за токены; $3,22 — среднее за час'
                : 'Billed per token; $3.22 is the hourly average'}
          </span>
        </div>
      </div>
    );
  const api = slug === 'agent-api-cache';
  const pct = api ? (alt ? 1 : 88) : alt ? 0 : 70;
  return (
    <div className="case-prefix">
      {api ? (
        <div className="case-calls">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} data-change={alt}>
              {i + 1}
            </span>
          ))}
          <ArrowRight size={18} />
          <b>API</b>
        </div>
      ) : (
        <div className="case-prompts">
          {[0, 1].map((i) => (
            <div key={i}>
              <b>#{i + 1}</b>
              <span className={alt ? 'case-change' : 'case-same'}>
                {alt ? '12:0' + i : ru ? 'Инструкция' : 'Instruction'}
              </span>
              <span className={alt ? 'case-lost' : 'case-change'}>
                {alt ? (ru ? 'Инструкция' : 'Instruction') : '12:0' + i}
              </span>
              <span>
                {ru ? 'Вопрос' : 'Query'} {i + 1}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="case-rate">
        <div>
          <span>
            {api ? (ru ? 'Из кэша за 6 ходов' : 'Cached over 6 turns') : ru ? 'Из кэша в пуле' : 'Cached in pool'}
          </span>
          <b>{pct}%</b>
        </div>
        <div className="cost-track">
          <span style={{ width: pct + '%', background: 'var(--blue)' }} />
        </div>
      </div>
    </div>
  );
}

export default function DrylayEmbed({ locale, slug }: { locale: Locale; slug: Slug }) {
  const ru = locale === 'ru';
  const [variant, setVariant] = useState<Variant>('A');
  const spec = cases(locale)[slug];
  const alt = variant === 'B';
  return (
    <FigureStage
      id={`drylay-${slug}`}
      locale={locale}
      title={spec.title}
      label={ru ? 'Сценарий Drylay' : 'Drylay scenario'}
      tabs={
        <Choices<Variant>
          value={variant}
          onSelect={setVariant}
          label={ru ? 'Вариант' : 'Variant'}
          items={[
            ['A', 'A · ' + spec.labels[0]],
            ['B', 'B · ' + spec.labels[1]],
          ]}
        />
      }
      narrative={spec.notes[alt ? 1 : 0]}
      caption={
        <>
          {ru ? 'Расчётный пример.' : 'Modeled example.'}{' '}
          <a
            target="_blank"
            rel="noopener noreferrer"
            href={`https://drylay.tech/?case=${encodeURIComponent(slug)}&lang=${locale}`}
          >
            {ru ? 'Изменить нагрузку и топологию в Drylay' : 'Adjust traffic and topology in Drylay'}
            <ArrowUpRight size={14} style={{ display: 'inline' }} />
          </a>
        </>
      }
    >
      <div className="case-body">
        <Example ru={ru} slug={slug} alt={alt} />
        <table className="case-metrics">
          <thead>
            <tr>
              <th scope="col">{ru ? 'Метрика' : 'Metric'}</th>
              <th scope="col" data-selected={!alt}>
                A
              </th>
              <th scope="col" data-selected={alt}>
                B
              </th>
              <th scope="col" title={ru ? 'Изменение от A к B' : 'Change from A to B'}>
                A → B
              </th>
            </tr>
          </thead>
          <tbody>
            {spec.metrics.map(([title, a, b, delta, tone]) => (
              <tr key={title}>
                <th scope="row">{title}</th>
                <td data-selected={!alt}>{a}</td>
                <td data-selected={alt}>{b}</td>
                <td data-tone={tone}>{delta}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </FigureStage>
  );
}

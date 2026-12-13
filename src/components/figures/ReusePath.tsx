import { useState } from 'react';
import { ArrowRight, ArrowDown } from 'lucide-react';
import type { Locale } from '@/i18n';
import FigureStage, { Choices } from './FigureStage';

type Path = 'step' | 'prefix' | 'answer';
const words = ['S₁', 'S₂', 'S₃', 'S₄', 'A₁', 'A₂'];

export default function ReusePath({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [path, setPath] = useState<Path>('prefix');
  const decode = path === 'step';
  const answer = path === 'answer';
  const n = decode ? 6 : answer ? 0 : 4;
  const input = decode ? [...words, 'x₁'] : answer ? words : [...words.slice(0, 4), 'B₁', 'B₂'];
  const output = decode ? 'x₂' : answer ? 'x₁' : 'y₁';
  const notes = ru
    ? {
        step: 'В том же запросе модель читает шесть готовых пар KV. Ей нужно обработать только что полученный x₁, чтобы предсказать x₂.',
        prefix:
          'Запрос B начинается так же, как A. Движок берёт KV для четырёх общих токенов S, считает B₁ и B₂ и генерирует новый ответ.',
        answer:
          'Шлюз узнал точную копию запроса A и вернул сохранённый ответ. Запрос до модели не дошёл, поэтому счётчиков чтения KV у неё нет.',
      }
    : {
        step: 'The model reads six existing KV pairs within the same request. It only needs to process the new x₁ token to predict x₂.',
        prefix:
          'Request B starts just like A. The engine reuses KV for the four shared S tokens, processes B₁ and B₂, then generates a new reply.',
        answer:
          'The gateway recognizes an exact copy of A and returns the stored reply. No model call means no KV read counters for this request.',
      };
  const first = ru ? 'Вход A' : 'Input A';
  const second = decode
    ? ru
      ? 'Следующий шаг A'
      : 'Next step of A'
    : answer
      ? ru
        ? 'Повтор A'
        : 'Replay A'
      : ru
        ? 'Вход B'
        : 'Input B';
  const token = ru ? 'Ответ' : 'Output';
  return (
    <FigureStage
      locale={locale}
      id="fig-reuse"
      title={ru ? 'Что именно берём из кэша?' : 'What exactly do we reuse?'}
      tabs={
        <Choices<Path>
          label={ru ? 'Механизм' : 'Mechanism'}
          value={path}
          onSelect={setPath}
          items={[
            ['step', ru ? 'Шаг генерации' : 'Decode step'],
            ['prefix', ru ? 'Общий префикс' : 'Shared prefix'],
            ['answer', ru ? 'Готовый ответ' : 'Cached response'],
          ]}
        />
      }
      narrative={notes[path]}
      caption={
        ru
          ? 'Условный пример для одного слоя. Один квадрат — один токен. S обозначает общую инструкцию, A и B — разные вопросы. Для простоты кэш доступен без округления по блокам, а в примере шлюза ответ состоит из одного токена.'
          : 'One layer, one tile per token. S is the shared instruction. A and B are different questions. This example assumes no block rounding and a one-token reply in the gateway case.'
      }
    >
      <div className="reuse-path" data-path={path}>
        <div className="reuse-tags">
          <span>{first} · prefill</span>
          <span>{token}</span>
        </div>
        <div className="reuse-line">
          {words.map((w, i) => (
            <span key={w} data-kept={i < n}>
              {w}
            </span>
          ))}
          <ArrowRight size={18} />
          <span data-kept={answer}>x₁</span>
        </div>
        <div className="reuse-bridge" aria-hidden="true">
          {words.map((w, i) => (
            <div key={w}>{i < n && <ArrowDown size={17} />}</div>
          ))}
          {decode && (
            <svg viewBox="0 0 120 40" preserveAspectRatio="none">
              <path
                d="M100 1C100 26 20 14 20 37m-6-7 6 7 6-7"
                stroke="currentColor"
                strokeWidth="1.6"
                vectorEffect="non-scaling-stroke"
                fill="none"
              />
            </svg>
          )}
          {answer && (
            <div className="answer-path">
              <ArrowDown size={17} />
            </div>
          )}
        </div>
        <div className="reuse-line now">
          {input.map((w, i) => (
            <span data-kept={i < n} key={w}>
              {w}
            </span>
          ))}
          <ArrowRight size={18} />
          <span data-kept={answer}>{output}</span>
        </div>
        <div className="reuse-tags">
          <span>
            {second} · {decode ? 'decode' : answer ? (ru ? 'шлюз' : 'gateway') : 'prefill'}
          </span>
          <span>{token}</span>
        </div>
      </div>
      <div className="fig-legend">
        <span className="fig-key">
          {answer ? (ru ? 'Готовый ответ' : 'Stored reply') : ru ? 'Готовые KV' : 'Cached KV'}
        </span>
        {!answer && <span className="fig-key orange">{ru ? 'Новые вычисления' : 'New computation'}</span>}
      </div>
    </FigureStage>
  );
}

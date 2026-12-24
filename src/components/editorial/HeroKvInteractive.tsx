import { useState } from 'react';
import { layers, Plate, Token } from './CachePlate';
import { usePlayback } from '@/components/figures/ScrubControls';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import type { Locale } from '@/i18n';

const scenes = [
  {
    ru: [
      'Попадание в кэш',
      'Из 32 токенов 24 уже в кэше. Движок берёт три готовых блока и считает только последние восемь токенов.',
    ],
    en: [
      'A prefix hit',
      '24 of 32 tokens are cached. The engine reuses three blocks and computes only the final eight tokens.',
    ],
  },
  {
    ru: [
      'Граница блока',
      'Совпали 29 токенов, но подходят лишь полные блоки. В B3 пять заштрихованных токенов считаем заново вместе с тремя новыми.',
    ],
    en: [
      'Block boundaries',
      '29 tokens match. Only full blocks of eight qualify, so B3 recomputes five matching tokens (striped) along with three new ones.',
    ],
  },
  {
    ru: [
      'Цепочка хэшей',
      'Хэш каждого блока зависит от его токенов и хэша предыдущего блока. Чтобы взять B2, нужно совпадение от начала B0 до конца B2.',
    ],
    en: [
      'Chained hashes',
      'Each block depends on its tokens and the previous hash. Reusing B2 requires a match from the start of B0 through the end of B2.',
    ],
  },
  {
    ru: [
      'Изменился один токен',
      'Метка времени Δt в\u00a0B1 меняет его хэш и\u00a0всю цепочку дальше. Подошёл только B0. Теперь нужно обработать 24 токена вместо восьми.',
    ],
    en: [
      'One token changes',
      'A timestamp Δt in B1 changes its hash and every hash that follows. Only B0 matches. The engine now processes 24 tokens instead of eight.',
    ],
  },
  {
    ru: [
      'Выгрузка из памяти GPU',
      'Движок перенёс B0–B2 в оперативную память. Повторный запрос сэкономит время, если вернуть KV на GPU быстрее, чем пересчитать.',
    ],
    en: [
      'Offloading from the GPU',
      'The engine moved B0–B2 to host memory. Reuse saves time if fetching the blocks back to the GPU beats recomputing them.',
    ],
  },
];

function CacheDrawing({ scene, ru }: { scene: number; ru: boolean }) {
  const drift = scene === 3;
  const hash = scene === 2;
  const offload = scene === 4;
  const [left, right] = [
    offload
      ? ['DRAM', 'B0 – B2']
      : hash
        ? ['H₀ → H₂', 'B0 – B2']
        : [ru ? 'Из кэша' : 'Reused', drift ? (ru ? '8 токенов' : '8 tokens') : ru ? '24 токена' : '24 tokens'],
    offload
      ? ['GPU', 'B3']
      : hash
        ? ['H₃', 'B3']
        : ['Prefill', drift ? (ru ? '24 токена' : '24 tokens') : ru ? '8 токенов' : '8 tokens'],
  ];
  return (
    <div
      className="cache-drawing"
      role="img"
      aria-label={`${left.join(' · ')}. ${right.join(' · ')}. ${scenes[scene][ru ? 'ru' : 'en'][1]}`}
    >
      <svg viewBox="0 0 600 410" fill="none" aria-hidden="true">
        <defs>
          <pattern id="cover-grid" width="60" height="27.55" patternUnits="userSpaceOnUse">
            <path d="M0 0 60 27.55M0 27.55 60 0" stroke="var(--draft)" strokeWidth="1" />
          </pattern>
          <radialGradient id="cover-fade">
            <stop offset=".48" stopColor="white" />
            <stop offset="1" />
          </radialGradient>
          <mask id="cover-grid-mask">
            <rect width="600" height="410" fill="url(#cover-fade)" />
          </mask>
          <pattern id="cover-stripes" width="4" height="4" patternUnits="userSpaceOnUse">
            <path d="m-1 1 2-2M0 4 4 0M3 5l2-2" stroke="var(--bg-page)" strokeWidth="1.4" />
          </pattern>
          <pattern id="cover-match-stripes" width="7" height="7" patternUnits="userSpaceOnUse">
            <path d="m-1 1 2-2M0 7 7 0M6 8l2-2" stroke="#1a37b0" strokeWidth="2.1" opacity=".82" />
          </pattern>
          <Token />
        </defs>
        <rect
          width="600"
          height="410"
          mask="url(#cover-grid-mask)"
          fill="url(#cover-grid)"
          className="blueprint-grid"
        />
        <g stroke="var(--draft)" strokeWidth=".95">
          <path d="M22 260 333 403M185 407 499 263M355 30l214 98M74 110 304 4" />
          <path d="M71 284 161 70M267 396 357 173M406 326 495 99" strokeDasharray="4 4" />
          <path d="M48 273h10m-5-5v10m372-87h10m-5-5v10M118 90h10m-5-5v10m330 190h10m-5-5v10" />
        </g>
        <path d="m60 301 209 96 149-68-209-96Z" fill="var(--accent)" opacity=".075" />
        {layers.map((_, i) => (
          <Plate key={i} block={i} scene={scene} />
        ))}
        <g className="leader-line reuse" stroke="var(--accent)" strokeWidth="1.3" fill="var(--bg-page)">
          <path d={drift ? 'M16 185h36l40 101' : 'M16 185h53l58 40'} fill="none" />
          <circle cx={drift ? 92 : 127} cy={drift ? 286 : 225} r="4" />
        </g>
        <g className="leader-line prefill" stroke="var(--color-write)" strokeWidth="1.3" fill="var(--bg-page)">
          <path d="M442 98 499 70h82" fill="none" />
          <circle cx="442" cy="98" r="4" />
        </g>
        {(hash || offload) && (
          <g fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            {(offload ? [0] : [0, 1, 2]).map((i) => (
              <g key={i} transform={`translate(${411 + 30 * i} ${315 - 60 * i})`}>
                <path
                  d={
                    offload
                      ? 'M0 5C126 5 156-161 100-199l-12-7m2 12-2-12 12-1'
                      : i === 2
                        ? 'M0 0q42-14 31-65m-5 10 5-10 9 7'
                        : 'M0 0q39-8 31-38m-5 10 5-10 9 7'
                  }
                />
              </g>
            ))}
          </g>
        )}
      </svg>
      <div className="leader reuse">
        <strong>{left[0]}</strong>
        {left[1]}
      </div>
      <div className="leader prefill">
        <strong>{right[0]}</strong>
        {right[1]}
      </div>
    </div>
  );
}

export default function HeroKvInteractive({ locale }: { locale: Locale }) {
  const ru = locale === 'ru';
  const [scene, setScene] = useState(0);
  const { stageRef, playing, toggle, pause } = usePlayback(() => setScene((i) => (i + 1) % scenes.length), 6500);
  const [title, description] = scenes[scene][locale];
  function select(step: number) {
    pause();
    setScene((step + scenes.length) % scenes.length);
  }
  function handleToggle() {
    if (!playing) setScene((i) => (i + 1) % scenes.length);
    toggle();
  }
  return (
    <figure ref={stageRef} className="cover-demo" aria-label={ru ? 'Как работает KV-кэш' : 'How a KV cache works'}>
      <CacheDrawing scene={scene} ru={ru} />
      <figcaption>
        <div className="scene-toolbar">
          <span className="scene-number">
            0{scene + 1} <span>/ 05</span>
          </span>
          <strong>{title}</strong>
          <div className="scene-buttons">
            <button onClick={() => select(scene - 1)} aria-label={ru ? 'Предыдущий шаг' : 'Previous step'}>
              <ArrowLeft size={17} />
            </button>
            <button
              onClick={handleToggle}
              aria-label={playing ? (ru ? 'Пауза' : 'Pause') : ru ? 'Воспроизвести' : 'Play'}
            >
              {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
            </button>
            <button onClick={() => select(scene + 1)} aria-label={ru ? 'Следующий шаг' : 'Next step'}>
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
        <p aria-live={playing ? 'off' : 'polite'}>{description}</p>
      </figcaption>
    </figure>
  );
}

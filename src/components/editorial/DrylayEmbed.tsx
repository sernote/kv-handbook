import { useEffect, useState } from 'react';
import type { Locale } from '@/i18n';
import FigureStage from '@/components/figures/FigureStage';

interface Props {
  locale: Locale;
  slug: string;
  titleEn: string;
  titleRu: string;
  summaryEn: string;
  summaryRu: string;
  height?: number;
}

type Variant = 'A' | 'B';

interface MetricRow {
  labelEn: string;
  labelRu: string;
  aEn: string;
  aRu: string;
  bEn: string;
  bRu: string;
  deltaEn: string;
  deltaRu: string;
  tone: 'hit' | 'drift' | 'neutral';
}

interface CaseSpec {
  labelAEn: string;
  labelARu: string;
  labelBEn: string;
  labelBRu: string;
  bIsBad: boolean;
  narrativeAEn: string;
  narrativeARu: string;
  narrativeBEn: string;
  narrativeBRu: string;
  metrics: MetricRow[];
}

const DRYLAY_CASES: Record<string, CaseSpec> = {
  'timestamp-in-prompt': {
    labelAEn: 'A: Stable prefix',
    labelARu: 'A: Стабильный префикс',
    labelBEn: 'B: Timestamp at start',
    labelBRu: 'B: Timestamp в начале',
    bIsBad: true,
    narrativeAEn: 'Variant A: static prefix keeps 70% cached across LLM-1..3 — TTFT\u00A0p95 stays at 0.28\u00A0s and peak pool load at 54%.',
    narrativeARu: 'Вариант A: статичный префикс держит 70% в кэше на LLM-1..3 — TTFT\u00A0p95 0,28\u00A0с при пике пула 54%.',
    narrativeBEn: 'Variant B: a timestamp at token #1 drops cache hits to 0%, pushes TTFT\u00A0p95 to 2.57\u00A0s (+819%), and saturates the pool at 97%.',
    narrativeBRu: 'Вариант B: timestamp в начале роняет кэш до 0%, поднимает TTFT\u00A0p95 до 2,57\u00A0с (+819%) и загоняет пул в 97%.',
    metrics: [
      { labelEn: 'Prompt from cache', labelRu: 'Промпт из кэша', aEn: '70%', aRu: '70%', bEn: '0%', bRu: '0%', deltaEn: '−100%', deltaRu: '−100%', tone: 'drift' },
      { labelEn: 'TTFT p95', labelRu: 'TTFT p95', aEn: '0.28 s', aRu: '0,28 с', bEn: '2.57 s', bRu: '2,57 с', deltaEn: '+819%', deltaRu: '+819%', tone: 'drift' },
      { labelEn: 'Peak pool load', labelRu: 'Пик пула', aEn: '54%', aRu: '54%', bEn: '97%', bRu: '97%', deltaEn: '+81%', deltaRu: '+81%', tone: 'drift' },
      { labelEn: '$ per hour', labelRu: '$ в час', aEn: '$15.00', aRu: '$15,00', bEn: '$15.00', bRu: '$15,00', deltaEn: '0%', deltaRu: '0%', tone: 'neutral' },
    ],
  },
  'agent-session-affinity': {
    labelAEn: 'A: Round-robin',
    labelARu: 'A: Round-robin',
    labelBEn: 'B: Session affinity',
    labelBRu: 'B: Session affinity',
    bIsBad: false,
    narrativeAEn: 'Variant A: round-robin scatters 6 agent turns across 3 nodes — peak load hits 100% and success drops to 61%.',
    narrativeARu: 'Вариант A: round-robin раскидывает 6 ходов агента по 3 узлам — пул упирается в 100%, успешность падает до 61%.',
    narrativeBEn: 'Variant B: pinning 6 steps to one warm node lifts cache hits to 86%, cuts TTFT\u00A0p95 by 80%, and restores 100% success.',
    narrativeBRu: 'Вариант B: удержание 6 ходов на одном узле поднимает кэш до 86%, режет TTFT\u00A0p95 на 80% и даёт 100% успешности.',
    metrics: [
      { labelEn: 'Prompt from cache', labelRu: 'Промпт из кэша', aEn: '62%', aRu: '62%', bEn: '86%', bRu: '86%', deltaEn: '+38%', deltaRu: '+38%', tone: 'hit' },
      { labelEn: 'TTFT p95', labelRu: 'TTFT p95', aEn: '1.00×', aRu: '1,00×', bEn: '0.20×', bRu: '0,20×', deltaEn: '−80%', deltaRu: '−80%', tone: 'hit' },
      { labelEn: 'Peak pool load', labelRu: 'Пик пула', aEn: '100%', aRu: '100%', bEn: '69%', bRu: '69%', deltaEn: '−31%', deltaRu: '−31%', tone: 'hit' },
      { labelEn: 'Success rate', labelRu: 'Успешных', aEn: '61%', aRu: '61%', bEn: '100%', bRu: '100%', deltaEn: '+63%', deltaRu: '+63%', tone: 'hit' },
    ],
  },
  'agent-api-cache': {
    labelAEn: 'A: Stable prefix',
    labelARu: 'A: Стабильный префикс',
    labelBEn: 'B: Dynamic prefix',
    labelBRu: 'B: Динамический префикс',
    bIsBad: true,
    narrativeAEn: 'Variant A: stable prefix across the 6-step agent keeps 88% of input cached on the external API — $255/hr.',
    narrativeARu: 'Вариант A: стабильный префикс на 6 шагах агента держит 88% входа в кэше внешнего API — $255/ч.',
    narrativeBEn: 'Variant B: a dynamic header busts cache to 1%, tripling API spend ($255 → $811/hr) and pushing TTFT\u00A0p95 to 13.0\u00A0s.',
    narrativeBRu: 'Вариант B: динамический заголовок роняет кэш до 1%, утраивая счёт ($255 → $811/ч) и поднимая TTFT\u00A0p95 до 13,0\u00A0с.',
    metrics: [
      { labelEn: 'Prompt from cache', labelRu: 'Промпт из кэша', aEn: '88%', aRu: '88%', bEn: '1%', bRu: '1%', deltaEn: '−99%', deltaRu: '−99%', tone: 'drift' },
      { labelEn: '$ per hour', labelRu: '$ в час', aEn: '$255', aRu: '$255', bEn: '$811', bRu: '$811', deltaEn: '+218%', deltaRu: '+218%', tone: 'drift' },
      { labelEn: 'TTFT p95', labelRu: 'TTFT p95', aEn: '10.7 s', aRu: '10,7 с', bEn: '13.0 s', bRu: '13,0 с', deltaEn: '+22%', deltaRu: '+22%', tone: 'drift' },
      { labelEn: 'Success rate', labelRu: 'Успешных', aEn: '100%', aRu: '100%', bEn: '100%', bRu: '100%', deltaEn: '0%', deltaRu: '0%', tone: 'neutral' },
    ],
  },
  'api-vs-gpu-day': {
    labelAEn: 'A: External API',
    labelARu: 'A: Внешний API',
    labelBEn: 'B: Owned 24/7 GPU',
    labelBRu: 'B: Своя 24/7 GPU',
    bIsBad: true,
    narrativeAEn: 'Variant A: elastic pay-per-token API scales down during 15% overnight traffic — averaging $3.22/hr.',
    narrativeARu: 'Вариант A: внешний API масштабируется вниз на 15% ночного трафика — средние расходы $3,22/ч.',
    narrativeBEn: 'Variant B: an owned GPU cuts TTFT\u00A0p95 by 70%, but overnight idle drags 24h utilization to 18% ($5.00/hr, +55%).',
    narrativeBRu: 'Вариант B: своя 24/7 GPU режет TTFT\u00A0p95 на 70%, но ночной простой роняет загрузку до 18% ($5,00/ч, +55%).',
    metrics: [
      { labelEn: '$ per hour (24h)', labelRu: '$ в час (24ч)', aEn: '$3.22', aRu: '$3,22', bEn: '$5.00', bRu: '$5,00', deltaEn: '+55%', deltaRu: '+55%', tone: 'drift' },
      { labelEn: 'TTFT p95', labelRu: 'TTFT p95', aEn: '1.00×', aRu: '1,00×', bEn: '0.30×', bRu: '0,30×', deltaEn: '−70%', deltaRu: '−70%', tone: 'hit' },
      { labelEn: 'GPU utilization', labelRu: 'Загрузка GPU', aEn: 'elastic', aRu: 'эластично', bEn: '18%', bRu: '18%', deltaEn: 'night idle', deltaRu: 'простой', tone: 'drift' },
    ],
  },
};

function KvMicroSlots({ x, y, filled, color }: { x: number; y: number; filled: number; color: string }) {
  return (
    <g>
      {Array.from({ length: 10 }, (_, i) => (
        <rect
          key={i}
          x={x + i * 9}
          y={y}
          width={7}
          height={7}
          rx={1.5}
          fill={i < filled ? color : 'var(--bg-subtle)'}
          stroke={i < filled ? 'none' : 'var(--border-subtle)'}
          strokeWidth="0.6"
        />
      ))}
    </g>
  );
}

function CaseTopologySvg({
  slug,
  variant,
  isRu,
  animate,
}: {
  slug: string;
  variant: Variant;
  isRu: boolean;
  animate: boolean;
}) {
  const isB = variant === 'B';

  if (slug === 'timestamp-in-prompt' || slug === 'agent-session-affinity') {
    const isAffinity = slug === 'agent-session-affinity';
    const isGood = isAffinity ? isB : !isB;
    const accent = isGood ? 'var(--color-hit)' : 'var(--color-drift)';
    const nodes = isAffinity
      ? [
          { id: 'Node-1', y: 14, active: true, filled: isB ? 9 : 4, sub: isB ? 'hit 86% · 6/6' : 'hit 62%' },
          { id: 'Node-2', y: 74, active: !isB, filled: isB ? 2 : 4, sub: isB ? 'standby' : 'cold miss' },
          { id: 'Node-3', y: 134, active: !isB, filled: isB ? 2 : 4, sub: isB ? 'standby' : 'cold miss' },
        ]
      : [
          { id: 'LLM-1', y: 14, active: true, filled: isB ? 1 : 7, sub: isB ? (isRu ? '0% hit · загр. 97%' : '0% hit · 97% load') : isRu ? '66% hit · загр. 54%' : '66% hit · 54% load' },
          { id: 'LLM-2', y: 74, active: true, filled: isB ? 1 : 7, sub: isB ? (isRu ? '0% hit · загр. 97%' : '0% hit · 97% load') : isRu ? '68% hit · загр. 54%' : '68% hit · 54% load' },
          { id: 'LLM-3', y: 134, active: true, filled: isB ? 1 : 7, sub: isB ? (isRu ? '0% hit · загр. 97%' : '0% hit · 97% load') : isRu ? '67% hit · загр. 54%' : '67% hit · 54% load' },
        ];

    return (
      <svg viewBox="0 0 440 196" className="w-full h-auto select-none" role="img" aria-label={slug}>
        {/* Left: Client / Agent */}
        <rect x={8} y={74} width={96} height={48} rx={7} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.2" />
        <text x={56} y={95} textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isAffinity ? (isRu ? 'Агент (6х)' : 'Agent (6x)') : isRu ? 'Команды' : 'Teams'}
        </text>
        <text x={56} y={110} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
          {isAffinity ? (isB ? 'sticky key' : 'no key') : '6.8 rps'}
        </text>

        {/* Middle: Router */}
        <line x1={104} y1={98} x2={150} y2={98} stroke={accent} strokeWidth="1.6" />
        <rect x={152} y={74} width={88} height={48} rx={7} fill="var(--bg-surface)" stroke={accent} strokeWidth="1.4" />
        <text x={196} y={95} textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isRu ? 'Роутер' : 'Router'}
        </text>
        <text x={196} y={110} textAnchor="middle" fill={accent} fontSize="8.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {isAffinity ? (isB ? 'affinity' : 'round-robin') : isB ? 'AP-1 drift' : 'prefix hit'}
        </text>

        {/* Fan-out paths & Nodes */}
        {nodes.map((n, i) => {
          const cy = n.y + 24;
          const d = `M 240 98 C 266 98, 268 ${cy}, 296 ${cy}`;
          const nodeAccent = n.active ? accent : 'var(--border-strong)';
          return (
            <g key={n.id} style={{ opacity: n.active ? 1 : 0.5, transition: 'opacity 250ms ease' }}>
              <path
                d={d}
                fill="none"
                stroke={nodeAccent}
                strokeWidth={n.active ? '1.7' : '1'}
                strokeDasharray={n.active ? undefined : '3 3'}
              />
              {animate && n.active && (
                <circle r={3.5} fill={accent}>
                  <animateMotion dur="1.6s" begin={`${i * 0.35}s`} repeatCount="indefinite" path={d} />
                  <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.15;0.85;1" dur="1.6s" begin={`${i * 0.35}s`} repeatCount="indefinite" />
                </circle>
              )}
              <rect x={298} y={n.y} width={134} height={48} rx={7} fill="var(--bg-surface)" stroke={nodeAccent} strokeWidth={n.active ? '1.5' : '1'} />
              <text x={310} y={n.y + 16} fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {n.id}
              </text>
              <text x={422} y={n.y + 16} textAnchor="end" fill={nodeAccent} fontSize="8.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                {n.sub}
              </text>
              <KvMicroSlots x={310} y={n.y + 28} filled={n.filled} color={nodeAccent} />
              {i === 0 && (
                <text x={422} y={n.y + 37} textAnchor="end" fill="var(--text-muted)" fontSize="7.5" fontFamily="JetBrains Mono, monospace">
                  KV
                </text>
              )}
            </g>
          );
        })}
      </svg>
    );
  }

  if (slug === 'agent-api-cache') {
    const accent = isB ? 'var(--color-drift)' : 'var(--color-hit)';
    const pathApi = 'M 260 94 C 282 94, 282 52, 304 52';
    const pathTools = 'M 260 102 C 282 102, 282 144, 304 144';
    return (
      <svg viewBox="0 0 440 196" className="w-full h-auto select-none" role="img" aria-label={slug}>
        <rect x={8} y={74} width={86} height={48} rx={7} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.2" />
        <text x={51} y={95} textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isRu ? 'Шлюз' : 'Gateway'}
        </text>
        <text x={51} y={110} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
          2.1 rps
        </text>

        <line x1={94} y1={98} x2={134} y2={98} stroke={accent} strokeWidth="1.6" />

        <rect x={136} y={70} width={124} height={56} rx={7} fill="var(--bg-surface)" stroke={accent} strokeWidth="1.5" />
        <text x={198} y={93} textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isRu ? 'Агент (6 ходов)' : 'Agent (6 steps)'}
        </text>
        <text x={198} y={111} textAnchor="middle" fill={accent} fontSize="8.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {isB ? (isRu ? 'сброс префикса' : 'prefix bust') : isRu ? 'стабильный кэш' : 'warm prefix'}
        </text>

        {/* To External API */}
        <path d={pathApi} fill="none" stroke={accent} strokeWidth="1.8" />
        {animate && (
          <circle r={3.6} fill={accent}>
            <animateMotion dur="1.45s" repeatCount="indefinite" path={pathApi} />
            <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.15;0.85;1" dur="1.45s" repeatCount="indefinite" />
          </circle>
        )}
        <rect x={306} y={20} width={126} height={64} rx={7} fill="var(--bg-surface)" stroke={accent} strokeWidth="1.6" />
        <text x={318} y={38} fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isRu ? 'Внешний API' : 'External API'}
        </text>
        <text x={422} y={38} textAnchor="end" fill={accent} fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isB ? '$811/h' : '$255/h'}
        </text>
        <KvMicroSlots x={318} y={48} filled={isB ? 1 : 9} color={accent} />
        <text x={318} y={73} fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
          {isB ? 'cached: 1%' : 'cached: 88%'}
        </text>

        {/* To Tools */}
        <path d={pathTools} fill="none" stroke="var(--border-strong)" strokeWidth="1.3" strokeDasharray="3 3" />
        <rect x={306} y={116} width={126} height={54} rx={7} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.1" />
        <text x={369} y={140} textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isRu ? 'Инструменты' : 'Tools / MCP'}
        </text>
        <text x={369} y={156} textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
          100% ok
        </text>
      </svg>
    );
  }

  // api-vs-gpu-day
  const accent = isB ? 'var(--color-drift)' : 'var(--color-hit)';
  const pathTop = 'M 218 98 C 248 98, 250 52, 286 52';
  const pathBot = 'M 218 98 C 248 98, 250 146, 286 146';
  const activePath = isB ? pathBot : pathTop;
  return (
    <svg viewBox="0 0 440 196" className="w-full h-auto select-none" role="img" aria-label={slug}>
      {/* Diurnal 24h Traffic Card */}
      <rect x={8} y={60} width={128} height={76} rx={7} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.2" />
      <text x={72} y={78} textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
        {isRu ? 'Трафик 24ч' : '24h Traffic'}
      </text>
      <path d="M 22 118 Q 52 84, 72 90 T 122 118" fill="none" stroke="var(--color-hit)" strokeWidth="1.8" />
      <text x={72} y={129} textAnchor="middle" fill="var(--text-muted)" fontSize="8" fontFamily="JetBrains Mono, monospace">
        {isRu ? 'день пик · ночь 15%' : 'day peak · 15% night'}
      </text>

      <line x1={136} y1={98} x2={162} y2={98} stroke="var(--border-strong)" strokeWidth="1.4" />
      <rect x={164} y={78} width={54} height={40} rx={6} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.2" />
      <text x={191} y={102} textAnchor="middle" fill="var(--text-primary)" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">
        GW
      </text>

      {/* Top: External API */}
      <path d={pathTop} fill="none" stroke={!isB ? 'var(--color-hit)' : 'var(--border-strong)'} strokeWidth={!isB ? '1.8' : '1.1'} strokeDasharray={isB ? '3 3' : undefined} />
      <g style={{ opacity: !isB ? 1 : 0.48, transition: 'opacity 250ms ease' }}>
        <rect x={288} y={20} width={144} height={60} rx={7} fill="var(--bg-surface)" stroke={!isB ? 'var(--color-hit)' : 'var(--border-strong)'} strokeWidth={!isB ? '1.6' : '1'} />
        <text x={300} y={40} fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isRu ? 'Внешний API' : 'External API'}
        </text>
        <text x={422} y={40} textAnchor="end" fill="var(--color-hit)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          $3.22/h
        </text>
        <text x={300} y={60} fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
          {isRu ? 'оплата за токены' : 'elastic pay-per-tok'}
        </text>
      </g>

      {/* Bottom: Owned 24/7 GPU */}
      <path d={pathBot} fill="none" stroke={isB ? 'var(--color-drift)' : 'var(--border-strong)'} strokeWidth={isB ? '1.8' : '1.1'} strokeDasharray={!isB ? '3 3' : undefined} />
      <g style={{ opacity: isB ? 1 : 0.48, transition: 'opacity 250ms ease' }}>
        <rect x={288} y={114} width={144} height={66} rx={7} fill="var(--bg-surface)" stroke={isB ? 'var(--color-drift)' : 'var(--border-strong)'} strokeWidth={isB ? '1.6' : '1'} />
        <text x={300} y={133} fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          {isRu ? 'Своя 24/7 GPU' : 'Owned 24/7 GPU'}
        </text>
        <text x={422} y={133} textAnchor="end" fill="var(--color-drift)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
          $5.00/h
        </text>
        <KvMicroSlots x={300} y={144} filled={2} color="var(--color-drift)" />
        <text x={300} y={168} fill="var(--text-muted)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
          {isRu ? 'загрузка: 18%' : 'avg util: 18%'}
        </text>
      </g>

      {animate && (
        <circle r={3.6} fill={accent}>
          <animateMotion dur="1.5s" repeatCount="indefinite" path={activePath} />
          <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.15;0.85;1" dur="1.5s" repeatCount="indefinite" />
        </circle>
      )}
    </svg>
  );
}

/**
 * Native editorial Drylay-inspired animated A/B showcase with direct CTA to the full interactive model on drylay.tech.
 */
export default function DrylayEmbed({
  locale,
  slug,
  titleEn,
  titleRu,
  summaryEn,
  summaryRu,
}: Props) {
  const isRu = locale === 'ru';
  const [variant, setVariant] = useState<Variant>('B');
  const [animate, setAnimate] = useState(true);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAnimate(false);
    }
  }, []);

  const spec = DRYLAY_CASES[slug];
  const editorHref = `https://drylay.tech/?case=${encodeURIComponent(slug)}&lang=${locale}`;

  const narrative = spec
    ? variant === 'A'
      ? isRu
        ? spec.narrativeARu
        : spec.narrativeAEn
      : isRu
        ? spec.narrativeBRu
        : spec.narrativeBEn
    : isRu
      ? summaryRu
      : summaryEn;

  return (
    <FigureStage
      id={`drylay-${slug}`}
      title={isRu ? titleRu : titleEn}
      tabs={
        spec ? (
          <div role="tablist" className="contents">
            {(['A', 'B'] as Variant[]).map((v) => {
              const active = variant === v;
              const isDangerTab = v === 'B' && spec.bIsBad;
              return (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setVariant(v)}
                  className={`cursor-pointer border-b-2 pb-2 font-sans text-xs transition ${
                    active
                      ? isDangerTab
                        ? 'border-[var(--color-drift)] font-semibold text-[var(--color-drift)]'
                        : 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {v === 'A' ? (isRu ? spec.labelARu : spec.labelAEn) : isRu ? spec.labelBRu : spec.labelBEn}
                </button>
              );
            })}
          </div>
        ) : undefined
      }
      narrative={narrative}
      caption={
        <>
          {isRu ? 'Источник модели: ' : 'Source model: '}
          <a
            href={editorHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--color-hit)]"
          >
            Drylay (drylay.tech)
          </a>
          {isRu
            ? ' — интерактивная настройка RPS, контекста и топологии.'
            : ' — interactive tuning of RPS, context length, and topology.'}
        </>
      }
    >
      <div className="grid items-center gap-6 pb-2 lg:grid-cols-[1.12fr_0.88fr]">
        {/* Left: Native Drylay-inspired animated topology */}
        <div>
          <CaseTopologySvg slug={slug} variant={variant} isRu={isRu} animate={animate} />
        </div>

        {/* Right: Lightweight Hairline A→B Grid + Flush Drylay CTA */}
        <div className="flex flex-col gap-3.5">
          {spec && (
            <div className="font-mono text-xs tabular-nums">
              <div className="grid grid-cols-[1fr_auto_auto_auto] items-baseline gap-x-4 border-b border-[var(--border-subtle)] pb-1.5 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>{isRu ? 'Метрика' : 'Metric'}</span>
                <span className={`text-right ${variant === 'A' ? 'font-semibold text-[var(--text-primary)]' : ''}`}>A</span>
                <span className={`text-right ${variant === 'B' ? 'font-semibold text-[var(--text-primary)]' : ''}`}>B</span>
                <span className="text-right">Δ</span>
              </div>
              {spec.metrics.map((m) => {
                const deltaColor =
                  m.tone === 'hit'
                    ? 'text-[var(--color-hit)]'
                    : m.tone === 'drift'
                      ? 'text-[var(--color-drift)]'
                      : 'text-[var(--text-muted)]';
                return (
                  <div
                    key={m.labelEn}
                    className="grid grid-cols-[1fr_auto_auto_auto] items-baseline gap-x-4 border-b border-[var(--border-subtle)]/55 py-2"
                  >
                    <span className="font-sans text-xs text-[var(--text-secondary)]">
                      {isRu ? m.labelRu : m.labelEn}
                    </span>
                    <span
                      className={`whitespace-nowrap text-right ${
                        variant === 'A' ? 'font-bold text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {isRu ? m.aRu : m.aEn}
                    </span>
                    <span
                      className={`whitespace-nowrap text-right ${
                        variant === 'B' ? 'font-bold text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {isRu ? m.bRu : m.bEn}
                    </span>
                    <span className={`whitespace-nowrap text-right font-semibold ${deltaColor}`}>
                      {isRu ? m.deltaRu : m.deltaEn}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <a
            href={editorHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-xs font-semibold text-[var(--text-primary)] no-underline transition hover:border-[var(--color-hit)] hover:text-[var(--color-hit)]"
          >
            {isRu ? 'Открыть полную модель в Drylay ↗' : 'Open full simulation in Drylay ↗'}
          </a>
        </div>
      </div>
    </FigureStage>
  );
}

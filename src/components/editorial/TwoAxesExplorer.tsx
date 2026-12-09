import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n';
import FigureStage from '@/components/figures/FigureStage';
import ScrubControls from '@/components/figures/ScrubControls';
import { useAutoPlayOnView } from '@/components/figures/useAutoPlayOnView';

interface Props {
  locale: Locale;
}

type StepId = 0 | 1 | 2;

export default function TwoAxesExplorer({ locale }: Props) {
  const isRu = locale === 'ru';
  const [step, setStep] = useState<StepId>(1); // Start on Axis 2 vertical prefix column!
  const [isPlaying, setIsPlaying] = useState(false);
  const stageRef = useRef<HTMLElement | null>(null);

  const { markUserInteracted } = useAutoPlayOnView(stageRef, {
    onAutoState: (shouldPlay) => setIsPlaying(shouldPlay),
  });

  useEffect(() => {
    if (!isPlaying) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setStep((prev) => (((prev + 1) % 3) as StepId));
    }, 2800);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const tabs: { id: StepId; label: string }[] = [
    { id: 0, label: isRu ? '1. Ось 1 · Внутри запроса (→)' : '1. Axis 1 · Within Request (→)' },
    { id: 1, label: isRu ? '2. Ось 2 · Между запросами (↓)' : '2. Axis 2 · Across Requests (↓)' },
    { id: 2, label: isRu ? '3. Пять плоскостей кэша' : '3. Five Cache Planes' },
  ];

  const narrative =
    step === 0
      ? isRu
        ? 'По горизонтали (Ось 1) один запрос проходит Prefill → KV-память (GQA/MLA/FP8) → Decode: эта ось определяет размер KV и полосу памяти.'
        : 'Horizontally (Axis 1), one request flows Prefill → KV memory (GQA/MLA/FP8) → Decode: this axis governs KV bytes and HBM bandwidth.'
      : step === 1
        ? isRu
          ? 'По вертикали (Ось 2) одинаковый префикс запросов 1–3 выстраивается в общую колонку: запросы 2 и 3 пропускают Prefill и считают только новый хвост.'
          : 'Vertically (Axis 2), identical prefixes across Requests 1–3 stack into one cached column: Requests 2 and 3 skip prefill and compute only their new suffix.'
        : isRu
          ? 'Граница пяти плоскостей проста: слева от Decode возвращаются KV-тензоры (генерация идёт), справа — готовый текст ответа (модель не вызывается).'
          : 'The 5-plane boundary is simple: left of Decode returns KV tensors (generation still runs); right of Decode returns a finished response (model is skipped).';

  const W = 760;
  const H = 286;

  return (
    <FigureStage
      id="fig-two-axes"
      stageRef={stageRef}
      title={
        isRu
          ? 'Как пересекаются KV-память внутри запроса и префикс-кэш между запросами?'
          : 'How do within-request KV memory and cross-request prefix reuse intersect?'
      }
      tabs={
        <>
          {tabs.map((t) => {
            const active = step === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  markUserInteracted();
                  setIsPlaying(false);
                  setStep(t.id);
                }}
                className={`cursor-pointer border-b-2 pb-2 font-sans text-xs font-medium transition ${
                  active
                    ? 'border-[var(--color-hit)] font-semibold text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </>
      }
      inspector={
        <>
          <span>
            {step === 0
              ? isRu
                ? 'Ось 1 → Части 1 и 3 (KV-арифметика, MLA/Hybrid, HBM → DRAM → NVMe)'
                : 'Axis 1 → Parts 1 & 3 (KV math, MLA/Hybrid, HBM → DRAM → NVMe)'
              : step === 1
                ? isRu
                  ? 'Ось 2 → Части 2, 4, 5, 6 (vLLM APC, Radix, роутеры, агенты)'
                  : 'Axis 2 → Parts 2, 4, 5, 6 (vLLM APC, Radix, routers, agents)'
                : isRu
                  ? 'Плоскости: engine_kv · external_kv · provider_prompt  ≠  gateway_response · semantic_response'
                  : 'Planes: engine_kv · external_kv · provider_prompt  ≠  gateway_response · semantic_response'}
          </span>
          <a
            href={step === 0 ? '#part-1' : step === 1 ? '#part-2' : '#part-5'}
            className="font-semibold text-[var(--color-hit)] hover:underline"
          >
            {step === 0
              ? isRu
                ? 'Перейти к Части 1 →'
                : 'Jump to Part 1 →'
              : step === 1
                ? isRu
                  ? 'Перейти к Части 2 →'
                  : 'Jump to Part 2 →'
                : isRu
                  ? 'Перейти к Части 5 →'
                  : 'Jump to Part 5 →'}
          </a>
        </>
      }
      narrative={narrative}
      controls={
        <ScrubControls
          value={step}
          min={0}
          max={2}
          onChange={(v) => {
            markUserInteracted();
            setIsPlaying(false);
            setStep(v as StepId);
          }}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            markUserInteracted();
            setIsPlaying((p) => !p);
          }}
          onStepPrev={() => {
            markUserInteracted();
            setIsPlaying(false);
            setStep(Math.max(0, step - 1) as StepId);
          }}
          onStepNext={() => {
            markUserInteracted();
            setIsPlaying(false);
            setStep(Math.min(2, step + 1) as StepId);
          }}
          unitLabel={`${step + 1} / 3`}
          locale={locale}
        />
      }
      caption={
        isRu
          ? 'Рисунок 0.1 — Двумерная партитура запросов: по горизонтали — жизнь KV внутри одного запроса, по вертикали — переиспользование общего префикса между запросами и разрез 5 плоскостей.'
          : 'Figure 0.1 — 2D request score: horizontally, KV lifecycle within one request; vertically, shared-prefix reuse across requests and the 5-plane telemetry cut.'
      }
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label="2D Coordinate Score of KV Memory vs Prefix Reuse"
      >
        <defs>
          <marker id="ta-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--text-muted)" />
          </marker>
          <marker id="ta-arrow-hit" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-hit)" />
          </marker>
        </defs>

        {/* Horizontal Axis 1 Header Arrow */}
        <line x1={96} y1={18} x2={730} y2={18} stroke={step === 0 ? 'var(--color-evict)' : 'var(--border-strong)'} strokeWidth="1.4" markerEnd="url(#ta-arrow-muted)" />
        <rect x={286} y={7} width={isRu ? 270 : 256} height={20} rx={10} fill="var(--bg-page)" />
        <text
          x={isRu ? 421 : 414}
          y={20.5}
          textAnchor="middle"
          fill={step === 0 ? 'var(--color-evict)' : 'var(--text-muted)'}
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          {isRu ? 'ОСЬ 1: ВНУТРИ ЗАПРОСА (PREFILL → DECODE)' : 'AXIS 1: WITHIN 1 REQUEST (PREFILL → DECODE)'}
        </text>

        {/* Vertical Axis 2 Header Arrow */}
        <line x1={22} y1={42} x2={22} y2={186} stroke={step === 1 ? 'var(--color-hit)' : 'var(--border-strong)'} strokeWidth="1.4" markerEnd={step === 1 ? 'url(#ta-arrow-hit)' : 'url(#ta-arrow-muted)'} />
        <text
          x={14}
          y={114}
          textAnchor="middle"
          fill={step === 1 ? 'var(--color-hit)' : 'var(--text-muted)'}
          fontSize="9.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
          transform="rotate(-90 14 114)"
        >
          {isRu ? 'ОСЬ 2: МЕЖДУ ЗАПРОСАМИ' : 'AXIS 2: ACROSS REQUESTS'}
        </text>

        {/* Vertical Highlight Column behind Shared Prefix when Step 1 is active */}
        {step === 1 && (
          <rect
            x={90}
            y={36}
            width={284}
            height={152}
            rx={8}
            fill="var(--color-hit-soft)"
            stroke="var(--color-hit)"
            strokeWidth="1.3"
            strokeDasharray="4 3"
          />
        )}

        {/* 3 Horizontal Request Strips (Req 1, Req 2, Req 3) */}
        {[0, 1, 2].map((rIdx) => {
          const y = 44 + rIdx * 48;
          const dimmed = step === 0 && rIdx > 0;
          const isWarm = rIdx > 0;

          return (
            <g key={rIdx} style={{ opacity: dimmed ? 0.22 : 1, transition: 'opacity 280ms ease' }}>
              <text x={82} y={y + 21} textAnchor="end" fill="var(--text-secondary)" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                Req {rIdx + 1}
              </text>

              {/* Shared Prefix Bar (x=96..368) */}
              <rect
                x={96}
                y={y}
                width={272}
                height={32}
                rx={5}
                fill={isWarm ? 'var(--color-hit)' : step === 0 ? 'var(--color-evict-soft)' : 'var(--bg-subtle)'}
                stroke={isWarm ? 'var(--color-hit)' : step === 0 ? 'var(--color-evict)' : 'var(--border-strong)'}
                strokeWidth="1.3"
                opacity={isWarm ? 0.88 : 1}
              />
              <text
                x={232}
                y={y + 20}
                textAnchor="middle"
                fill={isWarm ? 'var(--bg-page)' : 'var(--text-primary)'}
                fontSize="10.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                {isWarm
                  ? isRu
                    ? '✓ Общий префикс из KV-кэша'
                    : '✓ Shared Prefix (KV Cache HIT)'
                  : isRu
                    ? 'Prefill: System + Tools → запись KV'
                    : 'Prefill: System + Tools → write KV'}
              </text>

              {/* New User Suffix Bar (x=374..468) */}
              <rect
                x={374}
                y={y}
                width={94}
                height={32}
                rx={5}
                fill="var(--color-write-soft)"
                stroke="var(--color-write)"
                strokeWidth="1.3"
              />
              <text x={421} y={y + 20} textAnchor="middle" fill="var(--color-write)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {isRu ? `Хвост #${rIdx + 1}` : `Suffix #${rIdx + 1}`}
              </text>

              {/* Arrow to Decode */}
              <line x1={468} y1={y + 16} x2={494} y2={y + 16} stroke="var(--border-strong)" strokeWidth="1.3" markerEnd="url(#ta-arrow-muted)" />

              {/* Decode Generation Bar (x=498..738) */}
              <rect
                x={498}
                y={y}
                width={240}
                height={32}
                rx={5}
                fill="var(--bg-surface)"
                stroke="var(--border-strong)"
                strokeWidth="1.2"
              />
              <text x={618} y={y + 20} textAnchor="middle" fill="var(--text-secondary)" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {isRu ? 'Decode (генерация ответа, HBM)' : 'Decode (output generation, HBM)'}
              </text>
            </g>
          );
        })}

        {/* Vertical 5-Plane Cut Line right before Decode (x=482) */}
        <g style={{ opacity: step === 2 ? 1 : 0.3, transition: 'opacity 280ms ease' }}>
          <line x1={482} y1={34} x2={482} y2={276} stroke="var(--color-drift)" strokeWidth="1.8" strokeDasharray="4 3" />

          {/* Left of Cut: 3 KV/Prefix Planes */}
          <text x={96} y={210} fill="var(--color-hit)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? 'ВОЗВРАЩАЮТ KV (ДО DECODE)' : 'RETURNS KV TENSORS (BEFORE DECODE)'}
          </text>
          {[
            { label: 'engine_kv', sub: 'HBM · vLLM/SGLang', x: 96, w: 120 },
            { label: 'external_kv', sub: 'DRAM · NVMe', x: 222, w: 118 },
            { label: 'provider_prompt', sub: 'OpenAI · Claude', x: 346, w: 124 },
          ].map((p) => (
            <g key={p.label}>
              <rect x={p.x} y={218} width={p.w} height={48} rx={6} fill="var(--bg-surface)" stroke="var(--color-hit)" strokeWidth="1.3" />
              <text x={p.x + p.w / 2} y={238} textAnchor="middle" fill="var(--color-hit)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {p.label}
              </text>
              <text x={p.x + p.w / 2} y={254} textAnchor="middle" fill="var(--text-muted)" fontSize="8.8" fontFamily="IBM Plex Sans, sans-serif">
                {p.sub}
              </text>
            </g>
          ))}

          {/* Right of Cut: 2 Response Cache Planes */}
          <text x={498} y={210} fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {isRu ? 'ВОЗВРАЩАЮТ ОТВЕТ (БЕЗ МОДЕЛИ)' : 'RETURNS RESPONSE (SKIPS MODEL)'}
          </text>
          {[
            { label: 'gateway_response', sub: isRu ? 'Точный прокси' : 'Exact proxy', x: 498, w: 118 },
            { label: 'semantic_response', sub: isRu ? 'Эмбеддинги' : 'Embeddings', x: 622, w: 118 },
          ].map((p) => (
            <g key={p.label}>
              <rect x={p.x} y={218} width={p.w} height={48} rx={6} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.2" />
              <text x={p.x + p.w / 2} y={238} textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                {p.label}
              </text>
              <text x={p.x + p.w / 2} y={254} textAnchor="middle" fill="var(--text-muted)" fontSize="8.8" fontFamily="IBM Plex Sans, sans-serif">
                {p.sub}
              </text>
            </g>
          ))}
        </g>
      </svg>
    </FigureStage>
  );
}

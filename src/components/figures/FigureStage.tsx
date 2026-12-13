import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  ArrowRight,
  Check,
  FlaskConical,
  Link2,
  SlidersHorizontal,
  SquareStack,
  ChartNoAxesCombined,
  GitCompareArrows,
} from 'lucide-react';
import type { Locale } from '@/i18n';

interface FigureStageProps {
  locale: Locale;
  id?: string;
  label?: string;
  stageRef?: RefObject<HTMLElement | null>;
  title: string;
  tabs?: ReactNode;
  settingsToggle?: ReactNode;
  settingsDrawer?: ReactNode;
  children: ReactNode;
  narrative?: ReactNode;
  controls?: ReactNode;
  inspector?: ReactNode;
  caption?: ReactNode;
}

function FigureLink({ id, ru }: { id: string; ru: boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1750);
    return () => clearTimeout(timer);
  }, [copied]);
  const text = copied ? (ru ? 'Ссылка скопирована' : 'Link copied') : ru ? 'Скопировать ссылку' : 'Copy link';
  return (
    <a
      className="fig-link"
      aria-label={text}
      title={text}
      href={'#' + id}
      onClick={async (e) => {
        if (!navigator.clipboard || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        try {
          await navigator.clipboard.writeText(e.currentTarget.href);
          setCopied(true);
        } catch {
          window.location.hash = id;
        }
      }}
    >
      <span className="sr-only" role="status">
        {copied && text}
      </span>
      {copied ? <Check size={17} /> : <Link2 size={17} />}
    </a>
  );
}

export default function FigureStage({
  id,
  locale,
  label,
  stageRef,
  title,
  tabs,
  settingsToggle,
  settingsDrawer,
  children,
  narrative,
  controls,
  inspector,
  caption,
}: FigureStageProps) {
  const ru = locale === 'ru';
  const kind = id?.split('-')[0];
  const [Icon, tag] =
    kind === 'exp'
      ? ([FlaskConical, (ru ? 'Замер ' : 'Benchmark ') + id?.slice(4).toUpperCase()] as const)
      : kind === 'tool'
        ? ([SlidersHorizontal, ru ? 'Инструмент' : 'Tool'] as const)
        : kind === 'fig'
          ? ([SquareStack, ru ? 'Схема' : 'Diagram'] as const)
          : kind === 'drylay'
            ? ([GitCompareArrows, ru ? 'Сравнение' : 'Comparison'] as const)
            : ([ChartNoAxesCombined, ru ? 'Симулятор' : 'Simulator'] as const);
  return (
    <figure id={id} ref={stageRef} className="wide-breakout lab" aria-label={title}>
      <div className="lab-body">
        <div className="lab-header">
          <span>
            <Icon size={16} /> {label ?? tag}
          </span>
          {id && <FigureLink id={id} ru={ru} />}
        </div>
        <div className="lab-question">
          <h3>{title}</h3>
          {settingsToggle && <div className="lab-settings">{settingsToggle}</div>}
        </div>
        {tabs && <div className="lab-tabs">{tabs}</div>}
        {settingsDrawer && <div className="lab-drawer">{settingsDrawer}</div>}
        <div className="lab-plot">{children}</div>
        {inspector && <div className="lab-inspector">{inspector}</div>}
        {controls && <div className="lab-controls">{controls}</div>}
        {narrative && (
          <div className="lab-note">
            <ArrowRight size={18} />
            <div>{narrative}</div>
          </div>
        )}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

interface Options<T extends number | string> {
  label: string;
  value: T;
  items: ReadonlyArray<readonly [T, string]>;
  onSelect: (value: T) => void;
}

export function Choices<T extends number | string>({ label, value, items, onSelect }: Options<T>) {
  return (
    <div className="lab-choices" role="group" aria-label={label}>
      {items.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onSelect(key)}>
          {name}
        </button>
      ))}
    </div>
  );
}

export function Settings({
  children,
  open,
  onClick,
}: {
  children: ReactNode;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-expanded={open} onClick={onClick}>
      <SlidersHorizontal size={15} />
      {children}
    </button>
  );
}

// Width is measured after hydration. The initial chart also works as a static SVG.
export function usePlotWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

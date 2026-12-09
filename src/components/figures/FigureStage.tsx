import type { ReactNode, RefObject } from 'react';

interface FigureStageProps {
  id?: string;
  stageRef?: RefObject<HTMLElement | null>;
  title: string;
  tabs?: ReactNode;
  settingsToggle?: ReactNode;
  settingsDrawer?: ReactNode;
  children: ReactNode;
  narrative: ReactNode;
  controls?: ReactNode;
  inspector?: ReactNode;
  caption: ReactNode;
}

/**
 * Chrome-free 9/10 editorial figure container inspired by Hugging Face MoE Handbook & Distill.pub.
 * Zero outer rounded cards, zero dot-grid, zero uppercase kickers — separated cleanly by hairline dividers.
 */
export default function FigureStage({
  id,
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
  return (
    <figure id={id} ref={stageRef} className="wide-breakout my-10">
      <div className="border-y border-[var(--border-subtle)] py-6">
        {/* Header: Direct Question Title + Optional Progressive-Disclosure Settings Toggle */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <h3 className="!m-0 !border-0 !p-0 font-sans text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
            {title}
          </h3>
          {settingsToggle && <div className="shrink-0">{settingsToggle}</div>}
        </div>

        {/* MoE-Style Minimal Underline Tabs */}
        {tabs && (
          <div className="mt-3 flex items-center gap-x-4 gap-y-1 overflow-x-auto border-b border-[var(--border-subtle)] pb-0 text-xs whitespace-nowrap">
            {tabs}
          </div>
        )}

        {/* Optional Progressive-Disclosure Settings Strip */}
        {settingsDrawer && <div className="mt-3">{settingsDrawer}</div>}

        {/* Pure Open SVG / Visual Stage */}
        <div className="mt-4">{children}</div>

        {/* Optional 1-Line Technical Inspector (e.g. Selected Block Hex Chain) */}
        {inspector && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]/70 pt-2.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
            {inspector}
          </div>
        )}

        {/* Synced Single-Sentence Narrative directly beneath the Stage */}
        <p className="!mb-0 mt-4 text-center text-[15px] leading-snug text-[var(--text-primary)]">
          {narrative}
        </p>

        {/* Unified Play / Step / Scrub Bar */}
        {controls && <div className="mt-4">{controls}</div>}
      </div>

      {/* Concise Single-Line Caption */}
      <figcaption className="mt-2.5 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
        {caption}
      </figcaption>
    </figure>
  );
}

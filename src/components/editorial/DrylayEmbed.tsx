import { useEffect, useRef, useState } from 'react';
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

/**
 * Native Drylay (?embed=1) interactive system simulator embed with live Light/Dark theme sync
 * via postMessage ({ type: 'drylay:theme', theme }).
 */
export default function DrylayEmbed({
  locale,
  slug,
  titleEn,
  titleRu,
  summaryEn,
  summaryRu,
  height = 540,
}: Props) {
  const isRu = locale === 'ru';
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [initialTheme, setInitialTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const getTheme = (): 'light' | 'dark' =>
      document.documentElement.classList.contains('dark') ? 'dark' : 'light';

    setInitialTheme(getTheme());

    const postTheme = () => {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'drylay:theme', theme: getTheme() },
        'https://drylay.tech',
      );
    };

    const observer = new MutationObserver(postTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  const embedSrc = `https://drylay.tech/?lang=${locale}&case=${encodeURIComponent(slug)}&embed=1&theme=${initialTheme}&autorun=1`;
  const editorHref = `https://drylay.tech/?case=${encodeURIComponent(slug)}&lang=${locale}`;

  return (
    <FigureStage
      id={`drylay-${slug}`}
      title={isRu ? titleRu : titleEn}
      settingsToggle={
        <a
          href={editorHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--color-hit)] hover:text-[var(--color-hit)]"
        >
          {isRu ? 'Открыть в Drylay ↗' : 'Open in Drylay ↗'}
        </a>
      }
      narrative={isRu ? summaryRu : summaryEn}
      caption={
        <>
          {isRu ? 'Интерактивная симуляция системы · Сделано в ' : 'Interactive system simulation · Made with '}
          <a
            href={editorHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--color-hit)]"
          >
            Drylay (drylay.tech)
          </a>
        </>
      }
    >
      <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <iframe
          ref={iframeRef}
          src={embedSrc}
          title={isRu ? titleRu : titleEn}
          width="100%"
          height={height}
          loading="lazy"
          className="block w-full border-0"
          onLoad={() => {
            if (typeof document === 'undefined') return;
            const theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
            iframeRef.current?.contentWindow?.postMessage(
              { type: 'drylay:theme', theme },
              'https://drylay.tech',
            );
          }}
        />
      </div>
    </FigureStage>
  );
}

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
 * via postMessage ({ type: 'drylay:theme', theme }) and zero initial-theme double-load flicker.
 */
export default function DrylayEmbed({
  locale,
  slug,
  titleEn,
  titleRu,
  summaryEn,
  summaryRu,
  height = 630,
}: Props) {
  const isRu = locale === 'ru';
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [mountedTheme, setMountedTheme] = useState<'light' | 'dark' | null>(null);
  const [iframeHeight, setIframeHeight] = useState<number>(height);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const getTheme = (): 'light' | 'dark' =>
      document.documentElement.classList.contains('dark') ? 'dark' : 'light';

    setMountedTheme(getTheme());

    const postTheme = () => {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'drylay:theme', theme: getTheme() },
        'https://drylay.tech',
      );
    };

    const handleMessage = (ev: MessageEvent) => {
      if (ev.origin !== 'https://drylay.tech') return;
      if (ev.data?.type === 'drylay:resize' && typeof ev.data.height === 'number') {
        const next = Math.round(ev.data.height);
        if (next >= 400 && next <= 1200) {
          setIframeHeight(next);
        }
      }
    };

    const observer = new MutationObserver(postTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    window.addEventListener('message', handleMessage);
    return () => {
      observer.disconnect();
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  const embedSrc = mountedTheme
    ? `https://drylay.tech/?lang=${locale}&case=${encodeURIComponent(slug)}&embed=1&theme=${mountedTheme}&autorun=1`
    : null;
  const editorHref = `https://drylay.tech/?case=${encodeURIComponent(slug)}&lang=${locale}`;

  return (
    <FigureStage
      id={`drylay-${slug}`}
      title={isRu ? titleRu : titleEn}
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
      <div className="overflow-hidden rounded-xl">
        {embedSrc ? (
          <iframe
            ref={iframeRef}
            src={embedSrc}
            title={isRu ? titleRu : titleEn}
            width="100%"
            height={iframeHeight}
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
        ) : (
          <div
            style={{ height: iframeHeight }}
            className="w-full rounded-xl bg-[var(--bg-subtle)]/40"
            aria-hidden="true"
          />
        )}
      </div>
    </FigureStage>
  );
}

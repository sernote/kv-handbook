import { useEffect, useRef, type RefObject } from 'react';

interface AutoPlayOptions {
  /** Called whenever autoplay should start (true) or pause (false) due to viewport visibility. */
  onAutoState: (shouldPlay: boolean) => void;
  threshold?: number;
}

/**
 * Starts animation automatically when a figure scrolls into view (respecting prefers-reduced-motion),
 * pauses when scrolled out of view, and permanently yields control once the user interacts manually.
 */
export function useAutoPlayOnView(
  ref: RefObject<HTMLElement | null>,
  { onAutoState, threshold = 0.4 }: AutoPlayOptions,
) {
  const userTookControl = useRef(false);
  const cbRef = useRef(onAutoState);
  cbRef.current = onAutoState;

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (userTookControl.current) {
          if (!visible) cbRef.current(false);
          return;
        }
        cbRef.current(visible);
      },
      { threshold },
    );

    io.observe(el);
    return () => io.disconnect();
  }, [ref, threshold]);

  return {
    markUserInteracted: () => {
      userTookControl.current = true;
    },
  };
}

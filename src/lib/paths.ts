import type { Locale } from '@/i18n';

export function withBase(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base.slice(0, -1) : base;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (normalizedBase && (normalizedPath === normalizedBase || normalizedPath.startsWith(`${normalizedBase}/`))) {
    return normalizedPath;
  }
  return `${normalizedBase}${normalizedPath}`;
}

export function localeHome(locale: Locale): string {
  return withBase(`/${locale}/`);
}

export function chapterUrl(locale: Locale, slug: string): string {
  return withBase(`/${locale}/chapters/${slug}/`);
}

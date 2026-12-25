import type { Locale } from '@/i18n';
import rulesEnRaw from '@/data/synced/rules.en.json';
import rulesRuRaw from '@/data/synced/rules.ru.json';
import enOverridesRaw from '@/data/rules-en-overrides.json';

export interface HandbookRule {
  id: string;
  category: string;
  default_severity: string;
  summary: string;
  search: string;
  fix: string;
  avoid: string;
  validation: string;
}

const EN_DISPLAY_OVERRIDES = enOverridesRaw as Record<string, Partial<HandbookRule>>;

export function getHandbookRules(locale: Locale): HandbookRule[] {
  if (locale === 'ru') return rulesRuRaw.rules as HandbookRule[];
  return (rulesEnRaw.rules as HandbookRule[]).map((r) => {
    const patch = EN_DISPLAY_OVERRIDES[r.id];
    return patch ? { ...r, ...patch } : r;
  });
}

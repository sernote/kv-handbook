import { Search, X } from 'lucide-react';
import type { Locale } from '@/i18n';

interface SearchProps {
  locale: Locale;
  query: string;
  onInput: (q: string) => void;
  hint: string;
  count: number;
  total: number;
}

export function CatalogSearch({ locale, query, onInput, hint, count, total }: SearchProps) {
  return (
    <div className="catalog-search">
      <div>
        <Search size={17} />
        <input
          type="search"
          value={query}
          placeholder={hint}
          aria-label={hint}
          onChange={(e) => onInput(e.target.value)}
        />
        {query && (
          <button
            type="button"
            aria-label={locale === 'ru' ? 'Очистить поиск' : 'Clear search'}
            onClick={() => onInput('')}
          >
            <X size={16} />
          </button>
        )}
      </div>
      <span role="status">
        {count} / {total}
      </span>
    </div>
  );
}

export function NoMatches({ locale, reset }: { locale: Locale; reset: () => void }) {
  const ru = locale === 'ru';
  return (
    <div className="catalog-none">
      {ru ? 'По этим условиям ничего не найдено.' : 'No matches for these filters.'}
      <button type="button" onClick={reset}>
        {ru ? 'Сбросить фильтры' : 'Reset filters'}
      </button>
    </div>
  );
}

import { en } from './en';
import { ru } from './ru';

export type Locale = 'en' | 'ru';

export const dictionaries = { en, ru } as const;

export function t(locale: Locale) {
  return dictionaries[locale];
}

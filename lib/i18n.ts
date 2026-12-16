// Italiano e inglese. La chiave è il testo italiano; l'inglese sta in lib/en.ts. Logica pura, testata.
import { EN } from './en';

export type Lang = 'it' | 'en';
/** Solo testi che hanno la traduzione: se manca, il typecheck si ferma. */
export type Key = keyof typeof EN;
export type T = {
  (text: Key, vars?: Record<string, string | number>): string;
  /** Testi che arrivano dal database o da una fonte: senza traduzione restano com'erano. */
  any(text: string): string;
  lang: Lang;
};

const make = (lang: Lang): T => {
  const any = (text: string) => (lang === 'en' && (EN as Record<string, string>)[text]) || text;
  const t = (text: Key, vars: Record<string, string | number> = {}) => any(text).replace(/\{(\w+)\}/g, (all, k) => (k in vars ? String(vars[k]) : all));
  return Object.assign(t, { any, lang });
};
const ALL = { it: make('it'), en: make('en') };
export const translator = (lang: unknown): T => (lang === 'en' ? ALL.en : ALL.it);

/** La lingua scelta, se no quella del telefono: italiano se è la prima, inglese per tutte le altre. */
export function langOf(chosen: string | undefined, accept: string | null): Lang {
  if (chosen === 'it' || chosen === 'en') return chosen;
  return !accept || accept.startsWith('*') || /^it\b/i.test(accept.trim()) ? 'it' : 'en';
}

/** 3° oppure 3rd. */
export function ordinal(n: number, lang: Lang) {
  if (lang === 'it') return `${n}°`;
  const end: Record<string, string> = { one: 'st', two: 'nd', few: 'rd' };
  return n + (end[new Intl.PluralRules('en', { type: 'ordinal' }).select(n)] ?? 'th');
}

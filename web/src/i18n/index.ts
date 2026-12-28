import { useSyncExternalStore } from 'react';

export type Lang = 'en' | 'sr';
const KEY = 'bp.lang';
const listeners = new Set<() => void>();

/** Engleski je podrazumevan; izbor korisnika ostaje na uređaju. Bez pregledača (testovi) nema localStorage. */
let lang: Lang = globalThis.localStorage?.getItem(KEY) === 'sr' ? 'sr' : 'en';
export const getLang = (): Lang => lang;
export const locale = (): string => (lang === 'en' ? 'en-GB' : 'sr-Latn-RS');

/** Tekst na izabranom jeziku. Oba prevoda stoje jedan pored drugog, pa nijedan ne može da fali. */
export const t = <T,>(en: T, sr: T): T => (lang === 'en' ? en : sr);
/** Tekst koji engine šalje na srpskom, preveden funkcijom iz engineText.ts. */
export const fromEngine = (translate: (sr: string) => string, sr: string): string => (lang === 'en' ? translate(sr) : sr);

export function setLang(next: Lang): void {
  if (next === lang) return;
  lang = next;
  globalThis.localStorage?.setItem(KEY, next);
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useLang = (): Lang => useSyncExternalStore(subscribe, getLang);

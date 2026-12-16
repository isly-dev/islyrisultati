// In piedi: ogni gol elimina chi non può più prendere il risultato esatto. Logica pura, testata.
// Si ricalcola sempre dal punteggio attuale: se il VAR toglie un gol, chi era caduto si rialza.
import { hasScore, isFinished, isLocked, type MatchLite } from './engine';
import type { T } from './i18n';

type Score = { home: number; away: number };
export type Fate = 'void' | 'none' | 'waiting' | 'alive' | 'out' | 'exact';
const VOID = new Set(['POSTPONED', 'CANCELLED', 'SUSPENDED', 'AWARDED']);

/** Partita con i pronostici scoperti e non ancora finita. */
export const inPlay = (m: MatchLite, now = Date.now()) => isLocked(m, now) && !isFinished(m) && !VOID.has(m.status);
export const isVoid = (m: MatchLite) => VOID.has(m.status);

/** Punteggio di adesso: al fischio d'inizio, prima del primo aggiornamento, è 0–0. */
export const scoreNow = (m: MatchLite) => (hasScore(m) ? { home: m.home_score!, away: m.away_score! } : { home: 0, away: 0 });

/** void = rinviata, none = niente pronostico, waiting = da giocare. */
export function fate(m: MatchLite, p: Score | undefined, now = Date.now()): Fate {
  if (isVoid(m)) return 'void';
  if (!p) return 'none';
  if (!isLocked(m, now)) return 'waiting';
  const s = scoreNow(m);
  if (isFinished(m)) return hasScore(m) && p.home === s.home && p.away === s.away ? 'exact' : 'out';
  return p.home >= s.home && p.away >= s.away ? 'alive' : 'out';
}

/** Cosa deve succedere perché il tuo pronostico diventi esatto. */
export function needText(p: Score, s: Score, home: string, away: string, t: T) {
  const goals = (n: number, squadra: string) => t(n === 1 ? '1 gol {squadra}' : '{n} gol {squadra}', { n, squadra });
  const h = p.home - s.home, a = p.away - s.away;
  if (!h && !a) return t('È il tuo risultato. Adesso non deve segnare più nessuno.');
  const parts = [h ? goals(h, home) : '', a ? goals(a, away) : ''].filter(Boolean);
  return t(h + a === 1 ? 'Ti serve {gol}, poi basta così.' : 'Ti servono {gol}, poi basta così.', { gol: parts.join(t(' e ')) });
}

/** "Luca", "Luca e Gigi", "Luca, Gigi e altri 3" */
export function names(list: string[], t: T, max = 4) {
  const shown = list.length > max ? [...list.slice(0, max - 1), t('altri {n}', { n: list.length - max + 1 })] : list;
  return shown.length < 2 ? shown.join('') : `${shown.slice(0, -1).join(', ')}${t(' e ')}${shown.at(-1)}`;
}

export type Spot = { x: number; y: number; w: number }; // x in %, y e w in px su un campo largo 390

/** Chi è in piedi in campo, tu davanti e più grande; chi è fuori in panchina. */
export function stage(up: string[], out: string[], me: string | null) {
  const spots = new Map<string, Spot>();
  const rest = up.filter((id) => id !== me), meUp = !!me && up.includes(me);
  const perRow = rest.length <= 3 ? 3 : rest.length <= 8 ? 4 : rest.length <= 15 ? 5 : 6;
  const rows = Math.ceil(rest.length / perRow);
  const w = rows <= 1 ? 80 : Math.min(68, 350 / perRow - 14);
  const rowH = w * 0.9 + 32;
  let y = 14;
  for (let r = 0, i = 0; r < rows; r++) {
    // file piene il più possibile uguali: 5 persone sono 3 e 2, non 4 e 1
    const n = Math.ceil((rest.length - i) / (rows - r));
    for (let k = 0; k < n; k++, i++) spots.set(rest[i], { x: 50 + ((k - (n - 1) / 2) * 100) / Math.max(n + 0.4, 3.4), y, w });
    y += rowH;
  }
  if (meUp) { spots.set(me!, { x: 50, y: y + 4, w: 100 }); y += 130; }
  const pitch = Math.max(250, y + 8);
  // in pochi: al centro del campo, non tutti in alto
  const down = (pitch - y) / 2;
  for (const s of spots.values()) s.y += down;
  out.forEach((id, i) => spots.set(id, { x: 9 + (i % 7) * 13.7, y: pitch + 34 + Math.floor(i / 7) * 62, w: 38 }));
  return { spots, pitch, height: pitch + (out.length ? 34 + Math.ceil(out.length / 7) * 62 + 4 : 0) };
}

// Partitella: chi gioca, chi aspetta e le due squadre. Logica pura, testata.

import { addDays } from './booking';
import { euro, fmtTime, romeDay, romeToISO } from './format';
import type { Lang, T } from './i18n';

export type Player = { id: string; user_id: string | null; guest_id: string | null; name: string; going: boolean; side: 0 | 1 | null; spot?: number | null };
/** Un posto in campo: squadra e numero dal portiere in su. */
export type Place = { side: 0 | 1; spot: number };
export type Pickup = {
  code: string; owner_id: string; kickoff: string; size: number; booked: boolean; cancelled: boolean; price: number | null;
  place: string | null; address: string | null; city: string | null; phone: string | null;
  pitch_id: string | null; managed: boolean; // managed: si prenota dall'app
  booking: { status: 'requested' | 'confirmed' | 'declined' | 'cancelled'; court: string } | null;
  score?: [number, number] | null; // chiari, scuri: lo segna chi organizza dopo il fischio d'inizio
  players: Player[]; // in ordine di risposta
};

/** Invito per nome. player: chi ha risposto da quel link, null se è ancora in sospeso. */
export type Invite = { token: string; name: string; player: string | null };

export const SIZES = [10, 14, 16, 22] as const;

/** I primi `size` che hanno detto sì giocano, gli altri aspettano un posto. */
export function lineup(p: Pick<Pickup, 'players' | 'size'>) {
  const yes = p.players.filter((x) => x.going);
  const playing = yes.slice(0, p.size);
  const half = p.size / 2;
  const teams: [Player[], Player[]] = [[], []];
  // prima chi ha già una squadra, poi gli altri in quella con meno gente
  for (const x of playing) if (x.side != null && teams[x.side].length < half) teams[x.side].push(x);
  const placed = new Set(teams.flat());
  for (const x of playing) if (!placed.has(x)) teams[teams[0].length <= teams[1].length ? 0 : 1].push(x);
  return { playing, waiting: yes.slice(p.size), out: p.players.filter((x) => !x.going), teams, missing: p.size - playing.length };
}

/** Le due squadre posto per posto: prima chi ha un posto scelto, poi gli altri nei primi liberi. */
export function seats(p: Pick<Pickup, 'players' | 'size'>) {
  return lineup(p).teams.map((team, side) => {
    const out = Array<Player | null>(p.size / 2).fill(null);
    const rest = team.filter((x) => {
      if (x.side !== side || x.spot == null || out[x.spot] !== null) return true;
      out[x.spot] = x;
      return false;
    });
    for (const x of rest) out[out.indexOf(null)] = x;
    return out;
  }) as [(Player | null)[], (Player | null)[]];
}

/** Squadre a caso, con lo stesso numero di giocatori (uno in più se sono dispari). */
export function shuffleSides(players: Player[], random = Math.random): Record<string, 0 | 1> {
  const a = players.map((p) => p.id);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return Object.fromEntries(a.map((id, i) => [id, (i % 2) as 0 | 1]));
}

/** Quota a testa, arrotondata ai 10 centesimi in su: meglio avanzare che restare corti. */
export function share(price: number | null, size: number, lang: Lang) {
  if (!price) return null;
  return euro(Math.ceil((price / size) * 10) / 10, lang);
}

/** Rigioca: stesso giorno della settimana e stessa ora italiana, la prima volta che deve ancora venire. */
export function nextWeek(kickoff: string, now = Date.now()) {
  const time = fmtTime(kickoff);
  let day = romeDay(kickoff);
  do day = addDays(day, 7); while (+new Date(romeToISO(`${day}T${time}`)) <= now);
  return { day, time };
}

/** Nome mostrato agli altri: una riga, al massimo 20 caratteri. */
export const cleanName = (v: unknown) => [...String(v ?? '').replace(/\s+/g, ' ').trim()].slice(0, 20).join('').trim();

export const missingText = (n: number, t: T) => (n <= 0 ? t('Siete al completo') : n === 1 ? t('Manca 1 giocatore') : t('Mancano {n} giocatori', { n }));

/** File dal portiere all'attacco, per squadra. */
const ROWS: Record<number, number[]> = { 5: [1, 2, 2], 7: [1, 2, 3, 1], 8: [1, 3, 3, 1], 11: [1, 4, 4, 2] };

/** Posizioni sul campo in prospettiva, in unità del disegno (larghezza 358). */
export function spots(half: number) {
  const height = half === 5 ? 384 : 520;
  const top = 18, bottom = height - 18, middle = Math.round(top + (bottom - top) * 0.44);
  const edge = (y: number) => 58 - 54 * ((y - top) / (bottom - top));
  const rows = ROWS[half];
  const place = (side: 0 | 1) => rows.flatMap((n, r) => {
    // altezza del centro maglia: la squadra 0 in alto, la 1 in basso e più grande
    const t = (r + 0.36) / rows.length;
    const y = side === 0 ? top + (middle - top) * t : bottom - (bottom - middle) * t - 12;
    const l = edge(y), w = 358 - 2 * l;
    return Array.from({ length: n }, (_, i) => ({ x: l + (w * (i + 1)) / (n + 1) + (n === 2 ? (i ? 1 : -1) * (r % 2 ? 24 : 4) : 0), y }));
  });
  return { height, top, bottom, middle, edge, places: [place(0), place(1)] as const };
}

/** I voti di una partita come li dà il database: i propri sempre, le medie solo quando si possono vedere. */
export type Votes = {
  opens: string; closes: string; shown: boolean; me: string | null; voters: number; field: number;
  mine: Record<string, number>; results: { player: string; avg: number; votes: number }[] | null;
};
export const VOTES = [4, 5, 6, 7, 8, 9, 10] as const;

/** Migliore in campo: la media più alta, a pari media chi ha più voti. Anche più di uno, se sono pari in tutto. */
export function best(results: { player: string; avg: number; votes: number }[]) {
  const top = results.reduce<{ avg: number; votes: number } | null>((a, r) => (!a || r.avg > a.avg || (r.avg === a.avg && r.votes > a.votes) ? r : a), null);
  return top ? results.filter((r) => r.avg === top.avg && r.votes === top.votes).map((r) => r.player) : [];
}

// Tornei dei campi: tipi e piccole regole. Logica pura.
import type { Key, Lang } from '@/lib/i18n';

export type TournamentRow = {
  id: string; name: string; starts_on: string; ends_on: string; signup_until: string; team_size: number; max_teams: number;
  fee: number; prize: string | null; pitch: { id: string; name: string; city: string }; teams: number;
};
export type Tournament = Omit<TournamentRow, 'teams' | 'pitch'> & {
  description: string | null; cancelled: boolean; manager: boolean; mine: string | null;
  pitch: { id: string; name: string; city: string; address: string | null; phone: string | null };
  teams: { id: string; name: string; captain: string; phone: string | null }[];
  format: Format; groups: number; advance: number; two_legs: boolean; matches: TMatch[];
};

/** "10 gen", "10–12 gen", "30 gen – 2 feb": i giorni del torneo, anno solo se non è quello di oggi. */
export function dayRange(from: string, to: string, lang: Lang, today = new Date().toISOString().slice(0, 10)) {
  const year = from.slice(0, 4) !== today.slice(0, 4) || to.slice(0, 4) !== today.slice(0, 4);
  const f = new Intl.DateTimeFormat(lang === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC', ...(year && { year: 'numeric' }) });
  const day = (s: string) => f.format(new Date(`${s}T12:00:00Z`)).replace(/\./g, '');
  if (from === to) return day(from);
  // stesso mese: "10–12 dic"; se no tutte e due per intero (formatRange in italiano scrive "02 gen")
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}–${day(to)}` : `${day(from)} – ${day(to)}`;
}

/** Ci si può ancora iscrivere? */
export const signupOpen = (t: Pick<TournamentRow, 'signup_until' | 'max_teams'> & { teams: number | unknown[]; cancelled?: boolean }, today: string) =>
  !t.cancelled && t.signup_until >= today && (typeof t.teams === 'number' ? t.teams : t.teams.length) < t.max_teams;

// ───────────── Calendario delle partite ─────────────
// Il gestore sceglie la formula. Campionato = un girone solo, senza fase finale.
export type Format = 'eliminazione' | 'campionato' | 'gironi';
export type Formula = { format: Format; groups: number; advance: number; two_legs: boolean };
export type TMatch = {
  id: string; stage: 'girone' | 'finale'; grp: number | null; round: number; slot: number;
  home: string | null; away: string | null; home_seed: string | null; away_seed: string | null; // "A1": primo del girone A
  home_goals: number | null; away_goals: number | null; home_pens: number | null; away_pens: number | null; starts_at: string | null;
};
export type Planned = Omit<TMatch, 'id' | 'home_goals' | 'away_goals' | 'home_pens' | 'away_pens' | 'starts_at'>;

export const groupName = (g: number) => String.fromCharCode(65 + g);

/** Tutti contro tutti, a giornate (metodo del cerchio); col ritorno le stesse giornate a campi invertiti. */
export function roundRobin(ids: string[], twoLegs: boolean): [string, string][][] {
  const a: (string | null)[] = ids.length % 2 ? [...ids, null] : [...ids];
  const n = a.length, rounds: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const h = a[i], w = a[n - 1 - i];
      if (h && w) pairs.push(r % 2 && i === 0 ? [w, h] : [h, w]);
    }
    rounds.push(pairs);
    a.splice(1, 0, a.pop()!);
  }
  return twoLegs ? [...rounds, ...rounds.map((p) => p.map(([h, w]) => [w, h] as [string, string]))] : rounds;
}

/** Posti del tabellone: la testa di serie 1 incontra l'ultima, e le prime due si trovano solo in finale. */
function seedOrder(size: number) {
  let o = [0];
  while (o.length < size) { const m = o.length * 2; o = o.flatMap((s) => [s, m - 1 - s]); }
  return o;
}

/** Il tabellone a eliminazione diretta. Se le squadre non sono 2, 4, 8…, le prime passano il primo turno senza giocare. */
export function bracket(entrants: { team?: string; seed?: string }[]): Planned[] {
  const size = 2 ** Math.ceil(Math.log2(entrants.length)), order = seedOrder(size), out: Planned[] = [];
  const blank = (round: number, slot: number): Planned => ({ stage: 'finale', grp: null, round, slot, home: null, away: null, home_seed: null, away_seed: null });
  for (let r = 2, n = size / 4; n >= 1; r++, n /= 2) for (let s = 0; s < n; s++) out.push(blank(r, s));
  for (let s = 0; s < size / 2; s++) {
    const a = entrants[order[2 * s]], b = entrants[order[2 * s + 1]];
    if (a && b) { out.push({ ...blank(1, s), home: a.team ?? null, away: b.team ?? null, home_seed: a.seed ?? null, away_seed: b.seed ?? null }); continue; }
    const next = out.find((m) => m.round === 2 && m.slot === s >> 1)!, side = s % 2 ? 'away' : 'home';
    next[side] = a.team ?? null; next[`${side}_seed`] = a.seed ?? null;
  }
  return out.sort((x, y) => x.round - y.round || x.slot - y.slot);
}

/** Il calendario di tutto il torneo. teams già in ordine di sorteggio. Restituisce un errore (da tradurre) se la formula non sta in piedi. */
export function schedule(f: Formula, teams: string[]): { matches: Planned[] } | { error: Key } {
  if (teams.length < 2) return { error: 'Servono almeno 2 squadre' };
  if (f.format === 'eliminazione') return { matches: bracket(teams.map((team) => ({ team }))) };
  const groups = f.format === 'campionato' ? 1 : f.groups;
  if (f.format === 'gironi') {
    if (teams.length < groups * 2) return { error: 'Troppi gironi per queste squadre' };
    if (f.advance >= Math.floor(teams.length / groups)) return { error: 'Passano troppe squadre per girone' };
    if (groups * f.advance < 2) return { error: 'Alla fase finale servono almeno 2 squadre' };
  }
  const out: Planned[] = [];
  for (let g = 0; g < groups; g++) {
    roundRobin(teams.filter((_, i) => i % groups === g), f.two_legs).forEach((pairs, r) => pairs.forEach(([home, away], slot) =>
      out.push({ stage: 'girone', grp: g, round: r + 1, slot, home, away, home_seed: null, away_seed: null })));
  }
  if (f.format === 'gironi') {
    const seeds = [];
    for (let p = 1; p <= f.advance; p++) for (let g = 0; g < groups; g++) seeds.push({ seed: `${groupName(g)}${p}` });
    out.push(...bracket(seeds));
  }
  return { matches: out };
}

export type Row = { id: string; name: string; played: number; won: number; drawn: number; lost: number; gf: number; ga: number; pts: number };

/** Punti, gol fatti e subiti di ognuno, contando solo le partite giocate tra le squadre date. */
function tally(teams: { id: string; name: string }[], matches: TMatch[]) {
  const rows = new Map(teams.map((t) => [t.id, { id: t.id, name: t.name, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0 }]));
  for (const m of matches) {
    const h = m.home && rows.get(m.home), a = m.away && rows.get(m.away);
    if (!h || !a || m.home_goals == null || m.away_goals == null) continue;
    for (const [x, gf, ga] of [[h, m.home_goals, m.away_goals], [a, m.away_goals, m.home_goals]] as const) {
      x.played++; x.gf += gf; x.ga += ga;
      if (gf > ga) { x.won++; x.pts += 3; } else if (gf === ga) { x.drawn++; x.pts += 1; } else x.lost++;
    }
  }
  return rows;
}

/**
 * Classifica come in Serie A: punti; a pari punti gli scontri diretti tra le squadre pari (punti, poi differenza reti);
 * poi differenza reti generale, gol fatti, nome.
 */
export function standings(teams: { id: string; name: string }[], matches: TMatch[]): Row[] {
  const all = [...tally(teams, matches).values()];
  const h2h = new Map<string, { pts: number; gd: number }>();
  for (const pts of new Set(all.map((r) => r.pts))) {
    const tied = all.filter((r) => r.pts === pts);
    if (tied.length < 2) continue;
    for (const r of tally(tied, matches).values()) h2h.set(r.id, { pts: r.pts, gd: r.gf - r.ga });
  }
  const hh = (r: Row) => h2h.get(r.id) ?? { pts: 0, gd: 0 };
  return all.sort((x, y) => y.pts - x.pts || hh(y).pts - hh(x).pts || hh(y).gd - hh(x).gd
    || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.name.localeCompare(y.name));
}

/** Chi passa dai gironi: { A1: id, A2: id, B1: … }. null finché manca un risultato. */
export function groupSeeds(teams: { id: string; name: string }[], matches: TMatch[], advance: number): Record<string, string> | null {
  const group = matches.filter((m) => m.stage === 'girone');
  if (group.some((m) => m.home_goals == null)) return null;
  const out: Record<string, string> = {};
  for (const g of [...new Set(group.map((m) => m.grp!))]) {
    const ids = new Set(group.filter((m) => m.grp === g).flatMap((m) => [m.home, m.away]));
    standings(teams.filter((t) => ids.has(t.id)), group.filter((m) => m.grp === g)).slice(0, advance).forEach((r, i) => { out[`${groupName(g)}${i + 1}`] = r.id; });
  }
  return out;
}

/** Chi ha vinto, rigori compresi; null se non si è giocata. */
export const winner = (m: TMatch) => m.home_goals == null || m.away_goals == null ? null
  : m.home_goals !== m.away_goals ? (m.home_goals > m.away_goals ? m.home : m.away)
  : m.home_pens != null && m.away_pens != null && m.home_pens !== m.away_pens ? (m.home_pens > m.away_pens ? m.home : m.away) : null;

/** Il nome del turno dal numero di partite: Finale, Semifinali, Quarti… */
export function roundName(matches: number): Key {
  return ({ 1: 'Finale', 2: 'Semifinali', 4: 'Quarti di finale', 8: 'Ottavi di finale', 16: 'Sedicesimi di finale' } as Record<number, Key>)[matches] ?? 'Primo turno';
}

export type MatchNews = { match: TMatch; what: 'fissata' | 'spostata' | 'avversario' };

/** Cosa dire alle squadre dopo una modifica: partita con giorno nuovo o spostata, o avversario appena deciso. Le partite giocate no. */
export function matchNews(before: TMatch[], after: TMatch[]): MatchNews[] {
  const old = new Map(before.map((m) => [m.id, m]));
  return after.flatMap((m): MatchNews[] => {
    const b = old.get(m.id);
    if (!m.home || !m.away || m.home_goals != null) return [];
    if (!b || b.home !== m.home || b.away !== m.away) return [{ match: m, what: 'avversario' }];
    if (m.starts_at && b.starts_at !== m.starts_at) return [{ match: m, what: b.starts_at ? 'spostata' : 'fissata' }];
    return [];
  });
}

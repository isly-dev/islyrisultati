// Panoramica: partita in evidenza e classifica che si muove. Logica pura, testata.

import { isVoid, names } from '@/lib/alive';
import { isFinished, isLive, isLocked, type MatchLite } from '@/lib/engine';
import { fmtKickoff } from '@/lib/format';
import { ordinal, type T } from '@/lib/i18n';

const stateOf = (m: MatchLite, now: number) =>
  isVoid(m) ? 'void' as const : isFinished(m) ? 'done' as const : isLocked(m, now) ? 'live' as const : 'next' as const;

/** A che punto è una partita, e come si dice. */
export function matchState(m: MatchLite & { minute?: string | null }, t: T, now = Date.now()) {
  const state = stateOf(m, now);
  const label = state === 'void' ? t('Rinviata') : state === 'done' ? t('Finita') : state === 'next' ? fmtKickoff(m.kickoff, t.lang)
    : m.status === 'PAUSED' ? t('Intervallo') : m.minute ? t('In diretta, {minuto}', { minuto: m.minute }) : isLive(m) ? t('In diretta')
    : now - +new Date(m.kickoff) > 3 * 3600_000 ? t('Risultato in arrivo') : t('Sta per iniziare');
  return { state, label };
}

/** Il minuto più avanti fra i due: "45'+2'" viene prima di "46'". */
export function laterMinute(a: string, b: string | undefined) {
  if (!b) return a;
  const [[x, i = 0], [y, j = 0]] = [a, b].map((s) => (s.match(/\d+/g) ?? ['0']).map(Number));
  return y > x || (y === x && j > i) ? b : a;
}

/** Cambia per tutto quello che conta (punteggio, stato, orario, squadre), non per il solo minuto di gioco. */
export const matchStamp = (row: Record<string, unknown>) => JSON.stringify({ ...row, live_minute: null, updated_at: null });

/** Da dove parte l'elenco: la prima in corso, se no l'ultima finita, se no la prossima. Partite in ordine di data. */
export function startMatch<M extends MatchLite>(matches: M[], now = Date.now()): M | undefined {
  // dopo 3 ore una partita senza risultato non è più "in corso": non deve tenere fermo l'elenco
  return matches.find((m) => stateOf(m, now) === 'live' && now - +new Date(m.kickoff) <= 3 * 3600_000)
    ?? matches.filter(isFinished).at(-1) ?? matches.find((m) => !isLocked(m, now)) ?? matches[0];
}

export type BoardMatch = {
  id: number; home: string; away: string; tla: string; state: 'next' | 'live' | 'done' | 'void';
  hs: number | null; as: number | null; label: string; minute?: string | null; kickoff: string;
};
/** text: "2–1", null = non ha pronosticato, "?" = coperto fino al fischio d'inizio. */
export type Cell = { text: string | null; pts: number; kind: 'exact' | 'diff' | 'tendency' | 'miss' | null; joker: boolean };
export type BoardPlayer = { id: string; name: string; round: number; total: number };
export type Cells = Record<number, Record<string, Cell>>;

const byKickoff = (a: BoardMatch, b: BoardMatch) => +new Date(a.kickoff) - +new Date(b.kickoff) || a.id - b.id;

/** In evidenza: l'ultima iniziata fra quelle in corso, se no l'ultima finita, se no la prossima. */
export function autoFocus(matches: BoardMatch[]): BoardMatch | null {
  const s = [...matches].sort(byKickoff), last = (x: BoardMatch['state']) => s.filter((m) => m.state === x).at(-1);
  return last('live') ?? last('done') ?? s.find((m) => m.state === 'next') ?? null;
}

/** La striscia: in corso prima, poi le finite dalla più recente. Quelle da giocare entrano al fischio d'inizio. */
export function strip(matches: BoardMatch[]) {
  const s = [...matches].sort(byKickoff), done = s.filter((m) => m.state === 'done'), live = s.filter((m) => m.state === 'live');
  const over = !live.length && !s.some((m) => m.state === 'next');
  return over ? done : [...live.reverse(), ...done.reverse()];
}

const rankOf = (pts: Map<string, number>, id: string) => [...pts.values()].filter((x) => x > pts.get(id)!).length + 1;

/** Righe in ordine. delta: posti guadagnati o persi per colpa della partita in evidenza (solo se è in corso). */
export function board(players: BoardPlayer[], cells: Cells, focus: BoardMatch | null, all: boolean) {
  const cellOf = (id: string): Cell => (focus && cells[focus.id]?.[id]) || { text: null, pts: 0, kind: null, joker: false };
  const now = new Map(players.map((p) => [p.id, all ? p.total : p.round]));
  const without = new Map(players.map((p) => [p.id, now.get(p.id)! - cellOf(p.id).pts]));
  const rows = players.map((p) => ({
    id: p.id, name: p.name, points: now.get(p.id)!, rank: rankOf(now, p.id), cell: cellOf(p.id),
    delta: focus?.state === 'live' ? rankOf(without, p.id) - rankOf(now, p.id) : 0,
  }));
  return rows.sort((a, b) => b.points - a.points || b.cell.pts - a.cell.pts || a.name.localeCompare(b.name, 'it'));
}
export type Row = ReturnType<typeof board>[number];

/** Quanti hanno l'esatto, quanti prendono punti, quanti hanno sbagliato. Chi non ha pronosticato non conta. */
export function tally(rows: Row[], focus: BoardMatch | null) {
  if (focus?.state !== 'live' && focus?.state !== 'done') return null;
  const n = (...k: Cell['kind'][]) => rows.filter((r) => k.includes(r.cell.kind)).length;
  const t = { exact: n('exact'), points: n('diff', 'tendency'), miss: n('miss') };
  return t.exact + t.points + t.miss ? t : null;
}

/** La frase sotto il risultato. picked = partita scelta a mano. */
export function headline(rows: Row[], focus: BoardMatch | null, me: string, picked: boolean, over: boolean, t: T) {
  const mine = rows.find((r) => r.id === me);
  if (!focus || !mine || focus.state === 'void') return '';
  if (focus.state === 'next') return t('Gli altri li scopri al fischio d\'inizio');
  if (over && !picked) {
    const top = rows.filter((r) => r.rank === 1 && r.points > 0);
    if (!top.length) return t('Nessuno ha fatto punti');
    return top.some((r) => r.id === me) ? (top.length === 1 ? t('Hai vinto la giornata!') : t('Hai vinto la giornata, a pari merito!')) : t('La giornata è di {nomi}!', { nomi: names(top.map((r) => r.name), t, 3) });
  }
  if (focus.state === 'done') {
    const hit = rows.filter((r) => r.cell.kind === 'exact');
    return hit.length ? t('Esatto per {nomi}', { nomi: names(hit.map((r) => (r.id === me ? t('te') : r.name)), t, 3) }) : t('Nessuno ha preso l\'esatto');
  }
  const posto = ordinal(mine.rank, t.lang);
  if (mine.delta > 0) return mine.rank === 1 ? t('Così vai in testa!') : t('Così sali al {posto} posto', { posto });
  if (mine.delta < 0) return t('Così scendi al {posto} posto', { posto });
  return mine.rank === 1 ? t('Sei in testa') : t('Resti al {posto} posto', { posto });
}

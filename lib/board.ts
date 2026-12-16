// Panoramica: partita in evidenza e classifica che si muove. Logica pura, testata.

import { isVoid } from '@/lib/alive';
import { isFinished, isLive, isLocked, type MatchLite } from '@/lib/engine';
import { fmtKickoff } from '@/lib/format';

/** A che punto è una partita, e come si dice. */
export function matchState(m: MatchLite & { minute?: string | null }, now = Date.now()) {
  const state = isVoid(m) ? 'void' as const : isFinished(m) ? 'done' as const : isLocked(m, now) ? 'live' as const : 'next' as const;
  const label = state === 'void' ? 'Rinviata' : state === 'done' ? 'Finita' : state === 'next' ? fmtKickoff(m.kickoff)
    : m.status === 'PAUSED' ? 'Intervallo' : m.minute ? `In diretta, ${m.minute}` : isLive(m) ? 'In diretta'
    : now - +new Date(m.kickoff) > 3 * 3600_000 ? 'Risultato in arrivo' : 'Sta per iniziare';
  return { state, label };
}

/** Da dove parte l'elenco: la prima in corso, se no l'ultima finita, se no la prossima. Partite in ordine di data. */
export function startMatch<M extends MatchLite>(matches: M[], now = Date.now()): M | undefined {
  // dopo 3 ore una partita senza risultato non è più "in corso": non deve tenere fermo l'elenco
  return matches.find((m) => matchState(m, now).state === 'live' && now - +new Date(m.kickoff) <= 3 * 3600_000)
    ?? matches.filter(isFinished).at(-1) ?? matches.find((m) => !isLocked(m, now)) ?? matches[0];
}

export type BoardMatch = {
  id: number; home: string; away: string; tla: string; state: 'next' | 'live' | 'done' | 'void';
  hs: number | null; as: number | null; label: string; kickoff: string;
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

const list = (l: string[]) => (l.length > 3 ? `${l.slice(0, 2).join(', ')} e altri ${l.length - 2}` : l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);

/** La frase sotto il risultato. picked = partita scelta a mano. */
export function headline(rows: Row[], focus: BoardMatch | null, me: string, picked: boolean, over: boolean) {
  const mine = rows.find((r) => r.id === me);
  if (!focus || !mine || focus.state === 'void') return '';
  if (focus.state === 'next') return 'Gli altri li scopri al fischio d\'inizio';
  if (over && !picked) {
    const top = rows.filter((r) => r.rank === 1 && r.points > 0);
    if (!top.length) return 'Nessuno ha fatto punti';
    return top.some((r) => r.id === me) ? (top.length === 1 ? 'Hai vinto la giornata!' : 'Hai vinto la giornata, a pari merito!') : `La giornata è di ${list(top.map((r) => r.name))}!`;
  }
  if (focus.state === 'done') {
    const hit = rows.filter((r) => r.cell.kind === 'exact');
    return hit.length ? `Esatto per ${list(hit.map((r) => (r.id === me ? 'te' : r.name)))}` : 'Nessuno ha preso l\'esatto';
  }
  if (mine.delta > 0) return mine.rank === 1 ? 'Così vai in testa!' : `Così sali al ${mine.rank}° posto`;
  if (mine.delta < 0) return `Così scendi al ${mine.rank}° posto`;
  return mine.rank === 1 ? 'Sei in testa' : `Resti al ${mine.rank}° posto`;
}

// Pagina iniziale: cosa mostrare di ogni lega. Logica pura, testata.
import { inPlay, isVoid } from './alive';
import { isFinished, isLive, isLocked, type MatchLite } from './engine';

const HOUR = 3600_000;

/** In corso adesso. Dopo 3 ore una partita senza risultato non lo è più, come in startMatch. */
const playing = (m: MatchLite, now: number) => inPlay(m, now) && (isLive(m) || now - +new Date(m.kickoff) <= 3 * HOUR);

/**
 * La striscia in diretta: le partite in corso di tutte le leghe, una volta sola anche se sono in più leghe,
 * con la prima lega che la contiene (per aprirla). In ordine di inizio.
 */
export function liveStrip<M extends MatchLite>(leagues: { id: string; matches: M[] }[], now = Date.now()) {
  const out = new Map<number, { match: M; groupId: string }>();
  for (const g of leagues) for (const m of g.matches) if (playing(m, now) && !out.has(m.id)) out.set(m.id, { match: m, groupId: g.id });
  return [...out.values()].sort((a, b) => +new Date(a.match.kickoff) - +new Date(b.match.kickoff) || a.match.id - b.match.id);
}

/**
 * La partita in corso; se no la prima senza pronostico; se no la prossima. Partite in ordine di data.
 * left: quante ne mancano nel turno della prima da pronosticare. at: per mettere in ordine le schede; non
 * dipende dai pronostici, così salvando una scheda non si sposta sotto il dito.
 */
export function nextUp<M extends MatchLite>(matches: M[], mine: Set<number>, now = Date.now()) {
  const live = matches.filter((m) => playing(m, now));
  const open = matches.filter((m) => !isLocked(m, now) && !isVoid(m) && !isFinished(m));
  const todo = open.filter((m) => !mine.has(m.id));
  const left = todo.filter((m) => m.matchday === todo[0].matchday).length;
  const at = live.length ? 0 : open.length ? +new Date(open[0].kickoff) : Infinity;
  // fra quelle in corso, prima una che hai pronosticato
  if (live.length) return { kind: 'live' as const, match: live.find((m) => mine.has(m.id)) ?? live[0], more: live.length - 1, left, at };
  if (todo.length) return { kind: 'todo' as const, match: todo[0], more: 0, left, at };
  if (open.length) return { kind: 'next' as const, match: open[0], more: 0, left, at };
  return { kind: 'none' as const, match: null, more: 0, left, at };
}


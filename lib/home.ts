// Pagina iniziale: cosa mostrare di ogni lega. Logica pura, testata.
import { inPlay, isVoid } from './alive';
import { isFinished, isLive, isLocked, type MatchLite } from './engine';

const HOUR = 3600_000;

/**
 * La partita in corso; se no la prima senza pronostico; se no la prossima. Partite in ordine di data.
 * left: quante ne mancano nel turno della prima da pronosticare. at: per mettere in ordine le schede; non
 * dipende dai pronostici, così salvando una scheda non si sposta sotto il dito.
 */
export function nextUp<M extends MatchLite>(matches: M[], mine: Set<number>, now = Date.now()) {
  // dopo 3 ore una partita senza risultato non è più "in corso", come in startMatch
  const live = matches.filter((m) => inPlay(m, now) && (isLive(m) || now - +new Date(m.kickoff) <= 3 * HOUR));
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

/** Sotto il primo gioco gli altri stanno su una riga: oltre tre si aprono a richiesta. */
export function fold<G>(games: G[], rows = 3) {
  // nascondere un solo gioco non fa risparmiare posto
  const shown = games.length === rows + 1 ? games.length : rows;
  return { small: games.slice(0, shown), hidden: games.slice(shown) };
}

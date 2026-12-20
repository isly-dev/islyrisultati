// Motore di gioco puro (nessuna dipendenza): punti, classifiche, scontri diretti, coppa.

export type Rules = {
  exact: number; // risultato esatto
  diff: number; // differenza reti giusta
  tendency: number; // solo esito (1/X/2) giusto
  joker: boolean; // Jolly x2 attivo
  contrarian: number; // bonus controcorrente (0 = disattivo)
  contrarianThreshold: number; // quota max del gruppo con lo stesso esito (es. 0.25)
};

export const DEFAULT_RULES: Rules = {
  exact: 4,
  diff: 3,
  tendency: 2,
  joker: true,
  contrarian: 1,
  contrarianThreshold: 0.25,
};

export type MatchLite = {
  id: number;
  matchday: number;
  kickoff: string;
  status: string;
  home_score: number | null;
  away_score: number | null;
};

export type PredLite = {
  user_id: string;
  match_id: number;
  home: number;
  away: number;
  is_joker: boolean;
};

export type BonusQuestionLite = { id: string; points: number; correct_answer: string | null };
export type BonusAnswerLite = { question_id: string; user_id: string; answer: string };

export type Kind = 'exact' | 'diff' | 'tendency' | 'miss';

export type Scored = {
  pts: number;
  kind: Kind;
  joker: boolean;
  contrarian: boolean;
  live: boolean;
};

export type UserStats = {
  userId: string;
  total: number;
  bonus: number;
  byMatchday: Record<number, number>;
  exact: number;
  diff: number;
  tendency: number;
  miss: number;
  contrarian: number;
  jokerHits: number;
  scoredPredictions: number;
};

export type Standing = { userId: string; rank: number; total: number; exact: number };

const LIVE = new Set(['IN_PLAY', 'PAUSED', 'LIVE']);
const VOID = new Set(['POSTPONED', 'CANCELLED', 'SUSPENDED', 'AWARDED']);

export const isFinished = (m: MatchLite) => m.status === 'FINISHED';
export const isLive = (m: MatchLite) => LIVE.has(m.status);
export const hasScore = (m: MatchLite) =>
  m.home_score != null && m.away_score != null && (isFinished(m) || isLive(m));
export const isLocked = (m: Pick<MatchLite, 'kickoff'>, now = Date.now()) => new Date(m.kickoff).getTime() <= now;

export const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);

export function basePoints(ph: number, pa: number, rh: number, ra: number, r: Rules) {
  if (ph === rh && pa === ra) return { pts: r.exact, kind: 'exact' as Kind };
  if (ph - pa === rh - ra) return { pts: r.diff, kind: 'diff' as Kind };
  if (sign(ph - pa) === sign(rh - ra)) return { pts: r.tendency, kind: 'tendency' as Kind };
  return { pts: 0, kind: 'miss' as Kind };
}

export const key = (userId: string, matchId: number) => `${userId}:${matchId}`;

export const normAnswer = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');

export function computeGroup(input: {
  memberIds: string[];
  matches: MatchLite[];
  predictions: PredLite[];
  rules?: Partial<Rules>;
  bonusQuestions?: BonusQuestionLite[];
  bonusAnswers?: BonusAnswerLite[];
}) {
  const rules: Rules = { ...DEFAULT_RULES, ...(input.rules ?? {}) };
  const members = new Set(input.memberIds);
  const stats = new Map<string, UserStats>();
  for (const id of input.memberIds) {
    stats.set(id, {
      userId: id, total: 0, bonus: 0, byMatchday: {}, exact: 0, diff: 0, tendency: 0, miss: 0,
      contrarian: 0, jokerHits: 0, scoredPredictions: 0,
    });
  }

  const predsByMatch = new Map<number, PredLite[]>();
  for (const p of input.predictions) {
    if (!members.has(p.user_id)) continue;
    const arr = predsByMatch.get(p.match_id) ?? [];
    arr.push(p);
    predsByMatch.set(p.match_id, arr);
  }

  const scored = new Map<string, Scored>();
  for (const m of input.matches) {
    if (!hasScore(m)) continue;
    const rh = m.home_score!, ra = m.away_score!;
    const preds = predsByMatch.get(m.id) ?? [];
    const tendCount = new Map<number, number>();
    for (const p of preds) tendCount.set(sign(p.home - p.away), (tendCount.get(sign(p.home - p.away)) ?? 0) + 1);

    for (const p of preds) {
      const b = basePoints(p.home, p.away, rh, ra, rules);
      const joker = rules.joker && p.is_joker;
      let pts = b.pts * (joker ? 2 : 1);
      const share = (tendCount.get(sign(p.home - p.away)) ?? 0) / preds.length;
      const contrarian =
        b.kind !== 'miss' && rules.contrarian > 0 && preds.length >= 4 && share <= rules.contrarianThreshold;
      if (contrarian) pts += rules.contrarian;

      scored.set(key(p.user_id, m.id), { pts, kind: b.kind, joker, contrarian, live: !isFinished(m) });
      const s = stats.get(p.user_id)!;
      s.total += pts;
      s.byMatchday[m.matchday] = (s.byMatchday[m.matchday] ?? 0) + pts;
      s[b.kind] += 1;
      s.scoredPredictions += 1;
      if (contrarian) s.contrarian += 1;
      if (joker && b.kind !== 'miss') s.jokerHits += 1;
    }
  }

  const correct = new Map<string, BonusQuestionLite>();
  for (const q of input.bonusQuestions ?? []) if (q.correct_answer) correct.set(q.id, q);
  for (const a of input.bonusAnswers ?? []) {
    const q = correct.get(a.question_id);
    const s = stats.get(a.user_id);
    if (!q || !s) continue;
    const accepted = q.correct_answer!.split('|').map(normAnswer); // più risposte valide separate da |
    if (accepted.includes(normAnswer(a.answer))) {
      s.bonus += q.points;
      s.total += q.points;
    }
  }

  const standings = rank(input.memberIds, (id) => stats.get(id)!.total, (id) => stats.get(id)!.exact);
  return { rules, stats, scored, standings };
}

/** Classifica con posizioni condivise a parità di punti ed esatti. */
export function rank(
  ids: string[],
  score: (id: string) => number,
  exact: (id: string) => number = () => 0,
): Standing[] {
  const order = new Map(ids.map((id, i) => [id, i]));
  const sorted = [...ids].sort(
    (a, b) => score(b) - score(a) || exact(b) - exact(a) || order.get(a)! - order.get(b)!,
  );
  const out: Standing[] = [];
  sorted.forEach((id, i) => {
    const prev = out[i - 1];
    const same = prev && prev.total === score(id) && prev.exact === exact(id);
    out.push({ userId: id, rank: same ? prev.rank : i + 1, total: score(id), exact: exact(id) });
  });
  return out;
}

/** Classifica considerando solo le giornate <= uptoMatchday (senza bonus). */
export function standingsUpTo(ids: string[], stats: Map<string, UserStats>, uptoMatchday: number) {
  const sum = (id: string) =>
    Object.entries(stats.get(id)?.byMatchday ?? {}).reduce(
      (acc, [md, p]) => (Number(md) <= uptoMatchday ? acc + p : acc),
      0,
    );
  return rank(ids, sum);
}

// ───────────── Giornate ─────────────

export function matchdayList(matches: MatchLite[]) {
  return [...new Set(matches.map((m) => m.matchday))].sort((a, b) => a - b);
}

export function currentMatchday(matches: MatchLite[]) {
  const pending = matches
    .filter((m) => !isFinished(m) && !VOID.has(m.status))
    .sort((a, b) => +new Date(a.kickoff) - +new Date(b.kickoff));
  if (pending.length) return pending[0].matchday;
  const mds = matchdayList(matches);
  return mds[mds.length - 1] ?? 1;
}

/**
 * La giornata da pronosticare: quella della prossima partita non ancora iniziata.
 * Appena parte l'ultima partita di una giornata si passa alla successiva, senza aspettare
 * che il risultato finale arrivi (coi dati gratuiti può tardare).
 * shortcut: una partita rinviata a molto più avanti riporta indietro la giornata finché non si gioca;
 * se capita spesso, ignorare le giornate con una sola partita aperta.
 */
export function openMatchday(matches: MatchLite[], now = Date.now()) {
  const next = matches
    .filter((m) => !isLocked(m, now) && !VOID.has(m.status) && !isFinished(m))
    .sort((a, b) => +new Date(a.kickoff) - +new Date(b.kickoff))[0];
  return next?.matchday ?? currentMatchday(matches);
}

export type MdStatus = 'done' | 'live' | 'future';

export function matchdayStatus(matches: MatchLite[], md: number): MdStatus {
  const ms = matches.filter((m) => m.matchday === md);
  if (!ms.length) return 'future';
  const relevant = ms.filter((m) => !VOID.has(m.status));
  if (relevant.length && relevant.every(isFinished)) return 'done';
  if (ms.some((m) => isFinished(m) || isLive(m))) return 'live';
  return 'future';
}

// ───────────── Scontri diretti ─────────────

const BYE = '__bye__';

/** Calendario all'italiana (metodo del cerchio). */
export function roundRobin(players: string[]): [string, string][][] {
  const arr = [...players];
  if (arr.length % 2) arr.push(BYE);
  const n = arr.length;
  const rounds: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i], b = arr[n - 1 - i];
      if (a === BYE || b === BYE) continue;
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop()!);
  }
  return rounds;
}

export type H2HFixture = {
  matchday: number;
  home: string;
  away: string;
  homePts: number;
  awayPts: number;
  status: MdStatus;
};

export type H2HRow = {
  userId: string; played: number; w: number; d: number; l: number; pf: number; pa: number; pts: number;
};

export function headToHead(
  players: string[],
  startMatchday: number,
  matchdays: number[],
  ptsOf: (userId: string, md: number) => number,
  statusOf: (md: number) => MdStatus,
) {
  const rounds = roundRobin(players);
  const fixtures: H2HFixture[] = [];
  const table = new Map<string, H2HRow>(
    players.map((p) => [p, { userId: p, played: 0, w: 0, d: 0, l: 0, pf: 0, pa: 0, pts: 0 }]),
  );
  if (rounds.length === 0) return { fixtures, table: [] as H2HRow[] };

  for (const md of matchdays) {
    if (md < startMatchday) continue;
    const status = statusOf(md);
    for (const [home, away] of rounds[(md - startMatchday) % rounds.length]) {
      const homePts = ptsOf(home, md), awayPts = ptsOf(away, md);
      fixtures.push({ matchday: md, home, away, homePts, awayPts, status });
      if (status !== 'done') continue;
      const h = table.get(home)!, a = table.get(away)!;
      h.played++; a.played++;
      h.pf += homePts; h.pa += awayPts; a.pf += awayPts; a.pa += homePts;
      if (homePts > awayPts) { h.w++; a.l++; h.pts += 3; }
      else if (homePts < awayPts) { a.w++; h.l++; a.pts += 3; }
      else { h.d++; a.d++; h.pts += 1; a.pts += 1; }
    }
  }
  const order = new Map(players.map((p, i) => [p, i]));
  const sorted = [...table.values()].sort(
    (x, y) => y.pts - x.pts || (y.pf - y.pa) - (x.pf - x.pa) || y.pf - x.pf || order.get(x.userId)! - order.get(y.userId)!,
  );
  return { fixtures, table: sorted };
}

// ───────────── Coppa a eliminazione diretta ─────────────

export function bracketOrder(n: number): number[] {
  let order = [1];
  while (order.length < n) {
    const m = order.length * 2;
    order = order.flatMap((s) => [s, m + 1 - s]);
  }
  return order;
}

export const largestPowerOfTwo = (n: number) => (n < 2 ? 0 : 2 ** Math.floor(Math.log2(n)));

export function roundName(playersInRound: number) {
  switch (playersInRound) {
    case 2: return 'Finale';
    case 4: return 'Semifinali';
    case 8: return 'Quarti di finale';
    case 16: return 'Ottavi di finale';
    case 32: return 'Sedicesimi';
    default: return `Turno a ${playersInRound}`;
  }
}

export type CupTie = {
  a: string | null; b: string | null; aPts: number; bPts: number; winner: string | null; status: MdStatus;
};
export type CupRound = { matchday: number; name: string; ties: CupTie[] };

/** seeded[0] = testa di serie n.1. Ogni turno si gioca sui punti di una giornata; a parità passa la testa di serie migliore. */
export function cup(
  seeded: string[],
  startMatchday: number,
  ptsOf: (userId: string, md: number) => number,
  statusOf: (md: number) => MdStatus,
) {
  const size = largestPowerOfTwo(seeded.length);
  const players = seeded.slice(0, size);
  const seed = new Map(players.map((p, i) => [p, i]));
  const rounds: CupRound[] = [];
  if (size < 2) return { rounds, champion: null as string | null };

  const order = bracketOrder(size);
  let entrants: (string | null)[] = order.map((s) => players[s - 1]);
  let md = startMatchday;
  while (entrants.length >= 2) {
    const status = statusOf(md);
    const ties: CupTie[] = [];
    for (let i = 0; i < entrants.length; i += 2) {
      const a = entrants[i], b = entrants[i + 1];
      const aPts = a ? ptsOf(a, md) : 0, bPts = b ? ptsOf(b, md) : 0;
      let winner: string | null = null;
      if (a && b && status === 'done') {
        winner = aPts > bPts ? a : bPts > aPts ? b : seed.get(a)! < seed.get(b)! ? a : b;
      }
      ties.push({ a, b, aPts, bPts, winner, status: a && b ? status : 'future' });
    }
    rounds.push({ matchday: md, name: roundName(entrants.length), ties });
    entrants = ties.map((t) => t.winner);
    md++;
  }
  return { rounds, champion: entrants[0] ?? null };
}

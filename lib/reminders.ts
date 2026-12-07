// Chi deve ricevere un promemoria. Logica pura, testata.

export type RMatch = { id: number; matchday: number; kickoff: string; status: string };
export type RPred = { user_id: string; match_id: number };
export type Due = { userId: string; matchday: number; deadline: string; missing: number[] };

const SKIP = new Set(['POSTPONED', 'CANCELLED', 'SUSPENDED']);

/**
 * Un promemoria per turno: parte quando la prima partita ancora aperta del turno
 * inizia entro `hours` ore e la persona ha almeno un pronostico mancante.
 */
export function dueReminders(input: {
  now: number;
  matches: RMatch[];
  memberIds: string[];
  predictions: RPred[];
  alreadySent: Set<string>; // `${userId}:${matchday}`
  hours?: number;
}): Due[] {
  const { now, matches, memberIds, predictions, alreadySent, hours = 24 } = input;
  const open = matches.filter((m) => +new Date(m.kickoff) > now && !SKIP.has(m.status));
  const byMd = new Map<number, RMatch[]>();
  for (const m of open) byMd.set(m.matchday, [...(byMd.get(m.matchday) ?? []), m]);

  const has = new Set(predictions.map((p) => `${p.user_id}:${p.match_id}`));
  const out: Due[] = [];
  for (const [md, ms] of byMd) {
    ms.sort((a, b) => +new Date(a.kickoff) - +new Date(b.kickoff));
    const first = +new Date(ms[0].kickoff);
    if (first - now > hours * 3600_000) continue;
    for (const u of memberIds) {
      if (alreadySent.has(`${u}:${md}`)) continue;
      const missing = ms.filter((m) => !has.has(`${u}:${m.id}`)).map((m) => m.id);
      if (missing.length) out.push({ userId: u, matchday: md, deadline: ms[0].kickoff, missing });
    }
  }
  return out;
}

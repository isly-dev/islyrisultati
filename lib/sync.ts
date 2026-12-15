import { createAdminClient } from '@/lib/supabase/server';
import { assignRounds, stabilizeRounds, type StoredRound } from '@/lib/competitions';
import { matchdayStatus, type MatchLite } from '@/lib/engine';
import { notifyAfterSync } from '@/lib/notify';

type FdTeam = { id: number | null; name: string | null; shortName?: string; tla?: string };
type FdMatch = {
  id: number;
  utcDate: string;
  status: string;
  matchday: number | null;
  stage: string | null;
  season?: { startDate?: string };
  homeTeam: FdTeam;
  awayTeam: FdTeam;
  score: { fullTime: { home: number | null; away: number | null } };
};

// FOOTBALL_DATA_URL serve solo ai test end-to-end, che usano un server finto
const API = process.env.FOOTBALL_DATA_URL ?? 'https://api.football-data.org/v4';
/** Il piano gratuito concede 10 chiamate al minuto: ne usiamo al massimo 8 per giro. */
export const MAX_PER_RUN = 8;

/** Scarica calendario e risultati della stagione corrente di una competizione. Una sola chiamata API. */
export async function syncCompetition(code: string) {
  const res = await fetch(`${API}/competitions/${code}/matches`, {
    headers: { 'X-Auth-Token': process.env.FOOTBALL_DATA_TOKEN! },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`football-data.org ${code} ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { filters?: { season?: string | number }; matches: FdMatch[] };
  const matches = json.matches ?? [];

  const season = Number(json.filters?.season)
    || Number(matches[0]?.season?.startDate?.slice(0, 4))
    || new Date().getFullYear();

  const db = createAdminClient();

  const teams = new Map<number, FdTeam>();
  for (const m of matches) {
    for (const t of [m.homeTeam, m.awayTeam]) if (t?.id && t.name) teams.set(t.id, t);
  }
  if (teams.size) {
    const t = await db.from('teams').upsert(
      [...teams.values()].map((x) => ({ id: x.id, name: x.name, short_name: x.shortName ?? x.name, tla: x.tla ?? null })),
    );
    if (t.error) throw t.error;
  }

  // i turni già salvati non cambiano numero (scontri diretti e coppa ci contano sopra)
  const { data: stored, error: se } = await db.from('matches')
    .select('id, matchday, round_name, status, kickoff, home_team_id, away_team_id, home_score, away_score').eq('competition', code).eq('season', season);
  if (se) throw se;
  const existing = new Map<number, StoredRound>((stored ?? []).map((r) => [r.id as number, { matchday: r.matchday as number, round_name: r.round_name as string | null }]));
  const rounds = stabilizeRounds(
    assignRounds(matches.map((m) => ({ id: m.id, utcDate: m.utcDate, matchday: m.matchday, stage: m.stage }))),
    existing,
  );
  const rows = matches.map((m) => ({
    id: m.id,
    competition: code,
    season,
    matchday: rounds.get(m.id)!.round,
    round_name: rounds.get(m.id)!.name,
    stage: m.stage,
    kickoff: m.utcDate,
    status: m.status,
    // nelle fasi a eliminazione le squadre possono essere ancora "da definire"
    home_team_id: m.homeTeam?.id && m.homeTeam.name ? m.homeTeam.id : null,
    away_team_id: m.awayTeam?.id && m.awayTeam.name ? m.awayTeam.id : null,
    home_score: m.score?.fullTime?.home ?? null,
    away_score: m.score?.fullTime?.away ?? null,
    updated_at: new Date().toISOString(),
  }));
  // si scrivono solo le partite cambiate: ogni scrittura arriva in diretta ai telefoni aperti
  const old = new Map((stored ?? []).map((r) => [r.id as number, r]));
  const changed = rows.filter((r) => {
    const o = old.get(r.id);
    return !o || o.matchday !== r.matchday || o.round_name !== r.round_name || o.status !== r.status
      || +new Date(o.kickoff) !== +new Date(r.kickoff) || o.home_team_id !== r.home_team_id || o.away_team_id !== r.away_team_id
      || o.home_score !== r.home_score || o.away_score !== r.away_score;
  });
  if (changed.length) {
    const r = await db.from('matches').upsert(changed);
    if (r.error) throw r.error;
  }

  // notifiche: partite appena finite e turni appena conclusi (solo se le avevamo già, niente raffica al primo import)
  let notified = 0;
  if (existing.size) {
    const before = new Map<number, string>((stored ?? []).map((r) => [r.id as number, r.status as string]));
    const finished = rows.filter((r) => r.status === 'FINISHED' && before.has(r.id) && before.get(r.id) !== 'FINISHED').map((r) => r.id);
    const lite = (st: (id: number, cur: string) => string): MatchLite[] =>
      rows.map((r) => ({ id: r.id, matchday: r.matchday, kickoff: r.kickoff, status: st(r.id, r.status), home_score: null, away_score: null }));
    const prev = lite((id, cur) => before.get(id) ?? cur);
    const next = lite((_, cur) => cur);
    const mds = [...new Set(finished.map((id) => rows.find((r) => r.id === id)!.matchday))];
    const completed = mds.filter((md) => matchdayStatus(prev, md) !== 'done' && matchdayStatus(next, md) === 'done');
    try {
      notified = (await notifyAfterSync(code, season, finished, completed)).sent;
    } catch (e) {
      console.error('notifiche non inviate', e);
    }
  }

  await db.from('competitions')
    .update({ current_season: season, last_synced_at: new Date().toISOString() })
    .eq('code', code);

  return { code, season, teams: teams.size, matches: rows.length, changed: changed.length, notified };
}

/** Sceglie quali competizioni aggiornare in questo giro: prima quelle in diretta, poi quelle usate dai gruppi, poi le più vecchie. */
/** onlyLive: solo le competizioni con partite in corso (il controllo di ogni minuto). */
export async function syncDue(max = MAX_PER_RUN, onlyLive = false) {
  const db = createAdminClient();
  const now = Date.now();
  const [{ data: comps }, { data: liveRows }, { data: groupRows }] = await Promise.all([
    db.from('competitions').select('code, last_synced_at').eq('enabled', true),
    db.from('matches').select('competition')
      .gte('kickoff', new Date(now - 3 * 3600_000).toISOString())
      .lte('kickoff', new Date(now + 15 * 60_000).toISOString())
      .neq('status', 'FINISHED'),
    db.from('groups').select('competition'),
  ]);

  const live = new Set((liveRows ?? []).map((r) => r.competition as string));
  const used = new Set((groupRows ?? []).map((r) => r.competition as string));
  const age = (c: { last_synced_at: string | null }) => (c.last_synced_at ? +new Date(c.last_synced_at) : 0);

  const queue = (comps ?? [])
    .filter((c) => !onlyLive || live.has(c.code))
    .sort((a, b) =>
      Number(live.has(b.code)) - Number(live.has(a.code)) ||
      Number(used.has(b.code)) - Number(used.has(a.code)) ||
      age(a) - age(b))
    .slice(0, max);

  const results: unknown[] = [];
  for (const c of queue) {
    try { results.push(await syncCompetition(c.code)); }
    catch (e) { results.push({ code: c.code, error: String(e) }); }
  }
  return results;
}

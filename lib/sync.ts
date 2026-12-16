import { createAdminClient } from '@/lib/supabase/server';
import { assignRounds, competitionOf, stabilizeRounds, keepResult, type StoredRound } from '@/lib/competitions';
import { leaguePhaseMatchdays, liveDays, TEAM_OFFSET, pairLive, syncMonths, toRows, type EspnEvent, type Ours, type Team } from '@/lib/espn';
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
// ESPN_URL come sopra: nei test punta al server finto
const ESPN = process.env.ESPN_URL ?? 'https://site.api.espn.com/apis/site/v2/sports/soccer';
/** Il piano gratuito concede 10 chiamate al minuto: ne usiamo al massimo 8 per giro. */
export const MAX_PER_RUN = 8;

/** Partita nel formato comune alle due fonti. */
type Norm = {
  id: number; utcDate: string; status: string; stage: string | null; matchday: number | null;
  home: Team | null; away: Team | null; homeScore: number | null; awayScore: number | null; minute?: string | null;
};

/** football-data.org: calendario e risultati della stagione corrente. Una sola chiamata API. */
async function fromFootballData(code: string) {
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
  // nelle fasi a eliminazione le squadre possono essere ancora "da definire"
  const team = (t: FdTeam): Team | null => (t?.id && t.name ? { id: t.id, name: t.name, short_name: t.shortName ?? t.name, tla: t.tla ?? null } : null);
  const rows: Norm[] = matches.map((m) => ({
    id: m.id, utcDate: m.utcDate, status: m.status, stage: m.stage, matchday: m.matchday,
    home: team(m.homeTeam), away: team(m.awayTeam),
    homeScore: m.score?.fullTime?.home ?? null, awayScore: m.score?.fullTime?.away ?? null,
  }));
  return { season, rows, partial: false };
}

async function espnGet(slug: string, dates: string) {
  const res = await fetch(`${ESPN}/${slug}/scoreboard?dates=${dates}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`ESPN ${slug} ${dates} ${res.status}`);
  return ((await res.json()) as { events?: EspnEvent[] }).events ?? [];
}

/** ESPN: numeri delle squadre di un campionato. */
async function espnTeams(slug: string) {
  const res = await fetch(`${ESPN}/${slug}/teams`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`ESPN ${slug} squadre ${res.status}`);
  const json = (await res.json()) as { sports?: { leagues?: { teams?: { team: { id: string } }[] }[] }[] };
  return (json.sports?.[0]?.leagues?.[0]?.teams ?? []).map((t) => Number(t.team.id)).filter(Number.isFinite);
}

/** ESPN: i giorni in corso (controllo di ogni minuto), i mesi vicini, o l'intera stagione una volta al giorno. */
async function fromEspn(slug: string, mode: 'live' | 'near' | 'full') {
  const dates = mode === 'live' ? liveDays() : mode === 'full' ? syncMonths(Date.now(), 6, 7) : syncMonths();
  const events = (await Promise.all(dates.map((d) => espnGet(slug, d)))).flat();
  const { season, rows } = toRows(events);
  return { season, rows, partial: mode !== 'full' };
}

/** Scarica calendario e risultati di una competizione e salva solo quello che è cambiato. */
export async function syncCompetition(code: string, live = false) {
  const comp = competitionOf(code);
  if (!comp) throw new Error(`competizione sconosciuta ${code}`);
  const db = createAdminClient();

  // una volta al giorno: coppe ESPN scaricate per intero, elenco squadre dei campionati rinfrescato
  const { data: c } = await db.from('competitions').select('last_full_sync_at, team_ids').eq('code', code).single();
  const full = !c?.last_full_sync_at || Date.now() - +new Date(c.last_full_sync_at) > 24 * 3600_000
    || (comp.kind === 'league' && !(c?.team_ids as number[] | null)?.length);
  let fetched: { season: number | null; rows: Norm[]; partial: boolean };
  if (comp.source === 'espn') {
    fetched = await fromEspn(comp.espn, full ? 'full' : live ? 'live' : 'near');
  } else {
    fetched = await fromFootballData(code);
  }
  const season = fetched.season ?? new Date().getFullYear();
  const matches = fetched.rows;

  const teams = new Map<number, Team>();
  for (const m of matches) for (const t of [m.home, m.away]) if (t) teams.set(t.id, t);
  if (teams.size) {
    const t = await db.from('teams').upsert([...teams.values()]);
    if (t.error) throw t.error;
  }

  // i turni già salvati non cambiano numero (scontri diretti e coppa ci contano sopra)
  const { data: stored, error: se } = await db.from('matches')
    .select('id, matchday, round_name, stage, status, kickoff, home_team_id, away_team_id, home_score, away_score, live_minute').eq('competition', code).eq('season', season);
  if (se) throw se;
  const existing = new Map<number, StoredRound>((stored ?? []).map((r) => [r.id as number, { matchday: r.matchday as number, round_name: r.round_name as string | null }]));

  // con ESPN arrivano solo alcuni mesi: le giornate della fase a girone si contano su tutte le partite salvate
  const fetchedIds = new Set(matches.map((m) => m.id));
  if (comp.source === 'espn') {
    const league = [
      ...matches.filter((m) => m.stage === 'LEAGUE_STAGE').map((m) => ({ id: m.id, utcDate: m.utcDate })),
      ...(stored ?? []).filter((r) => r.stage === 'LEAGUE_STAGE' && !fetchedIds.has(r.id as number)).map((r) => ({ id: r.id as number, utcDate: r.kickoff as string })),
    ];
    const mds = leaguePhaseMatchdays(league);
    for (const m of matches) if (m.stage === 'LEAGUE_STAGE') m.matchday = mds.get(m.id) ?? null;
  }
  const raw = [
    ...matches.map((m) => ({ id: m.id, utcDate: m.utcDate, matchday: m.matchday, stage: m.stage, home: m.home?.id ?? null, away: m.away?.id ?? null })),
    ...(stored ?? []).filter((r) => !fetchedIds.has(r.id as number))
      .map((r) => ({ id: r.id as number, utcDate: r.kickoff as string, matchday: r.matchday as number, stage: r.stage as string | null, home: r.home_team_id as number | null, away: r.away_team_id as number | null })),
  ];
  const rounds = stabilizeRounds(assignRounds(raw), existing);
  const old = new Map((stored ?? []).map((r) => [r.id as number, r]));
  const rows = matches.map((m) => keepResult({
    id: m.id,
    competition: code,
    season,
    matchday: rounds.get(m.id)!.round,
    round_name: rounds.get(m.id)!.name,
    stage: m.stage,
    kickoff: m.utcDate,
    status: m.status,
    home_team_id: m.home?.id ?? null,
    away_team_id: m.away?.id ?? null,
    home_score: m.homeScore,
    away_score: m.awayScore,
    ...(comp.source === 'espn' ? { live_minute: m.minute ?? null } : {}),
    updated_at: new Date().toISOString(),
  }, old.get(m.id)));
  // si scrivono solo le partite cambiate: ogni scrittura arriva in diretta ai telefoni aperti
  const changed = rows.filter((r) => {
    const o = old.get(r.id);
    return !o || o.matchday !== r.matchday || o.round_name !== r.round_name || o.status !== r.status
      || +new Date(o.kickoff) !== +new Date(r.kickoff) || o.home_team_id !== r.home_team_id || o.away_team_id !== r.away_team_id
      || o.home_score !== r.home_score || o.away_score !== r.away_score || (r.live_minute !== undefined && o.live_minute !== r.live_minute);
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
    try {
      notified = (await notifyAfterSync(code, season, finished)).sent;
    } catch (e) {
      console.error('notifiche non inviate', e);
    }
  }

  // squadre del campionato, per il filtro "solo le squadre di" delle leghe settimanali:
  // i numeri di questa fonte e quelli dell'altra (ESPN ha un elenco squadre per campionato)
  let teamIds: number[] | undefined;
  if (comp.kind === 'league' && full) {
    const espnIds = await espnTeams(comp.espn).catch(() => [] as number[]);
    teamIds = [...new Set([...teams.keys(), ...espnIds.map((id) => TEAM_OFFSET + id)])];
  }

  const now = new Date().toISOString();
  await db.from('competitions')
    .update({ current_season: season, last_synced_at: now, ...(full ? { last_full_sync_at: now } : {}), ...(teamIds ? { team_ids: teamIds } : {}) })
    .eq('code', code);

  return { code, season, teams: teams.size, matches: rows.length, changed: changed.length, notified };
}

/**
 * Punteggio dal vivo ESPN sopra le partite football-data in corso (o appena finite ma non ancora confermate).
 * Al fischio finale il risultato diventa ufficiale e partono le notifiche, senza aspettare football-data
 * (che può arrivare ore dopo, e se dà un risultato diverso lo corregge).
 */
export async function syncLive(code: string) {
  const comp = competitionOf(code);
  if (!comp || comp.source !== 'fd') return { code, live: 0 };
  const db = createAdminClient();
  const now = Date.now();
  const { data: ours, error } = await db.from('matches')
    .select('id, season, kickoff, live_home, live_away, live_status, live_minute, home:teams!matches_home_team_id_fkey(name, short_name, tla), away:teams!matches_away_team_id_fkey(name, short_name, tla)')
    .eq('competition', code).neq('status', 'FINISHED')
    .gte('kickoff', new Date(now - 3 * 3600_000).toISOString()).lte('kickoff', new Date(now + 15 * 60_000).toISOString());
  if (error) throw error;
  if (!ours?.length) return { code, live: 0 };
  const events = (await Promise.all(liveDays(now).map((d) => espnGet(comp.espn, d)))).flat();
  const pairs = pairLive(ours as unknown as Ours[], events);
  let written = 0;
  const finished: number[] = [];
  for (const m of ours) {
    const p = pairs.get(m.id as number);
    if (!p) continue;
    const { final, ...l } = p;
    if (!final && (l.live_home === m.live_home && l.live_away === m.live_away && l.live_status === m.live_status && l.live_minute === m.live_minute)) continue;
    const r = await db.from('matches')
      .update(final ? { ...l, status: 'FINISHED', home_score: l.live_home, away_score: l.live_away, updated_at: new Date().toISOString() } : l)
      .eq('id', m.id).neq('status', 'FINISHED').select('id');
    if (r.error) throw r.error;
    if (!r.data.length) continue; // nel frattempo è arrivato l'ufficiale
    written++;
    if (final) finished.push(m.id as number);
  }
  try {
    if (finished.length) await notifyAfterSync(code, ours[0].season as number, finished);
  } catch (e) {
    console.error('notifiche non inviate', e);
  }
  return { code, live: written };
}

/**
 * Sceglie cosa aggiornare in questo giro.
 * football-data: al massimo `max` competizioni (10 chiamate al minuto), prima quelle in diretta, poi quelle dei gruppi, poi le più vecchie.
 * ESPN: le coppe usate dai gruppi o in diretta a ogni giro, le altre una volta all'ora; più il punteggio dal vivo sulle partite football-data.
 * onlyLive: il controllo di ogni minuto, solo dove c'è una partita in corso e senza chiamare football-data.
 */
export async function syncDue(max = MAX_PER_RUN, onlyLive = false) {
  const db = createAdminClient();
  const now = Date.now();
  const [{ data: comps }, { data: liveRows }, { data: groupRows }] = await Promise.all([
    db.from('competitions').select('code, last_synced_at').eq('enabled', true),
    db.from('matches').select('competition')
      .gte('kickoff', new Date(now - 3 * 3600_000).toISOString())
      .lte('kickoff', new Date(now + 15 * 60_000).toISOString())
      .neq('status', 'FINISHED'),
    db.from('groups').select('competitions'),
  ]);

  const live = new Set((liveRows ?? []).map((r) => r.competition as string));
  const used = new Set((groupRows ?? []).flatMap((r) => r.competitions as string[]));
  const age = (c: { last_synced_at: string | null }) => (c.last_synced_at ? +new Date(c.last_synced_at) : 0);
  const known = (comps ?? []).filter((c) => competitionOf(c.code));
  const isEspn = (code: string) => competitionOf(code)!.source === 'espn';

  const fd = onlyLive ? [] : known.filter((c) => !isEspn(c.code))
    .sort((a, b) =>
      Number(live.has(b.code)) - Number(live.has(a.code)) ||
      Number(used.has(b.code)) - Number(used.has(a.code)) ||
      age(a) - age(b))
    .slice(0, max);
  const espn = known.filter((c) => isEspn(c.code) && (live.has(c.code)
    || (!onlyLive && (used.has(c.code) || now - age(c) > 3600_000))));
  const overlay = known.filter((c) => !isEspn(c.code) && live.has(c.code));

  const run = async (code: string, f: () => Promise<unknown>) => {
    try { return await f(); } catch (e) { return { code, error: String(e) }; }
  };
  const results: unknown[] = [];
  for (const c of fd) results.push(await run(c.code, () => syncCompetition(c.code)));
  // ESPN non ha il limite di football-data: in parallelo
  results.push(...await Promise.all([
    ...espn.map((c) => run(c.code, () => syncCompetition(c.code, onlyLive))),
    ...overlay.map((c) => run(c.code, () => syncLive(c.code))),
  ]));
  return results;
}

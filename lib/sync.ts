import { createAdminClient } from '@/lib/supabase/server';

type FdTeam = { id: number; name: string; shortName?: string; tla?: string };
type FdMatch = {
  id: number;
  utcDate: string;
  status: string;
  matchday: number;
  homeTeam: FdTeam;
  awayTeam: FdTeam;
  score: { fullTime: { home: number | null; away: number | null } };
};

/** Scarica calendario e risultati da football-data.org e li salva su Supabase. */
export async function syncCompetition(competition = 'SA', season = Number(process.env.DEFAULT_SEASON ?? 2026)) {
  const res = await fetch(
    `https://api.football-data.org/v4/competitions/${competition}/matches?season=${season}`,
    { headers: { 'X-Auth-Token': process.env.FOOTBALL_DATA_TOKEN! }, cache: 'no-store' },
  );
  if (!res.ok) throw new Error(`football-data.org ${res.status}: ${await res.text()}`);
  const { matches } = (await res.json()) as { matches: FdMatch[] };

  const teams = new Map<number, FdTeam>();
  for (const m of matches) {
    if (m.homeTeam?.id) teams.set(m.homeTeam.id, m.homeTeam);
    if (m.awayTeam?.id) teams.set(m.awayTeam.id, m.awayTeam);
  }

  const db = createAdminClient();
  const t = await db.from('teams').upsert(
    [...teams.values()].map((x) => ({ id: x.id, name: x.name, short_name: x.shortName ?? x.name, tla: x.tla ?? null })),
  );
  if (t.error) throw t.error;

  const rows = matches
    .filter((m) => m.matchday != null)
    .map((m) => ({
      id: m.id,
      competition,
      season,
      matchday: m.matchday,
      kickoff: m.utcDate,
      status: m.status,
      home_team_id: m.homeTeam?.id ?? null,
      away_team_id: m.awayTeam?.id ?? null,
      home_score: m.score?.fullTime?.home ?? null,
      away_score: m.score?.fullTime?.away ?? null,
      updated_at: new Date().toISOString(),
    }));
  const r = await db.from('matches').upsert(rows);
  if (r.error) throw r.error;

  return { teams: teams.size, matches: rows.length };
}

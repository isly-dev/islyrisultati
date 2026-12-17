import type { SupabaseClient } from '@supabase/supabase-js';
import { onlyTeamsOf, weekLabel, weekOf } from '@/lib/weeks';

/** Quello che serve di una lega per sapere quali partite contano e come sono divise in turni. */
export type GroupScope = { competitions: string[]; season: number; weekly: boolean; only_teams_of: string | null };

const TEAM = 'name, short_name, tla';
export const MATCH_COLS =
  'id, competition, matchday, round_name, kickoff, status, home_score, away_score, home_team_id, away_team_id, ' +
  'live_home, live_away, live_status, live_minute, ' +
  `home:teams!matches_home_team_id_fkey(${TEAM}), away:teams!matches_away_team_id_fkey(${TEAM})`;

type Row = { kickoff: string; matchday: number; round_name: string | null; competition: string; home_team_id: number | null; away_team_id: number | null };

/**
 * Le partite di una lega: quelle delle sue competizioni nella stagione, filtrate sulle squadre del
 * campionato di riferimento se c'è il filtro. Nelle leghe settimanali il turno diventa la settimana.
 */
export async function loadGroupMatches<T extends Row = Row>(db: SupabaseClient, g: GroupScope): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('matches').select(MATCH_COLS)
      .in('competition', g.competitions).eq('season', g.season)
      .order('kickoff').order('id').range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as unknown as T[]));
    if (!data || data.length < 1000) break;
  }

  if (!g.only_teams_of) return scoped(rows, g);
  const { data } = await db.from('competitions').select('team_ids').eq('code', g.only_teams_of).maybeSingle();
  return scoped(rows, g, new Set((data?.team_ids as number[] | null) ?? []));
}

/** Filtro sulle squadre (ids: quelle del campionato di riferimento) e turni a settimane, su partite già lette. */
export function scoped<T extends Row>(rows: T[], g: GroupScope, ids = new Set<number>()): T[] {
  let out = rows;
  if (g.only_teams_of) {
    const ref = rows.filter((m) => m.competition === g.only_teams_of);
    out = [...ref, ...onlyTeamsOf(rows.filter((m) => m.competition !== g.only_teams_of), ids)]
      .sort((a, b) => +new Date(a.kickoff) - +new Date(b.kickoff));
  }
  if (g.weekly) out = out.map((m) => { const w = weekOf(m.kickoff); return { ...m, matchday: w, round_name: weekLabel(w) }; });
  return out;
}

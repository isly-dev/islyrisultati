import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fate } from '@/lib/alive';
import { matchState } from '@/lib/board';
import { seasonLabel } from '@/lib/competitions';
import { withLive, type LiveCols } from '@/lib/espn';
import { fmtKickoff, teamLabel } from '@/lib/format';
import type { Match } from '@/lib/group';
import { MATCH_COLS, scoped, type GroupScope } from '@/lib/groupMatches';
import { liveStrip, nextUp } from '@/lib/home';
import type { T } from '@/lib/i18n';

type Group = GroupScope & { id: string; name: string; comp: { name: string; kind: string } | null };
type Row = Match & LiveCols & { competition: string; season: number; home_team_id: number | null; away_team_id: number | null };

/** Le leghe di una persona con la partita da mostrare. Solo i giorni vicini: la stagione intera renderebbe lenta la pagina più aperta. */
export async function myLeagues(db: SupabaseClient, userId: string, t: T) {
  const now = Date.now(), from = new Date(now - 4 * 3600_000).toISOString(), to = new Date(now + 15 * 86_400_000).toISOString();
  // i miei pronostici non dipendono dalle leghe: partono subito, insieme
  const [{ data, error }, preds] = await Promise.all([
    db.from('group_members')
      .select('groups(id, name, season, competitions, weekly, only_teams_of, comp:competitions!groups_competition_fkey(name, kind))')
      .eq('user_id', userId).order('joined_at'),
    db.from('predictions').select('group_id, match_id, home, away, matches!inner(kickoff)').eq('user_id', userId)
      .gte('matches.kickoff', from).lte('matches.kickoff', to),
  ]);
  if (error) throw error;
  const groups = (data ?? []).map((r) => r.groups as unknown as Group);
  if (!groups.length) return { leagues: [], live: [] };

  const [matches, refs] = await Promise.all([
    db.from('matches').select(`season, ${MATCH_COLS}`).in('competition', [...new Set(groups.flatMap((g) => g.competitions))])
      .gte('kickoff', from).lte('kickoff', to).order('kickoff').order('id'),
    db.from('competitions').select('code, team_ids').in('code', groups.flatMap((g) => g.only_teams_of ?? [])),
  ]);
  for (const r of [matches, preds, refs]) if (r.error) throw r.error;
  const rows = matches.data as unknown as Row[];
  const ids = new Map((refs.data ?? []).map((c) => [c.code as string, new Set(c.team_ids as number[])]));

  const scopedMatches = groups.map((g) => ({
    id: g.id, matches: withLive(scoped(rows.filter((m) => m.season === g.season && g.competitions.includes(m.competition)), g, ids.get(g.only_teams_of ?? ''))) as Match[],
  }));
  // sigle e colori, mai stemmi
  const side = (x: Match['home']) => ({ name: teamLabel(x, t), tla: x?.tla ?? null });
  const live = liveStrip(scopedMatches, now).map(({ match: m, groupId }) => ({
    id: m.id, groupId, home: side(m.home), away: side(m.away),
    h: m.home_score ?? 0, a: m.away_score ?? 0, label: matchState(m, t, now).label, minute: m.minute ?? null,
  }));

  const leagues = groups.map((g, i) => {
    const ms = scopedMatches[i].matches;
    const mine = new Map((preds.data ?? []).filter((p) => p.group_id === g.id).map((p) => [p.match_id as number, p as unknown as { home: number; away: number }]));
    const up = nextUp(ms, new Set(mine.keys()), now), m = up.match, p = m && mine.get(m.id);
    return {
      id: g.id, name: g.name, competitions: g.competitions, at: up.at, kind: up.kind, more: up.more, left: up.left,
      comp: g.comp ? `${t.any(g.comp.name)}${g.competitions.length > 1 ? ` + ${g.competitions.length - 1}` : ''} ${seasonLabel(g.comp.kind, g.season)}` : '',
      match: m && {
        id: m.id, home: teamLabel(m.home, t), away: teamLabel(m.away, t), when: fmtKickoff(m.kickoff, t.lang),
        h: m.home_score ?? 0, a: m.away_score ?? 0, label: matchState(m, t, now).label, minute: m.minute ?? null,
        said: p ? `${p.home}–${p.away}` : null, out: fate(m, p ?? undefined, now) === 'out',
      },
    };
  });
  return { leagues, live };
}
export type League = Awaited<ReturnType<typeof myLeagues>>['leagues'][number];
export type LiveMatch = Awaited<ReturnType<typeof myLeagues>>['live'][number];

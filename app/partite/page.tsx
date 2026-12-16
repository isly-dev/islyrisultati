import { Tabs } from '@/components/ui';
import { LiveRefresh } from '@/components/LiveRefresh';
import { MatchList } from '@/components/MatchList';
import { withLive, type LiveCols } from '@/lib/espn';
import type { Match } from '@/lib/group';
import { loadGroupMatches } from '@/lib/groupMatches';
import { createClient } from '@/lib/supabase/server';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Partite');

type Row = Match & LiveCols & { competition: string; home_team_id: number | null; away_team_id: number | null };

/** Tutte le partite di una competizione: risultati, in corso e orari. */
export default async function Partite({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const sp = await searchParams;
  const t = await getT();
  const db = await createClient();
  const now = Date.now();
  const [{ data: all }, { data: started }] = await Promise.all([
    db.from('competitions_open').select('code, name, kind, current_season, has_upcoming').order('sort'),
    db.from('matches').select('competition').not('status', 'in', '(FINISHED,POSTPONED,CANCELLED,SUSPENDED,AWARDED)')
      .gte('kickoff', new Date(now - 3 * 3600_000).toISOString()).lte('kickoff', new Date(now).toISOString()),
  ]);
  // Europei e Mondiali solo quando ci sono
  const comps = (all ?? []).filter((c) => c.kind !== 'tournament' || c.has_upcoming);
  const comp = comps.find((c) => c.code === sp.c) ?? comps[0];
  const live = new Set((started ?? []).map((m) => m.competition as string));
  const matches = withLive(await loadGroupMatches<Row>(db, { competitions: [comp.code], season: comp.current_season, weekly: false, only_teams_of: null })) as (Match & { competition: string })[];

  return (
    <main>
      <h1 className="sr-only">{t('Partite')}</h1>
      <div className="stuck">
        <Tabs active={comp.code} items={comps.map((c) => ({
          key: c.code, href: `/partite?c=${c.code}#adesso`,
          label: <>{t.any(c.name)}{live.has(c.code) && <><i aria-hidden className="ml-1.5 inline-block h-2 w-2 rounded-full bg-accent align-middle" /><span className="sr-only">{t(', in diretta')}</span></>}</>,
        }))} />
      </div>
      <MatchList matches={matches} />
      <LiveRefresh competitions={[comp.code]} />
    </main>
  );
}

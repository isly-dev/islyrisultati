import { Header, Kit, MatchdayNav, Section, Tabs } from '@/components/ui';
import { LiveRefresh } from '@/components/LiveRefresh';
import { matchState } from '@/lib/board';
import { seasonLabel } from '@/lib/competitions';
import { currentMatchday, hasScore, matchdayList } from '@/lib/engine';
import { withLive, type LiveCols } from '@/lib/espn';
import { fmtDay, fmtTime, teamLabel } from '@/lib/format';
import { parseMatchday, type Match, type Team } from '@/lib/group';
import { loadGroupMatches } from '@/lib/groupMatches';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Partite' };

type Row = Match & LiveCols & { competition: string; home_team_id: number | null; away_team_id: number | null };

function Side({ team, away }: { team: Team | null; away?: boolean }) {
  return (
    <span className={`flex min-w-0 items-center gap-2 ${away ? 'flex-row-reverse text-right' : ''}`}>
      <Kit tla={team?.tla ?? null} name={team?.name ?? ''} />
      <span className="min-w-0 text-[13px] font-semibold leading-tight min-[360px]:text-[15px] [overflow-wrap:anywhere]">{teamLabel(team)}</span>
    </span>
  );
}

/** Il calendario di una competizione, un turno alla volta: risultati, partite in corso e orari. */
export default async function Partite({ searchParams }: { searchParams: Promise<{ c?: string; g?: string }> }) {
  const sp = await searchParams;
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

  const matches = withLive(await loadGroupMatches<Row>(db, { competitions: [comp.code], season: comp.current_season, weekly: false, only_teams_of: null })) as Match[];
  const list = matchdayList(matches);
  const md = parseMatchday(sp.g, currentMatchday(matches), list);
  const days = new Map<string, Match[]>();
  for (const m of matches) if (m.matchday === md) days.set(fmtDay(m.kickoff), [...(days.get(fmtDay(m.kickoff)) ?? []), m]);

  return (
    <main>
      <Header title="Partite" subtitle={seasonLabel(comp.kind, comp.current_season)} back="/" />
      <Tabs active={comp.code} items={comps.map((c) => ({
        key: c.code, href: `/partite?c=${c.code}`,
        label: <>{c.name}{live.has(c.code) && <><i aria-hidden className="ml-1.5 inline-block h-2 w-2 rounded-full bg-accent align-middle" /><span className="sr-only">, in diretta</span></>}</>,
      }))} />
      {list.length === 0
        ? <p className="py-8 text-center text-muted">Il calendario non c&apos;è ancora.</p>
        : <MatchdayNav base={`/partite?c=${comp.code}`} md={md} list={list} label={matches.find((m) => m.matchday === md && m.round_name)?.round_name ?? undefined} />}
      {[...days].map(([day, ms]) => (
        <section key={day}>
          <Section>{day}</Section>
          <ul>
            {ms.map((m) => {
              const { state, label } = matchState(m, now);
              return (
                <li key={m.id} className="grid min-h-[64px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-line py-2.5">
                  <Side team={m.home} />
                  <span className="min-w-[68px] text-center">
                    <b className={`block whitespace-nowrap font-cond text-[26px] font-bold leading-none tabular-nums ${state === 'live' ? 'text-accent' : ''}`}>
                      {state === 'next' ? fmtTime(m.kickoff) : hasScore(m) ? `${m.home_score}–${m.away_score}` : '–'}
                    </b>
                    {state !== 'next' && <small className={`mt-1 block text-xs ${state === 'live' ? 'font-semibold text-accent' : 'text-muted'}`}>{label}</small>}
                  </span>
                  <Side team={m.away} away />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <LiveRefresh competitions={[comp.code]} />
    </main>
  );
}

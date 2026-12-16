import 'server-only';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { COMPETITIONS, seasonLabel } from '@/lib/competitions';
import { withLive, type LiveCols } from '@/lib/espn';
import { loadGroupMatches, type GroupScope } from '@/lib/groupMatches';
import { getT } from '@/lib/lang';
import { roundText } from '@/lib/weeks';
import {
  computeGroup, cup, currentMatchday, headToHead, openMatchday, matchdayList, matchdayStatus, standingsUpTo,
  type BonusAnswerLite, type MatchLite, type PredLite, type Rules,
} from '@/lib/engine';

export type Team = { name: string; short_name: string | null; tla: string | null };
export type Match = MatchLite & { home: Team | null; away: Team | null; round_name: string | null; minute?: string | null };
export type Member = { userId: string; role: string; username: string; avatarUrl: string | null };
export type BonusQuestion = {
  id: string; question: string; points: number; deadline: string; correct_answer: string | null;
};

type Supa = Awaited<ReturnType<typeof createClient>>;



async function fetchAllPredictions(supabase: Supa, groupId: string) {
  const out: PredLite[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from('predictions')
      .select('user_id, match_id, home, away, is_joker')
      .eq('group_id', groupId)
      .order('match_id')
      .order('user_id')
      .range(from, from + page - 1);
    if (error) throw error;
    out.push(...(data as PredLite[]));
    if (!data || data.length < page) break;
  }
  return out;
}

export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect('/login');
  return { id: data.claims.sub };
});

export const getGroupData = cache(async (groupId: string) => {
  const supabase = await createClient();
  const user = await getUser();
  const t = await getT();

  const { data: group } = await supabase.from('groups').select('*, comp:competitions!groups_competition_fkey(name, kind)').eq('id', groupId).maybeSingle();
  if (!group) notFound();

  const [membersRes, matchesRes, predictions, bqRes] = await Promise.all([
    supabase
      .from('group_members')
      .select('user_id, role, joined_at, profiles(username, avatar_url)')
      .eq('group_id', groupId)
      .order('joined_at'),
    loadGroupMatches<Match & LiveCols & { competition: string; home_team_id: number | null; away_team_id: number | null }>(supabase, group as GroupScope),
    fetchAllPredictions(supabase, groupId),
    supabase.from('bonus_questions').select('*').eq('group_id', groupId).order('deadline'),
  ]);

  const members: Member[] = (membersRes.data ?? []).map((r: any) => ({
    userId: r.user_id,
    role: r.role,
    username: r.profiles?.username ?? t('Giocatore'),
    avatarUrl: r.profiles?.avatar_url ?? null,
  }));
  const me = members.find((m) => m.userId === user.id);
  if (!me) notFound();

  const matches = withLive(matchesRes) as (Match & { competition: string })[];
  const bonusQuestions = (bqRes.data ?? []) as BonusQuestion[];

  let bonusAnswers: BonusAnswerLite[] = [];
  if (bonusQuestions.length) {
    const { data } = await supabase
      .from('bonus_answers')
      .select('question_id, user_id, answer')
      .in('question_id', bonusQuestions.map((q) => q.id));
    bonusAnswers = (data ?? []) as BonusAnswerLite[];
  }

  const memberIds = members.map((m) => m.userId);
  const engine = computeGroup({
    memberIds,
    matches,
    predictions,
    rules: group.rules as Partial<Rules>,
    bonusQuestions,
    bonusAnswers,
  });

  const mds = matchdayList(matches);
  const current = currentMatchday(matches);
  const statusOf = (md: number) => matchdayStatus(matches, md);
  const ptsOf = (u: string, md: number) => engine.stats.get(u)?.byMatchday[md] ?? 0;

  // movimento in classifica rispetto alla giornata precedente
  const lastDone = [...mds].reverse().find((md) => statusOf(md) === 'done') ?? 0;
  const prevRanks = new Map(
    standingsUpTo(memberIds, engine.stats, statusOf(current) === 'live' ? current - 1 : lastDone - 1).map((s) => [s.userId, s.rank]),
  );

  const h2hPlayers = ((group.h2h_players as string[] | null) ?? []).filter((id) => memberIds.includes(id));
  const h2h = group.h2h_start_matchday && h2hPlayers.length >= 2
    ? headToHead(h2hPlayers, group.h2h_start_matchday, mds, ptsOf, statusOf)
    : null;

  const cupPlayers = ((group.cup_players as string[] | null) ?? []).filter((id) => memberIds.includes(id));
  const cupData = group.cup_start_matchday && cupPlayers.length >= 2
    ? cup(cupPlayers, group.cup_start_matchday, ptsOf, statusOf)
    : null;

  // etichette dei turni: "Giornata 15", "Ottavi · andata" oppure "Settimana 15–21 dic"
  const roundNames = new Map<number, string>();
  for (const m of matches) if (m.round_name && !roundNames.has(m.matchday)) roundNames.set(m.matchday, m.round_name);
  const roundLabel = (md: number) => roundText(roundNames.get(md), md, t);
  const compInfo = (group as any).comp as { name: string; kind: string } | null;
  const codes = group.competitions as string[];
  const nameOf = (code: string) => t.any(COMPETITIONS.find((c) => c.code === code)?.name ?? code);
  const mainName = compInfo ? t.any(compInfo.name) : nameOf(group.competition);
  const competition = {
    code: group.competition as string,
    // più competizioni: "Serie A + 4"
    name: codes.length > 1 ? `${mainName} + ${codes.length - 1}` : mainName,
    kind: compInfo?.kind ?? 'league',
    codes,
    weekly: !!group.weekly,
    onlyTeamsOf: (group.only_teams_of as string | null) ?? null,
    nameOf,
  };
  const season = seasonLabel(competition.kind, group.season);

  return {
    competition,
    seasonText: `${competition.name} ${season}`,
    roundLabel,
    toBeDecided: t('Da definire'),
    group: group as {
      id: string; name: string; season: number; competition: string; invite_code: string;
      owner_id: string; rules: Partial<Rules>; h2h_start_matchday: number | null; cup_start_matchday: number | null;
    },
    me,
    isAdmin: me.role === 'admin',
    members,
    memberById: new Map(members.map((m) => [m.userId, m])),
    matches,
    predictions,
    bonusQuestions,
    bonusAnswers,
    engine,
    matchdays: mds,
    current,
    open: openMatchday(matches),
    statusOf,
    ptsOf,
    prevRanks,
    h2h,
    cup: cupData,
  };
});

export type GroupData = Awaited<ReturnType<typeof getGroupData>>;

export function parseMatchday(v: string | string[] | undefined, fallback: number, list: number[]) {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return list.includes(n) ? n : fallback;
}

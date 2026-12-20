import 'server-only';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { unstable_cache } from 'next/cache';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { COMPETITIONS, seasonLabel } from '@/lib/competitions';
import { withLive, type LiveCols } from '@/lib/espn';
import { loadGroupMatches, readAll, type GroupScope } from '@/lib/groupMatches';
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

const PRED = 'user_id, match_id, home, away, is_joker';
type MatchRow = Match & LiveCols & { competition: string; home_team_id: number | null; away_team_id: number | null };

/**
 * Quello che è uguale per tutti i membri: lega, membri, partite, domande bonus, e dei pronostici e delle risposte
 * solo quelli che tutti i membri possono già vedere (partita iniziata, domanda scaduta). Così si può tenere
 * in cache fra utenti: i pronostici coperti non ci finiscono mai. Si legge senza RLS: chi guarda lo controlla getGroupData.
 */
async function loadShared(groupId: string) {
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { data: group, error } = await db.from('groups').select('*, comp:competitions!groups_competition_fkey(name, kind)').eq('id', groupId).maybeSingle();
  if (error) throw error;
  if (!group) return null;
  const [members, matches, predictions, questions, answers] = await Promise.all([
    db.from('group_members').select('user_id, role, joined_at, profiles(username, avatar_url)').eq('group_id', groupId).order('joined_at'),
    loadGroupMatches<MatchRow>(db, group as GroupScope),
    readAll<PredLite>(() => db.from('predictions').select(`${PRED}, matches!inner()`, { count: 'exact' })
      .eq('group_id', groupId).lte('matches.kickoff', now).order('match_id').order('user_id')),
    db.from('bonus_questions').select('*').eq('group_id', groupId).order('deadline'),
    db.from('bonus_answers').select('question_id, user_id, answer, bonus_questions!inner()')
      .eq('bonus_questions.group_id', groupId).lte('bonus_questions.deadline', now),
  ]);
  for (const r of [members, questions, answers]) if (r.error) throw r.error;
  return {
    group, matches, predictions,
    members: members.data as unknown as { user_id: string; role: string; profiles: { username: string; avatar_url: string | null } | null }[],
    bonusQuestions: questions.data as BonusQuestion[],
    bonusAnswers: answers.data as unknown as BonusAnswerLite[],
  };
}

/** In cache finché non cambia stamp: group_stamp (0018) cambia da solo con tutto quello che c'è qui dentro. */
const sharedData = (groupId: string, stamp: string) =>
  unstable_cache(() => loadShared(groupId), ['lega', groupId, stamp], { revalidate: 3600 })();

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

  // con la RLS di chi guarda: la chiave (null se non è della lega), i suoi pronostici e le sue risposte, anche quelli coperti
  const [stampRes, minePreds, mineAnswers] = await Promise.all([
    supabase.rpc('group_stamp', { g: groupId }),
    readAll<PredLite>(() => supabase.from('predictions').select(PRED, { count: 'exact' }).eq('group_id', groupId).eq('user_id', user.id).order('match_id')),
    supabase.from('bonus_answers').select('question_id, user_id, answer, bonus_questions!inner()').eq('user_id', user.id).eq('bonus_questions.group_id', groupId),
  ]);
  for (const r of [stampRes, mineAnswers]) if (r.error) throw r.error;
  if (!stampRes.data) notFound();
  const shared = await sharedData(groupId, stampRes.data as string);
  if (!shared) notFound();
  const { group } = shared;

  const members: Member[] = shared.members.map((r) => ({
    userId: r.user_id,
    role: r.role,
    username: r.profiles?.username ?? t('Giocatore'),
    avatarUrl: r.profiles?.avatar_url ?? null,
  }));
  const me = members.find((m) => m.userId === user.id);
  if (!me) notFound();

  const matches = withLive(shared.matches) as (Match & { competition: string })[];
  const bonusQuestions = shared.bonusQuestions;
  // quello che la RLS mostrerebbe a chi guarda: i suoi tutti, degli altri solo i visibili a tutti
  const predictions = [...shared.predictions.filter((p) => p.user_id !== user.id), ...minePreds]
    .sort((a, b) => a.match_id - b.match_id || (a.user_id < b.user_id ? -1 : a.user_id > b.user_id ? 1 : 0));
  const bonusAnswers = [...shared.bonusAnswers.filter((a) => a.user_id !== user.id), ...(mineAnswers.data as unknown as BonusAnswerLite[])];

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

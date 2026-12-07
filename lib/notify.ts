import 'server-only';
import { createAdminClient } from '@/lib/supabase/server';
import { computeGroup, headToHead, key, matchdayList, matchdayStatus, standingsUpTo, type PredLite, type Rules } from '@/lib/engine';
import { resultText, roundText, type ResultItem } from '@/lib/notifyText';
import { sendPush, type PushItem } from '@/lib/push';

type Db = ReturnType<typeof createAdminClient>;

async function allPredictions(db: Db, groupId: string) {
  const out: PredLite[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('predictions')
      .select('user_id, match_id, home, away, is_joker').eq('group_id', groupId)
      .order('match_id').order('user_id').range(from, from + 999);
    if (error) throw error;
    out.push(...(data as PredLite[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/**
 * Dopo un aggiornamento: notifica i punti delle partite appena finite
 * e il riepilogo dei turni appena conclusi, per ogni gruppo della competizione.
 */
export async function notifyAfterSync(competition: string, season: number, finishedIds: number[], completedMds: number[]) {
  if (!finishedIds.length && !completedMds.length) return { sent: 0 };
  const db = createAdminClient();
  const appUrl = (process.env.APP_URL ?? '').replace(/\/$/, '');

  const { data: groups } = await db.from('groups')
    .select('id, name, rules, h2h_start_matchday, h2h_players')
    .eq('competition', competition).eq('season', season);
  if (!groups?.length) return { sent: 0 };

  const { data: matchRows } = await db.from('matches')
    .select('id, matchday, round_name, kickoff, status, home_score, away_score, home:teams!matches_home_team_id_fkey(short_name), away:teams!matches_away_team_id_fkey(short_name)')
    .eq('competition', competition).eq('season', season);
  const matches = (matchRows ?? []) as any[];
  const byId = new Map(matches.map((m) => [m.id as number, m]));
  const label = (md: number) => matches.find((m) => m.matchday === md && m.round_name)?.round_name ?? `Giornata ${md}`;
  const mds = matchdayList(matches);
  const statusOf = (md: number) => matchdayStatus(matches, md);

  const items: PushItem[] = [];
  for (const g of groups) {
    const { data: mem } = await db.from('group_members').select('user_id, profiles(username)').eq('group_id', g.id).order('joined_at');
    const memberIds = (mem ?? []).map((m: any) => m.user_id as string);
    const nameOf = new Map<string, string>((mem ?? []).map((m: any) => [m.user_id as string, (m.profiles?.username ?? '?') as string]));
    if (!memberIds.length) continue;

    const engine = computeGroup({ memberIds, matches, predictions: await allPredictions(db, g.id), rules: g.rules as Partial<Rules> });

    // partite finite: un messaggio per persona (una o più partite insieme)
    for (const u of memberIds) {
      const mine: ResultItem[] = [];
      for (const id of finishedIds) {
        const s = engine.scored.get(key(u, id));
        const m = byId.get(id);
        if (!s || !m) continue;
        mine.push({ home: m.home?.short_name ?? '?', away: m.away?.short_name ?? '?', hs: m.home_score, as: m.away_score, pts: s.pts, joker: s.joker, contrarian: s.contrarian });
      }
      if (mine.length) {
        items.push({
          userId: u, kind: 'results', ref: `${g.id}:${finishedIds.filter((id) => engine.scored.has(key(u, id))).sort().join(',')}`,
          msg: resultText(mine, g.name), url: `${appUrl}/g/${g.id}`,
        });
      }
    }

    // turni conclusi: punti, posizione e scontro diretto
    const h2hPlayers = ((g.h2h_players as string[] | null) ?? []).filter((id) => memberIds.includes(id));
    const h2h = g.h2h_start_matchday && h2hPlayers.length >= 2
      ? headToHead(h2hPlayers, g.h2h_start_matchday, mds, (u, md) => engine.stats.get(u)?.byMatchday[md] ?? 0, statusOf)
      : null;
    for (const md of completedMds) {
      const now = new Map(standingsUpTo(memberIds, engine.stats, md).map((s) => [s.userId, s.rank]));
      const before = new Map(standingsUpTo(memberIds, engine.stats, md - 1).map((s) => [s.userId, s.rank]));
      for (const u of memberIds) {
        const f = h2h?.fixtures.find((x) => x.matchday === md && (x.home === u || x.away === u));
        const opp = f ? (f.home === u ? f.away : f.home) : null;
        items.push({
          userId: u, kind: 'round', ref: `${g.id}:${md}`,
          msg: roundText({
            label: label(md),
            pts: engine.stats.get(u)?.byMatchday[md] ?? 0,
            rank: now.get(u)!, prevRank: before.get(u)!,
            h2h: f && opp ? { opponent: nameOf.get(opp) ?? '?', mine: f.home === u ? f.homePts : f.awayPts, theirs: f.home === u ? f.awayPts : f.homePts } : null,
          }, g.name),
          url: `${appUrl}/g/${g.id}/classifica`,
        });
      }
    }
  }
  return sendPush(items);
}

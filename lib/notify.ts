import 'server-only';
import { createAdminClient } from '@/lib/supabase/server';
import { computeGroup, headToHead, key, matchdayList, matchdayStatus, standingsUpTo, type PredLite, type Rules } from '@/lib/engine';
import { resultText, roundText, type ResultItem } from '@/lib/notifyText';
import type { T } from '@/lib/i18n';
import { roundText as roundName } from '@/lib/weeks';
import { loadGroupMatches } from '@/lib/groupMatches';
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
 * e il riepilogo dei turni appena conclusi, per ogni lega che gioca la competizione.
 * Il turno (giornata o settimana) è quello della lega: è concluso se contiene una partita
 * appena finita e adesso sono finite tutte.
 */
export async function notifyAfterSync(competition: string, season: number, justFinished: number[]) {
  if (!justFinished.length) return { sent: 0 };
  const db = createAdminClient();
  const appUrl = (process.env.APP_URL ?? '').replace(/\/$/, '');

  const { data: groups } = await db.from('groups')
    .select('id, name, rules, h2h_start_matchday, h2h_players, competitions, season, weekly, only_teams_of')
    .contains('competitions', [competition]).eq('season', season);
  if (!groups?.length) return { sent: 0 };

  const items: PushItem[] = [];
  for (const g of groups) {
    // partite della lega (filtro squadre e settimane compresi); quelle finite fuori dal filtro non contano
    const matches = await loadGroupMatches<any>(db, g as any);
    const byId = new Map(matches.map((m) => [m.id as number, m]));
    const finishedIds = justFinished.filter((id) => byId.has(id));
    if (!finishedIds.length) continue;
    const label = (md: number, t: T) => roundName(matches.find((m) => m.matchday === md && m.round_name)?.round_name, md, t);
    const mds = matchdayList(matches);
    const statusOf = (md: number) => matchdayStatus(matches, md);
    const completedMds = [...new Set(finishedIds.map((id) => byId.get(id).matchday as number))].filter((md) => statusOf(md) === 'done');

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
          msg: (t) => resultText(mine, g.name, t), url: `${appUrl}/g/${g.id}`,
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
          msg: (t) => roundText({
            label: label(md, t),
            pts: engine.stats.get(u)?.byMatchday[md] ?? 0,
            rank: now.get(u)!, prevRank: before.get(u)!,
            h2h: f && opp ? { opponent: nameOf.get(opp) ?? '?', mine: f.home === u ? f.homePts : f.awayPts, theirs: f.home === u ? f.awayPts : f.homePts } : null,
          }, g.name, t),
          url: `${appUrl}/g/${g.id}/classifica`,
        });
      }
    }
  }
  return sendPush(items);
}

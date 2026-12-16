import { isVoid, scoreNow } from '@/lib/alive';
import { isFinished, isLocked, key, standingsUpTo } from '@/lib/engine';
import { fmtKickoff, teamLabel } from '@/lib/format';
import { getGroupData, parseMatchday } from '@/lib/group';
import type { BoardMatch, Cells } from '@/lib/board';
import { Board } from './Board';

export const metadata = { title: 'Panoramica' };

export default async function Panoramica({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ g?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const d = await getGroupData(id);
  const md = parseMatchday(sp.g, d.current, d.matchdays);
  const ms = d.matches.filter((m) => m.matchday === md);
  const preds = new Map(d.predictions.map((p) => [key(p.user_id, p.match_id), p]));
  const totals = new Map(standingsUpTo(d.members.map((m) => m.userId), d.engine.stats, md).map((s) => [s.userId, s.total]));

  const matches: BoardMatch[] = ms.map((m) => {
    const state = isVoid(m) ? 'void' : isFinished(m) ? 'done' : isLocked(m) ? 'live' : 'next';
    const s = state === 'next' || state === 'void' ? null : scoreNow(m);
    return {
      id: m.id, home: teamLabel(m.home), away: teamLabel(m.away), tla: `${m.home?.tla ?? '?'} ${m.away?.tla ?? '?'}`, state, kickoff: m.kickoff,
      hs: s?.home ?? null, as: s?.away ?? null,
      label: state === 'void' ? 'Rinviata' : state === 'done' ? 'Finita' : state === 'next' ? fmtKickoff(m.kickoff)
        : m.status === 'PAUSED' ? 'Intervallo' : m.minute ? `In diretta, ${m.minute}` : m.status === 'IN_PLAY' || m.status === 'LIVE' ? 'In diretta' : 'Sta per iniziare',
    };
  });
  const cells: Cells = Object.fromEntries(ms.map((m) => [m.id, Object.fromEntries(d.members.map(({ userId }) => {
    const p = preds.get(key(userId, m.id)), sc = d.engine.scored.get(key(userId, m.id));
    // quelli degli altri prima del via non arrivano nemmeno dal database: "?" non dice se li hanno messi
    const hidden = userId !== d.me.userId && !isLocked(m);
    return [userId, { text: hidden ? '?' : p ? `${p.home}–${p.away}` : null, pts: sc?.pts ?? 0, kind: sc?.kind ?? null, joker: !hidden && !!p?.is_joker }];
  }))]));

  const i = d.matchdays.indexOf(md);
  const link = (x: number | undefined) => (x === undefined ? null : `/g/${id}/panoramica?g=${x}`);
  return (
    <main>
      <Board key={md} base={`/g/${id}`} title={d.roundLabel(md)} prev={link(d.matchdays[i - 1])} next={link(d.matchdays[i + 1])}
        matches={matches} cells={cells} me={d.me.userId}
        players={d.members.map((m) => ({ id: m.userId, name: m.username, round: d.ptsOf(m.userId, md), total: totals.get(m.userId) ?? 0 }))} />
    </main>
  );
}

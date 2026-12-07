import { getGroupData, parseMatchday } from '@/lib/group';
import { isLocked, key, standingsUpTo } from '@/lib/engine';
import { Avatar, Header, MatchdayNav, Move } from '@/components/ui';

export default async function Panoramica({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ g?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const d = await getGroupData(id);
  const md = parseMatchday(sp.g, d.current, d.matchdays);
  const ids = d.members.map((m) => m.userId);

  const cols = d.matches.filter((m) => m.matchday === md);
  const predMap = new Map(d.predictions.map((p) => [key(p.user_id, p.match_id), p]));
  const rows = standingsUpTo(ids, d.engine.stats, md);
  const prev = new Map(standingsUpTo(ids, d.engine.stats, md - 1).map((s) => [s.userId, s.rank]));

  return (
    <main>
      <Header title="Panoramica" subtitle={`Serie A · Giornata ${md}`} back={`/g/${id}`} />
      <MatchdayNav base={`/g/${id}/panoramica`} md={md} list={d.matchdays} />

      <div className="-mx-4 overflow-x-auto px-4">
        <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-xs text-muted">
              <th className="sticky left-0 z-10 bg-bg px-2 py-2 text-left">Pos</th>
              <th className="sticky left-10 z-10 bg-bg px-2 py-2 text-left">Nome</th>
              {cols.map((m) => (
                <th key={m.id} className="px-2 py-2 text-center font-semibold">
                  <div className="leading-tight text-white">{m.home?.tla}</div>
                  <div className="leading-tight text-white">{m.away?.tla}</div>
                  <div className="mt-1 rounded-md bg-card2 px-1.5 py-0.5 text-[11px] text-white">
                    {m.home_score != null ? `${m.home_score}:${m.away_score}` : '-:-'}
                  </div>
                </th>
              ))}
              <th className="px-2 py-2 text-center">P</th>
              <th className="px-2 py-2 text-center">T</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const mem = d.memberById.get(s.userId)!;
              const isMe = s.userId === d.me.userId;
              const mdPts = d.ptsOf(s.userId, md);
              const best = Math.max(...ids.map((u) => d.ptsOf(u, md)));
              const bg = isMe ? 'bg-accent/10' : 'bg-bg';
              return (
                <tr key={s.userId} className={isMe ? 'bg-accent/10' : ''}>
                  <td className={`sticky left-0 z-10 ${bg} border-t border-line px-2 py-2`}>
                    <div className="flex items-center gap-1">
                      <span className="font-bold">{s.rank === 1 ? '👑' : `${s.rank}.`}</span>
                      <Move delta={(prev.get(s.userId) ?? s.rank) - s.rank} />
                    </div>
                  </td>
                  <td className={`sticky left-10 z-10 ${bg} border-t border-line px-2 py-2`}>
                    <div className="flex items-center gap-2">
                      <Avatar name={mem.username} url={mem.avatarUrl} size={24} />
                      <span className="max-w-[90px] truncate font-medium">{mem.username}</span>
                    </div>
                  </td>
                  {cols.map((m) => {
                    const p = predMap.get(key(s.userId, m.id));
                    const sc = d.engine.scored.get(key(s.userId, m.id));
                    const visible = isMe || isLocked(m);
                    return (
                      <td key={m.id} className="border-t border-line px-2 py-2 text-center font-semibold">
                        {!visible ? <span className="text-muted">🔒</span> : p ? (
                          <span className={p.is_joker ? 'text-gold' : ''}>
                            {p.home}:{p.away}
                            {sc && <sub className={`ml-0.5 text-[10px] ${sc.pts ? 'text-danger' : 'text-muted'}`}>{sc.pts}</sub>}
                          </span>
                        ) : <span className="text-muted">–</span>}
                      </td>
                    );
                  })}
                  <td className={`border-t border-line px-2 py-2 text-center font-bold ${mdPts === best && best > 0 ? 'text-accent' : ''}`}>{mdPts}</td>
                  <td className="border-t border-line px-2 py-2 text-center font-bold">{s.total}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-center text-xs text-muted">I pronostici degli altri si vedono dal calcio d&apos;inizio · in giallo i Jolly</p>
    </main>
  );
}

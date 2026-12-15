import { getGroupData, parseMatchday } from '@/lib/group';
import { isLocked, key, standingsUpTo } from '@/lib/engine';
import { Header, MatchdayNav, Move } from '@/components/ui';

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
      <Header title="Panoramica" subtitle={d.competition.name} back={`/g/${id}`} />
      <MatchdayNav base={`/g/${id}/panoramica`} md={md} list={d.matchdays} label={d.roundLabel(md)} />

      <div className="-mx-[18px] overflow-x-auto px-[18px]">
        <table className="w-max min-w-full border-separate border-spacing-0 text-sm tabular-nums">
          <thead>
            <tr className="font-cond text-xs uppercase tracking-wide text-muted">
              <th className="sticky left-0 z-10 border-b border-ink bg-paper px-2 py-2 text-left">Giocatore</th>
              {cols.map((m) => (
                <th key={m.id} className="border-b border-ink px-2 py-2 text-center font-semibold">
                  <div className="leading-tight">{m.home?.tla}–{m.away?.tla}</div>
                  <div className="text-[15px] text-ink">{m.home_score != null ? `${m.home_score}–${m.away_score}` : '–'}</div>
                </th>
              ))}
              <th className="border-b border-ink px-2 py-2 text-center">Turno</th>
              <th className="border-b border-ink px-2 py-2 text-center">Tot</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const mem = d.memberById.get(s.userId)!;
              const isMe = s.userId === d.me.userId;
              const mdPts = d.ptsOf(s.userId, md);
              const best = Math.max(...ids.map((u) => d.ptsOf(u, md)));
              const bg = isMe ? 'bg-tint' : 'bg-paper';
              return (
                <tr key={s.userId} className={isMe ? 'bg-tint' : ''}>
                  <td className={`sticky left-0 z-10 ${bg} border-b border-line px-2 py-2`}>
                    <div className="flex items-center gap-1.5">
                      <b className="w-7 font-cond text-[17px]">{s.rank}.</b>
                      <span className="max-w-[96px] truncate font-medium">{mem.username}</span>
                      <Move delta={(prev.get(s.userId) ?? s.rank) - s.rank} />
                    </div>
                  </td>
                  {cols.map((m) => {
                    const p = predMap.get(key(s.userId, m.id));
                    const sc = d.engine.scored.get(key(s.userId, m.id));
                    const visible = isMe || isLocked(m);
                    return (
                      <td key={m.id} className="border-b border-line px-2 py-2 text-center font-cond text-lg font-semibold">
                        {!visible ? <span className="text-sm text-muted">chiuso</span> : p ? (
                          <span className={p.is_joker ? 'border-b-2 border-accent' : ''}>
                            {p.home}–{p.away}
                            {sc && <sub className={`ml-0.5 text-[11px] font-bold ${sc.pts ? 'text-accent' : 'text-muted'}`}>{sc.pts}</sub>}
                          </span>
                        ) : <span className="text-muted">–</span>}
                      </td>
                    );
                  })}
                  <td className={`border-b border-line px-2 py-2 text-center font-cond text-lg font-bold ${mdPts === best && best > 0 ? 'text-accent' : ''}`}>{mdPts}</td>
                  <td className="border-b border-line px-2 py-2 text-center font-cond text-lg font-bold">{s.total}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-center text-xs text-muted">Il numero piccolo sono i punti presi, la sottolineatura colorata è il Jolly. I pronostici degli altri compaiono al fischio d&apos;inizio.</p>
    </main>
  );
}

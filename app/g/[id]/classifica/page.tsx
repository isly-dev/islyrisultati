import { getGroupData } from '@/lib/group';
import { Avatar, Header, Move, Tabs } from '@/components/ui';

type Tab = 'generale' | 'h2h' | 'coppa';

export default async function Classifica({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab: Tab = sp.tab === 'h2h' || sp.tab === 'coppa' ? sp.tab : 'generale';
  const d = await getGroupData(id);
  const base = `/g/${id}/classifica`;

  return (
    <main>
      <Header title="Classifica" subtitle={d.group.name} back={`/g/${id}`} />
      <Tabs active={tab} items={[
        { key: 'generale', label: 'Generale', href: base },
        { key: 'h2h', label: 'Scontri diretti', href: `${base}?tab=h2h` },
        { key: 'coppa', label: 'Coppa', href: `${base}?tab=coppa` },
      ]} />
      {tab === 'generale' && <Generale d={d} />}
      {tab === 'h2h' && <H2H d={d} />}
      {tab === 'coppa' && <Coppa d={d} />}
    </main>
  );
}

type D = Awaited<ReturnType<typeof getGroupData>>;

function Generale({ d }: { d: D }) {
  const top = d.engine.standings.slice(0, 3);
  const podium = [top[1], top[0], top[2]].filter(Boolean);
  const style: Record<number, string> = { 1: 'border-gold/70 from-gold/25', 2: 'border-silver/50 from-silver/15', 3: 'border-bronze/60 from-bronze/20' };
  return (
    <>
      <div className="mb-5 flex items-end justify-center gap-2">
        {podium.map((s) => {
          const m = d.memberById.get(s.userId)!;
          const first = s.rank === 1;
          return (
            <div key={s.userId} className={`flex w-28 flex-col items-center rounded-2xl border bg-gradient-to-b to-card px-2 ${first ? 'pb-4 pt-6' : 'pb-3 pt-4'} ${style[Math.min(s.rank, 3)]}`}>
              <span className="mb-1 text-lg">{first ? '👑' : s.rank}</span>
              <Avatar name={m.username} url={m.avatarUrl} size={first ? 56 : 44} />
              <span className="mt-2 max-w-full truncate text-sm font-bold">{m.username}</span>
              <span className={`text-sm font-bold ${first ? 'text-gold' : 'text-muted'}`}>{s.total} pt</span>
            </div>
          );
        })}
      </div>

      <div className="card p-0">
        <div className="grid grid-cols-[2.5rem_1fr_3rem_3rem] gap-2 border-b border-line px-4 py-2 text-xs text-muted">
          <span>#</span><span>Giocatore</span><span className="text-right">Punti</span><span className="text-right">G{d.current}</span>
        </div>
        {d.engine.standings.map((s) => {
          const m = d.memberById.get(s.userId)!;
          const me = s.userId === d.me.userId;
          return (
            <div key={s.userId} className={`grid grid-cols-[2.5rem_1fr_3rem_3rem] items-center gap-2 border-b border-line/60 px-4 py-2.5 last:border-0 ${me ? 'bg-accent/10' : ''}`}>
              <span className="flex flex-col text-sm font-bold">{s.rank}<Move delta={(d.prevRanks.get(s.userId) ?? s.rank) - s.rank} /></span>
              <span className="flex min-w-0 items-center gap-2">
                <Avatar name={m.username} url={m.avatarUrl} size={30} />
                <span className="truncate font-medium">{m.username}</span>
              </span>
              <span className="text-right font-bold">{s.total}</span>
              <span className="text-right text-sm text-accent">+{d.ptsOf(s.userId, d.current)}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function H2H({ d }: { d: D }) {
  if (!d.h2h) return <Empty text="Gli scontri diretti non sono ancora attivi. L'admin li avvia dalla pagina Gruppo." />;
  const mdFixtures = d.h2h.fixtures.filter((f) => f.matchday === d.current);
  const name = (u: string) => d.memberById.get(u)?.username ?? '?';
  return (
    <>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Giornata {d.current}</h2>
      <div className="mb-5 space-y-2">
        {mdFixtures.map((f) => {
          const me = f.home === d.me.userId || f.away === d.me.userId;
          return (
            <div key={f.home} className={`card flex items-center gap-2 py-3 ${me ? 'border-accent/60' : ''}`}>
              <span className="flex flex-1 items-center gap-2 truncate"><Avatar name={name(f.home)} size={28} /><span className="truncate">{name(f.home)}</span></span>
              <span className="rounded-lg bg-card2 px-3 py-1 font-bold">{f.status === 'future' ? 'vs' : `${f.homePts} - ${f.awayPts}`}</span>
              <span className="flex flex-1 items-center justify-end gap-2 truncate"><span className="truncate">{name(f.away)}</span><Avatar name={name(f.away)} size={28} /></span>
            </div>
          );
        })}
        {!mdFixtures.length && <p className="text-sm text-muted">Nessuno scontro in questa giornata.</p>}
      </div>

      <div className="card p-0 text-sm">
        <div className="grid grid-cols-[1.5rem_1fr_repeat(4,2rem)_2.5rem] gap-1 border-b border-line px-3 py-2 text-xs text-muted">
          <span>#</span><span>Giocatore</span><span className="text-center">G</span><span className="text-center">V</span><span className="text-center">N</span><span className="text-center">P</span><span className="text-right">Pt</span>
        </div>
        {d.h2h.table.map((r, i) => (
          <div key={r.userId} className={`grid grid-cols-[1.5rem_1fr_repeat(4,2rem)_2.5rem] items-center gap-1 border-b border-line/60 px-3 py-2 last:border-0 ${r.userId === d.me.userId ? 'bg-accent/10' : ''}`}>
            <span className="font-bold">{i + 1}</span>
            <span className="truncate">{name(r.userId)}</span>
            <span className="text-center text-muted">{r.played}</span>
            <span className="text-center">{r.w}</span>
            <span className="text-center">{r.d}</span>
            <span className="text-center">{r.l}</span>
            <span className="text-right font-bold">{r.pts}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-center text-xs text-muted">Ogni giornata sfidi un avversario: vince chi fa più punti pronostici. Vittoria 3, pari 1.</p>
    </>
  );
}

function Coppa({ d }: { d: D }) {
  if (!d.cup) return <Empty text="La coppa non è ancora iniziata. L'admin la avvia dalla pagina Gruppo." />;
  const name = (u: string | null) => (u ? d.memberById.get(u)?.username ?? '?' : 'Da definire');
  return (
    <>
      {d.cup.champion && (
        <div className="card mb-4 border-gold/60 bg-gradient-to-b from-gold/20 to-card text-center">
          <p className="text-3xl">🏆</p>
          <p className="text-lg font-extrabold">{name(d.cup.champion)}</p>
          <p className="text-xs text-muted">Vincitore della coppa</p>
        </div>
      )}
      <div className="space-y-5">
        {d.cup.rounds.map((r) => (
          <section key={r.matchday}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{r.name} · giornata {r.matchday}</h2>
            <div className="space-y-2">
              {r.ties.map((t, i) => (
                <div key={i} className="card space-y-1 py-3">
                  {([[t.a, t.aPts], [t.b, t.bPts]] as const).map(([u, pts], j) => (
                    <div key={j} className={`flex items-center gap-2 ${t.winner && t.winner !== u ? 'opacity-40' : ''}`}>
                      <Avatar name={name(u)} size={24} />
                      <span className={`flex-1 truncate ${u === d.me.userId ? 'font-bold text-accent' : ''}`}>{name(u)}</span>
                      <span className="w-8 text-right font-bold">{u && t.status !== 'future' ? pts : ''}</span>
                      {t.winner === u && u && <span className="text-accent">✓</span>}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      <p className="mt-3 text-center text-xs text-muted">Ogni turno si gioca sui punti di una giornata. A parità passa la testa di serie migliore.</p>
    </>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="card text-center text-sm text-muted">{text}</div>;
}

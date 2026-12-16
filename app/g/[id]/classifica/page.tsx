import { getGroupData } from '@/lib/group';
import { Header, Move, Section, Tabs } from '@/components/ui';
import { getT } from '@/lib/lang';

type Tab = 'generale' | 'h2h' | 'coppa';

export default async function Classifica({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getT();
  const tab: Tab = sp.tab === 'h2h' || sp.tab === 'coppa' ? sp.tab : 'generale';
  const d = await getGroupData(id);
  const base = `/g/${id}/classifica`;

  return (
    <main>
      <Header title={t('Classifica')} subtitle={d.group.name} back={`/g/${id}`} />
      <Tabs active={tab} items={[
        { key: 'generale', label: t('Generale'), href: base },
        { key: 'h2h', label: t('Scontri diretti'), href: `${base}?tab=h2h` },
        { key: 'coppa', label: t('Coppa'), href: `${base}?tab=coppa` },
      ]} />
      {tab === 'generale' && <Generale d={d} />}
      {tab === 'h2h' && <H2H d={d} />}
      {tab === 'coppa' && <Coppa d={d} />}
    </main>
  );
}

type D = Awaited<ReturnType<typeof getGroupData>>;
const nameOf = (d: D, u: string | null) => (u ? d.memberById.get(u)?.username ?? '?' : d.toBeDecided);

async function Generale({ d }: { d: D }) {
  const t = await getT();
  const [first, second, third] = d.engine.standings;
  return (
    <>
      {first && (
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-3.5 border-b border-line py-4">
          <span className="font-cond text-[64px] font-extrabold leading-[.8] text-accent">1</span>
          <span>
            <b className="block font-cond text-[28px] font-extrabold uppercase leading-none">{nameOf(d, first.userId)}</b>
            <span className="text-sm text-muted">
              {second ? t('Davanti di {n} su {nome}', { n: first.total - second.total, nome: nameOf(d, second.userId) }) : t('In testa')}
              {third ? t(', {n} su {nome}', { n: first.total - third.total, nome: nameOf(d, third.userId) }) : ''}
            </span>
          </span>
          <span className="font-cond text-[30px] font-bold tabular-nums">{first.total}</span>
        </div>
      )}

      <table className="w-full border-collapse tabular-nums">
        <thead>
          <tr className="font-cond text-xs uppercase tracking-wide text-muted">
            <th className="border-b border-ink py-2 text-left">#</th>
            <th className="border-b border-ink py-2 text-left">{t('Giocatore')}</th>
            <th className="border-b border-ink py-2 text-right">{t('Turno')}</th>
            <th className="border-b border-ink py-2 text-right">{t('Punti')}</th>
          </tr>
        </thead>
        <tbody>
          {d.engine.standings.map((s) => (
            <tr key={s.userId} className={s.userId === d.me.userId ? 'bg-tint' : ''}>
              <td className="w-12 border-b border-line py-2.5 font-cond text-xl font-bold">
                {s.rank}<Move delta={(d.prevRanks.get(s.userId) ?? s.rank) - s.rank} />
              </td>
              <td className="border-b border-line py-2.5">{nameOf(d, s.userId)}</td>
              <td className="border-b border-line py-2.5 text-right text-muted">+{d.ptsOf(s.userId, d.current)}</td>
              <td className="border-b border-line py-2.5 text-right font-cond text-xl font-bold">{s.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Duel({ a, b, aPts, bPts, show, me, dim }: { a: string; b: string; aPts: number; bPts: number; show: boolean; me?: boolean; dim?: 'a' | 'b' | null }) {
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 border-b border-line py-3 ${me ? '-mx-[18px] bg-tint px-[18px]' : ''}`}>
      <span className={`truncate ${show && aPts > bPts ? 'font-bold' : ''} ${dim === 'a' ? 'opacity-40' : ''}`}>{a}</span>
      <span className="min-w-16 text-center font-cond text-[22px] font-bold tabular-nums">{show ? `${aPts}–${bPts}` : 'vs'}</span>
      <span className={`truncate text-right ${show && bPts > aPts ? 'font-bold' : ''} ${dim === 'b' ? 'opacity-40' : ''}`}>{b}</span>
    </div>
  );
}

async function H2H({ d }: { d: D }) {
  const t = await getT();
  if (!d.h2h) return <Empty text={t('Gli scontri diretti non sono ancora attivi. L\'admin li avvia dalla pagina Gruppo.')} />;
  const mdFixtures = d.h2h.fixtures.filter((f) => f.matchday === d.current);
  const status = mdFixtures[0]?.status;
  return (
    <>
      <Section right={status === 'live' ? t('In corso') : status === 'done' ? t('Finita') : t('Da giocare')}>{d.roundLabel(d.current)}</Section>
      {mdFixtures.map((f) => (
        <Duel key={f.home} a={nameOf(d, f.home)} b={nameOf(d, f.away)} aPts={f.homePts} bPts={f.awayPts}
          show={f.status !== 'future'} me={f.home === d.me.userId || f.away === d.me.userId} />
      ))}
      {!mdFixtures.length && <p className="py-3 text-sm text-muted">{t('Nessuno scontro in questa giornata.')}</p>}

      <Section>{t('Classifica scontri diretti')}</Section>
      <table className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="font-cond text-xs uppercase tracking-wide text-muted">
            {(['#', t('Giocatore'), ...t('G V N P Pt').split(' ')]).map((h, i) => (
              <th key={h} className={`border-b border-ink py-2 ${i < 2 ? 'text-left' : 'text-center'} ${i === 6 ? 'text-right' : ''}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.h2h.table.map((r, i) => (
            <tr key={r.userId} className={r.userId === d.me.userId ? 'bg-tint' : ''}>
              <td className="border-b border-line py-2 font-cond text-lg font-bold">{i + 1}</td>
              <td className="max-w-[110px] truncate border-b border-line py-2">{nameOf(d, r.userId)}</td>
              <td className="border-b border-line py-2 text-center text-muted">{r.played}</td>
              <td className="border-b border-line py-2 text-center">{r.w}</td>
              <td className="border-b border-line py-2 text-center">{r.d}</td>
              <td className="border-b border-line py-2 text-center">{r.l}</td>
              <td className="border-b border-line py-2 text-right font-cond text-lg font-bold">{r.pts}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[13px] text-muted">{t('Ogni giornata sfidi un avversario: vince chi fa più punti. Vittoria 3, pareggio 1.')}</p>
    </>
  );
}

async function Coppa({ d }: { d: D }) {
  const t = await getT();
  if (!d.cup) return <Empty text={t('La coppa non è ancora iniziata. L\'admin la avvia dalla pagina Gruppo.')} />;
  return (
    <>
      {d.cup.champion && (
        <div className="card my-4 text-center">
          <p className="label">{t('Vincitore della coppa')}</p>
          <p className="display text-5xl">{nameOf(d, d.cup.champion)}</p>
        </div>
      )}
      {d.cup.rounds.map((r) => (
        <div key={r.matchday}>
          <Section right={d.roundLabel(r.matchday)}>{t.any(r.name)}</Section>
          {r.ties.map((tie, i) => (
            <Duel key={i} a={nameOf(d, tie.a)} b={nameOf(d, tie.b)} aPts={tie.aPts} bPts={tie.bPts}
              show={!!tie.a && !!tie.b && tie.status !== 'future'} me={tie.a === d.me.userId || tie.b === d.me.userId}
              dim={tie.winner ? (tie.winner === tie.a ? 'b' : 'a') : null} />
          ))}
        </div>
      ))}
      <p className="mt-3 text-[13px] text-muted">{t('Ogni turno si gioca sui punti di una giornata. A parità passa la testa di serie migliore.')}</p>
    </>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="card my-4 text-center text-sm text-muted">{text}</p>;
}

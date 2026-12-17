import { getGroupData, parseMatchday } from '@/lib/group';
import Link from 'next/link';
import { fate, inPlay, isVoid, scoreNow } from '@/lib/alive';
import { isFinished, isLocked, key } from '@/lib/engine';
import { fmtKickoff, inline } from '@/lib/format';
import { getJinxes } from '@/lib/jinx';
import { ScoreShirt } from '@/components/ScoreShirt';
import { Header, MatchdayNav, Section } from '@/components/ui';
import { Minute } from '@/components/Minute';
import { getT, pageTitle } from '@/lib/lang';
import type { Key } from '@/lib/i18n';

export const generateMetadata = pageTitle('In piedi');

const TILE = {
  exact: 'bg-[#c6ff3d] text-[#06100b] shadow-[3px_4px_0_#6f9a12]',
  alive: 'bg-[#eef5ef] text-[#06100b] shadow-[3px_4px_0_#76877b]',
  waiting: 'bg-[#eef5ef] text-[#06100b] shadow-[3px_4px_0_#76877b]',
  out: 'bg-[#0d3a22] text-[#b9cbbf] line-through',
  none: 'border-2 border-dashed border-[#8fb39d]',
  void: 'bg-[#0d3a22] text-[#b9cbbf]',
};

const FATES = { exact: 'esatto', alive: 'ancora in piedi', waiting: 'da giocare', out: 'fuori', none: 'nessun pronostico', void: 'rinviata' } as const;

export default async function InPiedi({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ g?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getT();
  const d = await getGroupData(id);
  const md = parseMatchday(sp.g, d.current, d.matchdays);
  const ids = d.members.map((m) => m.userId);

  const cols = d.matches.filter((m) => m.matchday === md);
  const predMap = new Map(d.predictions.map((p) => [key(p.user_id, p.match_id), p]));

  const ofUser = (u: string) => cols.map((m) => fate(m, predMap.get(key(u, m.id))));
  const count = (u: string, ...f: string[]) => ofUser(u).filter((x) => f.includes(x)).length;
  const mine = ofUser(d.me.userId);
  const alive = count(d.me.userId, 'alive', 'waiting'), exact = count(d.me.userId, 'exact'), gone = count(d.me.userId, 'out'), todo = cols.filter((m, i) => mine[i] === 'none' && !isLocked(m)).length;
  // in primo piano le partite in corso, altrimenti l'ultima finita
  const playing = cols.filter((m) => inPlay(m));
  const front = playing.length ? playing : cols.filter(isFinished).slice(-1);
  const hunters = ids.map((u) => ({ u, exact: count(u, 'exact'), alive: cols.filter((m) => inPlay(m) && fate(m, predMap.get(key(u, m.id))) === 'alive').length }))
    .filter((x) => x.exact + x.alive > 0).sort((a, b) => b.exact - a.exact || b.alive - a.alive);
  const started = cols.filter((m) => isLocked(m) && !isVoid(m));
  const owls = new Map<string, number>();
  for (const j of await getJinxes(id, started.map((m) => m.id))) {
    const m = started.find((x) => x.id === j.match_id)!;
    if (d.memberById.has(j.user_id) && fate(m, predMap.get(key(j.target_id, m.id))) === 'out') owls.set(j.user_id, (owls.get(j.user_id) ?? 0) + 1);
  }
  const bestOwl = [...owls].sort((a, b) => b[1] - a[1])[0];
  const plural = (n: number, one: Key, many: Key) => `${n} ${t(n === 1 ? one : many)}`;

  return (
    <main>
      <Header title={t('In piedi')} subtitle={d.competition.name} back={`/g/${id}/panoramica?g=${md}`} />
      <MatchdayNav base={`/g/${id}/panoramica/in-piedi`} md={md} list={d.matchdays} label={d.roundLabel(md)} />

      <section className="turf -mx-[18px] -mt-2 px-[18px] pb-6 pt-5">
        <h2 className="display text-[clamp(38px,12vw,48px)]">{alive ? t('Ancora in piedi in {n}', { n: alive }) : exact ? plural(exact, 'esatto', 'esatti') : started.length ? t('Tutto andato') : t('Da giocare')}</h2>
        <p className="mb-4 mt-4 text-[17px] font-semibold">{[alive > 0 && exact > 0 && `${plural(exact, 'esatto già preso', 'esatti già presi')}`, gone > 0 && plural(gone, 'andato', 'andati'), todo > 0 && t('{n} da pronosticare', { n: todo })].filter(Boolean).join(', ') || t('Ogni gol elimina chi non può più prendere l\'esatto.')}</p>
        <ul className="grid grid-cols-5 gap-x-2.5 gap-y-3">
          {cols.map((m, i) => {
            const p = predMap.get(key(d.me.userId, m.id));
            return (
              <li key={m.id}>
                <Link href={`/g/${id}/panoramica/${m.id}`} aria-label={`${m.home?.short_name} ${m.away?.short_name}, ${t(FATES[mine[i]])}`}
                  className={`block rounded-[10px] px-0.5 pb-1.5 pt-2 text-center ${TILE[mine[i]]}`}>
                  <span className="block font-cond text-2xl leading-none">{p ? `${p.home}–${p.away}` : '–'}</span>
                  <span className="mt-1 block truncate text-[12px] font-semibold">{m.home?.tla} {m.away?.tla}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {front.map((m) => {
        const s = scoreNow(m), done = isFinished(m);
        const men = ids.filter((u) => predMap.has(key(u, m.id))).map((u) => ({ u, p: predMap.get(key(u, m.id))!, up: fate(m, predMap.get(key(u, m.id))) !== 'out' })).sort((a, b) => +b.up - +a.up);
        const n = men.filter((x) => x.up).length;
        return (
          <Link key={m.id} href={`/g/${id}/panoramica/${m.id}`} className="card lift my-4 block">
            <span className="flex items-baseline justify-between gap-2"><b className="text-lg font-semibold">{m.home?.short_name} {s.home}–{s.away} {m.away?.short_name}</b><span className={`shrink-0 text-sm ${done ? 'text-muted' : 'text-accent'}`}>{done ? t('Finita') : m.status === 'PAUSED' ? t('Intervallo') : m.minute ? <Minute id={m.id} minute={m.minute} text={t('In diretta, {minuto}', { minuto: m.minute })} /> : t('In diretta')}</span></span>
            <span className="mt-3 flex gap-1">
              {men.slice(0, 8).map((x) => (
                <span key={x.u} className="min-w-0 flex-1 text-center" style={{ maxWidth: 48 }}>
                  <ScoreShirt text={`${x.p.home}–${x.p.away}`} tone={x.u === d.me.userId ? (x.up ? 'me' : 'meOut') : x.up ? 'up' : 'out'} />
                  <span className={`block truncate text-[12px] font-semibold ${x.up ? '' : 'text-muted'}`}>{x.u === d.me.userId ? t('Tu') : d.memberById.get(x.u)!.username}</span>
                </span>
              ))}
            </span>
            <span className="mt-2.5 block text-[15px]">{done ? (n ? t('{n} su {totale} con l\'esatto.', { n, totale: men.length }) : `${t('Nessuno ha preso l\'esatto')}.`) : n ? t('In piedi {n} su {totale}. Al prossimo gol può cadere qualcuno.', { n, totale: men.length }) : t('Tutti fuori.')}</span>
          </Link>
        );
      })}
      {!front.length && cols.length > 0 && <p className="my-5 text-[15px]">{t('Si comincia {quando}. I pronostici degli altri li scopri al fischio d\'inizio.', { quando: inline(fmtKickoff(cols.map((m) => m.kickoff).sort()[0], t.lang), t.lang) })}</p>}

      {hunters.length > 0 && (
        <>
          <Section>{t('Cacciatori di esatti')}</Section>
          <ol>
            {hunters.slice(0, 5).map((x) => (
              <li key={x.u} className={`flex min-h-[48px] items-center gap-3 border-b border-line ${x.u === d.me.userId ? 'text-accent' : ''}`}>
                <b className="w-24 truncate font-semibold">{d.memberById.get(x.u)!.username}</b>
                <span className="flex flex-1 flex-wrap gap-1" aria-hidden>{Array.from({ length: x.exact + x.alive }, (_, i) => <i key={i} className={`h-5 w-3.5 rounded border-2 ${i < x.exact ? 'border-accent bg-accent' : '!border-muted'}`} />)}</span>
                <span className="text-sm text-muted">{plural(x.exact, 'preso', 'presi')}{x.alive > 0 && `, ${plural(x.alive, 'in gara', 'in gara')}`}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      {bestOwl && <p className="mt-3 text-[15px]">{t('Gufo della giornata:')} <b>{d.memberById.get(bestOwl[0])!.username}</b>, {plural(bestOwl[1], 'gufata riuscita', 'gufate riuscite')}.</p>}

    </main>
  );
}

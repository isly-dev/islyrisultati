import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fate, inPlay, isVoid, needText, names, scoreNow } from '@/lib/alive';
import { isFinished, isLocked, key } from '@/lib/engine';
import { fmtKickoff, fmtTime } from '@/lib/format';
import { getGroupData } from '@/lib/group';
import { getJinxes } from '@/lib/jinx';
import { Section } from '@/components/ui';
import { Arena, type Man } from './Arena';
import { Minute } from '@/components/Minute';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('In piedi');

export default async function MatchPage({ params }: { params: Promise<{ id: string; match: string }> }) {
  const { id, match } = await params;
  const t = await getT();
  const d = await getGroupData(id);
  const m = d.matches.find((x) => x.id === Number(match));
  if (!m) notFound();
  const home = m.home?.short_name ?? m.home?.name ?? t('Casa'), away = m.away?.short_name ?? m.away?.name ?? t('Ospiti');
  const back = `/g/${id}/panoramica?g=${m.matchday}`;
  const meId = d.me.userId, nameOf = (u: string) => (u === meId ? t('Tu') : d.memberById.get(u)?.username ?? '');
  const open = !isLocked(m), done = isFinished(m), live = inPlay(m), s = scoreNow(m);
  const preds = d.predictions.filter((p) => p.match_id === m.id && d.memberById.has(p.user_id));
  const mine = preds.find((p) => p.user_id === meId);
  const top = <Link href={back} className="inline-flex min-h-[44px] items-center text-[15px] font-semibold">‹ {d.roundLabel(m.matchday)}</Link>;

  if (open || isVoid(m)) {
    return (
      <main>
        <section className="turf -mx-[18px] px-[18px] pb-10 pt-2 text-center">
          <p className="text-left">{top}</p>
          <p className="text-lg font-bold">{home} – {away}</p>
          <h1 className="display mt-3 text-[46px]">{isVoid(m) ? t('Rinviata') : t('Alle {ora}', { ora: fmtTime(m.kickoff) })}</h1>
          <p className="mt-4 text-[17px]">{isVoid(m) ? t('Questa partita non conta.') : `${fmtKickoff(m.kickoff, t.lang)}. ${t('Gli altri li scopri al fischio d\'inizio')}.`}</p>
          {mine && !isVoid(m) && <p className="mt-2 text-[17px] font-semibold">{t('Tu hai detto {punti}', { punti: `${mine.home}–${mine.away}` })}</p>}
          {open && !isVoid(m) && <Link href={`/g/${id}/pronostici?g=${m.matchday}`} className="btn-primary mt-6 w-full">{mine ? t('Cambia pronostico') : t('Fai il pronostico')}</Link>}
        </section>
      </main>
    );
  }

  const jinxes = (await getJinxes(id, [m.id])).filter((j) => d.memberById.has(j.user_id) && d.memberById.has(j.target_id));
  const fateOf = new Map(preds.map((p) => [p.user_id, fate(m, p)]));
  const men: Man[] = preds.map((p) => ({
    id: p.user_id, name: nameOf(p.user_id), score: `${p.home}–${p.away}`, up: fateOf.get(p.user_id) !== 'out',
    owls: jinxes.filter((j) => j.target_id === p.user_id).map((j) => nameOf(j.user_id)),
  }));
  const up = men.filter((x) => x.up), others = up.filter((x) => x.id !== meId), meUp = up.length > others.length;
  const myJinx = jinxes.find((j) => j.user_id === meId), target = myJinx && nameOf(myJinx.target_id), hit = !!myJinx && fateOf.get(myJinx.target_id) === 'out';
  const pts = d.engine.scored.get(key(meId, m.id))?.pts ?? 0;
  const canJinx = live && !meUp && !myJinx && others.length > 0;

  const title = done
    ? meUp ? t('Esatto!') : up.length > 1 ? t('Vincono in {n}', { n: up.length }) : up.length ? t('Vince {nome}', { nome: up[0].name }) : t('Tutti fuori')
    : up.length === 1 ? (meUp ? t('Solo tu') : t('Solo {nome}', { nome: up[0].name })) : up.length ? t('{n} in piedi', { n: up.length }) : preds.length ? t('Tutti fuori') : t('Nessuno in campo');
  const owl = target ? (hit ? t('Gufata riuscita: {nome} è fuori.', { nome: target }) : done ? t('Il tuo gufo non è servito: {nome} ce l\'ha fatta.', { nome: target }) : t('Stai gufando {nome}. Se cade, è merito tuo.', { nome: target })) : '';
  const text = done
    ? meUp ? others.length ? t('{n} punti, come {nomi}.', { n: pts, nomi: names(others.map((x) => x.name), t) }) : t('{n} punti. E li hai presi solo tu.', { n: pts }) : owl || (up.length ? `${t('Esatto per {nomi}', { nomi: names(up.map((x) => x.name), t) })}.` : t('Nessuno aveva detto {punti}.', { punti: `${s.home}–${s.away}` }))
    : meUp ? needText(mine!, s, home, away, t)
      : owl || (canJinx ? t(mine ? 'Sei fuori. Tocca chi vuoi gufare.' : 'Non hai pronosticato. Tocca chi vuoi gufare.') : up.length ? t('Sei fuori.') : preds.length ? t('L\'esatto non lo prende più nessuno.') : t('Qui nessuno ha fatto il pronostico.'));
  const label = done ? t('Finita') : m.status === 'PAUSED' ? t('Intervallo') : m.minute ? t('In diretta, {minuto}', { minuto: m.minute }) : m.status === 'IN_PLAY' || m.status === 'LIVE' ? t('In diretta') : t('Sta per iniziare');
  const last = done && up.length === 1 && men.length >= 3 ? { name: meUp ? d.me.username : up[0].name, score: up[0].score, match: `${home} ${away}`, fallen: men.length - 1 } : null;

  return (
    <main>
      <Arena groupId={id} matchId={m.id} home={home} away={away} h={s.home} a={s.away} label={done ? label : <Minute id={m.id} minute={m.minute} text={label} />} title={title} text={text}
        men={men} me={meId} canJinx={canJinx} last={last}>{top}</Arena>
      {jinxes.length > 0 && (
        <>
          <Section right={jinxes.length}>{t('I gufi')}</Section>
          <ul>
            {jinxes.map((j) => (
              <li key={j.user_id} className="flex justify-between gap-3 border-b border-line py-2.5 text-[15px]">
                <span>{j.user_id === meId ? <>{t('Tu gufi')} <b>{nameOf(j.target_id)}</b></> : <><b>{nameOf(j.user_id)}</b> {t('gufa')} <b>{j.target_id === meId ? t('te') : nameOf(j.target_id)}</b></>}</span>
                <span className="text-muted">{fateOf.get(j.target_id) === 'out' ? t('Riuscita') : done ? t('Fallita') : t('Per ora resiste')}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link href={`/g/${id}/panoramica/in-piedi?g=${m.matchday}`} className="btn-ghost mt-5 w-full">{t('In piedi, tutta la giornata')}</Link>
      {!meUp && mine && pts > 0 && <p className="mt-4 text-[15px] text-muted">{t(done ? 'L\'esatto è andato, ma hai preso {punti} per {cosa}.' : 'L\'esatto è andato, ma per ora prendi {punti} per {cosa}.', { punti: t(pts === 1 ? '1 punto' : '{n} punti', { n: pts }), cosa: t(d.engine.scored.get(key(meId, m.id))?.kind === 'diff' ? 'la differenza reti' : 'l\'esito') })}</p>}
    </main>
  );
}

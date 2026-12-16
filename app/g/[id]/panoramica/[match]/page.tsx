import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fate, inPlay, isVoid, needText, names, scoreNow } from '@/lib/alive';
import { isFinished, isLocked, key } from '@/lib/engine';
import { fmtKickoff, fmtTime } from '@/lib/format';
import { getGroupData } from '@/lib/group';
import { getJinxes } from '@/lib/jinx';
import { Section } from '@/components/ui';
import { Arena, type Man } from './Arena';

export const metadata = { title: 'In piedi' };

export default async function MatchPage({ params }: { params: Promise<{ id: string; match: string }> }) {
  const { id, match } = await params;
  const d = await getGroupData(id);
  const m = d.matches.find((x) => x.id === Number(match));
  if (!m) notFound();
  const home = m.home?.short_name ?? m.home?.name ?? 'Casa', away = m.away?.short_name ?? m.away?.name ?? 'Ospiti';
  const back = `/g/${id}/panoramica?g=${m.matchday}`;
  const meId = d.me.userId, nameOf = (u: string) => (u === meId ? 'Tu' : d.memberById.get(u)?.username ?? '');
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
          <h1 className="display mt-3 text-[46px]">{isVoid(m) ? 'Rinviata' : `Alle ${fmtTime(m.kickoff)}`}</h1>
          <p className="mt-4 text-[17px]">{isVoid(m) ? 'Questa partita non conta.' : `${fmtKickoff(m.kickoff)}. Gli altri li scopri al fischio d'inizio.`}</p>
          {mine && !isVoid(m) && <p className="mt-2 text-[17px] font-semibold">Tu hai detto {mine.home}–{mine.away}</p>}
          {open && !isVoid(m) && <Link href={`/g/${id}/pronostici?g=${m.matchday}`} className="btn-primary mt-6 w-full">{mine ? 'Cambia pronostico' : 'Fai il pronostico'}</Link>}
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
    ? meUp ? 'Esatto!' : up.length > 1 ? `Vincono in ${up.length}` : up.length ? `Vince ${up[0].name}` : 'Tutti fuori'
    : up.length === 1 ? (meUp ? 'Solo tu' : `Solo ${up[0].name}`) : up.length ? `${up.length} in piedi` : preds.length ? 'Tutti fuori' : 'Nessuno in campo';
  const owl = target ? (hit ? `Gufata riuscita: ${target} è fuori.` : done ? `Il tuo gufo non è servito: ${target} ce l'ha fatta.` : `Stai gufando ${target}. Se cade, è merito tuo.`) : '';
  const text = done
    ? meUp ? `${pts} punti${others.length ? `, come ${names(others.map((x) => x.name))}` : '. E li hai presi solo tu'}.` : owl || (up.length ? `Esatto per ${names(up.map((x) => x.name))}.` : `Nessuno aveva detto ${s.home}–${s.away}.`)
    : meUp ? needText(mine!, s, home, away)
      : owl || (canJinx ? `${mine ? 'Sei fuori' : 'Non hai pronosticato'}. Tocca chi vuoi gufare.` : up.length ? 'Sei fuori.' : preds.length ? 'L\'esatto non lo prende più nessuno.' : 'Qui nessuno ha fatto il pronostico.');
  const label = done ? 'Finita' : m.status === 'PAUSED' ? 'Intervallo' : m.minute ? `In diretta, ${m.minute}` : m.status === 'IN_PLAY' || m.status === 'LIVE' ? 'In diretta' : 'Sta per iniziare';
  const last = done && up.length === 1 && men.length >= 3 ? { name: meUp ? d.me.username : up[0].name, score: up[0].score, match: `${home} ${away}`, fallen: men.length - 1 } : null;

  return (
    <main>
      <Arena groupId={id} matchId={m.id} home={home} away={away} h={s.home} a={s.away} label={label} title={title} text={text}
        men={men} me={meId} canJinx={canJinx} last={last}>{top}</Arena>
      {jinxes.length > 0 && (
        <>
          <Section right={jinxes.length}>I gufi</Section>
          <ul>
            {jinxes.map((j) => (
              <li key={j.user_id} className="flex justify-between gap-3 border-b border-line py-2.5 text-[15px]">
                <span>{j.user_id === meId ? <>Tu gufi <b>{nameOf(j.target_id)}</b></> : <><b>{nameOf(j.user_id)}</b> gufa <b>{j.target_id === meId ? 'te' : nameOf(j.target_id)}</b></>}</span>
                <span className="text-muted">{fateOf.get(j.target_id) === 'out' ? 'Riuscita' : done ? 'Fallita' : 'Per ora resiste'}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link href={`/g/${id}/panoramica/in-piedi?g=${m.matchday}`} className="btn-ghost mt-5 w-full">In piedi, tutta la giornata</Link>
      {!meUp && mine && pts > 0 && <p className="mt-4 text-[15px] text-muted">L&apos;esatto è andato, ma {done ? 'hai preso' : 'per ora prendi'} {pts} {pts === 1 ? 'punto' : 'punti'} per {d.engine.scored.get(key(meId, m.id))?.kind === 'diff' ? 'la differenza reti' : 'l\'esito'}.</p>}
    </main>
  );
}

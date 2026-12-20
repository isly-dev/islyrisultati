import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Section } from '@/components/ui';
import { Turf, type Spot } from '@/components/Turf';
import { euro, fmtDay, fmtTime, inline } from '@/lib/format';
import { lineup, missingText, seats, share, type Player } from '@/lib/pickup';
import { getInvites, getPickup, getVotes, inviteName, viewer } from '@/lib/pickupServer';
import { telHref } from '@/lib/booking';
import { Answer, AutoRefresh, Field, Invites, CancelCourt, Organizer, Score, ShareButton, Votes } from './controls';
import { getT } from '@/lib/lang';
import { LangSwitch } from '@/components/Lang';

const load = cache(getPickup);
type Props = { params: Promise<{ code: string }> };

/** L'anteprima che si vede in chat su WhatsApp. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT();
  const p = await load((await params).code);
  if (!p) return { title: t('Partita non trovata') };
  const title = `${t('Calcetto')} ${inline(fmtDay(p.kickoff, t.lang), t.lang)}, ${fmtTime(p.kickoff)}`;
  const description = p.cancelled ? t('Partita annullata') : [missingText(lineup(p).missing, t), p.place].filter(Boolean).join(' · ');
  return { title, description, robots: { index: false }, openGraph: { title, description, type: 'website', locale: t.lang === 'it' ? 'it_IT' : 'en_GB' } };
}

export default async function PickupPage({ params, searchParams }: Props & { searchParams: Promise<{ cambiata?: string; per?: string }> }) {
  const [{ code }, { cambiata, per }] = await Promise.all([params, searchParams]);
  const t = await getT();
  const [p, who] = await Promise.all([load(code), viewer()]);
  if (!p) notFound();

  const l = lineup(p);
  const isMe = (x: Player) => (!!who.userId && x.user_id === who.userId) || (!!who.guestId && x.guest_id === who.guestId);
  // se uno ha risposto da ospite e poi con l'account, vale l'account
  const me = p.players.find((x) => who.userId && x.user_id === who.userId) ?? p.players.find(isMe) ?? null;
  const host = p.players.find((x) => x.user_id === p.owner_id)?.name;
  const mine = p.owner_id === who.userId;
  // i nomi scritti da chi organizza li vede solo lui
  const token = /^[0-9a-f]{12}$/.test(per ?? '') ? per! : null;
  const [invites, invitedAs] = await Promise.all([mine ? getInvites(code, p.owner_id) : [], token && !me ? inviteName(code, token) : null]);
  const known = new Map(invites.map((i) => [i.player, i.name]));
  const alias = (x: Player) => { const n = known.get(x.id); return n && n.toLowerCase() !== x.name.toLowerCase() ? n : null; };
  const named = (x: Player) => (alias(x) ? `${x.name} (${alias(x)})` : x.name);
  const started = +new Date(p.kickoff) <= Date.now();
  const open = !started && !p.cancelled;
  const waitingAt = me ? l.waiting.indexOf(me) + 1 : 0;
  // i voti si aprono un'ora dopo l'inizio
  const votes = !p.cancelled && +new Date(p.kickoff) + 3600_000 <= Date.now() ? await getVotes(code, who.userId, who.guestId) : null;

  const asked = p.booking?.status === 'requested', confirmed = p.booking?.status === 'confirmed';
  const field = p.booked ? t('Prenotato') : asked ? t('In attesa del gestore') : t('Da prenotare');

  const title = p.cancelled ? t('Annullata')
    : started ? t('Si gioca')
      : me?.going ? (waitingAt ? t('In lista') : t('Ci sei!'))
        : me ? t('Non ci sei')
          : l.missing ? t('Manchi tu') : t('Al completo');
  const each = share(p.price, p.size, t.lang);

  const placed = seats(p), count = l.teams.map((x) => x.length);
  const yours = open && !me ? (count[0] <= count[1] ? 0 : 1) : null; // il primo posto vuoto è il tuo
  const teams = placed.map((team, side) => team.map((x, i): Spot => (x
    ? { name: x.name, look: x === me ? 'tu' : side ? 'scuri' : 'chiari' }
    : side === yours && i === team.indexOf(null) ? { name: t('Tu?'), look: 'vuoto' } : { name: t('Libero'), look: 'vuoto', quiet: true }))) as [Spot[], Spot[]];

  const when = `${fmtDay(p.kickoff, t.lang)}, ${fmtTime(p.kickoff)}`;
  const inviteText = `${t('Calcetto')} ${inline(when, t.lang)}${p.place ? `, ${p.place}` : ''}. ${missingText(l.missing, t)}: ${t('rispondi qui')}`;
  return (
    <main>
      {open && <AutoRefresh />}
      <section className="turf -mx-[18px] px-[18px] pb-4 pt-4 text-center">
        {who.userId
          ? <p className="text-left"><Link href="/partitella" className="inline-flex min-h-[44px] items-center text-[15px] font-semibold">‹ {t('Partitella')}</Link></p>
          : <p className="pb-2 pt-1 text-[17px] font-semibold">{host ? t('{nome} ti invita a calcetto', { nome: host }) : t('Ti hanno invitato a calcetto')}</p>}
        <h1 className="display text-[clamp(44px,14vw,58px)]">{title}</h1>
        <p className="mt-4 text-[17px] leading-snug">
          {when}<br />
          {[p.place ?? t('Campo da decidere'), each && t('{prezzo} a testa', { prezzo: each })].filter(Boolean).join(', ')}
        </p>
        {waitingAt > 0 && <p className="mt-2 font-semibold">{t('Sei il numero {n} in attesa: se qualcuno rinuncia entri tu.', { n: waitingAt })}</p>}
        {open && <Answer key={me?.name ?? ''} code={code} going={me ? me.going : null} invite={token} name={me?.name ?? invitedAs ?? who.username ?? ''} full={!l.missing} />}
        <div className="mt-4">{mine && open && l.missing > 0 ? <Field code={code} teams={teams} text={inviteText} /> : <Turf teams={teams} label={t('In campo')} />}</div>
        {p.score ? <p className="mt-2 font-cond text-[28px] font-bold tabular-nums">{t('Chiari')} {p.score[0]}–{p.score[1]} {t('Scuri')}</p>
          : <p className="mt-2 text-[17px] font-semibold">{t('{n} su {totale}', { n: l.playing.length, totale: p.size })}. {missingText(l.missing, t)}</p>}
      </section>

      {mine && started && !p.cancelled && <Score code={code} score={p.score ?? null} />}
      {mine && started && !p.cancelled && <Link href={`/partitella/nuova?rigioca=${code}`} className="btn-primary mt-4 w-full">{t('Rigioca la settimana prossima')}</Link>}
      {votes && <Votes code={code} v={votes} players={l.playing.map(({ id, name }) => ({ id, name }))} owner={mine} closes={`${inline(fmtDay(votes.closes, t.lang), t.lang)}, ${fmtTime(votes.closes)}`} />}
      {mine && open && cambiata && <p role="status" className="mt-4 text-[15px] font-semibold">{t('Partita cambiata. Manda di nuovo il link al gruppo: chi ha risposto senza account non riceve avvisi.')}</p>}
      {open && <ShareButton text={inviteText} main={mine && (l.missing > 0 || !!cambiata)} />}

      <Section right={`${l.playing.length}/${p.size}`}>{t('Chi viene')}</Section>
      <ol>
        {l.playing.map((x, i) => (
          <li key={x.id} className="flex min-h-[44px] items-center gap-3 border-b border-line">
            <span aria-hidden className="w-6 shrink-0 text-right font-cond text-lg tabular-nums text-muted">{i + 1}</span>
            <span className={`min-w-0 truncate ${x === me ? 'font-bold text-accent' : 'font-semibold'}`}>{x.name}{alias(x) && <span className="ml-2 text-sm font-normal text-muted">{alias(x)}</span>}</span>
            {x.user_id === p.owner_id && <span className="ml-auto shrink-0 text-sm text-muted">{t('Organizza')}</span>}
          </li>
        ))}
      </ol>
      {!l.playing.length && <p className="py-2 text-muted">{t('Ancora nessuno.')}</p>}
      {mine && open && <Invites code={code} text={inviteText} waiting={invites.filter((i) => !i.player)} />}
      {l.waiting.length > 0 && <><Section right={l.waiting.length}>{t('In lista d\'attesa')}</Section><p className="py-1">{l.waiting.map(named).join(', ')}</p></>}
      {l.out.length > 0 && <><Section right={l.out.length}>{t('Non vengono')}</Section><p className="py-1 text-muted">{l.out.map(named).join(', ')}</p></>}

      {mine && open && !p.place && <><Section>{t('Campo')}</Section><Link href={`/p/${code}/modifica`} className="btn-ghost mt-3 w-full">{t('Scegli il campo')}</Link></>}
      {(p.place || p.phone) && (
        <>
          <Section right={field}>{t('Campo')}</Section>
          <div className="card my-3">
            <p className="font-semibold">{p.place}{(asked || confirmed) && `, ${p.booking!.court}`}</p>
            {p.address && <p className="text-sm text-muted">{p.address}, {p.city}</p>}
            {p.price != null && p.price > 0 && <p className="text-sm text-muted">{t('{prezzo} in tutto, si paga al campo in contanti', { prezzo: euro(p.price, t.lang) })}</p>}
            {mine && open && asked && <p className="mt-2 text-[15px]">{t('L\'orario è tenuto per te. Se il gestore non risponde, chiamalo.')}</p>}
            {mine && open && p.booking?.status === 'declined' && <p className="mt-2 text-[15px] font-semibold text-danger">{t('Il gestore non può darti quest\'orario. Scegline un altro.')}</p>}
            {mine && open && p.managed && !asked && !confirmed && !p.booked && <Link href={`/campi/${p.pitch_id}?partita=${code}`} className="btn-primary mt-3 w-full">{t('Vedi gli orari liberi')}</Link>}
            {(p.phone || p.address) && (
              <div className="mt-3 flex gap-2.5">
                {p.phone && <a href={telHref(p.phone)} className="btn-ghost flex-1">{t('Chiama')}</a>}
                {p.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.address}, ${p.city}`)}`} target="_blank" rel="noreferrer" className="btn-ghost flex-1">{t('Mappa')}</a>}
              </div>
            )}
            {mine && open && (asked || confirmed) && <CancelCourt code={code} />}
          </div>
        </>
      )}


      {mine && open && (
        <Organizer code={code} booked={p.booked} manual={!p.managed && !!p.place} canShuffle={l.playing.length > 1}
          players={p.players.filter((x) => x !== me).map((x) => ({ id: x.id, name: named(x) }))} />
      )}

      {!who.userId && me && (
        <>
          <Section>{t('E adesso?')}</Section>
          <p className="mb-3 mt-1 text-[15px] text-muted">{t('Con un account crei le tue partite e giochi ai risultati con gli amici.')}</p>
          <div className="space-y-3">
            <Link href={`/login?next=${encodeURIComponent('/nuovo')}`} className="btn-ghost w-full">{t('Gioca ai risultati')}</Link>
            <Link href="/scarica" className="btn-ghost w-full">{t('Scarica l\'app')}</Link>
          </div>
        </>
      )}
      {!who.userId && <LangSwitch />}
    </main>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Section } from '@/components/ui';
import { Turf, type Spot } from '@/components/Turf';
import { fmtDay, fmtTime } from '@/lib/format';
import { lineup, missingText, share, type Player } from '@/lib/pickup';
import { getPickup, viewer } from '@/lib/pickupServer';
import { telHref } from '@/lib/booking';
import { Answer, AutoRefresh, CancelCourt, Organizer, ShareButton } from './controls';

const load = cache(getPickup);
type Props = { params: Promise<{ code: string }> };

/** L'anteprima che si vede in chat su WhatsApp. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).code);
  if (!p) return { title: 'Partita non trovata' };
  const title = `Calcetto ${fmtDay(p.kickoff).toLowerCase()}, ${fmtTime(p.kickoff)}`;
  const description = p.cancelled ? 'Partita annullata' : [missingText(lineup(p).missing), p.place].filter(Boolean).join(' · ');
  return { title, description, robots: { index: false }, openGraph: { title, description, type: 'website', locale: 'it_IT' } };
}

export default async function PickupPage({ params }: Props) {
  const { code } = await params;
  const [p, who] = await Promise.all([load(code), viewer()]);
  if (!p) notFound();

  const l = lineup(p);
  const isMe = (x: Player) => (!!who.userId && x.user_id === who.userId) || (!!who.guestId && x.guest_id === who.guestId);
  // se uno ha risposto da ospite e poi con l'account, vale l'account
  const me = p.players.find((x) => who.userId && x.user_id === who.userId) ?? p.players.find(isMe) ?? null;
  const host = p.players.find((x) => x.user_id === p.owner_id)?.name;
  const mine = p.owner_id === who.userId;
  const started = +new Date(p.kickoff) <= Date.now();
  const open = !started && !p.cancelled;
  const waitingAt = me ? l.waiting.indexOf(me) + 1 : 0;

  const asked = p.booking?.status === 'requested', confirmed = p.booking?.status === 'confirmed';
  const field = p.booked ? 'Prenotato' : asked ? 'In attesa del gestore' : 'Da prenotare';

  const title = p.cancelled ? 'Annullata'
    : started ? 'Si gioca'
      : me?.going ? (waitingAt ? 'In lista' : 'Ci sei!')
        : me ? 'Non ci sei'
          : l.missing ? 'Manchi tu' : 'Al completo';
  const each = share(p.price, p.size);

  let invite = open && !me; // il primo posto vuoto è il tuo
  const teams = l.teams.map((team, side) => {
    const full: Spot[] = team.map((x) => ({ name: x.name, look: x === me ? 'tu' : side ? 'scuri' : 'chiari' }));
    return full;
  }) as [Spot[], Spot[]];
  const first = teams[0].length <= teams[1].length ? 0 : 1;
  for (const side of [first, 1 - first]) {
    while (teams[side].length < p.size / 2) {
      teams[side].push({ name: invite ? 'Tu?' : 'Libero', look: 'vuoto' });
      invite = false;
    }
  }

  const when = `${fmtDay(p.kickoff)}, ${fmtTime(p.kickoff)}`;
  return (
    <>
    <main className={open ? 'pb-24' : ''}>
      {open && <AutoRefresh />}
      <section className="turf -mx-[18px] px-[18px] pb-4 pt-4 text-center">
        {who.userId
          ? <p className="text-left"><Link href="/partitella" className="inline-flex min-h-[44px] items-center text-[15px] font-semibold">‹ Partitella</Link></p>
          : <p className="pb-2 pt-1 text-[17px] font-semibold">{host ? `${host} ti invita a calcetto` : 'Ti hanno invitato a calcetto'}</p>}
        <h1 className="display text-[clamp(44px,14vw,58px)]">{title}</h1>
        <p className="mt-4 text-[17px] leading-snug">
          {when}<br />
          {[p.place ?? 'Campo da decidere', each && `${each} a testa`].filter(Boolean).join(', ')}
        </p>
        {waitingAt > 0 && <p className="mt-2 font-semibold">Sei il numero {waitingAt} in attesa: se qualcuno rinuncia entri tu.</p>}
        <div className="mt-4"><Turf teams={teams} /></div>
        <p className="mt-2 text-[17px] font-semibold">{l.playing.length} su {p.size}. {missingText(l.missing)}</p>
      </section>

      {open && <ShareButton text={`Calcetto ${when.toLowerCase()}${p.place ? `, ${p.place}` : ''}. ${missingText(l.missing)}: rispondi qui`} main={mine && l.missing > 0} />}

      {(p.place || p.phone) && (
        <>
          <Section right={field}>Campo</Section>
          <div className="card my-3">
            <p className="font-semibold">{p.place}{(asked || confirmed) && `, ${p.booking!.court}`}</p>
            {p.address && <p className="text-sm text-muted">{p.address}, {p.city}</p>}
            {p.price != null && p.price > 0 && <p className="text-sm text-muted">{p.price} € in tutto, si paga al campo</p>}
            {mine && open && asked && <p className="mt-2 text-[15px]">L&apos;orario è tenuto per te. Se il gestore non risponde, chiamalo.</p>}
            {mine && open && p.booking?.status === 'declined' && <p className="mt-2 text-[15px] font-semibold text-danger">Il gestore non può darti quest&apos;orario. Scegline un altro.</p>}
            {mine && open && p.managed && !asked && !confirmed && !p.booked && <Link href={`/campi/${p.pitch_id}?partita=${code}`} className="btn-primary mt-3 w-full">Vedi gli orari liberi</Link>}
            {(p.phone || p.address) && (
              <div className="mt-3 flex gap-2.5">
                {p.phone && <a href={telHref(p.phone)} className="btn-ghost flex-1">Chiama</a>}
                {p.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.address}, ${p.city}`)}`} target="_blank" rel="noreferrer" className="btn-ghost flex-1">Mappa</a>}
              </div>
            )}
            {mine && open && (asked || confirmed) && <CancelCourt code={code} />}
          </div>
        </>
      )}

      {l.waiting.length > 0 && <><Section right={l.waiting.length}>In lista d&apos;attesa</Section><p className="py-1">{l.waiting.map((x) => x.name).join(', ')}</p></>}
      {l.out.length > 0 && <><Section right={l.out.length}>Non vengono</Section><p className="py-1 text-muted">{l.out.map((x) => x.name).join(', ')}</p></>}

      {mine && open && (
        <Organizer code={code} booked={p.booked} manual={!p.managed} canShuffle={l.playing.length > 1}
          players={p.players.filter((x) => x !== me).map((x) => ({ id: x.id, name: x.name }))} />
      )}

      {!who.userId && me && (
        <>
          <Section>E adesso?</Section>
          <p className="mb-3 mt-1 text-[15px] text-muted">Con un account crei le tue partite e giochi ai risultati con gli amici.</p>
          <div className="space-y-3">
            <Link href={`/login?next=${encodeURIComponent('/nuovo')}`} className="btn-ghost w-full">Gioca ai risultati</Link>
            <Link href="/scarica" className="btn-ghost w-full">Scarica l&apos;app</Link>
          </div>
        </>
      )}
    </main>
    {/* fuori da main: la sua animazione sposterebbe la barra fissa */}
    {open && <Answer key={me?.name ?? ''} code={code} going={me ? me.going : null} name={me?.name ?? who.username ?? ''} full={!l.missing} />}
    </>
  );
}

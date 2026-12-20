import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Header } from '@/components/ui';
import { DayStrip, longDay } from '@/components/DayStrip';
import { addDays, asDay, BOOK_DAYS, telHref } from '@/lib/booking';
import { getDay, isId, listTournaments } from '@/lib/bookingServer';
import { PitchInfo, TournamentList } from '@/components/PitchInfo';
import { Section } from '@/components/ui';
import { romeDate } from '@/lib/format';
import { cleanName } from '@/lib/pickup';
import { getPickup, getPitches, viewer } from '@/lib/pickupServer';
import { AutoRefresh } from '@/app/p/[code]/controls';
import { Slots } from './Slots';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Prenota il campo');

export default async function PitchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ giorno?: string; partita?: string }> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  if (!isId(id)) notFound();
  const t = await getT();
  const [pitches, who, pickup, cups] = await Promise.all([getPitches(), viewer(), q.partita ? getPickup(q.partita) : null, listTournaments(id)]);
  const pitch = pitches.find((p) => p.id === id);
  if (!pitch) notFound();
  const mine = pickup && who.userId && pickup.owner_id === who.userId ? pickup : null;

  const today = romeDate();
  const days = Array.from({ length: BOOK_DAYS }, (_, i) => addDays(today, i));
  const own = mine ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date(mine.kickoff)) : null;
  const day = [asDay(q.giorno), own].find((d) => d && days.includes(d)) ?? today;
  const { courts, slots } = pitch.managed ? await getDay(id, day) : { courts: [], slots: [] };
  const here = (d: string) => `/campi/${id}?giorno=${d}${mine ? `&partita=${mine.code}` : ''}`;

  return (
    <main className="pb-24">
      {pitch.managed && <AutoRefresh />}
      <Header title={pitch.name} back={mine ? `/p/${mine.code}` : '/campi'} />
      <p className="mb-3 text-[15px] text-muted">{[pitch.address, pitch.city].filter(Boolean).join(', ')}</p>
      {!mine && <PitchInfo photos={pitch.photos} features={pitch.features} description={pitch.description} />}
      {mine && <p className="mb-3 text-[15px]">{t('Scegli l\'orario per la tua partita. Chi ha già risposto resta dentro: se cambi giorno o ora, avvisa il gruppo.')}</p>}
      {pitch.managed ? (
        <>
          <DayStrip days={days} active={day} href={here} />
          <h2 className="display mb-1 mt-4 text-[34px]">{longDay(day, t.lang)}</h2>
          <Slots key={day} courts={courts} slots={slots} code={mine?.code ?? null} logged={!!who.userId}
            name={cleanName(who.username)} here={here(day)} />
        </>
      ) : <p className="my-5">{t('Questo campo non si prenota ancora dall\'app.')}</p>}
      {pitch.phone && <p className="mt-6 text-[15px] text-muted">{t('Hai bisogno d\'altro?')} <a className="font-semibold text-ink underline" href={telHref(pitch.phone)}>{t('Chiama il {numero}', { numero: pitch.phone })}</a></p>}
      {!pitch.managed && <Link href={`/partitella/nuova?campo=${id}`} className="btn-ghost mt-4 w-full">{t('Gioca qui')}</Link>}
      {!mine && cups.length > 0 && <><Section>{t('Tornei')}</Section><TournamentList items={cups} showPitch={false} /></>}
    </main>
  );
}

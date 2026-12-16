import Link from 'next/link';
import { Header } from '@/components/ui';
import { DayStrip, longDay } from '@/components/DayStrip';
import { AutoRefresh } from '@/app/p/[code]/controls';
import { PushSettings } from '@/components/PushSettings';
import { addDays, asDay } from '@/lib/booking';
import { getManagerDay, managedPitch } from '@/lib/bookingServer';
import { euro, romeDate } from '@/lib/format';
import { Calendar, Requests } from './Calendar';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Il tuo campo');

export default async function ManagerPage({ searchParams }: { searchParams: Promise<{ campo?: string; giorno?: string }> }) {
  const q = await searchParams;
  const t = await getT();
  const { user, pitches, pitch } = await managedPitch(q.campo);
  const today = romeDate(), day = asDay(q.giorno) ?? today;
  const { slots, bookings } = await getManagerDay(user, pitch.id, day);
  const rome = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' });
  const todays = bookings.filter((b) => rome.format(new Date(b.start)) === day);
  const taken = todays.filter((b) => b.status === 'confirmed');
  // la striscia parte da oggi, o dal giorno aperto se è fuori
  const from = day < today || day > addDays(today, 20) ? addDays(day, -2) : today;
  return (
    <main>
      <AutoRefresh />
      <Header title={pitch.name} back="/" />
      {pitches.length > 1 && (
        <nav aria-label={t('Centro')} className="mb-3 flex flex-wrap gap-2">
          {pitches.map((p) => <Link key={p.id} href={`/gestore?campo=${p.id}`} aria-current={p.id === pitch.id} className={`chip inline-flex min-h-[44px] items-center ${p.id === pitch.id ? '!border-accent' : ''}`}>{p.name}</Link>)}
        </nav>
      )}
      {!pitch.managed && (
        <div className="card mb-4">
          <p className="mb-3 font-semibold">{t('Il tuo campo non è ancora prenotabile dall\'app.')}</p>
          <Link href={`/gestore/impostazioni?campo=${pitch.id}`} className="btn-primary w-full">{t('Imposta campi e orari')}</Link>
        </div>
      )}
      <Requests bookings={bookings.filter((b) => b.status === 'requested' && +new Date(b.start) > Date.now())} />
      <DayStrip days={Array.from({ length: 21 }, (_, i) => addDays(from, i))} active={day} href={(d) => `/gestore?campo=${pitch.id}&giorno=${d}`} />
      <h2 className="display mt-4 text-[34px]">{longDay(day, t.lang)}</h2>
      {slots.length > 0 && <p className="mb-4 mt-2"><b>{t(taken.length === 1 ? '1 orario preso su {totale}.' : '{n} orari presi su {totale}.', { n: taken.length, totale: slots.length })}</b> {t('Incasso previsto {prezzo}.', { prezzo: euro(taken.reduce((a, b) => a + b.price, 0), t.lang) })}</p>}
      <Calendar key={day} courts={pitch.courts} slots={slots} bookings={todays} now={Date.now()} />
      <div className="mt-7 space-y-3">
        <Link href={`/gestore/impostazioni?campo=${pitch.id}`} className="btn-ghost w-full">{t('Campi e orari')}</Link>
        <PushSettings compact />
      </div>
    </main>
  );
}

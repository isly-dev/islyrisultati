import Link from 'next/link';
import { Header } from '@/components/ui';
import { longDay } from '@/components/DayStrip';
import { AutoRefresh } from '@/app/p/[code]/controls';
import { addDays, asDay } from '@/lib/booking';
import { getManagerDay, managedPitch } from '@/lib/bookingServer';
import { euro, romeDate } from '@/lib/format';
import { Calendar, DayToggle, Requests } from '../Calendar';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Il tuo campo');

/** Un giorno del calendario: frecce per il giorno prima e dopo, il mese a un tocco. */
export default async function ManagerDay({ searchParams }: { searchParams: Promise<{ campo?: string; giorno?: string }> }) {
  const q = await searchParams;
  const t = await getT();
  const { user, pitch } = await managedPitch(q.campo);
  const day = asDay(q.giorno) ?? romeDate();
  const { slots, bookings } = await getManagerDay(user, pitch.id, day);
  const rome = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' });
  const todays = bookings.filter((b) => rome.format(new Date(b.start)) === day);
  const taken = todays.filter((b) => b.status === 'confirmed');
  const open = slots.filter((s) => !s.closed);
  const go = (d: string) => `/gestore/giorno?campo=${pitch.id}&giorno=${d}`;
  const arrow = 'grid h-11 w-11 place-items-center rounded-full border border-line bg-paper font-cond text-2xl';
  return (
    <main>
      <AutoRefresh />
      <Header title={pitch.name} back={`/gestore/calendario?campo=${pitch.id}&mese=${day.slice(0, 7)}`} />
      <Requests bookings={bookings.filter((b) => b.status === 'requested' && +new Date(b.start) > Date.now() && rome.format(new Date(b.start)) !== day)} />
      <div className="mt-2 flex items-center justify-between gap-2">
        <Link href={go(addDays(day, -1))} aria-label={t('Giorno prima')} className={arrow}>‹</Link>
        <h2 className="display text-center text-[28px] leading-none">{longDay(day, t.lang)}</h2>
        <Link href={go(addDays(day, 1))} aria-label={t('Giorno dopo')} className={arrow}>›</Link>
      </div>
      {open.length > 0 && <p className="mb-4 mt-3 text-center text-[15px]"><b>{t(taken.length === 1 ? '1 orario preso su {totale}.' : '{n} orari presi su {totale}.', { n: taken.length, totale: open.length })}</b> {t('Incasso previsto {prezzo}.', { prezzo: euro(taken.reduce((a, b) => a + b.price, 0), t.lang) })}</p>}
      {!open.length && slots.length > 0 && <p className="mb-4 mt-3 text-center font-semibold text-muted">{t('Giorno chiuso: chi gioca non lo vede.')}</p>}
      <Calendar key={day} pitch={pitch.id} courts={pitch.courts} slots={slots} bookings={todays} now={Date.now()} />
      {slots.length > 0 && <div className="mt-6"><DayToggle pitch={pitch.id} day={day} closed={!open.length} /></div>}
    </main>
  );
}

import Link from 'next/link';
import { Header } from '@/components/ui';
import { addMonths, asMonth, monthGrid } from '@/lib/booking';
import { getMonth, managedPitch } from '@/lib/bookingServer';
import { dayPart, euro, romeDate } from '@/lib/format';
import { getT, pageTitle } from '@/lib/lang';
import type { Key } from '@/lib/i18n';

export const generateMetadata = pageTitle('Calendario');
const DAYS: Key[] = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

/** Il mese, come il calendario di chi ospita: quanto è pieno ogni giorno, le richieste, i giorni chiusi. */
export default async function ManagerMonth({ searchParams }: { searchParams: Promise<{ campo?: string; mese?: string }> }) {
  const q = await searchParams;
  const t = await getT();
  const { user, pitch } = await managedPitch(q.campo);
  const today = romeDate(), month = asMonth(q.mese) ?? today.slice(0, 7);
  const days = await getMonth(user, pitch.id, month);
  const by = new Map(days.map((d) => [d.day, d]));
  const total = days.reduce((a, d) => a + d.revenue, 0), booked = days.reduce((a, d) => a + d.booked, 0);
  const go = (m: string) => `/gestore/calendario?campo=${pitch.id}&mese=${m}`;
  const arrow = 'grid h-11 w-11 place-items-center rounded-full border border-line bg-paper font-cond text-2xl';
  return (
    <main>
      <Header title={t('Calendario')} back={`/gestore?campo=${pitch.id}`} />
      <div className="mt-1 flex items-center justify-between gap-2">
        <Link href={go(addMonths(month, -1))} aria-label={t('Mese prima')} className={arrow}>‹</Link>
        <h2 className="display text-[30px] leading-none">{dayPart(`${month}-01`, t.lang, { month: 'long', year: 'numeric' })}</h2>
        <Link href={go(addMonths(month, 1))} aria-label={t('Mese dopo')} className={arrow}>›</Link>
      </div>
      <p className="mb-3 mt-2 text-center text-[15px] text-muted">{t(booked === 1 ? '1 partita, {prezzo}' : '{n} partite, {prezzo}', { n: booked, prezzo: euro(total, t.lang) })}</p>
      <div className="grid grid-cols-7 gap-1 text-center text-[12px] font-semibold uppercase text-muted">{DAYS.map((d) => <span key={d}>{t(d)}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {monthGrid(month).flat().map((d, i) => {
          if (!d) return <span key={i} />;
          const x = by.get(d), past = d < today, shut = !x?.slots, full = !!x?.slots && x.taken >= x.slots;
          return (
            <Link key={d} href={`/gestore/giorno?campo=${pitch.id}&giorno=${d}`} aria-current={d === today ? 'date' : undefined}
              aria-label={`${dayPart(d, t.lang, { weekday: 'long', day: 'numeric', month: 'long' })}: ${shut ? t('Chiuso') : t('{n} su {totale} presi', { n: x!.taken, totale: x!.slots })}${x?.requests ? `, ${t('{n} da confermare', { n: x.requests })}` : ''}`}
              className={`relative flex aspect-[4/5] flex-col justify-between border p-1 text-left [border-radius:10px] ${d === today ? 'border-accent border-2' : 'border-line'} ${shut ? 'bg-tint text-muted [background-image:repeating-linear-gradient(135deg,transparent_0_6px,rgb(var(--line)/.6)_6px_8px)]' : 'bg-paper'} ${past ? 'opacity-55' : ''}`}>
              <b className="text-[15px] leading-none">{Number(d.slice(8))}</b>
              {x?.requests ? <i aria-hidden className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-accent" /> : null}
              {!shut && (
                <span className="block">
                  <span className="block text-[11px] font-semibold leading-tight tabular-nums">{x!.taken}/{x!.slots}</span>
                  <span aria-hidden className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-tint"><span className={`block h-full ${full ? 'bg-ink' : 'bg-accent'}`} style={{ width: `${Math.round((x!.taken / x!.slots) * 100)}%` }} /></span>
                </span>
              )}
              {shut && <span className="text-[10px] font-semibold leading-tight">{t('Chiuso')}</span>}
            </Link>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
        <li className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-2.5 rounded-full bg-accent" />{t('Richieste da confermare')}</li>
        <li className="flex items-center gap-1.5"><i aria-hidden className="h-2.5 w-4 rounded bg-tint [background-image:repeating-linear-gradient(135deg,transparent_0_3px,rgb(var(--line))_3px_4px)]" />{t('Chiuso')}</li>
      </ul>
      <Link href={`/gestore/regole?campo=${pitch.id}`} className="btn-ghost mt-5 w-full">{t('Prezzi e chiusure')}</Link>
    </main>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Header, Section } from '@/components/ui';
import { longDay } from '@/components/DayStrip';
import { AutoRefresh } from '@/app/p/[code]/controls';
import { PushSettings } from '@/components/PushSettings';
import type { Booking } from '@/lib/booking';
import { getManagerDay, getUpcoming, managedPitch } from '@/lib/bookingServer';
import { euro, fmtTime, romeDate } from '@/lib/format';
import { Requests } from './Calendar';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Il tuo campo');

/** "Oggi", come per chi ospita su Airbnb: richieste, partite di oggi e dei prossimi giorni, incasso. Il calendario è a un tocco. */
export default async function ManagerPage({ searchParams }: { searchParams: Promise<{ campo?: string; giorno?: string }> }) {
  const q = await searchParams;
  if (q.giorno) redirect(`/gestore/giorno?${new URLSearchParams(q as Record<string, string>)}`); // link vecchi e notifiche
  const t = await getT();
  const { user, pitches, pitch } = await managedPitch(q.campo);
  const today = romeDate();
  const [{ bookings: all }, next] = await Promise.all([getManagerDay(user, pitch.id, today), getUpcoming(user, pitch.id)]);
  const rome = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' });
  const dayOf = (b: Booking) => rome.format(new Date(b.start));
  const confirmed = next.filter((b) => b.status === 'confirmed');
  const days = [...new Set(confirmed.map(dayOf))];
  const row = (b: Booking) => (
    <Link key={b.id} href={`/gestore/giorno?campo=${pitch.id}&giorno=${dayOf(b)}`} className="grid min-h-[56px] grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line py-2">
      <b className="font-cond text-xl tabular-nums">{fmtTime(b.start)}</b>
      <span className="min-w-0"><b className="block truncate font-semibold">{b.name}</b><small className="text-sm text-muted">{[pitch.courts.length > 1 && b.court_name, b.source === 'app' ? t('App') : b.series ? t('Ogni settimana') : t('Telefono')].filter(Boolean).join(' · ')}</small></span>
      <span className="text-[15px] tabular-nums">{euro(b.price, t.lang)}</span>
    </Link>
  );
  return (
    <main>
      <AutoRefresh />
      <Header title={pitch.name} back="/" />
      {pitches.length > 1 && (
        <nav aria-label={t('Centro')} className="mb-3 flex flex-wrap gap-2">
          {pitches.map((p) => <Link key={p.id} href={`/gestore?campo=${p.id}`} aria-current={p.id === pitch.id} className={`chip inline-flex min-h-[44px] items-center ${p.id === pitch.id ? '!border-accent' : ''}`}>{p.name}</Link>)}
        </nav>
      )}
      {pitch.review === 'attesa' && (
        <div className="card mb-4 !border-accent">
          <p className="font-semibold">{t('Stiamo controllando il tuo campo.')}</p>
          <p className="mt-1 text-sm text-muted">{t('Ti avvisiamo quando è online. Intanto prepara campi, orari, foto e tornei.')}</p>
        </div>
      )}
      {pitch.review === 'no' && (
        <div className="card mb-4 !border-danger">
          <p className="font-semibold">{t('Il campo non è stato approvato.')}</p>
          {pitch.review_note && <p className="mt-1 text-[15px]">{pitch.review_note}</p>}
          <Link href={`/gestore/annuncio?campo=${pitch.id}`} className="btn-primary mt-3 w-full">{t('Correggi e rimanda')}</Link>
        </div>
      )}
      {!pitch.managed && (
        <div className="card mb-4">
          <p className="mb-3 font-semibold">{t('Il tuo campo non è ancora prenotabile dall\'app.')}</p>
          <Link href={`/gestore/impostazioni?campo=${pitch.id}`} className="btn-primary w-full">{t('Imposta campi e orari')}</Link>
        </div>
      )}
      <Requests bookings={all.filter((b) => b.status === 'requested' && +new Date(b.start) > Date.now())} />

      <div className="card grid grid-cols-2 gap-3 text-center">
        <div><b className="block font-cond text-[32px] leading-none">{confirmed.length}</b><small className="text-sm text-muted">{t(confirmed.length === 1 ? 'partita nei prossimi 7 giorni' : 'partite nei prossimi 7 giorni')}</small></div>
        <div><b className="block font-cond text-[32px] leading-none">{euro(confirmed.reduce((a, b) => a + b.price, 0), t.lang)}</b><small className="text-sm text-muted">{t('incasso previsto')}</small></div>
      </div>
      <Link href={`/gestore/calendario?campo=${pitch.id}`} className="btn-primary mt-4 w-full">{t('Apri il calendario')}</Link>

      <Section>{t('Oggi')}</Section>
      {confirmed.some((b) => dayOf(b) === today) ? confirmed.filter((b) => dayOf(b) === today).map(row)
        : <p className="text-muted">{t('Nessuna partita oggi.')} <Link href={`/gestore/giorno?campo=${pitch.id}&giorno=${today}`} className="font-semibold text-accent">{t('Vedi gli orari')} ›</Link></p>}
      {days.filter((d) => d !== today).map((d) => (
        <div key={d}><Section>{longDay(d, t.lang)}</Section>{confirmed.filter((b) => dayOf(b) === d).map(row)}</div>
      ))}

      <div className="mt-7 space-y-3">
        <Link href={`/gestore/regole?campo=${pitch.id}`} className="btn-ghost w-full">{t('Prezzi e chiusure')}</Link>
        <Link href={`/gestore/impostazioni?campo=${pitch.id}`} className="btn-ghost w-full">{t('Campi e orari')}</Link>
        <Link href={`/gestore/annuncio?campo=${pitch.id}`} className="btn-ghost w-full">{t('Annuncio e foto')}</Link>
        <Link href={`/gestore/tornei?campo=${pitch.id}`} className="btn-ghost w-full">{t('Tornei')}</Link>
        <Link href="/gestore/nuovo" className="btn-ghost w-full">{t('Iscrivi un altro campo')}</Link>
        <PushSettings compact />
      </div>
    </main>
  );
}

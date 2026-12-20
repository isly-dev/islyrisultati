import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from '@/components/ui';
import { getPitches, type Pitch } from '@/lib/pickupServer';
import { telHref } from '@/lib/booking';
import { PitchMap, type Pin } from './PitchMap';
import { getT } from '@/lib/lang';
import { euro } from '@/lib/format';
import { featureLabel, photoUrl } from '@/lib/booking';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t('Prenota un campo'), description: t('Dove giocare a calcetto: indirizzi, telefoni e partite con gli amici') };
}

const mapHref = (p: Pitch) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.lat != null ? `${p.lat},${p.lng}` : `${p.address ?? p.name}, ${p.city}`)}`;

export default async function Campi({ searchParams }: { searchParams: Promise<{ citta?: string }> }) {
  const t = await getT();
  const [all, { citta }] = await Promise.all([getPitches(), searchParams]);
  const cities = [...new Set(all.map((p) => p.city))];
  const city = cities.find((c) => c === citta) ?? cities[0];
  const pitches = all.filter((p) => p.city === city).sort((a, b) => Number(b.managed) - Number(a.managed)); // prima quelli che si prenotano da qui
  const pins = pitches.filter((p) => p.lat != null && p.lng != null).map(({ id, name, lat, lng }) => ({ id, name, lat, lng })) as Pin[];
  return (
    <main>
      <Header title={t('Prenota un campo')} back="/" />
      <h2 className="display mb-3 mt-5 text-[clamp(40px,12vw,50px)]">{t('Dove si gioca?')}</h2>
      {!all.length && (
        <>
          <p className="my-5 text-muted">{t('Non ci sono ancora campi in elenco. Puoi creare la partita e scrivere il campo a mano.')}</p>
          <Link href="/partitella/nuova" className="btn-primary w-full">{t('Nuova partita')}</Link>
        </>
      )}
      {cities.length > 0 && (
        <nav aria-label={t('Città')} className="flex flex-wrap gap-2">
          {cities.map((c) => <Link key={c} href={`/campi?citta=${encodeURIComponent(c)}`} aria-current={c === city} className={`chip inline-flex min-h-[44px] items-center ${c === city ? '!border-accent !text-accent' : ''}`}>{c}</Link>)}
        </nav>
      )}
      {pins.length > 0 && <PitchMap pins={pins} city={city} />}
      {pitches.map((p) => (
        <article key={p.id} id={`campo-${p.id}`} className="card my-3.5 scroll-mt-[calc(72px+var(--top))] overflow-hidden target:!border-accent">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.photos?.[0] && <img src={photoUrl(p.photos[0])} alt="" loading="lazy" className="-mx-4 -mt-4 mb-3 h-[150px] w-[calc(100%+2rem)] max-w-none object-cover" />}
          <div className="flex items-start justify-between gap-3">
            <div><h3 className="text-lg font-semibold">{p.name}</h3><p className="text-sm text-muted">{[p.kind && t.any(p.kind), p.address].filter(Boolean).join(', ')}</p></div>
            {p.price != null && <b className="font-cond text-2xl font-normal">{euro(p.price, t.lang)}</b>}
          </div>
          {!!p.features?.length && <p className="mt-1 text-sm text-muted">{p.features.map((f) => { const l = featureLabel(f); return l && t(l); }).filter(Boolean).join(' · ')}</p>}
          {p.phone ? <p className="mt-1 text-[15px]">{p.phone}</p> : !p.managed && <p className="mt-1 text-[15px] text-muted">{t('Non abbiamo ancora il telefono.')}</p>}
          {p.managed ? <Link href={`/campi/${p.id}`} className="btn-primary mt-3 w-full">{t('Vedi gli orari liberi')}</Link>
            : p.phone && <a href={telHref(p.phone)} className="btn-primary mt-3 w-full">{t('Chiama per prenotare')}</a>}
          <div className="mt-2.5 flex gap-2.5">
            {p.managed ? p.phone && <a href={telHref(p.phone)} className="btn-ghost flex-1 !px-2">{t('Chiama')}</a>
              : <Link href={`/partitella/nuova?campo=${p.id}`} className="btn-ghost flex-1 !px-2">{t('Invita amici')}</Link>}
            <a href={mapHref(p)} target="_blank" rel="noreferrer" className="btn-ghost flex-1 !px-2">{t('Portami lì')}</a>
          </div>
        </article>
      ))}
      <Link href="/gestore/nuovo" className="card lift mt-6 flex items-center justify-between gap-3">
        <span><b className="block font-semibold">{t('Hai un campo da calcetto?')}</b><small className="text-sm text-muted">{t('Iscrivilo gratis: prenotazioni e tornei dall\'app.')}</small></span>
        <span aria-hidden className="font-cond text-2xl text-accent">›</span>
      </Link>
    </main>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { Header, Section } from '@/components/ui';
import { getPitches } from '@/lib/pickupServer';

export const metadata: Metadata = { title: 'Campi da calcetto', description: 'Dove giocare a calcetto: indirizzi, telefoni e partite con gli amici' };

export default async function Campi() {
  const pitches = await getPitches();
  const cities = [...new Set(pitches.map((p) => p.city))];
  return (
    <main>
      <Header title="Campi" back="/partitella" />
      <h2 className="display mb-3 mt-5 text-[clamp(40px,12vw,50px)]">Dove si gioca?</h2>
      <p className="text-[15px]">Scegli il campo, poi manda il link al gruppo. Dove c&apos;è Prenota vedi gli orari liberi, negli altri si chiama.</p>
      {!pitches.length && <p className="my-5 text-muted">Non ci sono ancora campi in elenco. Puoi creare la partita e scrivere il campo a mano.</p>}
      {cities.map((city) => (
        <div key={city}>
          <Section>{city}</Section>
          {pitches.filter((p) => p.city === city).map((p) => (
            <article key={p.id} className="card my-3.5">
              <div className="flex items-start justify-between gap-3">
                <div><h3 className="text-lg font-semibold">{p.name}</h3><p className="text-sm text-muted">{[p.kind, p.address].filter(Boolean).join(', ')}</p></div>
                {p.price != null && <b className="font-cond text-2xl font-normal">{p.price} €</b>}
              </div>
              {p.managed ? <Link href={`/campi/${p.id}`} className="btn-primary mt-3 w-full">Prenota</Link> : <div className="mt-3 flex gap-2.5">
                {p.phone
                  ? <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} className="btn-ghost flex-1">Chiama</a>
                  : <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.address ?? p.name}, ${p.city}`)}`} target="_blank" rel="noreferrer" className="btn-ghost flex-1">Mappa</a>}
                <Link href={`/partitella/nuova?campo=${p.id}`} className="btn-ghost flex-1">Gioca qui</Link>
              </div>}
            </article>
          ))}
        </div>
      ))}
      {!pitches.length && <Link href="/partitella/nuova" className="btn-primary w-full">Nuova partita</Link>}
    </main>
  );
}

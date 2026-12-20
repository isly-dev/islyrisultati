import Link from 'next/link';
import { euro } from '@/lib/format';
import { getT } from '@/lib/lang';
import type { Pitch } from '@/lib/pickupServer';

/**
 * I campi di una città, da scorrere di lato. Senza foto, stelle né recensioni: non le abbiamo.
 * shortcut: la città è la prima in elenco (si parte da Termoli); quando ci saranno più città, i più vicini con la posizione.
 */
export async function PitchStrip({ pitches }: { pitches: Pitch[] }) {
  const t = await getT();
  return (
    <div className="-mx-[18px] flex snap-x snap-mandatory gap-3 overflow-x-auto px-[18px] pb-2 [scrollbar-width:none]">
      {pitches.map((p) => (
        <Link key={p.id} href={`/campi/${p.id}`} className="turf lift relative flex h-[132px] w-[200px] shrink-0 snap-start flex-col justify-end overflow-hidden px-3.5 py-3 shadow-lift [border-radius:14px]">
          <svg aria-hidden viewBox="0 0 200 132" className="absolute inset-0 h-full w-full opacity-25" fill="none" stroke="currentColor" strokeWidth="2"><path d="M24 12H176V62H24ZM100 12V62M24 26H38V48H24M176 26H162V48H176" /><circle cx="100" cy="37" r="9" /></svg>
          <b className="relative block text-[17px] font-semibold leading-tight">{p.name}</b>
          <span className="relative mt-1 flex items-center justify-between gap-2 text-[13px]">
            <span className="truncate opacity-85">{p.price ? t('{prezzo} a partita', { prezzo: euro(p.price, t.lang) }) : p.kind ?? p.city}</span>
            <span className="shrink-0 rounded-full bg-white/90 px-2 py-0.5 font-semibold text-[#0b2c1a]">{p.managed ? t('Prenota') : t('Chiama')}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/components/Lang';
import { euro } from '@/lib/format';
import { photoUrl } from '@/lib/booking';
import { fmtKm, nearest } from '@/lib/geo';
import type { Pitch } from '@/lib/pickupServer';

const KEY = 'posizione'; // solo "si": la posizione resta sul telefono, non si salva né si manda al server

/**
 * I campi vicini, da scorrere di lato. Senza foto, stelle né recensioni: non le abbiamo.
 * Prima della posizione: quelli della città di partenza (Termoli). La posizione si chiede solo con un tocco.
 */
export function PitchStrip({ all, city }: { all: Pitch[]; city: string }) {
  const t = useT();
  const [at, setAt] = useState<{ lat: number; lng: number } | null>(null);
  const [state, setState] = useState<'' | 'cerco' | 'no'>('');

  const locate = () => {
    if (!navigator.geolocation) return setState('no');
    setState('cerco');
    navigator.geolocation.getCurrentPosition(
      (p) => { setAt({ lat: p.coords.latitude, lng: p.coords.longitude }); setState(''); localStorage.setItem(KEY, 'si'); },
      () => { setState('no'); localStorage.removeItem(KEY); },
      { maximumAge: 600_000, timeout: 15_000 },
    );
  };
  useEffect(() => { if (localStorage.getItem(KEY) === 'si') locate(); }, []); // già concessa: non si chiede di nuovo

  const near = at ? nearest(all, at) : [];
  const shown: (Pitch & { km?: number })[] = near.length ? near
    : all.filter((p) => p.city === city).sort((a, b) => Number(b.managed) - Number(a.managed));
  if (!shown.length) return null;
  return (
    <section aria-labelledby="campi">
      <div className="mb-2.5 mt-7 flex items-center justify-between gap-3">
        <h2 id="campi" className="display text-[30px]">{near.length ? t('Campi vicini') : t('Campi a {citta}', { citta: city })}</h2>
        <Link href="/campi" className="flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold text-accent">{t('Vedi mappa')}<span aria-hidden className="font-cond text-xl leading-none">›</span></Link>
      </div>
      {!near.length && (
        <button type="button" onClick={locate} disabled={state === 'cerco'} className="mb-2.5 flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold text-accent disabled:opacity-60">
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="3.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="7.5" /></svg>
          {state === 'cerco' ? t('Cerco dove sei…') : at ? t('Nessun campo con la posizione sulla mappa') : t('Usa la mia posizione')}
        </button>
      )}
      {state === 'no' && <p role="alert" className="mb-2.5 text-sm text-muted">{t('Posizione non disponibile. Puoi permetterla nelle impostazioni del telefono.')}</p>}
      <div className="-mx-[18px] flex snap-x snap-mandatory gap-3 overflow-x-auto px-[18px] pb-2 [scrollbar-width:none]">
        {shown.map((p) => (
          <Link key={p.id} href={`/campi/${p.id}`} className="turf lift relative flex h-[132px] w-[200px] shrink-0 snap-start flex-col justify-end overflow-hidden px-3.5 py-3 shadow-lift [border-radius:14px]">
            {p.photos?.[0]
              // eslint-disable-next-line @next/next/no-img-element
              ? <><img src={photoUrl(p.photos[0])} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /><span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" /></>
              : <svg aria-hidden viewBox="0 0 200 132" className="absolute inset-0 h-full w-full opacity-25" fill="none" stroke="currentColor" strokeWidth="2"><path d="M24 12H176V62H24ZM100 12V62M24 26H38V48H24M176 26H162V48H176" /><circle cx="100" cy="37" r="9" /></svg>}
            {p.km != null && <span className="absolute right-2.5 top-2.5 z-[1] rounded-full bg-black/30 px-2 py-0.5 text-[12px] font-semibold">{fmtKm(p.km, t.lang)}</span>}
            <b className="relative block text-[17px] font-semibold leading-tight">{p.name}</b>
            <span className="relative mt-1 flex items-center justify-between gap-2 text-[13px]">
              <span className="truncate opacity-85">{p.km != null ? p.city : p.price ? t('{prezzo} a partita', { prezzo: euro(p.price, t.lang) }) : p.kind ?? p.city}</span>
              <span className="shrink-0 rounded-full bg-white/90 px-2 py-0.5 font-semibold text-[#0b2c1a]">{p.managed ? t('Prenota') : t('Chiama')}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

import Link from 'next/link';
import { getT } from '@/lib/lang';

/** In cima alla pagina iniziale, sempre: le due cose che si fanno più spesso. Partite e risultati stanno nella barra in basso. */
export async function Shortcuts() {
  const t = await getT();
  const tile = 'lift relative flex min-h-[112px] flex-col justify-between overflow-hidden px-3.5 py-3 shadow-lift [border-radius:14px]';
  const go = 'grid h-9 w-9 shrink-0 place-items-center rounded-full font-cond text-2xl leading-none';
  return (
    <div className="mt-3 grid grid-cols-2 gap-3">
      <Link href="/campi" className={`${tile} turf`}>
        <svg aria-hidden viewBox="0 0 48 36" className="h-7 w-9 opacity-80" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="2" y="4" width="44" height="28" rx="2" /><path d="M24 4v28M2 12h7v12H2M46 12h-7v12h7" /><circle cx="24" cy="18" r="5" /></svg>
        <span className="flex items-end justify-between gap-2">
          <span><b className="display block text-[22px] !text-inherit">{t('Prenota un campo')}</b><small className="block text-[13px] leading-tight opacity-85">{t('Scegli dove e quando giocare')}</small></span>
          <span aria-hidden className={`${go} bg-white/90 text-[#0b2c1a]`}>›</span>
        </span>
      </Link>
      <Link href="/partitella/nuova" className={`${tile} border border-line bg-paper`}>
        <svg aria-hidden viewBox="0 0 40 32" className="h-7 w-9 text-accent" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><circle cx="14" cy="10" r="6" /><path d="M3 30c0-6 5-10 11-10s11 4 11 10" /><circle cx="29" cy="11" r="5" /><path d="M27 20c6 0 10 4 10 9" /></svg>
        <span className="flex items-end justify-between gap-2">
          <span><b className="display block text-[22px]">{t('Crea una partita')}</b><small className="block text-[13px] leading-tight text-muted">{t('Invita gli amici e gioca')}</small></span>
          <span aria-hidden className={`${go} bg-accent text-[rgb(var(--on))]`}>›</span>
        </span>
      </Link>
    </div>
  );
}

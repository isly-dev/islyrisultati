import Link from 'next/link';
import { Shirt } from '@/components/Turf';
import { getT } from '@/lib/lang';

/** Sotto "Prenota un campo", con lo stesso peso: le altre due cose che si fanno spesso. */
export async function Shortcuts() {
  const t = await getT();
  const tile = 'lift relative flex min-h-[104px] flex-col justify-end overflow-hidden px-4 py-3.5 shadow-lift [border-radius:14px]';
  return (
    <div className="mt-3 grid grid-cols-2 gap-3">
      <Link href="/partitella" className={`${tile} bg-accent text-[rgb(var(--on))]`}>
        <span aria-hidden className="absolute right-2.5 top-2 flex"><Shirt look="chiari" width={34} /><Shirt look="scuri" width={34} /></span>
        <b className="display block text-[22px] !text-inherit">{t('Calcetto con gli amici')}</b>
      </Link>
      <Link href="/partite#adesso" className={`${tile} bg-ink text-paper`}>
        <svg aria-hidden viewBox="0 0 48 36" className="absolute right-3 top-3 h-9 w-12 opacity-60" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="2" y="4" width="19" height="28" rx="4" /><rect x="27" y="4" width="19" height="28" rx="4" /><path d="M2 18h19M27 18h19" /></svg>
        <b className="display block text-[22px] !text-inherit">{t('Partite e risultati')}</b>
      </Link>
    </div>
  );
}

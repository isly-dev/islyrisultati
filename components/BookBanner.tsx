import Link from 'next/link';
import { getT } from '@/lib/lang';

/** In cima alla pagina iniziale: si può usare l'app anche solo per prenotare. */
export async function BookBanner() {
  const t = await getT();
  return (
    <Link href="/campi" className="turf lift relative mt-4 flex min-h-[104px] items-center justify-between gap-3 overflow-hidden px-4 py-4 shadow-lift [border-radius:14px]">
      <svg aria-hidden viewBox="110 0 90 104" preserveAspectRatio="xMaxYMid slice" className="absolute inset-y-0 right-0 h-full w-[90px] opacity-25" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M200 22H150V82H200M200 38H176V66H200" /></svg>
      <span className="relative"><b className="display block text-[30px]">{t('Prenota un campo')}</b><span className="mt-1 block text-[15px]">{t('Scegli dove e quando giocare')}</span></span>
      <span aria-hidden className="relative font-cond text-3xl">›</span>
    </Link>
  );
}

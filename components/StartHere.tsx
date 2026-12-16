'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useT } from '@/components/Lang';

/**
 * All'apertura porta l'elenco sulla partita di adesso (dai link ci pensa già #adesso, senza scatti)
 * e mostra la scheda scelta, se è fuori dallo schermo. Chi si allontana trova il tasto per tornare.
 */
export function StartHere({ start }: { start: number }) {
  const t = useT();
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!location.hash) document.getElementById('adesso')?.scrollIntoView();
    const tab = document.querySelector<HTMLElement>('[data-tabs] [aria-current]');
    if (tab) tab.parentElement!.scrollLeft = tab.offsetLeft - (tab.parentElement!.clientWidth - tab.offsetWidth) / 2;
  }, []);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setAway(!e.isIntersecting));
    seen.observe(document.getElementById('adesso')!);
    return () => seen.disconnect();
  }, [start]); // al fischio finale "adesso" può passare a un'altra partita
  if (!away) return null;
  return <Link href="#adesso" className="lift fixed bottom-[calc(72px+var(--bottom))] right-[max(18px,calc(50vw-206px))] z-10 flex min-h-[44px] items-center border border-line bg-paper px-4 text-sm font-semibold text-accent shadow-lift">{t('Adesso')}</Link>;
}

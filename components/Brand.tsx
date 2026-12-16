'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useT } from '@/components/Lang';

/** "Isly Calcio" in alto in ogni pagina: porta alla pagina iniziale. Nel login c'è già il titolo grande. */
export function Brand() {
  const path = usePathname();
  const t = useT();
  if (path === '/login') return <div className="h-[var(--top)]" />;
  return (
    <div className="brand sticky top-0 z-20 -mx-[18px] border-b border-ink bg-paper px-[18px] pt-[var(--top)]">
      <div className="flex min-h-[56px] items-center justify-between gap-3">
        <Link href="/" aria-label={t('Isly Calcio, pagina iniziale')} className="flex min-h-[44px] items-center whitespace-pre font-cond text-[28px] font-extrabold uppercase leading-none">Isly <span className="text-accent">Calcio</span></Link>
        {path === '/' && (
          <Link href="/impostazioni" className="lift flex min-h-[44px] items-center gap-2 border border-line bg-paper px-3 text-sm font-semibold shadow-key">
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="3" /><circle cx="8" cy="17" r="3" /></svg>
            {t('Impostazioni')}
          </Link>
        )}
      </div>
    </div>
  );
}

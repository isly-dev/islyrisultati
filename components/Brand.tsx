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
          <span className="flex gap-2">
            {([['/cerca', t('Cerca'), 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4'],
              ['/impostazioni#notifiche', t('Notifiche'), 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2ZM10 21h4'],
              ['/impostazioni', t('Impostazioni'), 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 3.6-7 8-7s8 3 8 7']] as const).map(([href, label, d]) => (
              <Link key={href} href={href} aria-label={label} className="lift grid h-11 w-11 place-items-center rounded-full border border-line bg-paper shadow-key">
                <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
              </Link>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}

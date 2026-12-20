'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useT } from '@/components/Lang';
import type { Key } from '@/lib/i18n';

const icon = (d: string) => <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const items: { href: string; label: Key; d: string }[] = [
  { href: '/', label: 'Home', d: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10' },
  { href: '/partite', label: 'Partite', d: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4' },
  { href: '/pronostici', label: 'Pronostici', d: 'M5 20V12M10 20V6M15 20v-9M20 20V4' },
  { href: '/campi', label: 'Campi', d: 'M12 21s7-6.6 7-12a7 7 0 1 0-14 0c0 5.4 7 12 7 12ZM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z' },
  { href: '/impostazioni', label: 'Profilo', d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 3.6-7 8-7s8 3 8 7' },
];
// dentro una lega c'è la sua barra (BottomNav); le pagine d'invito e il login restano senza
const HIDDEN = ['/login', '/auth', '/g/', '/p/', '/join', '/scarica', '/gestore/entra', '/campi/', '/partitella/']; // nei campi e nel modulo della partita c'è il modulo di prenotazione fisso in basso

/** La barra in basso di tutta l'app, solo per chi è entrato. */
export function AppNav() {
  const path = usePathname();
  const t = useT();
  if (HIDDEN.some((h) => path.startsWith(h))) return null;
  return (
    <nav aria-label={t('Menu')} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[var(--bottom)] shadow-[0_-10px_24px_-14px_rgb(var(--shadow)/.45)]">
      <div className="mx-auto flex max-w-md gap-1 px-1.5 py-1.5">
        {items.map((it) => {
          const active = it.href === '/' ? path === '/' : path.startsWith(it.href);
          return (
            <Link key={it.href} href={it.href} aria-current={active ? 'page' : undefined}
              className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[12px] text-[12px] font-semibold ${active ? 'bg-tint text-accent' : 'text-muted'}`}>
              {icon(it.d)}{t(it.label)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

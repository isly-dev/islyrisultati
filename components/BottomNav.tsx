'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const items = [
  { href: '', label: 'Home' },
  { href: '/pronostici', label: 'Pronostici' },
  { href: '/panoramica', label: 'Panoramica' },
  { href: '/classifica', label: 'Classifica' },
  { href: '/gruppo', label: 'Gruppo' },
];

export function BottomNav({ groupId }: { groupId: string }) {
  const path = usePathname();
  const base = `/g/${groupId}`;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-ink bg-paper pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_24px_-14px_rgb(var(--shadow)/.45)]">
      <div className="mx-auto flex max-w-md">
        {items.map((it) => {
          const href = base + it.href;
          const active = it.href === '' ? path === base : path.startsWith(href);
          return (
            <Link key={it.label} href={href}
              className={`-mt-px flex min-h-[56px] flex-1 items-center justify-center border-t-[3px] px-0.5 font-cond text-[13px] font-bold uppercase ${active ? 'border-accent text-ink' : 'border-transparent text-muted'}`}>
              {it.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const items = [
  { href: '', label: 'Home', icon: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { href: '/pronostici', label: 'Pronostici', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4 3 2.2-1.1 3.6h-3.8L9 9.2z' },
  { href: '/panoramica', label: 'Panoramica', icon: 'M4 6h16M4 12h16M4 18h16' },
  { href: '/classifica', label: 'Classifica', icon: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3' },
  { href: '/gruppo', label: 'Gruppo', icon: 'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 9v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8' },
];

export function BottomNav({ groupId }: { groupId: string }) {
  const path = usePathname();
  const base = `/g/${groupId}`;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-md justify-around px-2 py-2">
        {items.map((it) => {
          const href = base + it.href;
          const active = it.href === '' ? path === base : path.startsWith(href);
          return (
            <Link key={it.label} href={href} className={`flex flex-col items-center gap-1 px-2 text-[11px] ${active ? 'text-accent' : 'text-muted'}`}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={it.icon} />
              </svg>
              {it.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

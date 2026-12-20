'use client';
import Link, { useLinkStatus } from 'next/link';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useT } from '@/components/Lang';
import type { Key } from '@/lib/i18n';

// ready: la scheda si prepara intera prima del tocco. Solo le due più aperte: ognuna costa una pagina rifatta sul server.
const items: { href: string; label: Key; ready?: true }[] = [
  { href: '', label: 'Home' },
  { href: '/pronostici', label: 'Pronostici', ready: true },
  { href: '/panoramica', label: 'Panoramica' },
  { href: '/classifica', label: 'Classifica', ready: true },
  { href: '/gruppo', label: 'Gruppo' },
];

/**
 * Lampeggia mentre la pagina arriva. Non usare loading.tsx al suo posto: con Next 15.5.29
 * dopo una Server Action la pagina resta vecchia circa una volta su due.
 */
function Label({ text }: { text: string }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? 'animate-pulse text-accent' : ''}>{text}</span>;
}

/** stamp cambia quando il server rifà la lega (gol, salvataggio): il refresh svuota le schede pronte, e queste due si ripreparano. */
export function BottomNav({ groupId, stamp }: { groupId: string; stamp: number }) {
  const path = usePathname();
  const t = useT();
  const router = useRouter();
  const base = `/g/${groupId}`;
  useEffect(() => { for (const it of items) if (it.ready) router.prefetch(base + it.href); }, [router, base, stamp]);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-ink bg-paper pb-[var(--bottom)] shadow-[0_-10px_24px_-14px_rgb(var(--shadow)/.45)]">
      <div className="mx-auto flex max-w-md">
        {items.map((it) => {
          const href = base + it.href;
          const active = it.href === '' ? path === base : path.startsWith(href);
          return (
            <Link key={it.label} href={href} prefetch={it.ready}
              className={`-mt-px flex min-h-[56px] flex-1 items-center justify-center border-t-[3px] px-0.5 font-cond text-[13px] font-bold uppercase ${active ? 'border-accent text-ink' : 'border-transparent text-muted'}`}>
              <Label text={t(it.label)} />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

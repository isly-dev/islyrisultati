'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { offerApp } from '@/lib/getApp';

const KEY = 'app-chiusa';

/** Dal browser: una striscia che invita a usare l'app. Si può chiudere. */
export function GetApp() {
  const path = usePathname();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const installed = Capacitor.isNativePlatform() || window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
    // chi entra per un invito ha la sua pagina in ?next=
    const to = (path === '/login' && new URLSearchParams(location.search).get('next')) || path;
    setShow(offerApp(to, installed, Number(localStorage.getItem(KEY)), Date.now()));
  }, [path]);
  if (!show) return null;
  return (
    <aside aria-label="Scarica l'app" className="-mx-[18px] flex items-center gap-2 border-b border-line bg-tint py-1.5 pl-[18px] pr-1.5">
      <p className="min-w-0 flex-1 text-sm font-semibold leading-tight">Isly Calcio è più comoda con l&apos;app</p>
      <Link href="/scarica" className="lift flex min-h-[44px] items-center border border-line bg-paper px-3 text-sm font-semibold text-accent shadow-key">Scarica l&apos;app</Link>
      <button type="button" aria-label="Nascondi l'invito a scaricare l'app" onClick={() => { localStorage.setItem(KEY, String(Date.now())); setShow(false); }} className="grid min-h-[44px] min-w-[44px] place-items-center text-muted">
        <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M3 3l10 10M13 3L3 13" /></svg>
      </button>
    </aside>
  );
}

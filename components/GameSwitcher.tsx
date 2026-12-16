'use client';

import Link from 'next/link';
import { useRef } from 'react';

/** Il nome del gioco aperto: si tocca e si passa a un altro. */
export function GameSwitcher({ current, games }: { current: { id: string; name: string }; games: { id: string; name: string }[] }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={`${current.name}, cambia gioco`} onClick={() => sheet.current?.showModal()}
        className="lift flex min-h-[52px] w-full items-center justify-between gap-3 border border-line bg-paper px-3.5 text-left shadow-lift">
        <b className="min-w-0 truncate text-lg font-semibold">{current.name}</b>
        <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-accent">Cambia
          <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m3.500 6 4.500 4.500L12.500 6" /></svg>
        </span>
      </button>
      <dialog ref={sheet} aria-label="Cambia gioco" onClick={(e) => { if (e.target === sheet.current) close(); }}
        className="mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-md border border-line bg-paper p-0 text-ink backdrop:bg-black/60 [border-radius:20px_20px_0_0]">
        <div className="px-[18px] pb-[calc(18px+var(--bottom))] pt-5">
          <h2 className="mb-2 text-lg font-semibold">I tuoi giochi</h2>
          <ul>
            {games.map((g) => (
              <li key={g.id} className="border-b border-line">
                <Link href={`/g/${g.id}`} onClick={close} aria-current={g.id === current.id ? 'page' : undefined} className="flex min-h-[54px] items-center justify-between gap-3">
                  <span className={`min-w-0 truncate ${g.id === current.id ? 'font-bold' : ''}`}>{g.name}</span>
                  {g.id === current.id ? <span className="shrink-0 text-sm font-semibold text-accent">Sei qui</span> : <span aria-hidden className="font-cond text-2xl">›</span>}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Link href="/" className="btn-ghost !px-2">Pagina iniziale</Link>
            <Link href="/nuovo" className="btn-ghost !px-2">Nuovo gioco</Link>
          </div>
          <button type="button" onClick={close} className="mt-2 min-h-[44px] w-full text-[15px] font-semibold text-muted">Chiudi</button>
        </div>
      </dialog>
    </>
  );
}

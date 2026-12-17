'use client';

import Link from 'next/link';
import { useState } from 'react';
import { JoinForm } from '@/components/NewGame';
import { useT } from '@/components/Lang';

/** Sotto "Prenota un campo", con lo stesso peso: i risultati e il codice invito, che si apre qui. */
export function Shortcuts({ error }: { error?: string }) {
  const t = useT();
  const [open, setOpen] = useState(!!error);
  const tile = 'lift relative flex min-h-[104px] flex-col justify-end overflow-hidden px-4 py-3.5 text-left shadow-lift [border-radius:14px]';
  const art = 'absolute right-3 top-3 h-9 w-12 opacity-60';
  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Link href="/partite#adesso" className={`${tile} bg-ink text-paper`}>
          <svg aria-hidden viewBox="0 0 48 36" className={art} fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="2" y="4" width="19" height="28" rx="4" /><rect x="27" y="4" width="19" height="28" rx="4" /><path d="M2 18h19M27 18h19" /></svg>
          <b className="display block text-[22px] !text-inherit">{t('Partite e risultati')}</b>
        </Link>
        <button type="button" aria-expanded={open} aria-controls="codice" onClick={() => setOpen(!open)} className={`${tile} bg-accent text-[rgb(var(--on))]`}>
          <svg aria-hidden viewBox="0 0 48 36" className={art} fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M3 5h42v8a5 5 0 0 0 0 10v8H3v-8a5 5 0 0 0 0-10zM31 7v22" /></svg>
          <b className="display block text-[22px] !text-inherit">{t('Codice invito')}</b>
        </button>
      </div>
      {open && <div id="codice" className="card mt-3"><JoinForm error={error} /></div>}
    </>
  );
}

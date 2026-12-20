'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import { bookCourt } from '@/app/partitella/actions';
import { euro, fmtTime } from '@/lib/format';
import { share } from '@/lib/pickup';
import type { Court, Slot } from '@/lib/booking';
import { useT } from '@/components/Lang';

export function Slots({ courts, slots, code, logged, name: initial, here, time, onStale }: { courts: Court[]; slots: Slot[]; code: string | null; logged: boolean; name: string; here: string; time?: string; onStale?: () => void }) {
  const t = useT();
  const router = useRouter();
  // chi entra con l'email a metà ritrova l'orario che aveva scelto, se è ancora libero
  const chosen = useSearchParams().get('scelto');
  const idOf = (s: Slot) => `${s.court}|${s.start}`;
  const [pick, setPick] = useState<Slot | null>(() => slots.find((s) => s.free && (time ? fmtTime(s.start) === time : idOf(s) === chosen)) ?? null);
  const [name, setName] = useState(initial);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const court = courts.find((c) => c.id === pick?.court);

  function book(e: React.FormEvent) {
    e.preventDefault();
    if (!pick) return;
    start(async () => {
      setError(null);
      const r = await bookCourt({ court: pick.court, start: pick.start, name, phone, code });
      if (r && !r.ok) { setError(r.error ?? t('Errore')); if (onStale) onStale(); else router.refresh(); } // gli orari possono essere cambiati
    });
  }

  if (!slots.length) return <p className="my-5 text-muted">{t('Chiuso in questo giorno. Prova un altro.')}</p>;
  if (!slots.some((s) => s.free)) return <p className="my-5 text-muted">{t('Tutto occupato in questo giorno. Prova un altro.')}</p>;
  return (
    <>
      {courts.map((c) => (
        <section key={c.id} className="card my-3.5">
          <div className="flex items-start justify-between gap-3">
            <div><h3 className="text-lg font-semibold">{c.name}</h3><p className="text-sm text-muted">{t('{n} contro {n}', { n: c.size / 2 })}</p></div>
            <p className="text-right text-sm text-muted"><b className="block font-cond text-2xl font-normal text-ink">{euro(c.price, t.lang)}</b>{c.price > 0 && t('{prezzo} a testa', { prezzo: share(c.price, c.size, t.lang)! })}</p>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {slots.filter((s) => s.court === c.id).map((s) => {
              const on = pick?.court === s.court && pick.start === s.start;
              return (
                <button key={s.start} type="button" disabled={!s.free} aria-pressed={on} aria-label={`${fmtTime(s.start)}${s.free ? (s.price != null && s.price !== c.price ? `, ${euro(s.price, t.lang)}` : '') : t(', occupato')}`} onClick={() => { setPick(s); setError(null); }}
                  className={`min-h-[48px] border text-[15px] font-semibold leading-tight [border-radius:10px] disabled:border-transparent disabled:text-muted disabled:line-through ${on ? 'border-accent bg-accent text-[rgb(var(--on))]' : 'border-line bg-tint'}`}>
                  {fmtTime(s.start)}
                  {s.free && s.price != null && s.price !== c.price && <small className="block text-[12px] font-semibold">{euro(s.price, t.lang)}</small>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {pick && court && (
        <>
          <div aria-hidden className={logged ? 'h-40' : 'h-16'} />
          <form onSubmit={book} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[calc(14px+var(--bottom))] pt-3 shadow-[0_-10px_24px_-14px_rgb(var(--shadow)/.45)]">
            <div className="mx-auto max-w-md px-[18px]">
              {logged && (
                <div className="mb-3 grid grid-cols-2 gap-2.5">
                  <div><label htmlFor="nome" className="mb-1 block text-sm font-semibold">{t('Il tuo nome')}</label><input id="nome" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="given-name" required /></div>
                  <div><label htmlFor="tel" className="mb-1 block text-sm font-semibold">{t('Telefono')}</label><input id="tel" type="tel" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} autoComplete="tel" required /></div>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted"><b className="block text-base text-ink">{fmtTime(pick.start)}, {court.name}</b>{t('{prezzo}, paghi al campo in contanti', { prezzo: euro(pick.price ?? court.price, t.lang) })}</p>
                {logged ? <button disabled={pending} className="btn-primary px-6">{pending ? t('Un attimo…') : t('Prenota')}</button> : <Link href={`/login?next=${encodeURIComponent(`${here}&scelto=${encodeURIComponent(idOf(pick))}`)}`} className="btn-primary px-6">{t('Entra e prenota')}</Link>}
              </div>
              {logged && <p className="mt-2 text-[13px] text-muted">{t('Il numero lo vede solo il gestore.')}</p>}
              {error && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
            </div>
          </form>
        </>
      )}
    </>
  );
}

'use client';

import { useRef, useState, useTransition } from 'react';
import { euro, fmtKickoff, fmtTime } from '@/lib/format';
import { telHref, type Booking, type Court, type Slot } from '@/lib/booking';
import { addByPhone, dayAction, decide, slotAction, type Result } from './actions';
import { useT } from '@/components/Lang';

function useRun() {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (f: () => Promise<Result>, done?: (r: Result) => void) => start(async () => {
    setError(null);
    try { const r = await f(); if (r.ok) done?.(r); else setError(r.error ?? t('Errore')); } catch { setError(t('Non c\'è connessione. Riprova.')); }
  });
  return { pending, error, setError, run };
}

/** Le richieste dall'app ancora senza risposta, di qualunque giorno. */
export function Requests({ bookings }: { bookings: Booking[] }) {
  const t = useT();
  const { pending, error, run } = useRun();
  if (!bookings.length && !error) return null;
  return (
    <section className="mb-5" aria-label={t('Richieste')}>
      {bookings.length > 0 && <h2 className="section !mt-1"><span>{t('Da confermare')}</span><span className="text-muted">{bookings.length}</span></h2>}
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      {bookings.map((b) => (
        <article key={b.id} className="card my-3">
          <p className="text-[17px] font-semibold">{fmtKickoff(b.start, t.lang)}, {b.court_name}</p>
          <p className="text-[15px] text-muted">{b.name}{b.phone && <>, <a href={telHref(b.phone)} className="font-semibold text-ink underline">{b.phone}</a></>}</p>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2.5">
            <button type="button" disabled={pending} onClick={() => run(() => decide(b.id, false))} className="btn-ghost">{t('Rifiuta')}</button>
            <button type="button" disabled={pending} onClick={() => run(() => decide(b.id, true))} className="btn-primary">{t('Conferma')}</button>
          </div>
        </article>
      ))}
    </section>
  );
}

type Open = { kind: 'free'; slot: Slot; court: Court } | { kind: 'closed'; slot: Slot; court: Court } | { kind: 'taken'; b: Booking };

/** Il giorno del gestore: un orario per riga, e i campi come pulsanti grandi. Niente da scorrere di lato. */
export function Calendar({ pitch, courts, slots, bookings, now }: { pitch: string; courts: Court[]; slots: Slot[]; bookings: Booking[]; now: number }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [mode, setMode] = useState<'menu' | 'segna' | 'prezzo'>('menu');
  const [weekly, setWeekly] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [only, setOnly] = useState<string | null>(null);
  const { pending, error, setError, run } = useRun();
  const show = (o: Open) => { setOpen(o); setMode('menu'); setWeekly(false); setError(null); setInfo(null); dialog.current?.showModal(); };
  const close = (r?: Result) => { dialog.current?.close(); setInfo(r?.info ?? null); };

  const times = [...new Set([...slots.map((s) => s.start), ...bookings.map((b) => b.start)].map((x) => +new Date(x)))].sort((a, b) => a - b);
  // un campo tolto può avere ancora prenotazioni vecchie da mostrare
  const all = [...courts, ...bookings.filter((b) => !courts.some((c) => c.id === b.court)).filter((b, i, a) => a.findIndex((x) => x.court === b.court) === i).map((b) => ({ id: b.court, name: b.court_name, size: 10, price: 0 }))];
  const cols = only ? all.filter((c) => c.id === only) : all;
  if (!times.length) return <p className="my-4 text-muted">{t('Chiuso in questo giorno.')}</p>;
  const tile = 'flex min-h-[64px] w-full flex-col justify-center border-2 px-3 py-2 text-left leading-tight [border-radius:12px]';
  const many = all.length > 1;

  return (
    <>
      {info && <p role="status" className="mb-3 font-semibold text-accent">{info}</p>}
      {all.length > 2 && (
        <nav aria-label={t('Campi')} className="-mx-[18px] mb-3 flex gap-2 overflow-x-auto px-[18px] [scrollbar-width:none]">
          {[{ id: null, name: t('Tutti') }, ...all].map((c) => (
            <button key={c.id ?? 'tutti'} type="button" onClick={() => setOnly(c.id)} aria-pressed={only === c.id}
              className={`chip shrink-0 ${only === c.id ? '!border-accent !bg-accent !text-[rgb(var(--on))]' : ''}`}>{c.name}</button>
          ))}
        </nav>
      )}
      <ol className="space-y-2.5">
        {times.map((at) => {
          const iso = new Date(at).toISOString();
          return (
            <li key={at} className="grid grid-cols-[52px_minmax(0,1fr)] items-start gap-2.5">
              <span className="pt-4 font-cond text-xl font-bold tabular-nums">{fmtTime(iso)}</span>
              <div className={`grid gap-2 ${cols.length > 1 ? 'grid-cols-2' : ''}`}>
                {cols.map((c) => {
                  const b = bookings.find((x) => x.court === c.id && +new Date(x.start) === at);
                  const s = slots.find((x) => x.court === c.id && +new Date(x.start) === at);
                  const name = many && <small className="block truncate text-[12px] font-semibold uppercase opacity-75">{c.name}</small>;
                  if (b) {
                    const look = b.status === 'requested' ? 'border-dashed border-accent bg-paper' : b.source === 'app' ? 'border-accent bg-accent text-[rgb(var(--on))]' : 'border-transparent bg-ink text-paper';
                    return <button key={c.id} type="button" onClick={() => show({ kind: 'taken', b })} className={`${tile} ${look}`}>{name}<b className="truncate text-[15px]">{b.name}</b><span className="text-[13px]">{b.status === 'requested' ? t('Da confermare') : b.source === 'app' ? t('App') : b.series ? t('Ogni settimana') : t('Telefono')}</span></button>;
                  }
                  if (!s) return <div key={c.id} />;
                  if (s.closed) return <button key={c.id} type="button" onClick={() => show({ kind: 'closed', slot: s, court: c })} className={`${tile} border-transparent bg-tint text-muted [background-image:repeating-linear-gradient(135deg,transparent_0_8px,rgb(var(--line)/.6)_8px_10px)]`}>{name}<b className="text-[15px]">{t('Chiuso')}</b><span className="text-[13px]">{t('Tocca per riaprire')}</span></button>;
                  if (!s.free || at <= now) return <div key={c.id} className={`${tile} border-transparent text-muted`}>{name}<b className="text-[15px]">{s.free ? t('Passato') : t('Occupato')}</b></div>;
                  return (
                    <button key={c.id} type="button" onClick={() => show({ kind: 'free', slot: s, court: c })} aria-label={`${fmtTime(iso)}, ${c.name}, ${t('libero')}`} className={`${tile} border-dashed border-line`}>
                      {name}<b className="text-[15px]">{t('Libero')}</b>
                      {s.price != null && <span className={`text-[13px] ${s.special ? 'font-semibold text-accent' : 'text-muted'}`}>{euro(s.price, t.lang)}</span>}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>

      <dialog ref={dialog} onClick={(e) => { if (e.target === dialog.current) close(); }} aria-label={t('Prenotazione')}
        className="mx-auto mb-0 mt-auto w-full max-w-md border border-line bg-paper p-0 text-ink backdrop:bg-black/60 [border-radius:20px_20px_0_0]">
        <div className="px-[18px] pb-[calc(18px+var(--bottom))] pt-5">
          {(open?.kind === 'free' || open?.kind === 'closed') && <h3 className="text-lg font-semibold">{fmtKickoff(open.slot.start, t.lang)}, {open.court.name}</h3>}
          {open?.kind === 'free' && mode === 'menu' && (
            <div className="mt-4 space-y-3">
              <p className="text-[15px] text-muted">{t('Libero')}{open.slot.price != null && `, ${euro(open.slot.price, t.lang)}`}</p>
              <button type="button" onClick={() => setMode('segna')} className="btn-primary w-full">{t('Segna chi ha chiamato')}</button>
              <button type="button" onClick={() => setMode('prezzo')} className="btn-ghost w-full">{t('Cambia il prezzo')}</button>
              <button type="button" disabled={pending} onClick={() => run(() => slotAction(pitch, { court: open.slot.court, start: open.slot.start, kind: 'chiuso' }), close)} className="btn-ghost w-full">{t('Chiudi questo orario')}</button>
              {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
              <button type="button" onClick={() => close()} className="btn-ghost w-full">{t('Chiudi')}</button>
            </div>
          )}
          {open?.kind === 'free' && mode === 'prezzo' && (
            <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => slotAction(pitch, { court: open.slot.court, start: open.slot.start, kind: 'prezzo', price: Number(f.get('prezzo')) }), close); }}>
              <label className="label mt-4" htmlFor="nuovo-prezzo">{t('Prezzo di questo orario, €')}</label>
              <input id="nuovo-prezzo" name="prezzo" type="number" inputMode="numeric" min={0} max={1000} required defaultValue={open.slot.price} className="input" autoFocus />
              <p className="mt-2 text-sm text-muted">{t('Vale solo per questo orario. Per più giorni usa Prezzi e chiusure.')}</p>
              {error && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{error}</p>}
              <div className="mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2.5"><button type="button" onClick={() => setMode('menu')} className="btn-ghost">{t('Indietro')}</button><button disabled={pending} className="btn-primary">{pending ? t('Un attimo…') : t('Salva')}</button></div>
            </form>
          )}
          {open?.kind === 'free' && mode === 'segna' && (
            <form onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(() => addByPhone({ court: open.slot.court, start: open.slot.start, name: String(f.get('nome')), phone: String(f.get('telefono')), weeks: weekly ? Number(f.get('settimane')) : 1 }), close);
            }}>
              <label className="label mt-4" htmlFor="chi">{t('Chi gioca')}</label>
              <input id="chi" name="nome" className="input" maxLength={40} required autoFocus />
              <label className="label mt-4" htmlFor="num">{t('Telefono, se vuoi')}</label>
              <input id="num" name="telefono" type="tel" className="input" maxLength={20} />
              <label className="mt-4 flex min-h-[44px] items-center gap-3"><input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} className="h-6 w-6 accent-[rgb(var(--red))]" />{t('Ogni settimana alla stessa ora')}</label>
              {weekly && <label className="flex items-center gap-3">{t('Per quante settimane')} <input name="settimane" type="number" inputMode="numeric" min={2} max={30} defaultValue={10} required className="input !w-24" /></label>}
              {error && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{error}</p>}
              <div className="mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2.5"><button type="button" onClick={() => setMode('menu')} className="btn-ghost">{t('Indietro')}</button><button disabled={pending} className="btn-primary">{pending ? t('Un attimo…') : t('Segna')}</button></div>
            </form>
          )}
          {open?.kind === 'closed' && (
            <div className="mt-4 space-y-3">
              <p className="text-[15px] text-muted">{t('Chi gioca non vede questo orario.')}</p>
              <button type="button" disabled={pending} onClick={() => run(() => slotAction(pitch, { court: open.slot.court, start: open.slot.start, kind: 'aperto' }), close)} className="btn-primary w-full">{t('Riapri questo orario')}</button>
              {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
              <button type="button" onClick={() => close()} className="btn-ghost w-full">{t('Chiudi')}</button>
            </div>
          )}
          {open?.kind === 'taken' && (
            <>
              <h3 className="text-lg font-semibold">{open.b.name}</h3>
              <p className="text-[15px] text-muted">{fmtKickoff(open.b.start, t.lang)}, {open.b.court_name}, {euro(open.b.price, t.lang)}</p>
              <div className="mt-4 space-y-3">
                {open.b.phone && <a href={telHref(open.b.phone)} className="btn-ghost w-full">{t('Chiama')} {open.b.phone}</a>}
                {open.b.status === 'requested' && <button type="button" disabled={pending} onClick={() => run(() => decide(open.b.id, true), close)} className="btn-primary w-full">{t('Conferma')}</button>}
                <button type="button" disabled={pending} onClick={() => run(() => decide(open.b.id, false), close)} className="btn-ghost w-full !text-danger">{open.b.status === 'requested' ? t('Rifiuta') : t('Libera questo orario')}</button>
                {open.b.series && <button type="button" disabled={pending} onClick={() => run(() => decide(open.b.id, false, true), close)} className="btn-ghost w-full !text-danger">{t('Libera anche le settimane dopo')}</button>}
                {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
                <button type="button" onClick={() => close()} className="btn-ghost w-full">{t('Chiudi')}</button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}

/** Chiudi o riapri tutto il giorno, per tutti i campi. */
export function DayToggle({ pitch, day, closed }: { pitch: string; day: string; closed: boolean }) {
  const t = useT();
  const { pending, error, run } = useRun();
  return (
    <div>
      <button type="button" disabled={pending} onClick={() => { if (closed || confirm(t('Chiudere tutto il giorno? Le prenotazioni già fatte restano.'))) run(() => dayAction(pitch, day, closed ? 'aperto' : 'chiuso')); }}
        className="btn-ghost w-full">{closed ? t('Riapri tutto il giorno') : t('Chiudi tutto il giorno')}</button>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}

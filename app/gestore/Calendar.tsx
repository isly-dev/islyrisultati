'use client';

import { useRef, useState, useTransition } from 'react';
import { euro, fmtKickoff, fmtTime } from '@/lib/format';
import { telHref, type Booking, type Court, type Slot } from '@/lib/booking';
import { addByPhone, decide, type Result } from './actions';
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

type Open = { kind: 'free'; slot: Slot; court: Court } | { kind: 'taken'; b: Booking };

/** Righe = orari, colonne = campi. Libero: si tocca e si segna chi ha chiamato. */
export function Calendar({ courts, slots, bookings, now }: { courts: Court[]; slots: Slot[]; bookings: Booking[]; now: number }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [weekly, setWeekly] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const { pending, error, setError, run } = useRun();
  const show = (o: Open) => { setOpen(o); setWeekly(false); setError(null); setInfo(null); dialog.current?.showModal(); };
  const close = (r?: Result) => { dialog.current?.close(); setInfo(r?.info ?? null); };

  const times = [...new Set([...slots.map((s) => s.start), ...bookings.map((b) => b.start)].map((x) => +new Date(x)))].sort((a, b) => a - b);
  // un campo tolto può avere ancora prenotazioni vecchie da mostrare
  const cols = [...courts, ...bookings.filter((b) => !courts.some((c) => c.id === b.court)).filter((b, i, a) => a.findIndex((x) => x.court === b.court) === i).map((b) => ({ id: b.court, name: b.court_name, size: 10, price: 0 }))];
  if (!times.length) return <p className="my-4 text-muted">{t('Chiuso in questo giorno.')}</p>;
  const cell = 'flex min-h-[76px] w-full flex-col justify-between border-2 px-2.5 py-2 text-left text-sm leading-tight [border-radius:12px]';

  return (
    <>
      {info && <p role="status" className="mb-3 font-semibold text-accent">{info}</p>}
      <div className="-mx-[18px] overflow-x-auto px-[18px]">
        <table className="w-[calc(100%+16px)] table-fixed border-separate border-spacing-x-2 border-spacing-y-2" style={{ minWidth: 52 + cols.length * 130, marginInline: -8 }}>
          <thead><tr><th className="w-[50px]"><span className="sr-only">{t('Ora')}</span></th>{cols.map((c) => <th key={c.id} scope="col" className="truncate text-left text-[15px] font-semibold">{c.name}</th>)}</tr></thead>
          <tbody>
            {times.map((at) => {
              const iso = new Date(at).toISOString();
              return (
                <tr key={at}>
                  <th scope="row" className="pt-2 text-left align-top text-sm font-semibold text-muted">{fmtTime(iso)}</th>
                  {cols.map((c) => {
                    const b = bookings.find((x) => x.court === c.id && +new Date(x.start) === at);
                    const s = slots.find((x) => x.court === c.id && +new Date(x.start) === at);
                    if (b) {
                      const look = b.status === 'requested' ? 'border-dashed border-accent bg-paper' : b.source === 'app' ? 'border-accent bg-accent text-[rgb(var(--on))]' : 'border-transparent bg-ink text-paper';
                      return <td key={c.id}><button type="button" onClick={() => show({ kind: 'taken', b })} className={`${cell} ${look}`}><b className="line-clamp-2 break-words text-[15px]">{b.name}</b><span>{b.status === 'requested' ? t('Da confermare') : b.source === 'app' ? t('App') : b.series ? t('Ogni settimana') : t('Telefono')}</span></button></td>;
                    }
                    if (!s) return <td key={c.id} />;
                    if (!s.free || at <= now) return <td key={c.id}><div className={`${cell} border-transparent text-muted`}>{s.free ? t('Passato') : t('Occupato')}</div></td>;
                    return <td key={c.id}><button type="button" onClick={() => show({ kind: 'free', slot: s, court: c })} aria-label={`${fmtTime(iso)}, ${c.name}, ${t('libero: segna una prenotazione')}`} className={`${cell} border-dashed border-line text-muted`}><b className="text-[15px]">{t('Libero')}</b><span>{t('Tocca e segna')}</span></button></td>;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <dialog ref={dialog} onClick={(e) => { if (e.target === dialog.current) close(); }} aria-label={t('Prenotazione')}
        className="mx-auto mb-0 mt-auto w-full max-w-md border border-line bg-paper p-0 text-ink backdrop:bg-black/60 [border-radius:20px_20px_0_0]">
        <div className="px-[18px] pb-[calc(18px+var(--bottom))] pt-5">
          {open?.kind === 'free' && (
            <form onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(() => addByPhone({ court: open.slot.court, start: open.slot.start, name: String(f.get('nome')), phone: String(f.get('telefono')), weeks: weekly ? Number(f.get('settimane')) : 1 }), close);
            }}>
              <h3 className="text-lg font-semibold">{fmtKickoff(open.slot.start, t.lang)}, {open.court.name}</h3>
              <label className="label mt-4" htmlFor="chi">{t('Chi gioca')}</label>
              <input id="chi" name="nome" className="input" maxLength={40} required />
              <label className="label mt-4" htmlFor="num">{t('Telefono, se vuoi')}</label>
              <input id="num" name="telefono" type="tel" className="input" maxLength={20} />
              <label className="mt-4 flex min-h-[44px] items-center gap-3"><input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} className="h-6 w-6 accent-[rgb(var(--red))]" />{t('Ogni settimana alla stessa ora')}</label>
              {weekly && <label className="flex items-center gap-3">{t('Per quante settimane')} <input name="settimane" type="number" inputMode="numeric" min={2} max={30} defaultValue={10} required className="input !w-24" /></label>}
              {error && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{error}</p>}
              <div className="mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2.5"><button type="button" onClick={() => close()} className="btn-ghost">{t('Chiudi')}</button><button disabled={pending} className="btn-primary">{pending ? t('Un attimo…') : t('Segna')}</button></div>
            </form>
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

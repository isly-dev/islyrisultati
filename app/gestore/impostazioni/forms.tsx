'use client';

import { useState, useTransition } from 'react';
import type { Court, ManagedPitch } from '@/lib/booking';
import { saveCourt, saveHours, type Result } from '../actions';

/** Invia il modulo senza svuotarlo: se c'è un errore quello che hai scritto resta. */
function useForm(action: (f: FormData) => Promise<Result>) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result | null>(null);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    start(async () => { try { setResult(await action(f)); } catch { setResult({ ok: false, error: 'Non c\'è connessione. Riprova.' }); } });
  };
  const note = result && <p role={result.ok ? 'status' : 'alert'} className={`mt-2 text-sm font-semibold ${result.ok ? 'text-up' : 'text-danger'}`}>{result.ok ? result.info : result.error}</p>;
  return { pending, onSubmit, note };
}

export function CourtForm({ pitch, court, next }: { pitch: string; court?: Court; next?: number }) {
  const { pending, onSubmit, note } = useForm((f) => saveCourt(pitch, f));
  const id = court?.id ?? 'nuovo';
  return (
    <form onSubmit={onSubmit} className="card my-3.5">
      <input type="hidden" name="id" value={court?.id ?? ''} />
      <label className="label" htmlFor={`n-${id}`}>{court ? 'Nome' : 'Aggiungi un campo'}</label>
      <input id={`n-${id}`} name="nome" className="input" maxLength={30} defaultValue={court?.name ?? `Campo ${next}`} required />
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <div><label className="label" htmlFor={`g-${id}`}>Giocatori</label>
          <select id={`g-${id}`} name="giocatori" className="input" defaultValue={court?.size ?? 10}>{[5, 7, 8, 11].map((n) => <option key={n} value={n * 2}>{n} contro {n}</option>)}</select></div>
        <div><label className="label" htmlFor={`p-${id}`}>Prezzo, €</label><input id={`p-${id}`} name="prezzo" type="number" inputMode="numeric" min={0} max={1000} step={1} className="input" defaultValue={court?.price} required /></div>
      </div>
      <div className="mt-3.5 flex gap-2.5">
        {court && <button name="togli" value="1" disabled={pending} className="btn-ghost flex-1 !text-danger">Togli</button>}
        <button disabled={pending} className="btn-ghost flex-1">{court ? 'Salva' : 'Aggiungi'}</button>
      </div>
      {note}
    </form>
  );
}

const HALF = Array.from({ length: 49 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const DAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

export function HoursForm({ pitch }: { pitch: ManagedPitch }) {
  const { pending, onSubmit, note } = useForm((f) => saveHours(pitch.id, f));
  const times = (extra: string) => [...new Set([...HALF, extra])].sort();
  const check = 'h-6 w-6 shrink-0 accent-[rgb(var(--red))]';
  return (
    <form onSubmit={onSubmit} className="space-y-5 pt-3">
      <div className="grid grid-cols-3 gap-2.5">
        <div><label className="label" htmlFor="apre">Apre</label><select id="apre" name="apre" className="input !px-2.5" defaultValue={pitch.opens}>{times(pitch.opens).slice(0, -1).map((t) => <option key={t}>{t}</option>)}</select></div>
        <div><label className="label" htmlFor="chiude">Chiude</label><select id="chiude" name="chiude" className="input !px-2.5" defaultValue={pitch.closes}>{times(pitch.closes).slice(1).map((t) => <option key={t}>{t}</option>)}</select></div>
        <div><label className="label" htmlFor="durata">Partita</label><select id="durata" name="durata" className="input !px-2.5" defaultValue={pitch.slot_minutes}>{[60, 75, 90, 120].map((n) => <option key={n} value={n}>{n} min</option>)}</select></div>
      </div>
      <fieldset>
        <legend className="label">Giorni di apertura</legend>
        <div className="grid grid-cols-7 gap-1.5">
          {DAYS.map((d, i) => (
            <label key={d} className="chip grid min-h-[48px] cursor-pointer place-items-center !px-0 has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-[rgb(var(--on))] has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
              <input type="checkbox" name="giorni" value={i + 1} defaultChecked={pitch.weekdays.includes(i + 1)} className="sr-only" />{d}
            </label>
          ))}
        </div>
      </fieldset>
      <div><label className="label" htmlFor="telefono">Telefono per chi gioca</label><input id="telefono" name="telefono" type="tel" className="input" maxLength={20} defaultValue={pitch.phone ?? ''} /></div>
      <label className="flex items-start gap-3"><input type="checkbox" name="automatica" defaultChecked={pitch.auto_confirm} className={check} /><span><b className="font-semibold">Conferma da sola</b><br /><span className="text-sm text-muted">Senza, ogni richiesta aspetta il tuo sì.</span></span></label>
      <label className="flex items-start gap-3"><input type="checkbox" name="attivo" defaultChecked={pitch.managed || pitch.courts.length > 0} key={String(pitch.courts.length > 0)} className={check} /><span><b className="font-semibold">Prenotabile dall&apos;app</b><br /><span className="text-sm text-muted">Segna qui anche chi telefona, o due gruppi trovano lo stesso orario.</span></span></label>
      <div><button disabled={pending} className="btn-primary w-full">Salva</button>{note}</div>
    </form>
  );
}

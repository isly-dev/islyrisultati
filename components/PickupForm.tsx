'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Slots } from '@/app/campi/[id]/Slots';
import { courtDay } from '@/app/partitella/actions';
import { Submit } from '@/app/partitella/nuova/Submit';
import { useT } from '@/components/Lang';
import type { Day as Calendar } from '@/lib/booking';
import { SIZES } from '@/lib/pickup';
import type { Pitch } from '@/lib/pickupServer';

export type Day = { value: string; short: string; n: string; long: string };
export type PickupStart = { day: string; time: string; size: number; pitch: string; place: string };
const TIMES = ['18:00', '19:00', '20:00', '20:30', '21:00', '21:30', '22:00'];

/**
 * Dove, quando e in quanti, quasi tutto con un tocco. Serve a creare e a modificare (code).
 * Se il campo si prenota dall'app, al posto dell'ora ci sono i suoi orari liberi e si prenota da qui.
 */
export function PickupForm({ action, days, pitches, start, name, askName, replay, code, error, children }: {
  action: (f: FormData) => Promise<void>; days: Day[]; pitches: Pitch[]; start: PickupStart; name: string; askName?: boolean; replay?: boolean; code?: string; error?: string; children: ReactNode;
}) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const [pitch, setPitch] = useState(start.pitch);
  const [day, setDay] = useState(start.day);
  const [time, setTime] = useState(start.time);
  const managed = !!pitches.find((p) => p.id === pitch)?.managed;
  const week = managed ? days : days.slice(0, 8); // fino allo stesso giorno della settimana prossima
  const [otherDay, setOtherDay] = useState(!week.some((d) => d.value === start.day));
  const [otherTime, setOtherTime] = useState(!TIMES.includes(start.time));
  // i giorni prenotabili sono solo quelli della striscia; gli altri campi ne mostrano meno, più "Altro giorno"
  const picked = week.some((d) => d.value === day);
  const bookDay = picked ? day : week[0].value;
  const showOther = !managed && (otherDay || !picked);

  const which = `${pitch} ${bookDay}`;
  const [read, setRead] = useState<{ which: string; calendar: Calendar | null } | null>(null); // calendar null: non letto
  const calendar = read?.which === which ? read : null;
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!managed) return;
    let live = true;
    courtDay(pitch, bookDay).then((c) => c, () => null).then((c) => { if (live) setRead({ which, calendar: c }); });
    return () => { live = false; };
  }, [managed, pitch, bookDay, which, again]);

  // aprendo, il giorno e l'ora scelti possono stare fuori dalla striscia
  useEffect(() => root.current?.querySelectorAll('[aria-pressed="true"]').forEach((x) => x.scrollIntoView({ inline: 'center', block: 'nearest' })), []);
  const chip = (on: boolean) => `grid shrink-0 place-content-center border text-center font-semibold [border-radius:12px] ${on ? 'border-accent bg-accent text-[rgb(var(--on))]' : 'border-line bg-paper'}`;
  const strip = '-mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-1 [scrollbar-width:none]';
  return (
    <div ref={root} className="space-y-6 pt-3">
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}

      <div>
        <label className="label" htmlFor="campo">{t('Campo')}</label>
        <select id="campo" className="input" value={pitch} onChange={(e) => setPitch(e.target.value)}>
          <option value="">{t('Lo decido dopo')}</option>
          {pitches.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.city}{p.managed && ` (${t('si prenota qui')})`}</option>)}
          <option value="altro">{t('Un altro campo')}</option>
        </select>
      </div>

      <div role="group" aria-label={t('Giorno')}>
        <p className="label">{t('Giorno')}</p>
        <div className={strip}>
          {week.map((d) => {
            const on = !showOther && bookDay === d.value;
            return <button key={d.value} type="button" aria-label={d.long} aria-pressed={on} onClick={() => { setDay(d.value); setOtherDay(false); }} className={`${chip(on)} h-[60px] w-[60px] text-sm leading-tight`}>{d.short}<b className="text-lg">{d.n}</b></button>;
          })}
          {!managed && <button type="button" aria-pressed={showOther} onClick={() => setOtherDay(true)} className={`${chip(showOther)} h-[60px] px-4 text-sm`}>{t('Altro giorno')}</button>}
        </div>
        {showOther && <input type="date" aria-label={t('Altro giorno')} className="input mt-2" min={days[0].value} value={day} onChange={(e) => { setDay(e.target.value); setOtherDay(true); }} />}
      </div>

      {managed ? (
        <div>
          <p className="label">{t('Orari liberi')}</p>
          {!calendar ? <p role="status" className="py-4 text-muted">{t('Un attimo…')}</p>
            : !calendar.calendar ? <button type="button" onClick={() => setAgain((n) => n + 1)} className="btn-ghost w-full">{t('Non c\'è connessione. Riprova.')}</button>
              : <Slots key={which} courts={calendar.calendar.courts} slots={calendar.calendar.slots} code={code ?? null} logged name={name} here="" time={replay ? start.time : undefined} onStale={() => setAgain((n) => n + 1)} />}
        </div>
      ) : (
        <form action={action} className="space-y-6">
          <input type="hidden" name="campo" value={pitch} />
          <input type="hidden" name="giorno" value={day} />
          {pitch === 'altro' && <div><label className="label" htmlFor="luogo">{t('Dove si gioca')}</label><input id="luogo" name="luogo" className="input" minLength={2} maxLength={60} defaultValue={start.place} required /></div>}

          <div role="group" aria-label={t('Ora')}>
            <p className="label">{t('Ora')}</p>
            <div className={strip}>
              {TIMES.map((x) => <button key={x} type="button" aria-pressed={!otherTime && time === x} onClick={() => { setTime(x); setOtherTime(false); }} className={`${chip(!otherTime && time === x)} h-12 px-3.5`}>{x}</button>)}
              <button type="button" aria-pressed={otherTime} onClick={() => setOtherTime(true)} className={`${chip(otherTime)} h-12 px-4 text-sm`}>{t('Altra ora')}</button>
            </div>
            {otherTime ? <input type="time" name="ora" aria-label={t('Altra ora')} className="input mt-2" value={time} onChange={(e) => setTime(e.target.value)} required /> : <input type="hidden" name="ora" value={time} />}
          </div>

          <fieldset>
            <legend className="label">{t('In quanti per squadra')}</legend>
            <div className="grid grid-cols-4 gap-2">
              {SIZES.map((n) => (
                <label key={n} className="chip grid min-h-[52px] cursor-pointer place-items-center text-xl has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-[rgb(var(--on))] has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
                  <input type="radio" name="giocatori" value={n} defaultChecked={n === start.size} className="sr-only" />{n / 2}
                </label>
              ))}
            </div>
          </fieldset>

          {askName && (
            <details open={!name}>
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 text-[15px] [&::-webkit-details-marker]:hidden"><span className="min-w-0 truncate">{t('Gli amici ti vedono come')} <b>{name}</b></span><span className="shrink-0 font-semibold text-accent">{t('Cambia')}</span></summary>
              <label className="label mt-1" htmlFor="nome">{t('Il tuo nome')}</label><input id="nome" name="nome" className="input" maxLength={20} defaultValue={name} autoComplete="given-name" />
            </details>
          )}
          <Submit>{children}</Submit>
        </form>
      )}
    </div>
  );
}

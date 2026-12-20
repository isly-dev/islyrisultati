'use client';

import { useState, useTransition } from 'react';
import { useT } from '@/components/Lang';
import type { Court } from '@/lib/booking';
import type { Key } from '@/lib/i18n';
import { deleteRule, saveRule } from '../actions';
import { useForm } from '../impostazioni/forms';

const DAYS: Key[] = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const HALF = Array.from({ length: 49 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

/** Una regola su più giorni: chiudi, o un prezzo diverso. Vale la più recente. */
export function RuleForm({ pitch, courts, today, price }: { pitch: string; courts: Court[]; today: string; price: number }) {
  const t = useT();
  const [kind, setKind] = useState<'prezzo' | 'chiuso'>('prezzo');
  const [slots, setSlots] = useState(true);
  const { pending, onSubmit, note } = useForm((f) => saveRule(pitch, f));
  const chip = 'chip grid min-h-[48px] cursor-pointer place-items-center has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-[rgb(var(--on))] has-[:focus-visible]:outline has-[:focus-visible]:outline-2';
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="label">{t('Cosa vuoi fare')}</legend>
        <label className={chip}><input type="radio" name="tipo" value="prezzo" checked={kind === 'prezzo'} onChange={() => setKind('prezzo')} className="sr-only" />{t('Prezzo diverso')}</label>
        <label className={chip}><input type="radio" name="tipo" value="chiuso" checked={kind === 'chiuso'} onChange={() => setKind('chiuso')} className="sr-only" />{t('Chiudi')}</label>
      </fieldset>
      {courts.length > 1 && (
        <div><label className="label" htmlFor="r-campo">{t('Quale campo')}</label>
          <select id="r-campo" name="campo" className="input" defaultValue=""><option value="">{t('Tutti i campi')}</option>{courts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <div><label className="label" htmlFor="r-dal">{t('Dal')}</label><input id="r-dal" name="dal" type="date" min={today} defaultValue={today} required className="input !px-2" /></div>
        <div><label className="label" htmlFor="r-al">{t('Al')}</label><input id="r-al" name="al" type="date" min={today} required className="input !px-2" /></div>
      </div>
      <fieldset>
        <legend className="label">{t('Solo questi giorni')} <span className="font-normal normal-case text-muted">{t('(nessuno = tutti)')}</span></legend>
        <div className="grid grid-cols-7 gap-1.5">{DAYS.map((d, i) => <label key={d} className={`${chip} !px-0`}><input type="checkbox" name="giorni" value={i + 1} className="sr-only" />{t(d)}</label>)}</div>
      </fieldset>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="label">{t('Orario')}</legend>
        <label className={chip}><input type="radio" name="orario" value="fasce" checked={slots} onChange={() => setSlots(true)} className="sr-only" />{t('Dalle… alle…')}</label>
        <label className={chip}><input type="radio" name="orario" value="tutto" checked={!slots} onChange={() => setSlots(false)} className="sr-only" />{t('Tutto il giorno')}</label>
      </fieldset>
      {slots && (
        <div className="grid grid-cols-2 gap-2.5">
          <div><label className="label" htmlFor="r-dalle">{t('Dalle')}</label><select id="r-dalle" name="dalle" className="input" defaultValue="18:00">{HALF.slice(0, -1).map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label className="label" htmlFor="r-alle">{t('Alle')}</label><select id="r-alle" name="alle" className="input" defaultValue="21:00">{HALF.slice(1).map((x) => <option key={x}>{x}</option>)}</select></div>
        </div>
      )}
      {kind === 'prezzo' && <div><label className="label" htmlFor="r-prezzo">{t('Prezzo, €')}</label><input id="r-prezzo" name="prezzo" type="number" inputMode="numeric" min={0} max={1000} required defaultValue={price} className="input" /></div>}
      <p className="text-sm text-muted">{kind === 'prezzo' ? t('Vale per le prenotazioni nuove: chi ha già prenotato paga il prezzo di allora.') : t('Chi gioca non vede più quegli orari. Le prenotazioni già fatte restano.')}</p>
      <div><button disabled={pending} className="btn-primary w-full">{pending ? t('Un attimo…') : kind === 'prezzo' ? t('Salva il prezzo') : t('Chiudi questi orari')}</button>{note}</div>
    </form>
  );
}

export function DeleteRule({ id }: { id: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="shrink-0 text-right">
      <button type="button" disabled={pending} onClick={() => start(async () => { const r = await deleteRule(id); setError(r.ok ? null : r.error ?? null); })}
        className="min-h-[44px] text-sm font-semibold text-danger">{t('Togli')}</button>
      {error && <small role="alert" className="block text-danger">{error}</small>}
    </span>
  );
}

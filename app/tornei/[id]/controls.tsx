'use client';

import { useState, useTransition } from 'react';
import { useT } from '@/components/Lang';
import { joinTournament, leaveTournament, type Result } from '../actions';

export function useAction() {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (job: () => Promise<Result>, done?: () => void) => start(async () => {
    setError(null);
    try { const r = await job(); if (r && !r.ok) setError(r.error ?? null); else done?.(); } catch { setError(t('Non c\'è connessione. Riprova.')); }
  });
  const note = error && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>;
  return { pending, run, note };
}

export function JoinTeam({ id, name }: { id: string; name: string }) {
  const t = useT();
  const { pending, run, note } = useAction();
  return (
    <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => joinTournament(id, f)); }} className="card space-y-3">
      <h2 className="display text-[26px]">{t('Iscrivi la tua squadra')}</h2>
      <div><label className="label" htmlFor="squadra">{t('Nome della squadra')}</label><input id="squadra" name="squadra" className="input" minLength={2} maxLength={40} required /></div>
      <div className="grid grid-cols-2 gap-2.5">
        <div><label className="label" htmlFor="capitano">{t('Capitano')}</label><input id="capitano" name="capitano" className="input" maxLength={40} required defaultValue={name} /></div>
        <div><label className="label" htmlFor="telefono">{t('Telefono')}</label><input id="telefono" name="telefono" type="tel" className="input" maxLength={20} required /></div>
      </div>
      <p className="text-sm text-muted">{t('Il telefono lo vede solo il campo, per organizzare le partite.')}</p>
      <button disabled={pending} className="btn-primary w-full">{pending ? t('Un attimo…') : t('Iscrivi la squadra')}</button>
      {note}
    </form>
  );
}

export function RemoveTeam({ id, team, label }: { id: string; team: string; label: string }) {
  const t = useT();
  const { pending, run, note } = useAction();
  return (
    <span>
      <button type="button" disabled={pending} onClick={() => { if (confirm(t('Sicuro?'))) run(() => leaveTournament(id, team)); }}
        className="min-h-[44px] text-sm font-semibold text-danger">{label}</button>
      {note}
    </span>
  );
}

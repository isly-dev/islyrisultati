'use client';

import { useState, useTransition } from 'react';
import { useT } from '@/components/Lang';
import { review } from './actions';

export function Review({ pitch }: { pitch: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const go = (ok: boolean) => start(async () => { const r = await review(pitch, ok, note); setError(r.ok ? null : r.error ?? null); });
  return (
    <div className="mt-3 space-y-2">
      <label className="label" htmlFor={`nota-${pitch}`}>{t('Perché no (lo legge il gestore)')}</label>
      <input id={`nota-${pitch}`} className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex gap-2.5">
        <button type="button" disabled={pending || !note.trim()} onClick={() => go(false)} className="btn-ghost flex-1 !text-danger">{t('Rifiuta')}</button>
        <button type="button" disabled={pending} onClick={() => go(true)} className="btn-primary flex-1">{t('Approva')}</button>
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}

'use client';

import { joinGroup } from '@/app/actions';
import { useT } from '@/components/Lang';

/** Per chi ha ricevuto un codice invece del link. */
export function JoinForm({ error }: { error?: string }) {
  const t = useT();
  return (
    <form action={joinGroup}>
      <label className="mb-2 block font-semibold" htmlFor="code">{t('Ho un codice invito')}</label>
      <div className="flex gap-2">
        <input id="code" name="code" className="input min-w-0 flex-1" placeholder="a1b2c3d4" autoFocus={!!error} autoCapitalize="none" autoComplete="off" aria-describedby={error && 'code-error'} required />
        <button className="btn-primary shrink-0">{t('Entra')}</button>
      </div>
      {error && <p id="code-error" role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </form>
  );
}

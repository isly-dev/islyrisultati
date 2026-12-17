'use client';

import Link from 'next/link';
import { useRef } from 'react';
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

/** Un solo tasto per iniziare: lega, campo o calcetto. */
export function NewGame() {
  const t = useT();
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();
  const row = 'flex min-h-[68px] items-center justify-between gap-3 border-b border-line py-2.5';
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()} className="btn-primary shrink-0 !px-4"><span aria-hidden>+</span>{t('Nuovo')}</button>
      <dialog ref={sheet} aria-labelledby="new-game" onClick={(e) => { if (e.target === sheet.current) close(); }}
        className="mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-md border border-line bg-paper p-0 text-ink backdrop:bg-black/60 [border-radius:20px_20px_0_0]">
        <div className="px-[18px] pb-[calc(18px+var(--bottom))] pt-5">
          <h2 id="new-game" className="mb-1 text-lg font-semibold">{t('Cosa vuoi fare?')}</h2>
          <Link href="/nuovo" onClick={close} className={row}>
            <span><b className="block font-semibold">{t('Sfida sui risultati')}</b><small className="text-sm text-muted">{t('Indovina le partite e sfida gli amici')}</small></span><span aria-hidden className="font-cond text-2xl">›</span>
          </Link>
          <Link href="/campi" onClick={close} className={row}>
            <span><b className="block font-semibold">{t('Prenota un campo')}</b><small className="text-sm text-muted">{t('Scegli dove e quando giocare')}</small></span><span aria-hidden className="font-cond text-2xl">›</span>
          </Link>
          <Link href="/partitella/nuova" onClick={close} className={row}>
            <span><b className="block font-semibold">{t('Organizza un calcetto')}</b><small className="text-sm text-muted">{t('Trova il campo e chi viene')}</small></span><span aria-hidden className="font-cond text-2xl">›</span>
          </Link>
          <button type="button" onClick={close} className="btn-ghost mt-5 w-full">{t('Chiudi')}</button>
        </div>
      </dialog>
    </>
  );
}

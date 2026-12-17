'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Share } from '@capacitor/share';
import { Section } from '@/components/ui';
import { addFriend, answer, cancelCourt, cancelPickup, removePlayer, setBooked, shuffleTeams, type Result } from '@/app/partitella/actions';
import { useT } from '@/components/Lang';

/** Esegue un'azione e tiene l'errore da mostrare. */
function useAction() {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (f: () => Promise<Result>, done?: () => void) => start(async () => {
    setError(null);
    try {
      const r = await f();
      if (r.ok) done?.(); else setError(r.error ?? t('Errore'));
    } catch { setError(t('Non c\'è connessione. Riprova.')); }
  });
  return { pending, error, run };
}

const Err = ({ text }: { text: string | null }) => (text ? <p role="alert" className="mt-2 text-sm text-danger">{text}</p> : null);

/** Gli ospiti non hanno la diretta di Supabase: la pagina aperta si aggiorna da sola ogni 20 secondi. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (!document.hidden) router.refresh(); };
    const timer = setInterval(refresh, 20_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [router]);
  return null;
}

export function Answer({ code, going, name: initial, full }: { code: string; going: boolean | null; name: string; full: boolean }) {
  const t = useT();
  const [name, setName] = useState(initial);
  const { pending, error, run } = useAction();
  const send = (yes: boolean) => run(() => answer(code, yes, name));
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[calc(14px+var(--bottom))] pt-3 shadow-[0_-10px_24px_-14px_rgb(var(--shadow)/.45)]">
      <form className="mx-auto max-w-md px-[18px]" onSubmit={(e) => { e.preventDefault(); send(true); }}>
        {going === null && (
          <div className="mb-3 flex items-center gap-3">
            <label htmlFor="nome" className="shrink-0 font-semibold">{t('Il tuo nome')}</label>
            <input id="nome" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="given-name" required />
          </div>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2.5">
          {going === true ? (
            <button type="button" disabled={pending} onClick={() => send(false)} className="btn-ghost col-span-2">{t('Non posso più')}</button>
          ) : (
            <>
              {going === null
                ? <button type="button" disabled={pending} onClick={() => send(false)} className="btn-ghost">{t('Non posso')}</button>
                : <span className="self-center text-sm text-muted">{t('Hai cambiato idea?')}</span>}
              <button disabled={pending} className="btn-primary">{pending ? t('Un attimo…') : full ? t('Mettimi in lista') : t('Ci sono')}</button>
            </>
          )}
        </div>
        <Err text={error} />
      </form>
    </div>
  );
}

/** Dalla pagina iniziale, per chi aveva detto di no: ci ripensa con un tocco. */
export function Join({ code, name, full }: { code: string; name: string; full: boolean }) {
  const t = useT();
  const { pending, error, run } = useAction();
  return <><button type="button" disabled={pending} onClick={() => run(() => answer(code, true, name))} className="btn-primary w-full">{pending ? t('Un attimo…') : full ? t('Mettimi in lista') : t('Ci sono')}</button><Err text={error} /></>;
}

export function ShareButton({ text, main, path }: { text: string; main: boolean; path?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = path ? location.origin + path : location.href.split(/[?#]/)[0];
    if ((await Share.canShare()).value) {
      try { await Share.share({ text, url }); } catch { /* annullato */ }
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return <button type="button" onClick={share} className={`${main ? 'btn-primary' : 'btn-ghost'} mt-4 w-full`}>{copied ? t('Link copiato') : t('Invita su WhatsApp')}</button>;
}

/** Disdice solo il campo: la partita resta, con le risposte di tutti. */
export function CancelCourt({ code }: { code: string }) {
  const t = useT();
  const { pending, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className="mt-2 min-h-[44px] text-[15px] font-semibold text-danger">{t('Disdici il campo')}</button>;
  return (
    <div className="mt-4">
      <p className="mb-2.5 font-semibold">{t('Disdici il campo? La partita resta, ma l\'orario torna libero per tutti.')}</p>
      <div className="flex gap-2.5">
        <button type="button" onClick={() => setAsking(false)} className="btn-ghost flex-1">{t('No')}</button>
        <button type="button" disabled={pending} onClick={() => run(() => cancelCourt(code))} className="btn-ghost flex-1 !text-danger">{t('Sì, disdici')}</button>
      </div>
      <Err text={error} />
    </div>
  );
}

export function Organizer({ code, booked, manual, canShuffle, players }: { code: string; booked: boolean; manual: boolean; canShuffle: boolean; players: { id: string; name: string }[] }) {
  const t = useT();
  const { pending, error, run } = useAction();
  const [friend, setFriend] = useState('');
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Section>{t('Organizzi tu')}</Section>
      <div className="mt-3 space-y-3">
        {manual && <button type="button" disabled={pending} onClick={() => run(() => setBooked(code, !booked))} className="btn-ghost w-full">{booked ? t('Il campo non è più prenotato') : t('Ho prenotato il campo')}</button>}
        {canShuffle && <button type="button" disabled={pending} onClick={() => run(() => shuffleTeams(code))} className="btn-ghost w-full">{t('Rifai squadre')}</button>}
        <form className="flex gap-2.5" onSubmit={(e) => { e.preventDefault(); run(() => addFriend(code, friend), () => setFriend('')); }}>
          <label htmlFor="amico" className="sr-only">{t('Nome dell\'amico')}</label>
          <input id="amico" className="input" value={friend} onChange={(e) => setFriend(e.target.value)} maxLength={20} placeholder={t('Aggiungi un amico')} required />
          <button disabled={pending} className="btn-ghost">{t('Aggiungi')}</button>
        </form>
        <Err text={error} />
        {players.length > 0 && (
          <details>
            <summary className="flex min-h-[44px] cursor-pointer items-center text-[15px] font-semibold">{t('Togli qualcuno')}</summary>
            <ul>
              {players.map((p) => (
                <li key={p.id} className="flex items-center justify-between border-b border-line">
                  {p.name}
                  <button type="button" disabled={pending} onClick={() => run(() => removePlayer(code, p.id))} className="min-h-[44px] px-2 text-sm font-semibold text-danger" aria-label={t('Togli {nome}', { nome: p.name })}>{t('Togli')}</button>
                </li>
              ))}
            </ul>
          </details>
        )}
        {asking ? (
          <div className="card">
            <p className="mb-3 font-semibold">{t('Annulli la partita per tutti? Non si può tornare indietro.')}</p>
            <div className="flex gap-2.5">
              <button type="button" onClick={() => setAsking(false)} className="btn-ghost flex-1">{t('No')}</button>
              <button type="button" disabled={pending} onClick={() => run(() => cancelPickup(code))} className="btn-ghost flex-1 !text-danger">{t('Sì, annulla')}</button>
            </div>
          </div>
        ) : <button type="button" onClick={() => setAsking(true)} className="min-h-[44px] w-full text-[15px] font-semibold text-danger">{t('Annulla la partita')}</button>}
      </div>
    </>
  );
}

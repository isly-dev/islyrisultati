'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Share } from '@capacitor/share';
import { Section } from '@/components/ui';
import { Turf, type Spot } from '@/components/Turf';
import { best, VOTES, type Place, type Votes as VotesData } from '@/lib/pickup';
import { addPlayer, answer, answerFor, cancelCourt, cancelPickup, inviteFriend, removePlayer, setBooked, setScore, showVotes, shuffleTeams, uninvite, vote, type Result } from '@/app/partitella/actions';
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

export function Answer({ code, going, name: initial, full, invite }: { invite: string | null; code: string; going: boolean | null; name: string; full: boolean }) {
  const t = useT();
  const [name, setName] = useState(initial);
  const { pending, error, run } = useAction();
  const send = (yes: boolean) => run(() => answer(code, yes, name, invite));
  return (
    <div className="card mt-4 text-left text-ink">
      <form onSubmit={(e) => { e.preventDefault(); send(true); }}>
        {going === null && (
          <div className="mb-3 flex items-center gap-3">
            <label htmlFor="nome" className="shrink-0 font-semibold">{t('Il tuo nome')}</label>
            <input id="nome" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder={t('Come ti chiamano')} autoComplete="given-name" required />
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

/** Apre la condivisione del telefono; se non c'è, copia il link. */
function useShare() {
  const [copied, setCopied] = useState(false);
  async function share(text: string, path?: string) {
    const url = path ? location.origin + path : location.href.split(/[?#]/)[0];
    try {
      if ((await Share.canShare()).value) return await Share.share({ text, url });
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* annullato */ }
  }
  return { copied, share };
}

export function ShareButton({ text, main, path }: { text: string; main: boolean; path?: string }) {
  const t = useT();
  const { copied, share } = useShare();
  return <button type="button" onClick={() => share(text, path)} className={`${main ? 'btn-primary' : 'btn-ghost'} mt-4 w-full`}>{copied ? t('Link copiato') : t('Invita su WhatsApp')}</button>;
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

/** Il campo di chi organizza: si tocca una maglia vuota e si mette qualcuno in quel posto. */
export function Field({ code, teams, text }: { code: string; teams: [Spot[], Spot[]]; text: string }) {
  const t = useT();
  const { pending, error, run } = useAction();
  const { copied, share } = useShare();
  const sheet = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [at, setAt] = useState<Place>({ side: 0, spot: 0 });
  const close = () => sheet.current?.close();
  const add = () => run(() => addPlayer(code, name, at), close);
  const invite = () => {
    let token: string | undefined;
    run(async () => { const r = await inviteFriend(code, name, at); token = r.token; return r; }, () => { close(); if (token) share(text, `/p/${code}?per=${token}`); });
  };
  return (
    <>
      <Turf teams={teams} label={t('In campo')} add={{ label: t('Aggiungi un giocatore'), run: (place) => { setAt(place); setName(''); sheet.current?.showModal(); } }} />
      <p role="status" className="mt-2 text-[15px]">{copied ? t('Link copiato') : t('Tocca una maglia vuota per aggiungere un giocatore.')}</p>
      <dialog ref={sheet} aria-labelledby="aggiungi" onClick={(e) => { if (e.target === sheet.current) close(); }}
        className="mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-md border border-line bg-paper p-0 text-left text-ink backdrop:bg-black/60 [border-radius:20px_20px_0_0]">
        <form onSubmit={(e) => { e.preventDefault(); add(); }} className="px-[18px] pb-[calc(18px+var(--bottom))] pt-5">
          <h2 id="aggiungi" className="mb-3 text-lg font-semibold">{t('Aggiungi un giocatore')}</h2>
          <label htmlFor="giocatore" className="label">{t('Nome del giocatore')}</label>
          <input id="giocatore" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="off" autoFocus required />
          <button disabled={pending || !name.trim()} className="btn-primary mt-4 w-full">{pending ? t('Un attimo…') : t('Aggiungi subito')}</button>
          <p className="mb-4 mt-2 text-sm text-muted">{t('Per chi ti ha già detto sì.')}</p>
          <button type="button" disabled={pending || !name.trim()} onClick={invite} className="btn-ghost w-full">{t('Manda un invito')}</button>
          <p className="mt-2 text-sm text-muted">{t('Risponde dal suo link. Se dice sì, va in questo posto.')}</p>
          <Err text={error} />
          <button type="button" onClick={close} className="mt-3 min-h-[44px] w-full text-[15px] font-semibold">{t('Chiudi')}</button>
        </form>
      </dialog>
    </>
  );
}

/** Inviti per nome: ognuno ha un link suo, e qui si vede chi non ha ancora risposto. */
export function Invites({ code, text, waiting }: { code: string; text: string; waiting: { token: string; name: string }[] }) {
  const t = useT();
  const { pending, error, run } = useAction();
  const { copied, share } = useShare();
  const [friend, setFriend] = useState('');
  const send = (token: string) => share(text, `/p/${code}?per=${token}`);
  const small = 'min-h-[44px] text-sm font-semibold';
  return (
    <>
      <form className="mt-4" onSubmit={(e) => {
        e.preventDefault();
        let token: string | undefined;
        run(async () => { const r = await inviteFriend(code, friend); token = r.token; return r; }, () => { setFriend(''); if (token) send(token); });
      }}>
        <label htmlFor="amico" className="label">{t('Invita un amico per nome')}</label>
        <div className="flex gap-2.5">
          <input id="amico" className="input" value={friend} onChange={(e) => setFriend(e.target.value)} maxLength={20} placeholder="Gianmarco" autoComplete="off" required />
          <button disabled={pending} className="btn-ghost">{t('Invita')}</button>
        </div>
        <p className="mt-2 text-sm text-muted">{copied ? t('Link copiato') : t('Gli mandi un link solo suo: sai chi ha risposto, anche se si mette un altro nome.')}</p>
      </form>
      <Err text={error} />
      {waiting.length > 0 && (
        <>
          <Section right={waiting.length}>{t('In attesa di risposta')}</Section>
          <ul>
            {waiting.map((x) => (
              <li key={x.token} className="border-b border-line py-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate font-semibold">{x.name}</span>
                  <button type="button" onClick={() => send(x.token)} className="btn-ghost shrink-0" aria-label={t('Manda il link a {nome}', { nome: x.name })}>{t('Manda link')}</button>
                </div>
                <div className="flex gap-5">
                  <button type="button" disabled={pending} onClick={() => run(() => answerFor(code, x.token, true))} className={small} aria-label={t('{nome} viene', { nome: x.name })}>{t('Viene')}</button>
                  <button type="button" disabled={pending} onClick={() => run(() => answerFor(code, x.token, false))} className={small} aria-label={t('{nome} non viene', { nome: x.name })}>{t('Non viene')}</button>
                  <button type="button" disabled={pending} onClick={() => run(() => uninvite(code, x.token))} className={`${small} ml-auto text-danger`} aria-label={t('Togli {nome}', { nome: x.name })}>{t('Togli')}</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

export function Organizer({ code, booked, manual, canShuffle, players }: { code: string; booked: boolean; manual: boolean; canShuffle: boolean; players: { id: string; name: string }[] }) {
  const t = useT();
  const { pending, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Section>{t('Organizzi tu')}</Section>
      <div className="mt-3 space-y-3">
        <Link href={`/p/${code}/modifica`} className="btn-ghost w-full">{t('Cambia giorno, ora o campo')}</Link>
        {manual && <button type="button" disabled={pending} onClick={() => run(() => setBooked(code, !booked))} className="btn-ghost w-full">{booked ? t('Il campo non è più prenotato') : t('Ho prenotato il campo')}</button>}
        {canShuffle && <button type="button" disabled={pending} onClick={() => run(() => shuffleTeams(code))} className="btn-ghost w-full">{t('Rifai squadre')}</button>}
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

/** Chi organizza, dal fischio d'inizio: quanto è finita. Vuoto e salva per togliere il risultato. */
export function Score({ code, score }: { code: string; score: [number, number] | null }) {
  const t = useT();
  const { pending, error, run } = useAction();
  const [v, setV] = useState(score ? score.map(String) : ['', '']);
  const num = (s: string) => (s.trim() === '' ? null : Number(s));
  const box = 'score !w-16 text-center';
  return (
    <>
      <Section>{t('Risultato')}</Section>
      <form className="mt-3" onSubmit={(e) => { e.preventDefault(); run(() => setScore(code, num(v[0]), num(v[1]))); }}>
        <div className="flex items-end justify-center gap-3">
          {[t('Chiari'), t('Scuri')].map((label, i) => (
            <label key={label} className="flex flex-col items-center gap-1 text-sm font-semibold">
              {label}
              <input type="number" inputMode="numeric" min={0} max={99} value={v[i]} className={box}
                onChange={(e) => setV(i ? [v[0], e.target.value] : [e.target.value, v[1]])} />
            </label>
          ))}
        </div>
        <button type="submit" disabled={pending} className="btn-ghost mt-3 w-full">{pending ? t('Salvataggio…') : t('Salva il risultato')}</button>
        <Err text={error} />
      </form>
    </>
  );
}

/** Voti dopo la partita: chi ha giocato vota gli altri; le medie si vedono quando hanno votato tutti, o dopo. */
export function Votes({ code, v, players, owner, closes }: { code: string; v: VotesData; players: { id: string; name: string }[]; owner: boolean; closes: string }) {
  const t = useT();
  const { pending, error, run } = useAction();
  const [pick, setPick] = useState<Record<string, number>>(v.mine);
  const [saved, setSaved] = useState(false);
  const name = new Map(players.map((x) => [x.id, x.name]));

  if (v.results) {
    const top = new Set(best(v.results));
    const none = players.filter((x) => !v.results!.some((r) => r.player === x.id));
    return (
      <>
        <Section>{t('Pagelle')}</Section>
        <ol>
          {v.results.map((r) => (
            <li key={r.player} className="flex min-h-[52px] items-center gap-3 border-b border-line">
              <span className="min-w-0 flex-1"><b className={`block truncate font-semibold ${r.player === v.me ? 'text-accent' : ''}`}>{name.get(r.player) ?? '?'}</b>
                {top.has(r.player) && <small className="text-sm font-semibold text-accent">{t('Migliore in campo')}</small>}</span>
              <small className="shrink-0 text-sm text-muted">{t(r.votes === 1 ? '1 voto' : '{n} voti', { n: r.votes })}</small>
              <b className="w-12 shrink-0 text-right font-cond text-[28px] tabular-nums">{r.avg.toLocaleString(t.lang === 'it' ? 'it-IT' : 'en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b>
            </li>
          ))}
          {none.map((x) => <li key={x.id} className="flex min-h-[44px] items-center justify-between border-b border-line text-muted"><span className="truncate">{x.name}</span><span>{t('Nessun voto')}</span></li>)}
        </ol>
      </>
    );
  }

  const others = players.filter((x) => x.id !== v.me);
  const chip = 'grid min-h-[44px] cursor-pointer place-items-center rounded-[10px] border border-line bg-tint font-cond text-lg font-bold has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-[rgb(var(--on))] has-[:focus-visible]:outline has-[:focus-visible]:outline-2';
  return (
    <>
      <Section right={`${v.voters}/${v.field}`}>{t('Voti')}</Section>
      <p className="text-[15px] text-muted">{t('Le medie si vedono quando votano tutti, o {quando}. I voti di ognuno restano segreti.', { quando: closes })}</p>
      {v.me && (
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); setSaved(false); run(() => vote(code, pick), () => setSaved(true)); }}>
          {others.map((x) => (
            <fieldset key={x.id} className="border-b border-line py-3">
              <legend className="mb-2 font-semibold">{x.name}</legend>
              <div className="grid grid-cols-7 gap-1.5">
                {VOTES.map((n) => (
                  <label key={n} className={chip}>
                    <input type="radio" name={x.id} value={n} checked={pick[x.id] === n} onChange={() => { setPick({ ...pick, [x.id]: n }); setSaved(false); }} className="sr-only" />{n}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <button type="submit" disabled={pending || !Object.keys(pick).length} className="btn-primary mt-4 w-full">{pending ? t('Salvataggio…') : Object.keys(v.mine).length ? t('Cambia i voti') : t('Salva i voti')}</button>
          {saved && <p role="status" className="mt-2 text-sm font-semibold text-accent">{t('Voti salvati.')}</p>}
          <Err text={error} />
        </form>
      )}
      {owner && (
        <button type="button" disabled={pending} onClick={() => { if (confirm(t('Mostrare le medie adesso? Dopo non si vota più.'))) run(() => showVotes(code)); }} className="btn-ghost mt-3 w-full">
          {t('Mostra i voti adesso')}</button>
      )}
      {!v.me && owner && <Err text={error} />}
    </>
  );
}

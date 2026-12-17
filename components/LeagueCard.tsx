'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { savePrediction } from '@/app/actions';
import { useT } from '@/components/Lang';
import { Minute } from '@/components/Minute';
import type { League } from '@/lib/homeServer';

type Match = NonNullable<League['match']>;

/** Una lega in pagina iniziale: la partita in corso, o la prossima da pronosticare senza entrare. */
export function LeagueCard({ g }: { g: League }) {
  const t = useT();
  const [saved, setSaved] = useState<string | null>(null);
  const m = g.match, base = `/g/${g.id}`;
  return (
    <section aria-label={g.name} className="card my-2.5 !px-3.5 !py-0">
      <Link href={base} className="flex items-center justify-between gap-3 py-3">
        <span className="min-w-0">
          <small className="block text-[13px] font-semibold text-accent">{t('Pronostici')}</small>
          <b className="block font-semibold [overflow-wrap:anywhere]">{g.name}</b>
          <small className="text-sm text-muted">{g.comp}</small>
        </span>
        <span aria-hidden className="font-cond text-2xl">›</span>
      </Link>
      {m && <div className="border-t border-line py-3">
        {g.kind === 'live' ? <Live key={m.id} m={m} base={base} more={g.more} />
          : g.kind === 'todo' ? <Predict key={m.id} m={m} groupId={g.id} onSaved={setSaved} />
          : <Link href={`${base}/pronostici`} className="flex min-h-[44px] items-center justify-between gap-3"><span className="min-w-0"><b className="block font-semibold">{m.home} – {m.away}</b><small className="text-sm text-muted">{m.when}{m.said && t(', hai detto {punti}', { punti: m.said })}</small></span><span className="shrink-0 text-sm font-semibold text-up">{t('Tutti inseriti')}</span></Link>}
        <p role="status" className="text-sm text-muted">{saved && g.kind !== 'live' ? `${t('Salvato')}: ${saved}` : ''}</p>
      </div>}
      {g.left > (g.kind === 'todo' ? 1 : 0) && (
        <Link href={`${base}/pronostici`} className="flex min-h-[44px] items-center justify-between gap-3 border-t border-line text-sm font-semibold">
          {t(g.left === 1 ? '1 pronostico da fare' : '{n} pronostici da fare', { n: g.left })}<span aria-hidden className="font-cond text-2xl">›</span>
        </Link>
      )}
    </section>
  );
}

/** Dalla seconda lega in poi: una riga, con la sola cosa che conta adesso. */
export function LeagueRow({ g }: { g: League }) {
  const t = useT();
  const m = g.match;
  return (
    <Link href={g.kind === 'todo' ? `/g/${g.id}/pronostici` : `/g/${g.id}`} className="lift my-2.5 flex min-h-[64px] items-center justify-between gap-3 border border-line bg-paper px-3.5 py-2.5 shadow-lift">
      <span className="min-w-0">
        <b className="block truncate font-semibold">{g.name}</b>
        <small className="block text-sm text-muted">
          {g.kind === 'live' && m ? <>{m.home} {m.h}–{m.a} {m.away}, <span className="font-semibold text-accent"><Minute id={m.id} minute={m.minute} text={m.label} /></span></>
            : g.left > 0 ? <span className="font-semibold text-accent">{t(g.left === 1 ? '1 pronostico da fare' : '{n} pronostici da fare', { n: g.left })}</span>
              : g.kind === 'next' ? t('Tutti inseriti') : g.comp}
        </small>
      </span>
      <span aria-hidden className="font-cond text-2xl">›</span>
    </Link>
  );
}

function Live({ m, base, more }: { m: Match; base: string; more: number }) {
  const t = useT();
  // il punteggio di quando si è aperta la pagina: se cambia davanti agli occhi, la casella si accende
  const [first] = useState({ h: m.h, a: m.a });
  const tile = (n: number, hot: boolean) => <b className={`score ${hot ? '!border-accent !text-accent' : ''}`}>{n}</b>;
  return (
    <Link href={`${base}/panoramica/${m.id}`} className="block">
      <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 font-semibold">
        <span className="text-right leading-tight [overflow-wrap:anywhere]">{m.home}</span>
        <span className="flex gap-1">{tile(m.h, m.h !== first.h)}{tile(m.a, m.a !== first.a)}</span>
        <span className="leading-tight [overflow-wrap:anywhere]">{m.away}</span>
      </span>
      <span className="mt-2 flex items-center justify-center gap-1.5 text-sm font-semibold text-accent"><i aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-accent" /><Minute id={m.id} minute={m.minute} text={m.label} /></span>
      <span className="mt-0.5 block text-center text-sm">{m.said ? `${t('Tu hai detto {punti}', { punti: m.said })}. ${t(m.out ? 'Sei fuori' : 'Sei ancora in piedi')}.` : t('Non hai pronosticato')}</span>
      {more > 0 && <span className="mt-0.5 block text-center text-sm text-muted">{t(more === 1 ? 'e un\'altra partita in corso' : 'e altre {n} partite in corso', { n: more })}</span>}
    </Link>
  );
}

function Predict({ m, groupId, onSaved }: { m: Match; groupId: string; onSaved: (text: string) => void }) {
  const t = useT();
  const [v, setV] = useState({ h: 0, a: 0 });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const save = () => start(async () => {
    setError(null);
    try {
      const r = await savePrediction(groupId, m.id, v.h, v.a);
      if (r.ok) onSaved(`${m.home} – ${m.away} ${v.h}–${v.a}`); else setError(r.error ?? t('Errore'));
    } catch { setError(t('Non c\'è connessione. Riprova.')); }
  });
  const btn = 'grid h-11 w-11 place-items-center border border-line font-cond text-2xl leading-none [border-radius:10px] disabled:opacity-35';
  return (
    <>
      {([['h', m.home], ['a', m.away]] as const).map(([side, team]) => (
        <div key={side} role="group" aria-label={t('Gol {squadra}', { squadra: team })} className="mb-2 flex items-center justify-between gap-3">
          <span className="min-w-0 font-semibold leading-tight [overflow-wrap:anywhere]">{team}</span>
          <span className="flex shrink-0 items-center gap-1.5">
            <button type="button" className={btn} aria-label={t('Meno')} disabled={pending || v[side] === 0} onClick={() => setV({ ...v, [side]: v[side] - 1 })}>−</button>
            <output className="score">{v[side]}</output>
            <button type="button" className={btn} aria-label={t('Più')} disabled={pending || v[side] === 20} onClick={() => setV({ ...v, [side]: v[side] + 1 })}>+</button>
          </span>
        </div>
      ))}
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-sm text-muted">{m.when}</span>
        <button type="button" onClick={save} disabled={pending} className="btn-primary shrink-0">{pending ? t('Salvataggio…') : t('Salva {punti}', { punti: `${v.h}–${v.a}` })}</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </>
  );
}

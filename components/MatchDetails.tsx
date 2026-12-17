'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';
import type { Moment, moments } from '@/lib/espn';
import { useMinutes } from '@/components/Minute';
import { useT } from '@/components/Lang';
import type { Key } from '@/lib/i18n';

const WORDS: Record<Moment['kind'], Key> = {
  gol: 'Gol', rigore: 'Gol su rigore', autogol: 'Autogol', sbagliato: 'Rigore sbagliato', parato: 'Rigore parato', giallo: 'Ammonizione', rosso: 'Espulsione',
  'var-gol-no': 'VAR: gol annullato', 'var-gol-si': 'VAR: gol confermato', 'var-rigore-no': 'VAR: niente rigore', 'var-rigore-si': 'VAR: rigore assegnato',
  'var-rosso-no': 'VAR: niente rosso', 'var-rosso-si': 'VAR: cartellino rosso', 'var-cartellino': 'VAR: cartellino cambiato', var: 'Controllo VAR',
};

function Icon({ kind }: { kind: Moment['kind'] }) {
  if (kind === 'giallo' || kind === 'rosso') return <i aria-hidden className="mx-0.5 block h-4 w-3 shrink-0 rounded-[2px]" style={{ background: `var(--${kind})` }} />;
  if (kind.startsWith('var')) return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-accent"><rect x="1.5" y="2.5" width="13" height="9" rx="1.5" /><path d="M5.5 14.5h5" /></svg>
  );
  const missed = kind === 'sbagliato' || kind === 'parato';
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={`shrink-0 ${missed ? 'text-danger' : kind === 'autogol' ? 'text-muted' : 'text-up'}`}>
      <circle cx="8" cy="8" r="6.5" />{missed ? <path d="M5.5 5.5l5 5M10.5 5.5l-5 5" /> : <circle cx="8" cy="8" r="2.2" fill="currentColor" />}
    </svg>
  );
}

/** Un numero per parte e la barra che li confronta. */
function Stat({ name, pair: [h, a], unit = '' }: { name: string; pair: [number, number]; unit?: string }) {
  return (
    <div className="py-1">
      <p className="flex items-baseline justify-between"><b className="font-cond text-base tabular-nums">{h}{unit}</b><span className="text-xs font-semibold text-muted">{name}</span><b className="font-cond text-base tabular-nums">{a}{unit}</b></p>
      <span aria-hidden className="mt-1 flex h-1.5 gap-[3px]"><i className="bg-ink" style={{ flexGrow: h || (a ? 0 : 1) }} /><i className="bg-muted opacity-50" style={{ flexGrow: a || (h ? 0 : 1) }} /></span>
    </div>
  );
}

/** Una partita iniziata: toccandola si apre quello che è successo. stamp (il punteggio) e minuto, quando cambiano, fanno rileggere. */
export function MatchDetails({ id, stamp, minute, children }: { id: number; stamp: string; minute: string | null | undefined; children: ReactNode }) {
  const t = useT();
  const now = useMinutes()(id, minute, minute ?? '');
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<ReturnType<typeof moments> | null | 'error'>();
  useEffect(() => {
    if (!open) return;
    const stop = new AbortController();
    fetch(`/api/partite/${id}`, { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setData, () => { if (!stop.signal.aborted) setData((d) => d ?? 'error'); }); // un giro andato male non cancella quello che si vede
    return () => stop.abort();
  }, [open, id, stamp, now]);

  const list = data && data !== 'error' ? data.moments : [];
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => { if (data === 'error') setData(undefined); setOpen(!open); }} className="relative block w-full text-left">
        {children}
        <svg aria-hidden width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`absolute bottom-0 left-1/2 -ml-1.5 text-muted ${open ? 'rotate-180' : ''}`}><path d="m3.5 6 4.5 4.5L12.5 6" /></svg>
      </button>
      {open && (
        <div aria-live="polite" className="pb-3 pt-1 text-sm">
          {data === undefined && <p className="py-2 text-center text-muted">{t('Un attimo…')}</p>}
          {data === 'error' && <p className="py-2 text-center text-danger">{t('Non riesco a leggere i dettagli. Chiudi e riprova.')}</p>}
          {data === null && <p className="py-2 text-center text-muted">{t('Per questa partita non ci sono dettagli.')}</p>}
          {data && data !== 'error' && data.possession && <Stat name={t('Possesso palla')} pair={data.possession} unit="%" />}
          {data && data !== 'error' && data.onTarget && <Stat name={t('Tiri in porta')} pair={data.onTarget} />}
          {data && data !== 'error' && !list.length && <p className="py-2 text-center text-muted">{t('Nessun gol e nessun cartellino.')}</p>}
          {list.map((m, i) => {
            const home = m.side === 'home';
            return (
              <Fragment key={i}>
                {m.half !== list[i - 1]?.half && <p className="pb-1 pt-2 text-center text-xs font-semibold text-muted">{t.any(m.half)}</p>}
                <div className={`flex items-start gap-2 py-1 ${home ? 'pr-[25%]' : 'flex-row-reverse pl-[25%] text-right'}`}>
                  <b className="min-w-[46px] shrink-0 font-cond text-base leading-5 tabular-nums">{m.minute}</b>
                  <span className="mt-0.5"><Icon kind={m.kind} /></span>
                  <span className="min-w-0 leading-5"><span className="font-semibold">{m.player ?? t(WORDS[m.kind])}</span>{m.player && <span className="block text-xs text-muted">{t(WORDS[m.kind])}</span>}</span>
                </div>
              </Fragment>
            );
          })}
          {data && data !== 'error' && data.shootout && <p className="pt-2 text-center font-semibold">{t('Ai rigori')} {data.shootout[0]}–{data.shootout[1]}</p>}
        </div>
      )}
    </>
  );
}

'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { savePredictions } from '@/app/actions';
import { Kit } from '@/components/ui';
import { Minute } from '@/components/Minute';
import { useT } from '@/components/Lang';

export type FormMatch = {
  id: number;
  kickoff: string;
  locked: boolean;
  status: string;
  minute: string | null;
  home: { name: string; tla: string | null };
  away: { name: string; tla: string | null };
  result: [number, number] | null;
  pred: [number, number] | null;
  joker: boolean;
  pts: number | null;
  contrarian: boolean;
};

type Val = { h: number | null; a: number | null };
type Side = 'h' | 'a';
const QUICK: [number, number][] = [[1, 0], [2, 0], [2, 1], [1, 1], [0, 0], [0, 1], [1, 2], [0, 2]];
const LIVE = new Set(['IN_PLAY', 'PAUSED']);
/** Colpetto al tocco. Su iPhone il browser non lo permette e non succede nulla. */
const buzz = (ms: number) => navigator.vibrate?.(ms);

export function PredictionForm({ groupId, matches, jokerEnabled }: { groupId: string; matches: FormMatch[]; jokerEnabled: boolean }) {
  const t = useT();
  const [vals, setVals] = useState<Record<number, Val>>(() =>
    Object.fromEntries(matches.map((m) => [m.id, { h: m.pred?.[0] ?? null, a: m.pred?.[1] ?? null }])),
  );
  const [joker, setJoker] = useState<number | null>(() => matches.find((m) => m.joker)?.id ?? null);
  const [open, setOpen] = useState<number | null>(null);
  const [pad, setPad] = useState<{ id: number; side: Side } | null>(null);
  const [pending, start] = useTransition();
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const jokerLocked = useMemo(() => matches.some((m) => m.joker && m.locked), [matches]);
  const openMatches = useMemo(() => matches.filter((m) => !m.locked), [matches]);
  const isFilled = (v: Val | undefined) => v?.h != null && v?.a != null;
  const filled = matches.filter((m) => isFilled(vals[m.id])).length;
  const dirty = openMatches.some((m) => vals[m.id].h !== (m.pred?.[0] ?? null) || vals[m.id].a !== (m.pred?.[1] ?? null))
    || joker !== (matches.find((m) => m.joker)?.id ?? null);

  useEffect(() => {
    if (pad) document.getElementById(`m-${pad.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [pad]);

  const setVal = (id: number, v: Partial<Val>) => setVals((s) => ({ ...s, [id]: { ...s[id], ...v } }));

  const step = (id: number, side: Side, delta: number) =>
    setVals((s) => {
      const cur = s[id];
      const other: Side = side === 'h' ? 'a' : 'h';
      const v = cur[side];
      return { ...s, [id]: { ...cur, [side]: v == null ? 0 : Math.max(0, Math.min(20, v + delta)), [other]: cur[other] ?? 0 } };
    });

  // tastierino: dopo ogni cifra passa alla casella successiva, poi alla partita dopo
  function typeDigit(n: number) {
    if (!pad) return;
    const cur = vals[pad.id];
    setVal(pad.id, { [pad.side]: n });
    if (pad.side === 'h') return setPad({ id: pad.id, side: 'a' });
    if (cur.h == null) return setPad({ id: pad.id, side: 'h' });
    const i = openMatches.findIndex((m) => m.id === pad.id);
    const next = openMatches[i + 1];
    setPad(next ? { id: next.id, side: 'h' } : null);
    if (next) setOpen(next.id);
  }
  function backspace() {
    if (!pad) return;
    setVal(pad.id, { [pad.side]: null });
    if (joker === pad.id) setJoker(null);
    if (pad.side === 'a') setPad({ id: pad.id, side: 'h' });
  }

  function save() {
    setPad(null);
    start(async () => {
      const res = await savePredictions(
        groupId,
        matches.map((m) => ({ matchId: m.id, home: vals[m.id].h, away: vals[m.id].a })),
        joker,
      );
      setToast(res.ok ? { ok: true, text: t('Salvati {n} pronostici', { n: res.saved ?? 0 }) } : { ok: false, text: res.error ?? t('Errore') });
      setTimeout(() => setToast(null), 3000);
    });
  }

  const padMatch = pad ? matches.find((m) => m.id === pad.id) : null;

  return (
    <div>
      <p className="mb-1 mt-2.5 text-[13px] text-muted">
        {t('Tocca una casella per scrivere il risultato col tastierino.')}
        {jokerEnabled && <> {t('Timbra il')} <b className="text-accent">{t('Jolly')}</b> {t('su una partita: vale doppio')}{jokerLocked ? ` ${t('(già giocato)')}` : ''}.</>}
      </p>

      {matches.map((m) => {
        const v = vals[m.id];
        const isJ = joker === m.id;
        return (
          <div key={m.id} id={`m-${m.id}`} className={`ticket my-3 ${isJ ? 'border-accent' : ''}`}>
            <div className="mb-1.5 flex min-h-[30px] items-center justify-between text-[13px] text-muted">
              <span>{m.kickoff}</span>
              {m.locked ? (
                <span className={`font-semibold ${LIVE.has(m.status) ? 'text-accent' : ''}`}>
                  {LIVE.has(m.status) ? (m.minute ? <Minute id={m.id} minute={m.minute} text={`${t('In corso')} · ${m.minute}`} /> : t('In corso')) : m.status === 'FINISHED' ? t('Finale') : t('Chiusa')}
                  {m.result && ` ${m.result[0]}–${m.result[1]}`}
                </span>
              ) : jokerEnabled && (
                <button type="button" disabled={jokerLocked || !isFilled(v)} onClick={() => { buzz(30); setJoker(isJ ? null : m.id); }}
                  className={`min-h-[30px] border-[1.5px] px-2 font-cond text-[13px] font-bold uppercase tracking-wide transition disabled:opacity-35 ${isJ
                    ? '-rotate-[4deg] border-accent bg-accent text-paper shadow-[2px_3px_0_rgb(var(--ink)/.5)]'
                    : 'border-line text-muted'}`}>
                  {t('Jolly ×2')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
              <span className="flex items-center gap-2 font-semibold"><Kit tla={m.home.tla} name={m.home.name} /><span className="truncate">{m.home.name}</span></span>

              {m.locked ? (
                <span className="flex flex-col items-center">
                  <span className="flex gap-1"><span className="score">{m.pred?.[0] ?? '·'}</span><span className="score">{m.pred?.[1] ?? '·'}</span></span>
                  {m.pts != null && (
                    <span className="font-cond text-[15px] font-bold text-accent">
                      +{m.pts}{m.joker ? ` ${t('Jolly')}` : ''}{m.contrarian ? ` ${t('controcorrente')}` : ''}{LIVE.has(m.status) ? ` ${t('provv.')}` : ''}
                    </span>
                  )}
                </span>
              ) : (
                <span className="flex gap-1">
                  {(['h', 'a'] as const).map((side) => {
                    const active = pad?.id === m.id && pad.side === side;
                    return (
                      <span key={side} className="flex flex-col items-center">
                        <button type="button" onClick={() => step(m.id, side, 1)} className="h-[22px] w-11 text-[11px] text-muted" aria-label={t('Più')}>▲</button>
                        <button type="button" onClick={() => { setPad({ id: m.id, side }); setOpen(m.id); }}
                          aria-label={t('Gol {squadra}', { squadra: side === 'h' ? m.home.name : m.away.name })}
                          className={`score transition ${v[side] == null ? 'border-line text-muted' : ''} ${active ? '-translate-y-[3px] !border-accent bg-paper bg-none shadow-[0_0_0_3px_rgb(var(--red)/.25),0_8px_14px_-6px_rgb(var(--shadow)/.45)]' : ''}`}>
                          {v[side] ?? '·'}
                        </button>
                        <button type="button" onClick={() => step(m.id, side, -1)} className="h-[22px] w-11 text-[11px] text-muted" aria-label={t('Meno')}>▼</button>
                      </span>
                    );
                  })}
                </span>
              )}

              <span className="flex items-center justify-end gap-2 text-right font-semibold"><span className="truncate">{m.away.name}</span><Kit tla={m.away.tla} name={m.away.name} /></span>
            </div>

            {!m.locked && open === m.id && (
              <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                {QUICK.map(([h, a]) => (
                  <button key={`${h}${a}`} type="button" onClick={() => setVal(m.id, { h, a })}
                    className={`chip min-h-[34px] ${v.h === h && v.a === a ? '!border-ink bg-ink text-paper' : ''}`}>{h}–{a}</button>
                ))}
              </div>
            )}
          </div>
        );
      })}

      <div className={`mt-4 pb-1.5 ${dirty || pending ? 'sticky bottom-[calc(78px+var(--bottom))]' : ''}`}>
        <button onClick={save} disabled={pending || !dirty} className="btn-primary w-full">
          {pending ? t('Salvataggio…') : dirty ? t('Salva pronostici') : t('Tutto salvato')}
        </button>
      </div>
      <p className="mt-2 text-right text-xs text-muted">{filled}/{matches.length} {t('inseriti')}</p>

      {pad && padMatch && (
        <>
          <button aria-label={t('Chiudi tastierino')} className="fixed inset-0 z-40 bg-black/20" onClick={() => setPad(null)} />
          <div role="dialog" aria-label={t('Tastierino')} className="fixed inset-x-0 bottom-0 z-50 animate-[up_.18s_ease-out] border-t-2 border-ink bg-tint px-3.5 pb-[calc(14px+var(--bottom))] pt-3 shadow-[0_-18px_40px_-10px_rgb(var(--shadow)/.5)]">
            <style>{'@keyframes up{from{transform:translateY(100%)}}'}</style>
            <div className="mx-auto max-w-md">
              <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 font-semibold">
                <span className="truncate">{padMatch.home.name}</span>
                <span className="flex gap-1">
                  {(['h', 'a'] as const).map((s) => (
                    <span key={s} className={`score ${pad.side === s ? '!border-accent' : 'border-line'}`}>{vals[pad.id][s] ?? '·'}</span>
                  ))}
                </span>
                <span className="truncate text-right">{padMatch.away.name}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <Key key={n} onClick={() => typeDigit(n)}>{n}</Key>)}
                <Key onClick={backspace} small>{t('Canc')}</Key>
                <Key onClick={() => typeDigit(0)}>0</Key>
                <button type="button" onClick={() => setPad(null)}
                  className="min-h-[54px] bg-ink font-cond text-lg font-bold uppercase tracking-wide text-paper shadow-press transition active:translate-y-1 active:shadow-none">
                  {t('Fatto')}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {toast && (
        <div className={`fixed inset-x-4 top-[calc(16px+var(--top))] z-[60] mx-auto max-w-sm p-3 text-center font-semibold ${toast.ok ? 'bg-ink text-paper' : 'bg-accent text-paper'}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}

function Key({ children, onClick, small }: { children: React.ReactNode; onClick: () => void; small?: boolean }) {
  return (
    <button type="button" onClick={() => { buzz(10); onClick(); }}
      className={`min-h-[54px] border border-line bg-paper font-cond font-bold shadow-key transition active:translate-y-1 active:shadow-none ${small ? 'text-base uppercase' : 'text-[28px]'}`}>
      {children}
    </button>
  );
}

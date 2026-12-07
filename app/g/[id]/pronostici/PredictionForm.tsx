'use client';

import { useMemo, useState, useTransition } from 'react';
import { savePredictions } from '@/app/actions';
import { TeamBadge } from '@/components/ui';

export type FormMatch = {
  id: number;
  kickoff: string;
  locked: boolean;
  status: string;
  home: { name: string; tla: string | null };
  away: { name: string; tla: string | null };
  result: [number, number] | null;
  pred: [number, number] | null;
  joker: boolean;
  pts: number | null;
  contrarian: boolean;
};

type Val = { h: number | null; a: number | null };
const QUICK: [number, number][] = [[1, 0], [2, 0], [2, 1], [1, 1], [0, 0], [0, 1], [1, 2], [0, 2]];

export function PredictionForm({ groupId, matches, jokerEnabled }: { groupId: string; matches: FormMatch[]; jokerEnabled: boolean }) {
  const [vals, setVals] = useState<Record<number, Val>>(() =>
    Object.fromEntries(matches.map((m) => [m.id, { h: m.pred?.[0] ?? null, a: m.pred?.[1] ?? null }])),
  );
  const [joker, setJoker] = useState<number | null>(() => matches.find((m) => m.joker)?.id ?? null);
  const [open, setOpen] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const jokerLocked = useMemo(() => matches.some((m) => m.joker && m.locked), [matches]);
  const filled = matches.filter((m) => vals[m.id]?.h != null && vals[m.id]?.a != null).length;
  const dirty = matches.some((m) => !m.locked && (vals[m.id].h !== (m.pred?.[0] ?? null) || vals[m.id].a !== (m.pred?.[1] ?? null)))
    || joker !== (matches.find((m) => m.joker)?.id ?? null);

  const set = (id: number, v: Partial<Val>) => setVals((s) => ({ ...s, [id]: { ...s[id], ...v } }));
  const step = (id: number, side: 'h' | 'a', delta: number) =>
    setVals((s) => {
      const cur = s[id][side] ?? 0;
      const other = side === 'h' ? 'a' : 'h';
      return { ...s, [id]: { ...s[id], [side]: Math.max(0, Math.min(20, (s[id][side] == null ? 0 : cur + delta))), [other]: s[id][other] ?? 0 } };
    });

  function save() {
    start(async () => {
      const res = await savePredictions(
        groupId,
        matches.map((m) => ({ matchId: m.id, home: vals[m.id].h, away: vals[m.id].a })),
        joker,
      );
      setToast(res.ok ? { ok: true, text: `Salvati ${res.saved} pronostici ✓` } : { ok: false, text: res.error ?? 'Errore' });
      setTimeout(() => setToast(null), 3000);
    });
  }

  return (
    <div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-card2">
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(filled / Math.max(1, matches.length)) * 100}%` }} />
      </div>
      <p className="mb-3 text-right text-xs text-muted">{filled}/{matches.length} completati</p>

      {jokerEnabled && (
        <p className="mb-3 rounded-xl bg-gold/10 p-3 text-xs text-gold">
          ★ <b>Jolly</b>: tocca la stella su una partita per raddoppiarne i punti. Uno per giornata{jokerLocked ? ' (già giocato)' : ''}.
        </p>
      )}

      <div className="space-y-2">
        {matches.map((m) => {
          const v = vals[m.id];
          const isJ = joker === m.id;
          return (
            <div key={m.id} className={`card p-3 ${isJ ? 'border-gold/60' : ''}`}>
              <div className="mb-2 flex items-center justify-between text-xs text-muted">
                <span>{m.kickoff}</span>
                {m.locked ? (
                  <span className={m.status === 'IN_PLAY' || m.status === 'PAUSED' ? 'font-bold text-danger' : ''}>
                    {m.status === 'IN_PLAY' || m.status === 'PAUSED' ? '● LIVE' : m.status === 'FINISHED' ? 'Finale' : 'Chiusa'}
                    {m.result && ` ${m.result[0]}:${m.result[1]}`}
                  </span>
                ) : jokerEnabled && (
                  <button type="button" disabled={jokerLocked || v.h == null}
                    onClick={() => setJoker(isJ ? null : m.id)}
                    className={`text-base leading-none ${isJ ? 'text-gold' : 'text-muted/60'} disabled:opacity-30`}
                    aria-label="Jolly">★</button>
                )}
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="flex flex-col items-center gap-1 text-center">
                  <TeamBadge tla={m.home.tla} name={m.home.name} />
                  <span className="text-xs font-medium">{m.home.name}</span>
                </div>

                {m.locked ? (
                  <div className="flex flex-col items-center">
                    <div className="flex items-center gap-2 text-xl font-bold">
                      <Box>{m.pred?.[0] ?? '–'}</Box>-<Box>{m.pred?.[1] ?? '–'}</Box>
                    </div>
                    {m.pts != null && (
                      <span className={`mt-1 text-xs font-bold ${m.pts > 0 ? 'text-accent' : 'text-muted'}`}>
                        +{m.pts}{m.joker && ' ★'}{m.contrarian && ' 🔥'}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Stepper value={v.h} onInc={() => step(m.id, 'h', 1)} onDec={() => step(m.id, 'h', -1)} onFocus={() => setOpen(m.id)} />
                    <span className="text-muted">-</span>
                    <Stepper value={v.a} onInc={() => step(m.id, 'a', 1)} onDec={() => step(m.id, 'a', -1)} onFocus={() => setOpen(m.id)} />
                  </div>
                )}

                <div className="flex flex-col items-center gap-1 text-center">
                  <TeamBadge tla={m.away.tla} name={m.away.name} />
                  <span className="text-xs font-medium">{m.away.name}</span>
                </div>
              </div>

              {!m.locked && open === m.id && (
                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                  {QUICK.map(([h, a]) => (
                    <button key={`${h}${a}`} type="button" className={`chip ${v.h === h && v.a === a ? 'border-accent text-accent' : ''}`}
                      onClick={() => set(m.id, { h, a })}>{h}-{a}</button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="sticky bottom-20 mt-4">
        <button onClick={save} disabled={pending || !dirty} className="btn-primary w-full">
          {pending ? 'Salvataggio…' : dirty ? '✓ Salva pronostici' : 'Tutto salvato'}
        </button>
      </div>

      {toast && (
        <div className={`fixed inset-x-4 top-4 z-50 mx-auto max-w-sm rounded-xl p-3 text-center text-sm font-semibold ${toast.ok ? 'bg-accent text-black' : 'bg-danger text-white'}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return <span className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-card2">{children}</span>;
}

function Stepper({ value, onInc, onDec, onFocus }: { value: number | null; onInc: () => void; onDec: () => void; onFocus: () => void }) {
  return (
    <div className="flex flex-col items-center" onClick={onFocus}>
      <button type="button" onClick={onInc} className="h-6 w-11 text-muted active:text-accent" aria-label="Più">▲</button>
      <span className={`grid h-11 w-11 place-items-center rounded-xl border text-xl font-bold ${value == null ? 'border-line bg-card2 text-muted' : 'border-accent/70 bg-card2 shadow-glow'}`}>
        {value ?? '–'}
      </span>
      <button type="button" onClick={onDec} className="h-6 w-11 text-muted active:text-accent" aria-label="Meno">▼</button>
    </div>
  );
}

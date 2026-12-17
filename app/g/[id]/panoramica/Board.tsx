'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { autoFocus, board, headline, strip, tally, type BoardMatch, type BoardPlayer, type Cell, type Cells } from '@/lib/board';
import { useMinutes } from '@/components/Minute';
import { useT } from '@/components/Lang';
import { ordinal } from '@/lib/i18n';

const ROW = 46;
const chip = (c: Cell, open: boolean) =>
  c.kind === 'exact' ? 'bg-[--exact] text-[--exact-on]' : c.kind === 'diff' || c.kind === 'tendency' ? 'bg-[--pts] text-[--pts-on]'
    : open || c.text === null ? 'bg-tint text-ink' : 'bg-tint text-muted line-through';

export function Board({ base, title, prev, next, matches, cells, players, me }: {
  base: string; title: string; prev: string | null; next: string | null; matches: BoardMatch[]; cells: Cells; players: BoardPlayer[]; me: string;
}) {
  const t = useT();
  const minutes = useMinutes(), labelOf = (m: BoardMatch) => minutes(m.id, m.minute, m.label);
  const [pick, setPick] = useState<number | null>(null);
  const [goal, setGoal] = useState<{ id: number; side: 'h' | 'a' } | null>(null); // l'ultimo gol visto con la pagina aperta
  const [flash, setFlash] = useState(false);
  const started = matches.some((m) => m.state === 'live' || m.state === 'done');
  const [tab, setAll] = useState<boolean | null>(null);
  const all = tab ?? !started; // prima del via la giornata è tutta a zero: si parte dalla generale
  const [who, setWho] = useState<string | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);

  // la diretta aggiorna i dati: se un punteggio sale, quella partita va in evidenza
  const before = useRef(matches);
  useEffect(() => {
    const old = new Map(before.current.map((m) => [m.id, m]));
    before.current = matches;
    const hit = matches.find((m) => { const o = old.get(m.id); return o && m.state !== 'next' && ((m.hs ?? 0) > (o.hs ?? 0) || (m.as ?? 0) > (o.as ?? 0)); });
    if (!hit) return;
    setGoal({ id: hit.id, side: (hit.hs ?? 0) > (old.get(hit.id)!.hs ?? 0) ? 'h' : 'a' });
    setFlash(true);
  }, [matches]);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(false), 6000);
    return () => clearTimeout(timer);
  }, [flash, goal]);

  const over = matches.length > 0 && !matches.some((m) => m.state === 'live' || m.state === 'next');
  const scored = goal && matches.find((m) => m.id === goal.id && m.state === 'live');
  const focus = matches.find((m) => m.id === pick) ?? scored ?? autoFocus(matches);
  const rows = board(players, cells, focus, all);
  const hot = flash && goal?.id === focus?.id ? goal!.side : null;
  const count = tally(rows, focus);
  const line = strip(matches), played = matches.filter((m) => m.state === 'done').length;
  const arrow = 'grid h-11 w-11 place-items-center font-cond text-2xl';
  const tile = 'score !h-[84px] !w-[72px] !text-[56px] transition-colors';
  const open = (id: string) => { setWho(id); if (!sheet.current?.open) sheet.current?.showModal(); };

  return (
    <div className="board">
      <section className="turf board-hero -mx-[18px] flex flex-col">
        <div className="flex items-center justify-between gap-2 px-[18px] pt-1">
          <div className="-ml-3 flex min-w-0 items-center">
            {prev ? <Link href={prev} className={arrow} aria-label={t('Giornata precedente')}>‹</Link> : <span className={arrow} />}
            <h1 className="truncate font-cond text-[22px] uppercase leading-tight">{title}</h1>
            {next ? <Link href={next} className={arrow} aria-label={t('Giornata successiva')}>›</Link> : <span className={arrow} />}
          </div>
          {matches.length <= 12
            ? <span role="img" aria-label={t('{n} partite finite su {totale}', { n: played, totale: matches.length })} className="flex shrink-0 gap-1">{matches.map((m) => <i key={m.id} className={`h-2 w-2.5 rounded-[3px] ${m.state === 'live' ? 'bg-[--hot]' : m.state === 'done' ? 'bg-[--hero-ink]' : 'bg-[--hero-ink] opacity-30'}`} />)}</span>
            : <span className="shrink-0 text-sm font-semibold">{t('{n} di {totale}', { n: played, totale: matches.length })}</span>}
        </div>

        {focus ? (
          <Link href={`${base}/panoramica/${focus.id}`} className={`board-match block px-[18px] pb-4 pt-2 ${focus.hs === null ? 'blank' : ''}`} aria-label={`${focus.home} ${focus.hs ?? ''} ${focus.away} ${focus.as ?? ''}: ${t('apri In piedi')}`}>
            <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-[17px] font-bold">
              <span className="break-words text-right leading-tight">{focus.home}</span>
              <span className="flex gap-3"><b className={`${tile} ${hot === 'h' ? 'goal' : ''}`}>{focus.hs ?? '–'}</b><b className={`${tile} ${hot === 'a' ? 'goal' : ''}`}>{focus.as ?? '–'}</b></span>
              <span className="break-words leading-tight">{focus.away}</span>
            </span>
            <span className="mt-4 block text-center text-[15px] font-bold text-[--hot]"><span className="board-label">{hot ? `${t('Gol!')} ${labelOf(focus).replace(t('In diretta, {minuto}', { minuto: '' }), '')}` : labelOf(focus)}</span></span>
            <span aria-live="polite" className="mt-0.5 block min-h-[27px] text-center text-lg font-bold">{headline(rows, focus, me, pick !== null, over, t)}</span>
            {count && (
              <span className="mt-2.5 grid grid-cols-3 gap-2 text-center text-sm font-semibold">
                {([['exact', t(count.exact === 1 ? 'esatto' : 'esatti')], ['points', t('a punti')], ['miss', t(count.miss === 1 ? 'sbagliato' : 'sbagliati')]] as const).map(([k, label]) => (
                  <span key={k} className={`count-${k} whitespace-nowrap border py-1.5 [border-radius:10px]`}><b className="font-cond text-xl leading-none">{count[k]}</b> {label}</span>
                ))}
              </span>
            )}
            {focus.state !== 'next' && focus.state !== 'void' && <span className="mx-auto mt-2.5 flex h-9 w-fit items-center rounded-full border border-current px-4 text-sm font-semibold">{t('In piedi')} ›</span>}
          </Link>
        ) : <p className="px-[18px] py-8 text-center">{t('Nessuna partita in questa giornata.')}</p>}

        {line.length > 0 && (
          <div className="board-strip flex gap-2 overflow-x-auto bg-black/30 px-[18px] py-2.5 [scrollbar-width:none]" role="group" aria-label={t('Partite')}>
            {line.map((m) => (
              <button key={m.id} type="button" aria-pressed={m.id === focus?.id} aria-label={`${m.home} ${m.hs} ${m.away} ${m.as}, ${labelOf(m)}`} onClick={() => setPick(pick === m.id ? null : m.id)}
                className={`min-h-[54px] w-[82px] shrink-0 border-2 text-center [border-radius:10px] ${m.id === focus?.id ? 'border-[--hot]' : 'border-[--chip-line]'} ${m.state === 'live' ? 'bg-[--live] text-[--live-on]' : 'bg-[--chip] text-[--chip-on]'}`}>
                <span className="block font-cond text-[22px] leading-none">{m.hs}–{m.as}</span><span className="text-[13px] font-semibold">{m.tla}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="flex items-center justify-between py-2.5">
        <h2 className="text-[17px] font-semibold">{t('Classifica')}</h2>
        <div role="group" aria-label={t('Classifica di')} className="flex gap-0.5 border border-line bg-paper p-[3px] [border-radius:11px]">
          {[[t('Giornata'), false], [t('Generale'), true]].map(([label, v]) => (
            <button key={String(label)} type="button" aria-pressed={all === v} onClick={() => setAll(v as boolean)} className={`min-h-[40px] px-3.5 text-sm font-semibold [border-radius:8px] ${all === v ? 'bg-ink text-paper' : 'text-muted'}`}>{label}</button>
          ))}
        </div>
      </div>
      <ul className="relative -mx-[18px]" style={{ height: rows.length * ROW }}>
        {[...players].sort((a, b) => a.id.localeCompare(b.id)).map((p) => {
          const i = rows.findIndex((r) => r.id === p.id), r = rows[i], mine = p.id === me;
          return (
            <li key={p.id} className="board-row absolute inset-x-0 top-0" style={{ height: ROW, transform: `translateY(${i * ROW}px)` }}>
              <button type="button" onClick={() => open(p.id)} className={`board-line grid h-full w-full items-center border-b border-line px-[18px] text-left ${mine ? 'mine bg-tint' : ''}`}>
                <span className="board-rank font-cond text-xl" data-medal={r.points > 0 && r.rank <= 3 ? r.rank : undefined}>{r.rank}</span>
                <span aria-hidden className={`board-face face-${[...p.id].reduce((n, x) => n + x.charCodeAt(0), 0) % 6}`}>{[...p.name][0]?.toUpperCase()}</span>
                <span className={`board-delta text-[13px] font-bold ${r.delta > 0 ? 'text-up' : 'text-danger'}`}>{r.delta > 0 ? `▲${r.delta}` : r.delta < 0 ? `▼${-r.delta}` : ''}</span>
                <b className={`board-name truncate font-semibold ${mine ? 'text-accent' : ''}`}>{p.name}</b>
                <span className={`board-cell mx-auto w-[46px] rounded-md py-0.5 text-center font-cond text-lg leading-tight ${chip(r.cell, focus?.state === 'next')}`}>{r.cell.text ?? '–'}</span>
                <span className="board-pts text-right text-sm font-bold text-accent">{r.cell.pts ? `+${r.cell.pts}` : ''}</span>
                <span className="board-total text-right font-cond text-2xl tabular-nums">{r.points}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-center text-sm text-muted">{t('Tocca un nome per vedere la sua schedina accanto alla tua.')}</p>

      <dialog ref={sheet} aria-label={t('Schedina')} onClick={(e) => { if (e.target === sheet.current) sheet.current?.close(); }}
        className="mx-auto mb-0 mt-auto max-h-[92dvh] w-full max-w-md slip bg-[--slip] p-0 text-[--slip-ink] backdrop:bg-black/60 [border-radius:22px_22px_0_0]">
        {who && <Slip who={who} me={me} rows={rows} matches={matches} cells={cells} all={all} turn={setWho} close={() => sheet.current?.close()} />}
      </dialog>
    </div>
  );
}

const paper = (c: Cell, m: BoardMatch) =>
  c.kind === 'exact' ? 'bg-[--slip-exact] text-white' : c.kind === 'diff' || c.kind === 'tendency' ? 'bg-[--slip-pts]'
    : m.state === 'next' || m.state === 'void' ? 'bg-[--slip-next]' : c.text ? 'text-[--slip-mut] line-through' : 'text-[--slip-mut]';

/** La schedina di uno, con la tua accanto. */
function Slip({ who, me, rows, matches, cells, all, turn, close }: {
  who: string; me: string; rows: ReturnType<typeof board>; matches: BoardMatch[]; cells: Cells; all: boolean; turn: (id: string) => void; close: () => void;
}) {
  const t = useT();
  const i = rows.findIndex((r) => r.id === who), r = rows[i], both = who !== me;
  if (!r) return null;
  const cols = both ? 'grid-cols-[minmax(0,1fr)_44px_86px_86px]' : 'grid-cols-[minmax(0,1fr)_44px_86px]';
  const go = (d: number) => turn(rows[(i + d + rows.length) % rows.length].id);
  const cell = (m: BoardMatch, id: string) => {
    const c = cells[m.id][id];
    return (
      <span className="grid grid-cols-[46px_1fr] items-center gap-1.5">
        <b className={`rounded-md py-0.5 text-center font-cond text-lg font-normal leading-tight ${paper(c, m)}`}>{c.text ?? '–'}</b>
        <small className="text-[13px] font-bold leading-none">{c.pts ? `+${c.pts}` : ''}{c.joker && <span className="block text-[11px]">{t('Jolly')}</span>}</small>
      </span>
    );
  };
  return (
    <div className="flex max-h-[92dvh] flex-col px-[18px] pb-[calc(16px+var(--bottom))] pt-3">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => go(-1)} aria-label={t('Giocatore precedente')} className="grid h-11 w-11 place-items-center font-cond text-3xl">‹</button>
        <div className="min-w-0 text-center"><h2 className="truncate font-cond text-[32px] uppercase leading-tight">{r.name}</h2><p className="text-[15px] font-semibold">{t(all ? '{posto} con {n} punti' : '{posto} con {n} punti nella giornata', { posto: ordinal(r.rank, t.lang), n: r.points })}</p></div>
        <button type="button" onClick={() => go(1)} aria-label={t('Giocatore successivo')} className="grid h-11 w-11 place-items-center font-cond text-3xl">›</button>
      </div>
      <div className={`mt-2 grid ${cols} gap-1 border-b-[3px] border-[--slip-btn] pb-1.5 text-sm font-bold`}><span>{t('Partita')}</span><span /><span className="truncate">{both ? r.name : t('Tu')}</span>{both && <span>{t('Tu')}</span>}</div>
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {matches.map((m) => (
          <li key={m.id} className={`grid ${cols} min-h-[50px] items-center gap-1 border-b border-[--slip-line] py-1`}>
            <span className="min-w-0 text-sm font-semibold leading-tight"><span className="block truncate">{m.home}</span><span className="block truncate">{m.away}</span></span>
            <span className={`text-center font-cond text-xl ${m.state === 'live' ? 'text-[--slip-live]' : ''}`}>{m.hs != null ? `${m.hs}–${m.as}` : ''}</span>
            {cell(m, who)}{both && cell(m, me)}
          </li>
        ))}
      </ul>
      <button type="button" onClick={close} className="mt-3 min-h-[50px] bg-[--slip-btn] text-[17px] font-bold text-[--slip-btn-on] [border-radius:12px]">{t('Chiudi')}</button>
    </div>
  );
}

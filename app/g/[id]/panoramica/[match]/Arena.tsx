'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
import { ScoreShirt } from '@/components/ScoreShirt';
import { SHIRT } from '@/components/Turf';
import { stage } from '@/lib/alive';
import { jinx } from '../actions';
import { useT } from '@/components/Lang';
import type { T } from '@/lib/i18n';

export type Man = { id: string; name: string; score: string; up: boolean; owls: string[] };
type Last = { name: string; score: string; match: string; fallen: number };

function Owl() {
  return (
    <svg aria-hidden viewBox="0 0 34 34" className="absolute -right-[14%] -top-[22%] w-[44%]">
      <path d="M6 5 12 8h10l6-3v15c0 8-5 12-11 12S6 28 6 20Z" fill="#ffb21a" stroke="#06100b" strokeWidth="1.5" />
      <g fill="#fff"><circle cx="12" cy="15" r="5" /><circle cx="22" cy="15" r="5" /></g><g fill="#06100b"><circle cx="12" cy="15" r="2.3" /><circle cx="22" cy="15" r="2.3" /></g>
      <path d="M17 18l-2.500 4h5Z" fill="#c8231b" />
    </svg>
  );
}

export function Arena({ groupId, matchId, home, away, h, a, label, title, text, men, me, canJinx, last, children }: {
  groupId: string; matchId: number; home: string; away: string; h: number; a: number; label: ReactNode; title: string; text: string;
  men: Man[]; me: string; canJinx: boolean; last: Last | null; children: ReactNode;
}) {
  const t = useT();
  // la pagina si aggiorna con la diretta: se il punteggio sale, GOL! e poi chi è fuori scende in panchina
  const [shown, setShown] = useState({ h, a, men });
  const [goal, setGoal] = useState(false);
  const before = useRef(h + a);
  useEffect(() => {
    if (h + a <= before.current) { before.current = h + a; setShown({ h, a, men }); return; }
    before.current = h + a;
    setGoal(true);
    const timer = setTimeout(() => { setShown({ h, a, men }); setGoal(false); }, 900);
    return () => { clearTimeout(timer); setShown({ h, a, men }); setGoal(false); };
  }, [h, a, men]);

  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const tap = (id: string) => start(async () => {
    setError(null);
    try { const r = await jinx(groupId, matchId, id); if (!r.ok) setError(r.error ?? t('Errore')); } catch { setError(t('Non c\'è connessione. Riprova.')); }
  });

  const s = stage(shown.men.filter((x) => x.up).map((x) => x.id), shown.men.filter((x) => !x.up).map((x) => x.id), me);
  const tile = 'score !h-[64px] !w-[56px] !text-[42px]';
  return (
    <section className="arena relative -mx-[18px] overflow-hidden text-[#eef5ef]">
      <div className="px-[18px] pt-1">{children}</div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-[18px] text-[17px] font-bold">
        <span className="truncate text-right">{home}</span>
        <span className="flex gap-2.5"><b className={tile}>{shown.h}</b><b className={tile}>{shown.a}</b></span>
        <span className="truncate">{away}</span>
      </div>
      <p className="mt-3 text-center text-sm font-semibold text-[#c6ff3d]">{label}</p>
      <div aria-live="polite" className={`px-5 text-center transition-opacity ${goal ? 'opacity-0' : ''}`}>
        <h1 className="display mt-1 break-words text-[clamp(38px,12vw,50px)]">{title}</h1>
        <p className="mt-3.5 min-h-[48px] text-[17px] font-semibold leading-snug">{text}</p>
        {error && <p role="alert" className="font-semibold text-[#ffb21a]">{error}</p>}
      </div>

      <ul className="relative mx-auto mt-3 w-full max-w-[390px]" style={{ height: s.height }} aria-label={t('Giocatori')}>
        <li aria-hidden className="arena-pitch absolute inset-x-[-50vw] top-0" style={{ height: s.pitch }} />
        <li aria-hidden className="absolute inset-x-[4px] rounded-[50%] border-[3px] border-[#eef5ef]/60 bg-[#f4ffd9]/10" style={{ top: 36, height: s.pitch - 60 }} />
        {shown.men.some((x) => !x.up) && <li aria-hidden className="absolute inset-x-[-50vw] bottom-0 bg-[#07160e]" style={{ top: s.pitch }} />}
        {shown.men.some((x) => !x.up) && <li aria-hidden className="absolute left-4 text-[13px] font-semibold text-[#b9cbbf]" style={{ top: s.pitch + 8 }}>{t('Fuori')}</li>}
        {shown.men.map((x) => {
          const q = s.spots.get(x.id)!, mine = x.id === me, can = canJinx && x.up;
          const body = (
            <>
              <span className="relative block"><ScoreShirt text={x.score} tone={mine ? (x.up ? 'me' : 'meOut') : x.up ? 'up' : 'out'} />{x.owls.length > 0 && <Owl />}</span>
              <span className={`block truncate font-bold leading-[18px] ${mine ? 'text-[#c6ff3d]' : x.up ? '' : 'text-[#b9cbbf]'} ${x.up ? 'text-sm' : 'text-[12px]'}`}>{x.name}</span>
            </>
          );
          return (
            <li key={x.id} className="arena-man absolute -translate-x-1/2 text-center" style={{ left: `${q.x}%`, top: q.y, width: q.w }}>
              {can ? <button type="button" disabled={pending} onClick={() => tap(x.id)} aria-label={`${t('Gufa {nome}', { nome: x.name })}, ${x.score}`} className="block w-full">{body}</button>
                : <div aria-label={`${x.name}, ${x.score}, ${x.up ? t('in piedi') : t('fuori')}${x.owls.length ? t(', gufato da {nomi}', { nomi: x.owls.join(', ') }) : ''}`} role="img">{body}</div>}
            </li>
          );
        })}
      </ul>
      {last && <div className="bg-[#07160e] px-[18px] pb-5 pt-3"><ShareLast last={last} /></div>}
      <div aria-hidden className={`pointer-events-none absolute inset-0 z-10 grid place-items-center bg-[#c6ff3d] transition-opacity duration-300 ${goal ? 'opacity-100' : 'opacity-0'}`}>
        <span className="-rotate-6 text-[150px] uppercase leading-none text-[#06100b]" style={{ fontFamily: 'var(--f-anton), Impact, sans-serif' }}>{t('Gol!')}</span>
      </div>
    </section>
  );
}

/** Disegna l'immagine "Ultimo in piedi" da mandare nel gruppo. */
async function poster(l: Last, t: T) {
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1350;
  const g = c.getContext('2d')!;
  const anton = getComputedStyle(document.documentElement).getPropertyValue('--f-anton').trim() || 'Impact';
  await document.fonts.load(`100px ${anton}`).catch(() => {});
  const write = (text: string, y: number, size: number, font: string, color: string) => {
    g.fillStyle = color; g.textAlign = 'center';
    do { g.font = `${font === 'sans' ? '700 ' : ''}${size}px ${font === 'sans' ? 'system-ui, sans-serif' : anton}`; size -= 4; } while (g.measureText(text).width > 980 && size > 24);
    g.fillText(text, 540, y);
  };
  g.fillStyle = '#c6ff3d'; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = '#17613a'; g.beginPath(); g.moveTo(0, 1030); g.quadraticCurveTo(540, 910, 1080, 1030); g.lineTo(1080, 1350); g.lineTo(0, 1350); g.fill();
  write(t('ULTIMO'), 235, 200, 'anton', '#06100b'); write(t('IN PIEDI'), 435, 200, 'anton', '#06100b');
  g.fillStyle = '#0b3a22'; g.beginPath(); g.ellipse(540, 1060, 330, 58, 0, 0, 7); g.fill();
  const shirt = new Path2D(SHIRT);
  for (const [dx, fill] of [[14, '#06100b'], [0, '#eef5ef']] as const) {
    g.save(); g.translate(220 + dx, 470 + dx); g.scale(16, 16); g.fillStyle = fill; g.fill(shirt); g.strokeStyle = '#06100b'; g.lineWidth = 0.8; g.stroke(shirt); g.restore();
  }
  g.fillStyle = '#06100b'; g.textAlign = 'center'; g.font = `${l.score.length > 3 ? 150 : 200}px ${anton}`; g.fillText(l.score, 540, 880);
  write(t('{nome} ha preso {partita}', { nome: l.name, partita: `${l.match} ${l.score}` }), 1205, 54, 'sans', '#eef5ef');
  write(t('Gli altri {n} sono caduti', { n: l.fallen }), 1280, 44, 'sans', '#eef5ef');
  return new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
}

function ShareLast({ last }: { last: Last }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const text = t('Ultimo in piedi: {nome} ha preso {partita}. Gli altri {n} sono caduti.', { nome: last.name, partita: `${last.match} ${last.score}`, n: last.fallen });
  async function send() {
    setBusy(true); setNote(null);
    try {
      // nell'app Android la condivisione di immagini non c'è ancora: parte il testo
      if (Capacitor.isNativePlatform()) { await Share.share({ text }); return; }
      const blob = await poster(last, t);
      const file = blob && new File([blob], 'Ultimo-in-piedi.png', { type: 'image/png' });
      if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
      if (blob) {
        const url = URL.createObjectURL(blob), el = document.createElement('a');
        el.href = url; el.download = 'Ultimo-in-piedi.png'; el.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        setNote(t('Immagine scaricata: ora puoi mandarla nel gruppo.'));
      }
    } catch (e) { if ((e as Error)?.name !== 'AbortError' && !Capacitor.isNativePlatform()) setNote(t('Non riesco a condividere da qui.')); } finally { setBusy(false); }
  }
  return <><button type="button" disabled={busy} onClick={send} className="btn-primary w-full">{t('Dillo a tutti su WhatsApp')}</button>{note && <p role="status" className="mt-2 text-sm font-semibold">{note}</p>}</>;
}

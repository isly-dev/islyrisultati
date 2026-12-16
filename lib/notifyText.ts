// Testi delle notifiche. Logica pura, testata.

import { ordinal, type T } from './i18n';

export type Msg = { title: string; body: string };

export type ResultItem = {
  home: string; away: string; hs: number; as: number; pts: number; joker: boolean; contrarian: boolean;
};

export function resultText(items: ResultItem[], groupName: string, t: T): Msg {
  if (items.length === 1) {
    const r = items[0];
    const extra = `${r.joker ? t(' col Jolly') : ''}${r.contrarian ? t(', controcorrente') : ''}`;
    return {
      title: `${t('Finale')} ${r.home}–${r.away} ${r.hs}–${r.as}`,
      body: r.pts > 0 ? `${t('+{n} punti', { n: r.pts })}${extra} · ${groupName}` : `${t('Niente punti stavolta')} · ${groupName}`,
    };
  }
  const sum = items.reduce((a, r) => a + r.pts, 0);
  const hits = items.filter((r) => r.pts > 0).length;
  return {
    title: t('{n} partite finite: +{punti} punti', { n: items.length, punti: sum }),
    body: `${t('{n} pronostici a segno su {totale}', { n: hits, totale: items.length })} · ${groupName}`,
  };
}

export function roundText(input: {
  label: string; pts: number; rank: number; prevRank: number;
  h2h?: { opponent: string; mine: number; theirs: number } | null;
}, groupName: string, t: T): Msg {
  const d = input.prevRank - input.rank;
  const move = d > 0 ? ` (▲${d})` : d < 0 ? ` (▼${-d})` : '';
  let body = t('Sei {posto}', { posto: ordinal(input.rank, t.lang) }) + move;
  if (input.h2h) {
    const { opponent, mine, theirs } = input.h2h;
    const said = mine > theirs ? 'Scontro diretto vinto {punti} con {nome}' : mine < theirs ? 'Scontro diretto perso {punti} con {nome}' : 'Scontro diretto pareggiato {punti} con {nome}';
    body += `. ${t(said, { punti: `${mine}–${theirs}`, nome: opponent })}`;
  }
  return { title: t('{turno} finita: +{n} punti', { turno: input.label, n: input.pts }), body: `${body} · ${groupName}` };
}

const hours = (h: number, t: T) => { const n = Math.max(1, Math.round(h)); return t(n === 1 ? '1 ora' : '{n} ore', { n }); };

export function reminderText(missing: number, label: string, minutesLeft: number, groupName: string, t: T): Msg {
  const when = minutesLeft < 60 ? t('{n} minuti', { n: Math.max(1, Math.round(minutesLeft)) }) : hours(minutesLeft / 60, t);
  return {
    title: t(missing === 1 ? 'Ti manca 1 pronostico' : 'Ti mancano {n} pronostici', { n: missing }),
    body: `${t('{turno}: la prima partita inizia tra {quando}', { turno: label, quando: when })} · ${groupName}`,
  };
}

export function bonusText(question: string, points: number, hoursLeft: number, groupName: string, t: T): Msg {
  return {
    title: t('Domanda bonus: +{n} punti', { n: points }),
    body: `${question} ${t('Scade tra {quando}', { quando: hours(hoursLeft, t) })} · ${groupName}`,
  };
}

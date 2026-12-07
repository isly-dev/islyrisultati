// Testi delle notifiche. Logica pura, testata.

export type Msg = { title: string; body: string };

export type ResultItem = {
  home: string; away: string; hs: number; as: number; pts: number; joker: boolean; contrarian: boolean;
};

export function resultText(items: ResultItem[], groupName: string): Msg {
  if (items.length === 1) {
    const r = items[0];
    const extra = `${r.joker ? ' col Jolly' : ''}${r.contrarian ? ', controcorrente' : ''}`;
    return {
      title: `Finale ${r.home}–${r.away} ${r.hs}–${r.as}`,
      body: r.pts > 0 ? `+${r.pts} punti${extra} · ${groupName}` : `Niente punti stavolta · ${groupName}`,
    };
  }
  const sum = items.reduce((a, r) => a + r.pts, 0);
  const hits = items.filter((r) => r.pts > 0).length;
  return {
    title: `${items.length} partite finite: +${sum} punti`,
    body: `${hits} pronostici a segno su ${items.length} · ${groupName}`,
  };
}

export function roundText(input: {
  label: string; pts: number; rank: number; prevRank: number;
  h2h?: { opponent: string; mine: number; theirs: number } | null;
}, groupName: string): Msg {
  const d = input.prevRank - input.rank;
  const move = d > 0 ? ` (▲${d})` : d < 0 ? ` (▼${-d})` : '';
  let body = `Sei ${input.rank}°${move}`;
  if (input.h2h) {
    const { opponent, mine, theirs } = input.h2h;
    const verb = mine > theirs ? 'vinto' : mine < theirs ? 'perso' : 'pareggiato';
    body += `. Scontro diretto ${verb} ${mine}–${theirs} con ${opponent}`;
  }
  return { title: `${input.label} finita: +${input.pts} punti`, body: `${body} · ${groupName}` };
}

export function reminderText(missing: number, label: string, minutesLeft: number, groupName: string): Msg {
  const when = minutesLeft < 60 ? `${Math.max(1, Math.round(minutesLeft))} minuti` : `${Math.round(minutesLeft / 60)} ${Math.round(minutesLeft / 60) === 1 ? 'ora' : 'ore'}`;
  return {
    title: `Ti ${missing === 1 ? 'manca 1 pronostico' : `mancano ${missing} pronostici`}`,
    body: `${label}: la prima partita inizia tra ${when} · ${groupName}`,
  };
}

export function bonusText(question: string, points: number, hoursLeft: number, groupName: string): Msg {
  return {
    title: `Domanda bonus: +${points} punti`,
    body: `${question} Scade tra ${Math.max(1, Math.round(hoursLeft))} ${Math.round(hoursLeft) === 1 ? 'ora' : 'ore'} · ${groupName}`,
  };
}

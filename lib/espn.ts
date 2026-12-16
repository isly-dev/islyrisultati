// ESPN: l'indirizzo pubblico dei risultati del loro sito (gratis, senza chiave, non ufficiale).
// Serve a due cose: calendario e risultati delle coppe che football-data gratis non ha,
// e il punteggio dal vivo sopra i dati in ritardo di football-data.
// Logica pura: nessuna chiamata di rete, la fa lib/sync.ts.

export type EspnTeam = { id: string; displayName?: string; shortDisplayName?: string; abbreviation?: string; name?: string };
export type EspnEvent = {
  id: string;
  date: string;
  season?: { year?: number; slug?: string };
  status: { displayClock?: string; type: { name: string; state: 'pre' | 'in' | 'post'; completed?: boolean } };
  competitions: { timeValid?: boolean; competitors: { homeAway: 'home' | 'away'; score?: string; team: EspnTeam }[] }[];
};

/** Le squadre ESPN hanno numeri piccoli che si scontrano con quelli di football-data: le spostiamo qui. */
export const TEAM_OFFSET = 10_000_000;

export type Team = { id: number; name: string; short_name: string; tla: string | null };
export type Row = {
  id: number; utcDate: string; status: string; stage: string | null; matchday: number | null;
  home: Team | null; away: Team | null; homeScore: number | null; awayScore: number | null; minute: string | null;
};

/** Stato ESPN → stato football-data, quello che usa tutta l'app. */
export function mapStatus(s: EspnEvent['status'], timeValid = true): string {
  const n = s.type.name;
  if (n === 'STATUS_POSTPONED') return 'POSTPONED';
  if (n === 'STATUS_CANCELED' || n === 'STATUS_CANCELLED') return 'CANCELLED';
  if (n === 'STATUS_SUSPENDED' || n === 'STATUS_ABANDONED') return 'SUSPENDED';
  if (s.type.state === 'post') return 'FINISHED';
  if (s.type.state === 'in') return n === 'STATUS_HALFTIME' ? 'PAUSED' : 'IN_PLAY';
  return timeValid ? 'TIMED' : 'SCHEDULED';
}

/** Fase ESPN (slug) → fase football-data, così i turni hanno i nomi italiani di lib/competitions.ts. */
const STAGES: Record<string, string> = {
  'preliminary-round': 'PRELIMINARY_ROUND', 'qualifying-round': 'QUALIFICATION', qualifying: 'QUALIFICATION',
  'round-of-64': 'ROUND_OF_64',
  'knockout-round-playoffs': 'PLAYOFFS', 'playoff-round': 'PLAYOFFS', 'play-off-round': 'PLAYOFFS',
  'round-of-32': 'ROUND_OF_32', 'round-of-16': 'ROUND_OF_16',
  quarterfinals: 'QUARTER_FINALS', semifinals: 'SEMI_FINALS', final: 'FINAL', 'third-place': 'THIRD_PLACE',
  'league-phase': 'LEAGUE_STAGE', 'group-stage': 'GROUP_STAGE',
};
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
export function stageOf(slug?: string) {
  if (!slug) return null;
  if (STAGES[slug]) return STAGES[slug];
  // "first-round", "first-preliminary-round", oppure "1st-round" (Taça de Portugal)
  const m = slug.match(/^([a-z]+|\d+(?:st|nd|rd|th))-(preliminary-)?round$/);
  const n = m ? (/^\d/.test(m[1]) ? parseInt(m[1], 10) : ORD.indexOf(m[1]) + 1) : 0;
  if (n && m![2]) return n <= 2 ? `PRELIMINARY_${n}` : 'PRELIMINARY_ROUND';
  if (n) return `ROUND_${n}`;
  return slug.toUpperCase().replace(/-/g, '_');
}

const team = (t: EspnTeam | undefined): Team | null =>
  t?.id && (t.displayName || t.name) && !/^tbd$/i.test(t.abbreviation ?? '')
    ? { id: TEAM_OFFSET + Number(t.id), name: t.displayName ?? t.name!, short_name: t.shortDisplayName ?? t.displayName ?? t.name!, tla: t.abbreviation ?? null }
    : null;

const DAY = 86_400_000;

/**
 * Fase a girone unico (Champions, Europa, Conference): ESPN non dà la giornata.
 * La ricaviamo dalle date: una nuova giornata quando passano più di 4 giorni dall'inizio della precedente.
 */
export function leaguePhaseMatchdays(dates: { id: number; utcDate: string }[]): Map<number, number> {
  const sorted = [...dates].sort((a, b) => +new Date(a.utcDate) - +new Date(b.utcDate));
  const out = new Map<number, number>();
  let md = 0, start = -Infinity;
  for (const d of sorted) {
    const t = +new Date(d.utcDate);
    if (t - start > 4 * DAY) { md++; start = t; }
    out.set(d.id, md);
  }
  return out;
}

/** Eventi ESPN (anche ripetuti tra mesi) → righe nel formato dell'app. */
export function toRows(events: EspnEvent[]): { season: number | null; rows: Row[] } {
  const byId = new Map(events.map((e) => [e.id, e]));
  const rows: Row[] = [...byId.values()].map((e) => {
    const c = e.competitions[0];
    const home = c?.competitors.find((x) => x.homeAway === 'home');
    const away = c?.competitors.find((x) => x.homeAway === 'away');
    const status = mapStatus(e.status, c?.timeValid !== false);
    const played = status === 'FINISHED' || status === 'IN_PLAY' || status === 'PAUSED';
    const score = (s?: string) => (played && s != null && s !== '' && !Number.isNaN(Number(s)) ? Number(s) : null);
    return {
      id: Number(e.id),
      utcDate: new Date(e.date).toISOString(),
      status,
      stage: stageOf(e.season?.slug),
      matchday: null,
      home: team(home?.team),
      away: team(away?.team),
      homeScore: score(home?.score),
      awayScore: score(away?.score),
      minute: status === 'IN_PLAY' ? e.status.displayClock ?? null : null,
    };
  });
  const league = rows.filter((r) => r.stage === 'LEAGUE_STAGE');
  for (const [id, md] of leaguePhaseMatchdays(league)) rows.find((r) => r.id === id)!.matchday = md;
  const years = events.map((e) => e.season?.year).filter((y): y is number => !!y);
  return { season: years.length ? Math.min(...years) : null, rows };
}

// ───────────── Punteggio dal vivo sulle partite di football-data ─────────────

export type Ours = { id: number; kickoff: string; home: { name: string; short_name: string | null; tla: string | null } | null; away: Ours['home'] };
export type Live = { live_home: number | null; live_away: number | null; live_status: string; live_minute: string | null };

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\b(fc|ac|as|ss|ssc|us|afc|cf|sc|rc|cd|ud|sd|calcio|club|de|the)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

/** Quanto due squadre sembrano la stessa: sigla uguale o un nome contenuto nell'altro. */
function same(a: Ours['home'], b: EspnTeam | undefined) {
  if (!a || !b) return 0;
  let s = 0;
  if (a.tla && b.abbreviation && a.tla.toUpperCase() === b.abbreviation.toUpperCase()) s += 2;
  const ours = [a.name, a.short_name].filter(Boolean).map((x) => norm(x!));
  const theirs = [b.displayName, b.shortDisplayName, b.name].filter(Boolean).map((x) => norm(x!));
  if (ours.some((o) => theirs.some((t) => o && t && (o === t || o.includes(t) || t.includes(o))))) s += 2;
  return s;
}

/** Le partite ESPN allo stesso orario (±10 minuti), dalla più somigliante. */
function lookalikes(m: Ours, events: EspnEvent[]) {
  return events.filter((e) => Math.abs(+new Date(e.date) - +new Date(m.kickoff)) <= 10 * 60_000).map((e) => {
    const c = e.competitions[0].competitors;
    const h = c.find((x) => x.homeAway === 'home'), a = c.find((x) => x.homeAway === 'away');
    const sh = same(m.home, h?.team), sa = same(m.away, a?.team);
    return { e, h, a, s: sh + sa, both: sh > 0 && sa > 0 };
  }).sort((x, y) => y.s - x.s);
}

/** Il numero ESPN di una partita di football-data, solo se almeno una squadra è riconosciuta. */
export function espnIdOf(m: Ours, events: EspnEvent[]) {
  const best = lookalikes(m, events)[0];
  return best && best.s >= 2 ? best.e.id : null;
}

// ───────────── Cosa è successo in una partita ─────────────

export type Summary = {
  header?: { competitions?: { competitors?: { homeAway: 'home' | 'away'; team?: { id: string; displayName?: string }; shootoutScore?: number }[] }[] };
  keyEvents?: {
    type: { type?: string }; scoringPlay?: boolean; period?: { number?: number }; clock?: { displayValue?: string };
    team?: { id?: string }; participants?: { athlete?: { displayName?: string } }[];
  }[];
  // la cronaca: il VAR c'è solo qui, e la squadra ha solo il nome
  commentary?: { text?: string; play?: { period?: { number?: number }; clock?: { displayValue?: string }; team?: { displayName?: string }; participants?: { athlete?: { displayName?: string } }[] } }[];
  boxscore?: { teams?: { homeAway?: string; statistics?: { name: string; displayValue?: string }[] }[] };
};
export type VarKind = 'var-gol-no' | 'var-gol-si' | 'var-rigore-no' | 'var-rigore-si' | 'var-rosso-no' | 'var-rosso-si' | 'var-cartellino' | 'var';
export type Moment = { kind: 'gol' | 'rigore' | 'autogol' | 'sbagliato' | 'parato' | 'giallo' | 'rosso' | VarKind; side: 'home' | 'away'; minute: string; player: string | null; half: string };

const HALVES = ['Primo tempo', 'Secondo tempo', 'Supplementari', 'Supplementari'];

/** "VAR Decision: No Goal Lecce 1-2 Genoa." → cosa ha deciso. */
function varKind(text: string): VarKind | null {
  const d = text.match(/^VAR Decision: (.*)/i)?.[1];
  if (!d) return null;
  if (/^card (upgraded|changed)/i.test(d)) return 'var-cartellino';
  const m = d.match(/^(no )?(goal|penalty|red card)/i);
  if (!m) return 'var';
  const what = { goal: 'gol', penalty: 'rigore', 'red card': 'rosso' }[m[2].toLowerCase() as 'goal' | 'penalty' | 'red card'] as 'gol' | 'rigore' | 'rosso';
  return `var-${what}-${m[1] ? 'no' : 'si'}`;
}

/** "45'+4'" → 45.04: il recupero viene dopo il 45 e prima del 46. */
const clock = (s: string) => { const [m, extra] = s.match(/\d+/g) ?? ['0']; return Number(m) + Number(extra ?? 0) / 100; };

/** Gol, rigori, cartellini e VAR in ordine. L'autogol sta dalla parte di chi ci guadagna, come fa ESPN. */
export function moments(s: Summary): { moments: Moment[]; shootout: [number, number] | null; possession: [number, number] | null; onTarget: [number, number] | null } {
  const teams = s.header?.competitions?.[0]?.competitors ?? [];
  const out: Moment[] = [];
  for (const k of s.keyEvents ?? []) {
    const t = k.type.type ?? '';
    const kind: Moment['kind'] | null = t === 'yellow-card' ? 'giallo' : t === 'red-card' ? 'rosso' : t === 'own-goal' ? 'autogol'
      : t === 'penalty---saved' ? 'parato' : t.startsWith('penalty') ? (k.scoringPlay ? 'rigore' : 'sbagliato') : k.scoringPlay ? 'gol' : null;
    const side = teams.find((x) => x.team?.id === k.team?.id)?.homeAway;
    const half = HALVES[(k.period?.number ?? 1) - 1]; // il quinto "tempo" sono i rigori finali: c'è il totale
    if (!kind || !side || !half) continue;
    out.push({ kind, side, minute: k.clock?.displayValue ?? '', player: k.participants?.[0]?.athlete?.displayName ?? null, half });
  }
  for (const { text, play } of s.commentary ?? []) {
    const kind = varKind(text ?? '');
    const side = teams.find((x) => x.team?.displayName && x.team.displayName === play?.team?.displayName)?.homeAway;
    const half = HALVES[(play?.period?.number ?? 1) - 1];
    if (kind && side && half) out.push({ kind, side, minute: play?.clock?.displayValue ?? '', player: play?.participants?.[0]?.athlete?.displayName ?? null, half });
  }
  out.sort((a, b) => HALVES.indexOf(a.half) - HALVES.indexOf(b.half) || clock(a.minute) - clock(b.minute));

  const stat = (side: string, name: string) => Number(s.boxscore?.teams?.find((t) => t.homeAway === side)?.statistics?.find((x) => x.name === name)?.displayValue);
  const ball = stat('home', 'possessionPct');
  const known = ball > 0 && ball < 100; // senza possesso ESPN non segue la partita: anche i tiri sarebbero zeri finti
  const shots: [number, number] = [stat('home', 'shotsOnTarget'), stat('away', 'shotsOnTarget')];
  const pen = (x: string) => teams.find((c) => c.homeAway === x)?.shootoutScore;
  const h = pen('home'), a = pen('away');
  return {
    moments: out,
    shootout: h != null && a != null ? [h, a] : null,
    possession: known ? [Math.round(ball), 100 - Math.round(ball)] : null,
    onTarget: known && shots.every(Number.isFinite) ? shots : null,
  };
}

/**
 * Abbina le partite ESPN alle nostre: stesso orario (±10 minuti) e squadre riconoscibili.
 * Se allo stesso orario c'è una sola partita per parte basta l'orario; altrimenti serve almeno una squadra.
 * `final`: risultato che può diventare ufficiale. Servono entrambe le squadre e i 90 minuti:
 * supplementari e rigori li conferma football-data, che può contare i gol in modo diverso.
 */
export function pairLive(ours: Ours[], events: EspnEvent[]): Map<number, Live & { final: boolean }> {
  const out = new Map<number, Live & { final: boolean }>();
  const near = (a: string, b: string) => Math.abs(+new Date(a) - +new Date(b)) <= 10 * 60_000;
  for (const m of ours) {
    const scored = lookalikes(m, events);
    const alone = scored.length === 1 && ours.filter((o) => near(o.kickoff, m.kickoff)).length === 1;
    const best = scored[0];
    if (!best || (best.s < 2 && !alone)) continue;
    const status = mapStatus(best.e.status);
    if (status !== 'IN_PLAY' && status !== 'PAUSED' && status !== 'FINISHED') continue;
    const n = (s?: string) => (s != null && s !== '' && !Number.isNaN(Number(s)) ? Number(s) : null);
    const live_home = n(best.h?.score), live_away = n(best.a?.score);
    out.set(m.id, {
      final: best.both && best.e.status.type.name === 'STATUS_FULL_TIME' && live_home != null && live_away != null,
      live_home, live_away, live_status: status,
      live_minute: status === 'IN_PLAY' ? best.e.status.displayClock ?? null : null,
    });
  }
  return out;
}

/** Le date (AAAAMMGG) da chiedere a ESPN per le partite iniziate nelle ultime 3 ore o che stanno per iniziare. */
export function liveDays(now = Date.now()) {
  const f = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
  return [...new Set([f(now - 3 * 3600_000), f(now + 15 * 60_000)])];
}

/** I mesi (AAAAMM) da chiedere a ESPN: il precedente, il corrente e i due successivi. */
export function syncMonths(now = Date.now(), back = 1, ahead = 2) {
  const d = new Date(now);
  const out: string[] = [];
  for (let i = -back; i <= ahead; i++) {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i, 1));
    out.push(`${x.getUTCFullYear()}${String(x.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export type LiveCols = { live_home: number | null; live_away: number | null; live_status: string | null; live_minute: string | null };

/**
 * Finché football-data non dà il risultato ufficiale, vale il punteggio dal vivo di ESPN
 * (anche "finita": i punti arrivano subito, l'ufficiale li conferma o li corregge dopo).
 */
export function withLive<M extends { status: string; home_score: number | null; away_score: number | null }>(rows: (M & LiveCols)[]) {
  return rows.map(({ live_home, live_away, live_status, live_minute, ...m }) =>
    m.status !== 'FINISHED' && live_status && live_home != null && live_away != null
      ? { ...m, status: live_status, home_score: live_home, away_score: live_away, minute: live_minute }
      // le coppe ESPN hanno già stato e punteggio giusti: qui serve solo il minuto
      : { ...m, minute: m.status === 'IN_PLAY' ? live_minute ?? null : null });
}

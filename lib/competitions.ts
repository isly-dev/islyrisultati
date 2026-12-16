// Competizioni. Fonte "fd": football-data.org gratis (risultati ufficiali, in ritardo) con il
// punteggio dal vivo di ESPN sopra. Fonte "espn": tutto da ESPN (coppe che football-data gratis non ha).
// Logica pura: nessuna dipendenza, usata dal sync e dall'interfaccia.

import type { Key } from './i18n';

export type CompetitionKind = 'league' | 'cup' | 'tournament';
export type Competition = { code: string; name: string; kind: CompetitionKind; source: 'fd' | 'espn'; espn: string };

export const COMPETITIONS: Competition[] = [
  { code: 'SA', name: 'Serie A', kind: 'league', source: 'fd', espn: 'ita.1' },
  { code: 'CI', name: 'Coppa Italia', kind: 'cup', source: 'espn', espn: 'ita.coppa_italia' },
  { code: 'PL', name: 'Premier League', kind: 'league', source: 'fd', espn: 'eng.1' },
  { code: 'FAC', name: 'FA Cup', kind: 'cup', source: 'espn', espn: 'eng.fa' },
  { code: 'EFL', name: 'Carabao Cup', kind: 'cup', source: 'espn', espn: 'eng.league_cup' },
  { code: 'PD', name: 'LaLiga', kind: 'league', source: 'fd', espn: 'esp.1' },
  { code: 'CDR', name: 'Copa del Rey', kind: 'cup', source: 'espn', espn: 'esp.copa_del_rey' },
  { code: 'BL1', name: 'Bundesliga', kind: 'league', source: 'fd', espn: 'ger.1' },
  { code: 'DFB', name: 'DFB-Pokal', kind: 'cup', source: 'espn', espn: 'ger.dfb_pokal' },
  { code: 'FL1', name: 'Ligue 1', kind: 'league', source: 'fd', espn: 'fra.1' },
  { code: 'CDF', name: 'Coupe de France', kind: 'cup', source: 'espn', espn: 'fra.coupe_de_france' },
  { code: 'DED', name: 'Eredivisie', kind: 'league', source: 'fd', espn: 'ned.1' },
  { code: 'KNVB', name: 'KNVB Beker', kind: 'cup', source: 'espn', espn: 'ned.cup' },
  { code: 'PPL', name: 'Primeira Liga', kind: 'league', source: 'fd', espn: 'por.1' },
  { code: 'TDP', name: 'Taça de Portugal', kind: 'cup', source: 'espn', espn: 'por.taca.portugal' },
  { code: 'ELC', name: 'Championship', kind: 'league', source: 'fd', espn: 'eng.2' },
  { code: 'CL', name: 'Champions League', kind: 'cup', source: 'fd', espn: 'uefa.champions' },
  { code: 'EL', name: 'Europa League', kind: 'cup', source: 'espn', espn: 'uefa.europa' },
  { code: 'ECL', name: 'Conference League', kind: 'cup', source: 'espn', espn: 'uefa.europa.conf' },
  { code: 'EC', name: 'Europei', kind: 'tournament', source: 'fd', espn: 'uefa.euro' },
  { code: 'WC', name: 'Mondiali', kind: 'tournament', source: 'fd', espn: 'fifa.world' },
];
export const competitionOf = (code: string) => COMPETITIONS.find((c) => c.code === code);

export function seasonLabel(kind: string, season: number) {
  return kind === 'tournament' ? String(season) : `${season}/${String(season + 1).slice(2)}`;
}

// ───────────── Turni: giornate + fasi a eliminazione ─────────────

/** Fasi "a calendario" dove il numero di giornata di football-data è affidabile. */
const NUMBERED = new Set(['REGULAR_SEASON', 'GROUP_STAGE', 'LEAGUE_STAGE']);

const KNOCKOUT: { stages: string[]; label: string }[] = [
  { stages: ['PRELIMINARY_ROUND', 'QUALIFICATION', 'QUALIFICATION_ROUND_1', 'QUALIFICATION_ROUND_2', 'QUALIFICATION_ROUND_3'], label: 'Qualificazioni' },
  // turni delle coppe nazionali (FA Cup, Coppa Italia, Coupe de France…)
  { stages: ['PRELIMINARY_1'], label: 'Primo turno preliminare' },
  { stages: ['PRELIMINARY_2'], label: 'Secondo turno preliminare' },
  ...['Primo', 'Secondo', 'Terzo', 'Quarto', 'Quinto', 'Sesto', 'Settimo', 'Ottavo', 'Nono', 'Decimo']
    .map((n, i) => ({ stages: [`ROUND_${i + 1}`], label: `${n} turno` })),
  { stages: ['PLAYOFFS', 'PLAYOFF_ROUND', 'PLAY_OFF_ROUND', 'KNOCKOUT_ROUND_PLAY_OFFS'], label: 'Spareggi' },
  { stages: ['ROUND_OF_64', 'LAST_64'], label: 'Trentaduesimi' },
  { stages: ['ROUND_OF_32', 'LAST_32'], label: 'Sedicesimi' },
  { stages: ['ROUND_OF_16', 'LAST_16'], label: 'Ottavi' },
  { stages: ['QUARTER_FINALS'], label: 'Quarti' },
  { stages: ['SEMI_FINALS'], label: 'Semifinali' },
  { stages: ['THIRD_PLACE', 'FINAL'], label: 'Finale' },
];

const stageLabel = (stage: string) =>
  KNOCKOUT.find((k) => k.stages.includes(stage))?.label
  ?? stage.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const stageOrder = (stage: string) => {
  const i = KNOCKOUT.findIndex((k) => k.stages.includes(stage));
  return i < 0 ? KNOCKOUT.length : i;
};

export type RawMatch = { id: number; utcDate: string; matchday: number | null; stage: string | null; home?: number | null; away?: number | null };

/** Andata e ritorno solo se due squadre si affrontano due volte; con squadre ancora da definire non si sa. */
const twoLegged = (ms: RawMatch[]) => {
  if (ms.some((m) => m.home == null || m.away == null)) return null;
  const seen = new Set<string>();
  for (const m of ms) {
    const k = [m.home, m.away].sort().join('-');
    if (seen.has(k)) return true;
    seen.add(k);
  }
  return false;
};
export type Round = { round: number; name: string | null };

const DAY = 86_400_000;

/**
 * Dà a ogni partita un numero di turno su cui si gioca il pronostico.
 * Giornate di campionato/gironi: il loro numero. Fasi a eliminazione (senza numero):
 * turni successivi all'ultima giornata, separando andata e ritorno per data.
 */
export function assignRounds(matches: RawMatch[]): Map<number, Round> {
  const out = new Map<number, Round>();
  const numbered = matches.filter((m) => m.matchday != null && NUMBERED.has(m.stage ?? 'REGULAR_SEASON'));
  for (const m of numbered) out.set(m.id, { round: m.matchday!, name: null });

  let next = Math.max(0, ...numbered.map((m) => m.matchday!)) + 1;
  const rest = matches.filter((m) => !out.has(m.id));

  const groups = new Map<string, RawMatch[]>();
  for (const m of rest) {
    const label = stageLabel(m.stage ?? 'UNKNOWN');
    const arr = groups.get(label) ?? [];
    arr.push(m);
    groups.set(label, arr);
  }
  const ordered = [...groups.entries()].sort(
    (a, b) => stageOrder(a[1][0].stage ?? '') - stageOrder(b[1][0].stage ?? '') ||
      +new Date(a[1][0].utcDate) - +new Date(b[1][0].utcDate),
  );

  for (const [label, ms] of ordered) {
    ms.sort((a, b) => +new Date(a.utcDate) - +new Date(b.utcDate));
    // cluster per data: una nuova "uscita" se passano più di 4 giorni dall'inizio del cluster.
    // Turno a gara secca con squadre note (es. ottavi di Coppa Italia sparsi su settimane): un turno solo.
    const clusters: RawMatch[][] = [];
    if (twoLegged(ms) === false) clusters.push(ms);
    else for (const m of ms) {
      const c = clusters[clusters.length - 1];
      if (c && +new Date(m.utcDate) - +new Date(c[0].utcDate) <= 4 * DAY) c.push(m);
      else clusters.push([m]);
    }
    clusters.forEach((c, i) => {
      const name = clusters.length === 1 ? label
        : clusters.length === 2 ? `${label} · ${i === 0 ? 'andata' : 'ritorno'}`
        : `${label} · ${i + 1}`;
      for (const m of c) out.set(m.id, { round: next, name });
      next++;
    });
  }
  return out;
}

export type StoredRound = { matchday: number; round_name: string | null };

/**
 * Rende stabile la numerazione: una partita già salvata tiene il suo turno.
 * Le nuove partite di una fase già esistente (stesso nome) finiscono in quel turno;
 * una fase nuova prende un numero dopo tutti quelli già usati.
 * Così l'inizio di scontri diretti e coppa non si sposta mai.
 */
export function stabilizeRounds(computed: Map<number, Round>, existing: Map<number, StoredRound>): Map<number, Round> {
  const out = new Map<number, Round>();
  const byName = new Map<string, number>();
  let maxMd = 0;
  for (const s of existing.values()) {
    maxMd = Math.max(maxMd, s.matchday);
    if (s.round_name && !byName.has(s.round_name)) byName.set(s.round_name, s.matchday);
  }
  for (const r of computed.values()) if (!r.name) maxMd = Math.max(maxMd, r.round);

  // le nuove fasi vengono numerate nell'ordine calcolato
  const pending = [...computed.entries()]
    .filter(([id]) => !existing.has(id))
    .sort((a, b) => a[1].round - b[1].round);

  for (const [id, s] of existing) out.set(id, { round: s.matchday, name: s.round_name });
  for (const [id, r] of pending) {
    if (!r.name) { out.set(id, r); continue; }
    let md = byName.get(r.name);
    if (md == null) { md = ++maxMd; byName.set(r.name, md); }
    out.set(id, { round: md, name: r.name });
  }
  return out;
}

/** Scorciatoie "settimana" per paese: campionato, coppe nazionali e le sue squadre in Europa. */
const EUROPE = ['CL', 'EL', 'ECL'];
export const PRESETS: { label: Key; codes: string[]; onlyTeamsOf: string }[] = [
  { label: 'Italia', codes: ['SA', 'CI', ...EUROPE], onlyTeamsOf: 'SA' },
  { label: 'Inghilterra', codes: ['PL', 'FAC', 'EFL', ...EUROPE], onlyTeamsOf: 'PL' },
  { label: 'Spagna', codes: ['PD', 'CDR', ...EUROPE], onlyTeamsOf: 'PD' },
  { label: 'Germania', codes: ['BL1', 'DFB', ...EUROPE], onlyTeamsOf: 'BL1' },
  { label: 'Francia', codes: ['FL1', 'CDF', ...EUROPE], onlyTeamsOf: 'FL1' },
  { label: 'Olanda', codes: ['DED', 'KNVB', ...EUROPE], onlyTeamsOf: 'DED' },
  { label: 'Portogallo', codes: ['PPL', 'TDP', ...EUROPE], onlyTeamsOf: 'PPL' },
];

type Result = { status: string; kickoff: string; home_score: number | null; away_score: number | null };
/**
 * football-data risponde a volte da una copia vecchia di un giorno: una partita già finita
 * non torna "da giocare" o "in corso" (il fischio finale può averlo già dato ESPN), si tiene il risultato salvato.
 */
export function keepResult<M extends Result>(fresh: M, stored: Result | undefined): M {
  if (stored?.status !== 'FINISHED' || !['SCHEDULED', 'TIMED', 'IN_PLAY', 'PAUSED'].includes(fresh.status)) return fresh;
  return { ...fresh, status: stored.status, kickoff: stored.kickoff, home_score: stored.home_score, away_score: stored.away_score };
}

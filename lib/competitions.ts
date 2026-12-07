// Competizioni del piano gratuito di football-data.org (Brasileirão escluso).
// Logica pura: nessuna dipendenza, usata dal sync e dall'interfaccia.

export type CompetitionKind = 'league' | 'cup' | 'tournament';

export const COMPETITIONS: { code: string; name: string; kind: CompetitionKind }[] = [
  { code: 'SA', name: 'Serie A', kind: 'league' },
  { code: 'PL', name: 'Premier League', kind: 'league' },
  { code: 'PD', name: 'LaLiga', kind: 'league' },
  { code: 'BL1', name: 'Bundesliga', kind: 'league' },
  { code: 'FL1', name: 'Ligue 1', kind: 'league' },
  { code: 'DED', name: 'Eredivisie', kind: 'league' },
  { code: 'PPL', name: 'Primeira Liga', kind: 'league' },
  { code: 'ELC', name: 'Championship', kind: 'league' },
  { code: 'CL', name: 'Champions League', kind: 'cup' },
  { code: 'EC', name: 'Europei', kind: 'tournament' },
  { code: 'WC', name: 'Mondiali', kind: 'tournament' },
];

export function seasonLabel(kind: string, season: number) {
  return kind === 'tournament' ? String(season) : `${season}/${String(season + 1).slice(2)}`;
}

// ───────────── Turni: giornate + fasi a eliminazione ─────────────

/** Fasi "a calendario" dove il numero di giornata di football-data è affidabile. */
const NUMBERED = new Set(['REGULAR_SEASON', 'GROUP_STAGE', 'LEAGUE_STAGE']);

const KNOCKOUT: { stages: string[]; label: string }[] = [
  { stages: ['PRELIMINARY_ROUND', 'QUALIFICATION', 'QUALIFICATION_ROUND_1', 'QUALIFICATION_ROUND_2', 'QUALIFICATION_ROUND_3'], label: 'Qualificazioni' },
  { stages: ['PLAYOFFS', 'PLAYOFF_ROUND', 'PLAY_OFF_ROUND', 'KNOCKOUT_ROUND_PLAY_OFFS'], label: 'Spareggi' },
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

export type RawMatch = { id: number; utcDate: string; matchday: number | null; stage: string | null };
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
    // cluster per data: una nuova "uscita" se passano più di 4 giorni dall'inizio del cluster
    const clusters: RawMatch[][] = [];
    for (const m of ms) {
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

// Leghe con più competizioni: il turno è la settimana, da martedì a lunedì (ora italiana),
// così coppe di metà settimana e campionato del weekend stanno nello stesso turno.
// La stessa formula è in SQL (public.week_of, migrazione 0010): il database ci conta il Jolly.
// Logica pura, testata.

const EPOCH = Date.UTC(2024, 0, 2); // martedì 2 gennaio 2024
const DAY = 86_400_000;

/** Data (a mezzanotte UTC) del giorno in cui cade l'istante, a Roma. */
function romeDay(iso: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day);
}

export const weekOf = (kickoff: string) => Math.floor((romeDay(kickoff) - EPOCH) / DAY / 7);

const MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

/** "Settimana 15–21 dic" oppure "Settimana 29 dic – 4 gen". */
export function weekLabel(week: number) {
  const a = new Date(EPOCH + week * 7 * DAY), b = new Date(EPOCH + (week * 7 + 6) * DAY);
  return a.getUTCMonth() === b.getUTCMonth()
    ? `Settimana ${a.getUTCDate()}–${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`
    : `Settimana ${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} – ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`;
}

/**
 * Tiene le partite delle squadre del campionato di riferimento (es. le italiane in Champions).
 * Si confrontano i numeri delle squadre, non i nomi: "Inter d'Escaldes" non è l'Inter.
 * `ids` contiene i numeri football-data e quelli ESPN (vedi competitions.team_ids).
 */
export function onlyTeamsOf<M extends { home_team_id: number | null; away_team_id: number | null }>(matches: M[], ids: Set<number>) {
  return matches.filter((m) => (m.home_team_id != null && ids.has(m.home_team_id)) || (m.away_team_id != null && ids.has(m.away_team_id)));
}

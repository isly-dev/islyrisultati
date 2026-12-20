// Tornei dei campi: tipi e piccole regole. Logica pura.
import type { Lang } from '@/lib/i18n';

export type TournamentRow = {
  id: string; name: string; starts_on: string; ends_on: string; signup_until: string; team_size: number; max_teams: number;
  fee: number; prize: string | null; pitch: { id: string; name: string; city: string }; teams: number;
};
export type Tournament = Omit<TournamentRow, 'teams' | 'pitch'> & {
  description: string | null; cancelled: boolean; manager: boolean; mine: string | null;
  pitch: { id: string; name: string; city: string; address: string | null; phone: string | null };
  teams: { id: string; name: string; captain: string; phone: string | null }[];
};

/** "10 gen", "10–12 gen", "30 gen – 2 feb": i giorni del torneo, anno solo se non è quello di oggi. */
export function dayRange(from: string, to: string, lang: Lang, today = new Date().toISOString().slice(0, 10)) {
  const year = from.slice(0, 4) !== today.slice(0, 4) || to.slice(0, 4) !== today.slice(0, 4);
  const f = new Intl.DateTimeFormat(lang === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC', ...(year && { year: 'numeric' }) });
  const day = (s: string) => f.format(new Date(`${s}T12:00:00Z`)).replace(/\./g, '');
  if (from === to) return day(from);
  // stesso mese: "10–12 dic"; se no tutte e due per intero (formatRange in italiano scrive "02 gen")
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}–${day(to)}` : `${day(from)} – ${day(to)}`;
}

/** Ci si può ancora iscrivere? */
export const signupOpen = (t: Pick<TournamentRow, 'signup_until' | 'max_teams'> & { teams: number | unknown[]; cancelled?: boolean }, today: string) =>
  !t.cancelled && t.signup_until >= today && (typeof t.teams === 'number' ? t.teams : t.teams.length) < t.max_teams;

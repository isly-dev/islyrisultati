// Prenotazione dei campi: tipi e piccole regole condivise tra chi gioca e chi gestisce. Logica pura.
import type { Key } from '@/lib/i18n';

export type Court = { id: string; name: string; size: number; price: number };
export type Slot = { court: string; start: string; free: boolean; price?: number; closed?: boolean; special?: boolean };
/** Un giorno nella vista del mese del gestore. */
export type MonthDay = { day: string; slots: number; taken: number; closed: number; special: number; requests: number; booked: number; revenue: number };
/** Una regola del calendario: chiusura, riapertura o prezzo, su date, giorni della settimana e orari. */
export type Rule = {
  id: string; court: string | null; court_name: string | null; kind: 'chiuso' | 'aperto' | 'prezzo'; price: number | null;
  from: string; to: string; weekdays: number[] | null; time_from: string | null; time_to: string | null;
};
export type Day = { courts: Court[]; slots: Slot[] };
export type Booking = {
  id: string; court: string; court_name: string; start: string; status: 'requested' | 'confirmed'; source: 'app' | 'phone';
  name: string; phone: string | null; price: number; series: string | null;
};
export type ManagedPitch = {
  id: string; name: string; phone: string | null; managed: boolean; opens: string; closes: string; slot_minutes: number;
  weekdays: number[]; auto_confirm: boolean; waiting: number; courts: Court[];
  city: string; address: string | null; lat: number | null; lng: number | null;
  review: 'attesa' | 'ok' | 'no'; review_note: string | null; description: string | null; features: string[]; photos: string[];
};

/** Servizi di un campo: chiave nel database (vedi 0020) e testo. */
export const FEATURES = [
  ['coperto', 'Coperto'], ['luci', 'Illuminato'], ['sintetico', 'Erba sintetica'], ['spogliatoi', 'Spogliatoi'],
  ['docce', 'Docce'], ['bar', 'Bar'], ['parcheggio', 'Parcheggio'], ['scarpe', 'Noleggio scarpe'],
] as const satisfies readonly (readonly [string, Key])[];
export const featureLabel = (k: string) => FEATURES.find(([f]) => f === k)?.[1];

/** Indirizzo pubblico di una foto nel bucket "campi". */
export const photoUrl = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/campi/${path}`;

export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const BOOK_DAYS = 14; // quanti giorni mostra chi prenota

/** Giorno valido 'YYYY-MM-DD', altrimenti null. */
export function asDay(v: unknown) {
  const s = String(v ?? '');
  if (!/^\d{4}-\d\d-\d\d$/.test(s)) return null;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().startsWith(s) ? s : null;
}

export const addDays = (day: string, n: number) => new Date(+new Date(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Telefono scritto a mano: solo cifre, spazi e +, almeno 6 cifre. */
export function cleanPhone(v: unknown) {
  const s = String(v ?? '').replace(/[^\d+ ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20).trim();
  return s.replace(/\D/g, '').length >= 6 ? s : null;
}

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** Le settimane di un mese, da lunedì: null per i giorni del mese prima o dopo. month = "2026-12". */
export function monthGrid(month: string): (string | null)[][] {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array((first.getUTCDay() + 6) % 7).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** Il mese prima o dopo: "2026-12", +1 = "2027-01". */
export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export const asMonth = (v: unknown) => (typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : null);

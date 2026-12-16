// Prenotazione dei campi: tipi e piccole regole condivise tra chi gioca e chi gestisce. Logica pura.

export type Court = { id: string; name: string; size: number; price: number };
export type Slot = { court: string; start: string; free: boolean };
export type Day = { courts: Court[]; slots: Slot[] };
export type Booking = {
  id: string; court: string; court_name: string; start: string; status: 'requested' | 'confirmed'; source: 'app' | 'phone';
  name: string; phone: string | null; price: number; series: string | null;
};
export type ManagedPitch = {
  id: string; name: string; phone: string | null; managed: boolean; opens: string; closes: string; slot_minutes: number;
  weekdays: number[]; auto_confirm: boolean; waiting: number; courts: Court[];
};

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

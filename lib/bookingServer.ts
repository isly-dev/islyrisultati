import 'server-only';
import { redirect } from 'next/navigation';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { UUID, type Booking, type Day, type ManagedPitch, type MonthDay, type Rule, type Slot } from '@/lib/booking';
import { fmtKickoff } from '@/lib/format';
import { getT } from '@/lib/lang';
import { sendPush } from '@/lib/push';
import type { Pickup } from '@/lib/pickup';
import type { Tournament, TournamentRow } from '@/lib/tournament';

/** Messaggi scritti nelle funzioni del database (P0001): sono per le persone, gli altri no. */
export async function dbError(e: { code?: string; message?: string }) {
  const t = await getT();
  if (e.code === 'P0001' && e.message) return t.any(e.message);
  console.error('prenotazioni', e.code, e.message);
  return t('Qualcosa è andato storto. Riprova.');
}

export async function sessionUser() {
  const { data } = await (await createClient()).auth.getClaims(); // solo la firma del token, come il middleware
  return data?.claims?.sub ?? null;
}

async function read<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await createAdminClient().rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

export const getDay = (pitch: string, day: string) => read<Day>('booking_day', { p_pitch: pitch, p_day: day });
export const getManagerDay = (user: string, pitch: string, day: string) =>
  read<{ slots: Slot[]; bookings: Booking[] }>('manager_day', { p_user: user, p_pitch: pitch, p_day: day });

export const getMonth = (user: string, pitch: string, month: string) => read<MonthDay[]>('manager_month', { p_user: user, p_pitch: pitch, p_month: `${month}-01` });
export const getUpcoming = (user: string, pitch: string) => read<Booking[]>('manager_upcoming', { p_user: user, p_pitch: pitch });
export const getRules = (user: string, pitch: string) => read<Rule[]>('manager_rules', { p_user: user, p_pitch: pitch });

/** I centri che gestisci. Se il database non è ancora aggiornato la home resta in piedi. */
export async function myPitches(user: string): Promise<ManagedPitch[]> {
  const { data, error } = await createAdminClient().rpc('manager_pitches', { p_user: user });
  if (error) { console.error('centri non letti', error.message); return []; }
  return (data ?? []) as ManagedPitch[];
}

/** Il centro aperto (?campo=), o il primo. Chi non gestisce niente torna alla home. */
export async function managedPitch(wanted?: string) {
  const user = await sessionUser();
  if (!user) redirect('/login?next=%2Fgestore');
  const pitches = await myPitches(user);
  const pitch = pitches.find((p) => p.id === wanted) ?? pitches[0];
  if (!pitch) redirect('/gestore/nuovo'); // nessun campo: si iscrive il primo
  return { user, pitches, pitch };
}

export const appUrl = () => (process.env.APP_URL ?? '').replace(/\/$/, '');

/** Una notifica non arrivata non deve far fallire la prenotazione. */
export async function push(items: Parameters<typeof sendPush>[0]) {
  try { await sendPush(items); } catch (e) { console.error('notifiche non inviate', e); }
}

/** Avvisa i gestori: nuova richiesta, campo preso o disdetto. */
export async function tellManagers(code: string, what: 'requested' | 'confirmed' | 'cancelled') {
  const { data: b } = await createAdminClient().rpc('booking_watchers', { p_code: code });
  if (!b) return;
  const title = ({ requested: 'Nuova richiesta', confirmed: 'Campo prenotato', cancelled: 'Campo disdetto' } as const)[what];
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date(b.start));
  await push((b.users as string[]).map((userId) => ({
    userId, kind: 'booking' as const, ref: `${b.booking}:${what}`,
    msg: (t) => ({ title: t(title), body: `${b.name}, ${fmtKickoff(b.start, t.lang)}, ${b.court}` }), url: `${appUrl()}/gestore?campo=${b.pitch}&giorno=${day}`,
  })));
}

/** Avvisa chi ha prenotato: sì o no del gestore. */
export async function tellPlayer(r: { user_id: string | null; code: string | null; start: string; place: string }, booking: string, yes: boolean) {
  if (!r.user_id || !r.code) return;
  await push([{
    userId: r.user_id, kind: 'booking', ref: `${booking}:${yes ? 'si' : 'no'}`,
    msg: (t) => (yes ? { title: t('Campo confermato'), body: `${r.place}, ${fmtKickoff(r.start, t.lang)}` } : { title: t('Campo non disponibile'), body: t('{campo}, {quando}: scegli un altro orario', { campo: r.place, quando: fmtKickoff(r.start, t.lang) }) }),
    url: `${appUrl()}/p/${r.code}`,
  }]);
}

/** La partita ha cambiato giorno, ora o campo: lo sa chi viene e ha l'account. */
export async function tellMoved(p: Pickup | null) {
  if (!p) return;
  const at = Date.now(); // ogni modifica è un avviso nuovo
  await push(p.players.filter((x) => x.going && x.user_id && x.user_id !== p.owner_id).map((x) => ({
    userId: x.user_id!, kind: 'booking' as const, ref: `${p.code}:${at}`,
    msg: (t) => ({ title: t('La partita è cambiata'), body: [fmtKickoff(p.kickoff, t.lang), p.place ?? t('Campo da decidere')].join(', ') }), url: `${appUrl()}/p/${p.code}`,
  })));
}

export const isId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

// ───────────── Tornei e campi in attesa ─────────────
/** Tornei non ancora finiti: di un campo, o di tutti. La home resta in piedi anche se il database non è aggiornato. */
export async function listTournaments(pitch?: string): Promise<TournamentRow[]> {
  const { data, error } = await createAdminClient().rpc('tournament_list', { p_pitch: pitch ?? null });
  if (error) { console.error('tornei non letti', error.message); return []; }
  return (data ?? []) as TournamentRow[];
}
export const getTournament = (id: string, user: string | null) => read<Tournament | null>('tournament_get', { p_id: id, p_user: user });
export const myTournaments = (user: string, pitch: string) =>
  read<{ id: string; name: string; starts_on: string; ends_on: string; cancelled: boolean; max_teams: number; teams: number }[]>('tournament_mine', { p_user: user, p_pitch: pitch });

export type WaitingPitch = {
  id: string; name: string; city: string; address: string | null; phone: string | null; lat: number | null; lng: number | null;
  description: string | null; features: string[]; photos: string[]; created_at: string;
  courts: { name: string; size: number; price: number }[]; managers: { name: string; email: string | null }[];
};
export const waitingPitches = () => read<WaitingPitch[]>('pitch_waiting', {});

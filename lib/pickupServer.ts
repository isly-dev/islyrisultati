import 'server-only';
import { cookies } from 'next/headers';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { dayPart, romeDate } from '@/lib/format';
import type { T } from '@/lib/i18n';
import type { Invite, Pickup, Votes } from '@/lib/pickup';
import { BOOK_DAYS } from '@/lib/booking';

export const GUEST_COOKIE = 'ospite';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Chi sta guardando: con account, come ospite (cookie) o nessuno dei due. */
export async function viewer() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims(); // solo la firma del token, come il middleware
  const userId = data?.claims?.sub ?? null;
  const guest = (await cookies()).get(GUEST_COOKIE)?.value ?? null;
  const { data: profile } = userId ? await supabase.from('profiles').select('username').eq('id', userId).maybeSingle() : { data: null };
  return { userId, guestId: guest && UUID.test(guest) ? guest : null, username: (profile?.username as string | undefined) ?? null };
}

export const isCode = (code: string) => /^[0-9a-f]{16}$/.test(code);

/** I voti come li vede chi guarda: i suoi, e le medie solo quando si possono vedere. */
export async function getVotes(code: string, userId: string | null, guestId: string | null): Promise<Votes | null> {
  const { data, error } = await createAdminClient().rpc('pickup_votes', { p_code: code, p_user: userId, p_guest: guestId });
  if (error) throw new Error(`voti: ${error.message}`);
  return data as Votes | null;
}

export async function getPickup(code: string): Promise<Pickup | null> {
  if (!isCode(code)) return null;
  const { data, error } = await createAdminClient().rpc('pickup_get', { p_code: code });
  if (error) throw new Error(`partitella: ${error.message}`);
  return data as Pickup | null;
}

/** Gli inviti per nome: vuoto se non è chi organizza. */
export async function getInvites(code: string, owner: string): Promise<Invite[]> {
  const { data, error } = await createAdminClient().rpc('pickup_invited', { p_code: code, p_owner: owner });
  if (error) throw new Error(`inviti: ${error.message}`);
  return data as Invite[];
}

/** Il nome scritto da chi ha invitato, finché nessuno ha risposto da quel link. */
export async function inviteName(code: string, token: string): Promise<string | null> {
  const { data } = await createAdminClient().rpc('pickup_invite_name', { p_code: code, p_token: token });
  return (data as string | null) ?? null;
}

/** Le prossime partite di una persona. Se il database non è ancora aggiornato la home resta in piedi. */
export async function myPickups(userId: string): Promise<Pickup[]> {
  const { data, error } = await createAdminClient().rpc('pickup_mine', { p_user: userId });
  if (error) { console.error('partitelle non lette', error.message); return []; }
  return (data ?? []) as Pickup[];
}

/** Le ultime partite giocate col risultato segnato (30 giorni, al massimo 5). */
export async function pickupResults(userId: string): Promise<Pickup[]> {
  const { data, error } = await createAdminClient().rpc('pickup_results', { p_user: userId });
  if (error) { console.error('risultati non letti', error.message); return []; } // database non ancora aggiornato: la home resta in piedi
  return (data ?? []) as Pickup[];
}

export type LastPickup = { code: string; kickoff: string; place: string | null };

/** L'ultima partita organizzata e giocata da poco, finché non se ne crea un'altra: è quella da rigiocare. */
export async function lastPickup(userId: string): Promise<LastPickup | null> {
  const { data, error } = await createAdminClient().from('pickups').select('code, kickoff, created_at, place, pitches(name)')
    .eq('owner_id', userId).eq('cancelled', false).gt('kickoff', new Date(Date.now() - 14 * 86_400_000).toISOString()).order('kickoff', { ascending: false });
  if (error) { console.error('ultima partitella non letta', error.message); return null; }
  const last = data.find((p) => +new Date(p.kickoff) < Date.now() - 3_600_000); // un'ora dopo l'inizio
  if (!last || data.some((p) => +new Date(p.created_at) > +new Date(last.kickoff))) return null;
  return { code: last.code, kickoff: last.kickoff, place: (last.pitches as unknown as { name: string } | null)?.name ?? last.place };
}

export type Pitch = { id: string; name: string; city: string; address: string | null; phone: string | null; kind: string | null; price: number | null; managed: boolean; lat: number | null; lng: number | null;
  description?: string | null; features?: string[]; photos?: string[] };

export async function getPitches(): Promise<Pitch[]> {
  const { data, error } = await (await createClient()).from('pitches').select('id, name, city, address, phone, kind, price, managed, lat, lng, description, features, photos').order('city').order('name');
  if (error) { console.error('campi non letti', error.message); return []; }
  return data as Pitch[];
}

/** I giorni da toccare: una settimana, due se il campo si prenota dall'app. Scritti qui: telefono e server non sempre scrivono le date uguali. */
export const formDays = (t: T) => Array.from({ length: BOOK_DAYS }, (_, i) => {
  const value = romeDate(i);
  return { value, short: i ? dayPart(value, t.lang, { weekday: 'short' }) : t('Oggi'), n: dayPart(value, t.lang, { day: 'numeric' }), long: dayPart(value, t.lang, { weekday: 'long', day: 'numeric', month: 'long' }) };
});

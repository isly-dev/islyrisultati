import 'server-only';
import { cookies } from 'next/headers';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import type { Pickup } from '@/lib/pickup';

export const GUEST_COOKIE = 'ospite';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Chi sta guardando: con account, come ospite (cookie) o nessuno dei due. */
export async function viewer() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const guest = (await cookies()).get(GUEST_COOKIE)?.value ?? null;
  const { data: profile } = user ? await supabase.from('profiles').select('username').eq('id', user.id).maybeSingle() : { data: null };
  return { userId: user?.id ?? null, guestId: guest && UUID.test(guest) ? guest : null, username: (profile?.username as string | undefined) ?? null };
}

export const isCode = (code: string) => /^[0-9a-f]{16}$/.test(code);

export async function getPickup(code: string): Promise<Pickup | null> {
  if (!isCode(code)) return null;
  const { data, error } = await createAdminClient().rpc('pickup_get', { p_code: code });
  if (error) throw new Error(`partitella: ${error.message}`);
  return data as Pickup | null;
}

/** Le prossime partite di una persona. Se il database non è ancora aggiornato la home resta in piedi. */
export async function myPickups(userId: string): Promise<Pickup[]> {
  const { data, error } = await createAdminClient().rpc('pickup_mine', { p_user: userId });
  if (error) { console.error('partitelle non lette', error.message); return []; }
  return (data ?? []) as Pickup[];
}

export type Pitch = { id: string; name: string; city: string; address: string | null; phone: string | null; kind: string | null; price: number | null; managed: boolean; lat: number | null; lng: number | null };

export async function getPitches(): Promise<Pitch[]> {
  const { data, error } = await (await createClient()).from('pitches').select('id, name, city, address, phone, kind, price, managed, lat, lng').order('city').order('name');
  if (error) { console.error('campi non letti', error.message); return []; }
  return data as Pitch[];
}

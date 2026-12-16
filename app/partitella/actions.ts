'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/server';
import { cleanName, lineup, shuffleSides, SIZES } from '@/lib/pickup';
import { getPickup, GUEST_COOKIE, isCode, viewer } from '@/lib/pickupServer';
import { romeToISO } from '@/lib/format';
import { cleanPhone } from '@/lib/booking';
import { dbError, isId, tellManagers } from '@/lib/bookingServer';
import { getT } from '@/lib/lang';
import type { Key } from '@/lib/i18n';

export type Result = { ok: boolean; error?: string };
const fail = async (error: Key): Promise<Result> => ({ ok: false, error: (await getT())(error) });

async function call(fn: string, args: Record<string, unknown>, code: string): Promise<Result> {
  if (!isCode(code)) return fail('Partita non trovata');
  const { error } = await createAdminClient().rpc(fn, { p_code: code, ...args });
  if (error) return { ok: false, error: await dbError(error) };
  revalidatePath(`/p/${code}`);
  revalidatePath('/');
  revalidatePath('/partitella');
  return { ok: true };
}

/** Le azioni di chi organizza: il controllo vero è nel database, sull'utente letto dalla sessione. */
async function owner() {
  const { userId } = await viewer();
  if (!userId) redirect('/login');
  return userId;
}

export async function createPickup(formData: FormData) {
  const userId = await owner();
  const t = await getT();
  const str = (k: string) => String(formData.get(k) ?? '').trim();
  const back = (error: string): never => redirect(`/partitella/nuova?errore=${encodeURIComponent(error)}`);

  const name = cleanName(str('nome'));
  const size = Number(str('giocatori'));
  const pitch = str('campo');
  const place = str('luogo').slice(0, 60);
  const price = str('prezzo') === '' ? null : Number(str('prezzo'));
  const when = `${str('giorno')}T${str('ora')}`;
  if (!name) back(t('Scrivi il tuo nome'));
  if (!SIZES.some((s) => s === size)) back(t('Scegli in quanti siete'));
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(when) || Number.isNaN(+new Date(`${when}:00Z`))) back(t('Scegli giorno e ora'));
  if (price != null && (!Number.isInteger(price) || price < 0 || price > 1000)) back(t('Il prezzo va in euro interi'));
  if (pitch === 'altro' && place.length < 2) back(t('Scrivi dove si gioca'));

  const { data, error } = await createAdminClient().rpc('pickup_create', {
    p_owner: userId, p_name: name, p_kickoff: romeToISO(when), p_size: size,
    p_pitch: /^[0-9a-f-]{36}$/.test(pitch) ? pitch : null, p_place: pitch === 'altro' ? place : null, p_price: price,
  });
  if (error) back(await dbError(error));
  revalidatePath('/');
  revalidatePath('/partitella');
  redirect(`/p/${data}`);
}

export async function answer(code: string, going: boolean, rawName: string): Promise<Result> {
  const name = cleanName(rawName);
  if (!name) return fail('Scrivi il tuo nome');
  const { userId, guestId } = await viewer();
  let guest = guestId;
  if (!userId && !guest) {
    guest = randomUUID();
    (await cookies()).set(GUEST_COOKIE, guest, {
      httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 365 * 86_400,
    });
  }
  return call('pickup_answer', { p_user: userId, p_guest: guest, p_name: name, p_going: going }, code);
}

export async function addFriend(code: string, rawName: string): Promise<Result> {
  const name = cleanName(rawName);
  if (!name) return fail('Scrivi il nome del tuo amico');
  return call('pickup_add', { p_owner: await owner(), p_name: name }, code);
}

export async function removePlayer(code: string, playerId: string): Promise<Result> {
  return call('pickup_remove', { p_owner: await owner(), p_player: playerId }, code);
}

export async function setBooked(code: string, booked: boolean): Promise<Result> {
  return call('pickup_set', { p_owner: await owner(), p_booked: booked, p_cancelled: null }, code);
}

export async function cancelPickup(code: string): Promise<Result> {
  const userId = await owner();
  const active = hasCourt(await getPickup(code));
  const r = await call('pickup_set', { p_owner: userId, p_booked: null, p_cancelled: true }, code);
  if (r.ok && active) await tellManagers(code, 'cancelled');
  return r;
}

const hasCourt = (p: Awaited<ReturnType<typeof getPickup>>) => p?.booking?.status === 'requested' || p?.booking?.status === 'confirmed';

/** Prenota un orario libero. Con `code` sposta lì una partita già creata, altrimenti ne crea una. */
export async function bookCourt(input: { court: string; start: string; name: string; phone: string; code: string | null }): Promise<Result> {
  const userId = await owner();
  const name = cleanName(input?.name), phone = cleanPhone(input?.phone);
  if (!isId(input?.court) || Number.isNaN(+new Date(input?.start)) || (input.code != null && !isCode(input.code))) return fail('Scegli un orario');
  if (!name) return fail('Scrivi il tuo nome');
  if (!phone) return fail('Scrivi un numero di telefono valido');
  const { data, error } = await createAdminClient().rpc('booking_create', {
    p_user: userId, p_name: name, p_phone: phone, p_court: input.court, p_start: new Date(input.start).toISOString(), p_code: input.code,
  });
  if (error) return { ok: false, error: await dbError(error) };
  await tellManagers(data.code, data.status);
  revalidatePath('/', 'layout');
  redirect(`/p/${data.code}`);
}

export async function cancelCourt(code: string): Promise<Result> {
  const r = await call('booking_cancel', { p_user: await owner() }, code);
  if (r.ok) await tellManagers(code, 'cancelled');
  return r;
}

export async function shuffleTeams(code: string): Promise<Result> {
  const userId = await owner();
  const p = await getPickup(code);
  if (!p) return fail('Partita non trovata');
  return call('pickup_sides', { p_owner: userId, p_sides: shuffleSides(lineup(p).playing) }, code);
}

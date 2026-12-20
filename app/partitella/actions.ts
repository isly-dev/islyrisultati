'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/server';
import { cleanName, lineup, seats, shuffleSides, SIZES, VOTES, type Place } from '@/lib/pickup';
import { getPickup, getPitches, GUEST_COOKIE, isCode, viewer } from '@/lib/pickupServer';
import { romeToISO } from '@/lib/format';
import { asDay, cleanPhone, type Day } from '@/lib/booking';
import { dbError, getDay, isId, tellManagers, tellMoved } from '@/lib/bookingServer';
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

/** Giorno, ora, giocatori e campo dal modulo, uguali per creare e modificare. back: torna al modulo con l'errore. */
async function details(formData: FormData, back: (error: string) => never) {
  const t = await getT();
  const str = (k: string) => String(formData.get(k) ?? '').trim();
  const size = Number(str('giocatori'));
  const pitch = str('campo');
  const place = str('luogo').slice(0, 60);
  const listed = (await getPitches()).find((p) => p.id === pitch);
  const when = `${str('giorno')}T${str('ora')}`;
  if (!SIZES.some((s) => s === size)) back(t('Scegli in quanti siete'));
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(when) || Number.isNaN(+new Date(`${when}:00Z`))) back(t('Scegli giorno e ora'));
  if (pitch === 'altro' && place.length < 2) back(t('Scrivi dove si gioca'));
  return {
    p_kickoff: romeToISO(when), p_size: size, p_price: listed?.price ?? null,
    p_pitch: listed?.id ?? null, p_place: pitch === 'altro' ? place : null,
  };
}

export async function createPickup(formData: FormData) {
  const userId = await owner();
  const back = (error: string): never => redirect(`/partitella/nuova?errore=${encodeURIComponent(error)}`);
  const name = cleanName(formData.get('nome'));
  if (!name) back((await getT())('Scrivi il tuo nome'));
  const { data, error } = await createAdminClient().rpc('pickup_create', { p_owner: userId, p_name: name, ...await details(formData, back) });
  if (error) back(await dbError(error));
  revalidatePath('/');
  revalidatePath('/partitella');
  redirect(`/p/${data}`);
}

/** Cambia la partita e tiene le risposte. Chi viene e ha l'account riceve un avviso; gli altri li avvisa chi organizza. */
export async function editPickup(code: string, formData: FormData) {
  const userId = await owner();
  if (!isCode(code)) redirect('/');
  const back = (error: string): never => redirect(`/p/${code}/modifica?errore=${encodeURIComponent(error)}`);
  const { data: moved, error } = await createAdminClient().rpc('pickup_edit', { p_code: code, p_owner: userId, ...await details(formData, back) });
  if (error) back(await dbError(error));
  if (moved) await tellMoved(await getPickup(code));
  revalidatePath('/', 'layout');
  redirect(`/p/${code}${moved ? '?cambiata=1' : ''}`);
}

/** invite: il link personale da cui risponde, se c'è. */
export async function answer(code: string, going: boolean, rawName: string, invite: string | null = null): Promise<Result> {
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
  return call('pickup_answer', { p_user: userId, p_guest: guest, p_name: name, p_going: going, p_invite: invite }, code);
}

/** Prima di riempire un posto toccato sul campo si fissano gli altri dove si vedono adesso, se no cambierebbero squadra. */
async function pin(code: string, userId: string, at: Place): Promise<Result> {
  const p = isCode(code) ? await getPickup(code) : null;
  if (!p) return fail('Partita non trovata');
  if ((at.side !== 0 && at.side !== 1) || !Number.isInteger(at.spot) || at.spot < 0 || at.spot >= p.size / 2) return fail('Errore');
  const now = seats(p).flatMap((team, side) => team.flatMap((x, spot) => (x ? [{ id: x.id, side, spot }] : [])));
  return call('pickup_sides', {
    p_owner: userId, p_sides: Object.fromEntries(now.map((x) => [x.id, x.side])), p_spots: Object.fromEntries(now.map((x) => [x.id, x.spot])),
  }, code);
}

/** Chi organizza segna chi ha già detto sì, nel posto toccato. */
export async function addPlayer(code: string, rawName: string, at: Place): Promise<Result> {
  const name = cleanName(rawName);
  if (!name) return fail('Scrivi il nome del tuo amico');
  const userId = await owner();
  const r = await pin(code, userId, at);
  return r.ok ? call('pickup_add', { p_owner: userId, p_name: name, p_side: at.side, p_spot: at.spot }, code) : r;
}

/** Un link solo suo: torna il codice da mandare. at: il posto in campo, se è stato toccato. */
export async function inviteFriend(code: string, rawName: string, at?: Place): Promise<Result & { token?: string }> {
  const name = cleanName(rawName);
  if (!name) return fail('Scrivi il nome del tuo amico');
  if (!isCode(code)) return fail('Partita non trovata');
  const userId = await owner();
  if (at) { const r = await pin(code, userId, at); if (!r.ok) return r; }
  const { data, error } = await createAdminClient().rpc('pickup_invite', { p_code: code, p_owner: userId, p_name: name, p_side: at?.side ?? null, p_spot: at?.spot ?? null });
  if (error) return { ok: false, error: await dbError(error) };
  revalidatePath(`/p/${code}`);
  return { ok: true, token: data as string };
}

export async function uninvite(code: string, token: string): Promise<Result> {
  return call('pickup_uninvite', { p_owner: await owner(), p_token: token }, code);
}

/** L'amico ha risposto a voce. */
export async function answerFor(code: string, token: string, going: boolean): Promise<Result> {
  return call('pickup_say', { p_owner: await owner(), p_token: token, p_going: going }, code);
}

export async function removePlayer(code: string, playerId: string): Promise<Result> {
  return call('pickup_remove', { p_owner: await owner(), p_player: playerId }, code);
}

/** Fischio finale: il risultato, chiari e scuri. Tutti e due vuoti lo tolgono. */
export async function setScore(code: string, light: number | null, dark: number | null): Promise<Result> {
  const ok = (n: number | null) => n === null || (Number.isInteger(n) && n >= 0 && n <= 99);
  if (!ok(light) || !ok(dark) || (light === null) !== (dark === null)) return fail('Scrivi i gol di tutte e due le squadre');
  return call('pickup_score', { p_owner: await owner(), p_light: light, p_dark: dark }, code);
}

/** I voti di chi ha giocato: { id del giocatore: voto }. */
export async function vote(code: string, votes: Record<string, number>): Promise<Result> {
  const ok = votes && typeof votes === 'object' && Object.entries(votes).every(([id, v]) => isId(id) && (VOTES as readonly number[]).includes(v));
  if (!ok || !Object.keys(votes).length) return fail('Dai almeno un voto');
  const { userId, guestId } = await viewer();
  if (!userId && !guestId) return fail('Vota solo chi ha giocato');
  return call('pickup_vote', { p_user: userId, p_guest: guestId, p_votes: votes }, code);
}

/** Chi organizza mostra le medie prima che votino tutti. */
export async function showVotes(code: string): Promise<Result> {
  return call('pickup_votes_show', { p_owner: await owner() }, code);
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

/** Gli orari di un campo in un giorno, per il calendario dentro il modulo. Gli stessi che si vedono in /campi. */
export async function courtDay(pitch: string, day: string): Promise<Day> {
  return isId(pitch) && asDay(day) ? getDay(pitch, day) : { courts: [], slots: [] };
}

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
  if (input.code) await tellMoved(await getPickup(input.code)); // la partita c'era già: chi viene sa il nuovo orario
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

'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/server';
import { cleanPhone } from '@/lib/booking';
import { dbError, isId, sessionUser, tellPlayer } from '@/lib/bookingServer';
import { getT } from '@/lib/lang';
import type { Key } from '@/lib/i18n';

export type Result = { ok: boolean; error?: string; info?: string };

// il permesso lo controlla il database, sull'utente letto dalla sessione
async function call(fn: string, args: Record<string, unknown>) {
  const user = await sessionUser();
  if (!user) redirect('/login?next=%2Fgestore');
  const r = await createAdminClient().rpc(fn, { p_user: user, ...args });
  if (!r.error) revalidatePath('/', 'layout');
  return r;
}
const bad = async (error: Key): Promise<Result> => ({ ok: false, error: (await getT())(error) });
const refused = async (error: Parameters<typeof dbError>[0]): Promise<Result> => ({ ok: false, error: await dbError(error) });
const saved = async (): Promise<Result> => ({ ok: true, info: (await getT())('Salvato') });
const line = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n).trim();

export async function enterPitch(code: string) {
  const { data, error } = /^[0-9a-f]{32}$/.test(code) ? await call('manager_enter', { p_code: code }) : { data: null, error: { code: 'P0001', message: 'Questo invito non è più valido' } };
  if (error) redirect(`/gestore/entra/${encodeURIComponent(code)}?errore=${encodeURIComponent(await dbError(error))}`);
  redirect(`/gestore/impostazioni?campo=${data}`);
}

export async function addByPhone(input: { court: string; start: string; name: string; phone: string; weeks: number }): Promise<Result> {
  const name = line(input?.name, 40), weeks = Number(input?.weeks);
  if (!isId(input?.court) || Number.isNaN(+new Date(input?.start))) return bad('Scegli un orario');
  if (!name) return bad('Scrivi un nome');
  const phone = input.phone.trim() ? cleanPhone(input.phone) : null;
  if (input.phone.trim() && !phone) return bad('Il numero di telefono non è valido');
  const { data, error } = await call('manager_add', { p_court: input.court, p_start: new Date(input.start).toISOString(), p_name: name, p_phone: phone, p_weeks: Number.isInteger(weeks) ? weeks : 1 });
  if (error) return refused(error);
  const t = await getT();
  return { ok: true, info: weeks > 1 ? t(data < weeks ? 'Segnate {n} settimane su {totale}: le altre erano già occupate o chiuse.' : 'Segnate {n} settimane su {totale}.', { n: data, totale: weeks }) : undefined };
}

export async function decide(booking: string, yes: boolean, all = false): Promise<Result> {
  if (!isId(booking)) return bad('Prenotazione non trovata');
  const { data, error } = await call('manager_decide', { p_booking: booking, p_yes: yes, p_all: all });
  if (error) return refused(error);
  await tellPlayer(data, booking, yes);
  return { ok: true };
}

export async function saveCourt(pitch: string, formData: FormData): Promise<Result> {
  const id = String(formData.get('id') ?? ''), name = line(formData.get('nome'), 30);
  const size = Number(formData.get('giocatori')), price = Number(formData.get('prezzo'));
  if (!isId(pitch) || (id && !isId(id))) return bad('Campo non trovato');
  if (!name) return bad('Scrivi il nome del campo');
  if (!Number.isInteger(price) || price < 0 || price > 1000 || formData.get('prezzo') === '') return bad('Il prezzo va in euro interi');
  if (![10, 14, 16, 22].includes(size)) return bad('Scegli quanti giocatori');
  const { error } = await call('manager_court', { p_pitch: pitch, p_court: id || null, p_name: name, p_size: size, p_price: price, p_active: formData.get('togli') !== '1' });
  return error ? refused(error) : saved();
}

export async function saveHours(pitch: string, formData: FormData): Promise<Result> {
  const time = (k: string) => { const v = String(formData.get(k) ?? ''); return /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/.test(v) ? v : null; };
  const opens = time('apre'), closes = time('chiude'), slot = Number(formData.get('durata'));
  const weekdays = formData.getAll('giorni').map(Number).filter((n) => n >= 1 && n <= 7);
  const rawPhone = String(formData.get('telefono') ?? '').trim(), phone = rawPhone ? cleanPhone(rawPhone) : null;
  if (!isId(pitch) || !opens || !closes || ![60, 75, 90, 120].includes(slot)) return bad('Controlla gli orari');
  if (!weekdays.length) return bad('Scegli almeno un giorno di apertura');
  if (rawPhone && !phone) return bad('Il numero di telefono non è valido');
  const { error } = await call('manager_settings', {
    p_pitch: pitch, p_phone: phone, p_opens: opens, p_closes: closes, p_slot: slot, p_weekdays: weekdays,
    p_auto: formData.get('automatica') === 'on', p_managed: formData.get('attivo') === 'on',
  });
  return error ? refused(error) : saved();
}

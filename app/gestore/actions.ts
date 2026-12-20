'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/server';
import { cleanPhone } from '@/lib/booking';
import { randomUUID } from 'node:crypto';
import { appUrl, dbError, isId, push, sessionUser, tellPlayer } from '@/lib/bookingServer';
import { adminIds } from '@/lib/admin';
import { FEATURES } from '@/lib/booking';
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

// ───────────── Annuncio del campo ─────────────
const text = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n).trim() || null; // a capo ammessi: è una descrizione
const coord = (v: unknown, max: number) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) && Math.abs(n) <= max ? n : null; };
function listing(f: FormData) {
  const lat = coord(f.get('lat'), 90), lng = coord(f.get('lng'), 180);
  return {
    p_name: line(f.get('nome'), 60), p_city: line(f.get('citta'), 40), p_address: line(f.get('indirizzo'), 100) || null,
    p_lat: lat != null && lng != null ? lat : null, p_lng: lat != null && lng != null ? lng : null,
    p_description: text(f.get('descrizione'), 600),
    p_features: f.getAll('servizi').map(String).filter((k) => FEATURES.some(([x]) => x === k)),
  };
}
const checkListing = (l: ReturnType<typeof listing>) =>
  l.p_name.length < 2 ? 'Scrivi il nome del campo' as const : l.p_city.length < 2 ? 'Scrivi la città' as const : null;

/** Iscrive un campo nuovo: resta in attesa finché un amministratore non lo approva. */
export async function submitPitch(formData: FormData): Promise<Result> {
  const l = listing(formData), t = await getT();
  // i campi del centro, uno per riga del modulo (fino a 8, come in Campi e orari)
  const sizes = formData.getAll('giocatori').map(Number), prices = formData.getAll('prezzo');
  const courts = sizes.slice(0, 8).map((size, i) => ({ name: line(formData.getAll('campo')[i], 30) || t('Campo {n}', { n: i + 1 }), size, price: prices[i] === '' ? NaN : Number(prices[i]) }));
  const rawPhone = String(formData.get('telefono') ?? '').trim(), phone = cleanPhone(rawPhone);
  const wrong = checkListing(l);
  if (wrong) return bad(wrong);
  if (!phone) return bad('Il numero di telefono non è valido');
  if (!courts.length) return bad('Aggiungi prima almeno un campo');
  if (courts.some((c) => ![10, 14, 16, 22].includes(c.size))) return bad('Scegli quanti giocatori');
  if (courts.some((c) => !Number.isInteger(c.price) || c.price < 0 || c.price > 1000)) return bad('Il prezzo va in euro interi');
  const { data: pitch, error } = await call('pitch_submit', { ...l, p_phone: phone });
  if (error) return refused(error);
  let court: { error: { message: string } | null } = { error: null };
  for (const c of courts) if (!court.error) court = await call('manager_court', { p_pitch: pitch, p_court: null, p_name: c.name, p_size: c.size, p_price: c.price, p_active: true });
  // prenotabile da subito (si vede solo dopo il controllo), con orari che il gestore cambia da Campi e orari
  const hours = court.error ? court : await call('manager_settings', { p_pitch: pitch, p_phone: phone, p_opens: '17:00', p_closes: '24:00', p_slot: 60, p_weekdays: [1, 2, 3, 4, 5, 6, 7], p_auto: false, p_managed: true });
  if (hours.error) console.error('campi o orari non salvati', hours.error.message); // il campo c'è: il resto si sistema da Campi e orari
  await push((await adminIds()).map((userId) => ({
    userId, kind: 'booking' as const, ref: `campo:${pitch}`,
    msg: (t) => ({ title: t('Nuovo campo da controllare'), body: `${l.p_name}, ${l.p_city}` }), url: `${appUrl()}/admin`,
  })));
  redirect(`/gestore?campo=${pitch}`);
}

export async function saveListing(pitch: string, formData: FormData): Promise<Result> {
  if (!isId(pitch)) return bad('Campo non trovato');
  const l = listing(formData), wrong = checkListing(l);
  if (wrong) return bad(wrong);
  const { error } = await call('pitch_listing', { p_pitch: pitch, ...l });
  return error ? refused(error) : saved();
}

/** Una foto, già rimpicciolita dal telefono. Se il database la rifiuta, il file non resta nel bucket. */
export async function addPhoto(pitch: string, formData: FormData): Promise<Result> {
  const file = formData.get('foto');
  if (!isId(pitch)) return bad('Campo non trovato');
  if (!(file instanceof File) || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2_000_000) return bad('Questa foto non va bene: prova con un\'altra');
  const user = await sessionUser();
  if (!user) redirect('/login?next=%2Fgestore');
  const db = createAdminClient();
  const check = await db.rpc('manager_check', { p_user: user, p_pitch: pitch });
  if (check.error) return refused(check.error);
  const path = `${pitch}/${randomUUID()}.${file.type.split('/')[1].replace('jpeg', 'jpg')}`;
  const up = await db.storage.from('campi').upload(path, file, { contentType: file.type });
  if (up.error) { console.error('foto non caricata', up.error.message); return bad('Qualcosa è andato storto. Riprova.'); }
  const { error } = await call('pitch_photo', { p_pitch: pitch, p_path: path, p_add: true });
  if (error) { await db.storage.from('campi').remove([path]); return refused(error); }
  return { ok: true };
}

export async function removePhoto(pitch: string, path: string): Promise<Result> {
  if (!isId(pitch) || typeof path !== 'string') return bad('Foto non trovata');
  const { error } = await call('pitch_photo', { p_pitch: pitch, p_path: path, p_add: false });
  if (error) return refused(error);
  await createAdminClient().storage.from('campi').remove([path]);
  return { ok: true };
}

// ───────────── Tornei ─────────────
const date = (v: unknown) => { const s = String(v ?? ''); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+new Date(s)) ? s : null; };

export async function saveTournament(pitch: string, id: string | null, formData: FormData): Promise<Result> {
  const name = line(formData.get('nome'), 60), starts = date(formData.get('inizio')), ends = date(formData.get('fine')) ?? starts;
  const signup = date(formData.get('iscrizioni')) ?? starts;
  const size = Number(formData.get('giocatori')), max = Number(formData.get('squadre')), fee = Number(formData.get('quota') || 0);
  if (!isId(pitch) || (id && !isId(id))) return bad('Torneo non trovato');
  if (name.length < 3) return bad('Scrivi il nome del torneo');
  if (!starts) return bad('Scegli quando inizia');
  if (![5, 6, 7, 8, 11].includes(size)) return bad('Scegli quanti giocatori');
  if (!Number.isInteger(max) || max < 2 || max > 64) return bad('Le squadre vanno da 2 a 64');
  if (!Number.isInteger(fee) || fee < 0 || fee > 2000) return bad('La quota va in euro interi');
  const { data, error } = await call('tournament_save', {
    p_pitch: pitch, p_id: id, p_name: name, p_starts: starts, p_ends: ends, p_signup: signup, p_team_size: size, p_max: max, p_fee: fee,
    p_prize: line(formData.get('premi'), 120) || null, p_description: text(formData.get('descrizione'), 600), p_cancelled: formData.get('annulla') === '1',
  });
  if (error) return refused(error);
  if (!id) redirect(`/tornei/${data}`);
  return saved();
}

export async function removeTeam(team: string): Promise<Result> {
  if (!isId(team)) return bad('Squadra non trovata');
  const { error } = await call('tournament_leave', { p_team: team });
  return error ? refused(error) : { ok: true };
}

'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/server';
import { cleanPhone } from '@/lib/booking';
import { randomInt, randomUUID } from 'node:crypto';
import { appUrl, dbError, getTournament, isId, push, sessionUser, tellPlayer } from '@/lib/bookingServer';
import { fmtKickoff, romeToISO } from '@/lib/format';
import { groupSeeds, matchNews, schedule, type TMatch } from '@/lib/tournament';
import { adminIds } from '@/lib/admin';
import { FEATURES } from '@/lib/booking';
import { getT } from '@/lib/lang';
import type { Key, T } from '@/lib/i18n';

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
  const format = String(formData.get('formula') ?? 'eliminazione'), groups = Number(formData.get('gironi') || 2), advance = Number(formData.get('passano') || 2);
  if (!['eliminazione', 'campionato', 'gironi'].includes(format)) return bad('Scegli la formula');
  if (!Number.isInteger(groups) || groups < 2 || groups > 8 || !Number.isInteger(advance) || advance < 1 || advance > 4) return bad('Controlla i gironi');
  const { data, error } = await call('tournament_save', {
    p_pitch: pitch, p_id: id, p_name: name, p_starts: starts, p_ends: ends, p_signup: signup, p_team_size: size, p_max: max, p_fee: fee,
    p_prize: line(formData.get('premi'), 120) || null, p_description: text(formData.get('descrizione'), 600), p_cancelled: formData.get('annulla') === '1',
    p_format: format, p_groups: groups, p_advance: advance, p_two_legs: formData.get('ritorno') === '1',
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

/** Avvisa i capitani: calendario pronto (before = null), o partite fissate, spostate, con l'avversario appena deciso. */
async function tellTeams(id: string, user: string, before: TMatch[] | null) {
  const [x, { data: caps }] = await Promise.all([getTournament(id, user), createAdminClient().from('tournament_teams').select('id, captain').eq('tournament_id', id)]);
  if (!x) return;
  const captain = new Map((caps ?? []).map((c) => [c.id as string, c.captain as string]));
  const name = new Map(x.teams.map((s) => [s.id, s.name]));
  const url = `${appUrl()}/tornei/${id}`;
  if (!before) {
    const at = Date.now(); // un sorteggio rifatto è un avviso nuovo
    return push([...captain.values()].map((userId) => ({ userId, kind: 'booking' as const, ref: `torneo:${id}:calendario:${at}`, url,
      msg: (t) => ({ title: t('Il calendario è pronto'), body: t('{torneo}: guarda quando giochi', { torneo: x.name }) }) })));
  }
  const title = { fissata: 'Partita fissata', spostata: 'Partita spostata', avversario: 'Prossima partita' } as const;
  await push(matchNews(before, x.matches).flatMap(({ match: m, what }) => [m.home!, m.away!].flatMap((team) => {
    const userId = captain.get(team);
    return userId ? [{ userId, kind: 'booking' as const, ref: `torneo:${m.id}:${m.home}:${m.away}:${m.starts_at}`, url,
      msg: (t: T) => ({ title: t(title[what]),
        body: [`${x.name}: ${name.get(m.home!)} – ${name.get(m.away!)}`, m.starts_at && fmtKickoff(m.starts_at, t.lang)].filter(Boolean).join(', ') }) }] : [];
  })));
}

/** Sorteggio e calendario di tutte le partite, con la formula scelta. */
export async function drawTournament(id: string): Promise<Result> {
  const user = await sessionUser();
  if (!user) redirect('/login?next=%2Fgestore');
  const x = isId(id) ? await getTournament(id, user) : null;
  if (!x?.manager) return bad('Torneo non trovato');
  const teams = x.teams.map((s) => s.id);
  for (let i = teams.length - 1; i > 0; i--) { const j = randomInt(i + 1); [teams[i], teams[j]] = [teams[j], teams[i]]; }
  const r = schedule(x, teams);
  if ('error' in r) return bad(r.error);
  const { error } = await call('tournament_draw', { p_id: id, p_matches: r.matches });
  if (error) return refused(error);
  await tellTeams(id, user, null);
  return { ok: true };
}

export async function clearTournament(id: string): Promise<Result> {
  if (!isId(id)) return bad('Torneo non trovato');
  const { error } = await call('tournament_clear', { p_id: id });
  return error ? refused(error) : { ok: true };
}

/** Finiti i gironi, chi passa va nel tabellone. */
export async function seedTournament(id: string): Promise<Result> {
  const user = await sessionUser();
  if (!user) redirect('/login?next=%2Fgestore');
  const x = isId(id) ? await getTournament(id, user) : null;
  if (!x?.manager) return bad('Torneo non trovato');
  const seeds = groupSeeds(x.teams, x.matches, x.advance);
  if (!seeds) return bad('Mancano risultati nei gironi');
  const { error } = await call('tournament_seed', { p_id: id, p_seeds: seeds });
  if (error) return refused(error);
  await tellTeams(id, user, x.matches);
  return { ok: true };
}

/** Giorno, ora e risultato di una partita del torneo. Vuoti = non ancora deciso o non ancora giocata. */
export async function saveTournamentMatch(match: string, formData: FormData): Promise<Result> {
  if (!isId(match)) return bad('Partita non trovata');
  const goals = (k: string) => { const v = String(formData.get(k) ?? '').trim(); return v === '' ? null : Number(v); };
  const [h, a, ph, pa] = ['casa', 'fuori', 'rigori_casa', 'rigori_fuori'].map(goals);
  if ([h, a, ph, pa].some((v) => v != null && (!Number.isInteger(v) || v < 0 || v > 99))) return bad('I gol vanno da 0 a 99');
  const when = String(formData.get('quando') ?? '');
  if (when && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) return bad('Scegli giorno e ora');
  const at = when ? romeToISO(when) : null;
  const user = await sessionUser();
  if (!user) redirect('/login?next=%2Fgestore');
  const { data: row } = await createAdminClient().from('tournament_matches').select('tournament_id').eq('id', match).maybeSingle();
  const before = row ? (await getTournament(row.tournament_id, user))?.matches ?? null : null;
  const { error } = await call('tournament_match_save', { p_match: match, p_at: at, p_home: h, p_away: a, p_home_pens: ph, p_away_pens: pa });
  if (error) return refused(error);
  if (row && before) await tellTeams(row.tournament_id, user, before);
  return saved();
}

// ───────────── Calendario: chiusure e prezzi ─────────────
const hhmm = (v: unknown) => { const x = String(v ?? ''); return /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/.test(x) ? x : null; };
const rome = (iso: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
};
const plusMinute = (t: string) => { const [h, m] = t.split(':').map(Number), n = h * 60 + m + 1; return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
async function rule(pitch: string, a: { court: string | null; kind: 'chiuso' | 'aperto' | 'prezzo'; price: number | null; from: string; to: string; weekdays: number[] | null; timeFrom: string | null; timeTo: string | null }) {
  return call('manager_rule', { p_pitch: pitch, p_court: a.court, p_kind: a.kind, p_price: a.price, p_from: a.from, p_to: a.to, p_weekdays: a.weekdays, p_time_from: a.timeFrom, p_time_to: a.timeTo });
}

/** Un orario solo: chiudi, riapri o cambia il prezzo. */
export async function slotAction(pitch: string, input: { court: string; start: string; kind: 'chiuso' | 'aperto' | 'prezzo'; price?: number }): Promise<Result> {
  if (!isId(pitch) || !isId(input?.court) || Number.isNaN(+new Date(input?.start)) || !['chiuso', 'aperto', 'prezzo'].includes(input?.kind)) return bad('Scegli un orario');
  const price = input.kind === 'prezzo' ? Number(input.price) : null;
  if (price != null && (!Number.isInteger(price) || price < 0 || price > 1000)) return bad('Il prezzo va in euro interi');
  const { day, time } = rome(input.start);
  const { error } = await rule(pitch, { court: input.court, kind: input.kind, price, from: day, to: day, weekdays: null, timeFrom: time, timeTo: plusMinute(time) });
  return error ? refused(error) : { ok: true };
}

/** Un giorno intero, per tutti i campi: chiudi o riapri. */
export async function dayAction(pitch: string, day: string, kind: 'chiuso' | 'aperto'): Promise<Result> {
  if (!isId(pitch) || !date(day) || !['chiuso', 'aperto'].includes(kind)) return bad('Scegli un giorno');
  const { error } = await rule(pitch, { court: null, kind, price: null, from: day, to: day, weekdays: null, timeFrom: null, timeTo: null });
  return error ? refused(error) : { ok: true };
}

/** Regola su più giorni: per esempio "ogni sabato di gennaio dalle 18 alle 21, 80 €", o "chiuso dal 10 al 20 agosto". */
export async function saveRule(pitch: string, formData: FormData): Promise<Result> {
  const kind = String(formData.get('tipo')), court = String(formData.get('campo') ?? '');
  const from = date(formData.get('dal')), to = date(formData.get('al')) ?? from;
  const weekdays = formData.getAll('giorni').map(Number).filter((n) => n >= 1 && n <= 7);
  const allDay = formData.get('orario') !== 'fasce', timeFrom = allDay ? null : hhmm(formData.get('dalle')), timeTo = allDay ? null : hhmm(formData.get('alle'));
  const price = kind === 'prezzo' ? Number(formData.get('prezzo')) : null;
  if (!isId(pitch) || !['chiuso', 'prezzo'].includes(kind) || (court && !isId(court))) return bad('Controlla i dati');
  if (!from || !to) return bad('Scegli le date');
  if (!allDay && (!timeFrom || !timeTo)) return bad('Controlla gli orari');
  if (price != null && (!Number.isInteger(price) || price < 0 || price > 1000 || formData.get('prezzo') === '')) return bad('Il prezzo va in euro interi');
  const { error } = await rule(pitch, { court: court || null, kind: kind as 'chiuso' | 'prezzo', price, from, to, weekdays: weekdays.length && weekdays.length < 7 ? weekdays : null, timeFrom, timeTo });
  return error ? refused(error) : saved();
}

export async function deleteRule(id: string): Promise<Result> {
  if (!isId(id)) return bad('Regola non trovata');
  const { error } = await call('manager_rule_delete', { p_rule: id });
  return error ? refused(error) : { ok: true };
}

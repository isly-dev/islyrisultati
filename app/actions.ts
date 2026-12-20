'use server';

import { styleOf } from '@/lib/style';
import { romeToISO } from '@/lib/format';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { getGroupData } from '@/lib/group';
import { langOf, type Lang } from '@/lib/i18n';
import { getT } from '@/lib/lang';
import { isLocked, largestPowerOfTwo, standingsUpTo } from '@/lib/engine';
import { scoped, type GroupScope } from '@/lib/groupMatches';

async function authed() {
  const supabase = await createClient();
  // solo la firma del token, come il middleware: niente chiamata ad Auth (con chiavi asimmetriche)
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect('/login');
  return { supabase, user: { id: data.claims.sub } };
}

const msg = async (e: { message?: string } | null) => {
  const t = await getT();
  return t.any(e?.message?.replace(/^.*?: /, '') ?? t('Errore'));
};

// ───────────── Gruppi ─────────────

/** Competizioni scelte nel modulo (caselle "competition") e filtro squadre, controllati sul database. */
async function pickedCompetitions(supabase: Awaited<ReturnType<typeof createClient>>, formData: FormData) {
  const t = await getT();
  const codes = [...new Set(formData.getAll('competition').map(String))].slice(0, 12);
  const only = String(formData.get('only_teams_of') ?? '') || null;
  const { data } = await supabase.from('competitions').select('code, kind, current_season').in('code', codes).eq('enabled', true);
  const comps = codes.map((c) => data?.find((x) => x.code === c)).filter((c): c is NonNullable<typeof c> => !!c);
  if (!comps.length) return { error: t('Scegli almeno una competizione') } as const;
  if (comps.length > 1 && comps.some((c) => c.kind === 'tournament')) return { error: t('Mondiali ed Europei si giocano da soli') } as const;
  // una lega con una sola competizione e il filtro sul suo stesso campionato: il filtro non serve
  const onlyTeamsOf = only && !(comps.length === 1 && comps[0].code === only) ? only : null;
  return { comps, onlyTeamsOf } as const;
}

export async function createGroup(formData: FormData) {
  const { supabase, user } = await authed();
  const name = String(formData.get('name') ?? '').trim();
  if (name.length < 2) return;
  const p = await pickedCompetitions(supabase, formData);
  if ('error' in p) redirect(`/nuovo?errore=${encodeURIComponent(p.error!)}`);
  const { data, error } = await supabase
    .from('groups')
    .insert({
      name, owner_id: user.id, competition: p.comps[0].code, competitions: p.comps.map((c) => c.code),
      only_teams_of: p.onlyTeamsOf, season: p.comps[0].current_season,
    })
    .select('id')
    .single();
  if (error) redirect(`/nuovo?errore=${encodeURIComponent(await msg(error))}`);
  revalidatePath('/'); // l'elenco delle leghe può essere già in memoria sul telefono
  redirect(`/g/${data.id}`);
}

export async function updateCompetitions(groupId: string, formData: FormData) {
  const { supabase } = await authed();
  const p = await pickedCompetitions(supabase, formData);
  if ('error' in p) redirect(`/g/${groupId}/gruppo?errore=${encodeURIComponent(p.error!)}`);
  const { error } = await supabase.from('groups')
    .update({ competition: p.comps[0].code, competitions: p.comps.map((c) => c.code), only_teams_of: p.onlyTeamsOf })
    .eq('id', groupId);
  if (error) redirect(`/g/${groupId}/gruppo?errore=${encodeURIComponent(await msg(error))}`);
  revalidatePath(`/g/${groupId}`, 'layout');
  redirect(`/g/${groupId}/gruppo?ok=competizioni`);
}

/** Solo il proprietario (RLS): via la lega con pronostici, domande e membri. */
export async function deleteGroup(groupId: string, formData: FormData) {
  const { supabase } = await authed();
  const t = await getT();
  if (String(formData.get('conferma') ?? '').trim().toUpperCase() !== t('ELIMINA')) {
    redirect(`/g/${groupId}/gruppo?errore=${encodeURIComponent(t('Scrivi ELIMINA per confermare'))}`);
  }
  const { data, error } = await supabase.from('groups').delete().eq('id', groupId).select('id');
  if (error || !data?.length) redirect(`/g/${groupId}/gruppo?errore=${encodeURIComponent(error ? await msg(error) : t('Solo chi ha creato la lega può eliminarla'))}`);
  revalidatePath('/', 'layout');
  redirect('/');
}

export async function joinGroup(formData: FormData) {
  const { supabase } = await authed();
  const code = String(formData.get('code') ?? '').trim();
  const { data, error } = await supabase.rpc('join_group', { code });
  if (error) redirect(`/?errore=${encodeURIComponent(await msg(error))}`);
  revalidatePath('/');
  redirect(`/g/${data}`);
}

export async function leaveGroup(groupId: string) {
  const { supabase, user } = await authed();
  await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', user.id);
  revalidatePath('/', 'layout');
  redirect('/');
}

export async function removeMember(groupId: string, userId: string) {
  const { supabase } = await authed();
  await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', userId);
  revalidatePath(`/g/${groupId}`, 'layout');
}

// ───────────── Notifiche push ─────────────

export async function savePushSubscription(sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }) {
  const { user } = await authed();
  const endpoint = String(sub?.endpoint ?? '');
  const p256dh = String(sub?.keys?.p256dh ?? '');
  const auth = String(sub?.keys?.auth ?? '');
  if (!endpoint.startsWith('https://') || !p256dh || !auth || endpoint.length > 1000) return { ok: false, error: (await getT())('Iscrizione non valida') };
  // stesso telefono passato a un altro account: l'iscrizione segue l'ultimo utente
  const { error } = await createAdminClient().from('push_subscriptions')
    .upsert({ endpoint, user_id: user.id, p256dh, auth, platform: 'web' }, { onConflict: 'endpoint' });
  await rememberLang(user.id, (await getT()).lang);
  return error ? { ok: false, error: await msg(error) } : { ok: true };
}

/** App nativa: al posto dell'iscrizione web c'è il token di Firebase. */
export async function saveNativePush(token: string, platform: string) {
  const { user } = await authed();
  if (!/^[\w:-]{20,1000}$/.test(String(token)) || (platform !== 'android' && platform !== 'ios')) return { ok: false, error: (await getT())('Iscrizione non valida') };
  const { error } = await createAdminClient().from('push_subscriptions')
    .upsert({ endpoint: token, user_id: user.id, p256dh: null, auth: null, platform }, { onConflict: 'endpoint' });
  await rememberLang(user.id, (await getT()).lang);
  return error ? { ok: false, error: await msg(error) } : { ok: true };
}

export async function removePushSubscription(endpoint: string) {
  const { user } = await authed();
  await createAdminClient().from('push_subscriptions').delete().eq('endpoint', endpoint).eq('user_id', user.id);
}

export async function savePushPrefs(prefs: Record<string, unknown>) {
  const { supabase, user } = await authed();
  const clean = Object.fromEntries((['reminders', 'results', 'round', 'bonus'] as const).map((k) => [k, prefs?.[k] !== false]));
  await supabase.from('profiles').update({ push_prefs: { ...clean, lang: (await getT()).lang } }).eq('id', user.id);
  revalidatePath('/impostazioni');
}

/** Notifiche ed email partono dal server, che il cookie non ce l'ha: la lingua sta insieme alle preferenze. */
async function rememberLang(userId: string, lang: Lang) {
  const db = createAdminClient();
  const { data } = await db.from('profiles').select('push_prefs').eq('id', userId).maybeSingle();
  const prefs = data?.push_prefs as { lang?: Lang } | null;
  if (data && prefs?.lang !== lang) await db.from('profiles').update({ push_prefs: { ...prefs, lang } }).eq('id', userId);
}

/** Anche per chi non è entrato: chi riceve un invito può cambiare lingua. */
export async function setLang(formData: FormData) {
  const lang = langOf(String(formData.get('lingua')), null);
  (await cookies()).set('lingua', lang, { path: '/', maxAge: 60 * 60 * 24 * 400, sameSite: 'lax' });
  const { data } = await (await createClient()).auth.getClaims();
  if (data?.claims) await rememberLang(data.claims.sub, lang);
  revalidatePath('/', 'layout');
}

/** Lo stile è una preferenza del dispositivo: basta un cookie, niente database. */
export async function setStyle(formData: FormData) {
  (await cookies()).set('stile', styleOf(String(formData.get('stile'))), { path: '/', maxAge: 60 * 60 * 24 * 400, sameSite: 'lax' });
  revalidatePath('/', 'layout');
}

export async function updateReminders(formData: FormData) {
  const { supabase, user } = await authed();
  await supabase.from('profiles').update({ email_reminders: formData.get('on') === 'on' }).eq('id', user.id);
  revalidatePath('/impostazioni');
}

export async function updateUsername(formData: FormData) {
  const { supabase, user } = await authed();
  const username = String(formData.get('username') ?? '').trim().slice(0, 24);
  if (username.length >= 2) await supabase.from('profiles').update({ username }).eq('id', user.id);
  revalidatePath('/', 'layout');
}

// ───────────── Pronostici ─────────────

export type PredictionInput = { matchId: number; home: number | null; away: number | null };

/** Un pronostico solo, dalla pagina iniziale. Partita iniziata, lega e turno li controlla il database; il Jolly resta dov'è. */
export async function savePrediction(groupId: string, matchId: number, home: number, away: number) {
  const { supabase, user } = await authed();
  const { error } = await supabase.from('predictions')
    .upsert({ group_id: groupId, user_id: user.id, match_id: matchId, matchday: 0, home, away }); // matchday: lo mette il trigger
  if (error) return { ok: false, error: await msg(error) };
  revalidatePath('/');
  revalidatePath(`/g/${groupId}`, 'layout');
  return { ok: true };
}

/**
 * Solo le partite inviate che sono della lega (competizioni, stagione, filtro squadre), col turno come lo conta
 * la lega: settimana nelle leghe settimanali, come predictions.matchday. Vuoto se non sei della lega (RLS).
 */
async function sentMatches(supabase: Awaited<ReturnType<typeof createClient>>, groupId: string, ids: number[]) {
  const { data: g, error } = await supabase.from('groups').select('competitions, season, weekly, only_teams_of').eq('id', groupId).maybeSingle();
  if (error) throw error;
  if (!g || !ids.length) return new Map<number, { id: number; kickoff: string; matchday: number }>();
  const [rows, ref] = await Promise.all([
    supabase.from('matches').select('id, kickoff, matchday, round_name, competition, home_team_id, away_team_id')
      .in('id', ids).in('competition', g.competitions).eq('season', g.season),
    g.only_teams_of ? supabase.from('competitions').select('team_ids').eq('code', g.only_teams_of).maybeSingle() : null,
  ]);
  if (rows.error) throw rows.error;
  const teams = new Set((ref?.data?.team_ids as number[] | null) ?? []);
  return new Map(scoped(rows.data as (Parameters<typeof scoped>[0][number] & { id: number })[], g as GroupScope, teams).map((m) => [m.id, m]));
}

export async function savePredictions(groupId: string, entries: PredictionInput[], jokerMatchId: number | null) {
  const { supabase, user } = await authed();
  // il trigger guard_prediction blocca comunque le partite iniziate: qui si scartano prima, senza errore
  const byId = await sentMatches(supabase, groupId, entries.map((e) => Number(e.matchId)).filter(Number.isInteger));

  const open = entries.filter((e) => {
    const m = byId.get(e.matchId);
    return m && !isLocked(m) && e.home != null && e.away != null && e.home >= 0 && e.away >= 0 && e.home <= 20 && e.away <= 20;
  });
  // caselle svuotate = pronostico tolto
  const cleared = entries.filter((e) => {
    const m = byId.get(e.matchId);
    return m && !isLocked(m) && (e.home == null || e.away == null);
  }).map((e) => e.matchId);
  if (cleared.length) {
    const { error } = await supabase.from('predictions').delete()
      .eq('group_id', groupId).eq('user_id', user.id).in('match_id', cleared);
    if (error) return { ok: false, error: await msg(error) };
  }
  if (!open.length) {
    revalidatePath('/');
    revalidatePath(`/g/${groupId}`, 'layout');
    return { ok: true, saved: 0 };
  }

  const jokerOk = jokerMatchId != null && open.some((e) => e.matchId === jokerMatchId);
  if (jokerOk) {
    // se il Jolly attuale è su una partita già iniziata non si può spostare
    const md = byId.get(jokerMatchId!)!.matchday;
    const { data: current } = await supabase
      .from('predictions').select('match_id, matches(kickoff)')
      .eq('group_id', groupId).eq('user_id', user.id).eq('matchday', md).eq('is_joker', true).maybeSingle();
    if (current && current.match_id !== jokerMatchId) {
      const cm = current.matches as unknown as { kickoff: string } | null;
      if (cm && isLocked(cm)) return { ok: false, error: (await getT())('Il Jolly è già su una partita iniziata') };
      const { error } = await supabase.from('predictions').update({ is_joker: false })
        .eq('group_id', groupId).eq('user_id', user.id).eq('match_id', current.match_id);
      if (error) return { ok: false, error: await msg(error) };
    }
  }

  const rows = open.map((e) => ({
    group_id: groupId,
    user_id: user.id,
    match_id: e.matchId,
    matchday: byId.get(e.matchId)!.matchday, // sovrascritto dal trigger
    home: e.home!,
    away: e.away!,
    is_joker: jokerOk && e.matchId === jokerMatchId,
  }));
  // prima togli il Jolly, poi mettilo, per non violare l'indice "un Jolly per giornata"
  const sorted = [...rows].sort((a, b) => Number(a.is_joker) - Number(b.is_joker));
  const { error } = await supabase.from('predictions').upsert(sorted.filter((r) => !r.is_joker));
  if (error) return { ok: false, error: await msg(error) };
  const j = sorted.filter((r) => r.is_joker);
  if (j.length) {
    const r2 = await supabase.from('predictions').upsert(j);
    if (r2.error) return { ok: false, error: await msg(r2.error) };
  }
  revalidatePath('/');
  revalidatePath(`/g/${groupId}`, 'layout');
  return { ok: true, saved: rows.length };
}

// ───────────── Admin ─────────────

export async function updateRules(groupId: string, formData: FormData) {
  const { supabase } = await authed();
  const n = (k: string, min: number, max: number, d: number) => {
    const v = Number(formData.get(k));
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;
  };
  const rules = {
    exact: n('exact', 0, 20, 4),
    diff: n('diff', 0, 20, 3),
    tendency: n('tendency', 0, 20, 2),
    joker: formData.get('joker') === 'on',
    contrarian: n('contrarian', 0, 10, 1),
    contrarianThreshold: n('contrarianThreshold', 5, 50, 25) / 100,
  };
  const name = String(formData.get('name') ?? '').trim();
  await supabase.from('groups').update({ rules, ...(name.length >= 2 ? { name } : {}) }).eq('id', groupId);
  revalidatePath(`/g/${groupId}`, 'layout');
}

export async function startH2H(groupId: string, formData: FormData) {
  const { supabase } = await authed();
  const { members } = await getGroupData(groupId);
  const start = Number(formData.get('start'));
  const players = members.map((m) => m.userId).sort(() => Math.random() - 0.5);
  await supabase.from('groups').update({ h2h_start_matchday: start, h2h_players: players }).eq('id', groupId);
  revalidatePath(`/g/${groupId}`, 'layout');
}

export async function startCup(groupId: string, formData: FormData) {
  const { supabase } = await authed();
  const { members, engine } = await getGroupData(groupId);
  const start = Number(formData.get('start'));
  const wanted = Number(formData.get('size'));
  const size = Math.min(largestPowerOfTwo(members.length), largestPowerOfTwo(wanted));
  if (size < 2) return;
  // teste di serie = classifica alla giornata prima dell'inizio coppa
  const seeded = standingsUpTo(members.map((m) => m.userId), engine.stats, start - 1)
    .slice(0, size)
    .map((s) => s.userId);
  await supabase.from('groups').update({ cup_start_matchday: start, cup_players: seeded }).eq('id', groupId);
  revalidatePath(`/g/${groupId}`, 'layout');
}

export async function resetCompetition(groupId: string, which: 'h2h' | 'cup') {
  const { supabase } = await authed();
  const patch = which === 'h2h'
    ? { h2h_start_matchday: null, h2h_players: null }
    : { cup_start_matchday: null, cup_players: null };
  await supabase.from('groups').update(patch).eq('id', groupId);
  revalidatePath(`/g/${groupId}`, 'layout');
}

// ───────────── Domande bonus ─────────────

export async function createBonusQuestion(groupId: string, formData: FormData) {
  const { supabase } = await authed();
  const question = String(formData.get('question') ?? '').trim();
  const points = Number(formData.get('points') ?? 5);
  const deadline = String(formData.get('deadline') ?? '');
  if (!question || !deadline) return;
  await supabase.from('bonus_questions').insert({
    group_id: groupId, question, points, deadline: romeToISO(deadline),
  });
  revalidatePath(`/g/${groupId}`, 'layout');
}

export async function setBonusCorrect(groupId: string, questionId: string, formData: FormData) {
  const { supabase } = await authed();
  const correct = String(formData.get('correct') ?? '').trim();
  await supabase.from('bonus_questions').update({ correct_answer: correct || null }).eq('id', questionId);
  revalidatePath(`/g/${groupId}`, 'layout');
}

export async function deleteBonusQuestion(groupId: string, questionId: string) {
  const { supabase } = await authed();
  await supabase.from('bonus_questions').delete().eq('id', questionId);
  revalidatePath(`/g/${groupId}`, 'layout');
}

export async function answerBonus(groupId: string, questionId: string, formData: FormData) {
  const { supabase, user } = await authed();
  const answer = String(formData.get('answer') ?? '').trim().slice(0, 80);
  if (!answer) return;
  await supabase.from('bonus_answers').upsert({ question_id: questionId, user_id: user.id, answer });
  revalidatePath(`/g/${groupId}`, 'layout');
}

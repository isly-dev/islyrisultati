'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/server';
import { cleanPhone } from '@/lib/booking';
import { appUrl, dbError, isId, push, sessionUser } from '@/lib/bookingServer';
import { getT } from '@/lib/lang';

export type Result = { ok: boolean; error?: string };
const line = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n).trim();

/** Iscrive la squadra di chi è entrato; il gestore lo sa subito. */
export async function joinTournament(id: string, formData: FormData): Promise<Result> {
  const t = await getT();
  const user = await sessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/tornei/${id}`)}`);
  const team = line(formData.get('squadra'), 40), name = line(formData.get('capitano'), 40), phone = cleanPhone(String(formData.get('telefono') ?? ''));
  if (!isId(id)) return { ok: false, error: t('Torneo non trovato') };
  if (team.length < 2) return { ok: false, error: t('Scrivi il nome della squadra') };
  if (!name) return { ok: false, error: t('Scrivi un nome') };
  if (!phone) return { ok: false, error: t('Il numero di telefono non è valido') };
  const { data, error } = await createAdminClient().rpc('tournament_join', { p_user: user, p_id: id, p_team: team, p_name: name, p_phone: phone });
  if (error) return { ok: false, error: await dbError(error) };
  await push((data as string[]).map((userId) => ({
    userId, kind: 'booking' as const, ref: `torneo:${id}:${team}`,
    msg: (t) => ({ title: t('Nuova squadra iscritta'), body: `${team}, ${name}` }), url: `${appUrl()}/tornei/${id}`,
  })));
  revalidatePath(`/tornei/${id}`);
  return { ok: true };
}

/** Il capitano ritira la sua squadra, o il gestore ne toglie una. */
export async function leaveTournament(id: string, team: string): Promise<Result> {
  const user = await sessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/tornei/${id}`)}`);
  if (!isId(team)) return { ok: false, error: (await getT())('Squadra non trovata') };
  const { error } = await createAdminClient().rpc('tournament_leave', { p_user: user, p_team: team });
  if (error) return { ok: false, error: await dbError(error) };
  revalidatePath(`/tornei/${id}`);
  return { ok: true };
}

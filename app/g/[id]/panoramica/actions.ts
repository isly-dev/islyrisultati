'use server';

import { revalidatePath } from 'next/cache';
import { fate, inPlay } from '@/lib/alive';
import { getGroupData } from '@/lib/group';
import { createAdminClient } from '@/lib/supabase/server';

/** Gufa uno ancora in piedi. Le regole si controllano qui, sul punteggio di adesso: la tabella accetta solo il server. */
export async function jinx(groupId: string, matchId: number, targetId: string): Promise<{ ok: boolean; error?: string }> {
  const d = await getGroupData(groupId); // controlla anche che tu sia della lega
  const m = d.matches.find((x) => x.id === matchId);
  if (!m || !inPlay(m)) return { ok: false, error: 'La partita non è in corso' };
  const of = (u: string) => fate(m, d.predictions.find((p) => p.match_id === matchId && p.user_id === u));
  const mine = of(d.me.userId);
  if (mine === 'alive') return { ok: false, error: 'Sei ancora in piedi: pensa a te' };
  if (targetId === d.me.userId || !d.memberById.has(targetId) || of(targetId) !== 'alive') return { ok: false, error: 'È già fuori: scegline un altro' };
  const { error } = await createAdminClient().from('jinxes').insert({ group_id: groupId, match_id: matchId, user_id: d.me.userId, target_id: targetId });
  if (error) {
    if (error.code === '23505') return { ok: false, error: 'Hai già usato il tuo gufo in questa partita' };
    console.error('gufo non salvato', error.message);
    return { ok: false, error: 'Qualcosa è andato storto. Riprova.' };
  }
  revalidatePath(`/g/${groupId}/panoramica`, 'layout');
  return { ok: true };
}

'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/server';
import { isAdmin } from '@/lib/admin';
import { appUrl, dbError, isId, push } from '@/lib/bookingServer';
import { getT } from '@/lib/lang';

/** Approva o rifiuta un campo iscritto; chi lo gestisce riceve la notifica. */
export async function review(pitch: string, ok: boolean, note: string): Promise<{ ok: boolean; error?: string }> {
  if (!(await isAdmin()) || !isId(pitch)) return { ok: false, error: (await getT())('Solo chi amministra può farlo') };
  const why = String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || null;
  const { data, error } = await createAdminClient().rpc('pitch_review', { p_pitch: pitch, p_ok: ok, p_note: why });
  if (error) return { ok: false, error: await dbError(error) };
  await push((data as string[]).map((userId) => ({
    userId, kind: 'booking' as const, ref: `campo:${pitch}:${ok ? 'si' : 'no'}`,
    msg: (t) => (ok ? { title: t('Il tuo campo è online'), body: t('Chi gioca ora lo trova e lo prenota.') }
      : { title: t('Il tuo campo non è stato approvato'), body: why ?? t('Apri l\'app per sapere cosa correggere.') }),
    url: `${appUrl()}/gestore?campo=${pitch}`,
  })));
  revalidatePath('/admin');
  return { ok: true };
}

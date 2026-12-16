import 'server-only';
import { createClient } from '@/lib/supabase/server';

export type Jinx = { match_id: number; user_id: string; target_id: string };

/** I gufi della lega per queste partite. Senza la tabella (migrazione 0013) il resto funziona lo stesso. */
export async function getJinxes(groupId: string, matchIds: number[]): Promise<Jinx[]> {
  if (!matchIds.length) return [];
  const { data, error } = await (await createClient()).from('jinxes').select('match_id, user_id, target_id').eq('group_id', groupId).in('match_id', matchIds);
  if (error) { console.error('gufi non letti', error.message); return []; }
  return data as Jinx[];
}

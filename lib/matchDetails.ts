import 'server-only';
import type { Competition } from '@/lib/competitions';
import { espnIdOf, moments, type EspnEvent, type Ours, type Summary } from '@/lib/espn';

const ESPN = process.env.ESPN_URL ?? 'https://site.api.espn.com/apis/site/v2/sports/soccer';

/** La risposta vale per tutti: cento persone sulla stessa partita sono una sola chiamata a ESPN. */
async function get<T>(path: string, seconds: number) {
  const res = await fetch(`${ESPN}/${path}`, { next: { revalidate: seconds }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`ESPN ${path} ${res.status}`);
  return (await res.json()) as T;
}

/** null: ESPN non ha questa partita. */
export async function matchDetails(m: Ours & { status: string }, comp: Competition) {
  const day = new Date(m.kickoff).toISOString().slice(0, 10).replace(/-/g, '');
  const event = comp.source === 'espn' ? String(m.id)
    : espnIdOf(m, (await get<{ events?: EspnEvent[] }>(`${comp.espn}/scoreboard?dates=${day}`, 3600)).events ?? []);
  if (!event) return null;
  return moments(await get<Summary>(`${comp.espn}/summary?event=${event}`, m.status === 'FINISHED' ? 3600 : 30));
}

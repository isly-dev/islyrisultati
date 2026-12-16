import { NextResponse } from 'next/server';
import { competitionOf } from '@/lib/competitions';
import { matchDetails } from '@/lib/matchDetails';
import { MATCH_COLS } from '@/lib/groupMatches';
import { createClient } from '@/lib/supabase/server';

/** Gol, rigori e cartellini di una partita. Chi non è entrato viene fermato dal middleware. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'partita sconosciuta' }, { status: 404 });
  const { data } = await (await createClient()).from('matches').select(MATCH_COLS).eq('id', id).maybeSingle();
  const m = data as unknown as Parameters<typeof matchDetails>[0] & { competition: string } | null;
  const comp = m && competitionOf(m.competition);
  if (!m || !comp) return NextResponse.json({ error: 'partita sconosciuta' }, { status: 404 });
  try {
    return NextResponse.json(await matchDetails(m, comp));
  } catch (e) {
    console.error('dettagli partita', id, e);
    return NextResponse.json({ error: 'fonte non raggiungibile' }, { status: 502 });
  }
}

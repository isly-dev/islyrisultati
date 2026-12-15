import { NextResponse, type NextRequest } from 'next/server';
import { syncCompetition, syncDue } from '@/lib/sync';
import { COMPETITIONS } from '@/lib/competitions';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * GET /api/sync           → aggiorna fino a 8 competizioni football-data (priorità: in diretta, usate dai gruppi, più vecchie), le coppe ESPN e il punteggio dal vivo
 * GET /api/sync?code=PL   → aggiorna solo quella competizione
 * GET /api/sync?live=1    → solo le competizioni con partite in corso, e solo da ESPN
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization');
  const qs = req.nextUrl.searchParams.get('secret');
  if (!secret || (auth !== `Bearer ${secret}` && qs !== secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const code = req.nextUrl.searchParams.get('code')?.toUpperCase();
  try {
    if (code) {
      if (!COMPETITIONS.some((c) => c.code === code)) {
        return NextResponse.json({ ok: false, error: 'competizione non supportata' }, { status: 400 });
      }
      return NextResponse.json({ ok: true, results: [await syncCompetition(code)] });
    }
    return NextResponse.json({ ok: true, results: await syncDue(undefined, req.nextUrl.searchParams.get('live') === '1') });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

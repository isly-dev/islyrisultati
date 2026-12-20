import Link from 'next/link';
import { Header, Section } from '@/components/ui';
import { getUser } from '@/lib/group';
import { fmtKickoff, teamLabel } from '@/lib/format';
import { getT, pageTitle } from '@/lib/lang';
import { createClient } from '@/lib/supabase/server';

export const generateMetadata = pageTitle('Cerca');

type TeamRow = { name: string; short_name: string | null; tla: string | null };
type Found = { id: number; competition: string; kickoff: string; home: TeamRow | null; away: TeamRow | null };

/** Cerca fra le tue leghe, le squadre (partite di questi giorni) e i campi. Tutto con la RLS di chi cerca. */
export default async function Cerca({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [t, user, sp] = await Promise.all([getT(), getUser(), searchParams]);
  // via i caratteri speciali dei filtri: si cerca solo testo
  const q = String(sp.q ?? '').replace(/[%_,().*\\:"']/g, ' ').trim().slice(0, 40);
  const like = `%${q}%`;
  let leagues: { id: string; name: string }[] = [], matches: Found[] = [], pitches: { id: string; name: string; city: string }[] = [];
  if (q.length >= 2) {
    const db = await createClient();
    const [g, teams, p] = await Promise.all([
      db.from('group_members').select('groups!inner(id, name)').eq('user_id', user.id).ilike('groups.name', like).limit(10),
      db.from('teams').select('id').or(`name.ilike.${like},short_name.ilike.${like}`).limit(30),
      db.from('pitches').select('id, name, city').or(`name.ilike.${like},city.ilike.${like}`).limit(10),
    ]);
    leagues = (g.data ?? []).map((r) => r.groups as unknown as { id: string; name: string });
    pitches = p.data ?? [];
    const ids = (teams.data ?? []).map((x) => x.id as number);
    if (ids.length) {
      const now = Date.now();
      const { data } = await db.from('matches')
        .select('id, competition, kickoff, home:teams!matches_home_team_id_fkey(name, short_name, tla), away:teams!matches_away_team_id_fkey(name, short_name, tla)')
        .or(`home_team_id.in.(${ids}),away_team_id.in.(${ids})`)
        .gte('kickoff', new Date(now - 3 * 86_400_000).toISOString()).lte('kickoff', new Date(now + 15 * 86_400_000).toISOString())
        .order('kickoff').limit(15);
      matches = (data ?? []) as unknown as Found[];
    }
  }
  const none = q.length >= 2 && !leagues.length && !matches.length && !pitches.length;
  const row = 'flex min-h-[52px] items-center justify-between gap-3 border-b border-line py-2';
  return (
    <main>
      <Header title={t('Cerca')} back="/" />
      <form role="search" className="mt-4 flex gap-2">
        <input name="q" type="search" defaultValue={q} autoFocus={!q} placeholder={t('Squadra, lega o campo')} aria-label={t('Cerca')} className="input flex-1" />
        <button type="submit" className="btn-primary shrink-0">{t('Cerca')}</button>
      </form>
      {q.length === 1 && <p className="mt-4 text-muted">{t('Scrivi almeno due lettere.')}</p>}
      {none && <p className="mt-4 text-muted">{t('Nessun risultato per «{testo}».', { testo: q })}</p>}
      {leagues.length > 0 && <><Section>{t('Le tue leghe')}</Section>{leagues.map((g) => <Link key={g.id} href={`/g/${g.id}`} className={row}><b className="font-semibold">{g.name}</b><span aria-hidden className="font-cond text-2xl">›</span></Link>)}</>}
      {matches.length > 0 && <><Section>{t('Partite')}</Section>{matches.map((m) => (
        <Link key={m.id} href={`/partite?c=${m.competition}`} className={row}>
          <span className="min-w-0"><b className="block truncate font-semibold">{teamLabel(m.home, t)} – {teamLabel(m.away, t)}</b><small className="text-sm text-muted">{fmtKickoff(m.kickoff, t.lang)}</small></span>
          <span aria-hidden className="font-cond text-2xl">›</span>
        </Link>
      ))}</>}
      {pitches.length > 0 && <><Section>{t('Campi')}</Section>{pitches.map((p) => <Link key={p.id} href={`/campi/${p.id}`} className={row}><span><b className="block font-semibold">{p.name}</b><small className="text-sm text-muted">{p.city}</small></span><span aria-hidden className="font-cond text-2xl">›</span></Link>)}</>}
    </main>
  );
}

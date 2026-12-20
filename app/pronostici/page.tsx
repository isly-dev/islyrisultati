import Link from 'next/link';
import { Header } from '@/components/ui';
import { JoinForm } from '@/components/JoinForm';
import { LeagueCard, LeagueRow } from '@/components/LeagueCard';
import { LiveRefresh } from '@/components/LiveRefresh';
import { getUser } from '@/lib/group';
import { myLeagues } from '@/lib/homeServer';
import { getT, pageTitle } from '@/lib/lang';
import { createClient } from '@/lib/supabase/server';

export const generateMetadata = pageTitle('Pronostici');

/** Dalla barra in basso: tutte le tue leghe, la prima aperta. In home ci sono le stesse, con le altre chiuse in una riga. */
export default async function PronosticiPage({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const [t, user, { errore }] = await Promise.all([getT(), getUser(), searchParams]);
  const { leagues } = await myLeagues(await createClient(), user.id, t);
  const [first, ...rest] = leagues.sort((a, b) => (a.at === b.at ? 0 : a.at - b.at));
  return (
    <main>
      <Header title={t('Pronostici')} back="/" />
      <div className="card mt-4 overflow-hidden !p-0">
        {first ? <LeagueCard g={first} /> : (
          <Link href="/nuovo" className="flex min-h-[68px] items-center justify-between gap-3 px-3.5 py-3">
            <span><b className="block font-semibold">{t('Sfida sui risultati')}</b><small className="text-sm text-muted">{t('Indovina le partite e sfida gli amici')}</small></span>
            <span aria-hidden className="font-cond text-2xl">›</span>
          </Link>
        )}
        {rest.map((g) => <LeagueRow key={g.id} g={g} />)}
      </div>
      <Link href="/nuovo" className="btn-ghost mt-4 w-full">{t('Nuovo gioco')}</Link>
      <div className="card mt-6"><JoinForm error={errore} /></div>
      {leagues.length > 0 && <LiveRefresh competitions={[...new Set(leagues.flatMap((g) => g.competitions))].sort()} />}
    </main>
  );
}

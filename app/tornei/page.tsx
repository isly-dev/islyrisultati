import Link from 'next/link';
import { Header } from '@/components/ui';
import { TournamentList } from '@/components/PitchInfo';
import { listTournaments } from '@/lib/bookingServer';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Tornei');

export default async function Tornei() {
  const [t, list] = await Promise.all([getT(), listTournaments()]);
  return (
    <main>
      <Header title={t('Tornei')} back="/" />
      {list.length ? <div className="mt-4"><TournamentList items={list} /></div>
        : <p className="mt-4 text-muted">{t('Per ora non ci sono tornei. Li organizzano i campi.')}</p>}
      <p className="mt-6 text-[15px] text-muted">{t('Hai un campo?')} <Link href="/gestore/nuovo" className="font-semibold text-accent">{t('Iscrivilo e organizza un torneo')} ›</Link></p>
    </main>
  );
}

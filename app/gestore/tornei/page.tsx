import Link from 'next/link';
import { Header, Section } from '@/components/ui';
import { TournamentForm } from '@/components/TournamentForm';
import { managedPitch, myTournaments } from '@/lib/bookingServer';
import { romeDate } from '@/lib/format';
import { getT, pageTitle } from '@/lib/lang';
import { dayRange } from '@/lib/tournament';

export const generateMetadata = pageTitle('Tornei');

export default async function ManagerTournaments({ searchParams }: { searchParams: Promise<{ campo?: string }> }) {
  const t = await getT();
  const { user, pitch } = await managedPitch((await searchParams).campo);
  const list = await myTournaments(user, pitch.id);
  return (
    <main>
      <Header title={t('Tornei')} back={`/gestore?campo=${pitch.id}`} />
      <p className="text-[15px] text-muted">{pitch.name}</p>
      {list.length > 0 && (
        <div className="card mt-4 overflow-hidden !p-0">
          {list.map((x) => (
            <Link key={x.id} href={`/tornei/${x.id}`} className="flex min-h-[60px] items-center justify-between gap-3 border-t border-line px-3.5 py-2.5 first:border-0">
              <span><b className={`block font-semibold ${x.cancelled ? 'line-through' : ''}`}>{x.name}</b>
                <small className="text-sm text-muted">{[dayRange(x.starts_on, x.ends_on, t.lang), x.cancelled ? t('Annullato') : t('{n} su {totale} squadre', { n: x.teams, totale: x.max_teams })].join(' · ')}</small></span>
              <span aria-hidden className="font-cond text-2xl">›</span>
            </Link>
          ))}
        </div>
      )}
      <Section>{t('Nuovo torneo')}</Section>
      {pitch.review !== 'ok' && <p className="mb-3 text-sm text-muted">{t('Chi gioca lo vedrà quando il campo sarà controllato.')}</p>}
      <TournamentForm pitch={pitch.id} today={romeDate()} />
    </main>
  );
}

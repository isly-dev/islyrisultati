import { Fragment } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getUser } from '@/lib/group';
import { PushSettings } from '@/components/PushSettings';
import { BookBanner } from '@/components/BookBanner';
import { LeagueCard } from '@/components/LeagueCard';
import { LiveRefresh } from '@/components/LiveRefresh';
import { myLeagues } from '@/lib/homeServer';
import { lastPickup, myPickups } from '@/lib/pickupServer';
import { PickupCard, ReplayCard } from '@/components/PickupCard';
import { JoinForm, NewGame } from '@/components/NewGame';
import { myPitches } from '@/lib/bookingServer';
import { Welcome } from '@/components/Welcome';
import { getT } from '@/lib/lang';

export default async function Home({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams;
  const t = await getT();
  const user = await getUser();
  const supabase = await createClient();
  const [leagues, pickups, pitches, last] = await Promise.all([myLeagues(supabase, user.id, t), myPickups(user.id), myPitches(user.id), lastPickup(user.id)]);
  const empty = !pickups.length && !leagues.length && !last;
  // prima le partite in corso, poi quello che viene prima
  const cards = [
    ...pickups.map((p) => ({ key: p.code, at: +new Date(p.kickoff), card: <PickupCard p={p} userId={user.id} /> })),
    ...leagues.map((g) => ({ key: g.id, at: g.at, card: <LeagueCard g={g} /> })),
  ].sort((a, b) => (a.at === b.at ? 0 : a.at - b.at));

  return (
    <main>
      {pitches.map((p) => (
        <Link key={p.id} href={`/gestore?campo=${p.id}`} className="lift my-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
          <span><b className="block font-semibold">{p.name}</b><small className="text-sm text-muted">{!p.managed ? t('Da attivare') : p.waiting ? t(p.waiting === 1 ? '1 richiesta da confermare' : '{n} richieste da confermare', { n: p.waiting }) : t('Il calendario del tuo campo')}</small></span>
          {p.waiting > 0 ? <span className="font-cond text-[30px] leading-none text-accent">{p.waiting}</span> : <span className="font-cond text-2xl">›</span>}
        </Link>
      ))}
      <BookBanner />
      {empty ? <Welcome /> : (
        <>
          <div className="mb-4 mt-6 flex items-center justify-between gap-3">
            <h1 className="display text-[clamp(34px,10vw,46px)]">{t('I tuoi giochi')}</h1>
            <NewGame />
          </div>
          {last && <ReplayCard p={last} />}
          {cards.map((c) => <Fragment key={c.key}>{c.card}</Fragment>)}
        </>
      )}
      <div className="mt-6"><JoinForm error={errore} /></div>
      {leagues.length > 0 && <LiveRefresh competitions={[...new Set(leagues.flatMap((g) => g.competitions))].sort()} />}

      <Link href="/partite#adesso" className="lift mt-6 flex min-h-[64px] items-center justify-between gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
        <span><b className="block font-semibold">{t('Partite e risultati')}</b><small className="text-sm text-muted">{t('In diretta, finite e da giocare')}</small></span>
        <span aria-hidden className="font-cond text-2xl">›</span>
      </Link>

      <div className="mt-6">
        <PushSettings compact />
      </div>
    </main>
  );
}

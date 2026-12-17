import type { ReactNode } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getUser } from '@/lib/group';
import { PushSettings } from '@/components/PushSettings';
import { BookBanner } from '@/components/BookBanner';
import { LeagueCard, LeagueRow } from '@/components/LeagueCard';
import { LiveRefresh } from '@/components/LiveRefresh';
import { myLeagues } from '@/lib/homeServer';
import { lastPickup, myPickups } from '@/lib/pickupServer';
import { PickupCard, PickupLine, ReplayCard } from '@/components/PickupCard';
import { JoinForm } from '@/components/JoinForm';
import { Shortcuts } from '@/components/Shortcuts';
import { fold } from '@/lib/home';
import { myPitches } from '@/lib/bookingServer';
import { Welcome } from '@/components/Welcome';
import { getT } from '@/lib/lang';

function Title({ id, text, href, add }: { id: string; text: string; href: string; add: string }) {
  return (
    <div className="mb-2.5 mt-8 flex items-center justify-between gap-3">
      <h2 id={id} className="display text-[34px]">{text}</h2>
      <Link href={href} className="flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold text-accent"><span aria-hidden className="text-xl leading-none">+</span>{add}</Link>
    </div>
  );
}

/** Gli altri giochi dello stesso tipo, nello stesso riquadro del primo. */
function More({ title, tone, rows, open }: { title: string; tone: string; rows: ReactNode[]; open: (n: number) => string }) {
  if (!rows.length) return null;
  const { small, hidden } = fold(rows);
  return (
    <div className={tone}>
      <h3 className="px-3.5 pb-1.5 pt-3 text-sm font-semibold">{title}</h3>
      {small}
      {hidden.length > 0 && (
        <details className="group">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-center text-[15px] font-semibold underline group-open:hidden [&::-webkit-details-marker]:hidden">{open(hidden.length)}</summary>
          {hidden}
        </details>
      )}
    </div>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams;
  const t = await getT();
  const user = await getUser();
  const supabase = await createClient();
  const [leagues, pickups, pitches, last] = await Promise.all([myLeagues(supabase, user.id, t), myPickups(user.id), myPitches(user.id), lastPickup(user.id)]);
  const empty = !pickups.length && !leagues.length && !last;
  const [pickup, ...pickupsAfter] = pickups;
  // prima le leghe con una partita in corso, poi quella che gioca prima
  const [league, ...leaguesAfter] = leagues.sort((a, b) => (a.at === b.at ? 0 : a.at - b.at));

  return (
    <main>
      {pitches.map((p) => (
        <Link key={p.id} href={`/gestore?campo=${p.id}`} className="lift my-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
          <span><b className="block font-semibold">{p.name}</b><small className="text-sm text-muted">{!p.managed ? t('Da attivare') : p.waiting ? t(p.waiting === 1 ? '1 richiesta da confermare' : '{n} richieste da confermare', { n: p.waiting }) : t('Il calendario del tuo campo')}</small></span>
          {p.waiting > 0 ? <span className="font-cond text-[30px] leading-none text-accent">{p.waiting}</span> : <span className="font-cond text-2xl">›</span>}
        </Link>
      ))}
      <BookBanner />
      {!empty && <Shortcuts />}
      {empty ? <><Welcome /><Shortcuts /></> : (
        <>
          <h1 className="sr-only">{t('I tuoi giochi')}</h1>
          {(pickup || last) && (
            <section aria-labelledby="calcetto">
              <Title id="calcetto" text={t('Calcetto')} href="/partitella/nuova" add={t('Nuova partita')} />
              <div className="turf overflow-hidden shadow-lift [border-radius:14px]">
                {pickup && <PickupCard p={pickup} userId={user.id} />}
                <More title={t('Prossime partite')} tone="bg-black/25" open={(n) => t('Altre {n} partite', { n })}
                  rows={pickupsAfter.map((p) => <PickupLine key={p.code} p={p} userId={user.id} />)} />
                {last && <ReplayCard p={last} />}
              </div>
            </section>
          )}
          <section aria-labelledby="pronostici">
            <Title id="pronostici" text={t('Pronostici')} href="/nuovo" add={t('Nuovo gioco')} />
            <div className="card overflow-hidden !p-0">
              {league ? <LeagueCard g={league} /> : (
                <Link href="/nuovo" className="flex min-h-[68px] items-center justify-between gap-3 px-3.5 py-3">
                  <span><b className="block font-semibold">{t('Sfida sui risultati')}</b><small className="text-sm text-muted">{t('Indovina le partite e sfida gli amici')}</small></span>
                  <span aria-hidden className="font-cond text-2xl">›</span>
                </Link>
              )}
              <More title={t('Le altre leghe')} tone="bg-tint" open={(n) => t('Altre {n} leghe', { n })}
                rows={leaguesAfter.map((g) => <LeagueRow key={g.id} g={g} />)} />
            </div>
          </section>
        </>
      )}
      <div className="card mt-6"><JoinForm error={errore} /></div>
      {leagues.length > 0 && <LiveRefresh competitions={[...new Set(leagues.flatMap((g) => g.competitions))].sort()} />}

      <div className="mt-6">
        <PushSettings compact />
      </div>
    </main>
  );
}

import type { ReactNode } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getUser } from '@/lib/group';
import { PushSettings } from '@/components/PushSettings';
import { LeagueCard, LeagueRow } from '@/components/LeagueCard';
import { LiveRefresh } from '@/components/LiveRefresh';
import { LiveStrip } from '@/components/LiveStrip';
import { myLeagues } from '@/lib/homeServer';
import { getPitches, lastPickup, myPickups, pickupResults } from '@/lib/pickupServer';
import { PickupCard, PickupLine, ReplayCard, ResultLine } from '@/components/PickupCard';
import { PitchStrip } from '@/components/PitchStrip';
import { JoinForm } from '@/components/JoinForm';
import { Shortcuts } from '@/components/Shortcuts';
import { listTournaments, myPitches } from '@/lib/bookingServer';
import { TournamentList } from '@/components/PitchInfo';
import { Welcome } from '@/components/Welcome';
import { getT } from '@/lib/lang';

/** Titolo di sezione col suo collegamento: add per iniziare qualcosa (+), more per vedere tutto (›). */
function Title({ id, text, href, add, more }: { id: string; text: string; href: string; add?: string; more?: string }) {
  return (
    <div className="mb-2.5 mt-7 flex items-center justify-between gap-3">
      <h2 id={id} className="display text-[30px]">{text}</h2>
      <Link href={href} className="flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold text-accent">
        {add && <span aria-hidden className="text-xl leading-none">+</span>}{add ?? more}{more && <span aria-hidden className="font-cond text-xl leading-none">›</span>}
      </Link>
    </div>
  );
}

/** Gli altri giochi dello stesso tipo, chiusi in una riga: così la sezione dopo resta vicina. */
function More({ tone, rows, label, note }: { tone: string; rows: ReactNode[]; label: string; note?: string | false }) {
  if (rows.length < 2) return rows.length ? <div className={tone}>{rows}</div> : null; // nasconderne uno solo non fa risparmiare posto
  return (
    <details className={`group ${tone}`}>
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2 [&::-webkit-details-marker]:hidden">
        <span><b className="block font-semibold">{label}</b>{note && <small className="block text-sm font-semibold text-accent">{note}</small>}</span>
        <span aria-hidden className="rotate-90 font-cond text-2xl transition-transform group-open:-rotate-90">›</span>
      </summary>
      {rows}
    </details>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams;
  const t = await getT();
  const user = await getUser();
  const supabase = await createClient();
  const [{ leagues, live }, pickups, pitches, last, results, fields, allCups] = await Promise.all([
    myLeagues(supabase, user.id, t), myPickups(user.id), myPitches(user.id), lastPickup(user.id), pickupResults(user.id), getPitches(), listTournaments(),
  ]);
  const cups = allCups.slice(0, 3); // shortcut: i primi 3 di tutti; con più città, quelli vicini
  // senza posizione si parte da Termoli (se no la prima città); con la posizione, i più vicini (PitchStrip)
  const city = fields.find((p) => p.city === 'Termoli')?.city ?? fields[0]?.city;
  const empty = !pickups.length && !leagues.length && !last;
  const [pickup, ...pickupsAfter] = pickups;
  // prima le leghe con una partita in corso, poi quella che gioca prima
  const [league, ...leaguesAfter] = leagues.sort((a, b) => (a.at === b.at ? 0 : a.at - b.at));
  const left = leaguesAfter.reduce((n, g) => n + g.left, 0);
  const playing = !!(pickup || last);

  return (
    <main>
      {pitches.map((p) => (
        <Link key={p.id} href={`/gestore?campo=${p.id}`} className="lift my-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
          <span><b className="block font-semibold">{p.name}</b><small className="text-sm text-muted">{p.review === 'attesa' ? t('In attesa del controllo') : p.review === 'no' ? t('Da correggere') : !p.managed ? t('Da attivare') : p.waiting ? t(p.waiting === 1 ? '1 richiesta da confermare' : '{n} richieste da confermare', { n: p.waiting }) : t('Il calendario del tuo campo')}</small></span>
          {p.waiting > 0 ? <span className="font-cond text-[30px] leading-none text-accent">{p.waiting}</span> : <span className="font-cond text-2xl">›</span>}
        </Link>
      ))}
      <Shortcuts />
      {live.length > 0 && <LiveStrip matches={live} />}
      {empty ? <Welcome /> : (
        <>
          <h1 className="sr-only">{t('I tuoi giochi')}</h1>
          {playing && (
            <section aria-labelledby="calcetto">
              <Title id="calcetto" text={t('Le mie partite')} href="/partitella" more={t('Vedi tutte')} />
              <div className="turf overflow-hidden shadow-lift [border-radius:14px]">
                {pickup && <PickupCard p={pickup} userId={user.id} />}
                <More tone="bg-black/25" label={t('Altre {n} partite', { n: pickupsAfter.length })}
                  rows={pickupsAfter.map((p) => <PickupLine key={p.code} p={p} userId={user.id} />)} />
                {last && <ReplayCard p={last} />}
              </div>
            </section>
          )}
          {results.length > 0 && (
            <section aria-labelledby="risultati">
              <Title id="risultati" text={t('Ultimi risultati')} href="/partitella" more={t('Vedi tutte')} />
              <div className="card overflow-hidden !p-0">{results.map((p) => <ResultLine key={p.code} p={p} />)}</div>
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
              <More tone="bg-tint" label={t('Altre {n} leghe', { n: leaguesAfter.length })}
                note={left > 0 && t(left === 1 ? '1 pronostico da fare' : '{n} pronostici da fare', { n: left })}
                rows={leaguesAfter.map((g) => <LeagueRow key={g.id} g={g} />)} />
            </div>
          </section>
        </>
      )}
      {city && <PitchStrip all={fields} city={city} />}
      {cups.length > 0 && (
        <section aria-labelledby="tornei">
          <Title id="tornei" text={t('Tornei')} href="/tornei" more={t('Vedi tutti')} />
          <TournamentList items={cups} />
        </section>
      )}
      <div className="card mt-6"><JoinForm error={errore} /></div>
      {/* anche senza leghe: riaprendo l'app il giorno dopo, "Stasera" va ricalcolato */}
      {!empty && <LiveRefresh competitions={[...new Set(leagues.flatMap((g) => g.competitions))].sort()} />}

      <div className="mt-6">
        <PushSettings compact />
      </div>
    </main>
  );
}

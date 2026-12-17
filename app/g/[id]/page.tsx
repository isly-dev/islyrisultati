import Link from 'next/link';
import { getGroupData, getUser } from '@/lib/group';
import { createClient } from '@/lib/supabase/server';
import { Minute } from '@/components/Minute';
import { GameSwitcher } from '@/components/GameSwitcher';
import { fate } from '@/lib/alive';
import { isLocked, key } from '@/lib/engine';
import { fmtKickoff, fmtRange, inline } from '@/lib/format';
import { ordinal } from '@/lib/i18n';
import { Entry, Meter, Section } from '@/components/ui';
import { getT } from '@/lib/lang';

async function myGames() {
  const user = await getUser();
  const { data } = await (await createClient()).from('group_members').select('groups(id, name)').eq('user_id', user.id).order('joined_at');
  return (data ?? []).map((r) => r.groups as unknown as { id: string; name: string });
}

export default async function GroupHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const [d, games] = await Promise.all([getGroupData(id), myGames()]);
  const { group, me, engine, current, matches, predictions, memberById } = d;
  const base = `/g/${id}`;

  // il riquadro dei pronostici parla della giornata da pronosticare, come la pagina Pronostici
  const mdMatches = matches.filter((m) => m.matchday === d.open);
  const mine = new Set(predictions.filter((p) => p.user_id === me.userId).map((p) => p.match_id));
  const done = mdMatches.filter((m) => mine.has(m.id)).length;
  const nextOpen = mdMatches.filter((m) => !isLocked(m)).sort((a, b) => +new Date(a.kickoff) - +new Date(b.kickoff))[0];
  const myStanding = engine.standings.find((s) => s.userId === me.userId)!;
  const myStats = engine.stats.get(me.userId)!;
  const mdPts = myStats.byMatchday[current] ?? 0;

  // distacco dal vicino in classifica
  const idx = engine.standings.findIndex((s) => s.userId === me.userId);
  const rival = idx === 0 ? engine.standings[1] : engine.standings[idx - 1];
  const gapText = rival
    ? idx === 0
      ? t('Primo, {n} punti su {nome}', { n: myStanding.total - rival.total, nome: memberById.get(rival.userId)?.username ?? '' })
      : t('{n} punti da {nome}', { n: rival.total - myStanding.total, nome: memberById.get(rival.userId)?.username ?? '' })
    : t('Unico in gara');

  const h2hNow = d.h2h?.fixtures.find((f) => f.matchday === current && (f.home === me.userId || f.away === me.userId));
  const oppId = h2hNow ? (h2hNow.home === me.userId ? h2hNow.away : h2hNow.home) : null;
  const myH = h2hNow ? (h2hNow.home === me.userId ? h2hNow.homePts : h2hNow.awayPts) : 0;
  const opH = h2hNow ? (h2hNow.home === me.userId ? h2hNow.awayPts : h2hNow.homePts) : 0;

  const cupRound = d.cup?.rounds.find((r) => r.ties.some((t) => (t.a === me.userId || t.b === me.userId) && !t.winner));
  const cupTie = cupRound?.ties.find((t) => t.a === me.userId || t.b === me.userId);
  const cupOpp = cupTie ? (cupTie.a === me.userId ? cupTie.b : cupTie.a) : null;

  const openBonus = d.bonusQuestions.filter((q) => new Date(q.deadline) > new Date() && !d.bonusAnswers.some((a) => a.question_id === q.id && a.user_id === me.userId));
  const curMatches = matches.filter((m) => m.matchday === current);
  const live = curMatches.filter((m) => m.status === 'IN_PLAY' || m.status === 'PAUSED');

  return (
    <main>
      <div className="pt-3"><GameSwitcher current={{ id, name: group.name }} games={games} /></div>

      <div className="border-b border-line pb-4 pt-[18px]">
        <p className="font-cond text-sm font-semibold uppercase tracking-wider text-accent">{fmtRange(curMatches.map((m) => m.kickoff), t.lang)}, {d.seasonText}</p>
        <h1 className="display my-1.5 text-[clamp(40px,12vw,60px)]">{d.roundLabel(current)}</h1>
        {live.length > 0 ? (
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <i className="h-2 w-2 animate-pulse rounded-full bg-accent" />
            {live.length === 1 ? <Minute id={live[0].id} minute={live[0].minute} text={`${live[0].home?.short_name} ${live[0].home_score ?? 0}–${live[0].away_score ?? 0} ${live[0].away?.short_name}${live[0].minute ? ` · ${live[0].minute}` : ` ${t('in corso')}`}`} /> : t('{n} partite in corso', { n: live.length })} · {t('{n} punti provvisori', { n: mdPts })}
          </p>
        ) : <p className="text-sm text-muted">{mdPts ? t('Ciao {nome}, {n} punti in questa giornata.', { nome: me.username, n: mdPts }) : t('Ciao {nome}, buona giornata di pronostici.', { nome: me.username })}</p>}
      </div>

      <Link href={`${base}/pronostici`} className="lift my-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
        <span>
          <b className="block font-semibold">{t('I tuoi pronostici')}{d.open !== current && ` · ${d.roundLabel(d.open)}`}</b>
          <small className="text-sm text-muted">
            {done === mdMatches.length ? t('Tutti inseriti') : nextOpen ? t('{n} su {totale} · chiude {quando}', { n: done, totale: mdMatches.length, quando: fmtKickoff(nextOpen.kickoff, t.lang) }) : t('Giornata chiusa')}
          </small>
          <Meter value={done} total={mdMatches.length} />
        </span>
        <span className="font-cond text-[30px] font-bold tabular-nums">{done}/{mdMatches.length}</span>
      </Link>

      {live.slice(0, 2).map((m) => {
        const p = predictions.find((x) => x.user_id === me.userId && x.match_id === m.id), f = fate(m, p);
        const up = predictions.filter((x) => x.match_id === m.id && memberById.has(x.user_id) && fate(m, x) === 'alive').length;
        return <Entry key={m.id} href={`${base}/panoramica/${m.id}`} title={f === 'alive' ? t('Sei ancora in piedi') : f === 'out' ? t('Sei fuori: gufa chi resta') : t('Chi resta in piedi?')}
          sub={`${m.home?.short_name} ${m.home_score ?? 0}–${m.away_score ?? 0} ${m.away?.short_name}${p ? t(', hai detto {punti}', { punti: `${p.home}–${p.away}` }) : ''}`} big={up} red />;
      })}

      <Entry href={`${base}/partite#adesso`} title={t('Partite e risultati')} sub={live.length ? t(live.length === 1 ? '1 partita in diretta' : '{n} partite in diretta', { n: live.length }) : t('Tutte quelle di {lega}', { lega: d.competition.name })} big="›" />

      <Section right={t('{n} giocatori', { n: d.members.length })}>{t('La tua lega')}</Section>
      <Entry href={`${base}/classifica`} title={t('Classifica generale')} sub={gapText} big={ordinal(myStanding.rank, t.lang)} />
      {oppId && h2hNow && (
        <Entry href={`${base}/classifica?tab=h2h`} title={t('Scontro diretto con {nome}', { nome: memberById.get(oppId)?.username ?? '' })}
          sub={`${d.roundLabel(current)}${h2hNow.status === 'live' ? t(', in corso') : h2hNow.status === 'done' ? t(', finita') : ''}`}
          big={h2hNow.status === 'future' ? 'vs' : `${myH}–${opH}`} />
      )}
      {cupRound && (
        <Entry href={`${base}/classifica?tab=coppa`} title={t('Coppa del gruppo')}
          sub={`${t.any(cupRound.name)}${cupOpp ? ` ${t('contro {nome}', { nome: memberById.get(cupOpp)?.username ?? '' })}` : ''} · ${inline(d.roundLabel(cupRound.matchday), t.lang)}`}
          big={cupTie && cupTie.status !== 'future' ? `${cupTie.a === me.userId ? cupTie.aPts : cupTie.bPts}–${cupTie.a === me.userId ? cupTie.bPts : cupTie.aPts}` : 'vs'} />
      )}
      {openBonus.length > 0 && (
        <Entry href={`${base}/bonus`} title={t('Domanda bonus')} sub={openBonus[0].question} big={`+${openBonus[0].points}`} red />
      )}
      <Entry href={`${base}/statistiche`} title={t('Le tue statistiche')} sub={t('{n} esatti · {jolly} Jolly a segno', { n: myStats.exact, jolly: myStats.jokerHits })} big={myStats.exact} />
      {!openBonus.length && d.bonusQuestions.length > 0 && <Entry href={`${base}/bonus`} title={t('Domande bonus')} sub={t('Vedi le risposte')} big={d.bonusQuestions.length} />}

      {mdMatches.some((m) => isLocked(m)) && (
        <>
          <Section right={`+${mdPts}`}>{t('I tuoi punti')} · {inline(d.roundLabel(current), t.lang)}</Section>
          {mdMatches.filter((m) => isLocked(m)).map((m) => {
            const s = engine.scored.get(key(me.userId, m.id));
            return (
              <div key={m.id} className="flex items-center justify-between border-b border-line py-2 text-sm">
                <span className="flex-1">{m.home?.short_name} – {m.away?.short_name}</span>
                <span className="w-12 text-center font-cond text-base text-muted">{m.home_score ?? '-'}–{m.away_score ?? '-'}</span>
                <span className={`w-10 text-right font-cond text-lg font-bold ${s?.pts ? 'text-accent' : 'text-muted'}`}>{s ? `+${s.pts}` : '–'}</span>
              </div>
            );
          })}
        </>
      )}
    </main>
  );
}

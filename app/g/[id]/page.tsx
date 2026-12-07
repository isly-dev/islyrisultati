import Link from 'next/link';
import { getGroupData } from '@/lib/group';
import { isLocked, key } from '@/lib/engine';
import { fmtKickoff, fmtRange } from '@/lib/format';
import { Avatar, ProgressRing } from '@/components/ui';

export default async function GroupHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getGroupData(id);
  const { group, me, engine, current, matches, predictions, memberById } = d;
  const base = `/g/${id}`;

  const mdMatches = matches.filter((m) => m.matchday === current);
  const mine = new Set(predictions.filter((p) => p.user_id === me.userId).map((p) => p.match_id));
  const done = mdMatches.filter((m) => mine.has(m.id)).length;
  const nextOpen = mdMatches.filter((m) => !isLocked(m)).sort((a, b) => +new Date(a.kickoff) - +new Date(b.kickoff))[0];
  const myStanding = engine.standings.find((s) => s.userId === me.userId)!;
  const myStats = engine.stats.get(me.userId)!;
  const mdPts = myStats.byMatchday[current] ?? 0;

  const h2hNow = d.h2h?.fixtures.find((f) => f.matchday === current && (f.home === me.userId || f.away === me.userId));
  const opponent = h2hNow ? memberById.get(h2hNow.home === me.userId ? h2hNow.away : h2hNow.home) : null;

  const cupRound = d.cup?.rounds.find((r) => r.ties.some((t) => t.a === me.userId || t.b === me.userId) && r.ties.some((t) => !t.winner));
  const openBonus = d.bonusQuestions.filter((q) => new Date(q.deadline) > new Date() && !d.bonusAnswers.some((a) => a.question_id === q.id && a.user_id === me.userId));
  const live = mdMatches.filter((m) => m.status === 'IN_PLAY' || m.status === 'PAUSED');

  return (
    <main className="pt-4">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/" className="text-sm text-muted">‹ I miei giochi</Link>
        <Avatar name={me.username} url={me.avatarUrl} size={34} />
      </div>
      <h1 className="text-2xl font-extrabold">Ciao {me.username} 👋</h1>
      <p className="mb-4 text-sm text-muted">{group.name} · pronto per la giornata {current}?</p>

      <div className="card relative mb-3 overflow-hidden bg-gradient-to-br from-card2 to-card">
        <div className="absolute -right-6 -top-6 h-32 w-32 rounded-full bg-accent/10 blur-2xl" />
        <p className="text-sm font-semibold text-accent">Serie A {group.season}/{String(group.season + 1).slice(2)}</p>
        <p className="text-2xl font-extrabold">Giornata {current}</p>
        <p className="text-sm text-muted">{fmtRange(mdMatches.map((m) => m.kickoff))}</p>
        {live.length > 0 && (
          <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-danger/15 px-3 py-1 text-xs font-bold text-danger">
            <span className="h-2 w-2 animate-pulse rounded-full bg-danger" /> {live.length} in diretta · {mdPts} punti provvisori
          </p>
        )}
      </div>

      <Link href={`${base}/pronostici`} className="card mb-3 flex items-center gap-4 transition hover:border-accent/50">
        <ProgressRing value={done} total={mdMatches.length} />
        <div className="flex-1">
          <p className="font-bold">I tuoi pronostici</p>
          <p className="text-sm text-muted">
            {done === mdMatches.length ? 'Tutti inseriti ✓' : nextOpen ? `Hai tempo fino a ${fmtKickoff(nextOpen.kickoff)}` : 'Giornata chiusa'}
          </p>
        </div>
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-black">→</span>
      </Link>

      <div className="space-y-3">
        <Row href={`${base}/classifica`} icon="🏆" title="La tua posizione" sub={`${myStanding.rank}° posto · ${myStanding.total} punti`} />
        {opponent && h2hNow && (
          <Row href={`${base}/classifica?tab=h2h`} icon="⚔️" title="Scontro diretto"
            sub={`vs ${opponent.username}${h2hNow.status !== 'future' ? ` · ${h2hNow.home === me.userId ? h2hNow.homePts : h2hNow.awayPts}-${h2hNow.home === me.userId ? h2hNow.awayPts : h2hNow.homePts}` : ''}`} />
        )}
        {cupRound && <Row href={`${base}/classifica?tab=coppa`} icon="🥇" title="Coppa del gruppo" sub={`${cupRound.name} · giornata ${cupRound.matchday}`} />}
        {openBonus.length > 0 && <Row href={`${base}/bonus`} icon="❓" title="Domande bonus" sub={`${openBonus.length} da rispondere`} badge />}
        <Row href={`${base}/statistiche`} icon="📊" title="Le tue statistiche" sub={`${myStats.exact} esatti · ${myStats.jokerHits} Jolly a segno`} />
        {!openBonus.length && d.bonusQuestions.length > 0 && <Row href={`${base}/bonus`} icon="❓" title="Domande bonus" sub="Vedi risposte" />}
      </div>

      {mdMatches.some((m) => isLocked(m)) && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">I tuoi punti in giornata {current}</h2>
          <div className="card divide-y divide-line p-0">
            {mdMatches.filter((m) => isLocked(m)).map((m) => {
              const s = engine.scored.get(key(me.userId, m.id));
              return (
                <div key={m.id} className="flex items-center justify-between px-4 py-2 text-sm">
                  <span>{m.home?.tla} – {m.away?.tla}</span>
                  <span className="text-muted">{m.home_score ?? '-'}:{m.away_score ?? '-'}</span>
                  <span className={`w-10 text-right font-bold ${s?.pts ? 'text-accent' : 'text-muted'}`}>{s ? `+${s.pts}` : '–'}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}

function Row({ href, icon, title, sub, badge }: { href: string; icon: string; title: string; sub: string; badge?: boolean }) {
  return (
    <Link href={href} className="card flex items-center gap-3 py-3 transition hover:border-accent/50">
      <span className="relative grid h-10 w-10 place-items-center rounded-xl bg-card2 text-lg">
        {icon}
        {badge && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-danger" />}
      </span>
      <div className="flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-xs text-muted">{sub}</p>
      </div>
      <span className="text-muted">›</span>
    </Link>
  );
}

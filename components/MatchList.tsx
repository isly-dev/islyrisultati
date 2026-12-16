import { Kit, Section } from '@/components/ui';
import { MatchDetails } from '@/components/MatchDetails';
import { StartHere } from '@/components/StartHere';
import { matchState, startMatch } from '@/lib/board';
import { hasScore } from '@/lib/engine';
import { fmtDay, fmtTime, teamLabel } from '@/lib/format';
import type { Match, Team } from '@/lib/group';

type Row = Match & { competition: string };

function Side({ team, away }: { team: Team | null; away?: boolean }) {
  return (
    <span className={`flex min-w-0 items-center gap-2 ${away ? 'flex-row-reverse text-right' : ''}`}>
      <Kit tla={team?.tla ?? null} name={team?.name ?? ''} />
      <span className="min-w-0 text-[13px] font-semibold leading-tight min-[360px]:text-[15px] [overflow-wrap:anywhere]">{teamLabel(team)}</span>
    </span>
  );
}

const split = (ms: Row[], by: (m: Row) => string) => {
  const out = new Map<string, Row[]>();
  for (const m of ms) { const k = by(m); const l = out.get(k); if (l) l.push(m); else out.set(k, [m]); }
  return [...out];
};

/**
 * Tutte le partite in ordine di data: si apre su quella in corso o sull'ultima finita,
 * le passate stanno sopra e le future sotto. nameOf: il nome della competizione, se ce n'è più di una.
 */
export function MatchList({ matches, nameOf }: { matches: Row[]; nameOf?: (code: string) => string }) {
  const now = Date.now();
  const start = startMatch(matches, now)?.id;
  if (!matches.length) return <p className="py-8 text-center text-muted">Il calendario non c&apos;è ancora.</p>;
  return (
    <>
      {split(matches, (m) => fmtDay(m.kickoff) + m.kickoff.slice(0, 4)).map(([day, ms]) => (
        <section key={day}>
          <Section right={nameOf ? undefined : ms[0].round_name ?? `Giornata ${ms[0].matchday}`}>{fmtDay(ms[0].kickoff)}</Section>
          {split(ms, (m) => m.competition).map(([code, rows]) => (
            <div key={code}>
              {nameOf && <h2 className="pt-2 text-sm font-semibold text-muted">{nameOf(code)}</h2>}
              <ul>
                {rows.map((m) => {
                  const { state, label } = matchState(m, now);
                  const score = state !== 'next' && hasScore(m) ? `${m.home_score}–${m.away_score}` : '–';
                  const line = (
                    <span className="grid min-h-[64px] w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-2.5">
                      <Side team={m.home} />
                      <span className="min-w-[68px] text-center">
                        <b className={`block whitespace-nowrap font-cond text-[26px] font-bold leading-none tabular-nums ${state === 'live' ? 'text-accent' : ''}`}>{state === 'next' ? fmtTime(m.kickoff) : score}</b>
                        {state !== 'next' && <small className={`mt-1 block text-xs ${state === 'live' ? 'font-semibold text-accent' : 'text-muted'}`}>{state === 'live' && m.minute ? <><span className="sr-only">In diretta, </span>{m.minute}</> : label}</small>}
                      </span>
                      <Side team={m.away} away />
                    </span>
                  );
                  return (
                    <li key={m.id} id={m.id === start ? 'adesso' : undefined}
                      className="scroll-mt-[calc(230px+var(--top))] border-b border-line">
                      {hasScore(m) ? <MatchDetails id={m.id} stamp={`${m.status} ${score} ${m.minute ?? ''}`}>{line}</MatchDetails> : line}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      ))}
      <StartHere start={start!} />
    </>
  );
}

'use client';

import { useRef, useState } from 'react';
import { useT } from '@/components/Lang';
import { clearTournament, drawTournament, saveTournamentMatch, seedTournament } from '@/app/gestore/actions';
import { fmtKickoff } from '@/lib/format';
import { groupName, groupSeeds, roundName, standings, winner, type Tournament, type TMatch } from '@/lib/tournament';
import { useAction } from './controls';

type Props = { x: Pick<Tournament, 'id' | 'format' | 'advance' | 'two_legs' | 'groups' | 'manager' | 'mine' | 'matches'> & { teams: { id: string; name: string }[] } };

/** Il calendario del torneo: classifiche, giornate, tabellone. Il gestore tocca una partita per giorno, ora e risultato. */
export function Schedule({ x }: Props) {
  const t = useT();
  const { pending, run, note } = useAction();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<TMatch | null>(null);
  const name = new Map(x.teams.map((s) => [s.id, s.name]));
  const side = (id: string | null, seed: string | null) => (id ? name.get(id) ?? t('Squadra ritirata') : seed ? t('{n}ª girone {g}', { n: seed.slice(1), g: seed[0] }) : t('Da decidere'));
  const show = (m: TMatch) => { setOpen(m); dialog.current?.showModal(); };

  if (!x.matches.length) {
    if (!x.manager) return null;
    return (
      <section className="card mt-6">
        <h2 className="display text-[24px]">{t('Calendario delle partite')}</h2>
        <p className="mt-1 text-[15px] text-muted">{t('Le squadre si sorteggiano. Dopo nessuno si iscrive o si ritira più: fallo quando le iscrizioni sono chiuse.')}</p>
        <button type="button" disabled={pending || x.teams.length < 2} onClick={() => { if (confirm(t('Fare il sorteggio adesso?'))) run(() => drawTournament(x.id)); }} className="btn-primary mt-4 w-full">
          {pending ? t('Un attimo…') : t('Sorteggia e fai il calendario')}</button>
        {x.teams.length < 2 && <p className="mt-2 text-sm text-muted">{t('Servono almeno 2 squadre')}</p>}
        {note}
      </section>
    );
  }

  const row = (m: TMatch) => {
    const played = m.home_goals != null, w = winner(m);
    const team = (id: string | null, seed: string | null, right?: boolean) => (
      <span className={`min-w-0 truncate ${right ? 'text-right' : ''} ${w && w === id ? 'font-bold' : ''} ${id && id === x.mine ? 'text-accent' : ''} ${!id ? 'text-muted' : ''}`}>{side(id, seed)}</span>
    );
    const body = (
      <>
        {team(m.home, m.home_seed, true)}
        <span className="grid min-w-[64px] place-items-center text-center leading-tight">
          {played ? <b className="font-cond text-xl tabular-nums">{m.home_goals}–{m.away_goals}</b> : <small className="text-[12px] text-muted">{m.starts_at ? fmtKickoff(m.starts_at, t.lang) : t('da fissare')}</small>}
          {m.home_pens != null && <small className="text-[11px] text-muted">{t('rig. {a}–{b}', { a: m.home_pens, b: m.away_pens! })}</small>}
        </span>
        {team(m.away, m.away_seed)}
      </>
    );
    const cls = 'grid min-h-[52px] w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-line py-2 text-[15px]';
    return x.manager
      ? <button key={m.id} type="button" onClick={() => show(m)} className={`${cls} text-left`} aria-label={`${side(m.home, m.home_seed)} – ${side(m.away, m.away_seed)}: ${t('modifica')}`}>{body}</button>
      : <div key={m.id} className={cls}>{body}</div>;
  };

  const table = (teams: { id: string; name: string }[], ms: TMatch[], pass: number) => (
    <table className="w-full text-[14px] tabular-nums">
      <thead><tr className="text-[12px] uppercase text-muted"><th className="py-1 text-left font-semibold">{t('Squadra')}</th>{['G', 'V', 'N', 'P', 'DR', 'Pt'].map((k) => <th key={k} className="w-8 font-semibold">{k}</th>)}</tr></thead>
      <tbody>
        {standings(teams, ms).map((r, i) => (
          <tr key={r.id} className={`border-t border-line ${r.id === x.mine ? 'text-accent' : ''}`}>
            <td className={`max-w-0 truncate py-2 pl-2 ${i < pass ? 'border-l-4 border-accent font-semibold' : 'border-l-4 border-transparent'}`}>{i + 1}. {r.name}</td>
            <td className="text-center">{r.played}</td><td className="text-center">{r.won}</td><td className="text-center">{r.drawn}</td><td className="text-center">{r.lost}</td>
            <td className="text-center">{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td><td className="text-center font-bold">{r.pts}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const group = x.matches.filter((m) => m.stage === 'girone'), final = x.matches.filter((m) => m.stage === 'finale');
  const groups = [...new Set(group.map((m) => m.grp!))];
  const rounds = (ms: TMatch[]) => [...new Set(ms.map((m) => m.round))];
  const teamsOf = (ms: TMatch[]) => x.teams.filter((s) => ms.some((m) => m.home === s.id || m.away === s.id));
  const seeds = x.format === 'gironi' && x.manager ? groupSeeds(x.teams, x.matches, x.advance) : null;
  const finalOn = final.some((m) => m.home_goals != null);
  const seeded = final.some((m) => m.home_seed && m.home);
  const champion = final.length ? winner(final[final.length - 1]) : null;

  return (
    <>
      {champion && <p className="card mt-6 text-center"><small className="block text-sm uppercase text-muted">{t('Vince il torneo')}</small><b className="display text-[28px]">{name.get(champion)}</b></p>}
      {groups.map((g) => {
        const ms = group.filter((m) => m.grp === g);
        return (
          <section key={g}>
            <h2 className="section"><span>{x.format === 'campionato' ? t('Classifica') : t('Girone {g}', { g: groupName(g) })}</span></h2>
            {table(teamsOf(ms), ms, x.format === 'gironi' ? x.advance : 1)}
            {rounds(ms).map((r) => (
              <div key={r}><h3 className="mt-4 text-[13px] font-semibold uppercase text-muted">{t('Giornata {n}', { n: r })}</h3>{ms.filter((m) => m.round === r).map(row)}</div>
            ))}
          </section>
        );
      })}
      {groups.length > 0 && <p className="mt-3 text-sm text-muted">{t('A pari punti contano gli scontri diretti, poi la differenza reti.')}</p>}
      {seeds && !finalOn && (
        <div className="card mt-5">
          <p className="font-semibold">{seeded ? t('Classifiche cambiate? Rifai la fase finale.') : t('I gironi sono finiti.')}</p>
          <button type="button" disabled={pending} onClick={() => run(() => seedTournament(x.id))} className="btn-primary mt-3 w-full">{t('Manda le prime alla fase finale')}</button>
          {note}
        </div>
      )}
      {final.length > 0 && rounds(final).map((r) => {
        const ms = final.filter((m) => m.round === r);
        return <section key={r}><h2 className="section"><span>{t(roundName(2 ** (rounds(final).length - r)))}</span></h2>{ms.map(row)}</section>;
      })}
      {x.manager && (
        <div className="mt-6">
          <button type="button" disabled={pending} onClick={() => { if (confirm(t('Cancellare il calendario e tutti i risultati?'))) run(() => clearTournament(x.id)); }}
            className="btn-ghost w-full !text-danger">{t('Cancella il calendario')}</button>
          {!seeds && note}
        </div>
      )}

      <dialog ref={dialog} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }} aria-label={t('Partita')}
        className="mx-auto mb-0 mt-auto w-full max-w-md border border-line bg-paper p-0 text-ink backdrop:bg-black/60 [border-radius:20px_20px_0_0]">
        {open && <MatchForm key={open.id} m={open} home={side(open.home, open.home_seed)} away={side(open.away, open.away_seed)} close={() => dialog.current?.close()} />}
      </dialog>
    </>
  );
}

/** Dentro: giorno e ora (in Italia), gol, e i rigori se nella fase finale finisce pari. */
function MatchForm({ m, home, away, close }: { m: TMatch; home: string; away: string; close: () => void }) {
  const t = useT();
  const { pending, run, note } = useAction();
  const [h, setH] = useState(m.home_goals?.toString() ?? ''), [a, setA] = useState(m.away_goals?.toString() ?? '');
  const local = m.starts_at ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'short' }).format(new Date(m.starts_at)).replace(' ', 'T') : '';
  const ready = !!(m.home && m.away), pens = m.stage === 'finale' && h !== '' && h === a;
  const goal = (id: string, label: string, v: string, set: (v: string) => void) => (
    <div><label className="label truncate" htmlFor={id}>{label}</label><input id={id} name={id} type="number" inputMode="numeric" min={0} max={99} value={v} onChange={(e) => set(e.target.value)} className="input text-center font-cond text-2xl" /></div>
  );
  return (
    <form className="px-[18px] pb-[calc(18px+var(--bottom))] pt-5" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => saveTournamentMatch(m.id, f), close); }}>
      <h3 className="text-lg font-semibold">{home} – {away}</h3>
      <label className="label mt-4" htmlFor="quando">{t('Giorno e ora')}</label>
      <input id="quando" name="quando" type="datetime-local" defaultValue={local} className="input" />
      {ready ? (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2.5">{goal('casa', home, h, setH)}{goal('fuori', away, a, setA)}</div>
          {pens && (
            <fieldset className="mt-3 grid grid-cols-2 gap-2.5">
              <legend className="label">{t('Rigori')}</legend>
              {(['rigori_casa', 'rigori_fuori'] as const).map((k, i) => (
                <input key={k} name={k} aria-label={`${t('Rigori')}, ${i ? away : home}`} type="number" inputMode="numeric" min={0} max={99} required
                  defaultValue={(i ? m.away_pens : m.home_pens) ?? ''} className="input text-center font-cond text-2xl" />
              ))}
            </fieldset>
          )}
          <p className="mt-2 text-sm text-muted">{m.stage === 'finale' ? t('Chi vince passa da solo al turno dopo.') : t('Lascia vuoto se non si è ancora giocata.')}</p>
        </>
      ) : <p className="mt-3 text-sm text-muted">{t('Le squadre si sanno quando finiscono le partite prima.')}</p>}
      {note}
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2.5">
        <button type="button" onClick={close} className="btn-ghost">{t('Chiudi')}</button>
        <button disabled={pending} className="btn-primary">{pending ? t('Un attimo…') : t('Salva')}</button>
      </div>
    </form>
  );
}

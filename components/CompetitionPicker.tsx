'use client';

import { useState } from 'react';
import { PRESETS } from '@/lib/competitions';

export type PickComp = { code: string; name: string; kind: string; has_upcoming: boolean };

/**
 * Scelta delle competizioni di una lega: caselle, scorciatoie per paese e filtro
 * "solo le partite delle squadre di". Manda i campi `competition` (ripetuto) e `only_teams_of`.
 */
export function CompetitionPicker({ competitions, selected, onlyTeamsOf }: { competitions: PickComp[]; selected: string[]; onlyTeamsOf: string | null }) {
  const [codes, setCodes] = useState<string[]>(selected);
  const [only, setOnly] = useState<string>(onlyTeamsOf ?? '');
  const has = (c: string) => competitions.some((x) => x.code === c);
  const toggle = (c: string) => setCodes((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]));
  const leagues = competitions.filter((c) => c.kind === 'league');
  const weekly = codes.length > 1 || (!!only && !(codes.length === 1 && codes[0] === only));

  const nameOf = (c: string) => competitions.find((x) => x.code === c)?.name ?? c;
  const isPreset = (p: (typeof PRESETS)[number]) => {
    const want = p.codes.filter(has);
    return only === p.onlyTeamsOf && want.length === codes.length && want.every((c) => codes.includes(c));
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="label">Tutto il calcio di un paese</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.filter((p) => has(p.onlyTeamsOf)).map((p) => (
            <button key={p.label} type="button" aria-pressed={isPreset(p)} className={`chip lift min-h-[44px] ${isPreset(p) ? '!border-accent !text-accent' : ''}`}
              onClick={() => { setCodes(p.codes.filter(has)); setOnly(p.onlyTeamsOf); }}>
              {p.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Campionato, coppe nazionali e le sue squadre in Europa.</p>
      </div>

      <div className="border-l-[3px] border-accent pl-3 text-sm" aria-live="polite">
        <b className="font-semibold">{codes.length ? codes.map(nameOf).join(', ') : 'Nessuna competizione scelta'}</b>
        {only && weekly && <span className="block">Solo le squadre di {nameOf(only)}</span>}
        <span className="block text-muted">{weekly ? 'Un turno a settimana, da martedì a lunedì' : 'Un turno per giornata'}</span>
      </div>

      <details>
        <summary className="flex min-h-[44px] cursor-pointer items-center text-sm underline">Scegli tu le competizioni</summary>
        <fieldset className="pt-2">
          <legend className="sr-only">Competizioni</legend>
          <div className="grid grid-cols-2 gap-x-3">
            {/* quelle senza partite in arrivo non si possono scegliere: si vedono solo se scelte o già nella lega */}
            {competitions.filter((c) => c.has_upcoming || codes.includes(c.code) || selected.includes(c.code)).map((c) => (
              <label key={c.code} className="flex min-h-[44px] items-center gap-2 text-sm">
                <input type="checkbox" name="competition" value={c.code} checked={codes.includes(c.code)} onChange={() => toggle(c.code)}
                  className="h-5 w-5 shrink-0 accent-[rgb(var(--red))]" />
                <span className="min-w-0">{c.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="label mt-3" htmlFor="only_teams_of">Partite di quali squadre</label>
        <select id="only_teams_of" name="only_teams_of" className="input" value={only} onChange={(e) => setOnly(e.target.value)}>
          <option value="">Tutte le squadre</option>
          {leagues.map((l) => <option key={l.code} value={l.code}>Solo le squadre di {l.name}</option>)}
        </select>
      </details>
    </div>
  );
}

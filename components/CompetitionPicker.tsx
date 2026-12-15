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

  return (
    <div className="space-y-3">
      <div>
        <p className="label">Settimana di un paese</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.filter((p) => has(p.onlyTeamsOf)).map((p) => (
            <button key={p.label} type="button" className="chip lift"
              onClick={() => { setCodes(p.codes.filter(has)); setOnly(p.onlyTeamsOf); }}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <fieldset>
        <legend className="label">Competizioni</legend>
        <div className="grid grid-cols-2 gap-x-3">
          {competitions.map((c) => (
            <label key={c.code} className={`flex min-h-[40px] items-center gap-2 text-sm ${!c.has_upcoming && !codes.includes(c.code) ? 'text-muted' : ''}`}>
              <input type="checkbox" name="competition" value={c.code} checked={codes.includes(c.code)}
                disabled={!c.has_upcoming && !codes.includes(c.code)} onChange={() => toggle(c.code)}
                className="h-5 w-5 shrink-0 accent-[rgb(var(--red))]" />
              <span className="min-w-0">{c.name}{!c.has_upcoming && <span className="block text-xs">senza partite in arrivo</span>}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor="only_teams_of">Partite di quali squadre</label>
        <select id="only_teams_of" name="only_teams_of" className="input" value={only} onChange={(e) => setOnly(e.target.value)}>
          <option value="">Tutte le squadre</option>
          {leagues.map((l) => <option key={l.code} value={l.code}>Solo le squadre di {l.name}</option>)}
        </select>
      </div>

      <p className="text-xs text-muted">
        {weekly
          ? 'Lega a settimane: un turno da martedì a lunedì, un Jolly a settimana.'
          : 'Lega a giornate: un turno per giornata della competizione.'}
      </p>
    </div>
  );
}

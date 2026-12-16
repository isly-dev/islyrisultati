import { getGroupData, parseMatchday } from '@/lib/group';
import { DEFAULT_RULES, isLocked, key } from '@/lib/engine';
import { fmtKickoff, teamLabel } from '@/lib/format';
import { Header, MatchdayNav } from '@/components/ui';
import { PredictionForm, type FormMatch } from './PredictionForm';
import { getT } from '@/lib/lang';

export default async function Pronostici({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ g?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getT();
  const d = await getGroupData(id);
  const md = parseMatchday(sp.g, d.open, d.matchdays);
  const rules = { ...DEFAULT_RULES, ...d.group.rules };

  const mine = new Map(d.predictions.filter((p) => p.user_id === d.me.userId).map((p) => [p.match_id, p]));
  const list: FormMatch[] = d.matches
    .filter((m) => m.matchday === md)
    .map((m) => {
      const p = mine.get(m.id);
      const s = d.engine.scored.get(key(d.me.userId, m.id));
      return {
        id: m.id,
        // nelle leghe settimanali si mescolano competizioni: si dice quale
        kickoff: d.competition.weekly ? `${fmtKickoff(m.kickoff, t.lang)} · ${d.competition.nameOf(m.competition)}` : fmtKickoff(m.kickoff, t.lang),
        locked: isLocked(m),
        status: m.status,
        minute: m.minute ?? null,
        home: { name: teamLabel(m.home, t), tla: m.home?.tla ?? null },
        away: { name: teamLabel(m.away, t), tla: m.away?.tla ?? null },
        result: m.home_score != null && m.away_score != null ? [m.home_score, m.away_score] : null,
        pred: p ? [p.home, p.away] : null,
        joker: p?.is_joker ?? false,
        pts: s?.pts ?? null,
        contrarian: s?.contrarian ?? false,
      };
    });

  return (
    <main>
      <Header title={t('Pronostici')} subtitle={d.competition.name} back={`/g/${id}`} />
      <MatchdayNav base={`/g/${id}/pronostici`} md={md} list={d.matchdays} label={d.roundLabel(md)} />
      <PredictionForm key={md} groupId={id} matches={list} jokerEnabled={rules.joker} />
      <p className="mt-4 text-center text-xs text-muted">
        {t('Esatto')} {rules.exact} · {t('Differenza')} {rules.diff} · {t('Esito')} {rules.tendency}
        {rules.joker && ` · ${t('Jolly ×2')}`}
        {rules.contrarian > 0 && ` · ${t('Controcorrente')} +${rules.contrarian}`}
      </p>
    </main>
  );
}

import { getGroupData } from '@/lib/group';
import { Header } from '@/components/ui';
import { getT } from '@/lib/lang';
import { ordinal } from '@/lib/i18n';

export default async function Statistiche({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const d = await getGroupData(id);
  const s = d.engine.stats.get(d.me.userId)!;
  const st = d.engine.standings.find((x) => x.userId === d.me.userId)!;
  const hits = s.exact + s.diff + s.tendency;
  const pct = s.scoredPredictions ? Math.round((hits / s.scoredPredictions) * 100) : 0;

  const played = d.matchdays.filter((md) => d.statusOf(md) !== 'future');
  const series = played.map((md) => s.byMatchday[md] ?? 0);
  const avg = played.map((md) => {
    const tot = d.members.reduce((a, m) => a + d.ptsOf(m.userId, md), 0);
    return d.members.length ? tot / d.members.length : 0;
  });
  const best = played.length ? Math.max(...series) : 0;
  const wins = played.filter((md) => {
    const top = Math.max(...d.members.map((m) => d.ptsOf(m.userId, md)));
    return top > 0 && d.ptsOf(d.me.userId, md) === top;
  }).length;

  const r = 54, c = 2 * Math.PI * r;
  return (
    <main>
      <Header title={t('Le tue statistiche')} subtitle={d.seasonText} back={`/g/${id}`} />

      <div className="card mb-3 flex items-center gap-4">
        <div className="relative h-32 w-32 shrink-0">
          <svg viewBox="0 0 128 128" className="-rotate-90">
            <circle cx="64" cy="64" r={r} stroke="rgb(var(--rule))" strokeWidth="12" fill="none" />
            <circle cx="64" cy="64" r={r} stroke="rgb(var(--red))" strokeWidth="12" fill="none" strokeLinecap="round"
              strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div><p className="font-cond text-4xl font-extrabold">{pct}%</p><p className="text-[10px] text-muted">{t('a punti')}</p></div>
          </div>
        </div>
        <div className="flex-1 space-y-2 text-sm">
          <Line color="bg-accent" label={t('Esatti')} v={s.exact} />
          <Line color="bg-ink" label={t('Differenza')} v={s.diff} />
          <Line color="bg-muted" label={t('Esito')} v={s.tendency} />
          <Line color="bg-line" label={t('Sbagliati')} v={s.miss} />
        </div>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <Tile v={st.total} l={t('Punti totali')} />
        <Tile v={ordinal(st.rank, t.lang)} l={t('Posizione')} />
        <Tile v={best} l={t('Miglior giornata')} />
        <Tile v={wins} l={t('Giornate vinte')} />
        <Tile v={s.jokerHits} l={t('Jolly a segno')} />
        <Tile v={s.contrarian} l={t('Controcorrente')} />
      </div>

      <div className="card">
        <p className="mb-3 text-sm font-semibold">{t('Punti per giornata')} <span className="text-muted">{t('vs media gruppo')}</span></p>
        <Chart series={series} avg={avg} labels={played} empty={t('Il grafico appare dopo due giornate.')} />
      </div>
      {s.bonus > 0 && <p className="mt-3 text-center text-sm text-muted">{t('+{n} punti dalle domande bonus', { n: s.bonus })}</p>}
    </main>
  );
}

function Line({ color, label, v }: { color: string; label: string; v: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`h-2.5 w-2.5 ${color}`} />
      <span className="flex-1 text-muted">{label}</span>
      <span className="font-bold">{v}</span>
    </div>
  );
}

function Tile({ v, l }: { v: number | string; l: string }) {
  return (
    <div className="card px-2 py-3 text-center">
      <p className="font-cond text-3xl font-bold tabular-nums">{v}</p>
      <p className="text-[11px] text-muted">{l}</p>
    </div>
  );
}

function Chart({ series, avg, labels, empty }: { series: number[]; avg: number[]; labels: number[]; empty: string }) {
  if (series.length < 2) return <p className="text-sm text-muted">{empty}</p>;
  const W = 320, H = 140, pad = 16;
  const max = Math.max(1, ...series, ...avg);
  const x = (i: number) => pad + (i * (W - 2 * pad)) / (series.length - 1);
  const y = (v: number) => H - pad - (v / max) * (H - 2 * pad);
  const path = (arr: number[]) => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${path(series)} L${x(series.length - 1)},${H - pad} L${x(0)},${H - pad} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H + 14}`} className="w-full">
      <defs>
        <linearGradient id="g" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="rgb(var(--red))" stopOpacity=".18" />
          <stop offset="1" stopColor="rgb(var(--red))" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#g)" />
      <path d={path(avg)} stroke="rgb(var(--mut))" strokeWidth="1.5" strokeDasharray="4 4" fill="none" />
      <path d={path(series)} stroke="rgb(var(--red))" strokeWidth="2.5" fill="none" strokeLinejoin="round" />
      {series.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="3" fill="rgb(var(--red))" />)}
      {labels.map((l, i) => (series.length <= 12 || i % 3 === 0) && (
        <text key={l} x={x(i)} y={H + 10} fontSize="9" fill="rgb(var(--mut))" textAnchor="middle">{l}</text>
      ))}
    </svg>
  );
}

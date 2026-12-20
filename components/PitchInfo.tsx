import Link from 'next/link';
import { featureLabel, photoUrl } from '@/lib/booking';
import { euro, romeDate } from '@/lib/format';
import { getT } from '@/lib/lang';
import { dayRange, signupOpen, type TournamentRow } from '@/lib/tournament';

/** Foto (se ci sono), servizi e descrizione di un campo. */
export async function PitchInfo({ photos = [], features = [], description }: { photos?: string[]; features?: string[]; description?: string | null }) {
  const t = await getT();
  return (
    <>
      {photos.length > 0 && (
        <div className="-mx-[18px] mb-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-[18px] [scrollbar-width:none]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photos.map((p, i) => <img key={p} src={photoUrl(p)} alt={t('Foto {n} di {totale}', { n: i + 1, totale: photos.length })} loading={i ? 'lazy' : 'eager'}
            className="h-[200px] w-[85%] shrink-0 snap-center border border-line object-cover [border-radius:14px]" />)}
        </div>
      )}
      {features.length > 0 && (
        <ul aria-label={t('Cosa c\'è')} className="mb-3 flex flex-wrap gap-1.5">
          {features.map((f) => { const l = featureLabel(f); return l && <li key={f} className="chip !min-h-0 py-1 text-sm">{t(l)}</li>; })}
        </ul>
      )}
      {description && <p className="mb-3 whitespace-pre-line text-[15px]">{description}</p>}
    </>
  );
}

/** Tornei in elenco: nome, campo, giorni, posti. */
export async function TournamentList({ items, showPitch = true }: { items: TournamentRow[]; showPitch?: boolean }) {
  const t = await getT();
  const today = romeDate();
  return (
    <div className="card overflow-hidden !p-0">
      {items.map((x) => (
        <Link key={x.id} href={`/tornei/${x.id}`} className="flex min-h-[64px] items-center justify-between gap-3 border-t border-line px-3.5 py-2.5 first:border-0">
          <span className="min-w-0">
            <b className="block truncate font-semibold">{x.name}</b>
            <small className="block text-sm text-muted">{[dayRange(x.starts_on, x.ends_on, t.lang), showPitch && `${x.pitch.name}, ${x.pitch.city}`, t('{n} contro {n}', { n: x.team_size }), x.fee > 0 && t('{prezzo} a squadra', { prezzo: euro(x.fee, t.lang) })].filter(Boolean).join(' · ')}</small>
            <small className={`block text-sm font-semibold ${signupOpen(x, today) ? 'text-accent' : 'text-muted'}`}>
              {signupOpen(x, today) ? t('Iscrizioni aperte: {n} su {totale} squadre', { n: x.teams, totale: x.max_teams }) : t('Iscrizioni chiuse')}
            </small>
          </span>
          <span aria-hidden className="font-cond text-2xl">›</span>
        </Link>
      ))}
    </div>
  );
}

import { Fragment } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Header, Section } from '@/components/ui';
import { TournamentForm } from '@/components/TournamentForm';
import { telHref } from '@/lib/booking';
import { getTournament, isId } from '@/lib/bookingServer';
import { euro, romeDate } from '@/lib/format';
import { cleanName } from '@/lib/pickup';
import { viewer } from '@/lib/pickupServer';
import { getT, pageTitle } from '@/lib/lang';
import { dayRange, signupOpen } from '@/lib/tournament';
import { JoinTeam, RemoveTeam } from './controls';
import { Schedule } from './Schedule';

export const generateMetadata = pageTitle('Torneo');

/** Un torneo: si legge senza account, per iscrivere la squadra si entra. */
export default async function TournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  const [t, who] = await Promise.all([getT(), viewer()]);
  const x = await getTournament(id, who.userId);
  if (!x) notFound();
  const today = romeDate(), open = signupOpen(x, today);
  const facts = [
    [t('Quando'), dayRange(x.starts_on, x.ends_on, t.lang)],
    [t('Squadre da'), t('{n} giocatori', { n: x.team_size })],
    [t('Quota'), x.fee ? t('{prezzo} a squadra, al campo', { prezzo: euro(x.fee, t.lang) }) : t('Gratis')],
    [t('Iscrizioni'), x.cancelled ? t('Torneo annullato') : open ? t('Fino al {giorno}', { giorno: dayRange(x.signup_until, x.signup_until, t.lang) }) : t('Chiuse')],
    ...(x.prize ? [[t('Premi'), x.prize]] : []),
  ];
  return (
    <main>
      <Header title={x.name} back={x.manager ? `/gestore/tornei?campo=${x.pitch.id}` : `/campi/${x.pitch.id}`} />
      <Link href={`/campi/${x.pitch.id}`} className="mb-3 block text-[15px] font-semibold text-accent">{x.pitch.name}, {x.pitch.city} ›</Link>
      <dl className="card grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
        {facts.map(([k, v]) => <Fragment key={k}><dt className="text-muted">{k}</dt><dd className="font-semibold">{v}</dd></Fragment>)}
      </dl>
      {x.description && <p className="mt-4 whitespace-pre-line text-[15px]">{x.description}</p>}

      <Section right={`${x.teams.length}/${x.max_teams}`}>{t('Squadre iscritte')}</Section>
      {!x.teams.length && <p className="text-muted">{t('Ancora nessuna. Iscrivi la tua per prima.')}</p>}
      <ol>
        {x.teams.map((s, i) => (
          <li key={s.id} className="flex min-h-[52px] items-center justify-between gap-3 border-b border-line py-2">
            <span className="min-w-0"><b className="font-semibold">{i + 1}. {s.name}</b>
              <small className="block text-sm text-muted">{s.captain}{s.phone && <> · <a href={telHref(s.phone)} className="underline">{s.phone}</a></>}</small></span>
            {(x.manager || s.id === x.mine) && !x.matches.length && <RemoveTeam id={x.id} team={s.id} label={x.manager && s.id !== x.mine ? t('Togli') : t('Ritira')} />}
          </li>
        ))}
      </ol>

      <div className="mt-6">
        {x.mine ? !x.matches.length && <p className="card font-semibold">{t('La tua squadra è iscritta. Il campo ti chiama per il calendario delle partite.')}</p>
          : open && !x.manager && !x.matches.length && (who.userId ? <JoinTeam id={x.id} name={cleanName(who.username)} />
            : <Link href={`/login?next=${encodeURIComponent(`/tornei/${x.id}`)}`} className="btn-primary w-full">{t('Entra e iscrivi la squadra')}</Link>)}
      </div>
      <Schedule x={{ ...x, teams: x.teams.map(({ id, name }) => ({ id, name })) }} />
      {x.pitch.phone && <p className="mt-6 text-[15px] text-muted">{t('Domande?')} <a className="font-semibold text-ink underline" href={telHref(x.pitch.phone)}>{t('Chiama il {numero}', { numero: x.pitch.phone })}</a></p>}

      {x.manager && (
        <details className="card mt-6">
          <summary className="cursor-pointer font-semibold">{t('Modifica il torneo')}</summary>
          <div className="mt-4"><TournamentForm pitch={x.pitch.id} tournament={x} today={today} /></div>
        </details>
      )}
    </main>
  );
}

import Link from 'next/link';
import { Shirt } from '@/components/Turf';
import { Join, ShareButton } from '@/app/p/[code]/controls';
import { fmtDay, fmtTime, inline, nearDay } from '@/lib/format';
import { lineup, missingText, share, type Pickup } from '@/lib/pickup';
import type { LastPickup } from '@/lib/pickupServer';
import { getT } from '@/lib/lang';
import type { T } from '@/lib/i18n';

/** Quello che riguarda me e che il conto delle maglie non dice. */
function myStatus(p: Pickup, userId: string, t: T) {
  const me = p.players.find((x) => x.user_id === userId);
  return me && !me.going ? t('Hai detto che non vieni') : me && lineup(p).waiting.includes(me) ? t('Sei in lista d\'attesa') : null;
}

/** Una maglia per posto: la tua accesa, vuote quelle che mancano. small: in fila, per le righe delle altre partite. */
function Shirts({ p, userId, small }: { p: Pickup; userId: string; small?: boolean }) {
  const l = lineup(p);
  return (
    <div className={small ? 'mt-1 flex flex-wrap gap-0.5' : 'mx-auto flex max-w-[360px] flex-wrap justify-center gap-y-1'} aria-hidden>
      {Array.from({ length: p.size }, (_, i) => {
        const x = l.playing[i];
        return <span key={i} className={small ? '' : p.size === 10 ? 'w-[10%]' : 'w-[12.5%]'}><Shirt width={small ? 14 : undefined} look={!x ? 'vuoto' : x.user_id === userId ? 'tu' : l.teams[0].includes(x) ? 'chiari' : 'scuri'} /></span>;
      })}
    </div>
  );
}

/** In pagina iniziale: chi c'è, e il prossimo passo con un tocco. */
export async function PickupCard({ p, userId }: { p: Pickup; userId: string }) {
  const t = await getT();
  const l = lineup(p), me = p.players.find((x) => x.user_id === userId);
  const when = `${fmtDay(p.kickoff, t.lang)}, ${fmtTime(p.kickoff)}`;
  const open = !p.cancelled && +new Date(p.kickoff) > Date.now();
  return (
    <section aria-label={when}>
      <Link href={`/p/${p.code}`} className="block">
        <span className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-3">
          <span>
            <b className="block text-lg font-semibold leading-tight">{nearDay(p.kickoff, t)}, {fmtTime(p.kickoff)}</b>
            <small className="text-sm opacity-85">{[p.place ?? t('Campo da decidere'), p.booking?.status === 'confirmed' ? t('Prenotato') : p.booking?.status === 'requested' && t('In attesa del gestore'), myStatus(p, userId, t)].filter(Boolean).join(' · ')}</small>
          </span>
          <span className="font-cond text-[30px] font-bold leading-none tabular-nums">{l.playing.length}/{p.size}</span>
        </span>
        <span className="block px-3 pb-3.5 pt-1"><Shirts p={p} userId={userId} /></span>
      </Link>
      {open && (me && !me.going ? <div className="px-3.5 pb-3.5 [&_[role=alert]]:text-inherit"><Join code={p.code} name={me.name} full={l.missing <= 0} /></div>
        : l.missing > 0 && <div className="-mt-1 px-3.5 pb-3.5"><ShareButton main path={`/p/${p.code}`} text={`${t('Calcetto')} ${inline(when, t.lang)}${p.place ? `, ${p.place}` : ''}. ${missingText(l.missing, t)}: ${t('rispondi qui')}`} /></div>)}
    </section>
  );
}

/** La prossima partita in grande: quando, dove e quante maglie mancano. */
export async function PickupHero({ p, userId }: { p: Pickup; userId: string }) {
  const t = await getT();
  const l = lineup(p);
  const each = share(p.price, p.size, t.lang);
  const [day, ...date] = fmtDay(p.kickoff, t.lang).split(' ');
  const status = myStatus(p, userId, t) ?? missingText(l.missing, t);
  return (
    <section className="turf -mx-[18px] px-[18px] pb-6 pt-5 text-center">
      <h2 className="display text-[clamp(40px,12vw,50px)]">{day}<br />{t('si gioca')}</h2>
      <div className="mt-5"><Shirts p={p} userId={userId} /></div>
      <p className="mb-4 mt-3 leading-snug"><b>{status}</b><br />{[t('{giorno} alle {ora}', { giorno: date.join(' '), ora: fmtTime(p.kickoff) }), p.place, each && t('{prezzo} a testa', { prezzo: each }).replaceAll(' ', '\u00a0')].filter(Boolean).join(', ')}</p>
      <Link href={`/p/${p.code}`} className="btn-primary w-full">{l.missing ? t('Invita chi manca') : t('Guarda le squadre')}</Link>
    </section>
  );
}

export async function PickupRow({ p, userId }: { p: Pickup; userId: string }) {
  const t = await getT();
  return (
    <Link href={`/p/${p.code}`} className="lift my-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
      <span>
        <b className="block font-semibold">{nearDay(p.kickoff, t)}, {fmtTime(p.kickoff)}</b>
        <small className="text-sm text-muted">{[t('Calcetto'), p.place ?? t('Campo da decidere'), myStatus(p, userId, t)].filter(Boolean).join(' · ')}</small>
      </span>
      <span className="font-cond text-2xl tabular-nums">{lineup(p).playing.length}/{p.size}</span>
    </Link>
  );
}

/** In pagina iniziale, sotto la prima partita: le altre, una riga per una. */
export async function PickupLine({ p, userId }: { p: Pickup; userId: string }) {
  const t = await getT();
  return (
    <Link href={`/p/${p.code}`} className="flex min-h-[60px] items-center justify-between gap-3 border-t border-white/20 px-3.5 py-2">
      <span className="min-w-0">
        <b className="block font-semibold">{nearDay(p.kickoff, t)}, {fmtTime(p.kickoff)}</b>
        <small className="block text-sm opacity-85">{[p.place ?? t('Campo da decidere'), myStatus(p, userId, t)].filter(Boolean).join(' · ')}</small>
        <Shirts p={p} userId={userId} small />
      </span>
      <span className="font-cond text-2xl tabular-nums">{lineup(p).playing.length}/{p.size}</span>
    </Link>
  );
}

/** Chi ha organizzato l'ultima riparte da quella: giorno, ora, campo e giocatori sono già scelti. */
export async function ReplayCard({ p }: { p: LastPickup }) {
  const t = await getT();
  return (
    <section aria-label={t('Rigioca')} className="flex items-center justify-between gap-3 border-t border-white/20 px-3.5 py-3 first:border-0">
      <span className="min-w-0">
        <b className="block font-semibold">{t('Si rigioca?')}</b>
        <small className="block text-sm opacity-85">{[fmtDay(p.kickoff, t.lang), p.place].filter(Boolean).join(' · ')}</small>
      </span>
      <Link href={`/partitella/nuova?rigioca=${p.code}`} className="btn-primary shrink-0">{t('Rigioca')}</Link>
    </section>
  );
}

import Link from 'next/link';
import { Shirt } from '@/components/Turf';
import { Join, ShareButton } from '@/app/p/[code]/controls';
import { fmtDay, fmtTime, inline, nearDay, shortDay } from '@/lib/format';
import { lineup, missingText, share, type Pickup } from '@/lib/pickup';
import type { LastPickup } from '@/lib/pickupServer';
import { getT } from '@/lib/lang';
import type { T } from '@/lib/i18n';

/** Quello che riguarda me e che il conto delle maglie non dice. */
function myStatus(p: Pickup, userId: string, t: T) {
  const me = p.players.find((x) => x.user_id === userId);
  return me && !me.going ? t('Hai detto che non vieni') : me && lineup(p).waiting.includes(me) ? t('Sei in lista d\'attesa') : null;
}

/** Una maglia per posto: la tua accesa, vuote quelle che mancano. width: in fila, larghe così; senza, grandi e centrate. */
function Shirts({ p, userId, width }: { p: Pickup; userId: string; width?: number }) {
  const l = lineup(p);
  return (
    <div className={width ? 'mt-1.5 flex flex-wrap gap-0.5' : 'mx-auto flex max-w-[360px] flex-wrap justify-center gap-y-1'} aria-hidden>
      {Array.from({ length: p.size }, (_, i) => {
        const x = l.playing[i];
        return <span key={i} className={width ? '' : p.size === 10 ? 'w-[10%]' : 'w-[12.5%]'}><Shirt width={width} look={!x ? 'vuoto' : x.user_id === userId ? 'tu' : l.teams[0].includes(x) ? 'chiari' : 'scuri'} /></span>;
      })}
    </div>
  );
}

/** Giorno e ora in un riquadro, come in un calendario. */
function When({ iso, t, time = true }: { iso: string; t: T; time?: boolean }) {
  return (
    <span className="grid min-w-[66px] place-items-center rounded-[10px] bg-black/20 px-2 py-1.5 text-center leading-tight">
      <b className="block text-[14px] font-semibold">{shortDay(iso, t)}</b>
      {time && <b className="block font-cond text-[24px] tabular-nums">{fmtTime(iso)}</b>}
    </span>
  );
}

/** Quanti sono su quanti posti. */
function Count({ p }: { p: Pickup }) {
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full bg-black/20 px-2.5 py-1 font-cond text-[22px] font-bold leading-none tabular-nums">
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><circle cx="17" cy="9" r="2.8" /><path d="M16 14.2c3.2.2 5.5 2.4 5.5 5.8" /></svg>
      {lineup(p).playing.length}/{p.size}
    </span>
  );
}

/** La riga di una partita: riquadro con giorno e ora, campo e maglie, quanti sono. */
function Head({ p, userId, t, shirt, extra }: { p: Pickup; userId: string; t: T; shirt: number; extra?: (string | false | null)[] }) {
  return (
    <>
      <When iso={p.kickoff} t={t} />
      <span className="min-w-0">
        <b className="flex items-center gap-1 font-semibold leading-tight">
          <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" className="shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M12 22s7-6.6 7-12a7 7 0 1 0-14 0c0 5.4 7 12 7 12Z" /><circle cx="12" cy="10" r="2.5" /></svg>
          <span className="truncate">{p.place ?? t('Campo da decidere')}</span>
        </b>
        {[...(extra ?? []), myStatus(p, userId, t)].filter(Boolean).length > 0 && <small className="block text-sm opacity-85">{[...(extra ?? []), myStatus(p, userId, t)].filter(Boolean).join(' · ')}</small>}
        <Shirts p={p} userId={userId} width={shirt} />
      </span>
      <Count p={p} />
    </>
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
      <Link href={`/p/${p.code}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-3.5">
        <Head p={p} userId={userId} t={t} shirt={p.size > 10 ? 15 : 20}
          extra={[p.booking?.status === 'confirmed' ? t('Prenotato') : p.booking?.status === 'requested' && t('In attesa del gestore')]} />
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
    <Link href={`/p/${p.code}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-t border-white/20 px-3.5 py-2.5">
      <Head p={p} userId={userId} t={t} shirt={14} />
    </Link>
  );
}

/** Ultimi risultati: chiari contro scuri, col risultato segnato da chi ha organizzato. */
export async function ResultLine({ p }: { p: Pickup }) {
  const t = await getT();
  const [a, b] = p.score ?? [0, 0];
  return (
    <Link href={`/p/${p.code}`} className="grid min-h-[56px] grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2 border-t border-line px-3 py-2 first:border-0">
      <span className="min-w-[52px] rounded-[8px] bg-tint px-1 py-1 text-center text-[12px] font-semibold leading-tight">{shortDay(p.kickoff, t)}</span>
      <span className="flex min-w-0 items-center justify-end gap-1.5 font-semibold"><span className="truncate">{t('Chiari')}</span><Shirt look="chiari" width={18} /></span>
      <b className="rounded-[8px] bg-tint px-2 py-0.5 font-cond text-[24px] leading-none tabular-nums text-accent">{a}–{b}</b>
      <span className="flex min-w-0 items-center gap-1.5 font-semibold"><Shirt look="scuri" width={18} /><span className="truncate">{t('Scuri')}</span></span>
      <span aria-hidden className="font-cond text-2xl">›</span>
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

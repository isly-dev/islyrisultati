import Link from 'next/link';
import { Shirt } from '@/components/Turf';
import { fmtDay, fmtTime } from '@/lib/format';
import { lineup, missingText, share, type Pickup } from '@/lib/pickup';
import { getT } from '@/lib/lang';

/** La prossima partita in grande: quando, dove e quante maglie mancano. */
export async function PickupHero({ p, userId }: { p: Pickup; userId: string }) {
  const t = await getT();
  const l = lineup(p);
  const each = share(p.price, p.size, t.lang);
  const me = p.players.find((x) => x.user_id === userId);
  const waiting = !!me && l.waiting.includes(me);
  const [day, ...date] = fmtDay(p.kickoff, t.lang).split(' ');
  const status = me && !me.going ? t('Hai detto che non vieni') : waiting ? t('Sei in lista d\'attesa') : missingText(l.missing, t);
  return (
    <section className="turf -mx-[18px] px-[18px] pb-6 pt-5 text-center">
      <h2 className="display text-[clamp(40px,12vw,50px)]">{day}<br />{t('si gioca')}</h2>
      <div className="mx-auto mt-5 flex max-w-[360px] flex-wrap justify-center gap-y-1" aria-hidden>
        {Array.from({ length: p.size }, (_, i) => {
          const x = l.playing[i];
          return <span key={i} className={p.size === 10 ? 'w-[10%]' : 'w-[12.5%]'}><Shirt look={!x ? 'vuoto' : x === me ? 'tu' : l.teams[0].includes(x) ? 'chiari' : 'scuri'} /></span>;
        })}
      </div>
      <p className="mb-4 mt-3 leading-snug"><b>{status}</b><br />{[t('{giorno} alle {ora}', { giorno: date.join(' '), ora: fmtTime(p.kickoff) }), p.place, each && t('{prezzo} a testa', { prezzo: each }).replaceAll(' ', '\u00a0')].filter(Boolean).join(', ')}</p>
      <Link href={`/p/${p.code}`} className="btn-primary w-full">{l.missing ? t('Invita chi manca') : t('Guarda le squadre')}</Link>
    </section>
  );
}

export async function PickupRow({ p }: { p: Pickup }) {
  const t = await getT();
  return (
    <Link href={`/p/${p.code}`} className="lift my-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
      <span>
        <b className="block font-semibold">{fmtDay(p.kickoff, t.lang)}, {fmtTime(p.kickoff)}</b>
        <small className="text-sm text-muted">{p.place ?? t('Campo da decidere')}</small>
      </span>
      <span className="font-cond text-2xl tabular-nums">{lineup(p).playing.length}/{p.size}</span>
    </Link>
  );
}

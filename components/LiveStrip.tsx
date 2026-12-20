import Link from 'next/link';
import { Minute } from '@/components/Minute';
import { Kit } from '@/components/ui';
import type { LiveMatch } from '@/lib/homeServer';
import { getT } from '@/lib/lang';

/** In pagina iniziale, solo mentre si gioca: le partite in corso delle tue leghe, con sigle e colori. Tocco: la partita nella lega. */
export async function LiveStrip({ matches }: { matches: LiveMatch[] }) {
  const t = await getT();
  return (
    <section aria-labelledby="diretta" className="card mt-4 overflow-hidden !p-0">
      <h2 id="diretta" className="flex items-center gap-2 px-3.5 pb-2 pt-3 font-cond text-[15px] font-bold uppercase text-accent">
        <i aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-accent" />{t('In diretta')}
      </h2>
      {matches.map((m) => (
        <Link key={m.id} href={`/g/${m.groupId}/panoramica/${m.id}`}
          className="grid min-h-[56px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 border-t border-line px-3.5 py-2 font-semibold">
          <span className="flex min-w-0 items-center justify-end gap-2"><span className="truncate">{m.home.name}</span><Kit tla={m.home.tla} name={m.home.name} /></span>
          <span className="min-w-[64px] text-center">
            <b className="block font-cond text-[26px] leading-none tabular-nums">{m.h}–{m.a}</b>
            <small className="block text-xs text-accent"><Minute id={m.id} minute={m.minute} text={m.minute ?? m.label} /></small>
          </span>
          <span className="flex min-w-0 items-center gap-2"><Kit tla={m.away.tla} name={m.away.name} /><span className="truncate">{m.away.name}</span></span>
        </Link>
      ))}
    </section>
  );
}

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
      <div className="flex items-center justify-between gap-2 px-3.5 pb-2 pt-3">
        <h2 id="diretta" className="flex items-center gap-2 font-cond text-[17px] font-bold uppercase">
          <span className="flex items-center gap-1.5 rounded-full bg-accent px-2 py-0.5 text-[13px] text-[rgb(var(--on))]"><i aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />{t('Live')}</span>
          {t('Risultati in diretta')}
        </h2>
        <Link href="/partite#adesso" className="flex min-h-[44px] items-center text-sm font-semibold text-accent">{t('Vedi tutti')} ›</Link>
      </div>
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

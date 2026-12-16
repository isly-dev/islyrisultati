import Link from 'next/link';
import { dayPart } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { getT } from '@/lib/lang';

export const longDay = (day: string, lang: Lang) => dayPart(day, lang, { weekday: 'long', day: 'numeric', month: 'long' });

/** Striscia di giorni da scorrere col dito. */
export async function DayStrip({ days, active, href }: { days: string[]; active: string; href: (day: string) => string }) {
  const t = await getT();
  return (
    <nav aria-label={t('Giorno')} className="-mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-2 pt-1 [scrollbar-width:none]">
      {days.map((d) => (
        <Link key={d} href={href(d)} replace scroll={false} aria-current={d === active ? 'date' : undefined} aria-label={longDay(d, t.lang)}
          className={`grid h-[60px] w-[60px] shrink-0 place-content-center border text-center text-sm font-semibold leading-tight [border-radius:12px] ${d === active ? 'border-accent bg-accent text-[rgb(var(--on))]' : 'border-line bg-paper'}`}>
          {dayPart(d, t.lang, { weekday: 'short' })}<b className="text-lg">{dayPart(d, t.lang, { day: 'numeric' })}</b>
        </Link>
      ))}
    </nav>
  );
}

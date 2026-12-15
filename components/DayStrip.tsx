import Link from 'next/link';

const part = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', ...o }).format(new Date(`${day}T12:00:00Z`));
export const longDay = (day: string) => part(day, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase());

/** Striscia di giorni da scorrere col dito. */
export function DayStrip({ days, active, href }: { days: string[]; active: string; href: (day: string) => string }) {
  return (
    <nav aria-label="Giorno" className="-mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-2 pt-1 [scrollbar-width:none]">
      {days.map((d) => (
        <Link key={d} href={href(d)} replace scroll={false} aria-current={d === active ? 'date' : undefined} aria-label={longDay(d)}
          className={`grid h-[60px] w-[60px] shrink-0 place-content-center border text-center text-sm font-semibold leading-tight [border-radius:12px] ${d === active ? 'border-accent bg-accent text-[rgb(var(--on))]' : 'border-line bg-paper'}`}>
          {part(d, { weekday: 'short' }).replace(/^./, (c) => c.toUpperCase())}<b className="text-lg">{part(d, { day: 'numeric' })}</b>
        </Link>
      ))}
    </nav>
  );
}

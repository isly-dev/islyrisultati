import Link from 'next/link';
import type { ReactNode } from 'react';
import { kitColors } from '@/lib/kits';

/** Striscia con i colori sociali della squadra. */
export function Kit({ tla, name }: { tla: string | null; name: string }) {
  const [a, b] = kitColors(tla, name);
  return <span aria-hidden className="h-[26px] w-2 shrink-0 border border-line" style={{ background: `linear-gradient(90deg, ${a} 50%, ${b} 50%)` }} />;
}

export function Avatar({ name, url, size = 30 }: { name: string; url?: string | null; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className="shrink-0 object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span className="grid shrink-0 place-items-center bg-tint font-cond font-bold text-ink" style={{ width: size, height: size, fontSize: size * 0.46 }}>
      {name.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function Header({ title, subtitle, back }: { title: string; subtitle?: string; back?: string }) {
  return (
    <header className="sticky top-0 z-20 -mx-[18px] -mt-[var(--top)] mb-3 flex items-center gap-2 border-b border-ink bg-paper px-[18px] pb-3 pt-[calc(12px+var(--top))]">
      {back && <Link href={back} className="-ml-2 grid h-10 w-10 place-items-center text-2xl" aria-label="Indietro">←</Link>}
      <h1 className="flex-1 font-cond text-2xl font-extrabold uppercase leading-none">{title}</h1>
      {subtitle && <span className="text-sm text-muted">{subtitle}</span>}
    </header>
  );
}

export function Meter({ value, total }: { value: number; total: number }) {
  return (
    <span className="mt-2 flex gap-[3px]">
      {Array.from({ length: total }, (_, i) => <i key={i} className={`h-1.5 flex-1 ${i < value ? 'bg-ink' : 'bg-line'}`} />)}
    </span>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <div className="-mx-[18px] mb-2 flex overflow-x-auto border-b border-line px-[18px]">
      {items.map((t) => (
        <Link key={t.key} href={t.href}
          className={`whitespace-nowrap border-b-[3px] px-3 py-3 font-cond text-base font-bold uppercase tracking-wide ${t.key === active ? 'border-accent text-ink' : 'border-transparent text-muted'}`}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function Move({ delta }: { delta: number }) {
  if (delta > 0) return <span className="ml-0.5 text-[11px] font-bold text-up">▲{delta}</span>;
  if (delta < 0) return <span className="ml-0.5 text-[11px] font-bold text-accent">▼{-delta}</span>;
  return null;
}

export function MatchdayNav({ base, md, list, label }: { base: string; md: number; list: number[]; label?: string }) {
  const i = list.indexOf(md);
  const prev = list[i - 1], next = list[i + 1];
  const sep = base.includes('?') ? '&' : '?';
  return (
    <div className="mb-2 flex items-center justify-between border-b border-line py-2 font-cond text-lg font-bold uppercase">
      {prev ? <Link href={`${base}${sep}g=${prev}`} className="grid h-9 w-11 place-items-center text-xl" aria-label="Giornata precedente">‹</Link> : <span className="w-11" />}
      <span>{label ?? `Giornata ${md}`}</span>
      {next ? <Link href={`${base}${sep}g=${next}`} className="grid h-9 w-11 place-items-center text-xl" aria-label="Giornata successiva">›</Link> : <span className="w-11" />}
    </div>
  );
}

export function Section({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="section"><span>{children}</span>{right && <span className="text-muted">{right}</span>}</div>;
}

/** Riga cliccabile della home: testo a sinistra, numero grande a destra. */
export function Entry({ href, title, sub, big, red }: { href: string; title: string; sub: string; big: ReactNode; red?: boolean }) {
  return (
    <Link href={href} className="lift my-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
      <span><b className="block font-semibold">{title}</b><small className="text-sm text-muted">{sub}</small></span>
      <span className={`font-cond text-[30px] font-bold leading-none tabular-nums ${red ? 'text-accent' : ''}`}>{big}</span>
    </Link>
  );
}

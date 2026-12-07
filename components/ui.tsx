import Link from 'next/link';
import type { ReactNode } from 'react';

function hue(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

/** Badge squadra generico (nessun logo ufficiale): sigla su colore derivato dal nome. */
export function TeamBadge({ tla, name, size = 36 }: { tla: string | null; name: string; size?: number }) {
  const h = hue(name);
  return (
    <div
      className="grid place-items-center rounded-full font-extrabold tracking-tight text-white ring-1 ring-white/10"
      style={{
        width: size, height: size, fontSize: size * 0.3,
        background: `linear-gradient(145deg, hsl(${h} 65% 42%), hsl(${(h + 40) % 360} 60% 22%))`,
      }}
      aria-hidden
    >
      {(tla ?? name.slice(0, 3)).toUpperCase()}
    </div>
  );
}

export function Avatar({ name, url, size = 32, ring }: { name: string; url?: string | null; size?: number; ring?: string }) {
  const h = hue(name);
  const initials = name.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className={`rounded-full object-cover ${ring ?? ''}`} style={{ width: size, height: size }} />;
  }
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full font-bold text-white ${ring ?? ''}`}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${h} 45% 32%)` }}
    >
      {initials || '?'}
    </div>
  );
}

export function Header({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: string; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 -mx-4 mb-4 flex items-center gap-3 bg-bg/85 px-4 py-3 backdrop-blur">
      {back ? (
        <Link href={back} className="grid h-9 w-9 place-items-center rounded-full bg-card text-lg" aria-label="Indietro">←</Link>
      ) : <div className="w-9" />}
      <div className="flex-1 text-center">
        <h1 className="text-lg font-bold leading-tight">{title}</h1>
        {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
      </div>
      <div className="flex w-9 justify-end">{right}</div>
    </header>
  );
}

export function ProgressRing({ value, total, size = 64 }: { value: number; total: number; size?: number }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const pct = total ? value / total : 0;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#1d2b30" strokeWidth={6} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#3ddc5a" strokeWidth={6} fill="none"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round" />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-bold">{value}/{total}</span>
    </div>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <div className="mb-4 flex gap-2 overflow-x-auto">
      {items.map((t) => (
        <Link key={t.key} href={t.href}
          className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${t.key === active ? 'bg-accent text-black' : 'bg-card text-muted'}`}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function Move({ delta }: { delta: number }) {
  if (delta > 0) return <span className="text-xs font-bold text-accent">▲{delta}</span>;
  if (delta < 0) return <span className="text-xs font-bold text-danger">▼{-delta}</span>;
  return <span className="text-xs text-muted">–</span>;
}

export function MatchdayNav({ base, md, list, label }: { base: string; md: number; list: number[]; label?: string }) {
  const i = list.indexOf(md);
  const prev = list[i - 1], next = list[i + 1];
  const sep = base.includes('?') ? '&' : '?';
  return (
    <div className="mb-4 flex items-center justify-between rounded-2xl bg-card px-2 py-2">
      {prev ? <Link href={`${base}${sep}g=${prev}`} className="grid h-9 w-9 place-items-center rounded-full bg-card2">‹</Link> : <span className="w-9" />}
      <span className="text-sm font-semibold">{label ?? `Giornata ${md}`}</span>
      {next ? <Link href={`${base}${sep}g=${next}`} className="grid h-9 w-9 place-items-center rounded-full bg-card2">›</Link> : <span className="w-9" />}
    </div>
  );
}

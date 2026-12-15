const TZ = 'Europe/Rome';

export const fmtKickoff = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ })
    .format(new Date(iso))
    .replace(/^./, (c) => c.toUpperCase());

export const fmtDay = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ })
    .format(new Date(iso))
    .replace(/^./, (c) => c.toUpperCase());

export const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso));

export function fmtRange(isos: string[]) {
  if (!isos.length) return '';
  const d = (iso: string) => new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', timeZone: TZ }).format(new Date(iso));
  const first = d(isos[0]), last = d(isos[isos.length - 1]);
  if (first === last) return first;
  const [fd, fm] = first.split(' '), [ld, lm] = last.split(' ');
  return fm === lm ? `${fd} – ${ld} ${lm}` : `${first} – ${last}`;
}

export const teamLabel = (t: { short_name: string | null; name: string } | null) =>
  t ? (t.short_name ?? t.name).replace(/^(AC|FC|SS|SSC|US|ACF|AS)\s+/i, '').replace(/\s+(FC|Calcio|BC)$/i, '') : 'Da definire';

/** Destinazione dopo il login: solo percorsi interni, mai altri siti (nemmeno "//sito" o "/\\sito"). */
export const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : '/');

/** 'YYYY-MM-DDTHH:mm' inteso come ora italiana → ISO UTC */
export function romeToISO(local: string) {
  const guess = new Date(`${local}:00Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Rome', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(guess).map((p) => [p.type, p.value]),
  );
  const asRome = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(guess.getTime() - (asRome - guess.getTime())).toISOString();
}

/** 'YYYY-MM-DD' di oggi in Italia, più `add` giorni. */
export const romeDate = (add = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + add * 86_400_000));

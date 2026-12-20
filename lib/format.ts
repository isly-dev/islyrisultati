import type { Lang, T } from '@/lib/i18n';

const TZ = 'Europe/Rome';
const LOCALE = { it: 'it-IT', en: 'en-GB' }; // tutte e due con le 24 ore

export const fmtKickoff = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(LOCALE[lang], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ })
    .format(new Date(iso))
    .replace(/^./, (c) => c.toUpperCase());

export const fmtDay = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(LOCALE[lang], { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ })
    .format(new Date(iso))
    .replace(/^./, (c) => c.toUpperCase());

/** Stasera, Oggi, Domani, se no la data. Solo a schermo: in un messaggio letto il giorno dopo sarebbe sbagliato. */
export function nearDay(iso: string, t: T, now = new Date().toISOString()) {
  const days = (Date.parse(romeDay(iso)) - Date.parse(romeDay(now))) / 86_400_000;
  return days === 0 ? t(fmtTime(iso) >= '18' ? 'Stasera' : 'Oggi') : days === 1 ? t('Domani') : fmtDay(iso, t.lang);
}

/** Per un riquadro stretto: "Stasera", "Oggi", "Domani", se no "Mar 22 dic". */
export function shortDay(iso: string, t: T, now = new Date().toISOString()) {
  const near = nearDay(iso, t, now);
  return near !== fmtDay(iso, t.lang) ? near
    : new Intl.DateTimeFormat(LOCALE[t.lang], { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ }).format(new Date(iso)).replace(/^./, (c) => c.toUpperCase()).replace(/\.|,/g, '');
}

export const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso));

export function fmtRange(isos: string[], lang: Lang) {
  if (!isos.length) return '';
  const d = (iso: string) => new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', timeZone: TZ }).format(new Date(iso));
  const first = d(isos[0]), last = d(isos[isos.length - 1]);
  if (first === last) return first;
  const [fd, fm] = first.split(' '), [ld, lm] = last.split(' ');
  return fm === lm ? `${fd} – ${ld} ${lm}` : `${first} – ${last}`;
}

/** 'YYYY-MM-DD' scritto come serve. */
export const dayPart = (day: string, lang: Lang, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'UTC', ...o }).format(new Date(`${day}T12:00:00Z`)).replace(/^./, (c) => c.toUpperCase());

/** Una data o un turno dentro una frase: in inglese giorni e mesi restano con la maiuscola. */
export const inline = (s: string, lang: Lang) => (lang === 'it' ? s.toLowerCase() : s);

/** 6,50 € oppure €6.50 */
export function euro(v: number, lang: Lang) {
  const s = Number.isInteger(v) ? String(v) : v.toFixed(2);
  return lang === 'it' ? `${s.replace('.', ',')} €` : `€${s}`;
}

export const teamLabel = (team: { short_name: string | null; name: string } | null, t: T) =>
  team ? (team.short_name ?? team.name).replace(/^(AC|FC|SS|SSC|US|ACF|AS)\s+/i, '').replace(/\s+(FC|Calcio|BC)$/i, '') : t('Da definire');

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

/** 'YYYY-MM-DD' del giorno in cui cade l'istante, in Italia. */
export const romeDay = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso));

/** 'YYYY-MM-DD' di oggi in Italia, più `add` giorni. */
export const romeDate = (add = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + add * 86_400_000));

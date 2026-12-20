import { Header, Section } from '@/components/ui';
import type { Rule } from '@/lib/booking';
import { getRules, managedPitch } from '@/lib/bookingServer';
import { euro, romeDate } from '@/lib/format';
import { getT, pageTitle } from '@/lib/lang';
import type { Key, T } from '@/lib/i18n';
import { dayRange } from '@/lib/tournament';
import { DeleteRule, RuleForm } from './forms';

export const generateMetadata = pageTitle('Prezzi e chiusure');
const DAYS: Key[] = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

/** "80 € · ogni Sab · 18:00–21:00", "Chiuso · Campo 2 · tutto il giorno". */
function describe(r: Rule, t: T) {
  const what = r.kind === 'prezzo' ? euro(r.price!, t.lang) : r.kind === 'chiuso' ? t('Chiuso') : t('Riaperto');
  const when = [
    r.weekdays ? t('ogni {giorni}', { giorni: r.weekdays.map((d) => t(DAYS[d - 1])).join(', ') }) : null,
    r.time_from ? (r.time_to && r.time_to > r.time_from && r.time_to.slice(3) === '01' ? r.time_from : `${r.time_from}–${r.time_to}`) : t('tutto il giorno'),
  ].filter(Boolean).join(' · ');
  return { what, where: r.court_name ?? t('Tutti i campi'), when, dates: dayRange(r.from, r.to, t.lang) };
}

export default async function Rules({ searchParams }: { searchParams: Promise<{ campo?: string }> }) {
  const t = await getT();
  const { user, pitch } = await managedPitch((await searchParams).campo);
  const rules = await getRules(user, pitch.id);
  return (
    <main>
      <Header title={t('Prezzi e chiusure')} back={`/gestore?campo=${pitch.id}`} />
      <p className="text-[15px] text-muted">{t('Il prezzo normale di ogni campo si cambia da Campi e orari. Qui le eccezioni: ferie, manutenzione, sere o weekend a un altro prezzo.')}</p>
      {rules.length > 0 && (
        <>
          <Section>{t('Attive')}</Section>
          <ul>
            {rules.map((r) => { const d = describe(r, t); return (
              <li key={r.id} className="flex min-h-[60px] items-center justify-between gap-3 border-b border-line py-2">
                <span className="min-w-0"><b className={`block font-semibold ${r.kind === 'chiuso' ? '' : 'text-accent'}`}>{d.what} <span className="font-normal text-ink">· {d.where}</span></b>
                  <small className="block text-sm text-muted">{d.dates} · {d.when}</small></span>
                <DeleteRule id={r.id} />
              </li>
            ); })}
          </ul>
        </>
      )}
      <Section>{t('Nuova regola')}</Section>
      <RuleForm pitch={pitch.id} courts={pitch.courts} today={romeDate()} price={pitch.courts[0]?.price ?? 0} />
    </main>
  );
}

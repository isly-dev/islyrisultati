import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getUser } from '@/lib/group';
import { setLang, setStyle, updateReminders, updateUsername } from '@/app/actions';
import { STYLES, styleOf } from '@/lib/style';
import { Header, Section } from '@/components/ui';
import { PushSettings } from '@/components/PushSettings';
import { getT } from '@/lib/lang';
import Link from 'next/link';
import { isAdmin } from '@/lib/admin';
import { myPitches } from '@/lib/bookingServer';

export default async function Impostazioni() {
  const t = await getT();
  const user = await getUser();
  const style = styleOf((await cookies()).get('stile')?.value);
  const [{ data: profile }, pitches, admin] = await Promise.all([
    (await createClient()).from('profiles').select('username, email_reminders, push_prefs').eq('id', user.id).single(), myPitches(user.id), isAdmin(),
  ]);

  return (
    <main>
      <Header title={t('Impostazioni')} back="/" />

      <Section>{t('Il tuo nome in classifica')}</Section>
      <form action={updateUsername} className="flex gap-2 py-2">
        <label className="sr-only" htmlFor="username">{t('Nome')}</label>
        <input id="username" name="username" className="input" defaultValue={profile?.username} minLength={2} maxLength={24} />
        <button className="btn-ghost">{t('Salva')}</button>
      </form>

      <Section>{t('Lingua')}</Section>
      <form action={setLang} className="grid grid-cols-2 gap-2 py-2">
        {([['it', 'Italiano'], ['en', 'English']] as const).map(([id, name]) => (
          <button key={id} name="lingua" value={id} lang={id} aria-pressed={id === t.lang}
            className={`lift min-h-[52px] border p-2.5 font-cond text-[17px] uppercase ${id === t.lang ? 'border-accent bg-tint text-ink shadow-key' : 'border-line bg-paper text-muted'}`}>{name}</button>
        ))}
      </form>

      <Section>{t('Stile')}</Section>
      <form action={setStyle} className="grid grid-cols-3 gap-2 py-2">
        {STYLES.map((s) => (
          <button key={s.id} name="stile" value={s.id} aria-pressed={s.id === style}
            className={`lift flex min-h-[64px] flex-col items-start justify-end gap-1 border p-2.5 text-left font-cond text-[15px] uppercase ${s.id === style ? 'border-accent bg-tint text-ink shadow-key' : 'border-line bg-paper text-muted'}`}>
            <span aria-hidden="true" className="flex gap-1">{s.swatch.map((c) => <i key={c} className="h-3 w-3 rounded-full border border-line" style={{ background: c }} />)}</span>
            {t(s.name)}
          </button>
        ))}
      </form>

      <div id="notifiche" className="scroll-mt-20"><Section>{t('Notifiche sul telefono')}</Section></div>
      <PushSettings initialPrefs={{ reminders: true, results: true, round: true, bonus: true, ...((profile?.push_prefs as object | null) ?? {}) }} />

      <Section>{t('Promemoria email')}</Section>
      <form action={updateReminders} className="flex items-center gap-3 py-2">
        <label className="flex flex-1 items-center gap-3 text-sm">
          <input type="checkbox" name="on" defaultChecked={profile?.email_reminders ?? true} className="h-5 w-5 accent-[rgb(var(--red))]" />
          {t('Email il giorno prima se mi mancano dei pronostici')}
        </label>
        <button className="btn-ghost">{t('Salva')}</button>
      </form>

      <Section>{t('Il tuo campo')}</Section>
      <Link href={pitches.length ? '/gestore' : '/gestore/nuovo'} className="flex min-h-[52px] items-center justify-between gap-3 py-2">
        <span><b className="block font-semibold">{pitches.length ? t('Gestisci il tuo campo') : t('Hai un campo da calcetto?')}</b>
          <small className="text-sm text-muted">{pitches.length ? t('Calendario, annuncio e tornei') : t('Iscrivilo gratis: prenotazioni e tornei dall\'app.')}</small></span>
        <span aria-hidden className="font-cond text-2xl">›</span>
      </Link>
      {admin && <Link href="/admin" className="flex min-h-[52px] items-center justify-between gap-3 py-2 font-semibold">{t('Campi da controllare')}<span aria-hidden className="font-cond text-2xl">›</span></Link>}

      <form action="/logout" method="post" className="mt-8"><button className="text-sm text-muted underline">{t('Esci dall\'account')}</button></form>
    </main>
  );
}

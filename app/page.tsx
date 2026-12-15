import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getUser } from '@/lib/group';
import { cookies } from 'next/headers';
import { createGroup, joinGroup, setStyle, updateReminders, updateUsername } from './actions';
import { STYLES, styleOf } from '@/lib/style';
import { Section } from '@/components/ui';
import { PushSettings } from '@/components/PushSettings';
import { seasonLabel } from '@/lib/competitions';

export default async function Home({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams;
  const user = await getUser();
  const style = styleOf((await cookies()).get('stile')?.value);
  const supabase = await createClient();
  const [{ data: profile }, { data: rows }, { data: comps }] = await Promise.all([
    supabase.from('profiles').select('username, email_reminders, push_prefs').eq('id', user.id).single(),
    supabase.from('group_members').select('role, groups(id, name, season, competitions(name, kind))').eq('user_id', user.id).order('joined_at'),
    supabase.from('competitions_open').select('code, name, kind, current_season, has_upcoming').order('sort'),
  ]);
  const groups = (rows ?? []).map((r: any) => ({
    id: r.groups.id, name: r.groups.name, role: r.role,
    comp: r.groups.competitions ? `${r.groups.competitions.name} ${seasonLabel(r.groups.competitions.kind, r.groups.season)}` : '',
  })) as { id: string; name: string; role: string; comp: string }[];
  const competitions = (comps ?? []) as { code: string; name: string; kind: string; current_season: number; has_upcoming: boolean }[];
  const firstOpen = competitions.find((c) => c.has_upcoming)?.code;

  return (
    <main>
      <div className="flex items-end justify-between border-b border-ink pb-2.5 pt-[18px]">
        <span className="font-cond text-[30px] font-extrabold uppercase leading-none">Isly <span className="text-accent">Risultati</span></span>
        <span className="text-[13px] text-muted">{profile?.username}</span>
      </div>

      <h1 className="display mb-1 mt-5 text-[clamp(40px,12vw,54px)]">I miei giochi</h1>
      <p className="mb-2 text-sm text-muted">Pronostici di calcio con gli amici</p>

      {errore && <p className="my-3 border border-accent p-3 text-sm text-accent">{errore}</p>}

      {groups.map((g) => (
        <Link key={g.id} href={`/g/${g.id}`} className="lift my-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
          <span>
            <b className="block font-semibold">{g.name}</b>
            <small className="text-sm text-muted">{g.comp}{g.role === 'admin' ? ' · admin' : ''}</small>
          </span>
          <span className="font-cond text-2xl">›</span>
        </Link>
      ))}
      {!groups.length && <p className="my-3 text-sm text-muted">Non sei ancora in nessun gioco. Creane uno o entra con un codice invito.</p>}

      <Section>Nuovo gioco</Section>
      <form action={createGroup} className="space-y-3 py-2">
        <label className="sr-only" htmlFor="name">Nome del gioco</label>
        <input id="name" name="name" className="input" placeholder="Es. Lega del bar" required minLength={2} maxLength={60} />
        <label className="label" htmlFor="competition">Competizione</label>
        <select id="competition" name="competition" className="input" defaultValue={firstOpen} required>
          {competitions.map((c) => (
            <option key={c.code} value={c.code} disabled={!c.has_upcoming}>
              {c.name} {seasonLabel(c.kind, c.current_season)}{c.has_upcoming ? '' : ' · calendario non disponibile'}
            </option>
          ))}
        </select>
        <button className="btn-primary w-full">Crea gratis</button>
      </form>

      <Section>Hai un codice invito?</Section>
      <form action={joinGroup} className="flex gap-2 py-2">
        <label className="sr-only" htmlFor="code">Codice invito</label>
        <input id="code" name="code" className="input" placeholder="a1b2c3d4" required />
        <button className="btn-ghost">Entra</button>
      </form>

      <Section>Il tuo nome in classifica</Section>
      <form action={updateUsername} className="flex gap-2 py-2">
        <label className="sr-only" htmlFor="username">Nome</label>
        <input id="username" name="username" className="input" defaultValue={profile?.username} minLength={2} maxLength={24} />
        <button className="btn-ghost">Salva</button>
      </form>

      <Section>Stile</Section>
      <form action={setStyle} className="grid grid-cols-3 gap-2 py-2">
        {STYLES.map((s) => (
          <button key={s.id} name="stile" value={s.id} aria-pressed={s.id === style}
            className={`lift flex min-h-[64px] flex-col items-start justify-end gap-1 border p-2.5 text-left font-cond text-[15px] uppercase ${s.id === style ? 'border-accent bg-tint text-ink shadow-key' : 'border-line bg-paper text-muted'}`}>
            <span aria-hidden="true" className="flex gap-1">{s.swatch.map((c) => <i key={c} className="h-3 w-3 rounded-full border border-line" style={{ background: c }} />)}</span>
            {s.name}
          </button>
        ))}
      </form>

      <Section>Notifiche sul telefono</Section>
      <PushSettings initialPrefs={{ reminders: true, results: true, round: true, bonus: true, ...((profile?.push_prefs as object | null) ?? {}) }} />

      <Section>Promemoria email</Section>
      <form action={updateReminders} className="flex items-center gap-3 py-2">
        <label className="flex flex-1 items-center gap-3 text-sm">
          <input type="checkbox" name="on" defaultChecked={profile?.email_reminders ?? true} className="h-5 w-5 accent-[rgb(var(--red))]" />
          Email il giorno prima se mi mancano dei pronostici
        </label>
        <button className="btn-ghost">Salva</button>
      </form>

      <form action="/logout" method="post" className="mt-8"><button className="text-sm text-muted underline">Esci dall&apos;account</button></form>
    </main>
  );
}

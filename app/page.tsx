import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getUser } from '@/lib/group';
import { createGroup, joinGroup, updateUsername } from './actions';
import { Section } from '@/components/ui';

export default async function Home({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams;
  const user = await getUser();
  const supabase = await createClient();
  const [{ data: profile }, { data: rows }] = await Promise.all([
    supabase.from('profiles').select('username').eq('id', user.id).single(),
    supabase.from('group_members').select('role, groups(id, name, season)').eq('user_id', user.id).order('joined_at'),
  ]);
  const groups = (rows ?? []).map((r: any) => ({ ...r.groups, role: r.role })) as { id: string; name: string; season: number; role: string }[];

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
            <small className="text-sm text-muted">Serie A {g.season}/{String(g.season + 1).slice(2)}{g.role === 'admin' ? ' · admin' : ''}</small>
          </span>
          <span className="font-cond text-2xl">›</span>
        </Link>
      ))}
      {!groups.length && <p className="my-3 text-sm text-muted">Non sei ancora in nessun gioco. Creane uno o entra con un codice invito.</p>}

      <Section>Nuovo gioco</Section>
      <form action={createGroup} className="space-y-3 py-2">
        <label className="sr-only" htmlFor="name">Nome del gioco</label>
        <input id="name" name="name" className="input" placeholder="Es. Lega del bar" required minLength={2} maxLength={60} />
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

      <form action="/logout" method="post" className="mt-8"><button className="text-sm text-muted underline">Esci dall&apos;account</button></form>
    </main>
  );
}

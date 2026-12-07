import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getUser } from '@/lib/group';
import { createGroup, joinGroup, updateUsername } from './actions';
import { Avatar } from '@/components/ui';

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
    <main className="pt-6">
      <div className="mb-6 flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="h-10 w-10" />
        <div className="flex-1">
          <h1 className="text-xl font-extrabold">Isly Risultati</h1>
          <p className="text-xs text-muted">Giochi di pronostici di calcio</p>
        </div>
        <Avatar name={profile?.username ?? '?'} size={36} />
      </div>

      <h2 className="mb-3 text-2xl font-bold">Ciao {profile?.username} 👋</h2>

      {errore && <p className="mb-4 rounded-xl bg-danger/15 p-3 text-sm text-danger">{errore}</p>}

      <section className="mb-6 space-y-3">
        {groups.map((g) => (
          <Link key={g.id} href={`/g/${g.id}`} className="card flex items-center gap-3 transition hover:border-accent/50">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-accent/15 text-xl">🏆</div>
            <div className="flex-1">
              <p className="font-bold">{g.name}</p>
              <p className="text-xs text-muted">Serie A {g.season}/{String(g.season + 1).slice(2)}{g.role === 'admin' ? ' · Admin' : ''}</p>
            </div>
            <span className="text-muted">›</span>
          </Link>
        ))}
        {!groups.length && <p className="text-sm text-muted">Non sei ancora in nessun gruppo. Creane uno o entra con un codice invito.</p>}
      </section>

      <form action={createGroup} className="card mb-4 space-y-3">
        <label className="label" htmlFor="name">Crea un gioco di pronostici</label>
        <input id="name" name="name" className="input" placeholder="Es. Lega del bar" required minLength={2} maxLength={60} />
        <button className="btn-primary w-full">＋ Crea gratuitamente</button>
      </form>

      <form action={joinGroup} className="card mb-4 space-y-3">
        <label className="label" htmlFor="code">Hai un codice invito?</label>
        <div className="flex gap-2">
          <input id="code" name="code" className="input" placeholder="a1b2c3d4" required />
          <button className="btn-ghost">Entra</button>
        </div>
      </form>

      <form action={updateUsername} className="card space-y-3">
        <label className="label" htmlFor="username">Il tuo nome in classifica</label>
        <div className="flex gap-2">
          <input id="username" name="username" className="input" defaultValue={profile?.username} minLength={2} maxLength={24} />
          <button className="btn-ghost">Salva</button>
        </div>
      </form>
    </main>
  );
}

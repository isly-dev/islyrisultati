import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getUser } from '@/lib/group';
import { joinGroup } from './actions';
import { PushSettings } from '@/components/PushSettings';
import { seasonLabel } from '@/lib/competitions';

export default async function Home({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams;
  const user = await getUser();
  const supabase = await createClient();
  const { data: rows } = await supabase.from('group_members')
    .select('role, groups(id, name, season, competitions, comp:competitions!groups_competition_fkey(name, kind))')
    .eq('user_id', user.id).order('joined_at');
  const groups = (rows ?? []).map((r: any) => ({
    id: r.groups.id, name: r.groups.name,
    comp: r.groups.comp
      ? `${r.groups.comp.name}${r.groups.competitions.length > 1 ? ` + ${r.groups.competitions.length - 1}` : ''} ${seasonLabel(r.groups.comp.kind, r.groups.season)}`
      : '',
  })) as { id: string; name: string; comp: string }[];

  return (
    <main>
      <div className="flex items-center justify-between border-b border-ink pb-1 pt-2.5">
        <span className="font-cond text-[30px] font-extrabold uppercase leading-none">Isly <span className="text-accent">Risultati</span></span>
        <Link href="/impostazioni" className="flex min-h-[44px] items-center text-sm text-muted">Impostazioni</Link>
      </div>

      <h1 className="display mb-4 mt-5 text-[clamp(40px,12vw,54px)]">I miei giochi</h1>

      {groups.map((g) => (
        <Link key={g.id} href={`/g/${g.id}`} className="lift my-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
          <span>
            <b className="block font-semibold">{g.name}</b>
            <small className="text-sm text-muted">{g.comp}</small>
          </span>
          <span className="font-cond text-2xl">›</span>
        </Link>
      ))}
      {!groups.length && <p className="my-3 text-sm text-muted">Non sei ancora in nessun gioco. Creane uno o entra con un codice invito.</p>}

      <div className="mt-6 space-y-3">
        <Link href="/nuovo" className="btn-primary w-full">Nuovo gioco</Link>
        <details open={!!errore}>
          <summary className="btn-ghost w-full cursor-pointer list-none [&::-webkit-details-marker]:hidden">Ho un codice invito</summary>
          <form action={joinGroup} className="flex gap-2 pt-4">
            <label className="sr-only" htmlFor="code">Codice invito</label>
            <input id="code" name="code" className="input" placeholder="a1b2c3d4" required />
            <button className="btn-ghost">Entra</button>
          </form>
          {errore && <p role="alert" className="mt-3 text-sm text-danger">{errore}</p>}
        </details>
        <PushSettings compact />
      </div>
    </main>
  );
}

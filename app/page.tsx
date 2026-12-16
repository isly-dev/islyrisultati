import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getUser } from '@/lib/group';
import { joinGroup } from './actions';
import { PushSettings } from '@/components/PushSettings';
import { seasonLabel } from '@/lib/competitions';
import { myPickups } from '@/lib/pickupServer';
import { PickupHero, PickupRow } from '@/components/PickupCard';
import { myPitches } from '@/lib/bookingServer';
import { Welcome } from '@/components/Welcome';
import { getT } from '@/lib/lang';

export default async function Home({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams;
  const t = await getT();
  const user = await getUser();
  const supabase = await createClient();
  const [{ data: rows }, [next, ...pickups], pitches] = await Promise.all([
    supabase.from('group_members')
      .select('role, groups(id, name, season, competitions, comp:competitions!groups_competition_fkey(name, kind))')
      .eq('user_id', user.id).order('joined_at'),
    myPickups(user.id),
    myPitches(user.id),
  ]);
  const groups = (rows ?? []).map((r: any) => ({
    id: r.groups.id, name: r.groups.name,
    comp: r.groups.comp
      ? `${t.any(r.groups.comp.name)}${r.groups.competitions.length > 1 ? ` + ${r.groups.competitions.length - 1}` : ''} ${seasonLabel(r.groups.comp.kind, r.groups.season)}`
      : '',
  })) as { id: string; name: string; comp: string }[];

  return (
    <main>
      {pitches.map((p) => (
        <Link key={p.id} href={`/gestore?campo=${p.id}`} className="lift my-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
          <span><b className="block font-semibold">{p.name}</b><small className="text-sm text-muted">{!p.managed ? t('Da attivare') : p.waiting ? t(p.waiting === 1 ? '1 richiesta da confermare' : '{n} richieste da confermare', { n: p.waiting }) : t('Il calendario del tuo campo')}</small></span>
          {p.waiting > 0 ? <span className="font-cond text-[30px] leading-none text-accent">{p.waiting}</span> : <span className="font-cond text-2xl">›</span>}
        </Link>
      ))}
      {next && <PickupHero p={next} userId={user.id} />}
      {pickups.map((p) => <PickupRow key={p.code} p={p} />)}
      {!next && !groups.length && <Welcome />}

      {groups.length > 0 && <h1 className="display mb-4 mt-6 text-[clamp(40px,12vw,54px)]">{t('I miei giochi')}</h1>}
      {groups.map((g) => (
        <Link key={g.id} href={`/g/${g.id}`} className="lift my-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
          <span>
            <b className="block font-semibold">{g.name}</b>
            <small className="text-sm text-muted">{g.comp}</small>
          </span>
          <span className="font-cond text-2xl">›</span>
        </Link>
      ))}

      <Link href="/partite#adesso" className="lift mt-6 flex min-h-[64px] items-center justify-between gap-3 border border-line bg-paper px-3.5 py-3 shadow-lift">
        <span><b className="block font-semibold">{t('Partite e risultati')}</b><small className="text-sm text-muted">{t('In diretta, finite e da giocare')}</small></span>
        <span aria-hidden className="font-cond text-2xl">›</span>
      </Link>

      <div className="mt-6 space-y-3">
        {groups.length > 0 && <Link href="/nuovo" className="btn-primary w-full">{t('Nuovo gioco')}</Link>}
        {!next && groups.length > 0 && <Link href="/partitella" className="btn-ghost w-full">{t('Organizza un calcetto')}</Link>}
        {next && <Link href="/partitella" className="btn-ghost w-full">{t('Le tue partitelle')}</Link>}
        {next && !groups.length && <Link href="/nuovo" className="btn-ghost w-full">{t('Gioca anche ai risultati')}</Link>}
        <details open={!!errore}>
          <summary className="btn-ghost w-full cursor-pointer list-none [&::-webkit-details-marker]:hidden">{t('Ho un codice invito')}</summary>
          <form action={joinGroup} className="flex gap-2 pt-4">
            <label className="sr-only" htmlFor="code">{t('Codice invito')}</label>
            <input id="code" name="code" className="input" placeholder="a1b2c3d4" required />
            <button className="btn-ghost">{t('Entra')}</button>
          </form>
          {errore && <p role="alert" className="mt-3 text-sm text-danger">{errore}</p>}
        </details>
        <PushSettings compact />
      </div>
    </main>
  );
}

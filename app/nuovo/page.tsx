import { createClient } from '@/lib/supabase/server';
import { createGroup } from '@/app/actions';
import { CompetitionPicker, type PickComp } from '@/components/CompetitionPicker';
import { Header } from '@/components/ui';
import { getT } from '@/lib/lang';

export default async function Nuovo({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams;
  const t = await getT();
  const { data } = await (await createClient()).from('competitions_open').select('code, name, kind, has_upcoming').order('sort');
  const competitions = (data ?? []) as PickComp[];
  const firstOpen = competitions.find((c) => c.has_upcoming)?.code;

  return (
    <main>
      <Header title={t('Nuovo gioco')} back="/" />
      {errore && <p role="alert" className="my-3 border border-danger p-3 text-sm text-danger">{errore}</p>}
      <form action={createGroup} className="space-y-5 py-2">
        <div>
          <label className="label" htmlFor="name">{t('Nome del gioco')}</label>
          <input id="name" name="name" className="input" placeholder={t('Es. Lega del bar')} required minLength={2} maxLength={60} />
        </div>
        <CompetitionPicker competitions={competitions} selected={firstOpen ? [firstOpen] : []} onlyTeamsOf={null} />
        <button className="btn-primary w-full">{t('Crea gratis')}</button>
      </form>
    </main>
  );
}

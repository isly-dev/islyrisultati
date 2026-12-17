import { Header } from '@/components/ui';
import { PickupForm } from '@/components/PickupForm';
import { formDays, getPitches, viewer } from '@/lib/pickupServer';
import { cleanName } from '@/lib/pickup';
import { romeDate } from '@/lib/format';
import { createPickup } from '../actions';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Nuova partita');

export default async function NewPickup({ searchParams }: { searchParams: Promise<{ errore?: string; campo?: string }> }) {
  const { errore, campo } = await searchParams;
  const t = await getT();
  const [pitches, who] = await Promise.all([getPitches(), viewer()]);
  const pitch = pitches.find((p) => p.id === campo);
  return (
    <main>
      <Header title={t('Nuova partita')} back="/" />
      <PickupForm action={createPickup} days={formDays(t)} pitches={pitches} name={cleanName(who.username)} askName error={errore}
        start={{ day: romeDate(1), time: '20:30', size: 10, pitch: pitch?.id ?? '', place: '' }}>{t('Crea e invita')}</PickupForm>
    </main>
  );
}

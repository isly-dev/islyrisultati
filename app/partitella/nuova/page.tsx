import { Header } from '@/components/ui';
import { PickupForm } from '@/components/PickupForm';
import { formDays, getPickup, getPitches, viewer } from '@/lib/pickupServer';
import { cleanName, nextWeek } from '@/lib/pickup';
import { romeDate } from '@/lib/format';
import { createPickup } from '../actions';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Nuova partita');

export default async function NewPickup({ searchParams }: { searchParams: Promise<{ errore?: string; campo?: string; rigioca?: string }> }) {
  const { errore, campo, rigioca } = await searchParams;
  const t = await getT();
  const [pitches, who, old] = await Promise.all([getPitches(), viewer(), rigioca ? getPickup(rigioca) : null]);
  const pitch = pitches.find((p) => p.id === (old ? old.pitch_id : campo));
  return (
    <main>
      <Header title={t('Nuova partita')} back="/" />
      {old && <p className="pt-3 text-[15px]">{t('È uguale all\'ultima, una settimana dopo. Il link è nuovo: mandalo al gruppo, rispondono tutti da capo.')}</p>}
      <PickupForm action={createPickup} days={formDays(t)} pitches={pitches} name={old?.players.find((x) => x.user_id === who.userId)?.name ?? cleanName(who.username)} replay={!!old} askName error={errore}
        start={old
          ? { ...nextWeek(old.kickoff), size: old.size, pitch: pitch?.id ?? (old.place ? 'altro' : ''), place: old.place ?? '' }
          : { day: romeDate(1), time: '20:30', size: 10, pitch: pitch?.id ?? '', place: '' }}>{t('Crea e invita')}</PickupForm>
    </main>
  );
}

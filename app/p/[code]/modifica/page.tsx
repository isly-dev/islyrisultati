import { notFound, redirect } from 'next/navigation';
import { Header } from '@/components/ui';
import { PickupForm } from '@/components/PickupForm';
import { editPickup } from '@/app/partitella/actions';
import { fmtTime, romeDay } from '@/lib/format';
import { formDays, getPickup, getPitches, viewer } from '@/lib/pickupServer';
import { cleanName } from '@/lib/pickup';
import { getT, pageTitle } from '@/lib/lang';
import { CancelCourt } from '../controls';

export const generateMetadata = pageTitle('Modifica la partita');

export default async function EditPickup({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ errore?: string }> }) {
  const [{ code }, { errore }] = await Promise.all([params, searchParams]);
  const t = await getT();
  const [p, who, pitches] = await Promise.all([getPickup(code), viewer(), getPitches()]);
  if (!p) notFound();
  if (p.owner_id !== who.userId || p.cancelled || +new Date(p.kickoff) <= Date.now()) redirect(`/p/${code}`);
  const held = p.booking?.status === 'requested' || p.booking?.status === 'confirmed';
  return (
    <main>
      <Header title={t('Modifica la partita')} back={`/p/${code}`} />
      {held ? (
        <div className="card my-5">
          <p>{t('Il campo è prenotato per quest\'orario. Per cambiare giorno, ora o campo, prima disdicilo.')}</p>
          <CancelCourt code={code} />
        </div>
      ) : (
        <PickupForm action={editPickup.bind(null, code)} days={formDays(t)} pitches={pitches} name={cleanName(who.username)} code={code} error={errore}
          start={{ day: romeDay(p.kickoff), time: fmtTime(p.kickoff), size: p.size, pitch: p.pitch_id ?? (p.place ? 'altro' : ''), place: p.pitch_id ? '' : p.place ?? '' }}>{t('Salva')}</PickupForm>
      )}
    </main>
  );
}

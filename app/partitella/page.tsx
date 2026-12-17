import Link from 'next/link';
import { Header } from '@/components/ui';
import { PickupHero, PickupRow, ReplayCard } from '@/components/PickupCard';
import { getUser } from '@/lib/group';
import { lastPickup, myPickups } from '@/lib/pickupServer';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Partitella');

export default async function PartitellaPage() {
  const t = await getT();
  const user = await getUser();
  const [[next, ...others], last] = await Promise.all([myPickups(user.id), lastPickup(user.id)]);
  return (
    <main>
      <Header title={t('Partitella')} back="/" />
      {next ? <div className="-mt-3"><PickupHero p={next} userId={user.id} /></div> : (
        <>
          <h2 className="display mb-3 mt-6 text-[clamp(40px,12vw,50px)]">{t('Si gioca?')}</h2>
          <p className="mb-5">{t('Scegli giorno e campo, poi manda il link nel gruppo WhatsApp. Gli amici rispondono senza scaricare niente.')}</p>
        </>
      )}
      {last && <ReplayCard p={last} />}
      {others.map((p) => <PickupRow key={p.code} p={p} userId={user.id} />)}
      <div className="mt-5 space-y-3">
        <Link href="/partitella/nuova" className={`${next ? 'btn-ghost' : 'btn-primary'} w-full`}>{t('Nuova partita')}</Link>
        <Link href="/campi" className="btn-ghost w-full">{t('Prenota un campo')}</Link>
      </div>
    </main>
  );
}

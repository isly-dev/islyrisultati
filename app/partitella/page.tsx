import Link from 'next/link';
import { Header } from '@/components/ui';
import { PickupHero, PickupRow } from '@/components/PickupCard';
import { getUser } from '@/lib/group';
import { myPickups } from '@/lib/pickupServer';

export const metadata = { title: 'Partitella' };

export default async function PartitellaPage() {
  const user = await getUser();
  const [next, ...others] = await myPickups(user.id);
  return (
    <main>
      <Header title="Partitella" back="/" />
      {next ? <div className="-mt-3"><PickupHero p={next} userId={user.id} /></div> : (
        <>
          <h2 className="display mb-3 mt-6 text-[clamp(40px,12vw,50px)]">Si gioca?</h2>
          <p className="mb-5">Scegli giorno e campo, poi manda il link nel gruppo WhatsApp. Gli amici rispondono senza scaricare niente.</p>
        </>
      )}
      {others.map((p) => <PickupRow key={p.code} p={p} />)}
      <div className="mt-5 space-y-3">
        <Link href="/partitella/nuova" className={`${next ? 'btn-ghost' : 'btn-primary'} w-full`}>Nuova partita</Link>
        <Link href="/campi" className="btn-ghost w-full">Campi dove giocare</Link>
      </div>
    </main>
  );
}

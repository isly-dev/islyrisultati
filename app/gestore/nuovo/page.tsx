import { redirect } from 'next/navigation';
import { Header } from '@/components/ui';
import { ListingForm } from '@/components/Listing';
import { sessionUser } from '@/lib/bookingServer';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Iscrivi il tuo campo');

/** Chi ha un campo lo iscrive da solo: resta in attesa finché non lo controlliamo. */
export default async function NewPitch() {
  if (!(await sessionUser())) redirect('/login?next=%2Fgestore%2Fnuovo');
  const t = await getT();
  return (
    <main>
      <Header title={t('Iscrivi il tuo campo')} back="/" />
      <p className="mb-5 mt-1 text-[15px] text-muted">{t('Gratis. Chi gioca vede gli orari liberi e prenota; tu confermi e segni anche chi telefona. Si paga al campo, come sempre.')}</p>
      <ListingForm />
    </main>
  );
}

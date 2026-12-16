import { Header, Section } from '@/components/ui';
import { managedPitch } from '@/lib/bookingServer';
import { CourtForm, HoursForm } from './forms';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Campi e orari');

export default async function ManagerSettings({ searchParams }: { searchParams: Promise<{ campo?: string }> }) {
  const t = await getT();
  const { pitch } = await managedPitch((await searchParams).campo);
  return (
    <main>
      <Header title={t('Campi e orari')} back={`/gestore?campo=${pitch.id}`} />
      <p className="text-[15px] text-muted">{pitch.name}</p>
      <Section>{t('I tuoi campi')}</Section>
      {pitch.courts.map((c) => <CourtForm key={c.id} pitch={pitch.id} court={c} />)}
      <CourtForm key={`nuovo-${pitch.courts.length}`} pitch={pitch.id} next={pitch.courts.length + 1} />
      <Section>{t('Orari e prenotazioni')}</Section>
      <HoursForm pitch={pitch} />
    </main>
  );
}

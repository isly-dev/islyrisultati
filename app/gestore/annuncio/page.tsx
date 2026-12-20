import { Header, Section } from '@/components/ui';
import { ListingForm, PhotoForm } from '@/components/Listing';
import { managedPitch } from '@/lib/bookingServer';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Il tuo annuncio');

export default async function ListingPage({ searchParams }: { searchParams: Promise<{ campo?: string }> }) {
  const t = await getT();
  const { pitch } = await managedPitch((await searchParams).campo);
  return (
    <main>
      <Header title={t('Il tuo annuncio')} back={`/gestore?campo=${pitch.id}`} />
      <Section>{t('Foto')}</Section>
      <p className="mb-3 text-sm text-muted">{t('Facoltative, fino a 5. La prima si vede nelle schede.')}</p>
      <PhotoForm pitch={pitch.id} photos={pitch.photos} />
      <Section>{t('Il campo')}</Section>
      <ListingForm pitch={pitch} />
    </main>
  );
}

import Link from 'next/link';
import { getT } from '@/lib/lang';

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="pt-10">
      <h1 className="display text-[44px]">{t('Pagina non trovata')}</h1>
      <p className="my-4 text-muted">{t('Il gioco non esiste oppure non ne fai parte. Se hai un codice invito, usalo dalla pagina iniziale.')}</p>
      <Link href="/" className="btn-primary w-full">{t('I tuoi giochi')}</Link>
    </main>
  );
}

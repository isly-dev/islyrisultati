import { Section } from '@/components/ui';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Scarica Isly Calcio');

const APK = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/app/isly-risultati.apk?download=isly-calcio.apk`;

const Steps = ({ items }: { items: string[] }) => (
  <ol className="my-2">
    {items.map((t, i) => (
      <li key={t} className="flex gap-3 border-b border-line py-2.5 text-sm">
        <b className="w-5 shrink-0 font-cond text-xl leading-none text-accent">{i + 1}</b>{t}
      </li>
    ))}
  </ol>
);

export default async function Scarica() {
  const t = await getT();
  return (
    <main className="pt-8">
      <h1 className="display text-[clamp(40px,12vw,54px)]">{t('Scarica l\'app')}</h1>
      <p className="mb-2 mt-3 text-sm text-muted">{t('Pronostici, calcetto e campi con gli amici')}</p>

      <Section>Android</Section>
      <Steps items={[
        t('Apri questo sito con Chrome.'),
        t('Tocca i tre puntini in alto, poi "Aggiungi a schermata Home" e "Installa".'),
        t('Apri Isly Calcio dalla nuova icona.'),
      ]} />

      <Section>iPhone</Section>
      <Steps items={[
        t('Apri questo sito con Safari e vai alla pagina iniziale.'),
        t('Tocca Condividi e poi "Aggiungi alla schermata Home".'),
        t('Apri Isly Calcio dalla nuova icona.'),
      ]} />

      <Section>{t('Altro modo per Android: il file APK')}</Section>
      <p className="my-2 text-sm text-muted">{t('Solo se con Chrome non riesci. Alcuni telefoni, come i Samsung, bloccano le app che non arrivano da uno store.')}</p>
      <Steps items={[
        t('Tocca "Scarica per Android" e apri il file quando ha finito.'),
        t('Il telefono chiede il permesso di installare app sconosciute: tocca Impostazioni e attivalo per il tuo browser.'),
        t('Torna indietro e tocca Installa. Se Play Protect chiede conferma, scegli di installare comunque.'),
      ]} />
      <a href={APK} className="btn-ghost mt-3 w-full">{t('Scarica per Android')}</a>
      <p className="mt-2 text-center text-xs text-muted">{t('Gratis, da Android 8 in su')}</p>

      <Section>{t('Sei al computer?')}</Section>
      <div className="flex items-center gap-4 py-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/qr-scarica.svg" alt={t('Codice QR di questa pagina')} width={132} height={132} className="border border-line" />
        <p className="text-sm text-muted">{t('Inquadra il codice col telefono per aprire questa pagina.')}</p>
      </div>

      <a href="/" className="btn-ghost mt-4 w-full">{t('Apri nel browser')}</a>
    </main>
  );
}

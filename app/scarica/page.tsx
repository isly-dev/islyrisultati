import type { Metadata } from 'next';
import { Section } from '@/components/ui';

export const metadata: Metadata = { title: 'Scarica Isly Risultati' };

const APK = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/app/isly-risultati.apk?download=isly-risultati.apk`;

const Steps = ({ items }: { items: string[] }) => (
  <ol className="my-2">
    {items.map((t, i) => (
      <li key={t} className="flex gap-3 border-b border-line py-2.5 text-sm">
        <b className="w-5 shrink-0 font-cond text-xl leading-none text-accent">{i + 1}</b>{t}
      </li>
    ))}
  </ol>
);

export default function Scarica() {
  return (
    <main className="pt-8">
      <h1 className="display text-[clamp(40px,12vw,54px)]">Scarica l&apos;app</h1>
      <p className="mb-2 mt-3 text-sm text-muted">Isly <span className="text-accent">Risultati</span>: pronostici di calcio con gli amici</p>

      <Section>Android</Section>
      <div className="ticket my-3">
        <a href={APK} className="btn-primary w-full">Scarica per Android</a>
        <p className="mt-4 text-center text-xs text-muted">Gratis, da Android 8 in su</p>
      </div>
      <Steps items={[
        'Tocca "Scarica per Android" e apri il file quando ha finito.',
        'Il telefono chiede il permesso di installare app sconosciute: tocca Impostazioni e attivalo per il tuo browser.',
        'Torna indietro e tocca Installa. Se Play Protect chiede conferma, scegli di installare comunque.',
      ]} />

      <Section>iPhone</Section>
      <Steps items={[
        'Apri questo sito con Safari e vai alla pagina iniziale.',
        'Tocca Condividi e poi "Aggiungi alla schermata Home".',
        'Apri Isly Risultati dalla nuova icona.',
      ]} />

      <Section>Sei al computer?</Section>
      <div className="flex items-center gap-4 py-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/qr-scarica.svg" alt="Codice QR di questa pagina" width={132} height={132} className="border border-line" />
        <p className="text-sm text-muted">Inquadra il codice col telefono per aprire questa pagina.</p>
      </div>

      <a href="/" className="btn-ghost mt-4 w-full">Apri nel browser</a>
    </main>
  );
}

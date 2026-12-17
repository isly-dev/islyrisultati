'use client';

import Link from 'next/link';
import { useT } from '@/components/Lang';

export default function GroupError({ reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return (
    <main className="pt-10">
      <h1 className="display text-[44px]">{t('Qualcosa è andato storto')}</h1>
      <p className="my-4 text-muted">{t('Non siamo riusciti a caricare questa pagina. Riprova tra un attimo.')}</p>
      <div className="flex gap-2">
        <button onClick={reset} className="btn-primary flex-1">{t('Riprova')}</button>
        <Link href="/" className="btn-ghost flex-1">{t('I tuoi giochi')}</Link>
      </div>
    </main>
  );
}

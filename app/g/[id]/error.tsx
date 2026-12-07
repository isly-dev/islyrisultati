'use client';

import Link from 'next/link';

export default function GroupError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="pt-10">
      <h1 className="display text-[44px]">Qualcosa è andato storto</h1>
      <p className="my-4 text-muted">Non siamo riusciti a caricare questa pagina. Riprova tra un attimo.</p>
      <div className="flex gap-2">
        <button onClick={reset} className="btn-primary flex-1">Riprova</button>
        <Link href="/" className="btn-ghost flex-1">I miei giochi</Link>
      </div>
    </main>
  );
}

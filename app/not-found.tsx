import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="pt-10">
      <h1 className="display text-[44px]">Pagina non trovata</h1>
      <p className="my-4 text-muted">Il gioco non esiste oppure non ne fai parte. Se hai un codice invito, usalo dalla pagina iniziale.</p>
      <Link href="/" className="btn-primary w-full">I miei giochi</Link>
    </main>
  );
}

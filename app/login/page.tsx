'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

function LoginForm() {
  const supabase = createClient();
  const router = useRouter();
  const next = useSearchParams().get('next') || '/';
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setBusy(false);
    if (error) setError(error.message); else setSent(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError('Codice non valido o scaduto');
    else { router.replace(next); router.refresh(); }
  }

  return (
    <main className="flex min-h-[90dvh] flex-col justify-center gap-8">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="mx-auto mb-4 h-20 w-20" />
        <h1 className="text-3xl font-extrabold">Isly Risultati</h1>
        <p className="mt-1 text-muted">Giochi di pronostici di calcio con gli amici</p>
      </div>

      {!sent ? (
        <form onSubmit={send} className="card space-y-3">
          <label className="label" htmlFor="email">La tua email</label>
          <input id="email" className="input" type="email" required autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@email.com" />
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Invio…' : 'Entra'}</button>
          <p className="text-center text-xs text-muted">Ti mandiamo un link e un codice. Niente password.</p>
        </form>
      ) : (
        <form onSubmit={verify} className="card space-y-3">
          <p className="text-sm">Controlla la posta di <b>{email}</b>: apri il link oppure inserisci il codice.</p>
          <input className="input text-center text-2xl tracking-[.4em]" inputMode="numeric" maxLength={10}
            value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" />
          <button className="btn-primary w-full" disabled={busy || code.length < 6}>Conferma codice</button>
          <button type="button" className="w-full text-sm text-muted" onClick={() => setSent(false)}>Cambia email</button>
        </form>
      )}
      {error && <p className="text-center text-sm text-danger">{error}</p>}
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}

'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { safeNext } from '@/lib/format';
import { LangSwitch, useT } from '@/components/Lang';

function LoginForm() {
  const t = useT();
  const supabase = createClient();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get('errore') === 'link' ? t('Il link non è valido o è stato aperto in un altro browser: usa il codice che trovi nella stessa email.') : null,
  );

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setBusy(false);
    if (error) setError(error.status === 429 ? t('Troppe richieste: aspetta un minuto e riprova') : t('Non siamo riusciti a mandare l\'email. Riprova tra poco.'));
    else setSent(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError(t('Codice non valido o scaduto'));
    else { router.replace(next); router.refresh(); }
  }

  return (
    <main className="flex min-h-[90dvh] flex-col justify-center gap-8">
      <div className="text-center">
        <h1 className="display text-[56px]">Isly <span className="text-accent">Calcio</span></h1>
        <p className="mt-2 text-muted">{t('Giochi di pronostici di calcio con gli amici')}</p>
      </div>

      {!sent ? (
        <form onSubmit={send} className="ticket space-y-3">
          <label className="label" htmlFor="email">{t('La tua email')}</label>
          <input id="email" className="input" type="email" required autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('nome@email.com')} />
          <button className="btn-primary w-full" disabled={busy}>{busy ? t('Invio…') : t('Entra')}</button>
          <p className="text-center text-xs text-muted">{t('Ti mandiamo un link e un codice. Niente password.')}</p>
        </form>
      ) : (
        <form onSubmit={verify} className="ticket space-y-3">
          <p className="text-sm">{t('Controlla la posta di')} <b>{email}</b>{t(': apri il link oppure inserisci il codice.')}</p>
          <input className="input text-center font-cond text-3xl tracking-[.4em]" inputMode="numeric" maxLength={10}
            value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" />
          <button className="btn-primary w-full" disabled={busy || code.length < 6}>{t('Conferma codice')}</button>
          <button type="button" className="w-full text-sm text-muted" onClick={() => setSent(false)}>{t('Cambia email')}</button>
        </form>
      )}
      {error && <p className="text-center text-sm text-danger">{error}</p>}
      <LangSwitch />
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}

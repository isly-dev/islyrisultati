'use client';

import { useState } from 'react';

export function InviteCard({ code, groupName }: { code: string; groupName: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${location.origin}/join/${code}`;
    const text = `Entra nel mio gioco di pronostici "${groupName}" su Isly Risultati!`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Isly Risultati', text, url }); return; } catch { /* annullato */ }
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="card mb-3 flex items-center gap-3">
      <div className="flex-1">
        <p className="label">Codice invito</p>
        <p className="font-mono text-lg font-bold tracking-widest">{code}</p>
      </div>
      <button onClick={share} className="btn-primary">{copied ? 'Copiato ✓' : 'Invita amici'}</button>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Share } from '@capacitor/share';

export function InviteCard({ code, groupName }: { code: string; groupName: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${location.origin}/join/${code}`;
    const text = `Entra nel mio gioco di pronostici "${groupName}" su Isly Risultati!`;
    // menu del telefono: nativo nell'app, navigator.share nel browser
    if ((await Share.canShare()).value) {
      try { await Share.share({ title: 'Isly Risultati', text, url }); } catch { /* annullato */ }
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="card mb-3 flex items-center gap-3">
      <div className="flex-1">
        <p className="label">Codice invito</p>
        <p className="font-cond text-3xl font-extrabold tracking-[.08em]">{code}</p>
      </div>
      <button onClick={share} className="btn-primary">{copied ? 'Copiato' : 'Invita'}</button>
    </div>
  );
}

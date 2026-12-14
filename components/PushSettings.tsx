'use client';

import { useEffect, useState, useTransition } from 'react';
import { Capacitor } from '@capacitor/core';
import { removePushSubscription, savePushPrefs, savePushSubscription } from '@/app/actions';

type Prefs = { reminders: boolean; results: boolean; round: boolean; bonus: boolean };
type State = 'loading' | 'native' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

const LABELS: [keyof Prefs, string][] = [
  ['reminders', 'Pronostici mancanti, 3 ore prima'],
  ['results', 'Punti a fine partita'],
  ['round', 'Riepilogo di fine turno e scontro diretto'],
  ['bonus', 'Domande bonus in scadenza'],
];

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function PushSettings({ initialPrefs }: { initialPrefs: Prefs }) {
  const [state, setState] = useState<State>('loading');
  const [prefs, setPrefs] = useState<Prefs>(initialPrefs);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (Capacitor.isNativePlatform()) return setState('native');
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        setState(ios && !standalone ? 'ios-install' : 'unsupported');
        return;
      }
      if (Notification.permission === 'denied') return setState('denied');
      const reg = await navigator.serviceWorker.register('/sw.js');
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? 'on' : 'off');
    })().catch(() => setState('unsupported'));
  }, []);

  function enable() {
    start(async () => {
      try {
        const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!key) { setMsg('Notifiche non ancora configurate sul server.'); return; }
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') { setState(permission === 'denied' ? 'denied' : 'off'); return; }
        const reg = await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
        const res = await savePushSubscription(JSON.parse(JSON.stringify(sub)));
        if (!res.ok) { setMsg(res.error ?? 'Errore'); return; }
        setState('on');
        setMsg('Notifiche attive su questo dispositivo');
      } catch {
        setMsg('Non è stato possibile attivare le notifiche');
      }
    });
  }

  function disable() {
    start(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState('off');
      setMsg('Notifiche disattivate su questo dispositivo');
    });
  }

  function toggle(k: keyof Prefs) {
    const next = { ...prefs, [k]: !prefs[k] };
    setPrefs(next);
    start(() => savePushPrefs(next));
  }

  return (
    <div className="py-2">
      {state === 'loading' && <p className="text-sm text-muted">Controllo il dispositivo…</p>}
      {state === 'native' && <p className="text-sm text-muted">In questa versione dell&apos;app le notifiche non ci sono ancora. Per riceverle, apri il sito con Chrome e attivale da lì.</p>}
      {state === 'unsupported' && <p className="text-sm text-muted">Questo browser non supporta le notifiche. Prova da Chrome o dall&apos;app aggiunta alla schermata Home.</p>}
      {state === 'ios-install' && (
        <p className="text-sm">
          Su iPhone le notifiche funzionano solo dall&apos;app installata: tocca <b>Condividi</b> e poi <b>Aggiungi alla schermata Home</b>, apri Isly Risultati da lì e torna qui.
        </p>
      )}
      {state === 'denied' && <p className="text-sm">Hai bloccato le notifiche per questo sito. Riattivale dalle impostazioni del telefono, alla voce notifiche del browser o dell&apos;app.</p>}
      {state === 'off' && <button onClick={enable} disabled={pending} className="btn-primary w-full">Attiva notifiche su questo telefono</button>}
      {state === 'on' && (
        <>
          <div className="mb-2">
            {LABELS.map(([k, label]) => (
              <label key={k} className="flex min-h-[44px] items-center gap-3 border-b border-line text-sm">
                <input type="checkbox" checked={prefs[k]} onChange={() => toggle(k)} className="h-5 w-5 accent-[rgb(var(--red))]" />
                {label}
              </label>
            ))}
          </div>
          <button onClick={disable} disabled={pending} className="text-sm text-muted underline">Disattiva su questo telefono</button>
        </>
      )}
      {msg && <p className="mt-2 text-sm text-accent">{msg}</p>}
    </div>
  );
}

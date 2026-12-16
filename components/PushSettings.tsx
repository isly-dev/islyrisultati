'use client';

import { useEffect, useState, useTransition } from 'react';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { removePushSubscription, saveNativePush, savePushPrefs, savePushSubscription } from '@/app/actions';
import { useT } from '@/components/Lang';
import type { Key } from '@/lib/i18n';

type Prefs = { reminders: boolean; results: boolean; round: boolean; bonus: boolean };
type State = 'loading' | 'native-old' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

const LABELS: [keyof Prefs, Key][] = [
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

const TOKEN_KEY = 'push-token';
const native = () => Capacitor.isNativePlatform();

/** Chiede a Firebase il token di questo telefono e lo salva sul server. */
async function registerNative(channel: string) {
  if (Capacitor.getPlatform() === 'android') {
    await PushNotifications.createChannel({ id: 'partite', name: channel, importance: 4 });
  }
  const token = await new Promise<string>((resolve, reject) => {
    PushNotifications.addListener('registration', (t) => resolve(t.value));
    PushNotifications.addListener('registrationError', (e) => reject(new Error(e.error)));
    setTimeout(() => reject(new Error('timeout')), 20_000);
    PushNotifications.register().catch(reject);
  });
  const res = await saveNativePush(token, Capacitor.getPlatform());
  if (!res.ok) throw new Error(res.error);
  const old = localStorage.getItem(TOKEN_KEY);
  if (old && old !== token) await removePushSubscription(old);
  localStorage.setItem(TOKEN_KEY, token);
}

/**
 * compact: per la pagina iniziale. Mostra solo l'invito ad attivarle se sono spente,
 * ma serve sempre lì: a ogni apertura dell'app rinnova il token del telefono.
 */
export function PushSettings({ initialPrefs = { reminders: true, results: true, round: true, bonus: true }, compact }: { initialPrefs?: Prefs; compact?: boolean }) {
  const t = useT();
  const [state, setState] = useState<State>('loading');
  const [prefs, setPrefs] = useState<Prefs>(initialPrefs);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (native()) {
        if (!Capacitor.isPluginAvailable('PushNotifications')) return setState('native-old');
        const { receive } = await PushNotifications.checkPermissions();
        if (receive === 'denied') return setState('denied');
        if (receive !== 'granted' || !localStorage.getItem(TOKEN_KEY)) return setState('off');
        setState('on');
        registerNative(t('Partite e pronostici')).catch(() => {}); // il token può cambiare: lo rinfresco a ogni apertura
        return;
      }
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
  }, [t]);

  function enable() {
    start(async () => {
      try {
        if (native()) {
          const { receive } = await PushNotifications.requestPermissions();
          if (receive !== 'granted') { setState(receive === 'denied' ? 'denied' : 'off'); return; }
          await registerNative(t('Partite e pronostici'));
          setState('on');
          setMsg(t('Notifiche attive su questo telefono'));
          return;
        }
        const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!key) { setMsg(t('Notifiche non ancora configurate sul server.')); return; }
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') { setState(permission === 'denied' ? 'denied' : 'off'); return; }
        const reg = await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
        const res = await savePushSubscription(JSON.parse(JSON.stringify(sub)));
        if (!res.ok) { setMsg(res.error ?? t('Errore')); return; }
        setState('on');
        setMsg(t('Notifiche attive su questo dispositivo'));
      } catch {
        setMsg(t('Non è stato possibile attivare le notifiche'));
      }
    });
  }

  function disable() {
    start(async () => {
      if (native()) {
        const token = localStorage.getItem(TOKEN_KEY);
        if (token) await removePushSubscription(token);
        localStorage.removeItem(TOKEN_KEY);
      } else {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          await removePushSubscription(sub.endpoint);
          await sub.unsubscribe();
        }
      }
      setState('off');
      setMsg(t('Notifiche disattivate su questo dispositivo'));
    });
  }

  function toggle(k: keyof Prefs) {
    const next = { ...prefs, [k]: !prefs[k] };
    setPrefs(next);
    start(() => savePushPrefs(next));
  }

  if (compact) {
    return state === 'off' ? (
      <div>
        <button onClick={enable} disabled={pending} className="min-h-[44px] w-full text-sm text-muted underline">{t('Attiva notifiche su questo telefono')}</button>
        {msg && <p role="status" className="text-sm text-accent">{msg}</p>}
      </div>
    ) : null;
  }

  return (
    <div className="py-2">
      {state === 'loading' && <p className="text-sm text-muted">{t('Controllo il dispositivo…')}</p>}
      {state === 'native-old' && <p className="text-sm">{t('Per ricevere le notifiche serve la nuova versione dell\'app:')} <a href="/scarica" className="text-accent underline">{t('scaricala qui')}</a> {t('e installala sopra questa.')}</p>}
      {state === 'unsupported' && <p className="text-sm text-muted">{t('Questo browser non supporta le notifiche. Prova da Chrome o dall\'app aggiunta alla schermata Home.')}</p>}
      {state === 'ios-install' && (
        <p className="text-sm">
          {t('Su iPhone le notifiche funzionano solo dall\'app installata: tocca')} <b>{t('Condividi')}</b> {t('e poi')} <b>{t('Aggiungi alla schermata Home')}</b>{t(', apri Isly Calcio da lì e torna qui.')}
        </p>
      )}
      {state === 'denied' && <p className="text-sm">{t('Hai bloccato le notifiche per questo sito. Riattivale dalle impostazioni del telefono, alla voce notifiche del browser o dell\'app.')}</p>}
      {state === 'off' && <button onClick={enable} disabled={pending} className="btn-primary w-full">{t('Attiva notifiche su questo telefono')}</button>}
      {state === 'on' && (
        <>
          <div className="mb-2">
            {LABELS.map(([k, label]) => (
              <label key={k} className="flex min-h-[44px] items-center gap-3 border-b border-line text-sm">
                <input type="checkbox" checked={prefs[k]} onChange={() => toggle(k)} className="h-5 w-5 accent-[rgb(var(--red))]" />
                {t(label)}
              </label>
            ))}
          </div>
          <button onClick={disable} disabled={pending} className="text-sm text-muted underline">{t('Disattiva su questo telefono')}</button>
        </>
      )}
      {msg && <p className="mt-2 text-sm text-accent">{msg}</p>}
    </div>
  );
}

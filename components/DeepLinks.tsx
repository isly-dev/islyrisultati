'use client';

import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

/** Nell'app nativa: un invito toccato fuori (es. WhatsApp) o una notifica aprono qui la loro pagina. */
export function DeepLinks({ style }: { style: string }) {
  // icone scure su Giorno, chiare sugli stili sempre scuri; Schedina segue il telefono
  useEffect(() => {
    if (Capacitor.isNativePlatform()) SystemBars.setStyle({ style: style === 'schedina' ? SystemBarsStyle.Default : style === 'giorno' ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {});
  }, [style]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const open = (url: string) => {
      const u = new URL(url, location.origin);
      if (u.origin === location.origin) location.assign(u.pathname + u.search);
    };
    const subs = [App.addListener('appUrlOpen', ({ url }) => open(url))];
    // l'APK 1.0 non ha ancora le notifiche
    if (Capacitor.isPluginAvailable('PushNotifications')) {
      subs.push(PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => open(notification.data?.url ?? '/')));
    }
    return () => { subs.forEach((p) => p.then((s) => s.remove())); };
  }, []);
  return null;
}

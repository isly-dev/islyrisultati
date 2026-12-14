'use client';

import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

/** Nell'app nativa: un invito toccato fuori (es. WhatsApp) apre qui la sua pagina. */
export function DeepLinks() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = App.addListener('appUrlOpen', ({ url }) => {
      const u = new URL(url);
      if (u.origin === location.origin) location.assign(u.pathname + u.search);
    });
    return () => { sub.then((s) => s.remove()); };
  }, []);
  return null;
}

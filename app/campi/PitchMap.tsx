'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { useT } from '@/components/Lang';

export type Pin = { id: string; name: string; lat: number; lng: number };

/** Mappa OpenStreetMap: gratis e senza chiave, ma la scritta con la fonte è obbligatoria. */
export function PitchMap({ pins, city }: { pins: Pin[]; city: string }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(pins);
  useEffect(() => {
    let off = false, map: import('leaflet').Map | undefined;
    import('leaflet').then((L) => {
      if (off || !box.current) return;
      const list = JSON.parse(key) as Pin[];
      map = L.map(box.current, { scrollWheelZoom: false });
      // shortcut: server pubblico di OpenStreetMap, va bene per poco traffico; con molti utenti serve un fornitore di mappe
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
      for (const p of list) {
        const popup = document.createElement('a');
        popup.href = `#campo-${p.id}`;
        popup.textContent = `${p.name} ›`; // testo, non HTML: il nome viene dal database
        const icon = L.divIcon({ className: 'pin', iconSize: [30, 30], iconAnchor: [15, 36], popupAnchor: [0, -32] });
        L.marker([p.lat, p.lng], { icon, title: p.name, alt: p.name }).addTo(map).bindPopup(popup);
      }
      map.fitBounds(L.latLngBounds(list.map((p) => [p.lat, p.lng])), { padding: [44, 44], maxZoom: 15 });
    });
    return () => { off = true; map?.remove(); };
  }, [key]);
  // isolate: i livelli interni della mappa non devono coprire l'intestazione fissa
  return <div ref={box} role="region" aria-label={t('Mappa dei campi di {city}', { city })} className="isolate my-3.5 h-[320px] w-full border border-line [border-radius:14px]" />;
}

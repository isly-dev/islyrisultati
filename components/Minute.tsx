'use client';

import { useSyncExternalStore } from 'react';
import { laterMinute } from '@/lib/board';

// i minuti arrivati in diretta, per partita: cambiano il numero a schermo senza ricaricare la pagina
let minutes = new Map<number, string>();
const none = new Map<number, string>();
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export function setMinute(id: number, minute: string) {
  minutes = new Map(minutes).set(id, minute);
  listeners.forEach((f) => f());
}

/** Rimette in text (la scritta del server) il minuto più recente. */
export function useMinutes() {
  const live = useSyncExternalStore(subscribe, () => minutes, () => none);
  return (id: number, minute: string | null | undefined, text: string) =>
    minute ? text.replace(minute, laterMinute(minute, live.get(id))) : text;
}

export function Minute({ id, minute, text }: { id: number; minute: string | null | undefined; text: string }) {
  return <>{useMinutes()(id, minute, text)}</>;
}

'use client';

import { useState } from 'react';
import type { Pitch } from '@/lib/pickupServer';
import { useT } from '@/components/Lang';

/** Campo dall'elenco, scritto a mano o da decidere; il prezzo dell'elenco si può correggere. */
export function PlaceFields({ pitches, initial }: { pitches: Pitch[]; initial: string }) {
  const t = useT();
  const priceOf = (id: string) => String(pitches.find((p) => p.id === id)?.price ?? '');
  const [pitch, setPitch] = useState(initial);
  const [price, setPrice] = useState(priceOf(initial));
  return (
    <>
      <div>
        <label className="label" htmlFor="campo">{t('Campo')}</label>
        <select id="campo" name="campo" className="input" value={pitch} onChange={(e) => { setPitch(e.target.value); setPrice(priceOf(e.target.value)); }}>
          <option value="">{t('Da decidere')}</option>
          {pitches.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.city}</option>)}
          <option value="altro">{t('Un altro campo')}</option>
        </select>
      </div>
      {pitch === 'altro' && <div><label className="label" htmlFor="luogo">{t('Dove si gioca')}</label><input id="luogo" name="luogo" className="input" minLength={2} maxLength={60} required /></div>}
      <div><label className="label" htmlFor="prezzo">{t('Prezzo del campo in euro, se lo sai')}</label><input id="prezzo" name="prezzo" type="number" inputMode="numeric" min={0} max={1000} step={1} className="input" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
    </>
  );
}

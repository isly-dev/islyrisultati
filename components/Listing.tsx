'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import 'leaflet/dist/leaflet.css';
import { useT } from '@/components/Lang';
import { FEATURES, photoUrl, type ManagedPitch } from '@/lib/booking';
import { addPhoto, removePhoto, saveListing, submitPitch } from '@/app/gestore/actions';
import { useForm } from '@/app/gestore/impostazioni/forms';

type At = { lat: number; lng: number } | null;
const START = { lat: 42.0, lng: 14.99 }; // si parte da Termoli

/** Il punto del campo: un tocco sulla mappa, o la posizione del telefono se sei lì. */
function LocationPicker({ initial }: { initial: At }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<At>(initial);
  const [busy, setBusy] = useState(false);
  const move = useRef<(p: { lat: number; lng: number }) => void>(() => {});
  useEffect(() => {
    let off = false, map: import('leaflet').Map | undefined;
    import('leaflet').then((L) => {
      if (off || !box.current) return;
      map = L.map(box.current, { scrollWheelZoom: false }).setView(initial ?? START, initial ? 16 : 13);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
      const icon = L.divIcon({ className: 'pin', iconSize: [30, 30], iconAnchor: [15, 36] });
      let pin = initial ? L.marker(initial, { icon }).addTo(map) : null;
      move.current = (p) => {
        if (pin) pin.setLatLng(p); else pin = L.marker(p, { icon }).addTo(map!);
        map!.setView(p, Math.max(map!.getZoom(), 16));
        setAt({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) });
      };
      map.on('click', (e) => move.current(e.latlng));
    });
    return () => { off = true; map?.remove(); };
  }, [initial]);
  const here = () => {
    setBusy(true);
    navigator.geolocation?.getCurrentPosition(
      (p) => { move.current({ lat: p.coords.latitude, lng: p.coords.longitude }); setBusy(false); },
      () => setBusy(false), { enableHighAccuracy: true, timeout: 15_000 },
    );
  };
  return (
    <div>
      <span className="label">{t('Dove si trova')}</span>
      <p className="mb-2 text-sm text-muted">{t('Tocca la mappa sul punto del campo.')}</p>
      <div ref={box} role="region" aria-label={t('Mappa per scegliere il punto del campo')} className="isolate h-[260px] w-full border border-line [border-radius:14px]" />
      <input type="hidden" name="lat" value={at?.lat ?? ''} /><input type="hidden" name="lng" value={at?.lng ?? ''} />
      <button type="button" onClick={here} disabled={busy} className="btn-ghost mt-2 w-full">{busy ? t('Cerco dove sei…') : t('Sono al campo: usa la mia posizione')}</button>
    </div>
  );
}

/** I campi del centro all'iscrizione: uno per riga, fino a 8. Dopo si cambiano da Campi e orari. */
function Courts() {
  const t = useT();
  const [rows, setRows] = useState([1]);
  return (
    <fieldset>
      <legend className="label">{t('I tuoi campi')}</legend>
      <p className="mb-2 text-sm text-muted">{t('Uno per ogni campo che si prenota a parte.')}</p>
      {rows.map((n, i) => (
        <div key={n} className="card mb-2.5 !p-3">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1"><label className="label" htmlFor={`campo-${n}`}>{t('Nome')}</label>
              <input id={`campo-${n}`} name="campo" className="input" maxLength={30} defaultValue={t('Campo {n}', { n: i + 1 })} required /></div>
            {rows.length > 1 && <button type="button" onClick={() => setRows(rows.filter((x) => x !== n))} className="btn-ghost !px-3 !text-danger" aria-label={t('Togli {nome}', { nome: t('Campo {n}', { n: i + 1 }) })}>{t('Togli')}</button>}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <div><label className="label" htmlFor={`giocatori-${n}`}>{t('Giocatori')}</label>
              <select id={`giocatori-${n}`} name="giocatori" className="input" defaultValue={10}>{[5, 7, 8, 11].map((k) => <option key={k} value={k * 2}>{t('{n} contro {n}', { n: k })}</option>)}</select></div>
            <div><label className="label" htmlFor={`prezzo-${n}`}>{t('Prezzo, €')}</label><input id={`prezzo-${n}`} name="prezzo" type="number" inputMode="numeric" min={0} max={1000} step={1} className="input" required /></div>
          </div>
        </div>
      ))}
      {rows.length < 8 && <button type="button" onClick={() => setRows([...rows, Math.max(...rows) + 1])} className="btn-ghost w-full">{t('+ Aggiungi un campo')}</button>}
    </fieldset>
  );
}

/** Iscrizione di un campo nuovo (senza pitch) o modifica dell'annuncio. */
export function ListingForm({ pitch }: { pitch?: ManagedPitch }) {
  const t = useT();
  const { pending, onSubmit, note } = useForm((f) => (pitch ? saveListing(pitch.id, f) : submitPitch(f)));
  const fixed = pitch?.review === 'ok'; // approvato: nome e città restano quelli controllati
  const [initial] = useState<At>(pitch?.lat != null && pitch.lng != null ? { lat: pitch.lat, lng: pitch.lng } : null);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div><label className="label" htmlFor="nome">{t('Nome del centro sportivo')}</label>
        <input id="nome" name="nome" className="input" minLength={2} maxLength={60} required defaultValue={pitch?.name} readOnly={fixed} placeholder={t('Per esempio Centro Sportivo Rossi')} /></div>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2.5">
        <div><label className="label" htmlFor="citta">{t('Città')}</label><input id="citta" name="citta" className="input" minLength={2} maxLength={40} required defaultValue={pitch?.city} readOnly={fixed} /></div>
        <div><label className="label" htmlFor="indirizzo">{t('Indirizzo')}</label><input id="indirizzo" name="indirizzo" className="input" maxLength={100} defaultValue={pitch?.address ?? ''} /></div>
      </div>
      {fixed && <p className="text-sm text-muted">{t('Nome e città non si cambiano dopo il controllo.')}</p>}
      {!pitch && (
        <div><label className="label" htmlFor="telefono">{t('Telefono per chi gioca')}</label><input id="telefono" name="telefono" type="tel" className="input" maxLength={20} required /></div>
      )}
      <LocationPicker initial={initial} />
      <fieldset>
        <legend className="label">{t('Cosa c\'è')}</legend>
        <div className="flex flex-wrap gap-2">
          {FEATURES.map(([k, label]) => (
            <label key={k} className="chip inline-flex min-h-[44px] cursor-pointer items-center has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-[rgb(var(--on))] has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
              <input type="checkbox" name="servizi" value={k} defaultChecked={pitch?.features.includes(k)} className="sr-only" />{t(label)}
            </label>
          ))}
        </div>
      </fieldset>
      <div><label className="label" htmlFor="descrizione">{t('Descrizione')} <span className="font-normal normal-case text-muted">{t('(se vuoi)')}</span></label>
        <textarea id="descrizione" name="descrizione" rows={4} maxLength={600} className="input !h-auto py-3" defaultValue={pitch?.description ?? ''} placeholder={t('Che campi sono, come si arriva, cosa portare.')} /></div>
      {!pitch && <Courts />}
      {!pitch && <p className="text-sm text-muted">{t('Lo controlliamo prima di mostrarlo a chi gioca: ti avvisiamo. Intanto puoi preparare orari e foto.')}</p>}
      <div><button disabled={pending} className="btn-primary w-full">{pending ? t('Un attimo…') : pitch ? t('Salva') : t('Iscrivi il campo')}</button>{note}</div>
    </form>
  );
}

/** Rimpicciolisce la foto sul telefono: si carica in fretta e resta sotto i 2 MB. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('foto'))), 'image/jpeg', 0.82));
}

/** Fino a 5 foto, facoltative. */
export function PhotoForm({ pitch, photos }: { pitch: string; photos: string[] }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (job: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    setError(null);
    try { const r = await job(); if (!r.ok) setError(r.error ?? null); } catch { setError(t('Questa foto non va bene: prova con un\'altra')); }
  });
  const add = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])].slice(0, 5 - photos.length);
    e.target.value = '';
    run(async () => {
      for (const file of files) {
        const f = new FormData();
        f.append('foto', new File([await shrink(file)], 'foto.jpg', { type: 'image/jpeg' }));
        const r = await addPhoto(pitch, f);
        if (!r.ok) return r;
      }
      return { ok: true };
    });
  };
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {photos.map((p) => (
          <div key={p} className="relative aspect-square overflow-hidden border border-line [border-radius:10px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl(p)} alt="" className="h-full w-full object-cover" />
            <button type="button" disabled={pending} onClick={() => run(() => removePhoto(pitch, p))} aria-label={t('Togli la foto')}
              className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-xl text-white">×</button>
          </div>
        ))}
        {photos.length < 5 && (
          <label className="grid aspect-square cursor-pointer place-items-center border border-dashed border-line text-center text-sm font-semibold text-accent [border-radius:10px] has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
            <input type="file" accept="image/*" multiple onChange={add} disabled={pending} className="sr-only" />
            {pending ? t('Un attimo…') : t('+ Aggiungi foto')}
          </label>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}

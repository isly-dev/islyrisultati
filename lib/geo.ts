export type Spot = { lat: number | null; lng: number | null };

/** Distanza in km in linea d'aria (formula dell'emisenoverso). */
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** I campi più vicini a chi guarda, con la distanza. Quelli senza posizione restano fuori: non si sa dove siano. */
export function nearest<P extends Spot>(pitches: P[], at: { lat: number; lng: number }, n = 8) {
  return pitches
    .flatMap((p) => (p.lat == null || p.lng == null ? [] : [{ ...p, km: km(at, { lat: p.lat, lng: p.lng }) }]))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}

/** "800 m", "3,4 km", "12 km". */
export const fmtKm = (d: number, lang: 'it' | 'en') =>
  d < 1 ? `${Math.max(100, Math.round(d * 10) * 100)} m` : `${(d < 10 ? d.toFixed(1) : String(Math.round(d))).replace('.', lang === 'it' ? ',' : '.')} km`;

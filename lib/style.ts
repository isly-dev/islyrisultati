export const STYLES = [
  { id: 'stadio', name: 'Stadio 3D', bar: '#06100b', swatch: ['#06100b', '#124a2b', '#c6ff3d'] },
  { id: 'schedina', name: 'Schedina', bar: null, swatch: ['#fbf8f1', '#141414', '#c8231b'] },
  { id: 'tabellone', name: 'Tabellone', bar: '#0b0b0b', swatch: ['#0b0b0b', '#262626', '#ffb21a'] },
] as const;
export type StyleId = (typeof STYLES)[number]['id'];

/** Lo stile scelto su questo dispositivo; di default Stadio 3D. */
export const styleOf = (v: string | undefined): StyleId => STYLES.find((s) => s.id === v)?.id ?? 'stadio';

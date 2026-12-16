export const STYLES = [
  { id: 'giorno', name: 'Giorno', bar: '#f3f6fb', swatch: ['#f3f6fb', '#d3dce9', '#d0162d'] },
  { id: 'notte', name: 'Notte', bar: '#060d18', swatch: ['#060d18', '#1a2a44', '#e11d33'] },
  { id: 'tabellone', name: 'Tabellone', bar: '#0b0b0b', swatch: ['#0b0b0b', '#262626', '#ffb21a'] },
] as const;
export type StyleId = (typeof STYLES)[number]['id'];

/** Lo stile scelto su questo dispositivo; di default Notte, anche per chi aveva uno stile tolto. */
export const styleOf = (v: string | undefined): StyleId => STYLES.find((s) => s.id === v)?.id ?? 'notte';

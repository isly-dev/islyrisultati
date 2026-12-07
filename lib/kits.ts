// Colori sociali per la striscia accanto al nome squadra (solo colori, nessun logo).
// Le sigle sono quelle di football-data.org; alcune squadre hanno varianti.
const KITS: Record<string, [string, string]> = {
  INT: ['#1c4fa0', '#111111'], COM: ['#1d5fa8', '#ffffff'], JUV: ['#111111', '#ffffff'],
  BFC: ['#a3202a', '#1a2d5a'], BOL: ['#a3202a', '#1a2d5a'], MIL: ['#c8231b', '#111111'],
  LAZ: ['#86c5ea', '#ffffff'], ROM: ['#8e1f2f', '#f0b323'], ROMA: ['#8e1f2f', '#f0b323'],
  ATA: ['#1d4f9c', '#111111'], FIO: ['#5b2a86', '#ffffff'], CAG: ['#a3202a', '#1a2d5a'],
  NAP: ['#2a8fd6', '#ffffff'], TOR: ['#7a1f1f', '#ffffff'], GEN: ['#b21f2d', '#1a2d5a'],
  LEC: ['#f2c618', '#c8231b'], UDI: ['#111111', '#ffffff'], PAR: ['#f2d218', '#1d4f9c'],
  SAS: ['#1d8a46', '#111111'], HVE: ['#f2c618', '#1d3f8c'], VER: ['#f2c618', '#1d3f8c'],
  PIS: ['#111111', '#1d4f9c'], CRE: ['#8a8f96', '#c8231b'], EMP: ['#1d4f9c', '#ffffff'],
  MON: ['#c8231b', '#ffffff'], VEN: ['#111111', '#1d8a46'], SAM: ['#1d4f9c', '#ffffff'],
  SPE: ['#ffffff', '#111111'], SAL: ['#7a1f1f', '#ffffff'], FRO: ['#f2d218', '#1d4f9c'],
};

export function kitColors(tla: string | null, name: string): [string, string] {
  const k = tla ? KITS[tla.toUpperCase()] : undefined;
  if (k) return k;
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return [`hsl(${h} 55% 38%)`, '#ffffff'];
}

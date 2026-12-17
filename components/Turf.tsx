import { spots, type Place } from '@/lib/pickup';

export const SHIRT = 'M13 2 L3 8 L7 17 L11 15 V34 H29 V15 L33 17 L37 8 L27 2 C25 6 15 6 13 2Z';

export type Look = 'chiari' | 'scuri' | 'tu' | 'vuoto';
const LOOKS: Record<Look, { fill: string; stroke: string; dash?: string }> = {
  chiari: { fill: '#eef5ef', stroke: '#06100b' },
  scuri: { fill: '#13211a', stroke: '#eef5ef' },
  tu: { fill: '#c6ff3d', stroke: '#06100b' },
  vuoto: { fill: 'rgb(6 16 11 / .35)', stroke: '#c6ff3d', dash: '4 3' },
};

export function Shirt({ look, width = 34, plus }: { look: Look; width?: number; plus?: boolean }) {
  const l = LOOKS[look];
  return (
    <svg aria-hidden width={width} height={width * 0.9} viewBox="0 0 40 36" className="mx-auto block max-w-full">
      <path d={SHIRT} fill={l.fill} stroke={l.stroke} strokeWidth="2" strokeDasharray={l.dash} />
      {plus && <path d="M20 14v12M14 20h12" stroke={l.stroke} strokeWidth="3" strokeLinecap="round" />}
    </svg>
  );
}

/** quiet: il nome lo sente solo chi usa il lettore di schermo. In 22 le scritte si coprirebbero. */
export type Spot = { name: string; look: Look; quiet?: boolean };

/** Il campo visto dalla tribuna, con una maglia per ogni posto: chiari in alto, scuri in basso. add: le maglie vuote si toccano. */
export function Turf({ teams, label, add }: { teams: [Spot[], Spot[]]; label: string; add?: { label: string; run: (at: Place) => void } }) {
  const s = spots(teams[0].length);
  const x = (y: number) => s.edge(y);
  const band = (a: number, b: number) => `M0 ${a}H358V${b}H0Z`;
  const n = 8, step = (i: number) => s.top + (s.bottom - s.top) * (i / n) ** 1.25;
  const outline = `M${x(s.top)} ${s.top} H${358 - x(s.top)} L${358 - x(s.bottom)} ${s.bottom} H${x(s.bottom)}Z`;
  return (
    <div className="relative mx-auto w-full max-w-[420px]" style={{ aspectRatio: `358 / ${s.height}` }}>
      <svg aria-hidden viewBox={`0 0 358 ${s.height}`} className="absolute inset-0 h-full w-full">
        <defs><clipPath id="prato"><path d={outline} /></clipPath></defs>
        <path d={`M${x(s.top)} ${s.top} L4 ${s.bottom} v12 H354 v-12 L${358 - x(s.top)} ${s.top}Z`} fill="#0b2c1a" />
        <g clipPath="url(#prato)">
          <rect width="358" height={s.height} fill="#17613a" />
          <path d={[0, 2, 4, 6].map((i) => band(step(i), step(i + 1))).join('')} fill="#1f7a4b" />
        </g>
        <g fill="none" stroke="#eef5ef" strokeOpacity=".7" strokeWidth="2.5" strokeLinejoin="round">
          <path d={outline} />
          <path d={`M${x(s.middle)} ${s.middle} H${358 - x(s.middle)}`} />
          <ellipse cx="179" cy={s.middle} rx="54" ry="25" />
          <path d={`M122 ${s.top} c-4 44 118 44 114 0 M94 ${s.bottom} c4 -80 166 -80 170 0`} />
        </g>
        <path d={`M150 ${s.top} V2 H208 V${s.top}`} fill="none" stroke="#eef5ef" strokeWidth="3" />
      </svg>
      <ul aria-label={label}>
        {teams.map((team, side) => team.map((p, i) => {
          const at = s.places[side][i], free = add && p.look === 'vuoto';
          const shirt = (
            <>
              <Shirt look={p.look} width={side ? 40 : 33} plus={free} />
              <span className={`mt-px inline-block max-w-full truncate rounded-md bg-[#06100b] px-1.5 text-[13px] font-semibold leading-[18px] text-[#eef5ef] ${p.quiet ? 'opacity-0' : ''}`}>{p.name}</span>
            </>
          );
          return (
            <li key={`${side}${i}`} className={`absolute ${team.length === 5 ? 'w-[27%]' : 'w-[21%]'} -translate-x-1/2 -translate-y-1/2 text-center`} style={{ left: `${at.x / 3.58}%`, top: `${(at.y / s.height) * 100}%` }}>
              {free ? <button type="button" aria-haspopup="dialog" aria-label={add.label} onClick={() => add.run({ side: side as 0 | 1, spot: i })} className="block w-full">{shirt}</button> : shirt}
            </li>
          );
        }))}
      </ul>
    </div>
  );
}

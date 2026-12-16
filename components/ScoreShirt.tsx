import { SHIRT } from '@/components/Turf';

/** Maglia con il pronostico stampato sopra. */
export function ScoreShirt({ text, tone }: { text: string; tone: 'me' | 'up' | 'out' | 'meOut' }) {
  const [fill, stroke, ink] = { me: ['#c6ff3d', '#06100b', '#06100b'], up: ['#eef5ef', '#06100b', '#06100b'], out: ['#2f4037', '#93a99b', '#eef5ef'], meOut: ['#56701c', '#c6ff3d', '#ffffff'] }[tone];
  return (
    <svg aria-hidden viewBox="0 0 40 36" className="block w-full">
      <path d={SHIRT} fill={fill} stroke={stroke} strokeWidth="1.5" />
      <text x="20" y="25" textAnchor="middle" fill={ink} style={{ fontFamily: 'var(--f-anton), Impact, sans-serif' }} fontSize={text.length > 3 ? 9.5 : 12}>{text}</text>
    </svg>
  );
}

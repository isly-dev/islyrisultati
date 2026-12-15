import type { Config } from 'tailwindcss';

const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        table: v('table'), // il "tavolo" sotto il foglio
        paper: v('paper'),
        bg: v('paper'),
        card: v('paper'),
        card2: v('tint'),
        tint: v('tint'),
        ink: v('ink'),
        line: v('rule'),
        muted: v('mut'),
        accent: v('red'),
        danger: v('danger'),
        gold: v('red'),
        up: v('green'),
      },
      fontFamily: {
        sans: ['var(--font-text)', 'system-ui', 'sans-serif'],
        cond: ['var(--font-cond)', 'var(--font-text)', 'sans-serif'],
      },
      boxShadow: {
        // ogni stile definisce le sue ombre in globals.css
        lift: 'var(--sh-lift)',
        press: 'var(--sh-press)',
        key: 'var(--sh-key)',
        inset: 'var(--sh-inset)',
        sheet: 'var(--sh-sheet)',
      },
    },
  },
  plugins: [],
} satisfies Config;

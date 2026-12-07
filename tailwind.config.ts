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
        danger: v('red'),
        gold: v('red'),
        up: v('green'),
      },
      fontFamily: {
        sans: ['var(--font-text)', 'system-ui', 'sans-serif'],
        cond: ['var(--font-cond)', 'var(--font-text)', 'sans-serif'],
      },
      boxShadow: {
        lift: '0 1px 0 rgb(var(--rule)), 0 10px 18px -12px rgb(var(--shadow) / .45)',
        press: '0 5px 0 rgb(var(--red)), 0 12px 20px -8px rgb(var(--shadow) / .45)',
        key: '0 4px 0 rgb(var(--rule)), 0 8px 12px -8px rgb(var(--shadow) / .45)',
        inset: 'inset 0 3px 4px -2px rgb(var(--shadow) / .45)',
        sheet: '0 30px 60px -20px rgb(var(--shadow) / .5), 0 0 0 1px rgb(var(--rule))',
      },
    },
  },
  plugins: [],
} satisfies Config;

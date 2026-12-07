import type { Config } from 'tailwindcss';

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#060a0c',
        card: '#0e1518',
        card2: '#131d21',
        line: '#1d2b30',
        muted: '#8a9aa0',
        accent: { DEFAULT: '#3ddc5a', dark: '#22b33f', glow: '#6cf27f' },
        gold: '#f5c542',
        silver: '#c9d3d8',
        bronze: '#e0915a',
        danger: '#ff5a5a',
      },
      boxShadow: { glow: '0 0 24px rgba(61,220,90,.35)' },
    },
  },
  plugins: [],
} satisfies Config;

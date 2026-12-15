import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { Anton, Barlow, Barlow_Condensed, Inter, Oswald, Roboto_Mono } from 'next/font/google';
import { STYLES, styleOf } from '@/lib/style';
import './globals.css';
import { DeepLinks } from '@/components/DeepLinks';

// Stadio 3D (predefinito) si carica subito, gli altri font solo quando servono
const inter = Inter({ subsets: ['latin'], variable: '--f-inter' });
const anton = Anton({ subsets: ['latin'], weight: '400', variable: '--f-anton' });
const barlow = Barlow({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--f-barlow', preload: false });
const barlowCond = Barlow_Condensed({ subsets: ['latin'], weight: ['500', '600', '700', '800'], variable: '--f-barlow-cond', preload: false });
const oswald = Oswald({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--f-oswald', preload: false });
const mono = Roboto_Mono({ subsets: ['latin'], weight: ['500', '700'], variable: '--f-mono', preload: false });
const fonts = [inter, anton, barlow, barlowCond, oswald, mono].map((f) => f.variable).join(' ');

const currentStyle = async () => styleOf((await cookies()).get('stile')?.value);

export const metadata: Metadata = {
  title: 'Isly Risultati',
  description: 'Giochi di pronostici di calcio con gli amici',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg' },
  appleWebApp: { capable: true, title: 'Isly Risultati', statusBarStyle: 'default' },
};

export async function generateViewport(): Promise<Viewport> {
  const style = await currentStyle();
  const bar = STYLES.find((s) => s.id === style)?.bar;
  return {
    themeColor: bar ?? [
      { media: '(prefers-color-scheme: light)', color: '#fbf8f1' },
      { media: '(prefers-color-scheme: dark)', color: '#1c1b18' },
    ],
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const style = await currentStyle();
  return (
    <html lang="it" data-theme={style} className={fonts}>
      <body className="font-sans text-ink antialiased">
        <div className="sheet">{children}</div>
        <DeepLinks style={style} />
      </body>
    </html>
  );
}

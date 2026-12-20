import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { Anton, Barlow_Condensed, Inter, Oswald, Roboto_Mono } from 'next/font/google';
import { STYLES, styleOf } from '@/lib/style';
import './globals.css';
import { Brand } from '@/components/Brand';
import { LangProvider } from '@/components/Lang';
import { GetApp } from '@/components/GetApp';
import { DeepLinks } from '@/components/DeepLinks';
import { AppNav } from '@/components/AppNav';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/lang';

// Giorno e Notte si caricano subito, gli altri font solo quando servono
const inter = Inter({ subsets: ['latin'], variable: '--f-inter' });
const anton = Anton({ subsets: ['latin'], weight: '400', variable: '--f-anton', preload: false });
const barlowCond = Barlow_Condensed({ subsets: ['latin'], weight: ['500', '600', '700', '800'], variable: '--f-barlow-cond' });
const oswald = Oswald({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--f-oswald', preload: false });
const mono = Roboto_Mono({ subsets: ['latin'], weight: ['500', '700'], variable: '--f-mono', preload: false });
const fonts = [inter, anton, barlowCond, oswald, mono].map((f) => f.variable).join(' ');

const currentStyle = async () => styleOf((await cookies()).get('stile')?.value);

export const generateMetadata = async (): Promise<Metadata> => ({
  title: 'Isly Calcio',
  description: (await getT())('Pronostici, calcetto e campi con gli amici'),
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg' },
  appleWebApp: { capable: true, title: 'Isly Calcio', statusBarStyle: 'default' },
});

export async function generateViewport(): Promise<Viewport> {
  const style = await currentStyle();
  const bar = STYLES.find((s) => s.id === style)?.bar;
  return {
    themeColor: bar,
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // la barra in basso solo per chi è entrato: chi apre un campo da un link non deve finire al login
  const [style, { lang }, { data: auth }] = await Promise.all([currentStyle(), getT(), (await createClient()).auth.getClaims()]);
  return (
    <html lang={lang} data-theme={style} className={fonts}>
      <body className="font-sans text-ink antialiased">
        <LangProvider lang={lang}><div className="sheet"><Brand /><GetApp />{children}</div>{auth?.claims && <AppNav />}</LangProvider>
        <DeepLinks style={style} />
      </body>
    </html>
  );
}

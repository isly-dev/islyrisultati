import type { Metadata, Viewport } from 'next';
import { Barlow, Barlow_Condensed } from 'next/font/google';
import './globals.css';
import { DeepLinks } from '@/components/DeepLinks';

const text = Barlow({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-text' });
const cond = Barlow_Condensed({ subsets: ['latin'], weight: ['500', '600', '700', '800'], variable: '--font-cond' });

export const metadata: Metadata = {
  title: 'Isly Risultati',
  description: 'Giochi di pronostici di calcio con gli amici',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg' },
  appleWebApp: { capable: true, title: 'Isly Risultati', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbf8f1' },
    { media: '(prefers-color-scheme: dark)', color: '#1c1b18' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className={`${text.variable} ${cond.variable}`}>
      <body className="font-sans text-ink antialiased">
        <div className="sheet">{children}</div>
        <DeepLinks />
      </body>
    </html>
  );
}

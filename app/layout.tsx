import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Isly Risultati',
  description: 'Giochi di pronostici di calcio con gli amici',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Isly Risultati', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = { themeColor: '#060a0c', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it">
      <body className={`${inter.className} text-white antialiased`}>
        <div className="mx-auto max-w-md px-4 pb-28">{children}</div>
      </body>
    </html>
  );
}

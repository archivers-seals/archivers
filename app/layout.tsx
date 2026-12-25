import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Manrope, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { NAME, TAGLINE, SITE, X_URL } from '@/lib/brand';
import { Mark } from '@/components/Mark';
import { RegisterSW } from '@/components/Start';

const sans = Manrope({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  title: { default: `${NAME}: ${TAGLINE}`, template: `%s · ${NAME}` },
  description: 'Finalized Solana blocks, cut into 1 MiB pieces, sealed on phones and proved every five minutes. Runs in the browser, installs to the home screen.',
  ...(SITE ? { metadataBase: new URL(SITE) } : {}),
  appleWebApp: { capable: true, title: NAME, statusBarStyle: 'black-translucent' },
  icons: { icon: '/icons/192.png', apple: '/icons/180.png' },
};
export const viewport: Viewport = { themeColor: '#06070b', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <header className="top">
          <div className="wrap">
            <Link href="/" className="brand"><Mark size={30} />{NAME}</Link>
            <nav className="nav">
              <Link href="/explorer">Explorer</Link>
              <Link href="/paper" className="hide-s">Paper</Link>
              {X_URL ? <a href={X_URL} target="_blank" rel="noreferrer" aria-label="X" className="xlink"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg></a> : null}
              <Link href="/keep" className="cta">Keep</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer>
          <div className="wrap">
            <span>{NAME}. Version 1 keeps block headers and transaction signatures.</span>
            <span style={{ display: 'flex', gap: 16 }}>
              <Link href="/explorer">Explorer</Link><Link href="/paper">Paper</Link><Link href="/keep">Keeper</Link>
              {X_URL ? <a href={X_URL} target="_blank" rel="noreferrer">X</a> : null}
            </span>
          </div>
        </footer>
        <RegisterSW />
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Manrope, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { NAME, TAGLINE, SITE, X_URL, GITHUB_URL } from '@/lib/brand';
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
              <a href={GITHUB_URL} target="_blank" rel="noreferrer" aria-label="GitHub" className="xlink"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden><path fill="currentColor" d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/></svg></a>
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
              <a href={GITHUB_URL} target="_blank" rel="noreferrer">GitHub</a>
              <a href="/verify">Verify</a>
            </span>
          </div>
        </footer>
        <RegisterSW />
      </body>
    </html>
  );
}

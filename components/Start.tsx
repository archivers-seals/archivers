'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';

export function StartField() {
  const [w, setW] = useState('');
  const router = useRouter();
  return (
    <form className="field" onSubmit={(e) => { e.preventDefault(); router.push(w.trim() ? `/keep?wallet=${encodeURIComponent(w.trim())}` : '/keep'); }}>
      <input value={w} onChange={(e) => setW(e.target.value)} placeholder="Your Solana address" aria-label="Your Solana address" autoComplete="off" autoCapitalize="off" spellCheck={false} />
      <button className="btn primary">Start keeping</button>
    </form>
  );
}

/** Shown on wide screens only: the keeper belongs on a phone. */
export function PhoneQR() {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    QRCode.toString(`${location.origin}/keep`, { type: 'svg', margin: 1, color: { dark: '#06070b', light: '#eceef5' } }).then(setSvg).catch(() => {});
  }, []);
  if (!svg) return null;
  return (
    <div className="qr">
      <span dangerouslySetInnerHTML={{ __html: svg }} />
      <p><b>Open the keeper on your phone</b>Scan with the camera. It runs in the browser and installs to the home screen, on iPhone and Android alike.</p>
    </div>
  );
}

export function RegisterSW() {
  useEffect(() => { if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('/sw.js').catch(() => {}); }, []);
  return null;
}

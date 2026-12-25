'use client';
import { useState } from 'react';

/** The contract address, in full, copied on tap. */
export function CopyCA({ mint, ticker }: { mint: string; ticker: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(mint); setDone(true); setTimeout(() => setDone(false), 1600); } catch { /* the address stays selectable */ }
  };
  return (
    <button type="button" className="ca" onClick={copy} aria-label={`Copy the $${ticker} contract address`}>
      <span className="ca-l">${ticker} CA</span>
      <span className="ca-v mono">{mint}</span>
      <span className="ca-c">{done ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

// The slow part, off the main thread: sealing node after node, and reading nodes back out of a copy.
import * as P from '../proto/core.ts';

type In =
  | { type: 'seal'; id: Uint8Array; piece: Uint8Array; sealed: Uint8Array; from: number }
  | { type: 'unseal'; id: Uint8Array; sealed: Uint8Array; nodes: number[] };
const post = (m: unknown, t: Transferable[] = []) => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, t);

self.onmessage = (e: MessageEvent<In>) => {
  const m = e.data;
  if (m.type === 'seal') {
    const sealed = new Uint8Array(P.PIECE);
    sealed.set(m.sealed.subarray(0, m.from * P.NODE));
    let t = performance.now();
    for (let i = m.from; i < P.NODES; i++) {
      P.sealNode(m.id, i, m.piece, sealed);
      const now = performance.now();
      post({ type: 'progress', done: i + 1, rate: Math.round((P.WORK * 1000) / Math.max(1, now - t)) });
      t = now;
      // a checkpoint every 32 nodes: closing the tab loses at most a few seconds of work
      if ((i + 1) % 32 === 0 && i + 1 < P.NODES) post({ type: 'checkpoint', next: i + 1, sealed: sealed.slice(0, (i + 1) * P.NODE) });
    }
    post({ type: 'sealed', sealed }, [sealed.buffer]);
  } else if (m.type === 'unseal') {
    const out = new Uint8Array(m.nodes.length * P.NODE);
    m.nodes.forEach((i, k) => { out.set(P.unsealNode(m.id, i, m.sealed), k * P.NODE); post({ type: 'progress', done: k + 1 }); });
    post({ type: 'unsealed', nodes: out }, [out.buffer]);
  }
};

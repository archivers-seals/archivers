// The protocol, shared word for word by the phone and the coordinator. Whole numbers only.
import { sha256, chain } from './sha256.ts';

export const VERSION = 1;
export const NODE = 1024; // bytes in a node
export const NODES = 1024; // nodes in a piece
export const PIECE = NODE * NODES; // 1 MiB
export const DEPTH = 10; // log2(NODES)
export const WORK = 131072; // chained hashes behind every node's mask
export const COMMIT_CHECKS = 64; // nodes re-derived in full when a copy is first committed
export const ROUND_OPENINGS = 16; // nodes opened per copy per round
export const ROUND_SECONDS = 300;
export const WINDOW_MS = 4000; // from the moment the challenge is issued to the answer's arrival
export const OPENING = 4 + NODE + DEPTH * 32; // bytes of one opening on the wire
export const MAX_BLOCKS = 48; // header table capacity
export const BODY = PIECE - NODE; // bytes of block data in a piece

// ───────── bytes
export const cat = (...p: Uint8Array[]): Uint8Array => {
  let n = 0;
  for (const x of p) n += x.length;
  const o = new Uint8Array(n);
  let at = 0;
  for (const x of p) { o.set(x, at); at += x.length; }
  return o;
};
export const u32 = (n: number): Uint8Array => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
export const u64 = (n: number): Uint8Array => cat(u32(Math.floor(n / 0x100000000)), u32(n >>> 0));
export const rd32 = (b: Uint8Array, o: number): number => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
export const rd64 = (b: Uint8Array, o: number): number => rd32(b, o) * 0x100000000 + rd32(b, o + 4);
export const H = (...p: Uint8Array[]): Uint8Array => sha256(cat(...p));
export const hex = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16); return s; };
export const unhex = (s: string): Uint8Array => {
  if (s.length % 2 || /[^0-9a-f]/i.test(s)) throw new Error('bad hex');
  const o = new Uint8Array(s.length / 2);
  for (let i = 0; i < o.length; i++) o[i] = parseInt(s.substr(i * 2, 2), 16);
  return o;
};
export const eq = (a: Uint8Array, b: Uint8Array): boolean => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
};
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function b64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const x = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += B64[x >> 18] + B64[(x >> 12) & 63] + (i + 1 < b.length ? B64[(x >> 6) & 63] : '=') + (i + 2 < b.length ? B64[x & 63] : '=');
  }
  return s;
}
const B64R = new Int8Array(128).fill(-1);
for (let i = 0; i < 64; i++) B64R[B64.charCodeAt(i)] = i;
export function unb64(s: string): Uint8Array {
  let len = s.length;
  while (len && s[len - 1] === '=') len--;
  const o = new Uint8Array(Math.floor((len * 3) / 4));
  let acc = 0, bits = 0, at = 0;
  for (let i = 0; i < len; i++) {
    const v = B64R[s.charCodeAt(i) & 127];
    if (v < 0) throw new Error('bad base64');
    acc = (acc << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; o[at++] = (acc >> bits) & 255; }
  }
  return o;
}
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58(b: Uint8Array): string {
  const d: number[] = [];
  for (const byte of b) {
    let c = byte;
    for (let j = 0; j < d.length; j++) { c += d[j] << 8; d[j] = c % 58; c = (c / 58) | 0; }
    while (c) { d.push(c % 58); c = (c / 58) | 0; }
  }
  let s = '';
  for (let i = 0; i < b.length && b[i] === 0; i++) s += '1';
  for (let i = d.length - 1; i >= 0; i--) s += B58[d[i]];
  return s;
}
export function unb58(s: string): Uint8Array {
  const d: number[] = [];
  for (const ch of s) {
    let c = B58.indexOf(ch);
    if (c < 0) throw new Error('bad base58');
    for (let j = 0; j < d.length; j++) { c += d[j] * 58; d[j] = c & 255; c >>= 8; }
    while (c) { d.push(c & 255); c >>= 8; }
  }
  let z = 0;
  while (z < s.length && s[z] === '1') z++;
  const o = new Uint8Array(z + d.length);
  for (let i = 0; i < d.length; i++) o[z + i] = d[d.length - 1 - i];
  return o;
}
/** A 32-byte base58 value of exactly `n` bytes (wallets, blockhashes, signatures). */
export function b58n(s: string, n: number): Uint8Array {
  const b = unb58(s);
  if (b.length !== n) throw new Error(`expected ${n} bytes of base58`);
  return b;
}

// ───────── Merkle tree. Leaves and inner nodes hash under different prefixes.
export const leafHash = (node: Uint8Array): Uint8Array => H(new Uint8Array([0]), node);
export const innerHash = (l: Uint8Array, r: Uint8Array): Uint8Array => H(new Uint8Array([1]), l, r);

/** levels[0] = NODES leaf hashes, levels[DEPTH] = the root, each level one flat array. */
export function treeOfLeaves(leaves: Uint8Array): Uint8Array[] {
  const levels = [leaves];
  for (let cur = leaves; cur.length > 32; ) {
    const next = new Uint8Array(cur.length / 2);
    for (let i = 0; i < next.length; i += 32) next.set(innerHash(cur.subarray(i * 2, i * 2 + 32), cur.subarray(i * 2 + 32, i * 2 + 64)), i);
    levels.push(next);
    cur = next;
  }
  return levels;
}
export function leavesOf(piece: Uint8Array): Uint8Array {
  if (piece.length !== PIECE) throw new Error('a piece is exactly 1 MiB');
  const leaves = new Uint8Array(NODES * 32);
  for (let i = 0; i < NODES; i++) leaves.set(leafHash(piece.subarray(i * NODE, (i + 1) * NODE)), i * 32);
  return leaves;
}
export const treeOf = (piece: Uint8Array): Uint8Array[] => treeOfLeaves(leavesOf(piece));
export const rootOf = (levels: Uint8Array[]): Uint8Array => levels[levels.length - 1];
export function pathOf(levels: Uint8Array[], i: number): Uint8Array {
  const p = new Uint8Array(DEPTH * 32);
  for (let l = 0; l < DEPTH; l++, i >>= 1) p.set(levels[l].subarray((i ^ 1) * 32, (i ^ 1) * 32 + 32), l * 32);
  return p;
}
export function rootFromPath(leaf: Uint8Array, i: number, path: Uint8Array): Uint8Array {
  let h = leaf;
  for (let l = 0; l < DEPTH; l++, i >>= 1) {
    const sib = path.subarray(l * 32, l * 32 + 32);
    h = i & 1 ? innerHash(sib, h) : innerHash(h, sib);
  }
  return h;
}
/** Root of any list of 32-byte leaves (an odd one out moves up unchanged). Used for round results. */
export function listRoot(items: Uint8Array[]): Uint8Array {
  if (!items.length) return new Uint8Array(32);
  let cur = items.map((x) => leafHash(x));
  while (cur.length > 1) {
    const next: Uint8Array[] = [];
    for (let i = 0; i < cur.length; i += 2) next.push(i + 1 < cur.length ? innerHash(cur[i], cur[i + 1]) : cur[i]);
    cur = next;
  }
  return cur[0];
}

/** One line per answer of a round. The round's results root is listRoot over these, sorted by copy id. */
export const resultLeaf = (n: number, x: { d: string; c: string; s: number; ok: boolean }): Uint8Array => new TextEncoder().encode(`${n}|${x.d}|${x.c}|${x.s}|${x.ok ? 1 : 0}|${x.ok ? PIECE : 0}`);
/** The Memo written on Solana when a round closes. */
export const roundMemo = (n: number, root: string, chain: string, good: number, all: number): string => `archivers:v${VERSION}:round:${n}:${root}:${chain}:${good}/${all}`;

// ───────── Seal. A copy belongs to one device key and one piece; nothing of it can be shared.
/** I = H(2 ‖ K ‖ R ‖ w): the identity of device K's copy of the piece with root R. */
export const copyId = (key: Uint8Array, root: Uint8Array, work = WORK): Uint8Array => H(new Uint8Array([2]), key, root, u32(work));

/** The three earlier nodes node i leans on: the one before, one a power of two back, one anywhere. */
export function parents(id: Uint8Array, i: number): [number, number, number] {
  if (i <= 0) throw new Error('node 0 has no parents');
  const t = H(new Uint8Array([4]), id, u32(i));
  const span = 32 - Math.clz32(i); // powers of two not larger than i
  return [i - 1, i - (1 << (t[0] % span)), rd32(t, 4) % i];
}

/** The 1,024-byte mask of node i, WORK chained hashes after its sealed parents are known. */
export function mask(id: Uint8Array, i: number, p: Uint8Array[], work = WORK): Uint8Array {
  const key = i === 0 ? H(new Uint8Array([3]), id, u32(0)) : H(new Uint8Array([3]), id, u32(i), p[0], p[1], p[2]);
  const x = chain(key, work);
  const m = new Uint8Array(NODE);
  const blk = new Uint8Array(33);
  blk.set(x);
  for (let b = 0; b < NODE / 32; b++) { blk[32] = b; m.set(sha256(blk), b * 32); }
  return m;
}
const nodeAt = (buf: Uint8Array, i: number): Uint8Array => buf.subarray(i * NODE, (i + 1) * NODE);
function xorInto(out: Uint8Array, at: number, a: Uint8Array, b: Uint8Array): void {
  for (let j = 0; j < NODE; j++) out[at + j] = a[j] ^ b[j];
}
const parentNodes = (id: Uint8Array, i: number, sealed: Uint8Array): Uint8Array[] => (i === 0 ? [] : parents(id, i).map((p) => nodeAt(sealed, p)));

/** Seals node i in place into `sealed`; nodes 0..i-1 must already be sealed there. */
export function sealNode(id: Uint8Array, i: number, piece: Uint8Array, sealed: Uint8Array, work = WORK): void {
  xorInto(sealed, i * NODE, nodeAt(piece, i), mask(id, i, parentNodes(id, i, sealed), work));
}
/** The original node i, read back out of a sealed copy. */
export function unsealNode(id: Uint8Array, i: number, sealed: Uint8Array, work = WORK): Uint8Array {
  const out = new Uint8Array(NODE);
  xorInto(out, 0, nodeAt(sealed, i), mask(id, i, parentNodes(id, i, sealed), work));
  return out;
}
export function sealAll(id: Uint8Array, piece: Uint8Array, work = WORK): Uint8Array {
  const sealed = new Uint8Array(PIECE);
  for (let i = 0; i < NODES; i++) sealNode(id, i, piece, sealed, work);
  return sealed;
}

// ───────── Challenges and openings
/** `count` node numbers drawn from a seed for one copy. */
export function positions(seed: Uint8Array, id: Uint8Array, count: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < count; k++) out.push(rd32(H(new Uint8Array([5]), seed, id, u32(k)), 0) % NODES);
  return out;
}
/** Node numbers a commitment check must open: each drawn node followed by its parents. */
export function commitList(seed: Uint8Array, id: Uint8Array): number[] {
  return positions(seed, id, COMMIT_CHECKS).flatMap((i) => (i === 0 ? [0] : [i, ...parents(id, i)]));
}
/** Node numbers a round must open: sixteen drawn nodes, then the parents of the first. */
export function roundList(seed: Uint8Array, id: Uint8Array): number[] {
  const p = positions(seed, id, ROUND_OPENINGS);
  return p[0] === 0 ? p : [...p, ...parents(id, p[0])];
}
export function open(list: number[], sealed: Uint8Array, levels: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(list.length * OPENING);
  list.forEach((i, k) => {
    out.set(u32(i), k * OPENING);
    out.set(nodeAt(sealed, i), k * OPENING + 4);
    out.set(pathOf(levels, i), k * OPENING + 4 + NODE);
  });
  return out;
}
/** Checks every opening against the committed root Q; returns the opened nodes in order, or a reason. */
export function readOpenings(proof: Uint8Array, list: number[], q: Uint8Array): Uint8Array[] | string {
  if (proof.length !== list.length * OPENING) return 'proof has the wrong length';
  const nodes: Uint8Array[] = [];
  for (let k = 0; k < list.length; k++) {
    const o = k * OPENING;
    if (rd32(proof, o) !== list[k]) return `opening ${k} is for the wrong node`;
    const node = proof.subarray(o + 4, o + 4 + NODE);
    if (!eq(rootFromPath(leafHash(node), list[k], proof.subarray(o + 4 + NODE, o + OPENING)), q)) return `opening ${k} does not lead to the committed root`;
    nodes.push(node);
  }
  return nodes;
}
/** Re-derives node i's mask from its opened parents and checks the result against the piece's own leaf. */
function sealHolds(id: Uint8Array, i: number, node: Uint8Array, p: Uint8Array[], pieceLeaves: Uint8Array, work: number): boolean {
  const m = mask(id, i, p, work);
  const orig = new Uint8Array(NODE);
  xorInto(orig, 0, node, m);
  return eq(leafHash(orig), pieceLeaves.subarray(i * 32, i * 32 + 32));
}
export type Verdict = { ok: true } | { ok: false; why: string };

export function verifyCommit(id: Uint8Array, q: Uint8Array, seed: Uint8Array, proof: Uint8Array, pieceLeaves: Uint8Array, work = WORK): Verdict {
  const nodes = readOpenings(proof, commitList(seed, id), q);
  if (typeof nodes === 'string') return { ok: false, why: nodes };
  let at = 0;
  for (const i of positions(seed, id, COMMIT_CHECKS)) {
    const n = i === 0 ? 1 : 4;
    if (!sealHolds(id, i, nodes[at], nodes.slice(at + 1, at + n), pieceLeaves, work)) return { ok: false, why: `node ${i} is not a seal of the piece` };
    at += n;
  }
  return { ok: true };
}
export function verifyRound(id: Uint8Array, q: Uint8Array, seed: Uint8Array, proof: Uint8Array, pieceLeaves: Uint8Array, work = WORK): Verdict {
  const nodes = readOpenings(proof, roundList(seed, id), q);
  if (typeof nodes === 'string') return { ok: false, why: nodes };
  const first = positions(seed, id, 1)[0];
  if (!sealHolds(id, first, nodes[0], nodes.slice(ROUND_OPENINGS), pieceLeaves, work)) return { ok: false, why: `node ${first} is not a seal of the piece` };
  return { ok: true };
}

// ───────── Pieces: finalized blocks packed whole, in slot order.
// Per block, version 1 keeps the header and every transaction signature, not the transaction bodies.
export type Block = { slot: number; parentSlot: number; height: number; time: number; blockhash: string; previousBlockhash: string; signatures: string[] };
export type Entry = { slot: number; offset: number; length: number; txs: number };
const MAGIC = new TextEncoder().encode('ARCHSEG1');
export const BLOCK_HEAD = 100;

export function encodeBlock(b: Block): Uint8Array {
  const out = new Uint8Array(BLOCK_HEAD + 64 * b.signatures.length);
  out.set(cat(u64(b.slot), u64(b.parentSlot), u64(b.height), u64(Math.max(0, b.time)), b58n(b.blockhash, 32), b58n(b.previousBlockhash, 32), u32(b.signatures.length)));
  b.signatures.forEach((s, i) => out.set(b58n(s, 64), BLOCK_HEAD + i * 64));
  return out;
}
export function decodeBlock(b: Uint8Array): Block {
  const n = rd32(b, 96);
  if (b.length !== BLOCK_HEAD + 64 * n) throw new Error('block record has the wrong length');
  const signatures: string[] = [];
  for (let i = 0; i < n; i++) signatures.push(b58(b.subarray(BLOCK_HEAD + i * 64, BLOCK_HEAD + i * 64 + 64)));
  return { slot: rd64(b, 0), parentSlot: rd64(b, 8), height: rd64(b, 16), time: rd64(b, 24), blockhash: b58(b.subarray(32, 64)), previousBlockhash: b58(b.subarray(64, 96)), signatures };
}
/** How many of `blocks` (in order) fit in one piece. */
export function fit(sizes: number[]): number {
  let used = 0, n = 0;
  while (n < sizes.length && n < MAX_BLOCKS && used + sizes[n] <= BODY) used += sizes[n++];
  return n;
}
/** Piece number `index`: node 0 is the table of contents, block records follow from byte 1,024, zeros to the end. */
export function pack(index: number, prevChain: Uint8Array, blocks: Block[]): { piece: Uint8Array; entries: Entry[] } {
  const recs = blocks.map(encodeBlock);
  if (fit(recs.map((r) => r.length)) !== recs.length || !recs.length) throw new Error('blocks do not fit in one piece');
  const piece = new Uint8Array(PIECE);
  piece.set(cat(MAGIC, u32(index), u32(recs.length), prevChain));
  const entries: Entry[] = [];
  let at = NODE;
  recs.forEach((r, k) => {
    const e = { slot: blocks[k].slot, offset: at, length: r.length, txs: blocks[k].signatures.length };
    piece.set(cat(u64(e.slot), u32(e.offset), u32(e.length), u32(e.txs)), 48 + k * 20);
    piece.set(r, at);
    entries.push(e);
    at += r.length;
  });
  return { piece, entries };
}
export function readHeader(node0: Uint8Array): { index: number; prevChain: Uint8Array; entries: Entry[] } {
  if (!eq(node0.subarray(0, 8), MAGIC)) throw new Error('not a piece header');
  const n = rd32(node0, 12);
  if (n > MAX_BLOCKS) throw new Error('bad header');
  const entries: Entry[] = [];
  for (let k = 0; k < n; k++) { const o = 48 + k * 20; entries.push({ slot: rd64(node0, o), offset: rd32(node0, o + 8), length: rd32(node0, o + 12), txs: rd32(node0, o + 16) }); }
  return { index: rd32(node0, 8), prevChain: node0.slice(16, 48), entries };
}
/** chain_k = H(6 ‖ chain_{k-1} ‖ root_k): one hash that fixes every piece cut so far, in order. */
export const chainNext = (prev: Uint8Array, root: Uint8Array): Uint8Array => H(new Uint8Array([6]), prev, root);
/** First and last node touched by a byte range. */
export const nodeSpan = (offset: number, length: number): [number, number] => [Math.floor(offset / NODE), Math.floor((offset + length - 1) / NODE)];

// ───────── Seeds
export const roundOf = (ms: number): number => Math.floor(ms / (ROUND_SECONDS * 1000));
/** Round seed for one device: a finalized blockhash, the round number, the device key and a nonce issued on request. */
export const roundSeed = (blockhash: Uint8Array, round: number, key: Uint8Array, nonce: Uint8Array): Uint8Array => H(new Uint8Array([7]), blockhash, u64(round), key, nonce);
/** Commitment seed: a finalized blockhash read after the root Q arrived. */
export const commitSeed = (blockhash: Uint8Array, id: Uint8Array, q: Uint8Array): Uint8Array => H(new Uint8Array([8]), blockhash, id, q);

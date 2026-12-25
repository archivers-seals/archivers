// node --experimental-strip-types scripts/test.mts
// Seals a piece, commits it, answers a round, then shows that damaged or missing nodes are refused.
import { createHash, randomBytes } from 'node:crypto';
import { sha256, chain } from '../lib/proto/sha256.ts';
import * as P from '../lib/proto/core.ts';
import { newSecret, publicOf, signText, verifyText } from '../lib/proto/sign.ts';
import { share, BOOSTS, boostFor } from '../lib/proto/pay.ts';

let failed = 0;
const ok = (name: string, cond: boolean) => { console.log(cond ? '  ok  ' : '  FAIL', name); if (!cond) failed++; };
const nat = (b: Uint8Array) => new Uint8Array(createHash('sha256').update(b).digest());
const u8 = (n: number) => new Uint8Array(randomBytes(n));

console.log('hash');
for (const n of [0, 1, 31, 32, 55, 56, 63, 64, 65, 119, 120, 1024, 1025, 3105]) {
  const m = u8(n);
  if (!P.eq(sha256(m), nat(m))) { ok(`sha256 of ${n} bytes`, false); }
}
ok('sha256 matches the platform on 14 lengths', failed === 0);
{
  let x = u8(32); const start = x;
  for (let i = 0; i < 1000; i++) x = nat(x);
  ok('chain(x, 1000) is 1000 nested hashes', P.eq(chain(start, 1000), x));
}
{
  const b = u8(77);
  ok('base64 and base58 round-trip', P.eq(P.unb64(P.b64(b)), b) && P.eq(P.unb58(P.b58(b)), b) && P.b58(new Uint8Array([0, 0, 1])) === '112');
}

console.log('piece');
const mkBlock = (slot: number, txs: number): P.Block => ({
  slot, parentSlot: slot - 1, height: slot - 20_000_000, time: 1_780_000_000 + slot, blockhash: P.b58(u8(32)), previousBlockhash: P.b58(u8(32)),
  signatures: Array.from({ length: txs }, () => P.b58(u8(64))),
});
const all = [1500, 1720, 1333, 1810, 1444, 1690, 1502, 1601, 1777, 1490, 1650, 1300].map((t, i) => mkBlock(400_000_000 + i * 2, t));
const n = P.fit(all.map((b) => P.BLOCK_HEAD + 64 * b.signatures.length));
const blocks = all.slice(0, n);
const { piece, entries } = P.pack(0, new Uint8Array(32), blocks);
ok(`${n} of ${all.length} blocks fit, piece is 1 MiB`, piece.length === P.PIECE && n > 3 && n < all.length);
const head = P.readHeader(piece.subarray(0, P.NODE));
ok('header table reads back', head.entries.length === n && head.entries[2].slot === blocks[2].slot && head.entries[2].offset === entries[2].offset);
const e = entries[3];
const back = P.decodeBlock(piece.subarray(e.offset, e.offset + e.length));
ok('a block decodes to what went in', JSON.stringify(back) === JSON.stringify(blocks[3]));
ok('packing is deterministic', P.eq(P.pack(0, new Uint8Array(32), blocks).piece, piece));
const pieceLevels = P.treeOf(piece);
const R = P.rootOf(pieceLevels);
const pieceLeaves = pieceLevels[0];

console.log('seal (test work 48 per node, the real value is ' + P.WORK + ')');
const WORK = 48;
const secret = newSecret();
const K = publicOf(secret);
const I = P.copyId(K, R, WORK);
const sealed = P.sealAll(I, piece, WORK);
ok('sealed copy differs from the piece everywhere it matters', !P.eq(sealed, piece));
ok('another key gives another copy', !P.eq(P.sealAll(P.copyId(publicOf(newSecret()), R, WORK), piece, WORK).subarray(0, 4096), sealed.subarray(0, 4096)));
ok('every parent is an earlier node', Array.from({ length: P.NODES - 1 }, (_, i) => P.parents(I, i + 1)).every((p, i) => p.every((x) => x >= 0 && x <= i) && p[0] === i));
{
  let good = true;
  for (const i of [0, 1, 2, 77, 512, 1023]) good &&= P.eq(P.unsealNode(I, i, sealed, WORK), piece.subarray(i * P.NODE, (i + 1) * P.NODE));
  ok('unsealing gives the original nodes back', good);
}
const levels = P.treeOf(sealed);
const Q = P.rootOf(levels);

console.log('commitment');
const cseed = P.commitSeed(u8(32), I, Q);
const cproof = P.open(P.commitList(cseed, I), sealed, levels);
ok(`commit proof (${cproof.length} bytes) is accepted`, P.verifyCommit(I, Q, cseed, cproof, pieceLeaves, WORK).ok);
{
  // a "copy" that is just the piece itself, not sealed: the root matches itself but the seal does not hold
  const lazyLevels = P.treeOf(piece);
  const lazyQ = P.rootOf(lazyLevels);
  const s = P.commitSeed(u8(32), I, lazyQ);
  ok('an unsealed copy is refused at commitment', !P.verifyCommit(I, lazyQ, s, P.open(P.commitList(s, I), piece, lazyLevels), pieceLeaves, WORK).ok);
  // sealed under another key
  const K2 = publicOf(newSecret()); const I2 = P.copyId(K2, R, WORK);
  ok('a copy sealed under another key is refused', !P.verifyCommit(I2, Q, cseed, P.open(P.commitList(cseed, I2), sealed, levels), pieceLeaves, WORK).ok);
}

console.log('round');
const seed = P.roundSeed(u8(32), P.roundOf(Date.now()), K, u8(16));
const list = P.roundList(seed, I);
const proof = P.open(list, sealed, levels);
ok(`round proof (${proof.length} bytes, ${list.length} openings) is accepted`, P.verifyRound(I, Q, seed, proof, pieceLeaves, WORK).ok);
{
  const bad = proof.slice(); bad[4 + 500] ^= 1; // one bit of the first opened node
  const v = P.verifyRound(I, Q, seed, bad, pieceLeaves, WORK);
  ok('one flipped bit in a node is refused: ' + (v.ok ? '' : v.why), !v.ok);
  const bad2 = proof.slice(); bad2[5 * P.OPENING + 4 + P.NODE + 40] ^= 1; // a Merkle path
  ok('a damaged Merkle path is refused', !P.verifyRound(I, Q, seed, bad2, pieceLeaves, WORK).ok);
  ok('a proof missing its last opening is refused', !P.verifyRound(I, Q, seed, proof.subarray(0, proof.length - P.OPENING), pieceLeaves, WORK).ok);
  // the keeper lost a challenged node and fills it with zeros
  const holed = sealed.slice(); holed.fill(0, list[7] * P.NODE, (list[7] + 1) * P.NODE);
  ok('a missing node (zero-filled) is refused', !P.verifyRound(I, Q, seed, P.open(list, holed, levels), pieceLeaves, WORK).ok);
  // … or re-commits to the damaged copy: openings match its own tree, the seal check fails on node 0 of the list
  const holed2 = sealed.slice(); holed2.fill(0, list[0] * P.NODE, (list[0] + 1) * P.NODE);
  const l2 = P.treeOf(holed2);
  ok('a re-rooted damaged copy fails the seal check', !P.verifyRound(I, P.rootOf(l2), seed, P.open(list, holed2, l2), pieceLeaves, WORK).ok);
  ok('a proof for another seed is refused', !P.verifyRound(I, Q, P.roundSeed(u8(32), 1, K, u8(16)), proof, pieceLeaves, WORK).ok);
}

console.log('signatures and payments');
{
  const body = JSON.stringify({ op: 'ask', ts: Date.now() });
  const sig = signText(secret, body);
  ok('a signed request verifies, an edited one does not', verifyText(P.hex(K), body, sig) && !verifyText(P.hex(K), body + ' ', sig));
  const s = share(1_000_000, [{ wallet: 'a', bytes: P.PIECE, boost: 100 }, { wallet: 'b', bytes: 2 * P.PIECE, boost: 100 }, { wallet: 'c', bytes: P.PIECE, boost: 200 }]);
  ok('a round budget splits by bytes × boost and never overspends', s.a === 200_000 && s.b === 400_000 && s.c === 400_000);
  const t = share(10, [{ wallet: 'a', bytes: 1, boost: 100 }, { wallet: 'b', bytes: 1, boost: 100 }, { wallet: 'c', bytes: 1, boost: 100 }]);
  ok('remainders stay in the treasury', t.a + t.b + t.c === 9);
  ok('boost tiers are ordered', boostFor(0) === 100 && boostFor(BOOSTS[0].hold) === BOOSTS[0].x100 && boostFor(BOOSTS[BOOSTS.length - 1].hold * 9) === BOOSTS[BOOSTS.length - 1].x100);
}
ok('chained piece roots depend on order', !P.eq(P.chainNext(P.chainNext(new Uint8Array(32), R), Q), P.chainNext(P.chainNext(new Uint8Array(32), Q), R)));

{
  const rs = [{ d: 'aa', c: '01', s: 0, ok: true }, { d: 'bb', c: '02', s: 0, ok: true }, { d: 'cc', c: '03', s: 1, ok: false }];
  const root = (x: typeof rs) => P.hex(P.listRoot(x.map((y) => P.resultLeaf(7, y))));
  ok('a round root changes when one answer is flipped', root(rs) !== root(rs.map((y, i) => (i === 2 ? { ...y, ok: true } : y))));
  ok('a round root changes when an answer is dropped', root(rs) !== root(rs.slice(0, 2)));
  ok('a round root depends on the round number', root(rs) !== P.hex(P.listRoot(rs.map((y) => P.resultLeaf(8, y)))));
  ok('the memo text carries root, chain and count', P.roundMemo(7, 'r', 'c', 2, 3) === 'archivers:v1:round:7:r:c:2/3');
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);

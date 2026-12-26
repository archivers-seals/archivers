// node --experimental-strip-types scripts/verify.mts [round] [site]
// Checks the keeper proof loop from outside, with nothing but public data:
//   1. takes a proof a keeper sent in a round, as kept by the coordinator,
//   2. rebuilds the challenge from the Solana blockhash of that round,
//   3. verifies the 16 opened nodes against the keeper's commitment and unseals one back to the piece,
//   4. rebuilds the round's results root and compares it with the Memo on Solana.
import * as P from '../lib/proto/core.ts';

const site = (process.argv[3] ?? 'https://www.archivers.site').replace(/\/$/, '');
const RPC = 'https://solana-rpc.publicnode.com';
const j = async (path: string) => { const r = await fetch(site + path); if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`); return r.json(); };
let bad = 0;
const say = (ok: boolean, text: string) => { console.log(ok ? '  ok  ' : '  FAIL', text); if (!ok) bad++; };

const stats = await j('/api/stats');
const n = Number(process.argv[2] ?? stats.lastClosed);
console.log(`round ${n} on ${site}`);

const p = await j(`/api/round/${n}/proof`);
const leaves = new Uint8Array(await (await fetch(`${site}/api/piece/${p.seg}/leaves`)).arrayBuffer());
const root = P.hex(P.rootOf(P.treeOfLeaves(leaves)));
say(root === p.pieceRoot, `piece ${p.seg}: 1,024 leaves rebuild its root ${root.slice(0, 16)}…`);
say(P.hex(P.copyId(P.unhex(p.key), P.unhex(root))) === p.copy, `copy ${p.copy.slice(0, 16)}… is the copy of that piece under device key ${p.key.slice(0, 16)}…`);
const seed = P.roundSeed(P.b58n(p.blockhash, 32), n, P.unhex(p.key), P.unhex(p.nonce));
const t = Date.now();
const v = P.verifyRound(P.unhex(p.copy), P.unhex(p.q), seed, P.unb64(p.proof), leaves);
say(v.ok, `proof of ${P.unb64(p.proof).length.toLocaleString('en-US')} bytes verified in ${Date.now() - t} ms${v.ok ? '' : ': ' + v.why} (answered in ${p.ms} ms)`);

const a = await j(`/api/round/${n}`);
const sorted = [...a.results].sort((x: any, y: any) => (x.c < y.c ? -1 : 1));
const rroot = P.hex(P.listRoot(sorted.map((x: any) => P.resultLeaf(n, x))));
say(rroot === a.root, `${sorted.length} answers rebuild the results root ${rroot.slice(0, 16)}…`);
say(sorted.some((x: any) => x.c === p.copy && x.ok), 'the verified proof is one of the answers counted in that root');
if (a.memo && a.prev) {
  const chain = P.hex(P.chainNext(P.unhex(a.prev), P.unhex(rroot)));
  const r = await (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [a.memo, { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 0 }] }) })).json();
  const text = r.result?.transaction?.message?.instructions?.find((i: any) => i.program === 'spl-memo')?.parsed;
  say(text === P.roundMemo(n, rroot, chain, sorted.filter((x: any) => x.ok).length, sorted.length), `Memo ${a.memo.slice(0, 12)}… on Solana equals what was recomputed`);
} else console.log('  --   no Memo for this round');
console.log(bad ? `\n${bad} FAILED` : '\nall checks passed');
process.exit(bad ? 1 : 0);

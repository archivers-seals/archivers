// node --experimental-strip-types scripts/bench.mts
// Real numbers behind the choice of WORK: this script's JavaScript loop, and the platform's native SHA-256.
import { createHash } from 'node:crypto';
import { chain } from '../lib/proto/sha256.ts';
import * as P from '../lib/proto/core.ts';

const x = new Uint8Array(32);
chain(x, 200_000); // warm up
let t = performance.now();
const N = 4_000_000;
chain(x, N);
const js = (performance.now() - t) / N * 1e6;
console.log(`JavaScript chain: ${js.toFixed(0)} ns per hash, ${(1e3 / js).toFixed(2)} M hashes/s`);
const total = P.NODES * P.WORK;
console.log(`a full seal is ${total.toLocaleString('en')} chained hashes: ${(total * js / 1e9).toFixed(1)} s in this JavaScript engine`);

let b = Buffer.alloc(32);
t = performance.now();
const M = 1_000_000;
for (let i = 0; i < M; i++) b = createHash('sha256').update(b).digest();
const nat = (performance.now() - t) / M * 1e6;
console.log(`node:crypto (includes call overhead): ${nat.toFixed(0)} ns per hash`);
for (const ns of [30, 40, 60]) console.log(`at ${ns} ns per hash (SHA instructions, one core): ${(total * ns / 1e9).toFixed(1)} s to rebuild a copy from nothing`);

t = performance.now();
P.mask(new Uint8Array(32), 0, []);
console.log(`one node's mask (what a verifier or a block reader pays): ${(performance.now() - t).toFixed(0)} ms`);

import type { Metadata } from 'next';
import { NAME, TICKER } from '@/lib/brand';
import { BOOSTS } from '@/lib/proto/pay';
import { num } from '@/lib/fmt';

export const metadata: Metadata = { title: 'Paper' };

export default function Paper() {
  return (
    <div className="page"><div className="wrap paper">
      <p className="dim">Version 1 · parameters as deployed</p>
      <h1>{NAME}: a short paper</h1>
      <p>A fast chain writes more history than validators want to keep. {NAME} spreads finalized Solana blocks over phones: each phone holds a sealed megabyte, proves it at fixed intervals, and gives blocks back on request. This page states exactly what the deployed code does, with measured numbers, and what it does not do yet.</p>

      <h2>1. Pieces</h2>
      <p>A piece is 1 MiB: 1,024 nodes of 1,024 bytes. Node 0 is a table of contents; block records follow from byte 1,024 in slot order, whole blocks only, until the next block would not fit or the table is full; the rest is zeros. Pieces are contiguous: each starts at the slot after the previous one ended.</p>
      <p>What a block record contains in version 1: slot, parent slot, block height, block time, blockhash, previous blockhash, and the 64-byte signature of every transaction in the block. Transaction bodies are not stored yet. A piece holds up to 48 blocks (the size of its table of contents), which is about what a megabyte of today’s mainnet blocks comes to.</p>
      <pre>{`leaf   = SHA-256(0x00 ‖ node)
inner  = SHA-256(0x01 ‖ left ‖ right)
R      = Merkle root of the piece (10 levels)
chain_k = SHA-256(0x06 ‖ chain_(k-1) ‖ R_k)`}</pre>

      <h2>2. Sealing</h2>
      <p>A device makes an ed25519 key K. Its copy of piece R has the identity <code>I = SHA-256(0x02 ‖ K ‖ R ‖ w)</code> with <code>w = 131,072</code>. Node i leans on three earlier sealed nodes: i−1, one a power of two back, and one drawn uniformly, the last two fixed by <code>SHA-256(0x04 ‖ I ‖ i)</code>.</p>
      <pre>{`key_i  = SHA-256(0x03 ‖ I ‖ i ‖ S_p1 ‖ S_p2 ‖ S_p3)
x      = key_i, then x ← SHA-256(x), 131,072 times
mask_i = SHA-256(x ‖ 0) ‖ … ‖ SHA-256(x ‖ 31)
S_i    = D_i xor mask_i`}</pre>
      <p>Because node i needs the sealed node i−1, the 1,024 × 131,072 = 134,217,728 hashes of a full seal form one chain: more cores do not help. Measured: the JavaScript loop this site ships does one hash in about 440 ns on a mid-range desktop, so a seal takes about a minute there and on a recent phone; a slow phone takes two to three. The same desktop’s native SHA-256 (CPU SHA instructions) does one block in about 54 ns, 7 s for a full seal; at 30 ns per hash, close to the best single core today, it is 4 s.</p>
      <p>Sealing runs in a Web Worker and is saved every 32 nodes. Closing the page loses a few seconds of work at most.</p>

      <h2>3. Commitment</h2>
      <p>The phone sends Q, the Merkle root of its sealed copy. The coordinator notes the newest slot, and the challenge seed is taken from a blockhash finalized <em>after</em> that slot, so Q could not be chosen with the challenge in view. The seed picks 64 nodes. For each, the phone opens the node and its three parents with Merkle paths to Q; the coordinator recomputes the mask (131,072 hashes each), unmasks, and compares with the piece’s own leaf. A copy with a fraction d of bad nodes passes with probability (1−d)<sup>64</sup>: 0.12% at d = 10%.</p>

      <h2>4. Rounds</h2>
      <p>A round lasts five minutes. Its base is a finalized blockhash read when the round opens. When a phone asks, the coordinator issues a nonce, once per device and round, and starts a clock: <code>seed = SHA-256(0x07 ‖ blockhash ‖ round ‖ K ‖ nonce)</code>. The seed picks 16 nodes per copy. The answer, 16 openings plus the three parents of the first (25,612 bytes), must reach the coordinator within 4,000 ms of the nonce being issued, both measured on the server. The first opening’s seal is recomputed in full.</p>
      <p>A phone that holds its copy answers in a few hundred milliseconds, most of it network. A machine that kept nothing must redo the 134 million chained hashes: 4 s on the fastest single cores, 7 s on an ordinary desktop, before any network time. A copy missing a fraction d of its nodes is caught in a given round with probability 1−(1−d)<sup>16</sup>: 15% at d = 1%, 56% at 5%, 81% at 10%, every five minutes.</p>
      <p>When a round closes, its results (device, copy, piece, verdict, bytes) are hashed into a root, chained to the previous round’s, and written on Solana as a Memo once a signer key is configured. Every closed round has a page that recomputes this root and its link in the reader’s browser and compares them with the Memo, fetched from a public Solana endpoint and not from the coordinator.</p>

      <h2>5. Reading blocks back</h2>
      <p>To read node i of a sealed copy a keeper needs only that node and its three stored parents: 131,072 hashes, about 60 ms. A request for a block is answered by a keeper whose page is open; it returns the original nodes, and the asker’s browser hashes each one, compares it with the piece’s leaf, and rebuilds the root from all 1,024 leaves. A keeper can return the true block or nothing.</p>

      <h2>6. Payment</h2>
      <p>Keepers are paid in SOL from a treasury funded by the team. Per round, the budget is the smaller of the daily cap and the spendable treasury, divided by 288. It is split in proportion to bytes proved × boost, rounded down in lamports; remainders stay in the treasury. One wallet earns at most 0.1 SOL × boost per day. Amounts accumulate until they reach 0.001 SOL, then are sent with a Memo naming the round. Until a treasury key is configured nothing is paid and no amount is displayed.</p>
      <p>Boost, read from the paid wallet once ${TICKER} has a contract address, using the smaller of the last two readings: {BOOSTS.map((b) => `${(b.x100 / 100).toFixed(2)}× from ${num(b.hold)}`).join(', ')}.</p>

      <h2>7. What a phone browser can and cannot do</h2>
      <ul>
        <li>It can hash, store megabytes in IndexedDB, ask for persistent storage, keep the screen awake, and be installed to the home screen on iOS and Android without a store or a file.</li>
        <li>It cannot run while the phone is locked or another app is in front. Rounds are answered only while the keeper is on screen; pocket mode exists for that. A missed round earns nothing and costs nothing.</li>
        <li>On iOS, a site that is not installed can have its storage cleared after seven days without a visit. Installing to the home screen removes that limit.</li>
      </ul>

      <h2>8. Limits of version 1</h2>
      <ul>
        <li>One coordinator cuts pieces, issues nonces and checks proofs. What it writes on chain lets anyone audit it afterwards, but it is not yet a program that enforces the rules.</li>
        <li>The four-second window is measured by the coordinator; the nonce is its own randomness on top of the blockhash.</li>
        <li>Pieces hold headers and signatures, not full transactions. A device keeps at most six pieces.</li>
        <li>Hardware attestation of the device is not used. One person can run several browsers; splitting does not raise total pay, since pay follows bytes proved.</li>
      </ul>
    </div></div>
  );
}

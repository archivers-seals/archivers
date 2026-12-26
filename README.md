<p align="center"><img src="brand/banner-b-1500x500.png" alt="Archivers: Solana's history, sealed on phones and proved every five minutes" width="100%"></p>

# Archivers

Solana's history, kept on phones.

[Site](https://www.archivers.site) · [Keeper](https://www.archivers.site/keep) · [Explorer](https://www.archivers.site/explorer) · [Paper](https://www.archivers.site/paper) · [X](https://x.com/Archivers_Seals)

In 2019 Solana listed eight innovations. Seven shipped. The eighth, Archivers, was meant to spread the ledger's history over many light devices; its code was removed in 2020. This repository is an implementation of that idea for the lightest device there is: a phone, in the browser.

## How it works

1. **Cut.** Finalized Solana blocks (header and every transaction signature) are packed into 1 MiB pieces of 1,024 nodes. Each piece has a Merkle root, and pieces are chained.
2. **Seal.** A phone receives the piece with the fewest copies, checks its root, and seals it under its own key: every node is masked with 131,072 chained SHA-256 that depend on earlier sealed nodes. The sealed copy is unique to that key and cannot be rebuilt in time from the public data.
3. **Commit.** The phone commits the root of its sealed copy, then opens 64 nodes picked by a Solana blockhash finalized after the commitment. Each one is re-derived by the coordinator.
4. **Prove.** Every five minutes a round opens. 16 nodes are picked from a fresh blockhash and must be opened, with their Merkle paths, inside a 4 second window measured by the server.
5. **Serve.** Anyone can ask for a block. A phone unseals the nodes that hold it, and the asker's browser checks them against the piece root.

Round results are chained and written to Solana in a Memo. Each round page recomputes the root in the browser and compares it with that Memo, read from a public RPC (`components/CheckRound.tsx`, data from `/api/round/[n]`).

To check the keeper proof loop from outside, with public data only:

```
npm run verify            # the last closed round on www.archivers.site
npm run verify -- 5994318 # a given round
```

It downloads one proof a keeper sent in that round, rebuilds the challenge from the round's Solana blockhash, verifies the openings against the keeper's commitment, then rebuilds the results root and compares it with the Memo on Solana. The same steps are described at `/verify`.

All arithmetic is in whole numbers. The protocol lives in `lib/proto` and has no dependency on the server or the browser.

## Layout

| Path | What it is |
|---|---|
| `lib/proto` | The protocol: SHA-256, Merkle trees, sealing, openings, piece format, payment split |
| `lib/coord.ts` | The coordinator: pieces, commitments, rounds, block requests |
| `lib/client` | The phone keeper: IndexedDB store, sealing worker, engine |
| `app` | The site, the keeper PWA, the explorer and the API routes |
| `scripts/test.mts` | Protocol tests |

## Run it

```
npm install
npm test
npm run dev
```

The dev server listens on port 3720. Without a Redis store the coordinator keeps its state in memory. Every environment variable is listed in `.env.example`; all are optional locally.

## Numbers

| | |
|---|---|
| Piece | 1 MiB, 1,024 nodes of 1,024 bytes, up to 48 blocks |
| Seal work | 131,072 chained SHA-256 per node, 134,217,728 per piece |
| Commitment check | 64 nodes, each opened with its parents and re-derived |
| Round | every 300 s, 16 nodes, 4 s window |
| Round proof | 19 openings, 25,612 bytes |

## Tests

`npm test` checks the SHA-256 against the platform one, the piece format, sealing and unsealing, and that the verifier refuses an unsealed copy, a copy under another key, a flipped bit, a damaged path, a missing opening, a zero-filled node and a wrong seed.

## Limits of version 1

- A piece keeps block headers and transaction signatures, not full transaction bodies.
- A web page cannot work while the phone is locked: rounds are answered while the keeper is on screen.
- The coordinator is a single service. It verifies proofs and publishes round roots; it is not yet replaced by an on-chain program.

## License

MIT.

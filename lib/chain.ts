// What is written on Solana: one Memo per closed round, and SOL transfers to keepers.
// Both stay off until their key is set in the environment. Nothing here invents an amount.
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { unb58 } from './proto/core.ts';
import { rpcUrl } from './rpc.ts';

export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
function key(env: string | undefined): Keypair | null {
  if (!env) return null;
  try { return Keypair.fromSecretKey(env.trim().startsWith('[') ? Uint8Array.from(JSON.parse(env)) : unb58(env.trim())); } catch { return null; }
}
export const signer = () => key(process.env.ARCH_SIGNER_KEY);
export const treasury = () => key(process.env.ARCH_TREASURY_KEY);
export const signerAddress = () => signer()?.publicKey.toBase58() ?? null;
export const treasuryAddress = () => treasury()?.publicKey.toBase58() ?? null;
const conn = () => new Connection(rpcUrl(), 'confirmed');
const memoIx = (text: string, by: PublicKey) => new TransactionInstruction({ programId: new PublicKey(MEMO_PROGRAM), keys: [{ pubkey: by, isSigner: true, isWritable: false }], data: Buffer.from(text, 'utf8') });

async function send(kp: Keypair, tx: Transaction): Promise<string> {
  const c = conn();
  const bh = await c.getLatestBlockhash('confirmed');
  tx.recentBlockhash = bh.blockhash;
  tx.feePayer = kp.publicKey;
  tx.sign(kp);
  return c.sendRawTransaction(tx.serialize(), { maxRetries: 5 });
}
/** Writes a memo signed by the round signer; returns the transaction signature, or null when no key is set. */
export async function writeMemo(text: string): Promise<string | null> {
  const kp = signer();
  if (!kp) return null;
  return send(kp, new Transaction().add(memoIx(text, kp.publicKey)));
}
export async function treasuryBalance(): Promise<number | null> {
  const kp = treasury();
  if (!kp) return null;
  return conn().getBalance(kp.publicKey, 'confirmed');
}
/** One transaction paying up to eight keepers, with a memo naming the round. */
export async function pay(rows: { wallet: string; lamports: number }[], note: string): Promise<string | null> {
  const kp = treasury();
  if (!kp || !rows.length) return null;
  const tx = new Transaction();
  for (const r of rows) tx.add(SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: new PublicKey(r.wallet), lamports: r.lamports }));
  tx.add(memoIx(note, kp.publicKey));
  return send(kp, tx);
}

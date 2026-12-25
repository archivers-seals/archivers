// Solana JSON-RPC over fetch, with a short list of public endpoints tried in order.
const URLS = [...(process.env.SOLANA_RPC ? process.env.SOLANA_RPC.split(',') : []), 'https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'];
export const rpcUrl = () => URLS[0];

// an endpoint that just refused (429, 403, timeout) is skipped for a minute
const cool = new Map<string, number>();
export async function rpc<T>(method: string, params: unknown[], timeout = 15000): Promise<T> {
  let last: Error = new Error('no RPC endpoint');
  const order = [...URLS.filter((u) => (cool.get(u) ?? 0) < Date.now()), ...URLS.filter((u) => (cool.get(u) ?? 0) >= Date.now())];
  for (const url of order) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), cache: 'no-store', signal: AbortSignal.timeout(timeout) });
      if (!r.ok) { cool.set(url, Date.now() + 60_000); throw new Error(`${method}: HTTP ${r.status}`); }
      const j = await r.json();
      if (j.error) throw new Error(`${method}: ${j.error.message ?? j.error.code}`);
      return j.result as T;
    } catch (e) { last = e as Error; }
  }
  throw last;
}

/** Newest finalized blockhash and the slot it was read at. */
export async function finalized(): Promise<{ slot: number; blockhash: string }> {
  const r = await rpc<{ context: { slot: number }; value: { blockhash: string } }>('getLatestBlockhash', [{ commitment: 'finalized' }], 8000);
  return { slot: r.context.slot, blockhash: r.value.blockhash };
}
export const tipSlot = () => rpc<number>('getSlot', [{ commitment: 'processed' }], 8000);
export const producedSlots = (from: number, to: number) => rpc<number[]>('getBlocks', [from, to, { commitment: 'finalized' }]);
export type RpcBlock = { blockhash: string; previousBlockhash: string; parentSlot: number; blockHeight: number | null; blockTime: number | null; signatures: string[] };
export const getBlock = (slot: number) =>
  rpc<RpcBlock | null>('getBlock', [slot, { encoding: 'json', transactionDetails: 'signatures', rewards: false, maxSupportedTransactionVersion: 0, commitment: 'finalized' }], 25000);

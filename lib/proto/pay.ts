// Payment arithmetic, in lamports and hundredths of a boost. No fractions anywhere.
export const LAMPORTS = 1_000_000_000;
export const ROUNDS_PER_DAY = 288;
/** Holding the token multiplies a keeper's weight. Thresholds in whole tokens, boost in hundredths. */
export const BOOSTS = [
  { hold: 250_000, x100: 125 },
  { hold: 1_000_000, x100: 150 },
  { hold: 2_500_000, x100: 200 },
  { hold: 10_000_000, x100: 300 },
];
export const boostFor = (tokens: number): number => BOOSTS.reduce((b, t) => (tokens >= t.hold ? t.x100 : b), 100);

/** What one round may spend: the day's cap and the treasury, each spread over 288 rounds, whichever is smaller. */
export const roundBudget = (spendable: number, dailyCap: number): number => Math.max(0, Math.floor(Math.min(spendable, dailyCap) / ROUNDS_PER_DAY));

/** Splits a budget in proportion to bytes proved × boost. Rounded down per wallet; the remainder is not spent. */
export function share(budget: number, rows: { wallet: string; bytes: number; boost: number }[]): Record<string, number> {
  const w: Record<string, bigint> = {};
  let total = 0n;
  for (const r of rows) { const x = BigInt(r.bytes) * BigInt(r.boost); w[r.wallet] = (w[r.wallet] ?? 0n) + x; total += x; }
  const out: Record<string, number> = {};
  if (total === 0n || budget <= 0) return out;
  for (const k in w) out[k] = Number((BigInt(budget) * w[k]) / total);
  return out;
}

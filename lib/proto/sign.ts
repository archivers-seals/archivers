// Device keys: ed25519, made on the phone. Every write to the coordinator is a signed text.
import { ed25519 } from '@noble/curves/ed25519';
import { hex, unhex } from './core.ts';

const enc = new TextEncoder();
export const newSecret = (): Uint8Array => ed25519.utils.randomPrivateKey();
export const publicOf = (secret: Uint8Array): Uint8Array => ed25519.getPublicKey(secret);
export const signText = (secret: Uint8Array, text: string): string => hex(ed25519.sign(enc.encode(text), secret));
export function verifyText(key: string, text: string, sig: string): boolean {
  try { return ed25519.verify(unhex(sig), enc.encode(text), unhex(key)); } catch { return false; }
}

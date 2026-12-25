import { ROUND_SECONDS } from './proto/core.ts';
export const short = (s: string, n = 4) => (s.length > n * 2 + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s);
export const num = (n: number) => n.toLocaleString('en-US');
export const sol = (lamports: number) => (lamports / 1e9).toLocaleString('en-US', { minimumFractionDigits: lamports ? 4 : 0, maximumFractionDigits: 6 });
export const mib = (bytes: number) => `${num(Math.round(bytes / 1048576))} MiB`;
export const roundTime = (n: number) => new Date(n * ROUND_SECONDS * 1000).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Storage: Upstash Redis when its env is set, otherwise a small in-memory copy of the same commands
// (fine for development; on a server it forgets everything when the instance is recycled).
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const hasRedis = () => !!(URL_ && TOKEN);
export const P = process.env.STORE_PREFIX || 'ar:';

type Mem = { s: Map<string, string>; z: Map<string, Map<string, number>>; set: Map<string, Set<string>>; l: Map<string, string[]> };
const mem: Mem = ((globalThis as any).__arkv ??= { s: new Map(), z: new Map(), set: new Map(), l: new Map() });

function local(cmd: (string | number)[]): any {
  const [op, k, ...a] = cmd.map(String);
  const O = op.toUpperCase();
  const z = () => mem.z.get(k) ?? mem.z.set(k, new Map()).get(k)!;
  const st = () => mem.set.get(k) ?? mem.set.set(k, new Set()).get(k)!;
  const li = () => mem.l.get(k) ?? mem.l.set(k, []).get(k)!;
  switch (O) {
    case 'GET': return mem.s.get(k) ?? null;
    case 'SET': {
      if (a.includes('NX') && mem.s.has(k)) return null;
      mem.s.set(k, a[0]);
      return 'OK';
    }
    case 'DEL': return [k, ...a].reduce((n, x) => n + (mem.s.delete(x) || mem.z.delete(x) || mem.set.delete(x) || mem.l.delete(x) ? 1 : 0), 0);
    case 'INCR': case 'INCRBY': {
      const v = Number(mem.s.get(k) ?? 0) + (O === 'INCR' ? 1 : Number(a[0]));
      mem.s.set(k, String(v));
      return v;
    }
    case 'EXPIRE': return 1;
    case 'MGET': return [k, ...a].map((x) => mem.s.get(x) ?? null);
    case 'ZADD': { z().set(a[1], Number(a[0])); return 1; }
    case 'ZREM': return z().delete(a[0]) ? 1 : 0;
    case 'ZCARD': return z().size;
    case 'ZINCRBY': { const v = (z().get(a[1]) ?? 0) + Number(a[0]); z().set(a[1], v); return String(v); }
    case 'ZSCORE': { const v = z().get(a[0]); return v === undefined ? null : String(v); }
    case 'ZRANGEBYSCORE': { const lo = Number(a[0]), hi = a[1] === '+inf' ? Infinity : Number(a[1]); return [...z()].filter(([, v]) => v >= lo && v <= hi).sort((x, y) => x[1] - y[1]).map(([k]) => k); }
    case 'ZREVRANGE': {
      const all = [...z().entries()].sort((x, y) => y[1] - x[1]);
      const end = Number(a[1]) < 0 ? all.length : Number(a[1]) + 1;
      const part = all.slice(Number(a[0]), end);
      return a[2] === 'WITHSCORES' ? part.flatMap(([m, s]) => [m, String(s)]) : part.map(([m]) => m);
    }
    case 'SADD': { const n = st().size; a.forEach((x) => st().add(x)); return st().size - n; }
    case 'SREM': return st().delete(a[0]) ? 1 : 0;
    case 'SMEMBERS': return [...st()];
    case 'SISMEMBER': return st().has(a[0]) ? 1 : 0;
    case 'SCARD': return st().size;
    case 'LPUSH': { li().unshift(...a.reverse()); return li().length; }
    case 'LRANGE': { const v = li(); const end = Number(a[1]) < 0 ? v.length : Number(a[1]) + 1; return v.slice(Number(a[0]), end); }
    case 'LTRIM': { mem.l.set(k, li().slice(Number(a[0]), Number(a[1]) + 1)); return 'OK'; }
    case 'EVAL': return 1;
  }
  throw new Error(`kv: ${O} not available locally`);
}

export async function kv(...cmd: (string | number)[]): Promise<any> {
  if (!hasRedis()) {
    return local(cmd);
  }
  const r = await fetch(URL_!, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd), cache: 'no-store' });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(`store: ${j.error ?? r.status}`);
  return j.result;
}

export async function getJSON<T>(key: string): Promise<T | null> {
  const v = await kv('GET', key);
  return v ? (JSON.parse(v) as T) : null;
}
export const setJSON = (key: string, v: unknown, ...opts: (string | number)[]) => kv('SET', key, JSON.stringify(v), ...opts);

export async function mgetJSON<T>(keys: string[]): Promise<T[]> {
  if (!keys.length) return [];
  const v: (string | null)[] = await kv('MGET', ...keys);
  return v.filter(Boolean).map((x) => JSON.parse(x!) as T);
}

/** One job at a time across all servers. */
export async function locked<T>(name: string, ttl: number, fn: () => Promise<T>): Promise<T | 'busy'> {
  const id = crypto.randomUUID();
  const key = `${P}lock:${name}`;
  if ((await kv('SET', key, id, 'NX', 'EX', ttl)) !== 'OK') return 'busy';
  try {
    return await fn();
  } finally {
    if (hasRedis()) await kv('EVAL', "if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) end return 0", 1, key, id);
    else mem.s.delete(key);
  }
}

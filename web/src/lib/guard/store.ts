/**
 * Úložisko počítadiel pre rate limiting a blokovanie IP.
 *
 * V produkcii (Vercel = viac inštancií) treba zdieľané úložisko: Upstash Redis
 * (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN). Bez neho sa použije
 * pamäť procesu – stačí na lokálny vývoj alebo jeden server.
 */

export interface GuardStore {
  /** Zvýši počítadlo a vráti novú hodnotu; pri prvom zvýšení nastaví expiráciu. */
  incr(key: string, ttlSec: number): Promise<number>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSec: number): Promise<void>;
}

class MemoryStore implements GuardStore {
  private data = new Map<string, { v: string; exp: number }>();
  private lastSweep = Date.now();

  private sweep() {
    const now = Date.now();
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [k, e] of this.data) if (e.exp <= now) this.data.delete(k);
  }

  async incr(key: string, ttlSec: number) {
    this.sweep();
    const now = Date.now();
    const e = this.data.get(key);
    if (!e || e.exp <= now) {
      this.data.set(key, { v: "1", exp: now + ttlSec * 1000 });
      return 1;
    }
    const n = Number(e.v) + 1;
    e.v = String(n);
    return n;
  }

  async get(key: string) {
    const e = this.data.get(key);
    return e && e.exp > Date.now() ? e.v : null;
  }

  async set(key: string, value: string, ttlSec: number) {
    this.data.set(key, { v: value, exp: Date.now() + ttlSec * 1000 });
  }
}

class UpstashStore implements GuardStore {
  constructor(
    private url: string,
    private token: string,
  ) {}

  private async pipeline(cmds: (string | number)[][]): Promise<{ result: unknown }[]> {
    const r = await fetch(`${this.url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(cmds),
      cache: "no-store",
    });
    if (!r.ok) throw new Error(`Upstash ${r.status}`);
    return r.json();
  }

  async incr(key: string, ttlSec: number) {
    const [a] = await this.pipeline([
      ["INCR", key],
      ["EXPIRE", key, ttlSec, "NX"],
    ]);
    return Number(a.result);
  }

  async get(key: string) {
    const [a] = await this.pipeline([["GET", key]]);
    return (a.result as string | null) ?? null;
  }

  async set(key: string, value: string, ttlSec: number) {
    await this.pipeline([["SET", key, value, "EX", ttlSec]]);
  }
}

declare global {
  var __guardStore: GuardStore | undefined;
}

export function getStore(): GuardStore {
  if (!globalThis.__guardStore) {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    globalThis.__guardStore = url && token ? new UpstashStore(url, token) : new MemoryStore();
  }
  return globalThis.__guardStore;
}

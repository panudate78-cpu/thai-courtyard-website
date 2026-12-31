/**
 * Small in-process TTL cache for admin-panel read paths.
 *
 * The admin layout and several admin pages re-fetch the same aggregate reads
 * (new-order counts, visit stats, source breakdown, site settings) on every
 * navigation, and each refresh wakes the Neon compute. These reads change only
 * occasionally, so a short per-process TTL cuts repeated queries with no stale-
 * data risk worth talking about: the restaurant watches the orders board live,
 * not these counters.
 *
 * Deliberately per-process (like the window-cache snapshot), so it does not
 * fight Vercel's revalidation model — no Next cache tags, no cross-instance
 * coherence needed.
 */
type Entry = { payload: unknown; at: number };

const store = new Map<string, Entry>();
const PRUNE_THRESHOLD = 200;

export async function loadTtlCached<T>(key: string, load: () => Promise<T>, ttlMs = 60_000): Promise<T> {
  if (store.size > PRUNE_THRESHOLD) {
    const now = Date.now();
    for (const [k, v] of store) if (now - v.at > ttlMs) store.delete(k);
  }
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.payload as T;
  const payload = await load();
  store.set(key, { payload, at: Date.now() });
  return payload;
}

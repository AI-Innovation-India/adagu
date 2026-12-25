/** Tickets, and the audio made for them, live only here, in this browser's IndexedDB. */
import type { Draft } from "./draft";

export interface SavedTicket {
  id: string;
  createdAt: number;
  draft: Draft;
  /** Whose it is, such as Amma. Never leaves the phone. */
  owner?: string;
  /** False until the person has pressed Confirm. */
  confirmed: boolean;
  /** Already shrunk. Kept so the person can compare, or read again as the other document type. */
  photos: Blob[];
}

const STORE = "tickets";
const CACHE = "cache";
const CACHE_LIMIT = 40; // amounts change daily, so older entries are of no use

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("adagu", 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
      if (!db.objectStoreNames.contains(CACHE)) db.createObjectStore(CACHE, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("blocked"));
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>, name = STORE): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(name, mode);
      const request = action(transaction.objectStore(name));
      // Wait for the whole transaction, so "saved" means saved.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export const saveTicket = (ticket: SavedTicket) => run("readwrite", (s) => s.put(ticket));
/** Also clears the cache, because its audio speaks the amounts of the tickets it was made for. */
export async function deleteTicket(id: string): Promise<void> {
  await run("readwrite", (s) => s.delete(id));
  await run("readwrite", (s) => s.clear(), CACHE);
}
export const getTicket = (id: string) => run<SavedTicket | undefined>("readonly", (s) => s.get(id));
export const listTickets = async () =>
  (await run<SavedTicket[]>("readonly", (s) => s.getAll())).sort((a, b) => b.createdAt - a.createdAt);

interface Cached {
  key: string;
  at: number;
  value: unknown;
}

/** SHA-256 of the text (and voice path), so a changed amount, date or wording can never play old audio. */
export async function cacheKey(text: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return `audio:${[...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** The value under the first key that has one, or the made one, which is kept if it names a key. */
export async function cached<T>(keys: string[], make: () => Promise<{ value: T; key: string | null }>): Promise<T> {
  for (const key of keys) {
    // A broken cache only costs another call.
    const found = await run<Cached | undefined>("readonly", (s) => s.get(key), CACHE).catch(() => undefined);
    if (found) return found.value as T;
  }
  const { value, key } = await make();
  if (key !== null) {
    try {
      await run("readwrite", (s) => s.put({ key, at: Date.now(), value } satisfies Cached), CACHE);
      const all = await run<Cached[]>("readonly", (s) => s.getAll(), CACHE);
      const old = all.sort((a, b) => b.at - a.at).slice(CACHE_LIMIT);
      for (const entry of old) await run("readwrite", (s) => s.delete(entry.key), CACHE);
    } catch { /* not kept this time */ }
  }
  return value;
}

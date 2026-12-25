/** Tickets live only here, in this browser's IndexedDB. */
import type { Draft } from "./draft";

export interface SavedTicket {
  id: string;
  createdAt: number;
  draft: Draft;
  /** False until the person has pressed Confirm. */
  confirmed: boolean;
  /** Already shrunk. Kept so the person can compare, or read again as the other document type. */
  photos: Blob[];
}

const STORE = "tickets";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("adagu", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("blocked"));
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      // Wait for the whole transaction, so "saved" means saved.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export const saveTicket = (ticket: SavedTicket) => run("readwrite", (s) => s.put(ticket));
export const deleteTicket = (id: string) => run("readwrite", (s) => s.delete(id));
export const getTicket = (id: string) => run<SavedTicket | undefined>("readonly", (s) => s.get(id));
export const listTickets = async () =>
  (await run<SavedTicket[]>("readonly", (s) => s.getAll())).sort((a, b) => b.createdAt - a.createdAt);

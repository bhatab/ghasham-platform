export type PendingAnswerRequest = {
  req_id: string;
  test_id: string;
  question_id: string;
  selected_display_index: number;
  client_answered_at: string;
  response_time_ms: number;
};

const PENDING_KEY = "pending_requests";
const MAX_PENDING_REQUESTS = 5000;
const DB_NAME = "ghasham-test-answer-queue";
const STORE_NAME = "answers";

function openPendingQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB unavailable"));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "req_id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open answer queue"));
  });
}

export function readPendingAnswers(): PendingAnswerRequest[] {
  if (typeof window === "undefined") return [];

  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];

    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const value = item as Record<string, unknown>;
      const selected = Number(value.selected_display_index);
      const responseTime = Number(value.response_time_ms);
      if (
        typeof value.req_id !== "string" ||
        typeof value.test_id !== "string" ||
        typeof value.question_id !== "string" ||
        typeof value.client_answered_at !== "string" ||
        !Number.isInteger(selected) ||
        selected < 0 ||
        selected > 3 ||
        !Number.isFinite(responseTime)
      ) {
        return [];
      }

      return [{
        req_id: value.req_id,
        test_id: value.test_id,
        question_id: value.question_id,
        selected_display_index: selected,
        client_answered_at: value.client_answered_at,
        response_time_ms: Math.max(0, Math.floor(responseTime)),
      } satisfies PendingAnswerRequest];
    });
  } catch {
    return [];
  }
}

export function writePendingAnswers(items: PendingAnswerRequest[]): boolean {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(items.slice(-MAX_PENDING_REQUESTS)));
    return true;
  } catch {
    return false;
  }
}

export async function persistPendingAnswer(item: PendingAnswerRequest): Promise<boolean> {
  try {
    const db = await openPendingQueueDb();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(item);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not persist answer"));
      transaction.onabort = () => reject(transaction.error ?? new Error("Could not persist answer"));
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function readAllPendingAnswers(): Promise<PendingAnswerRequest[]> {
  const combined = new Map(readPendingAnswers().map((item) => [item.req_id, item]));
  try {
    const db = await openPendingQueueDb();
    const items = await new Promise<PendingAnswerRequest[]>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result as PendingAnswerRequest[]);
      request.onerror = () => reject(request.error ?? new Error("Could not read answer queue"));
    });
    db.close();
    for (const item of items) combined.set(item.req_id, item);
  } catch { /* localStorage remains a readable fallback */ }
  return Array.from(combined.values()).slice(-MAX_PENDING_REQUESTS);
}

export async function removeAcknowledgedAnswers(requestIds: Set<string>) {
  if (!requestIds.size) return;
  writePendingAnswers(readPendingAnswers().filter((item) => !requestIds.has(item.req_id)));
  try {
    const db = await openPendingQueueDb();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      requestIds.forEach((requestId) => store.delete(requestId));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not clear answer queue"));
    });
    db.close();
  } catch { /* server has acknowledged these IDs; localStorage removal is enough */ }
}

export function createPendingAnswerRequestId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

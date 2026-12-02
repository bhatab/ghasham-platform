export type OfflineChoiceAnswer = {
  selectedDisplayIndex: number;
  answeredAt: string;
  responseTimeMs: number;
};

export type OfflineQuestion = {
  id: string;
  lessonId: string;
  lessonTitle: string;
  subject: string;
  prompt: string;
  promptContent: unknown;
  options: [string, string, string, string];
  optionsContent: [unknown, unknown, unknown, unknown];
  imageDataUrl: string | null;
  assetUrls: Record<string, string>;
  version: string;
};

export type OfflineAttempt = {
  id: string;
  deviceId: string;
  courseId: string;
  title: string;
  subject: string;
  sectionKey: string;
  groupId: string;
  groupName: string;
  mode?: "training" | "mock";
  questions: Array<{ questionId: string; questionVersion: string; choiceOrder: [number, number, number, number]; sectionKey?: string }>;
  answers: Record<string, OfflineChoiceAnswer>;
  currentPosition: number;
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number | null;
  elapsedSeconds: number;
  remainingSeconds: number | null;
  timerCheckpointAt: string;
  status: "active" | "completed" | "synced";
  nextEvent: number;
};

type EncryptedRecord = {
  id: string;
  kind: "book" | "video" | "question" | "attempt" | "event";
  courseId: string;
  groupId?: string;
  resourceId?: string;
  version?: string;
  status?: OfflineAttempt["status"];
  updatedAt: number;
  iv: Uint8Array<ArrayBuffer>;
  ciphertext: ArrayBuffer;
};

type StoredKey = { id: "device-key"; key: CryptoKey };

const DB_NAME = "ghasham-offline-v1";
const DB_VERSION = 1;
const SETTINGS_STORE = "settings";
const RECORDS_STORE = "records";
const EVENTS_STORE = "events";
const KEYS_STORE = "keys";
let localKeyPromise: Promise<CryptoKey> | null = null;

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(SETTINGS_STORE)) database.createObjectStore(SETTINGS_STORE, { keyPath: "id" });
      if (!database.objectStoreNames.contains(RECORDS_STORE)) database.createObjectStore(RECORDS_STORE, { keyPath: "id" });
      if (!database.objectStoreNames.contains(EVENTS_STORE)) database.createObjectStore(EVENTS_STORE, { keyPath: "id" });
      if (!database.objectStoreNames.contains(KEYS_STORE)) database.createObjectStore(KEYS_STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("OFFLINE_DATABASE_OPEN_FAILED"));
    request.onblocked = () => reject(new Error("OFFLINE_DATABASE_BLOCKED"));
  });
}

function requestValue<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("OFFLINE_DATABASE_REQUEST_FAILED"));
  });
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("OFFLINE_DATABASE_TRANSACTION_FAILED"));
    transaction.onabort = () => reject(transaction.error ?? new Error("OFFLINE_DATABASE_TRANSACTION_ABORTED"));
  });
}

async function getDeviceKey() {
  if (localKeyPromise) return localKeyPromise;
  localKeyPromise = (async () => {
    const database = await openDatabase();
    try {
      const stored = await requestValue<StoredKey | undefined>(database.transaction(KEYS_STORE, "readonly").objectStore(KEYS_STORE).get("device-key"));
      if (stored) return stored.key;
      const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      const transaction = database.transaction(KEYS_STORE, "readwrite");
      transaction.objectStore(KEYS_STORE).add({ id: "device-key", key } satisfies StoredKey);
      try {
        await transactionDone(transaction);
        return key;
      } catch {
        const winner = await requestValue<StoredKey | undefined>(database.transaction(KEYS_STORE, "readonly").objectStore(KEYS_STORE).get("device-key"));
        if (winner) return winner.key;
        throw new Error("OFFLINE_DEVICE_KEY_SAVE_FAILED");
      }
    } finally {
      database.close();
    }
  })().catch((error) => {
    localKeyPromise = null;
    throw error;
  });
  return localKeyPromise;
}

async function encrypt(value: unknown): Promise<{ iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer }> {
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12))) as Uint8Array<ArrayBuffer>;
  const plaintext = new TextEncoder().encode(JSON.stringify(value));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await getDeviceKey(), plaintext);
  return { iv, ciphertext };
}

async function decrypt<T>(record: EncryptedRecord): Promise<T> {
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: record.iv }, await getDeviceKey(), record.ciphertext);
  return JSON.parse(new TextDecoder().decode(plaintext)) as T;
}

async function encryptBytes(data: ArrayBuffer): Promise<{ iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer }> {
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12))) as Uint8Array<ArrayBuffer>;
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await getDeviceKey(), data);
  return { iv, ciphertext };
}

function makeRecord(id: string, kind: EncryptedRecord["kind"], courseId: string, payload: { iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer }, metadata: Partial<EncryptedRecord> = {}): EncryptedRecord {
  return { id, kind, courseId, updatedAt: Date.now(), ...metadata, ...payload };
}

export async function saveSetting<T>(id: string, value: T) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(SETTINGS_STORE, "readwrite");
    transaction.objectStore(SETTINGS_STORE).put({ id, value, updatedAt: Date.now() });
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function removeSetting(id: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(SETTINGS_STORE, "readwrite");
    transaction.objectStore(SETTINGS_STORE).delete(id);
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function readSetting<T>(id: string): Promise<T | null> {
  const database = await openDatabase();
  try {
    const record = await requestValue<{ value: T } | undefined>(database.transaction(SETTINGS_STORE, "readonly").objectStore(SETTINGS_STORE).get(id));
    return record?.value ?? null;
  } finally {
    database.close();
  }
}

export async function readSettings<T>(prefix: string) {
  const database = await openDatabase();
  try {
    const records = await requestValue<Array<{ id: string; value: T }>>(database.transaction(SETTINGS_STORE, "readonly").objectStore(SETTINGS_STORE).getAll());
    return records.filter((record) => record.id.startsWith(prefix)).map((record) => record.value);
  } finally {
    database.close();
  }
}

export async function saveBook(courseId: string, bookId: string, version: string, title: string, data: ArrayBuffer) {
  const encrypted = await encryptBytes(data);
  const database = await openDatabase();
  try {
    const transaction = database.transaction(RECORDS_STORE, "readwrite");
    transaction.objectStore(RECORDS_STORE).put({ ...makeRecord(`book:${bookId}`, "book", courseId, encrypted, { resourceId: bookId, version }), title, mimeType: "application/pdf" });
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function readBook(bookId: string) {
  const database = await openDatabase();
  try {
    const record = await requestValue<EncryptedRecord | undefined>(database.transaction(RECORDS_STORE, "readonly").objectStore(RECORDS_STORE).get(`book:${bookId}`));
    if (!record) return null;
    const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: record.iv }, await getDeviceKey(), record.ciphertext);
    return { title: (record as EncryptedRecord & { title: string }).title, version: record.version ?? "", blob: new Blob([data], { type: "application/pdf" }) };
  } finally {
    database.close();
  }
}

export type OfflineVideoInfo = {
  videoId: string;
  mediaVideoId?: string;
  courseId: string;
  title: string;
  instructorName: string;
  version: string;
  mimeType: string;
  sizeBytes: number;
  chunkCount: number;
  subject?: string;
  curriculumId?: string;
  instructorId?: string;
  curriculumTitle?: string;
  sectionTitle?: string;
  lessonTitle?: string;
  watermark?: { name: string; phone: string };
};

/** Video payloads are encrypted in independently verifiable IndexedDB chunks. */
export async function saveOfflineVideoChunk(courseId: string, videoId: string, version: string, index: number, data: ArrayBuffer) {
  const encrypted = await encryptBytes(data);
  const database = await openDatabase();
  try {
    const transaction = database.transaction(RECORDS_STORE, "readwrite");
    transaction.objectStore(RECORDS_STORE).put(makeRecord(`video:${videoId}:${version}:${index}`, "video", courseId, encrypted, { resourceId: videoId, groupId: String(index), version }));
    await transactionDone(transaction);
  } finally { database.close(); }
}

export async function readOfflineVideo(videoId: string) {
  const database = await openDatabase();
  try {
    const [records, metadataRecord] = await Promise.all([
      requestValue<EncryptedRecord[]>(database.transaction(RECORDS_STORE, "readonly").objectStore(RECORDS_STORE).getAll()),
      requestValue<{ value: OfflineVideoInfo } | undefined>(database.transaction(SETTINGS_STORE, "readonly").objectStore(SETTINGS_STORE).get(`offline-video:${videoId}`)),
    ]);
    const metadata = metadataRecord?.value;
    if (!metadata) return null;
    const chunks = records.filter((record) => record.kind === "video" && record.resourceId === videoId && record.version === metadata.version)
      .sort((a, b) => Number(a.groupId) - Number(b.groupId));
    if (chunks.length !== metadata.chunkCount) return null;
    const key = await getDeviceKey();
    const decrypted = await Promise.all(chunks.map((record) => crypto.subtle.decrypt({ name: "AES-GCM", iv: record.iv }, key, record.ciphertext)));
    return { metadata, blob: new Blob(decrypted, { type: metadata.mimeType || "video/mp4" }) };
  } finally { database.close(); }
}

export async function getOfflineVideoInfo(videoId: string) {
  const database = await openDatabase();
  try {
    const [records, metadataRecord] = await Promise.all([
      requestValue<EncryptedRecord[]>(database.transaction(RECORDS_STORE, "readonly").objectStore(RECORDS_STORE).getAll()),
      requestValue<{ value: OfflineVideoInfo } | undefined>(database.transaction(SETTINGS_STORE, "readonly").objectStore(SETTINGS_STORE).get(`offline-video:${videoId}`)),
    ]);
    const info = metadataRecord?.value;
    if (!info) return null;
    const chunks = records.filter((record) => record.kind === "video" && record.resourceId === videoId && record.version === info.version);
    return chunks.length === info.chunkCount ? info : null;
  } finally { database.close(); }
}

export async function saveOfflineVideoInfo(info: OfflineVideoInfo) {
  await saveSetting(`offline-video:${info.videoId}`, info);
}

export async function saveQuestion(courseId: string, groupId: string, question: OfflineQuestion) {
  const encrypted = await encrypt(question);
  const database = await openDatabase();
  try {
    const transaction = database.transaction(RECORDS_STORE, "readwrite");
    transaction.objectStore(RECORDS_STORE).put(makeRecord(`question:${groupId}:${question.id}:${question.version}`, "question", courseId, encrypted, { groupId, resourceId: question.id, version: question.version }));
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function saveQuestions(courseId: string, groupId: string, questions: OfflineQuestion[]) {
  const encrypted = await Promise.all(questions.map(async (question) => ({
    id: `question:${groupId}:${question.id}`,
    question,
    payload: await encrypt(question),
  })));
  const database = await openDatabase();
  try {
    const transaction = database.transaction(RECORDS_STORE, "readwrite");
    const store = transaction.objectStore(RECORDS_STORE);
    for (const item of encrypted) {
      store.put(makeRecord(`question:${groupId}:${item.question.id}:${item.question.version}`, "question", courseId, item.payload, { groupId, resourceId: item.question.id, version: item.question.version }));
    }
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function listRecords() {
  const database = await openDatabase();
  try {
    return await requestValue<EncryptedRecord[]>(database.transaction(RECORDS_STORE, "readonly").objectStore(RECORDS_STORE).getAll());
  } finally {
    database.close();
  }
}

export async function readQuestionBank(sectionKey: string) {
  const database = await openDatabase();
  try {
    const records = await requestValue<EncryptedRecord[]>(database.transaction(RECORDS_STORE, "readonly").objectStore(RECORDS_STORE).getAll());
    const settings = await requestValue<Array<{ id: string; value: { installedQuestionVersions?: Record<string, string> } }>>(database.transaction(SETTINGS_STORE, "readonly").objectStore(SETTINGS_STORE).getAll());
    const sectionSetting = settings.find((item) => item.id === `offline-section:${sectionKey}`)?.value;
    if (!sectionSetting) return [];
    const installed = sectionSetting.installedQuestionVersions;
    const latest = new Map<string, EncryptedRecord>();
    for (const record of records.filter((item) => item.kind === "question" && item.groupId === sectionKey && (!installed || installed[item.resourceId ?? ""] === item.version))) {
      const previous = latest.get(record.resourceId ?? "");
      if (!previous || (record.version ?? "") > (previous.version ?? "")) latest.set(record.resourceId ?? "", record);
    }
    return Promise.all(Array.from(latest.values()).map((record) => decrypt<OfflineQuestion>(record)));
  } finally {
    database.close();
  }
}

export async function readQuestionsForAttempt(attempt: OfflineAttempt) {
  const database = await openDatabase();
  try {
    const records = await requestValue<EncryptedRecord[]>(database.transaction(RECORDS_STORE, "readonly").objectStore(RECORDS_STORE).getAll());
    const required = new Map(attempt.questions.map((item) => [item.questionId, { version: item.questionVersion, sectionKey: item.sectionKey ?? attempt.sectionKey }] as const));
    const matching = records.filter((record) => {
      if (record.kind !== "question") return false;
      const item = required.get(record.resourceId ?? "");
      return Boolean(item && item.sectionKey === record.groupId && item.version === record.version);
    });
    const questions = await Promise.all(matching.map((record) => decrypt<OfflineQuestion>(record)));
    if (questions.length !== required.size) throw new Error("OFFLINE_QUESTION_SNAPSHOT_MISSING");
    return new Map(questions.map((question) => [question.id, question] as const));
  } finally {
    database.close();
  }
}

export async function removeRecord(id: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(RECORDS_STORE, "readwrite");
    transaction.objectStore(RECORDS_STORE).delete(id);
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function removeRecords(ids: string[]) {
  if (!ids.length) return;
  const database = await openDatabase();
  try {
    const transaction = database.transaction(RECORDS_STORE, "readwrite");
    const store = transaction.objectStore(RECORDS_STORE);
    for (const id of ids) store.delete(id);
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function clearContent(courseId?: string) {
  const reader = await openDatabase();
  let records: EncryptedRecord[];
  try {
    records = await requestValue<EncryptedRecord[]>(reader.transaction(RECORDS_STORE, "readonly").objectStore(RECORDS_STORE).getAll());
  } finally { reader.close(); }
  const activeQuestionVersions = new Set<string>();
  for (const record of records) {
    if (record.kind !== "attempt" || (courseId && record.courseId !== courseId)) continue;
    const attempt = await decrypt<OfflineAttempt>(record);
    if (attempt.status !== "active") continue;
    for (const item of attempt.questions) activeQuestionVersions.add(`question:${item.sectionKey ?? attempt.sectionKey}:${item.questionId}:${item.questionVersion}`);
  }
  const database = await openDatabase();
  try {
    const transaction = database.transaction(RECORDS_STORE, "readwrite");
    const store = transaction.objectStore(RECORDS_STORE);
    for (const record of records) {
      if (record.kind !== "attempt" && record.kind !== "event" && (!courseId || record.courseId === courseId) && !(record.kind === "question" && activeQuestionVersions.has(record.id))) store.delete(record.id);
    }
    await transactionDone(transaction);
  } finally { database.close(); }
}

export async function saveAttempt(attempt: OfflineAttempt, event?: Record<string, unknown>) {
  const attemptPayload = await encrypt(attempt);
  const eventPayload = event ? await encrypt(event) : null;
  const database = await openDatabase();
  try {
    const transaction = database.transaction(event ? [RECORDS_STORE, EVENTS_STORE] : [RECORDS_STORE], "readwrite");
    transaction.objectStore(RECORDS_STORE).put(makeRecord(`attempt:${attempt.id}`, "attempt", attempt.courseId, attemptPayload, { status: attempt.status, resourceId: attempt.id }));
    if (eventPayload && event) transaction.objectStore(EVENTS_STORE).put(makeRecord(`attempt:${attempt.id}:${attempt.nextEvent}`, "event", attempt.courseId, eventPayload, { resourceId: attempt.id }));
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function readAttempt(attemptId: string) {
  const database = await openDatabase();
  try {
    const record = await requestValue<EncryptedRecord | undefined>(database.transaction(RECORDS_STORE, "readonly").objectStore(RECORDS_STORE).get(`attempt:${attemptId}`));
    return record ? decrypt<OfflineAttempt>(record) : null;
  } finally {
    database.close();
  }
}

export async function readAttempts() {
  const database = await openDatabase();
  try {
    const records = await requestValue<EncryptedRecord[]>(database.transaction(RECORDS_STORE, "readonly").objectStore(RECORDS_STORE).getAll());
    const attempts = await Promise.all(records.filter((record) => record.kind === "attempt").map((record) => decrypt<OfflineAttempt>(record)));
    return attempts;
  } finally {
    database.close();
  }
}

export async function readEvents(attemptId: string) {
  const database = await openDatabase();
  try {
    const records = await requestValue<EncryptedRecord[]>(database.transaction(EVENTS_STORE, "readonly").objectStore(EVENTS_STORE).getAll());
    return Promise.all(records.filter((record) => record.resourceId === attemptId).sort((a, b) => Number(a.id.split(":").at(-1)) - Number(b.id.split(":").at(-1))).map((record) => decrypt<Record<string, unknown>>(record)));
  } finally {
    database.close();
  }
}

export async function saveModePreference(value: { enabled: boolean; storageProfile: "storage" | "balanced" | "quality"; deviceId: string; ownerUserId: string }) {
  await saveSetting("offline-mode", value);
}

export async function getModePreference() {
  return readSetting<{ enabled: boolean; storageProfile: "storage" | "balanced" | "quality"; deviceId: string; ownerUserId: string }>("offline-mode");
}

export async function getOrCreateDeviceId() {
  const existing = await readSetting<string>("offline-device-id");
  if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;
  const deviceId = crypto.randomUUID();
  const database = await openDatabase();
  try {
    const transaction = database.transaction(SETTINGS_STORE, "readwrite");
    transaction.objectStore(SETTINGS_STORE).add({ id: "offline-device-id", value: deviceId, updatedAt: Date.now() });
    try {
      await transactionDone(transaction);
      return deviceId;
    } catch {
      const winner = await requestValue<{ value: string } | undefined>(database.transaction(SETTINGS_STORE, "readonly").objectStore(SETTINGS_STORE).get("offline-device-id"));
      if (winner?.value) return winner.value;
      throw new Error("OFFLINE_DEVICE_ID_SAVE_FAILED");
    }
  } finally {
    database.close();
  }
}

export async function removeAttemptAfterSync(attempt: OfflineAttempt, cloudTestId: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction([RECORDS_STORE, EVENTS_STORE, SETTINGS_STORE], "readwrite");
    transaction.objectStore(RECORDS_STORE).delete(`attempt:${attempt.id}`);
    const eventStore = transaction.objectStore(EVENTS_STORE);
    const eventsRequest = eventStore.getAll();
    eventsRequest.onsuccess = () => {
      for (const record of eventsRequest.result as EncryptedRecord[]) if (record.resourceId === attempt.id) eventStore.delete(record.id);
    };
    transaction.objectStore(SETTINGS_STORE).put({
      id: `synced-attempt:${attempt.id}`,
      value: { id: attempt.id, cloudTestId, title: attempt.title, completedAt: attempt.completedAt },
      updatedAt: Date.now(),
    });
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function readSyncedAttempts() {
  const database = await openDatabase();
  try {
    const settings = await requestValue<Array<{ id: string; value: { id: string; cloudTestId: string; title: string; completedAt: string } }>>(
      database.transaction(SETTINGS_STORE, "readonly").objectStore(SETTINGS_STORE).getAll(),
    );
    return settings.filter((item) => item.id.startsWith("synced-attempt:")).map((item) => item.value);
  } finally {
    database.close();
  }
}

export async function getOfflineStorageUsage() {
  const database = await openDatabase();
  try {
    const records = await requestValue<EncryptedRecord[]>(database.transaction(RECORDS_STORE, "readonly").objectStore(RECORDS_STORE).getAll());
    return records.reduce((sum, record) => sum + record.ciphertext.byteLength + record.iv.byteLength, 0);
  } finally {
    database.close();
  }
}

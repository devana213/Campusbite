import fs from "fs/promises";
import path from "path";
import { createInitialDemoState, DemoDatabaseState } from "@/lib/demo-data";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "demo-store.json");

const globalForStore = globalThis as unknown as {
  __campusbiteStore?: DemoDatabaseState;
  __campusbiteLock?: Promise<void>;
};

async function loadStateFromDisk(): Promise<DemoDatabaseState> {
  const fresh = createInitialDemoState();
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<DemoDatabaseState>;
    return {
      ...fresh,
      ...parsed,
      feature_flags: parsed.feature_flags || fresh.feature_flags,
      audit_log: parsed.audit_log || fresh.audit_log,
      order_events: parsed.order_events || fresh.order_events,
      incidents: parsed.incidents || fresh.incidents,
      processed_webhooks: parsed.processed_webhooks || fresh.processed_webhooks,
    };
  } catch {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(STORE_PATH, JSON.stringify(fresh, null, 2), "utf-8");
    return fresh;
  }
}

async function saveStateToDisk(state: DemoDatabaseState): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(state, null, 2), "utf-8");
}

export async function getDemoState(): Promise<DemoDatabaseState> {
  if (!globalForStore.__campusbiteStore) {
    globalForStore.__campusbiteStore = await loadStateFromDisk();
  }
  return globalForStore.__campusbiteStore;
}

/**
 * Runs a read/mutate/persist operation under an exclusive async mutex lock.
 * Guarantees atomic stock deductions, single-winner delivery claims, and double-booking prevention.
 */
export async function withStoreLock<T>(
  fn: (state: DemoDatabaseState) => Promise<T> | T
): Promise<T> {
  const previousLock = globalForStore.__campusbiteLock || Promise.resolve();
  let releaseLock!: () => void;
  const currentLock = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });
  globalForStore.__campusbiteLock = previousLock.then(() => currentLock);

  await previousLock;
  try {
    const state = await getDemoState();
    const result = await fn(state);
    await saveStateToDisk(state);
    return result;
  } finally {
    releaseLock();
  }
}

export async function resetDemoState(): Promise<DemoDatabaseState> {
  return withStoreLock(async () => {
    const fresh = createInitialDemoState();
    globalForStore.__campusbiteStore = fresh;
    await saveStateToDisk(fresh);
    return fresh;
  });
}

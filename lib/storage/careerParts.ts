import type { StorageValue } from "zustand/middleware";

export interface CareerSummary {
  id: string;
  user_team_id: string | null;
  current_season: number | null;
  game_date: string | null;
  updated_at: string;
  size_bytes: number;
}
export interface CareerSlot {
  state: StorageValue<unknown>;
  local_storage: Record<string, string>;
  updated_at: string;
}
interface Manifest {
  format: "career-parts-v1";
  id: string;
  revision: string;
  version?: number;
  sizes: Record<string, number>;
  sideSizes: Record<string, number>;
  meta: CareerSummary;
}
const slotPrefix = "ipl-local-save:";
const summaryKey = (id: string) => ["summary", id];
const partKey = (id: string, kind: string, key: string) => ["career-part", id, kind, key];
const partRange = (id: string) => IDBKeyRange.bound(["career-part", id], ["career-part", id, []]);
type Fields = Record<string, unknown>;
let lastWrite: { manifest: Manifest; fields: Fields; side: Record<string, string> } | undefined;
const encoder = new TextEncoder();

// The surrounding braces are already counted by the empty envelope.
function fieldBytes(sizes: Record<string, number>) {
  const entries = Object.values(sizes);
  return entries.reduce((total, bytes) => total + bytes, 0) + Math.max(0, entries.length - 1);
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transaction<T>(db: IDBDatabase, mode: IDBTransactionMode, action: (store: IDBObjectStore) => Promise<T>) {
  const tx = db.transaction("saves", mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Career transaction aborted"));
  });
  try {
    const [value] = await Promise.all([action(tx.objectStore("saves")), done]);
    return value;
  } catch (error) {
    try { tx.abort(); } catch { /* Already finished. */ }
    throw error;
  }
}

export async function writeCareerParts(db: IDBDatabase, activeKey: string, value: StorageValue<unknown>, side: Record<string, string>) {
  const fields = value.state as Fields;
  const id = fields.saveId as string;
  const previous = lastWrite;
  const committed = await transaction(db, "readwrite", async store => {
    const [old, active] = await Promise.all([result(store.get(slotPrefix + id)), result(store.get(activeKey))]);
    const prior: Manifest | undefined = old?.format === "career-parts-v1" ? old : active?.format === "career-parts-v1" && active.id === id ? active : undefined;
    const same = prior && previous && prior.revision === previous.manifest.revision;
    function saveFields(kind: string, values: Fields, cached?: Fields, oldSizes: Record<string, number> = {}) {
      const sizes: Record<string, number> = {};
      for (const [key, entry] of Object.entries(values)) {
        if (cached && Object.is(cached[key], entry) && Object.hasOwn(oldSizes, key)) {
          sizes[key] = oldSizes[key];
          continue;
        }
        const json = JSON.stringify(entry);
        if (json === undefined) continue;
        store.put(json, partKey(id, kind, key));
        sizes[key] = encoder.encode(JSON.stringify(key) + ":" + json).byteLength;
      }
      for (const key of Object.keys(oldSizes)) if (!(key in sizes)) store.delete(partKey(id, kind, key));
      return sizes;
    }
    const sizes = saveFields("state", fields, same ? previous.fields : undefined, prior?.sizes);
    const sideSizes = saveFields("side", side, same ? previous.side : undefined, prior?.sideSizes);
    const updated_at = new Date().toISOString();
    const envelope = { state: { state: {}, version: value.version }, local_storage: {}, updated_at };
    const meta: CareerSummary = {
      id,
      user_team_id: fields.userTeamId as string ?? null,
      current_season: fields.currentSeason as number ?? null,
      game_date: fields.currentDate as string ?? null,
      updated_at,
      size_bytes: JSON.stringify(envelope).length + fieldBytes(sizes) + fieldBytes(sideSizes),
    };
    const manifest: Manifest = { format: "career-parts-v1", id, revision: crypto.randomUUID(), version: value.version, sizes, sideSizes, meta };
    store.put(manifest, slotPrefix + id);
    store.put(manifest, activeKey);
    store.put(meta, summaryKey(id));
    if (active?.format === manifest.format && active.id !== id && !await result(store.count(slotPrefix + active.id))) store.delete(partRange(active.id));
    return manifest;
  });
  lastWrite = { manifest: committed, fields, side };
}

async function readSlot(store: IDBObjectStore, key: string, includeSide: boolean): Promise<CareerSlot | null> {
  const stored = await result(store.get(key));
  if (!stored) return null;
  if (typeof stored === "string") {
    const legacy = JSON.parse(stored);
    return key.startsWith(slotPrefix) ? legacy : {state: legacy, local_storage: {}, updated_at: ""};
  }
  const manifest = stored as Manifest;
  if (manifest.format !== "career-parts-v1") throw new Error("Unknown career format");
  async function readFields(kind: string, sizes: Record<string, number>) {
    return Object.fromEntries(await Promise.all(Object.keys(sizes).map(async key => {
      const json = await result(store.get(partKey(manifest.id, kind, key)));
      if (typeof json !== "string") throw new Error("Missing saved career field " + key);
      return [key, JSON.parse(json)];
    })));
  }
  const [state, local_storage] = await Promise.all([readFields("state", manifest.sizes), includeSide ? readFields("side", manifest.sideSizes) : {}]);
  // Hydration retains several archive references. Reuse them on the first autosave
  // after a restart as long as another tab has not committed a newer revision.
  if (!key.startsWith(slotPrefix)) lastWrite = {manifest, fields: state, side: local_storage};
  return {state: {state, ...(manifest.version === undefined ? {} : {version:manifest.version})}, local_storage, updated_at:manifest.meta.updated_at};
}
export const readCareerSlot = (db: IDBDatabase, key: string, includeSide = true) => transaction(db, "readonly", store => readSlot(store, key, includeSide));

export function listCareerSummaries(db: IDBDatabase) {
  return transaction(db, "readwrite", async store => {
    const keys = await result(store.getAllKeys(IDBKeyRange.bound(slotPrefix, "ipl-local-save;", false, true)));
    const rows: CareerSummary[] = [];
    // A legacy slot may be several megabytes. Index one at a time so a first
    // visit with multiple old careers does not hold every snapshot in memory.
    for (const key of keys) {
      const id = String(key).slice(slotPrefix.length);
      const known = await result(store.get(summaryKey(id)));
      if (known) {
        rows.push(known);
        continue;
      }
      const raw = await result(store.get(key));
      if (raw?.meta) {
        rows.push(raw.meta);
        continue;
      }
      try {
        const slot: CareerSlot = JSON.parse(raw);
        const state = slot.state.state as Partial<{saveId:string;userTeamId:string;currentSeason:number;currentDate:string}>;
        if (!state?.saveId) continue;
        const meta = {
          id: state.saveId,
          user_team_id: state.userTeamId ?? null,
          current_season: state.currentSeason ?? null,
          game_date: state.currentDate ?? null,
          updated_at: slot.updated_at,
          size_bytes: new Blob([raw]).size,
        };
        store.put(meta, summaryKey(id));
        rows.push(meta);
      } catch { /* Ignore a malformed legacy slot without hiding healthy saves. */ }
    }
    return rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  });
}
export function deleteCareerSlot(db: IDBDatabase, id: string, activeKey: string) {
  return transaction(db,"readwrite",async store => {
    const active = await result(store.get(activeKey));
    store.delete(slotPrefix+id);
    store.delete(summaryKey(id));
    if (active?.id !== id) store.delete(partRange(id));
    if (lastWrite?.manifest.id === id) lastWrite = undefined;
  });
}

import { DEFAULT_FACE, defaultFacePools, randomFace, type FaceDrawDetails, type FaceRecipe } from "./regenFace";

export interface ReviewEntry extends FaceDrawDetails { face: FaceRecipe; id: string }
export function reviewEntries(country: string, seed: number, age: number, count: number): ReviewEntry[] {
  const pools = defaultFacePools();
  const prefix = country.replaceAll(" ", "-") + "/" + seed + "/" + age;
  return Array.from({ length: count }, (_, i) => {
    const id = prefix + "/" + String(i + 1).padStart(3, "0");
    let state = 2166136261;
    for (const char of id) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
    const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
    let details!: FaceDrawDetails;
    const face = randomFace(pools, DEFAULT_FACE, random, age, country, undefined, draw => { details = draw; });
    return { id, face, ...details };
  });
}

export interface ReviewSnapshot { entry: ReviewEntry; image: string }
export async function originalSheet(key: string, snapshots: ReviewSnapshot[]): Promise<ReviewSnapshot[]> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("ipl-portrait-reviews", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("sheets");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<ReviewSnapshot[]>((resolve, reject) => {
      const tx = db.transaction("sheets", "readwrite");
      const store = tx.objectStore("sheets");
      const request = store.get(key);
      let original = snapshots;
      request.onsuccess = () => {
        if (request.result) original = request.result;
        else store.add(snapshots, key);
      };
      tx.oncomplete = () => resolve(original);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

// Compare the face and hair at thumbnail scale, excluding the shirt and grey backdrop.
export function thumbnailDistance(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let difference = 0, channels = 0;
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    if (((x - 15.5) / 14) ** 2 + ((y - 15.5) / 16) ** 2 > 1) continue;
    const i = (y * 32 + x) * 4;
    for (let c = 0; c < 3; c++) { difference += (a[i + c] - b[i + c]) ** 2; channels++; }
  }
  return Math.sqrt(difference / channels);
}

import type { MatchSimulationRecord } from "./matchSimulation";

import { countBowlingHatTricks } from "./bowlingHatTricks";

export function countBowlingDotBalls(overs: readonly { deliveries: readonly { bowlerId: string; isLegal: boolean; totalRuns: number }[] }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const over of overs) for (const delivery of over.deliveries) {
    const dot = delivery.isLegal && delivery.totalRuns === 0 ? 1 : 0;
    counts.set(delivery.bowlerId, (counts.get(delivery.bowlerId) ?? 0) + dot);
  }
  return counts;
}

const DATABASE_NAME = "ipl-simulator-match-archive";
const DATABASE_VERSION = 1;
const STORE_NAME = "simulations";
const ARCHIVE_OPERATION_TIMEOUT_MS = 15_000;

interface StoredSimulation {
  key: string;
  careerId: string;
  fixtureId: string;
  simulation: MatchSimulationRecord;
  savedAt: number;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    let abandoned = false;
    const timeoutId = setTimeout(() => {
      abandoned = true;
      reject(new Error("Opening detailed match storage timed out."));
    }, ARCHIVE_OPERATION_TIMEOUT_MS);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: "key" });
        store.createIndex("careerId", "careerId", { unique: false });
      }
    };
    request.onsuccess = () => {
      clearTimeout(timeoutId);
      if (abandoned) {
        request.result.close();
        return;
      }
      resolve(request.result);
    };
    request.onerror = () => {
      clearTimeout(timeoutId);
      reject(request.error ?? new Error("Unable to open the match archive."));
    };
    request.onblocked = () => {
      abandoned = true;
      clearTimeout(timeoutId);
      reject(new Error("Detailed match storage is blocked by another game tab. Close the other tab and try again."));
    };
  });
}

const storageKey = (careerId: string, fixtureId: string) => `${careerId}:${fixtureId}`;

// IndexedDB structured-clones every simulation passed to a transaction. A
// fast-forward can complete several matches before earlier writes settle, so
// serialize archive transactions to prevent multiple full delivery graphs
// being cloned in memory at the same time.
let archiveWriteQueue: Promise<void> = Promise.resolve();

async function writeMatchSimulations(
  careerId: string,
  simulations: readonly MatchSimulationRecord[],
): Promise<void> {
  if (simulations.length === 0) return;
  const database = await openDatabase();
  if (!database) return;
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const timeoutId = setTimeout(() => {
      try {
        transaction.abort();
      } catch {
        // The transaction may have completed between the timeout and abort.
      }
      reject(new Error("Saving detailed match history timed out."));
    }, ARCHIVE_OPERATION_TIMEOUT_MS);
    simulations.forEach((simulation) => {
      const record: StoredSimulation = {
        key: storageKey(careerId, simulation.fixtureId),
        careerId,
        fixtureId: simulation.fixtureId,
        simulation,
        savedAt: Date.now(),
      };
      store.put(record);
    });
    transaction.oncomplete = () => {
      clearTimeout(timeoutId);
      resolve();
    };
    transaction.onerror = () => {
      clearTimeout(timeoutId);
      reject(transaction.error ?? new Error("Unable to save match records."));
    };
    transaction.onabort = () => {
      clearTimeout(timeoutId);
      reject(transaction.error ?? new Error("Saving match records was aborted."));
    };
  }).finally(() => database.close());
}

export function saveMatchSimulations(
  careerId: string,
  simulations: readonly MatchSimulationRecord[],
): Promise<void> {
  if (simulations.length === 0) return Promise.resolve();
  const write = archiveWriteQueue
    .catch(() => undefined)
    .then(async () => {
      try {
        await writeMatchSimulations(careerId, simulations);
      } catch (firstError) {
        // A stale connection left behind by a crashed tab commonly succeeds
        // on a fresh open. Retry once while retaining this single bounded
        // batch, rather than allowing the calendar to wait forever.
        try {
          await writeMatchSimulations(careerId, simulations);
        } catch {
          throw firstError;
        }
      }
    });
  archiveWriteQueue = write;
  return write;
}

/** Wait until every detailed simulation queued so far has reached IndexedDB. */
export function waitForPendingMatchSimulationWrites(): Promise<void> {
  return archiveWriteQueue;
}

export async function loadMatchSimulations(
  careerId: string,
  fixtureIds: readonly string[],
): Promise<Record<string, MatchSimulationRecord>> {
  if (fixtureIds.length === 0) return {};
  await archiveWriteQueue.catch(() => undefined);
  const database = await openDatabase();
  if (!database) return {};
  const records = await new Promise<Record<string, MatchSimulationRecord>>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const loaded: Record<string, MatchSimulationRecord> = {};
    let remaining = fixtureIds.length;
    fixtureIds.forEach((fixtureId) => {
      const request = store.get(storageKey(careerId, fixtureId));
      request.onsuccess = () => {
        const result = request.result as StoredSimulation | undefined;
        if (result?.simulation) loaded[fixtureId] = result.simulation;
        remaining -= 1;
        if (remaining === 0) resolve(loaded);
      };
      request.onerror = () => reject(request.error ?? new Error("Unable to load a saved match."));
    });
    transaction.onerror = () => reject(transaction.error ?? new Error("Unable to load match records."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Loading match records was aborted."));
  }).finally(() => database.close());
  return records;
}

/** Remove archived match deliveries from seasons that are no longer active. */
export async function deleteMatchSimulationsBeforeSeason(
  userTeamId: string,
  activeSeason: number,
): Promise<void> {
  const database = await openDatabase();
  if (!database) return;
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    // Use the career index so cleanup never deserializes ball-by-ball records.
    const range = IDBKeyRange.bound(`${userTeamId}:`, `${userTeamId};`, false, true);
    const cursorRequest = store.index("careerId").openKeyCursor(range);
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      const [careerUser, seasonText] = String(cursor.key).split(":");
      const season = Number(seasonText);
      if (careerUser === userTeamId && Number.isFinite(season) && season < activeSeason) {
        store.delete(cursor.primaryKey);
      }
      cursor.continue();
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Unable to clean old match records."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Cleaning old match records was aborted."));
  }).finally(() => database.close());
}

export function bowlingPhaseExpectedRuns(overs: MatchSimulationRecord["innings"][number]["oversDetail"]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const over of overs) {
    const legalBalls = over.deliveries.filter((ball) => ball.isLegal).length;
    const benchmark = over.number <= 6 ? 8.5 : over.number >= 16 ? 9.8 : 7.6;
    totals.set(over.bowlerId, (totals.get(over.bowlerId) ?? 0) + legalBalls * benchmark / 6);
  }
  return totals;
}

/**
 * Local storage retains everything required for standings, scorecards and
 * summaries. Delivery arrays live in IndexedDB because a full 70-match season
 * is larger than the browser's normal local-storage quota.
 */
export function compactMatchSimulation(
  simulation: MatchSimulationRecord,
): MatchSimulationRecord {
  const compactInnings = (innings: MatchSimulationRecord["innings"][number]) => {
    const overs = innings.oversDetail;
    const completeOvers = overs?.length && overs.every((over) => Array.isArray(over?.deliveries))
      ? overs : undefined;
    const dots = completeOvers ? countBowlingDotBalls(completeOvers) : undefined;
    const phaseExpectations = completeOvers ? bowlingPhaseExpectedRuns(completeOvers) : undefined;
    return {
      ...innings,
      bowling: dots ? innings.bowling.map((entry) => ({
        ...entry,
        dotBalls: dots.get(entry.id) ?? 0,
        phaseExpectedRuns: phaseExpectations?.get(entry.id),
      })) : innings.bowling,
      phaseRuns: completeOvers ? {
        powerplay: completeOvers.filter(over => over.number <= 6).reduce((total, over) => total + over.runs, 0),
        death: completeOvers.filter(over => over.number >= 16 && over.number <= 20).reduce((total, over) => total + over.runs, 0),
      } : innings.phaseRuns,
      bowlingHatTricks: completeOvers
        ? countBowlingHatTricks(completeOvers.flatMap((over) => over.deliveries))
        : innings.bowlingHatTricks,
      oversDetail: [],
    };
  };
  return {
    ...simulation,
    innings: [
      compactInnings(simulation.innings[0]),
      compactInnings(simulation.innings[1]),
    ],
  };
}

export function hasArchivedDeliveries(simulation: MatchSimulationRecord): boolean {
  return simulation.innings.some((innings) => innings.oversDetail.length > 0);
}

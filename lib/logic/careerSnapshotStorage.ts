import type { MatchSimulationRecord } from "./matchSimulation";
import { compactMatchSimulation } from "./matchSimulationStorage";
import { compressJsonText, decodeCompressedJson, encodeCompressedJson } from "./compressedStorage";

interface SnapshotFixture extends Record<string, unknown> {
  simulation?: MatchSimulationRecord;
}

export const legacyCareerSnapshotStorageKey = (teamId: string) => `ipl_career_${teamId}`;

export const careerSnapshotStorageKey = (saveId: string, teamId: string) =>
  `ipl_career_${saveId}_${teamId}`;

export function readCareerSnapshot(
  storage: Storage,
  saveId: string,
  teamId: string,
): { key: string; serialized: string } | null {
  const key = careerSnapshotStorageKey(saveId, teamId);
  const scoped = storage.getItem(key);
  if (scoped) return { key, serialized: scoped };

  // One-time compatibility path for careers created before saves were isolated.
  const legacyKey = legacyCareerSnapshotStorageKey(teamId);
  const legacy = storage.getItem(legacyKey);
  if (!legacy) return null;
  storage.setItem(key, legacy);
  storage.removeItem(legacyKey);
  return { key, serialized: legacy };
}

/**
 * The overview snapshot is a small active-season cache, not the canonical
 * career database. Never place derived scorecards, commentary, delivery data,
 * or legacy aliases in localStorage: those values are rebuilt from the compact
 * simulation or hydrated from the IndexedDB match archive.
 */
export function compactCareerSnapshot<T extends Record<string, any>>(state: T): T {
  const compact: Record<string, any> = { ...state };
  delete compact.startingXI;
  delete compact.teamStrategy;
  if (Array.isArray(compact.fixtures)) {
    compact.fixtures = compact.fixtures.map((fixture: SnapshotFixture) => fixture.simulation ? {
      ...fixture,
      commentary: undefined,
      scorecard: undefined,
      simulation: compactMatchSimulation(fixture.simulation),
    } : fixture);
  }
  return compact as T;
}

// The fixture archive and everyday decisions change independently. Keep a
// single atomic storage value, but only deflate sections whose contents changed.
const seasonPrefix = "season2:";
type PackedSection = { json: string; packed: string };
let lastFixtures: PackedSection | undefined;
let lastDetails: PackedSection | undefined;
function packSection(value: unknown, previous?: PackedSection): PackedSection {
  const json = JSON.stringify(value);
  return previous?.json === json ? previous : { json, packed: compressJsonText(json) };
}

export function serializeCareerSnapshot(state: Record<string, any>, alreadyCompact = false): string {
  const compact = alreadyCompact ? state : compactCareerSnapshot(state);
  if (!Array.isArray(compact.fixtures)) return encodeCompressedJson(compact);
  const { fixtures, ...details } = compact;
  lastFixtures = packSection(fixtures, lastFixtures);
  lastDetails = packSection(details, lastDetails);
  return seasonPrefix + lastFixtures.packed + "|" + lastDetails.packed;
}

export function parseCareerSnapshot(serialized: string): Record<string, any> {
  if (serialized.startsWith(seasonPrefix)) {
    const delimiter = serialized.indexOf("|");
    if (delimiter < 0) throw new Error("Incomplete season snapshot.");
    return { ...decodeCompressedJson(serialized.slice(delimiter + 1)), fixtures: decodeCompressedJson(serialized.slice(seasonPrefix.length, delimiter)) };
  }
  return decodeCompressedJson(serialized);
}

export function writeCareerSnapshot(storage: Storage, key: string, state: Record<string, any>): string {
  const serialized = serializeCareerSnapshot(state);
  storage.setItem(key, serialized);
  return serialized;
}

/** Leave only manager preferences in the snapshot while the auction is open. */
export function retainCareerMatchSetup(storage: Storage, saveId: string, teamId: string, shortlist?: string[]) {
  const saved = readCareerSnapshot(storage, saveId, teamId);
  if (!saved) return;
  const previous = parseCareerSnapshot(saved.serialized);
  const keys = [
    "season", "shortlist", "battingFirstXI", "bowlingFirstXI", "battingFirstImpactSubs", "bowlingFirstImpactSubs",
    "battingFirstImpactPlayerId", "battingFirstOutgoingPlayerId", "battingFirstImpactBattingPosition",
    "bowlingFirstImpactPlayerId", "bowlingFirstOutgoingPlayerId", "bowlingFirstImpactBattingPosition",
    "teamTactics", "teamLeadership",
  ];
  const carry = Object.fromEntries(keys.map(key => [key, previous[key]]));
  carry.season ??= Number(String(previous.fixtures?.[0]?.date ?? "").slice(0, 4)) || undefined;
  carry.shortlist = shortlist ?? carry.shortlist;
  carry.battingFirstXI ??= previous.startingXI;
  carry.bowlingFirstXI ??= previous.startingXI;
  carry.teamTactics ??= previous.teamStrategy ? { preset: previous.teamStrategy } : undefined;
  writeCareerSnapshot(storage, saved.key, carry);
}

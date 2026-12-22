import assert from "node:assert/strict";
import type { Player } from "../lib/types";
import { repairCareerLineups, repairCareerTactics } from "../lib/logic/careerMatchSetup";
import { careerSnapshotStorageKey, parseCareerSnapshot, retainCareerMatchSetup, writeCareerSnapshot } from "../lib/logic/careerSnapshotStorage";
import { restoreTeamLeadershipContinuity } from "../lib/logic/captaincy";
import { emptyTacticalMatchPlan } from "../lib/logic/tacticalMatchPlan";
import { createTeamTactics } from "../lib/logic/teamTactics";

const squad = Array.from({ length: 18 }, (_, index) => ({
  id: String(index),
  nationality: index >= 2 && index <= 5 ? "Overseas" : "Indian",
  role: index === 0 || index === 16 ? "WK-Batsman" : index >= 6 && index <= 10 || index === 17 ? "Pace Bowler" : "Batsman",
  currentBatting: 83 - index,
  currentBowling: 78,
} as Player));
const players = Object.fromEntries(squad.map(player => [player.id, player]));
const xi = squad.slice(0, 11).map(player => player.id);
const bench = ["11", "12", "13", "14", "15"];
const plan = {
  battingFirstXI: xi, bowlingFirstXI: [...xi].reverse(),
  battingFirstImpactSubs: bench, bowlingFirstImpactSubs: bench,
  battingFirstImpactPlayerId: "11", battingFirstOutgoingPlayerId: "1", battingFirstImpactBattingPosition: null,
  bowlingFirstImpactPlayerId: "12", bowlingFirstOutgoingPlayerId: "8", bowlingFirstImpactBattingPosition: 3,
};
const leadership = { captainId: "0", viceCaptainId: "1" };
assert.deepEqual(repairCareerLineups(plan, squad, players, leadership), plan);
const remaining = squad.filter(player => player.id !== "0" && player.id !== "13");
const repaired = repairCareerLineups(plan, remaining, players, leadership);
assert.deepEqual(repaired.battingFirstXI, ["16", ...xi.slice(1)]);
assert.deepEqual(repaired.bowlingFirstXI, [...xi.slice(1)].reverse().concat("16"));
assert.deepEqual(repaired.battingFirstImpactSubs, ["11", "12", "17", "14", "15"]);
assert.equal(repaired.bowlingFirstImpactPlayerId, "12");
assert.equal(repaired.bowlingFirstOutgoingPlayerId, "8");
const leaders = restoreTeamLeadershipContinuity(leadership, remaining, {});
assert.equal(leaders.captainId, null);
assert.equal(leaders.viceCaptainId, "1");

const battingFirst = emptyTacticalMatchPlan();
battingFirst.overs[0] = { playerId: "0", mode: "fixed" };
battingFirst.overs[1] = { playerId: "9", mode: "preferred" };
battingFirst.battingCoverage = { "0": { powerplay: "attack" }, "1": { death: "attack" } };
const tactics = { ...createTeamTactics("Bowling Dominant"), matchPlans: { battingFirst } };
const nextTactics = repairCareerTactics(tactics, undefined, remaining, players);
assert.equal(nextTactics.preset, "Bowling Dominant");
assert.equal(nextTactics.matchPlans?.battingFirst?.overs[0], null);
assert.deepEqual(nextTactics.matchPlans?.battingFirst?.overs[1], battingFirst.overs[1]);
assert.deepEqual(nextTactics.matchPlans?.battingFirst?.battingCoverage, { "1": { death: "attack" } });

const data = new Map<string, string>();
const storage = {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => data.set(key, value),
  removeItem: (key: string) => data.delete(key),
} as unknown as Storage;
const key = careerSnapshotStorageKey("test", "GT");
writeCareerSnapshot(storage, key, { ...plan, season: 2030, teamTactics: tactics, teamLeadership: leadership,
  shortlist: ["8", "13"], playerStats: { "8": { wickets: 20 } }, fixtures: [] });
retainCareerMatchSetup(storage, "test", "GT");
const restored = parseCareerSnapshot(storage.getItem(key)!);
assert.deepEqual(restored, { ...plan, season: 2030, shortlist: ["8", "13"], teamTactics: tactics, teamLeadership: leadership });
retainCareerMatchSetup(storage, "test", "GT");
assert.deepEqual(parseCareerSnapshot(storage.getItem(key)!), restored);
retainCareerMatchSetup(storage, "test", "GT", []);
assert.deepEqual(parseCareerSnapshot(storage.getItem(key)!).shortlist, []);
console.log("Career setup verified for unchanged and changed squads, leadership, tactics, and rollover storage.");

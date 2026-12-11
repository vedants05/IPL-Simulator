import { deepStrictEqual } from "node:assert";
import { performance } from "node:perf_hooks";
import type { Player } from "../lib/types";
import { createSmatSeason, ensureSmatFixtureScorecard, reconcileSmatCareer, SMAT_TEAMS, type SmatCareerState } from "../lib/logic/smat";
import { simulateSmatInnings, smatMatchRandom } from "../lib/logic/smatInnings";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const retentionDate = "2027-11-15";
const initial: SmatCareerState = {
  version: 1,
  activeSeason: createSmatSeason(2027, retentionDate, {}),
  history: [],
  playerCareerStats: {},
};
const started = performance.now();
const completed = reconcileSmatCareer(initial, 2027, retentionDate, retentionDate, {});
const elapsed = performance.now() - started;
const active = completed.activeSeason!;

const testSquad = Object.values(initial.activeSeason!.squads)[0].map(entry => ({ ...entry, fullPlayerId: entry.id, batting: 70, bowling: 70 }));
const testBowlers = testSquad.slice(0, 6);
function sampleSmatInnings(battingAggression: number, bowlingEconomyControl: number) {
  const players = Object.fromEntries(testSquad.map(entry =>
    [entry.id, { battingAggression, bowlingEconomyControl } as Player]));
  let runs = 0;
  let sixes = 0;
  for (let seed = 1; seed <= 240; seed++) {
    const innings = simulateSmatInnings(testSquad, testBowlers, smatMatchRandom(seed), 0, { players });
    runs += innings.runs;
    sixes += innings.card.batting.reduce((total, entry) => total + (entry.sixes ?? 0), 0);
  }
  return { runs, sixes };
}
assert(sampleSmatInnings(90, 50).sixes > sampleSmatInnings(10, 50).sixes, "Batting aggression should raise six-hitting");
assert(sampleSmatInnings(50, 90).runs < sampleSmatInnings(50, 10).runs, "Economy control should reduce runs with the same bowling ability");

assert(SMAT_TEAMS.length === 38, "SMAT must contain 38 teams");
assert(Object.values(active.squads).flat().every((player) => !/ Player \d+$/.test(player.name)), "Generated players must have proper names");
assert(active.startsOn === "2027-10-21" && active.endsOn === "2027-11-12", "SMAT dates must follow the retention-relative schedule");
assert(active.fixtures.length === 141, `Expected 141 matches, received ${active.fixtures.length}`);
assert(active.fixtures.every((match) => match.played), "Every due match must be simulated during a calendar skip");
assert(active.fixtures.every((match) => match.scorecard?.inningsA.batting.length === 11 && match.scorecard.inningsB.batting.length === 11), "Every played match must retain an aggregate scorecard");
assert(Object.values(active.tables).filter((table) => table.length > 0).map((table) => table.length).join(",") === "8,8,8,8,6,4,4", "Group structure is incorrect");
assert(completed.history.length === 1, "Completed season must create one archive");
assert(JSON.stringify(completed.history[0]).length < 15_000, "Compact archive exceeded 15 KB");
assert(elapsed < 500, `Full season simulation exceeded 500ms (${elapsed.toFixed(1)}ms)`);

let fifties = 0;
let didNotBat = 0;
let successfulChases = 0;
for (const match of active.fixtures) {
  const a = match.scoreA!;
  const b = match.scoreB!;
  const card = match.scorecard!;
  for (const [innings, score] of [[card.inningsA, a], [card.inningsB, b]] as const) {
    assert(innings.balls !== undefined && innings.balls <= 120, "An innings must respect the legal-ball limit");
    assert(innings.batting.reduce((sum, row) => sum + row.runs, innings.extras ?? 0) === score.runs, "Batting and extras must add up");
    assert(innings.batting.reduce((sum, row) => sum + row.balls, 0) === innings.balls, "Batting balls must add up");
    assert(innings.bowling.reduce((sum, row) => sum + row.runs, 0) === score.runs, "Bowling runs must add up");
    assert(innings.bowling.reduce((sum, row) => sum + row.balls, 0) === innings.balls, "Bowling balls must add up");
    assert(innings.batting.filter((row) => row.dismissed).length === score.wickets, "Dismissals must match the score");
    assert(innings.bowling.reduce((sum, row) => sum + row.wickets, 0) <= score.wickets, "Run-outs must not count as bowler wickets");
    assert(innings.bowling.every((row) => row.balls <= 24 && (row.maidens ?? 0) <= Math.floor(row.balls / 6)), "Bowling quotas must hold");
    assert(innings.batting.every((row) => (row.fours ?? 0) * 4 + (row.sixes ?? 0) * 6 <= row.runs), "Boundaries must be included in batting totals");
    assert(innings.batting.slice(innings.battersUsed).every((row) => !row.balls && !row.runs && !row.dismissed), "Unused batters must have no batting stats");
    fifties += innings.batting.filter((row) => row.runs >= 50).length;
    didNotBat += 11 - innings.battersUsed!;
  }
  const aFirst = match.battingFirst === match.teamA;
  const first = aFirst ? a : b;
  const chase = aFirst ? b : a;
  const chaseCard = aFirst ? card.inningsB : card.inningsA;
  assert(Boolean(match.wonInSuperOver) === (a.runs === b.runs), "Level scores must be decided by a Super Over");
  if (chase.runs > first.runs) {
    successfulChases++;
    assert(chase.runs <= first.runs + 6 && chase.wickets < 10, "A successful chase must stop on the winning delivery");
  } else {
    assert(chaseCard.balls === 120 || chase.wickets === 10, "An unsuccessful chase must finish its innings");
  }
}
assert(fifties > 40 && didNotBat > 200 && successfulChases > 25, "The tournament must produce innings with varied contributions");

let daily = initial;
for (let day = 21; day <= 46; day++) {
  const date = day <= 31 ? `2027-10-${day}` : `2027-11-${String(day - 31).padStart(2, "0")}`;
  daily = reconcileSmatCareer(daily, 2027, retentionDate, date, {});
}
const byFixtureId = (career: SmatCareerState) => ({
  ...career,
  activeSeason: {
    ...career.activeSeason!,
    fixtures: [...career.activeSeason!.fixtures].sort((a, b) => a.id.localeCompare(b.id)),
  },
});
deepStrictEqual(byFixtureId(daily), byFixtureId(completed), "Daily simulation and skipping must produce the same results");
const savedWithoutCard = { ...active.fixtures[0], scorecard: undefined, scoreA: { runs: 1000, wickets: 0 } };
assert(ensureSmatFixtureScorecard(savedWithoutCard, active.squads, 2027) === savedWithoutCard,
  "An unmatched legacy scorecard must not replace a completed result");

const repeated = reconcileSmatCareer(completed, 2027, retentionDate, retentionDate, {});
assert(repeated.history.length === 1, "Reconciliation duplicated a completed archive");
assert(JSON.stringify(repeated.playerCareerStats) === JSON.stringify(completed.playerCareerStats), "Reconciliation duplicated player career totals");
assert(JSON.stringify(repeated.activeSeason?.squads) === JSON.stringify(active.squads), "Reconciliation must not reduce generated squad ratings");

const damaged = structuredClone(completed);
const damagedPlayer = damaged.activeSeason!.squads.RAILWAYS.find(player => player.role === "All-Rounder")!;
damagedPlayer.batting = -489;
damagedPlayer.bowling = -489;
const repaired = reconcileSmatCareer(damaged, 2027, retentionDate, retentionDate, {});
assert(JSON.stringify(repaired.activeSeason?.squads.RAILWAYS) === JSON.stringify(active.squads.RAILWAYS), "Existing Railways ratings should be restored from their original seed");
assert(JSON.stringify(repaired.activeSeason?.fixtures) === JSON.stringify(active.fixtures), "Rating repair must preserve completed scorecards");

const next = reconcileSmatCareer(completed, 2028, "2028-11-10", "2028-10-01", {});
const prior = completed.history[0];
const nextPlateIds = new Set(next.activeSeason!.fixtures.filter((match) => match.stage === "plate-group").flatMap((match) => [match.teamA, match.teamB]));
prior.promoted.forEach((id) => assert(!nextPlateIds.has(id), `${id} was promoted but remained in Plate`));
prior.relegated.forEach((id) => assert(nextPlateIds.has(id), `${id} was relegated but did not enter Plate`));

console.log(`SMAT lifecycle passed: 38 teams, 141 matches, ${elapsed.toFixed(1)}ms, ${JSON.stringify(completed.history[0]).length} byte archive.`);

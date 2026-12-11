import assert from "node:assert/strict";
import { applyMinorRecordBaselineUpdates, createMinorRecordArchive, MINOR_RECORDS } from "../lib/data/minorRecords";
import { reconcileCumulativeMinorRecords, recoverArchivedAgeSeasonMinorRecords, recoverArchivedMinorRecordRankings, trackMinorRecordsOnMatchComplete, updateAgeSeasonMinorRecords, updateAllTimeBattingSeasonRecords } from "../lib/logic/minorRecordTracker";
import { recoverMinorRecordArchive, mergeMinorRecordArchives } from "../lib/logic/minorRecordArchive";
import { countBowlingHatTricks } from "../lib/logic/bowlingHatTricks";

const players = {
  batter: { id: "batter", name: "Test Batter", age: 22, nationality: "Indian", role: "Batsman", isCapped: false, isWicketkeeper: false, currentTeamId: "MI", bowlingStyle: null, iplStats: { matches: 0 } },
  bowler: { id: "bowler", name: "Test Bowler", age: 24, nationality: "Overseas", role: "Pace Bowler", isCapped: true, isWicketkeeper: false, currentTeamId: "KKR", bowlingStyle: "Right-arm Fast", iplStats: { matches: 0 } },
  keeper: { id: "keeper", name: "Test Keeper", age: 25, nationality: "Indian", role: "WK-Batsman", isCapped: true, isWicketkeeper: true, currentTeamId: "KKR", bowlingStyle: null, iplStats: { matches: 0 } },
} as any;

const deliveries = Array.from({ length: 18 }, (_, index) => ({
  strikerId: "batter", strikerName: "Test Batter", bowlerId: "bowler", bowlerName: "Test Bowler",
  overNumber: Math.floor(index / 6) + 1, runsOffBat: index < 13 ? 4 : 0, totalRuns: index < 13 ? 4 : 0, isLegal: true,
  ...(index < 6 ? { wicket: { playerId: `out-${index}`, kind: "caught", bowlerCredited: true, fielderId: "keeper", fielderName: "Test Keeper" } } : {}),
}));
const match = {
  id: "record-test", teamA: "MI", teamB: "KKR", played: true, winner: "MI", date: "2030-05-01", stage: "final" as const,
  scoreA: { runs: 250, wickets: 5, overs: 20 }, scoreB: { runs: 100, wickets: 10, overs: 18 },
  scorecard: {
    inningsA: { batting: [{ id: "batter", name: "Test Batter", battingPosition: 11, runs: 104, balls: 18, fours: 13, sixes: 0, dismissal: "not out" }], bowling: [{ id: "bowler", name: "Test Bowler", wickets: 40, runsConceded: 80, overs: 4, maidens: 0 }], extras: 0 },
    inningsB: { batting: [], bowling: [], extras: 0 },
  },
  simulation: {
    battingFirstTeamId: "MI", winnerId: "MI", playerOfTheMatchId: "batter", playerOfTheMatchName: "Test Batter",
    lineups: { MI: { captainId: "batter", startingXI: ["batter"], finalXI: ["batter"] } },
    innings: [{ battingTeamId: "MI", partnerships: [{ wicket: 10, runs: 240, batterIds: ["batter", "tail"], batterNames: ["Test Batter", "Tail"], }], oversDetail: [{ number: 1, bowlerId: "bowler", bowlerName: "Test Bowler", runs: 52, deliveries }] }, { battingTeamId: "KKR", partnerships: [], oversDetail: [] }],
  },
};

const live = trackMinorRecordsOnMatchComplete(match, MINOR_RECORDS, { MI: { shortName: "MI" }, KKR: { shortName: "KKR" } }, 2030, {
  batter: { id: "batter", name: "Test Batter", teamId: "MI", runs: 1000, balls: 400, matches: 1, battingInnings: 1, wickets: 0, catches: 0, stumpings: 0, maidens: 0 },
  bowler: { id: "bowler", name: "Test Bowler", teamId: "KKR", runs: 0, balls: 0, matches: 1, wickets: 40, catches: 0, stumpings: 0, maidens: 7 },
}, { players, fixtures: [match] });

const value = (id: string) => live.updatedRecords.find((record) => record.id === id)?.value;
assert.equal(value("fastest-fifty-ipl"), "13 balls");
assert.equal(value("lowest-team-score-final"), "100/10");
assert.equal(value("fastest-900-balls"), "383 balls");
assert.equal(value("highest-score-final"), "117*"); // baseline remains intact
assert.equal(value("most-runs-conceded-spell"), "80 runs");
assert.equal(value("most-dismissals-keeper-innings"), "6 dismissals");
assert.equal(value("highest-partnership-pos-11"), "240");
assert.equal(value("most-boundaries-innings"), "30 boundaries"); // baseline intact because 13 < 30
assert.equal(value("most-wickets-in-over"), "6 wickets");

const cumulative = reconcileCumulativeMinorRecords(live.updatedRecords, [match], {
  batter: { id: "batter", name: "Test Batter", teamId: "MI", runs: 1000, balls: 400, matches: 1, battingInnings: 1, wickets: 0, catches: 20, stumpings: 0, maidens: 0 },
  bowler: { id: "bowler", name: "Test Bowler", teamId: "KKR", runs: 0, balls: 0, matches: 1, wickets: 40, catches: 0, stumpings: 0, maidens: 7 },
}, players, { MI: { shortName: "MI" }, KKR: { shortName: "KKR" } }, 2030, [{ playerId: "batter", teamId: "MI", price: 3000 }]);

const cumulativeValue = (id: string) => cumulative.find((record) => record.id === id)?.value;
assert.equal(cumulativeValue("season-most-runs-pos-11"), "104 runs");
assert.equal(cumulativeValue("runs-by-age-22"), "1000 runs");
assert.equal(cumulativeValue("fastest-32-wickets"), "1 matches");
assert.equal(cumulativeValue("most-expensive-auction-buy"), "₹30.00 Crore");

assert.equal(cumulativeValue("highest-percentage-team-runs"), "41.6%");
assert.match(cumulative.find((record) => record.id === "highest-percentage-team-runs")?.notes ?? "", /Scored 104 of MI's 250 runs in 2030/);

const inflatedPercentage = MINOR_RECORDS.map((record) => record.id === "highest-percentage-team-runs"
  ? { ...record, value: "500.0%", holder: "Invalid Leader", lastBrokenOn: "2030", breakSequence: 1 }
  : record);
const repairedPercentage = reconcileCumulativeMinorRecords(inflatedPercentage, [match], {}, players, { MI: { shortName: "MI" }, KKR: { shortName: "KKR" } }, 2030)
  .find((record) => record.id === "highest-percentage-team-runs");
assert.equal(repairedPercentage?.value, "41.6%");
assert.equal(repairedPercentage?.holder, "Test Batter");

const unfinishedSeasonPercentage = reconcileCumulativeMinorRecords(MINOR_RECORDS, [{ ...match, stage: undefined }], {}, players,
  { MI: { shortName: "MI" }, KKR: { shortName: "KKR" } }, 2030)
  .find((record) => record.id === "highest-percentage-team-runs");
assert.equal(unfinishedSeasonPercentage?.value, "31.2%");

// Verify 1,000-run and 40-wicket season dynamic promotion into all-time leaderboards
const seasonStats = {
  batter: { id: "batter", name: "Test Batter", teamId: "MI", runs: 1000, balls: 400, matches: 14, battingInnings: 14, wickets: 0, catches: 5, stumpings: 0, maidens: 0 },
  bowler: { id: "bowler", name: "Test Bowler", teamId: "KKR", runs: 20, balls: 15, matches: 14, wickets: 40, catches: 3, stumpings: 0, maidens: 7 },
};
const promoted = updateAllTimeBattingSeasonRecords(cumulative, seasonStats, { MI: { shortName: "MI" }, KKR: { shortName: "KKR" } }, 2030);

const runRank1 = promoted.find((r) => r.id === "all-time-season-runs-1");
assert.equal(runRank1?.value, "1000 runs");
assert.equal(runRank1?.holder, "Test Batter");
assert.equal(runRank1?.season, "2030");

const runRank2 = promoted.find((r) => r.id === "all-time-season-runs-2");
assert.equal(runRank2?.value, "973 runs");
assert.equal(runRank2?.holder, "Virat Kohli");
assert.equal(runRank2?.season, "2016");

const wktRank1 = promoted.find((r) => r.id === "all-time-season-wickets-1");
assert.equal(wktRank1?.value, "40 wickets");
assert.equal(wktRank1?.holder, "Test Bowler");
assert.equal(wktRank1?.season, "2030");

const wktRank2 = promoted.find((r) => r.id === "all-time-season-wickets-2");
assert.equal(wktRank2?.value, "32 wickets");
assert.equal(wktRank2?.holder, "Dwayne Bravo");
assert.equal(wktRank2?.season, "2013");

// Leaderboard movement below first place is not a record break.
const careerSixes = MINOR_RECORDS.filter((record) => record.id.startsWith("career-sixes-"));
const reshuffledCareerSixes = reconcileCumulativeMinorRecords(careerSixes, [], {}, {
  dhoni: { name: "MS Dhoni", isWicketkeeper: true, iplStats: { sixes: 318, matches: 265 } },
} as any, {}, 2030);
assert.equal(reshuffledCareerSixes.find((record) => record.id === "career-sixes-3")?.holder, "MS Dhoni");
assert.equal(reshuffledCareerSixes.find((record) => record.id === "career-sixes-3")?.lastBrokenOn, undefined);
assert.equal(reshuffledCareerSixes.find((record) => record.id === "career-sixes-4")?.lastBrokenOn, undefined);

// The existing number-one holder raising their benchmark is an extension.
const extendedCareerSixes = reconcileCumulativeMinorRecords(careerSixes, [], {}, {
  gayle: { name: "Chris Gayle", isWicketkeeper: false, iplStats: { sixes: 360, matches: 142 } },
} as any, {}, 2030);
const extendedSixesRecord = extendedCareerSixes.find((record) => record.id === "career-sixes-1");
assert.equal(extendedSixesRecord?.holder, "Chris Gayle");
assert.equal(extendedSixesRecord?.lastExtendedOn, "2030");
assert.equal(extendedSixesRecord?.lastBrokenOn, undefined);

// A new number-one holder is a genuine record break with the prior benchmark retained.
const brokenCareerSixes = reconcileCumulativeMinorRecords(careerSixes, [], {}, {
  challenger: { name: "New Sixes Leader", isWicketkeeper: false, iplStats: { sixes: 400, matches: 120 } },
} as any, {}, 2030);
const brokenSixesRecord = brokenCareerSixes.find((record) => record.id === "career-sixes-1");
assert.equal(brokenSixesRecord?.holder, "New Sixes Leader");
assert.equal(brokenSixesRecord?.lastBrokenOn, "2030");
assert.equal(brokenSixesRecord?.previousHolder, "Chris Gayle");
assert.equal(brokenSixesRecord?.previousValue, "359 sixes");
assert.deepEqual(brokenSixesRecord?.breakHistory?.map((event) => [event.previousValue, event.value]), [["359 sixes", "400 sixes"]]);

// A second holder change is another break; the first event remains in the timeline.
const brokenAgain = reconcileCumulativeMinorRecords(brokenCareerSixes, [], {}, {
  challenger: { name: "New Sixes Leader", isWicketkeeper: false, iplStats: { sixes: 410, matches: 121 } },
  successor: { name: "Next Sixes Leader", isWicketkeeper: false, iplStats: { sixes: 425, matches: 122 } },
} as any, {}, 2031);
const twiceBrokenRecord = brokenAgain.find((record) => record.id === "career-sixes-1");
assert.deepEqual(twiceBrokenRecord?.breakHistory?.map((event) => [event.on, event.holder, event.value]), [
  ["2030", "New Sixes Leader", "400 sixes"],
  ["2031", "Next Sixes Leader", "425 sixes"],
]);
assert.equal(brokenAgain.find((record) => record.id === "career-sixes-2")?.lastBrokenOn, undefined);

const extendedAfterBreak = reconcileCumulativeMinorRecords(brokenCareerSixes, [], {}, {
  challenger: { name: "New Sixes Leader", isWicketkeeper: false, iplStats: { sixes: 410, matches: 121 } },
} as any, {}, 2031);
const laterExtension = extendedAfterBreak.find((record) => record.id === "career-sixes-1");
assert.equal(laterExtension?.lastBrokenOn, "2030");
assert.equal(laterExtension?.lastExtendedOn, "2031");
assert.equal(laterExtension?.breakHistory?.[0].value, "400 sixes");

const seasonLine = (runs: number, wickets: number) => ({
  star: { id: "star", name: "Career Record Holder", teamId: "MI", runs, wickets },
});
const restoredRankings = recoverArchivedMinorRecordRankings([
  { season: 2031, playerStats: seasonLine(1100, 42) },
  { season: 2030, playerStats: seasonLine(1000, 37) },
], {});
const checkpoint = JSON.parse(JSON.stringify(createMinorRecordArchive(2031, restoredRankings)));
const loadedRankings = applyMinorRecordBaselineUpdates(checkpoint.records);
assert.deepEqual(
  loadedRankings.find(record => record.id === "all-time-season-runs-1")?.breakHistory?.map(event => event.on),
  ["2030", "2031"],
  "a new season record by the same player retains both record breaks after a save round trip",
);
assert.equal(loadedRankings.find(record => record.id === "all-time-season-wickets-1")?.value, "42 wickets");
assert.equal(
  loadedRankings.find(record => record.id === "all-time-season-wickets-3")?.holder,
  restoredRankings.find(record => record.id === "all-time-season-wickets-3")?.holder,
  "displaced historical leaderboard entries survive compact storage",
);
const weakerSeason = updateAllTimeBattingSeasonRecords(loadedRankings, seasonLine(480, 20), {}, 2032);
assert.equal(weakerSeason.find(record => record.id === "all-time-season-runs-1")?.season, "2031");
assert.equal(weakerSeason.find(record => record.id === "all-time-season-runs-1")?.value, "1100 runs");
const matchCheckpoint = createMinorRecordArchive(2030, live.updatedRecords);
assert.ok(applyMinorRecordBaselineUpdates(matchCheckpoint.records).some(record =>
  record.lastBrokenOn?.startsWith("2030") && !record.id.startsWith("all-time-season-")), "match records carry forward alongside season rankings");

const ageRecords = recoverArchivedAgeSeasonMinorRecords(loadedRankings, [
  { season: 2031, playerStats: {
    retired: { name: "Retired Bowler", teamId: "MI", runs: 70, wickets: 33 },
    prospect: { name: "Young Batter", teamId: "KKR", runs: 820, ageAtSeasonStart: 19 },
    unknown: { name: "Unknown Age", teamId: "MI", runs: 1500, wickets: 60 },
  } },
  { season: 2030, playerStats: { star: { ...seasonLine(1000, 37).star } } },
], {}, {
  star: { age: 29, season: 2035 },
  retired: { age: 41, season: 2033 },
  prospect: { age: 35, season: 2035 },
});
assert.equal(ageRecords.find(record => record.id === "runs-by-age-24")?.holder, "Career Record Holder");
assert.equal(ageRecords.find(record => record.id === "wickets-by-age-39")?.holder, "Retired Bowler");
assert.equal(ageRecords.find(record => record.id === "runs-by-age-20")?.holder, "Young Batter");
assert.ok(!ageRecords.some(record => record.holder === "Unknown Age"));
const reloadedAges = applyMinorRecordBaselineUpdates(createMinorRecordArchive(2031, ageRecords).records);
const laterAges = updateAgeSeasonMinorRecords(reloadedAges, seasonLine(1050, 39), {}, 2032, () => 24);
assert.deepEqual(laterAges.find(record => record.id === "runs-by-age-24")?.breakHistory?.map(event => event.on), ["2030", "2032"]);
assert.equal(laterAges.find(record => record.id === "wickets-by-age-24")?.value, "39 wickets");
assert.equal(laterAges.find(record => record.id === "wickets-by-age-39")?.season, "2031");

console.log("Comprehensive minor-record evaluator verification passed.");

const backfillTeams = { MI: { shortName: "MI" }, KKR: { shortName: "KKR" } };
const retired = {
  veteran: {
    id: "veteran", name: "Retired Record Holder", retirementSeason: 2033, retirementAge: 39,
    nationality: "Indian", role: "All-Rounder", finalRating: 80, iplHistory: [],
    isCapped: true, internationalDebutSeason: 2025,
    iplStats: { matches: 40, bowlingInnings: 20, fifties: 12, hundreds: 2, sixes: 100 },
  },
} as any;
const oldFixture = {
  id: "old-league", teamA: "MI", teamB: "KKR", battingFirstTeamId: "KKR", played: true,
  scoreA: { runs: 288, wickets: 3, overs: 19.5 }, scoreB: { runs: 287, wickets: 6, overs: 20 },
  winner: "MI", date: "2031-05-01", archivedResultText: "Mumbai Indians won by 7 wickets",
};
const recovered = recoverMinorRecordArchive([
  {
    season: 2031, fixtures: [], timelineFixtures: [oldFixture],
    playerStats: { veteran: { name: "Retired Record Holder", teamId: "MI", runs: 812, wickets: 28, dotBalls: 225 } },
    playerMatchLogs: { veteran: [{ id: oldFixture.id, opponentId: "KKR", batting: "151 (65)", bowling: "1/15 (4)" }] },
  },
  {
    season: 2032, fixtures: [], timelineFixtures: [{ ...oldFixture, date: "2032-05-01", scoreA: { runs: 265, wickets: 5, overs: 20 } }],
    playerStats: {},
  },
], backfillTeams, {}, retired, 2035);
const recoveredRecord = (id: string) => recovered.find((record) => record.id === id);
assert.equal(recoveredRecord("highest-score-mi")?.value, "288/3");
assert.equal(recoveredRecord("highest-score-mi")?.season, "2031");
assert.equal(recoveredRecord("highest-score-chase")?.value, "151");
assert.equal(recoveredRecord("fastest-century-ipl")?.source, "IPL records");
assert.equal(recoveredRecord("highest-score-pos-1")?.source, "IPL records");
assert.equal(recoveredRecord("runs-by-age-37")?.holder, "Retired Record Holder");
assert.equal(recoveredRecord("wickets-by-age-37")?.value, "28 wickets");
assert.equal(recoveredRecord("season-most-dot-balls")?.value, "225 dot balls");
const saved = createMinorRecordArchive(2032, mergeMinorRecordArchives(MINOR_RECORDS, recovered));
assert.equal(saved.backfillVersion, 2);
assert.equal(applyMinorRecordBaselineUpdates(saved.records).find((row) => row.id === "highest-score-mi")?.value, "288/3");
assert.deepEqual(mergeMinorRecordArchives(saved.records, recovered), applyMinorRecordBaselineUpdates(saved.records));

const tieFixture = {
  ...oldFixture, id: "one-run", date: "2033-05-01", battingFirstTeamId: "MI", archivedResultText: "Mumbai Indians won by 1 run",
  scoreA: { runs: 185, wickets: 5, overs: 20 }, scoreB: { runs: 184, wickets: 6, overs: 20 },
};
const tie = recoverMinorRecordArchive([{ season: 2033, fixtures: [tieFixture], playerStats: {} }], backfillTeams, {}, {}, 2034);
const ties = mergeMinorRecordArchives(MINOR_RECORDS, tie).find(({ id }) => id === "narrowest-victory-runs")?.breakHistory;
assert.equal(ties?.[0].holder, "MI vs KKR");
assert.equal(ties?.[0].matched, true);

const wicket = { bowlerId: "quick", isLegal: true, wicket: { bowlerCredited: true } };
assert.deepEqual(countBowlingHatTricks([wicket, { bowlerId: "other", isLegal: true }, wicket, wicket]), { quick: 1 });
assert.deepEqual(countBowlingHatTricks([wicket, { bowlerId: "quick", isLegal: true }, wicket, wicket]), {});
console.log("Legacy archive, retired age records, tie persistence and hat-trick checks passed.");

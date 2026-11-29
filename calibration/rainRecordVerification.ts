import assert from "node:assert/strict";
import { MINOR_RECORDS } from "../lib/data/minorRecords";
import { trackMinorRecordsOnMatchComplete, reconcileRainAffectedMinorRecords, reconcileCumulativeMinorRecords } from "../lib/logic/minorRecordTracker";
import { computeDynamicLeagueRecords } from "../lib/logic/leagueRecordTracker";
const teams = { A: { shortName: "A", name: "Team A" }, B: { shortName: "B", name: "Team B" } };
const fixture = (weather?: any) => ({ id: "chase", played: true, date: "2031-04-01", teamA: "A", teamB: "B", winner: "B",
  scoreA: { runs: 30, wickets: 10, overs: 4 }, scoreB: { runs: 31, wickets: 0, overs: 4 },
  scorecard: { inningsA: { batting: [], bowling: [], extras: 0 }, inningsB: { batting: [], bowling: [], extras: 0 } },
  simulation: { battingFirstTeamId: "A", innings: [], conditions: { weather } } });
const clear = { kind: "clear", rainDelayMinutes: 0, firstInningsOvers: 20, secondInningsOvers: 20 };
const run = (match: Parameters<typeof trackMinorRecordsOnMatchComplete>[0]) => trackMinorRecordsOnMatchComplete(match, MINOR_RECORDS, teams, 2031);
const value = (result: ReturnType<typeof run>, id: string) => result.updatedRecords.find(record => record.id === id)!.value;
assert.equal(value(run(fixture(clear)), "largest-victory-balls"), "96 balls", "An early all-out and quick chase in a full match remain eligible");
assert.equal(value(run(fixture({ ...clear, originalTarget: 31, revisedTarget: 31, dlsApplied: false })), "largest-victory-balls"), "96 balls", "The engine stores unchanged targets for clear matches too");
assert.equal(value(run(fixture()), "largest-victory-balls"), "96 balls", "Legacy full matches remain eligible without weather metadata");
const rainScenarios = [
  { ...clear, kind: "delayed-start", firstInningsOvers: 5, secondInningsOvers: 5 },
  { ...clear, kind: "innings-break-rain", secondInningsOvers: 5, dlsApplied: true, revisedTarget: 31 },
  { ...clear, kind: "multiple-showers", firstInningsOvers: 10, secondInningsOvers: 5 },
  { ...clear, secondInningsOvers: 5 },
  { ...clear, rainDelayMinutes: 20 },
  { ...clear, dlsApplied: true },
  { ...clear, originalTarget: 61, revisedTarget: 31 },
];
for (const weather of rainScenarios) {
  const result = run(fixture(weather));
  assert.equal(value(result, "largest-victory-balls"), "62 balls");
  assert.ok(!result.brokenRecordNotices.some(notice => notice.includes("Largest victory in a chase")));
}
const defending = { ...fixture(rainScenarios[1]), winner: "A", scoreA: { runs: 300, wickets: 5, overs: 20 }, scoreB: { runs: 40, wickets: 10, overs: 4 } };
assert.equal(value(run(defending), "largest-victory-runs"), "146 runs", "Do not subtract original innings totals to calculate a DLS margin");
assert.equal(value(run({ ...defending, scoreA: { runs: 25, wickets: 10, overs: 4 }, scoreB: { runs: 20, wickets: 10, overs: 4 } }), "lowest-score-defended"), "116/9");
const league = computeDynamicLeagueRecords([fixture(rainScenarios[0])], {}, teams as any);
assert.equal(league.find(record => record.id === "lowest-total")!.value, "49", "Rain-shortened all-outs cannot set full-match lowest totals");
const deliveries = Array.from({ length: 31 }, (_, index) => ({ strikerId: "bat", bowlerId: "bowl", runsOffBat: 0, totalRuns: 0, isLegal: true, overNumber: Math.floor(index / 6) + 1 }));
const partial = { ...fixture(clear), simulation: { ...fixture(clear).simulation,
  innings: [{ battingTeamId: "A", partnerships: [], oversDetail: Array.from({ length: 6 }, (_, index) => ({ number: index + 1, deliveries: deliveries.filter(delivery => delivery.overNumber === index + 1) })) }] } };
assert.equal(value(run(partial), "powerplay-lowest-team"), MINOR_RECORDS.find(record => record.id === "powerplay-lowest-team")!.value,
  "Starting the sixth over does not mean completing a six-over powerplay");
const baseline = MINOR_RECORDS.find(record => record.id === "largest-victory-balls")!;
const corrupted = MINOR_RECORDS.map(record => record.id === baseline.id ? { ...record, value: "119 balls", holder: "B", season: "2031", source: "Career simulation",
  lastBrokenOn: "2031-04-01", breakHistory: [{ on: "2031-04-01", sequence: 1, holder: "B", value: "119 balls", previousHolder: baseline.holder, previousValue: baseline.value }] } : record);
const repaired = reconcileRainAffectedMinorRecords(corrupted, [fixture(rainScenarios[0]), { ...fixture(clear), id: "valid", date: "2031-04-02" }], teams, 2031);
assert.equal(repaired.find(record => record.id === baseline.id)!.value, "96 balls", "Existing polluted records are repaired from valid scorecards");
assert.deepEqual(reconcileRainAffectedMinorRecords(repaired, [fixture(rainScenarios[0])], teams, 2031), repaired, "Repair is idempotent");
const shortPowerplay = { ...fixture({ ...clear, kind: "delayed-start", firstInningsOvers: 10, secondInningsOvers: 10 }),
  simulation: { ...fixture({ ...clear, kind: "delayed-start", firstInningsOvers: 10, secondInningsOvers: 10 }).simulation,
    innings: [{ battingTeamId: "A", partnerships: [], oversDetail: [{ deliveries: [1, 3, 4, 6].map(overNumber => ({
      strikerId: "bat", bowlerId: "bowl", overNumber, runsOffBat: 0, totalRuns: 0, isLegal: true,
      wicket: { playerId: "bat", kind: "bowled", bowlerCredited: true },
    })) }] }] } };
const seasonRecords = reconcileCumulativeMinorRecords(MINOR_RECORDS.map(record => record.id === "most-wickets-powerplay-season" ? { ...record, value: "0 wickets" } : record),
  [shortPowerplay], {}, {}, teams, 2031);
assert.equal(seasonRecords.find(record => record.id === "most-wickets-powerplay-season")!.value, "2 wickets",
  "A ten-over innings has a three-over powerplay; wickets in overs four and six are not powerplay wickets");
console.log("Rain record checks passed: weather exclusions, DLS margins, legacy and full-length chases, incomplete powerplays and saved-record repair.");

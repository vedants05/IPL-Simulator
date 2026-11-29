import assert from "node:assert/strict";
import { getClubLegendTradeLocks } from "../lib/data/clubFigures";
import { recoverHistoricalTrades } from "../lib/logic/playerHistory";
import type { Player, Team } from "../lib/types";

const kohli = { id: "kohli", name: "Virat Kohli" } as Player;
assert.deepEqual(getClubLegendTradeLocks({ id: "RCB", squad: [kohli.id] }, { kohli }, {}, {}), [kohli.id]);
assert.deepEqual(getClubLegendTradeLocks({ id: "MI", squad: [kohli.id] }, { kohli }, {}, {}), []);

const tradeId = "trade-2027-1-2027-10-01";
const historic = {
  left: { iplHistory: [{ season: "2027", teamId: "MI", price: 100, tradeId, tradedFromTeamId: "MI", tradedToTeamId: "RCB" }] },
  right: { iplHistory: [{ season: "2027", teamId: "RCB", price: 200, tradeId, tradedFromTeamId: "RCB", tradedToTeamId: "MI" }] },
};
const restored = recoverHistoricalTrades([], historic, 2028);
assert.deepEqual(restored, [{ id: `trade:${tradeId}`, season: 2027, date: "2027-10-01", fromTeamId: "MI", toTeamId: "RCB",
  outgoingPlayerIds: ["left"], incomingPlayerIds: ["right"], salaries: {} }]);
assert.deepEqual(recoverHistoricalTrades(restored, historic, 2028), restored);
assert.deepEqual(recoverHistoricalTrades([], { left: historic.left }, 2028), []);
import { getTradeablePlayers } from "../lib/logic/tradeAvailability";
import { getTradeWindowDates, isAITradeDay, isTradeWindowOpen } from "../lib/logic/tradeEngine";
import { addDaysToDateKey } from "../lib/logic/careerCalendar";

const stats = { matches: 14, runs: 600, balls: 380, wickets: 0, runsConceded: 0, oversBowled: 0 };
const makePlayer = (id: string, overrides: Partial<Player> = {}): Player => ({
  id, name: id, age: 29, role: "Batsman", currentBatting: 88, currentBowling: 20,
  iplHistory: [2031, 2030, 2029, 2028].map(season => ({ season: String(season), teamId: "RCB", price: 1000, seasonStats: { ...stats } })),
  ...overrides,
} as Player);
function evaluate(player: Player, excludedIds?: Set<string>) {
  const captain = makePlayer("captain", { currentBatting: 90, captaincy: 70, iplHistory: [] });
  return getTradeablePlayers({
    players: { [player.id]: player, captain },
    teams: { RCB: { id: "RCB", shortName: "RCB", squad: [player.id, "captain"], captainContinuityId: "captain" } as Team },
    season: 2031, excludedIds,
  });
}
// Sample deterministic identities to exercise chance-based triggers without flaky random tests.
function findCandidate(overrides: Partial<Player>) {
  for (let i = 0; i < 1000; i++) {
    const player = makePlayer(`star-${i}`, overrides);
    const result = evaluate(player);
    if (result.length) return { player, result };
  }
  throw new Error("Expected some eligible stars to become available");
}
const unhappy = findCandidate({});
assert.match(unhappy.result[0].reason, /without a title/);
assert.deepEqual(evaluate(unhappy.player), unhappy.result, "Requests remain deterministic on repeat visits");
assert.equal(evaluate(unhappy.player, new Set([unhappy.player.id])).length, 0);
assert.equal(evaluate({ ...unhappy.player, lastTradedSeason: 2030 }).length, 0, "New arrivals get a cooldown");
assert.equal(evaluate({ ...unhappy.player, currentBatting: 65 }).length, 0, "Fringe players do not enter the star market");
assert.equal(evaluate({ ...unhappy.player, iplHistory: unhappy.player.iplHistory.slice(0, 1) }).length, 0);
assert.equal(evaluate({ ...unhappy.player, iplHistory: unhappy.player.iplHistory.map(h => ({ ...h, seasonStats: undefined })) }).length, 0, "Missing stats must not invent discontent");
assert.equal(evaluate({ ...unhappy.player, iplHistory: unhappy.player.iplHistory.map(h => ({ ...h, seasonStats: { ...stats, matches: 5 } })) }).length, 0);
assert.equal(evaluate({ ...unhappy.player, iplHistory: unhappy.player.iplHistory.map((h, i) => ({ ...h, teamId: i === 1 ? "MI" : "RCB" })) }).length, 0, "A recent club change resets tenure");
assert.match(findCandidate({ age: 35 }).result[0].reason, /younger core/);
assert.match(findCandidate({ iplTitleSeasons: [2029, 2030] }).result[0].reason, /2 titles/);
assert.equal(evaluate({ ...unhappy.player, iplTitleSeasons: [2030] }).length, 0, "Recent success prevents the no-success trigger");
assert.match(findCandidate({ captaincy: 90, iplRunnerUpSeasons: [2030], careerState: { lastSeasonMatchesCaptained: 0 } as Player["careerState"] }).result[0].reason, /captaincy opportunity/);
const poorHistory = unhappy.player.iplHistory.map(h => ({ ...h, seasonStats: { ...stats, runs: 150, balls: 180 } }));
assert.match(findCandidate({ iplHistory: poorHistory }).result[0].reason, /two seasons below/);
assert.equal(evaluate({ ...unhappy.player, iplTitleSeasons: [2030], iplHistory: poorHistory.map((h, i) => i === 1 ? { ...h, seasonStats: stats } : h) }).length, 0, "One poor season is insufficient");
const older = makePlayer("older", { age: 33, currentBatting: 80, iplTitleSeasons: [2030] });
const younger = makePlayer("younger", { age: 29, currentBatting: 90, iplTitleSeasons: [2030] });
const nearInput = {
  players: { older, younger },
  teams: { RCB: { id: "RCB", shortName: "RCB", squad: ["younger", "older"] } as Team },
  season: 2031,
};
assert.equal(getTradeablePlayers(nearInput).length, 0);
const watchlist = getTradeablePlayers({ ...nearInput, nearest: true });
assert.deepEqual(watchlist.map(p => p.playerId), ["older", "younger"], "Proximity to a trigger outranks player ability in the watchlist");
assert.match(watchlist[0].reason, /younger replacement/);
const noSuccessWatch = getTradeablePlayers({ ...nearInput, players: { older: { ...older, iplTitleSeasons: [] }, younger: { ...younger, iplTitleSeasons: [] } }, nearest: true });
assert.match(noSuccessWatch.find(p => p.playerId === "younger")!.reason, /may be growing frustrated.*lack of trophies/);
assert.match(getTradeablePlayers({ ...nearInput, players: { older: { ...older, iplHistory: older.iplHistory.slice(0, 1) }, younger }, nearest: true }).find(p => p.playerId === "older")!.reason, /younger replacement/);
const missingHistory = unhappy.player.iplHistory.map(h => ({ ...h, seasonStats: undefined }));
const recovered = evaluate({ ...unhappy.player, iplHistory: missingHistory });
assert.equal(recovered.length, 0);
const archived = Object.fromEntries([2031, 2030].map(year => [year, { [unhappy.player.id]: stats }]));
const archiveTeam = { id: "RCB", shortName: "RCB", squad: [unhappy.player.id] } as Team;
assert.equal(getTradeablePlayers({ players: { [unhappy.player.id]: { ...unhappy.player, iplHistory: missingHistory } }, teams: { RCB: archiveTeam }, season: 2031, seasonStats: archived }).length, 1, "Archived season stats restore trade decisions");
const incomplete = { ...archived, 2031: { [unhappy.player.id]: { ...stats, matches: 2 } }, 2029: { [unhappy.player.id]: stats } };
assert.equal(getTradeablePlayers({ players: { [unhappy.player.id]: { ...unhappy.player, iplHistory: missingHistory } }, teams: { RCB: archiveTeam }, season: 2031, seasonStats: incomplete }).length, 1, "Incomplete current seasons do not hide completed seasons");
assert.deepEqual(getTradeablePlayers({ ...nearInput, nearest: true }), watchlist);
assert.equal(getTradeablePlayers(nearInput).length, 0, "Building a watchlist must not change actual availability");
assert.deepEqual(getTradeablePlayers({ ...nearInput, nearest: true, excludedIds: new Set(["older"]) }).map(p => p.playerId), ["younger"]);
const finalDate = "2029-06-03";
const { startsOn, endsOn } = getTradeWindowDates(finalDate, 2029);
const days: string[] = [];
for (let day = startsOn; day <= endsOn; day = addDaysToDateKey(day, 1)) days.push(day);
const schedules = new Set<string>();
let openingWeek = 0, earlyHalf = 0, lateHalf = 0;
for (let career = 0; career < 100; career++) {
  const active = (day: string) => isAITradeDay(day, finalDate, 2029, String(career));
  const dates = days.filter(active);
  assert.deepEqual(days.slice().reverse().filter(active).reverse(), dates);
  assert(active(endsOn) && !active(addDaysToDateKey(endsOn, 1)) && !active(finalDate));
  schedules.add(dates.join(","));
  days.forEach((day, index) => {
    if (!active(day)) return;
    if (index < 7) openingWeek++;
    if (index < days.length / 2) earlyHalf++;
    else lateHalf++;
  });
}
assert.equal(schedules.size, 100);
assert(openingWeek > 0 && openingWeek < (earlyHalf + lateHalf) * 0.05);
assert(lateHalf > earlyHalf * 2);
assert(days.every(day => isTradeWindowOpen(day, finalDate, 2029)), "User negotiations are available throughout the window");
console.log("Trade availability and timing checks passed.");

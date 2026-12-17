import assert from "node:assert/strict";
import type { Player } from "../lib/types";
import { internationalNamePool } from "../lib/data/internationalNames";
import { restoreInternationalActivityName } from "../lib/logic/developerActivity";
import {
  createInternationalCareer,
  INTERNATIONAL_TEAMS,
  internationalProgrammePreview,
  internationalProfileName,
  internationalRankingMovement,
  internationalCareerNeedsReconcile,
  reconcileInternationalCareer,
  restoreInternationalCareerNames,
} from "../lib/logic/international";
import { generateOffseasonStats } from "../lib/logic/offseasonStats";
import { initializeCareerPlayers } from "../lib/logic/careerLifecycle";

const captains: Array<[string, string, string]> = [
  ["IND", "India", "Shreyas Iyer"], ["AUS", "Australia", "Mitchell Marsh"],
  ["ENG", "England", "Harry Brook"], ["SA", "South Africa", "Aiden Markram"],
  ["NZ", "New Zealand", "Mitchell Santner"], ["WI", "West Indies", "Shai Hope"],
  ["SL", "Sri Lanka", "Kusal Mendis"],
];

function player(id: string, name: string, country: string, role: Player["role"], rating: number, capped = true): Player {
  return {
    id, name, country, age: 29, nationality: country === "India" ? "Indian" : "Overseas", role,
    battingStyle: "Right-hand", bowlingStyle: role === "Spin Bowler" ? "Leg Spin" : role === "Pace Bowler" ? "Right-arm Fast" : null,
    bowlingHand: role === "Spin Bowler" || role === "Pace Bowler" ? "Right-hand" : null,
    currentBatting: role === "Pace Bowler" || role === "Spin Bowler" ? 45 : rating,
    potentialBatting: rating, currentBowling: role === "Pace Bowler" || role === "Spin Bowler" ? rating : role === "All-Rounder" ? rating - 2 : 35,
    potentialBowling: rating, captaincy: name.includes("Iyer") ? 86 : 78, isWicketkeeper: role === "WK-Batsman",
    careerStats: { batting: { matches: 0, innings: 0, runs: 0, average: 0, strikeRate: 0, highestScore: 0, fifties: 0, hundreds: 0 }, bowling: { matches: 0, innings: 0, wickets: 0, average: 0, economy: 0, strikeRate: 0, bestBowling: "0/0", fourWickets: 0, fiveWickets: 0 } },
    iplStats: { matches: 0, innings: 0, runs: 0, ballsFaced: 0, notOuts: 0, battingAverage: 0, strikeRate: 0, highScore: "0", fifties: 0, hundreds: 0, fours: 0, sixes: 0, wickets: 0, bowlingAverage: 0, economy: 0, bestBowling: "0/0", catches: 0, stumpings: 0 },
    iplHistory: [], basePrice: 100, isCapped: capped, isRetained: false, retainedByTeamId: null, currentTeamId: null, potential: "High",
  } as unknown as Player;
}

const players: Record<string, Player> = {};
captains.forEach(([id, country, name], countryIndex) => {
  const roles: Player["role"][] = ["Batsman", "WK-Batsman", "Batsman", "All-Rounder", "All-Rounder", "Pace Bowler", "Pace Bowler", "Pace Bowler", "Spin Bowler", "Spin Bowler", "Batsman", "Pace Bowler"];
  roles.forEach((role, index) => {
    const key = `${id}-${index}`;
    players[key] = player(key, index === 0 ? name : `${country} Player ${index}`, country, role, 82 - index % 4, index !== 1);
  });
});
// A deep batting pool and pending debuts must leave room for a full attack.
const battingHeavyPool = { ...players };
for (let index = 0; index < 24; index++) {
  const id = `IND-extra-batter-${index}`;
  battingHeavyPool[id] = {
    ...player(id, `India Extra Batter ${index}`, "India", "Batsman", 95, index >= 5),
    isOpener: true, hasBattedAt3: true, hasBattedAt4: true, hasBattedAt5: true,
    internationalCallUpSeason: index < 5 ? 2027 : undefined,
  };
}
const balancedCareer = createInternationalCareer(2027, battingHeavyPool);
const balancedIndia = balancedCareer.teams.IND.squad.map((id) => balancedCareer.profiles[id]);
assert.equal(balancedIndia.length, 17, "A batting-heavy pool still produces a 17-player squad");
assert.ok(balancedIndia.filter((profile) => profile.role === "Pace Bowler").length >= 3, "Keep pace cover for the starting pair");
assert.ok(balancedIndia.filter((profile) => profile.role === "Spin Bowler").length >= 2, "Reserve two specialist spin places");
assert.ok(balancedIndia.filter(p => p.bowling >= 70).length >= 7, "Keep seven credible bowling options");
assert.equal(new Set(balancedCareer.teams.IND.squad).size, 17, "Multi-role players cannot consume duplicate squad places");

players["IND-prospect"] = player("IND-prospect", "India Uncapped Prospect", "India", "Batsman", 96, false);
players["IND-prospect"].internationalCallUpSeason = 2025;
const prematureCaps = initializeCareerPlayers({
  elite: player("elite", "Elite Uncapped", "India", "Batsman", 88, false),
  legacy: { ...player("legacy", "Prematurely Capped", "India", "Pace Bowler", 88), internationalDebutSeason: 2028 },
  historical: player("historical", "Historical International", "India", "Batsman", 82),
}, 2029);
assert.equal(prematureCaps.elite.isCapped, false, "Ability alone must not award an international cap");
assert.equal(prematureCaps.legacy.isCapped, false, "A saved synthetic cap without an appearance must be reversed");
assert.equal(prematureCaps.legacy.internationalDebutSeason, undefined, "A pre-debut player must not retain a debut season marker");
assert.equal(prematureCaps.historical.isCapped, true, "Historical internationals must retain their known capped status");
players["IND-keeper-role"] = {
  ...player("IND-keeper-role", "Prabhsimran Singh", "India", "All-Rounder", 88),
  isWicketkeeper: true,
  isPartTimeWk: false,
  isOpener: true,
  currentBatting: 88,
  currentBowling: 32,
};
players["IND-batting-ar"] = {
  ...player("IND-batting-ar", "Abhishek Sharma", "India", "All-Rounder", 89),
  isOpener: true,
  currentBatting: 89,
  currentBowling: 68,
};

const state = createInternationalCareer(2026, players);
const flexible = createInternationalCareer(2026, {
  ...players,
  "IND-batting-ar": { ...players["IND-batting-ar"], role: "Pace Bowler", currentBatting: 92, currentBowling: 69 },
  "IND-depth": { ...player("IND-depth", "Depth", "India", "Pace Bowler", 87), currentBatting: 62 },
});
assert.ok(flexible.teams.IND.preferredXI.slice(0, 2).includes("full:IND-batting-ar"), "An elite opener can win a batting place under a bowler label");
assert.ok(flexible.teams.IND.preferredXI.slice(7, 9).includes("full:IND-depth"), "A capable lower-order bowler can bat at eight or nine");
const lateIndiaPlayer = {
  ...player("IND-late-callup", "Late India Call-Up", "India", "Batsman", 80, false),
  careerState: { lastSeasonMatches: 14, lastSeasonRuns: 430, lastSeasonWickets: 0 } as Player["careerState"],
};
const lateIndiaPlayers = { ...players, [lateIndiaPlayer.id]: lateIndiaPlayer };
assert.ok(internationalCareerNeedsReconcile(state, 2026, "2025-05-01", lateIndiaPlayers), "New IPL performance must refresh international selection before a fixture is due");
const lateCallUp = reconcileInternationalCareer(state, 2026, "2025-05-01", lateIndiaPlayers);
assert.ok(lateCallUp.state.teams.IND.pendingDebuts[`full:${lateIndiaPlayer.id}`], "An eligible Indian must receive a pending call-up as soon as the squad refreshes");
assert.equal(lateCallUp.playerUpdates[lateIndiaPlayer.id]?.isCapped, false, "A call-up must not award a cap");
assert.ok(!internationalCareerNeedsReconcile(lateCallUp.state, 2026, "2025-05-01", { ...lateIndiaPlayers, ...lateCallUp.playerUpdates }), "A completed call-up refresh must settle without repeated reconciliation");
const youthPlayers = {
  ...players,
  "IND-prospect": { ...players["IND-prospect"], isCapped: true, internationalCallUpSeason: undefined },
  "IND-youth": { ...player("IND-youth", "India Youth Batter", "India", "Batsman", 90, false), age: 22 },
  "IND-form": {
    ...player("IND-form", "India In-Form Batter", "India", "Batsman", 80, false),
    age: 30,
    careerState: { lastSeasonMatches: 14, lastSeasonRuns: 430, lastSeasonWickets: 0 } as Player["careerState"],
  },
};
const youthCareer = createInternationalCareer(2026, youthPlayers);
assert.ok(youthCareer.teams.IND.squad.includes("full:IND-youth"), "A strong uncapped Indian prospect must reach the national squad");
assert.ok(youthCareer.teams.IND.preferredXI.includes("full:IND-youth"), "A selected development prospect must have a debut route into the XI");
assert.ok(youthCareer.teams.IND.squad.includes("full:IND-form"), "A productive uncapped player over 27 must also be eligible for an India call-up");
const legacyYouthCareer = structuredClone(youthCareer);
legacyYouthCareer.lineupRevision = 3;
legacyYouthCareer.teams.IND.developmentDebutSeason = 2026;
legacyYouthCareer.teams.IND.pendingDebuts = {};
const repairedYouthCareer = reconcileInternationalCareer(legacyYouthCareer, 2026, "2025-05-01", youthPlayers);
assert.ok(repairedYouthCareer.state.teams.IND.pendingDebuts["full:IND-youth"], "An older save must restore a lost uncapped call-up");
assert.ok(repairedYouthCareer.state.teams.IND.pendingDebuts["full:IND-form"], "An older save must call up an eligible IPL performer");
const firstIndiaFixture = repairedYouthCareer.state.fixtures.filter((fixture) => fixture.teamA === "IND" || fixture.teamB === "IND")
  .sort((a, b) => a.date.localeCompare(b.date))[0];
const youthDebut = reconcileInternationalCareer(repairedYouthCareer.state, 2026, firstIndiaFixture.date, youthPlayers);
const newIndiaDebut = ["IND-youth", "IND-form"].find((id) => youthDebut.playerUpdates[id]?.internationalDebutDate === firstIndiaFixture.date);
assert.ok(newIndiaDebut, "A restored Indian call-up must become an actual debut on the next India fixture");
assert.ok(youthDebut.playerUpdates[newIndiaDebut!].internationalDebutDate, "The debut date must be persisted for the new India player");
assert.equal(youthDebut.playerUpdates[newIndiaDebut!]?.isCapped, true, "The cap and debut date must be awarded by the same first appearance");
const manyProspectPlayers = {
  ...youthPlayers,
  "IND-angkrish": {
    ...player("IND-angkrish", "Angkrish Raghuvanshi", "India", "Batsman", 80, false),
    internationalCallUpSeason: 2028,
    careerState: { lastSeasonMatches: 14, lastSeasonRuns: 430, lastSeasonWickets: 0 } as Player["careerState"],
  },
  "IND-new-pace": player("IND-new-pace", "India New Pace", "India", "Pace Bowler", 88, false),
  "IND-new-spin": player("IND-new-spin", "India New Spin", "India", "Spin Bowler", 87, false),
  "IND-new-keeper": player("IND-new-keeper", "India New Keeper", "India", "WK-Batsman", 86, false),
};
for (const [season, opponent] of [[2028, "ZIM"], [2030, "NED"]] as const) {
  const programme = createInternationalCareer(season, players);
  const development = programme.series.filter(series => series.developmentTeamId === "IND");
  assert.equal(development.length, 1);
  assert.equal(development[0].touringCountry, opponent);
}
const manyProspectCareer = reconcileInternationalCareer(createInternationalCareer(2030, manyProspectPlayers), 2030, "2029-11-01", manyProspectPlayers);
const freshIndiaIds = ["IND-angkrish", "IND-youth", "IND-form", "IND-new-pace", "IND-new-spin", "IND-new-keeper"];
assert.ok(freshIndiaIds.every((id) => Boolean(manyProspectCareer.playerUpdates[id]?.internationalDebutDate)), "Pending India selections must all receive a bilateral debut across available series");
const actualDebut = manyProspectCareer.state.fixtures.find(f => f.xiA?.includes("full:IND-angkrish") || f.xiB?.includes("full:IND-angkrish"));
assert.ok(actualDebut);
assert.equal(manyProspectCareer.playerUpdates["IND-angkrish"]?.internationalDebutDate, actualDebut.date, "Award a debut on the first appearance");
manyProspectCareer.state.fixtures.filter((fixture) => fixture.played && fixture.stage === "bilateral" && (fixture.teamA === "IND" || fixture.teamB === "IND"))
  .forEach((fixture) => {
    const xi = fixture.teamA === "IND" ? fixture.xiA ?? [] : fixture.xiB ?? [];
    const profiles = xi.map((id) => manyProspectCareer.state.profiles[id]);
    assert.ok(profiles.slice(0, 2).every((profile) => profile.isOpener || profile.battingPositions.some((position) => position <= 2)), "A debut rotation must retain two India openers");
    assert.ok(profiles.some((profile) => profile.isWicketkeeper), "A debut rotation must retain an India keeper");
    assert.ok(profiles.filter((profile) => ["Pace Bowler", "Spin Bowler", "All-Rounder"].includes(profile.role) && profile.bowling >= 70).length >= 5, "A debut rotation must retain five credible India bowlers");
  });
const seriesSquads = Object.entries(manyProspectCareer.state.teams.IND.seriesSquads ?? {})
  .filter(([id]) => id.startsWith("intl:"))
  .map(([, ids]) => ids.join(","));
assert.ok(new Set(seriesSquads).size > 1, "India must select different squads for different bilateral series");
assert.equal(INTERNATIONAL_TEAMS.length, 27, "The international pool must contain 27 countries");
assert.equal(state.qualifiers.length, 13, "A World Cup year must select 13 lightweight qualifiers");
captains.forEach(([id, country, name]) => {
  assert.equal(internationalProfileName(state, state.teams[id].captainId), name, `${country} must start with its real-life T20 captain`);
  assert.equal(state.teams[id].squad.length, 17, `${country} must have a 17-player squad`);
  assert.equal(state.teams[id].preferredXI.length, 11, `${country} must have a legal XI`);
});
INTERNATIONAL_TEAMS.forEach((definition) => {
  const pool = internationalNamePool(definition.name);
  assert.equal(pool.firstNames.length, 60, `${definition.name} needs 60 first names`);
  assert.equal(pool.lastNames.length, 60, `${definition.name} needs 60 surnames`);
  for (const name of [...pool.firstNames, ...pool.lastNames]) {
    assert.doesNotMatch(name, /\d|[a-z][A-Z]$/, `Generated name in ${definition.name}: ${name}`);
  }
});
const savedWestIndiesPlayer = Object.values(state.profiles).find(p => p.id.startsWith("intl:WI:"))!;
const legacyId = savedWestIndiesPlayer.id;
const legacyName = "Carlos-2 DavisA";
const oldCareer = {
  ...state, nameRevision: undefined,
  profiles: { ...state.profiles, [legacyId]: { ...savedWestIndiesPlayer, name: legacyName } },
  history: [{ season: state.season - 1, series: [], fixtures: [], profileNames: { [legacyId]: legacyName, "full:nam": "Jan-Nicol Loftie-Eaton" } }],
};
const restored = restoreInternationalCareerNames(oldCareer);
assert.equal(restored.profiles[legacyId].name, savedWestIndiesPlayer.name);
assert.deepEqual(restored.history[0].profileNames, { [legacyId]: savedWestIndiesPlayer.name, "full:nam": "Jan-Nicol Loftie-Eaton" });
assert.equal(restoreInternationalCareerNames(restored), restored);
const oldActivity = { id: `international-squad:2032:WI:wc:2032:${legacyId}`, season: 2032, category: "international" as const, title: `${legacyName} selected for WI`, detail: "Selected for the World Cup squad." };
assert.deepEqual(restoreInternationalActivityName(oldActivity), { ...oldActivity, title: `${savedWestIndiesPlayer.name} selected for WI` });
state.series.forEach((series) => {
  const topFour = new Set(["IND", "AUS", "ENG", "SA"]);
  assert.equal(series.matchCount, topFour.has(series.hostCountry) || topFour.has(series.touringCountry) ? 5 : 3);
  const venues = series.fixtureIds.map((id) => state.fixtures.find((fixture) => fixture.id === id)!.venue);
  assert.equal(new Set(venues).size, venues.length, "A bilateral series must rotate through distinct host-country venues");
});
assert.ok(state.fixtures.every((fixture) => fixture.venue.includes(",")), "Every scheduled international must name a stadium and location");
const aprilCareer = createInternationalCareer(2029, players);
assert.ok(aprilCareer.fixtures.some((fixture) => fixture.date.startsWith("2028-")), "The active 2029 reporting window retains its 2028 results");
const announcedProgramme = internationalProgrammePreview(2030);
assert.ok(announcedProgramme.fixtures.some((fixture) => fixture.date.startsWith("2029-")), "The rest of the 2029 calendar must be visible during the 2029 IPL");
const augustCareer = reconcileInternationalCareer(aprilCareer, 2029, "2029-08-31", players).state;
assert.equal(augustCareer.season, 2030, "The international reporting window must roll after the IPL period");
assert.ok(augustCareer.fixtures.some((fixture) => fixture.date.startsWith("2029-") && fixture.played), "Elapsed 2029 internationals must appear as results by August 2029");
assert.ok(state.fixtures.filter((fixture) => fixture.stage === "bilateral").every((fixture) => fixture.date.startsWith("2025-")), "The 2026 international year must begin after the 2025 IPL");
assert.equal(state.profiles["full:IND-keeper-role"].role, "WK-Batsman", "A dedicated keeper must not retain an incorrect all-rounder label");
assert.ok(state.teams.IND.preferredXI.indexOf("full:IND-keeper-role") < 3, "A high-rated keeper-opener must bat in the top three");

const pathirana = player("SL-pathirana", "Matheesha Pathirana", "Sri Lanka", "Pace Bowler", 96);
pathirana.currentBatting = 35;
const sriLankaPlayers = { ...players, [pathirana.id]: pathirana };
const sriLankaCareer = createInternationalCareer(2028, sriLankaPlayers);
const sriLankaXI = sriLankaCareer.teams.SL.preferredXI;
assert.ok(sriLankaXI.includes("full:SL-pathirana"), "A leading pace bowler must be selected for Sri Lanka");
assert.ok(sriLankaXI.indexOf("full:SL-pathirana") >= 7, "Pathirana must bat in the lower order, never at number three");
assert.ok(sriLankaXI.slice(0, 5).every((id) => ["Batsman", "WK-Batsman", "All-Rounder"].includes(sriLankaCareer.profiles[id].role)), "Sri Lanka's top five must contain batting options");
Object.values(sriLankaCareer.teams).forEach((nationalTeam) => {
  const availableBatters = nationalTeam.preferredXI.filter((id) => ["Batsman", "WK-Batsman", "All-Rounder"].includes(sriLankaCareer.profiles[id].role)).length;
  if (availableBatters >= 5) assert.ok(nationalTeam.preferredXI.slice(0, 5).every((id) => ["Batsman", "WK-Batsman", "All-Rounder"].includes(sriLankaCareer.profiles[id].role)), `${nationalTeam.countryId} must not bat a specialist bowler in the top five`);
});
const legacySriLankaCareer = structuredClone(sriLankaCareer);
delete legacySriLankaCareer.lineupRevision;
legacySriLankaCareer.teams.SL.preferredXI = ["full:SL-pathirana", ...sriLankaXI.filter((id) => id !== "full:SL-pathirana")];
assert.ok(internationalCareerNeedsReconcile(legacySriLankaCareer, 2028, "2027-05-01"), "Older saves must rebuild their preferred XI");
const repairedSriLankaCareer = reconcileInternationalCareer(legacySriLankaCareer, 2028, "2027-05-01", sriLankaPlayers).state;
assert.ok(repairedSriLankaCareer.teams.SL.preferredXI.indexOf("full:SL-pathirana") >= 7, "Reconciliation must repair the saved batting order");

const originalProspect = structuredClone(players["IND-prospect"]);
const evaluateEconomy = (bowlingEconomyControl: number) => {
  const ratedPlayers = Object.fromEntries(Object.values(players).map(profile =>
    [profile.id, { ...profile, bowlingEconomyControl }]));
  const result = reconcileInternationalCareer(state, 2026, "2026-05-31", ratedPlayers);
  return result.state.fixtures.reduce((runs, fixture) => runs + (fixture.scoreA?.[0] ?? 0), 0);
};
assert.ok(evaluateEconomy(90) < evaluateEconomy(10), "Economy control should reduce international scoring with the same bowling ability");
const startedAt = performance.now();
const completed = reconcileInternationalCareer(state, 2026, "2026-05-31", players);
const simulationMs = performance.now() - startedAt;
const firstIndiaMatch = completed.state.fixtures.find(fixture =>
  fixture.played && (fixture.teamA === "IND" || fixture.teamB === "IND") &&
  [...(fixture.xiA ?? []), ...(fixture.xiB ?? [])].some(id => id.startsWith("full:")));
assert.ok(firstIndiaMatch);
const unavailableId = [...(firstIndiaMatch.xiA ?? []), ...(firstIndiaMatch.xiB ?? [])].find(id => id.startsWith("full:"))!;
const unavailableCareer = reconcileInternationalCareer(state, 2026, firstIndiaMatch.date, players, state.seed,
  id => `full:${id}` !== unavailableId);
const replacementXI = unavailableCareer.state.fixtures.find(fixture => fixture.id === firstIndiaMatch.id);
assert.ok(replacementXI?.xiA?.length === 11 && replacementXI.xiB?.length === 11);
assert.ok(![...replacementXI.xiA, ...replacementXI.xiB].includes(unavailableId), "A medically unavailable player must miss the fixture");
const affectedCountry = completed.state.profiles[unavailableId].countryId;
const injuredSquad = structuredClone(state);
const seriesKey = firstIndiaMatch.stage === "bilateral" ? firstIndiaMatch.seriesId : `wc:${state.season}`;
const originalXI = firstIndiaMatch.teamA === affectedCountry ? firstIndiaMatch.xiA! : firstIndiaMatch.xiB!;
injuredSquad.teams[affectedCountry].seriesSquads = { [seriesKey]: originalXI };
const absentBatters = new Set(originalXI.slice(0, 3).filter(id => id.startsWith("full:")));
absentBatters.add(unavailableId);
const injuries = reconcileInternationalCareer(injuredSquad, 2026, firstIndiaMatch.date, players, state.seed,
  id => !absentBatters.has(`full:${id}`));
const injuredMatch = injuries.state.fixtures.find(fixture => fixture.id === firstIndiaMatch.id)!;
const repairedXI = (injuredMatch.teamA === affectedCountry ? injuredMatch.xiA! : injuredMatch.xiB!)
  .map(id => injuries.state.profiles[id]);
assert.ok(repairedXI.filter(profile => ["Batsman", "WK-Batsman", "All-Rounder"].includes(profile.role)).length >= 7);
assert.ok(repairedXI.filter(profile => ["Pace Bowler", "Spin Bowler", "All-Rounder"].includes(profile.role) && profile.bowling >= 70).length >= 5);
assert.ok((injuries.state.teams[affectedCountry].injuryReplacementIds?.length ?? 0) >= absentBatters.size,
  "Every injured squad member must have a marked call-up");
const { rankingsBeforeMatchday, ...legacyRankings } = completed.state;
assert.ok(rankingsBeforeMatchday, "The latest matchday must preserve its starting ranking positions");
assert.deepEqual(internationalRankingMovement(legacyRankings), internationalRankingMovement(completed.state),
  "Retained results should restore the same ranking movement for legacy saves");
assert.deepEqual(internationalRankingMovement({
  ...completed.state,
  rankings: { IND: 93, AUS: 92, ENG: 91 },
  rankingsBeforeMatchday: { date: rankingsBeforeMatchday.date, positions: { ENG: 1, AUS: 2, IND: 3 } },
}), { IND: 2, AUS: 0, ENG: -2 }, "Movement should show gains and losses in places, not rating points");
assert.ok(completed.state.fixtures.every((fixture) => fixture.played), "All elapsed fixtures must be simulated");
assert.equal(completed.state.fixtures.filter((fixture) => fixture.stage === "final").length, 1, "World Cup must reach a final");
completed.state.fixtures.forEach((fixture) => {
  [fixture.xiA ?? [], fixture.xiB ?? []].forEach((xi) => {
    assert.ok(xi.slice(0, 2).every((id) => completed.state.profiles[id].isOpener || completed.state.profiles[id].battingPositions.includes(1) || completed.state.profiles[id].battingPositions.includes(2)), `Every batting order must begin with two recognised openers: ${fixture.id} ${xi.slice(0, 2).join(", ")}`);
    assert.ok(xi.slice(0, 7).some((id) => completed.state.profiles[id].isWicketkeeper), "The selected wicketkeeper must bat in the top seven");
    assert.ok(xi.slice(5, 7).every((id) => {
      const profile = completed.state.profiles[id];
      return !profile.isOpener || profile.battingPositions.some((position) => position >= 6);
    }), "A specialist opener must not be used at numbers six or seven");
    const credibleBowlers = xi.filter((id) => {
      const profile = completed.state.profiles[id];
      const country = INTERNATIONAL_TEAMS.find((row) => row.id === profile.countryId)!;
      const floor = Math.min(70, Math.max(50, country.strength - 10));
      return ["Pace Bowler", "Spin Bowler", "All-Rounder"].includes(profile.role) && profile.bowling >= floor;
    });
    assert.ok(credibleBowlers.length >= 5, "Every XI must contain at least five bowlers of international standard for that country");
  });
  fixture.scorecard?.forEach((innings, index) => {
    innings.bowling.forEach(([id]) => {
      const profile = completed.state.profiles[id];
      const country = INTERNATIONAL_TEAMS.find((row) => row.id === profile.countryId)!;
      const floor = Math.min(70, Math.max(50, country.strength - 10));
      assert.ok(["Pace Bowler", "Spin Bowler", "All-Rounder"].includes(profile.role) && profile.bowling >= floor, "Only qualified bowling options may bowl");
    });
    const expectedScore = index === 0 ? fixture.scoreA! : fixture.scoreB!;
    assert.equal(innings.batting.reduce((sum, [, runs]) => sum + runs, innings.extras ?? 0), expectedScore[0], "Batting runs and extras must equal the innings total");
    const spells = innings.bowling.map(([, balls]) => balls);
    assert.equal(innings.batting.reduce((sum, [, , balls]) => sum + balls, 0), spells.reduce((sum, balls) => sum + balls, 0), "Batting and bowling deliveries must agree");
    assert.ok(spells.every(balls => balls > 0 && balls <= 24), "Bowling spells must fit the four-over quota");
    assert.ok(spells.filter(balls => balls % 6 !== 0).length <= 1, "Only the last over can be partial");
    assert.equal(innings.bowling.reduce((sum, [, , conceded]) => sum + conceded, 0), expectedScore[0], "Bowling concessions must equal the innings total");
    assert.ok(innings.bowling.reduce((sum, [, , , wickets]) => sum + wickets, 0) <= expectedScore[1], "Run-outs do not count as bowler wickets");
  });
});
const internationalInnings = completed.state.fixtures.flatMap((fixture) => [fixture.scoreA!, fixture.scoreB!]);
const individualScores = completed.state.fixtures.flatMap((fixture) => fixture.scorecard?.flatMap((innings) => innings.batting.map(([, runs]) => runs)) ?? []);
const wicketsFiveToNine = internationalInnings.filter(([, wickets]) => wickets >= 5 && wickets <= 9).length / internationalInnings.length;
const averageInningsScore = internationalInnings.reduce((sum, [runs]) => sum + runs, 0) / internationalInnings.length;
const wicketHistogram = Object.fromEntries(Array.from({ length: 11 }, (_, wickets) => [wickets, internationalInnings.filter(([, lost]) => lost === wickets).length]));
assert.ok(wicketsFiveToNine < 0.82, "Wicket distributions must not cluster almost entirely between five and nine");
assert.ok(internationalInnings.some(([, wickets]) => wickets <= 3), "The simulation must produce convincing low-wicket innings");
assert.ok(internationalInnings.some(([, wickets]) => wickets === 10), "The simulation must still produce occasional all-out innings");
assert.ok(averageInningsScore > 135 && averageInningsScore < 195, "Average international T20 scores must stay in a realistic range");
assert.ok(individualScores.some((runs) => runs >= 75), "The batting model must produce substantial individual innings rather than only low shared scores");
const indiaSpecialistWickets = Object.entries(completed.state.seasonStats)
  .filter(([id]) => completed.state.profiles[id]?.countryId === "IND" && ["Pace Bowler", "Spin Bowler"].includes(completed.state.profiles[id].role))
  .map(([, stats]) => stats.wickets);
assert.ok((completed.state.seasonStats["full:IND-batting-ar"]?.wickets ?? 0) <= Math.max(...indiaSpecialistWickets), "A 68-rated batting all-rounder must not be favoured over India's specialist wicket-takers");
assert.equal(completed.playerUpdates["IND-prospect"]?.isCapped, true, "A selected uncapped player must become capped on appearance");
assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(completed.playerUpdates["IND-prospect"]?.internationalDebutDate ?? ""), "A debuting player must receive the date of their first appearance");
assert.equal(completed.playerUpdates["IND-prospect"]?.currentBatting, originalProspect.currentBatting, "International cricket must not change batting ability");
assert.equal(completed.playerUpdates["IND-prospect"]?.battingConsistency, originalProspect.battingConsistency, "International cricket must not change hidden attributes");
const indiaMatches = completed.state.fixtures.filter((fixture) => fixture.played && (fixture.teamA === "IND" || fixture.teamB === "IND")).length;
const indiaBilateralXIs = completed.state.fixtures.filter((fixture) => fixture.played && fixture.stage === "bilateral" && (fixture.teamA === "IND" || fixture.teamB === "IND"))
  .map((fixture) => fixture.teamA === "IND" ? fixture.xiA ?? [] : fixture.xiB ?? []);
assert.ok(new Set(indiaBilateralXIs.flat()).size > 11, "Bilateral selection must rotate at least one India squad player into the XI");
assert.ok(Object.entries(completed.state.seasonStats).filter(([id]) => completed.state.profiles[id]?.countryId === "IND").every(([, row]) => row.matches <= indiaMatches), "A player appearance must be counted once per match even when they bat and bowl");

const alreadyCappedPlayers = structuredClone(players);
alreadyCappedPlayers["IND-prospect"] = {
  ...alreadyCappedPlayers["IND-prospect"],
  isCapped: true,
  internationalDebutSeason: 2026,
  internationalDebutCountry: "India",
};
const externalCapState = createInternationalCareer(2026, alreadyCappedPlayers);
const beforeExternalDebut = reconcileInternationalCareer(externalCapState, 2026, "2025-05-01", alreadyCappedPlayers);
assert.equal(beforeExternalDebut.playerUpdates["IND-prospect"]?.isCapped, false, "A saved synthetic cap must be removed before the player appears");
assert.equal(beforeExternalDebut.playerUpdates["IND-prospect"]?.internationalDebutDate, undefined, "A squad place must not invent a debut date");
const externalCapResult = reconcileInternationalCareer(externalCapState, 2026, "2026-05-31", alreadyCappedPlayers);
assert.ok((externalCapResult.state.seasonStats["full:IND-prospect"]?.matches ?? 0) >= 1, "A player capped by career progression must be forced to make an international appearance");
assert.ok(externalCapResult.playerUpdates["IND-prospect"]?.internationalDebutDate, "An already capped player's first appearance must still receive a debut date");
assert.equal(externalCapResult.state.teams.IND.pendingDebuts["full:IND-prospect"], undefined, "A forced debut must remain pending only until the player actually appears");
const legacyAppearance = structuredClone(externalCapResult.state);
legacyAppearance.lineupRevision = 2;
const repairedAppearance = reconcileInternationalCareer(legacyAppearance, 2026, "2026-05-31", alreadyCappedPlayers);
assert.equal(repairedAppearance.playerUpdates["IND-prospect"]?.internationalDebutDate, externalCapResult.playerUpdates["IND-prospect"]?.internationalDebutDate, "Existing saves must recover the date from their first recorded appearance");

const next = reconcileInternationalCareer(completed.state, 2027, "2027-01-01", { ...players, ...completed.playerUpdates });
captains.forEach(([id, , name]) => assert.equal(internationalProfileName(next.state, next.state.teams[id].captainId), name, "Captaincy must persist into the next season"));
assert.equal(next.state.history[0].seasonStats?.["full:IND-keeper-role"]?.matches, completed.state.seasonStats["full:IND-keeper-role"]?.matches, "History must retain the completed IPL-to-IPL statistical window");

const offseason = generateOffseasonStats({ players, performance: {}, completedSeason: 2026, seed: "international-isolation" });
assert.equal(offseason.players["IND-prospect"].isCapped, false, "Offseason output must not invent capped state");
assert.equal(offseason.period.players["IND-prospect"].competitionLevel, "Domestic", "Synthetic offseason stats must not claim international appearances");
assert.ok(JSON.stringify(completed.state).length < 2_000_000, "A full international season must remain below the compact storage budget");

console.log(`International lifecycle verified: ${completed.state.fixtures.length} matches in ${simulationMs.toFixed(1)} ms, ${Object.keys(completed.state.profiles).length} profiles, ${JSON.stringify(completed.state).length} bytes, ${averageInningsScore.toFixed(1)} average score, ${(wicketsFiveToNine * 100).toFixed(1)}% innings lost 5-9 wickets.`, wicketHistogram);

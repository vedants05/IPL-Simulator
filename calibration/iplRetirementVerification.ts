import assert from "node:assert/strict";
import type { Team } from "../lib/types";
import { isPlayerAuctionEligible } from "../lib/logic/auctionMarket";
import { createScoutingGeneratedPlayer, initializePlayerCareerState, processPostAuctionCareer } from "../lib/logic/careerLifecycle";
import { createInternationalCareer } from "../lib/logic/international";
import { applyOpeningIplRetirements, recordIplRetirement } from "../lib/logic/iplRetirement";
import { buildIplRetirementNews } from "../lib/logic/iplRetirementNews";
import { getOfficialMiniAuctionKeeps, validateMiniAuctionRetentions } from "../lib/logic/miniAuctionRetention";
import { createSmatSeason } from "../lib/logic/smat";

const player = {
  ...createScoutingGeneratedPlayer({
    index: 0, season: 2030, seed: "ipl-retirement", players: {}, nationality: "Indian",
    country: "India", state: "Karnataka", preferredRole: "BAT",
  }),
  age: 29, currentBatting: 89, potentialBatting: 91, currentTeamId: "CSK", isRetained: true,
  retainedByTeamId: "CSK", iplHistory: [{ teamId: "CSK", season: "2030", price: 100 }],
};
const team = {
  id: "CSK", squad: [player.id], retainedPlayers: [player.id], captainContinuityId: player.id,
  remainingPurse: 500, overseasPlayersCurrent: 0,
} as Team;
assert.ok(isPlayerAuctionEligible(player));
const retired = recordIplRetirement({ [player.id]: player }, { CSK: team }, player.id, {
  announcedOn: "2030-11-15", reason: "workload", formerTeamId: "CSK",
})!;
const retiredPlayer = retired.players[player.id];
assert.equal(retiredPlayer.isIplRetired, true);
assert.equal(retiredPlayer.currentTeamId, null);
assert.equal(retiredPlayer.retainedByTeamId, null);
assert.equal(retiredPlayer.iplHistory, player.iplHistory);
assert.equal(retiredPlayer.isT20IRetired, player.isT20IRetired);
assert.deepEqual(retired.teams.CSK.squad, []);
assert.deepEqual(retired.teams.CSK.retainedPlayers, []);
assert.equal(retired.teams.CSK.captainContinuityId, null);
assert.equal(retired.teams.CSK.remainingPurse, team.remainingPurse);
assert.ok(!isPlayerAuctionEligible(retiredPlayer));
assert.ok(!isPlayerAuctionEligible(JSON.parse(JSON.stringify(retiredPlayer))));

const smat = createSmatSeason(2030, "2030-11-15", retired.players);
assert.ok(Object.values(smat.squads).flat().some((member) => member.fullPlayerId === player.id));
const international = createInternationalCareer(2030, retired.players);
assert.ok(Object.values(international.profiles).some((profile) => profile.fullPlayerId === player.id));
const pastUnsold = {
  ...retiredPlayer,
  careerState: { ...initializePlayerCareerState(retiredPlayer, 2029), unsoldAuctionStreak: 9 },
};
const next = processPostAuctionCareer({
  players: { [player.id]: pastUnsold }, teams: retired.teams, season: 2031, auctionedPlayerIds: [],
});
assert.ok(next.players[player.id]?.isIplRetired);
assert.match(buildIplRetirementNews(retired.players, (id) => id, "2030-11-15")[0].content, /workload/);
const marco = { ...player, id: "marco-jansen", name: "Marco Jansen", currentTeamId: "PBKS",
  nationality: "Overseas" as const, country: "South Africa", state: undefined };
const pbks = { ...team, id: "PBKS", name: "Punjab Kings", squad: [marco.id], retainedPlayers: [marco.id], openingRetentionDeduction: 0 };
const announcedOn = "2026-11-18";
assert.ok(getOfficialMiniAuctionKeeps(pbks, 2027, { [marco.id]: marco })?.includes(marco.id));
const opening = applyOpeningIplRetirements({ [marco.id]: marco }, { PBKS: pbks }, announcedOn);
assert.ok(!opening.teams.PBKS.squad.includes(marco.id));
assert.ok(!opening.teams.PBKS.retainedPlayers.includes(marco.id));
assert.ok(!getOfficialMiniAuctionKeeps(opening.teams.PBKS, 2027, opening.players)?.includes(marco.id));
assert.ok(!validateMiniAuctionRetentions({ team: pbks, keptIds: [marco.id], players: opening.players, season: 2027 }).valid);
assert.ok(!isPlayerAuctionEligible(opening.players[marco.id]));
assert.ok(Object.values(createInternationalCareer(2027, opening.players).profiles).some((profile) => profile.fullPlayerId === marco.id));
assert.equal(buildIplRetirementNews(opening.players, () => "Punjab Kings", "2026-11-17").length, 0);
const [news] = buildIplRetirementNews(opening.players, () => "Punjab Kings", announcedOn);
assert.match(news.title, /Marco Jansen retires/);
assert.match(news.content, /international commitments/);
assert.equal(news.teamId, "PBKS");
console.log("IPL retirement verified: opening retention, eligibility, history, domestic and international pools, and different news stories.");

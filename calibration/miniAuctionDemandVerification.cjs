// node scripts/runCalibration.cjs calibration/miniAuctionDemandVerification.cjs
const assert = require("node:assert/strict");
const {
  battingOptions, contractEvidence, developmentValue, missedOptions, preferredVacancy, recruitmentCase, recruitmentPlaces, tacticalDemand,
} = require("../lib/logic/miniAuctionDemand");
const { removeUnavailableTargets } = require("../lib/logic/auctionRecruitment");
const { priceMiniOptions } = require("../lib/logic/miniAuctionValuation");

const prospect = {
  id: "challenger", name: "Test prospect", role: "WK-Batsman", nationality: "Indian", age: 21,
  currentBatting: 76, potentialBatting: 88, currentBowling: 0, potentialBowling: 0,
  battingAggression: 88, deathBatting: 61, hasBattedAt5: true, isFinisher: true,
  bowlingUsage: "does_not_bowl", isWicketkeeper: true, registrationSeason: 2032,
  iplHistory: [], basePrice: 30,
};
const overseas = { ...prospect, id: "overseas", nationality: "Overseas" };
const local = { ...prospect, id: "local" };
const ranks = { world: .5, role: .55, pool: .73, potential: .87, domesticity: .65, quality: 76, ceiling: 87 };
const option = p => recruitmentCase(p, [], [], ranks, 82, 0, 0, 1, .5);
assert.equal(option(prospect).score, option({ ...prospect, id: "other", name: "Another name" }).score);
assert.ok(developmentValue(prospect, ranks, 82) > developmentValue({ ...prospect, age: 30 }, ranks, 82));
assert.equal(developmentValue(prospect, ranks, 76), 0);
assert.ok(developmentValue(prospect, { ...ranks, potential: .6 }, 82) < developmentValue(prospect, ranks, 82));
assert.equal(tacticalDemand(prospect, [], []).advantage, tacticalDemand(prospect, [overseas], []).advantage);
assert.ok(tacticalDemand(prospect, [local], []).advantage < tacticalDemand(prospect, [], []).advantage);
assert.ok(tacticalDemand(overseas, [], [local]).advantage < tacticalDemand(overseas, [], []).advantage);
const allRounder = { ...prospect, role: "All-Rounder", isWicketkeeper: false, currentBowling: 74 };
const dual = usage => tacticalDemand({ ...allRounder, bowlingUsage: usage }, [], []).dual;
assert.equal(dual("does_not_bowl"), 0);
assert.ok(dual("part_time") < dual("regular"));
const battingGroup = imports => Array.from({ length: 7 }, (_, i) => ({
  ...prospect, id: "batter" + i, currentBatting: 83 - i * 2, nationality: i < imports ? "Overseas" : "Indian",
}));
const optionValue = n => battingOptions(prospect, battingGroup(n), [], 83).core;
assert.equal(optionValue(0), 0);
assert.ok(optionValue(3) > optionValue(1));
assert.ok(optionValue(1) > 0);

const previous = (price, seasonStats, season = "2031", purseLakhs = 13000) => ({
  ...prospect, iplHistory: [{ season, teamId: "previous-club", price, seasonStats, purseLakhs }],
});
const littleUse = { matches: 2, runs: 11, wickets: 0 };
const established = { matches: 14, runs: 450, wickets: 0 };
assert.equal(contractEvidence(prospect, 1), 1);
assert.equal(contractEvidence(previous(1200, undefined), 1), 1);
assert.ok(contractEvidence({ ...previous(1200, undefined), iplStats: { matches: 0 } }, 1) < 1);
assert.ok(contractEvidence(previous(1400, { matches: 0, runs: 0, wickets: 0 }), 1) > 0);
assert.equal(contractEvidence(previous(1200, littleUse, "2029"), 1), 1);
assert.ok(contractEvidence(previous(1200, littleUse), 1) < contractEvidence(previous(100, littleUse), 1));
assert.ok(contractEvidence(previous(1200, littleUse), 1) < contractEvidence(previous(1200, established), 1));
assert.equal(contractEvidence(previous(600, littleUse), 1), contractEvidence(previous(900, littleUse, "2031", 19500), 1.5));

// Four eligible local specialists, two vacancies. A bowler can take only
// one of those places, irrespective of the order in which they come up.
const seam = { ...local, id: "seam", role: "Pace Bowler", isWicketkeeper: false, currentBowling: 81 };
const fourLocals = Array.from({length: 4}, (_, i) => ({ ...local, id: "specialist-" + i }));
const core = fourLocals.concat(Array.from({length: 19}, (_, i) => ({...seam, id: "incumbent-" + i})));
const slots = recruitmentPlaces(core, 25, 1);
assert.ok(slots.contested(seam, 1));
assert.ok(!slots.contested(local, 1));
assert.ok(slots.take(seam));
assert.ok(!slots.take(seam));
assert.ok(!slots.take(overseas));
assert.ok(slots.take(local));
assert.ok(!slots.fits(local));
const reverse = recruitmentPlaces(core, 25, 1);
assert.ok(reverse.take(local) && reverse.take(seam));
const lastImport = recruitmentPlaces(core, 26, 1);
assert.ok(lastImport.take(overseas) && !lastImport.fits(overseas) && lastImport.fits(seam));
const noImports = recruitmentPlaces(core, 25, 0);
assert.ok(!noImports.fits(overseas) && noImports.fits(seam));
const retired = recruitmentPlaces([{...core[0], isIplRetired:true}, ...core.slice(1)], 25, 2);
assert.ok(!retired.fits(seam) && retired.fits(local));
assert.equal(core.length, 23);
const players = { local, overseas, cover: { ...overseas, id: "cover", role: "Pace Bowler" } };
const targets = [
  { id: "overseas", score: .9, role: "keeper" },
  { id: "local", score: .8, role: "keeper" },
  { id: "cover", score: .7, role: "seam" },
];
const wait = (list, player, slots, imports) => preferredVacancy(list, players, player, [], [], slots, imports);
assert.equal(wait(targets.slice(0, 2), prospect, 2, 2), undefined);
assert.equal(wait(targets, prospect, 2, 2), "cover");
assert.equal(wait(targets, { ...overseas, id: "spare" }, 3, 1), "overseas");
assert.equal(wait(targets, prospect, 3, 1), undefined);
assert.equal(wait(targets, overseas, 1, 1), undefined);
assert.equal(wait([], prospect, 1, 1), undefined);
assert.equal(preferredVacancy(targets, players, prospect, [], [], 1, 2, .97), undefined);
const opener = {
  ...local, id: "opener", role: "Batsman", isOpener: true, isFinisher: false,
  isWicketkeeper: false, hasBattedAt5: false
};
const middle = { ...opener, id: "middle", isOpener: false, hasBattedAt5: true };
const gap = [{ id: middle.id, score: .9, role: "middle" }];
const filled = { ...middle, id: "another" };
assert.equal(preferredVacancy(gap, { middle }, prospect, [opener], [opener.id], 1, 1), middle.id);
assert.equal(preferredVacancy(gap, { middle }, prospect, [filled], [filled.id], 1, 1), undefined);
const lost = ids => missedOptions(prospect, [], ids, targets, []);
assert.equal(lost([]), 0);
assert.ok(lost(["overseas"]) > 0);
assert.equal(lost(["overseas"]), lost(["local", "overseas"]));
assert.ok(lost(["overseas"]) > missedOptions(prospect, [], ["overseas"], targets, targets.slice(1)));
assert.equal(missedOptions(prospect, [local], ["overseas", "local"], targets, []), 0);
const boards = { team: { needs: [], prospects: [], opportunities: targets } };
const restored = JSON.parse(JSON.stringify(boards));
assert.deepEqual(restored, boards);
assert.deepEqual(removeUnavailableTargets(restored, new Set(["local"])).team.opportunities,
  targets.filter(t => t.id !== "local"));
assert.equal(boards.team.opportunities.length, 3);
// The same specialist can command a larger fraction of a small purse when
// he is the only remaining upgrade. Previous failures matter only once.
const squad = [...battingGroup(3), ...Array.from({length: 15}, (_, i) => ({
  ...middle, id: "reserve" + i, currentBatting: 65
}))];
const bid = {
  p: prospect, squad, sold: [], pool: [],
  plan: {finance: {scale: 1, preferredSize: 23}, assessments: {challenger: {market: ranks, projection: 82}}},
  batCase: battingOptions(prospect, squad, [], 82), traitsInDemand: tacticalDemand(prospect, squad, []),
  strategic: option(prospect), potential: .7, distinction: .55, evidence: 1,
  starter: true, starterNeed: true, shortOfCover: true, specialist: false, target: false,
  unrestricted: false, pathway: true, succession: 0, impact: .7, gap: 4, alternatives: 1,
  lost: 0, otherNeeds: 0, fair: 150, strength: .6, ageRisk: .01, heat: .3, risk: .6,
  tastes: .5, youth: .6, backing: .65, aggression: 1, free: 700,
};
const value = adjustments => priceMiniOptions(250, { ...bid, ...adjustments });
assert.ok(value({}) > value({otherNeeds: 3}));
assert.ok(value({lost: .8}) > value({}));
assert.equal(value({}), value({p: {...prospect, name: "No special treatment"}}));
assert.ok(value({evidence: .25}) < value({}));
// A realistic two-place auction can have one mandatory batting slot.
// Check actual offers before and after the best spin upgrade leaves.
const { buildBoards, bowlingAllocation } = require("../lib/logic/auctionRecruitment");
const regular = {...allRounder, bowlingUsage: "regular"};
const specialistAttack = Array.from({length: 6}, (_,i) => ({...seam, bowlingUsage: "frontline", id: "quick-" + i}));
assert.equal(bowlingAllocation([...specialistAttack, regular], 0, regular).workload, 0);
assert.equal(bowlingAllocation([regular, ...specialistAttack.slice(0,3)], 0, regular).workload, 4);
const occasional = {...regular, bowlingUsage: "part_time"};
assert.equal(bowlingAllocation([occasional], 0, occasional).workload, 2);
assert.equal(bowlingAllocation([prospect], 0, prospect).workload, 0);
const { priceAuctionLot } = require("../lib/logic/auctionPricing");
const data = require("./results/league-realism-input.json");
const available = data.players.filter(p => p.nationality === "Indian" && !p.isIplRetired);
const XI = [
  ...available.filter(p => ["Batsman", "WK-Batsman"].includes(p.role) && p.currentBatting >= 78).slice(0, 4),
  ...available.filter(p => p.role === "All-Rounder" && p.currentBatting >= 74).slice(0, 6),
  ...available.filter(p => p.role === "Pace Bowler" && p.currentBowling >= 74).slice(0, 8),
];
assert.equal(XI.length, 18);
const team = { ...data.teams[0], squad: XI.map(p => p.id), minSquadSize: 18, maxSquadSize: 20,
  totalPurse: 13000, remainingPurse: 2950, overseasPlayersMax: 8, overseasPlayersCurrent: 0 };
const makeBowler = (id, ability) => ({
  ...available.find(p => p.role === "Spin Bowler"), id, name: id,
  currentBowling: ability, potentialBowling: ability, currentBatting: 25, potentialBatting: 30,
  basePrice: 50, isRetained: false, age: 26, currentTeamId: null, iplHistory: [],
});
const premium = makeBowler("premium", 93);
const depth = makeBowler("depth", 69);
const roster = Object.fromEntries([...XI, premium, depth, local].map(p => [p.id,p]));
const board = buildBoards({ [team.id]: team }, roster, [depth.id, premium.id, local.id], true, undefined, "places-test");
const plan = board[team.id];
Object.assign(plan, { allOut: undefined, commitment: undefined, specialistTarget: undefined, opportunities: [],
  needs: [{role: "Spin", first: true, before: 0, desired: 87, options: [premium.id, depth.id], budget: 1200}] });
const offer = (p, remaining, club = team) => priceAuctionLot(board, club, p, roster, {
  auctionType:"mini", soldPlayerIds:[], remainingPlayerIds:remaining, totalLots:3, currentLotIndex:0,
}, 50, 1);
assert.equal(offer(depth, [premium.id, local.id]).reason, "waiting");
assert.notEqual(offer(depth, [local.id]).reason, "waiting");
assert.notEqual(offer(local, [premium.id, depth.id]).reason, "waiting");
assert.ok(offer(premium, [depth.id, local.id]).ceiling > premium.basePrice);
assert.equal(offer(premium, [local.id], {...team, maxSquadSize: 19}).ceiling, 0);
const { reserveForSquad, canTeamAffordBid } = require("../lib/logic/auctionRules");
assert.equal(reserveForSquad(team, XI, "planned", premium), 50);
assert.equal(reserveForSquad(team, XI, "planned", local), 0);
const smallPurse = {...team, remainingPurse: 700};
const bidLimit = offer(premium, [local.id], smallPurse).ceiling;
assert.equal(bidLimit, 650);
assert.ok(canTeamAffordBid(smallPurse, bidLimit, roster, "planned", premium));
assert.ok(!canTeamAffordBid(smallPurse, bidLimit + 1, roster, "planned", premium));
assert.equal(XI.length, 18);
const leader = {...premium, id: "ben-stokes", nationality: "Overseas", captaincy: 92};
const openingPlan = (id, season, mini = true, player = leader) => buildBoards(
  {[id]: {...team, id}}, {...roster, [leader.id]: player}, [leader.id, local.id], mini,
  undefined, "leadership-test", {season, releases: {}},
)[id];
const opening = openingPlan("KKR", 2027);
assert.equal(opening.allOut, leader.id);
assert.equal(opening.commitment, "All-out");
assert.ok(opening.limit < team.remainingPurse);
assert.equal(openingPlan("KKR", 2029).leadershipTarget, undefined);
assert.equal(openingPlan("KKR", 2027, false).leadershipTarget, undefined);
assert.equal(openingPlan("MI", 2027).leadershipTarget, undefined);
assert.notEqual(openingPlan("MI", 2027).allOut, leader.id);
assert.equal(openingPlan("KKR", 2027, true, {...leader, currentTeamId: "MI"}).leadershipTarget, undefined);
const ordinary = {...bid, target:false, free:2000};
assert.ok(value({...ordinary, alternatives:0}) > value({...ordinary, alternatives:6}));
assert.equal(ordinary.plan.allOut, undefined);
const lostSpinner = { ...premium, id: "lost-spinner", currentTeamId: "rival" };
const fallbackRoster = { ...roster, [lostSpinner.id]: lostSpinner };
const fallbackBoard = { [team.id]: { ...plan, allOut: lostSpinner.id, commitment: "All-out" } };
const afterSale = p => priceAuctionLot(fallbackBoard, team, p, fallbackRoster, {
  auctionType: "mini", soldPlayerIds: [lostSpinner.id], remainingPlayerIds: [local.id],
  totalLots: 3, currentLotIndex: 1,
}, 50, 1);
assert.equal(afterSale(premium).opportunity, "fallback");
assert.notEqual(afterSale(depth).opportunity, "fallback");
console.log("Verified player-independent valuation, squad fit, role coverage, reserved places and persisted alternatives.");

import assert from "node:assert/strict";
import { applyOpeningAbility } from "../lib/data/openingRatings";
import { applyAuctionMarketRatings, createAuctionMarketProfile, isPlayerAuctionEligible } from "../lib/logic/auctionMarket";
import { withOpeningRoster } from "../lib/supabase/fetchPlayers";
import { correctBenStokesIplHistory } from "../lib/logic/playerHistory";
import { isIplAuctionWithdrawn } from "../lib/logic/matchAvailability";
import type { Player } from "../lib/types";

const stokes = {id:"ben-stokes", iplHistory:[
  {season:"2027",teamId:"KKR",price:1800}, {season:"2020",teamId:"UNSOLD",price:0},
  {season:"2019",teamId:"RR",price:1250,seasonStats:{matches:5}},
]} as unknown as Player;
const restoredStokes = correctBenStokesIplHistory(stokes);
assert.deepEqual(restoredStokes.iplHistory.map(({season,teamId,price})=>[season,teamId,price]),
  [["2027","KKR",1800],["2023","CSK",1625],["2021","RR",1250],["2020","RR",1250],
    ["2019","RR",1250],["2018","RR",1250],["2017","RPS",1450]]);
assert.equal(restoredStokes.iplHistory.find(h=>h.season==="2019")?.seasonStats?.matches,5);
assert.deepEqual(correctBenStokesIplHistory(restoredStokes),restoredStokes);

const prospect = {
  id: "prospect", role: "Batsman", currentBatting: 71, currentBowling: 40,
  potentialBatting: 94, potentialBowling: 50, careerState: { origin: "generated" },
} as Player;
const baseline = createAuctionMarketProfile([{ ...prospect, currentBatting: 85 }]);
const opening = applyAuctionMarketRatings({ prospect }, baseline, true).prospect;
const later = applyAuctionMarketRatings({ prospect }, baseline, false).prospect;
assert.equal(opening.auctionBattingRating, 71);
assert.ok((opening.auctionRating ?? Infinity) <= 71);
assert.equal(opening.potentialBatting, 94);
assert.ok((later.auctionBattingRating ?? 0) > 71);
assert.equal(applyOpeningAbility({ ...prospect, id: "pathum-nissanka", currentBatting: 82 }).currentBatting, 75);
for (const id of ["pathum-nissanka", "kusal-mendis"]) {
  for (const year of [2027, 2028, 2029]) assert.ok(isIplAuctionWithdrawn(id, year));
  assert.ok(!isIplAuctionWithdrawn(id, 2030));
}
assert.ok(isIplAuctionWithdrawn("jacob-bethell", 2027));
assert.ok(!isIplAuctionWithdrawn("jacob-bethell", 2028));
const farooqi = { ...prospect, id: "fazalhaq-farooqi", role: "Pace Bowler", currentBatting: 35, currentBowling: 81, potentialBowling: 84 } as Player;
assert.equal(applyOpeningAbility(farooqi).currentBowling, 78);
assert.equal(applyOpeningAbility(farooqi).potentialBowling, 84);
assert.equal(applyOpeningAbility({ ...farooqi, currentBowling: 76 }).currentBowling, 76);
const ghazanfar = {...prospect,id:"allah-ghazanfar",role:"Spin Bowler",currentBowling:76,potentialBowling:90} as Player;
assert.equal(applyOpeningAbility(ghazanfar).potentialBowling,85);
assert.equal(applyOpeningAbility(ghazanfar).currentBowling,76);
assert.equal(applyOpeningAbility({...ghazanfar,potentialBowling:82}).potentialBowling,82);

const emptyHope = { ...prospect, id: "shai-hope", name: "Shai Hope", role: "WK-Batsman",
  currentBatting: 0, potentialBatting: 0, currentBowling: 0, potentialBowling: 0,
  iplHistory: [], isWicketkeeper: true, nationality: "Overseas" } as Player;
const openingHope = (p: Player) => withOpeningRoster([p]).find(q => q.id === p.id)!;
assert.ok(isPlayerAuctionEligible(openingHope(emptyHope)));
assert.equal(openingHope({...emptyHope, currentBatting: 81, potentialBatting: 82}).currentBatting, 81);
const saharan = { ...prospect, id: "uday-saharan", name: "Uday Saharan", nationality: "Indian",
  currentBatting: 66, potentialBatting: 80, iplHistory: [] } as Player;
for (const p of [applyOpeningAbility(saharan), withOpeningRoster([saharan]).find(q => q.id === saharan.id)!]) {
  assert.equal(p.currentBatting, 73);
  assert.equal(p.potentialBatting, 85);
  assert.equal(p.currentBowling, saharan.currentBowling);
  assert.ok(isPlayerAuctionEligible(p));
}
for (const id of ["wanindu-hasaranga", "matt-henry", "riley-meredith"]) {
  assert.ok(isIplAuctionWithdrawn(id, 2027));
  assert.ok(!isIplAuctionWithdrawn(id, 2028));
}

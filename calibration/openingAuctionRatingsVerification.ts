import assert from "node:assert/strict";
import { applyOpeningAbility } from "../lib/data/openingRatings";
import { applyAuctionMarketRatings, createAuctionMarketProfile } from "../lib/logic/auctionMarket";
import { isIplAuctionWithdrawn } from "../lib/logic/matchAvailability";
import type { Player } from "../lib/types";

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
const ghazanfar = {...prospect,id:"allah-ghazanfar",role:"Spin Bowler",currentBowling:76,potentialBowling:90} as Player;
assert.equal(applyOpeningAbility(ghazanfar).potentialBowling,85);
assert.equal(applyOpeningAbility(ghazanfar).currentBowling,76);
assert.equal(applyOpeningAbility({...ghazanfar,potentialBowling:82}).potentialBowling,82);

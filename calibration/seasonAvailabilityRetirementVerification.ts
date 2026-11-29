import assert from "node:assert/strict";
import type { Player } from "../lib/types";
import type { AvailabilityPeriod } from "../lib/logic/matchAvailability";
import { generateSeasonAvailability, reviewSeasonAvailability } from "../lib/logic/seasonAvailabilityReview";

const player = { id: "player", name: "Example player", nationality: "Overseas", country: "Australia", isCapped: true,
  currentBatting: 85, currentBowling: 90, role: "Pace Bowler" } as Player;
const reason = "Preparing for international commitments";
const seasons = (isT20IRetired: boolean) => Array.from({ length: 100 }, (_, seed) =>
  generateSeasonAvailability({ season: 2028, seed: String(seed), players: { player: { ...player, isT20IRetired } },
    activeInjuries: {}, injuryHistory: [] })).flat();
assert(seasons(false).some(period => period.reason === reason));
assert(!seasons(true).some(period => period.reason === reason));
const period: AvailabilityPeriod = { id: "late", playerId: player.id, season: 2028, reason, status: "confirmed", endsOn: "2028-04-01" };
const roster = { player: { ...player, isT20IRetired: true } };
assert.equal(reviewSeasonAvailability([period], 2028, "2027-12-01", {}, [], undefined, roster)[0].status, "cleared");
const injury = { ...period, reason: "Rehabilitation" } as const;
assert.equal(reviewSeasonAvailability([injury], 2028, "2027-12-01", {}, [], undefined, roster)[0], injury);
console.log("Retired internationals are excluded from new and saved international availability restrictions.");

import assert from "node:assert/strict";
import type { Team } from "../lib/types";
import type { StaffSeasonReview } from "../lib/logic/staffPerformanceReview";
import { reviewCaptain } from "../lib/logic/captaincyReview";

const team = { id: "RCB", captainContinuityId: "captain", squad: ["captain"] } as Team;
const bad = { season: 2030, teamId: "RCB", expectedPosition: 3, finalPosition: 9, effectivePressure: 80 } as StaffSeasonReview;
const first = reviewCaptain(team, bad, false)!;
assert.equal(first.replace, false, "One poor season does not remove a captain");
assert.equal(first.poorSeasons, 1);
const second = reviewCaptain({ ...team, captainReview: first }, { ...bad, season: 2031 }, false)!;
assert.equal(second.replace, true, "Consecutive poor seasons create a succession decision");
assert.equal(reviewCaptain({ ...team, captainReview: first }, { ...bad, season: 2031 }, true)!.replace, false, "Recent title protects captain");
assert.equal(reviewCaptain({ ...team, captainReview: first }, { ...bad, season: 2031, expectedPosition: 9 }, false)!.poorSeasons, 0, "Meeting modest expectations is not underperformance");
assert.equal(reviewCaptain({ ...team, captainContinuityId: "new", captainReview: first }, { ...bad, season: 2031 }, false)!.replace, false, "A new captain does not inherit the previous captain's pressure");
assert.deepEqual(reviewCaptain({ ...team, captainReview: second }, { ...bad, season: 2031 }, false), second, "Repeated review is idempotent");
console.log("Captaincy review checks passed.");

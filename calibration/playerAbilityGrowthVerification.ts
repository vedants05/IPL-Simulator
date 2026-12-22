import assert from "node:assert/strict";
import {
  calculateBattingSeasonPerformance,
  calculateBowlingSeasonPerformance,
  createScoutingGeneratedPlayer,
  developPlayerAfterSeason,
  normalizeCareerSeasonPerformance,
} from "../lib/logic/careerLifecycle";
import { setActiveWorldRules } from "../lib/logic/worldRules";

const generated = createScoutingGeneratedPlayer({
  index: 0, season: 2035, seed: "ability-growth", players: {},
  nationality: "Indian", country: "India", preferredRole: "PACE",
});
const bowler = { ...generated, age: 25, currentBowling: 89, potentialBowling: 89, careerState: undefined };
const excellent = { matches: 14, oversBowled: 56, wickets: 25, runsConceded: 420, runs: 0, balls: 0 };
const develop = (player: typeof generated, stats = excellent, season = 2035) =>
  developPlayerAfterSeason(player, stats, season, "ability-growth");
const potential = (player: typeof generated) => player.potentialBowling + player.careerState!.potentialBowlingBank;

const first = develop(bowler);
assert.deepEqual([first.currentBowling, first.potentialBowling], [89, 89]);
assert.ok(potential(first)>89 && potential(first)<90);
assert.equal(develop(first), first);
const saved = JSON.parse(JSON.stringify(first)) as typeof first;
const review = saved.careerState?.latestDevelopment;
assert.equal(review?.season, 2035);
assert.equal(review?.bowling.abilityChange, 0);
assert.equal(review?.bowling.potentialChange, 0);
assert.equal(review?.bowling.atAbilityCeiling, true);
assert.ok((review?.bowling.performanceGrowth ?? 0) > 0);
assert.ok((review?.bowling.potentialGrowth ?? 0) > 0);
const second = develop({ ...saved, age: 26 }, excellent, 2036);
assert.deepEqual([second.currentBowling, second.potentialBowling], [90, 90]);
assert.equal(second.careerState?.latestDevelopment?.season, 2036);
assert.equal(second.careerState?.consecutiveExcellentBowlingSeasons, 2);
const firstStreakSeason = develop({
  ...saved, age: 26, careerState: { ...saved.careerState!, consecutiveExcellentBowlingSeasons: 0 },
}, excellent, 2036);
assert.ok(potential(second) > potential(firstStreakSeason));
assert.ok(potential(develop({ ...bowler, age: 32 })) > 89);
assert.equal(potential(develop({ ...bowler, age: 35 })), 89);

const withAward = developPlayerAfterSeason(bowler, { ...excellent, wonPurpleCap: true }, 2035, "ability-growth");
assert.ok(potential(withAward) > potential(first));
setActiveWorldRules({ playerGrowthPercent: 0 });
assert.equal(potential(develop(bowler)), 89);
setActiveWorldRules({ playerGrowthPercent: 400 });
assert.ok(Math.abs((potential(develop(bowler)) - 89) - 2 * (potential(first) - 89)) < 1e-8);
setActiveWorldRules(undefined);

let ceiling = { ...bowler, currentBowling: 98, potentialBowling: 99 } as typeof generated;
for (let season = 2035; season < 2040; season++) {
  ceiling = develop({ ...ceiling, age: 25 + season - 2035 }, excellent, season);
}
assert.ok(ceiling.currentBowling < 98, "25 wickets at 7.5 does not sustain a near-perfect rating");
const historic = { ...excellent, wickets: 32, runsConceded: 302 };
ceiling = { ...bowler, currentBowling: 98, potentialBowling: 98 };
for (let season = 2035; season < 2042; season++) {
  ceiling = develop({ ...ceiling, age: 21 + season - 2035 }, historic, season);
  if (season === 2035) assert.equal(potential(ceiling), 98);
}
assert.deepEqual([ceiling.currentBowling, ceiling.potentialBowling], [99, 99]);
assert.equal(ceiling.careerState?.potentialBowlingBank, 0);
assert.equal(ceiling.careerState?.bowlingDevelopmentBank, 0);

const bad = { ...excellent, wickets: 1, runsConceded: 500 };
const prospect = { ...bowler, age: 21, currentBowling: 75, potentialBowling: 90 };
const poorSeason = develop(prospect, bad);
assert.equal(poorSeason.potentialBowling, 90);
assert.ok(potential(poorSeason) > 89.75);
const poorRepeat = develop({ ...poorSeason, age: 22 }, bad, 2036);
assert.ok(potential(poorSeason) - potential(poorRepeat) > 90 - potential(poorSeason));
const limited = { ...bad, runsConceded: 100 };
assert.ok(Math.abs(potential(develop(prospect, { ...limited, oversBowled: 11.5 }))
  - potential(develop(prospect, { ...limited, oversBowled: 12 }))) < 0.05);

const cameo = { ...excellent, battingInnings: 12, runs: 200, balls: 110, dismissals: 7 };
assert.ok(calculateBattingSeasonPerformance({ ...cameo, battingPositionSum: 84 }, bowler)
  > calculateBattingSeasonPerformance({ ...cameo, battingPositionSum: 24 }, bowler));
const phase = { ...excellent, bowlingPhaseBalls: 336, developmentDotBallSample: 336, developmentDotBalls: 145 };
assert.ok(calculateBowlingSeasonPerformance({ ...phase, bowlingExpectedRuns: 548.8 })
  > calculateBowlingSeasonPerformance({ ...phase, bowlingExpectedRuns: 425.6 }));
assert.ok(calculateBowlingSeasonPerformance(phase)
  > calculateBowlingSeasonPerformance({ ...phase, developmentDotBalls: 90 }));
const restored = normalizeCareerSeasonPerformance({ [bowler.id]: phase })[bowler.id];
assert.equal(calculateBowlingSeasonPerformance(restored), calculateBowlingSeasonPerformance(phase));
assert.equal(normalizeCareerSeasonPerformance({ [bowler.id]: excellent })[bowler.id].dismissals, undefined);
console.log("Ability growth passed: role context, sample size, setbacks, streaks, awards, settings, age, ceilings and old saves.");

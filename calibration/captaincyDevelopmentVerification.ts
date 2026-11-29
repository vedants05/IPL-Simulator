import assert from "node:assert/strict";
import type { Player } from "../lib/types";
import { calculateCaptaincyDevelopment, captaincyAptitude, captaincyDevelopmentTarget, recordedCaptaincyExperience,
  reconcileCaptaincyDevelopment } from "../lib/logic/captaincyDevelopment";
import { developPlayerAfterSeason, initializeCareerPlayers, initializePlayerCareerState } from "../lib/logic/careerLifecycle";

const veteran = { id: "veteran", name: "Veteran", role: "Batsman", age: 29, nationality: "Indian", currentBatting: 88,
  currentBowling: 10, potentialBatting: 92, potentialBowling: 10, captaincy: 50, reputation: 8,
  iplStats: { matches: 100 }, careerStats: { batting: { matches: 150 }, bowling: { matches: 80 } },
} as Player;
const old = { ...veteran, careerState: initializePlayerCareerState(veteran, 2030) };
const migrated = reconcileCaptaincyDevelopment(old);
assert.ok(migrated.captaincy! >= 70);
assert.equal(recordedCaptaincyExperience(old), 150, "Overlapping competitions must not be added together");
assert.deepEqual(reconcileCaptaincyDevelopment(migrated), migrated, "Catch-up runs only once");
assert.deepEqual(reconcileCaptaincyDevelopment(JSON.parse(JSON.stringify(migrated))), JSON.parse(JSON.stringify(migrated)), "Reload preserves aptitude and migration");
assert.equal(reconcileCaptaincyDevelopment({ ...old, captaincy: 94 }).captaincy, 94, "Never reduce established leaders");
assert.equal(reconcileCaptaincyDevelopment({ ...old, currentBatting: 70 }).captaincy, 50, "Veteran age alone does not confer the star-player floor");
assert.equal(reconcileCaptaincyDevelopment({ ...old, careerStats: { ...old.careerStats,
  batting: { ...old.careerStats.batting, matches: 0 }, bowling: { ...old.careerStats.bowling, matches: 0 } },
  iplStats: { ...old.iplStats!, matches: 0 } }).captaincy, 50, "No invented playing experience");
const cohort = Array.from({ length: 100 }, (_, index) => reconcileCaptaincyDevelopment({ ...old, id: `veteran-${index}` }));
assert.ok(cohort.every(player => player.captaincy! >= 70));
assert.ok(cohort.some(player => player.captaincy! >= 80), "Some non-captains are already strong leadership candidates");
assert.ok(cohort.some(player => player.captaincy! <= 73), "Aptitude keeps competent and outstanding candidates distinct");
assert.equal(captaincyAptitude("stable"), captaincyAptitude("stable"));
const input = { captaincy: 80, age: 29, ability: 88, matches: 14, teamMatches: 14, careerMatches: 150, aptitude: 0.95 };
assert.ok(calculateCaptaincyDevelopment(input) > 0, "A non-captain can continue beyond 80");
assert.equal(calculateCaptaincyDevelopment({ ...input, matches: 0 }), 0, "Unused players do not receive fictional appearances");
assert.ok(calculateCaptaincyDevelopment({ ...input, matches: 2 }) < calculateCaptaincyDevelopment(input));
assert.ok(captaincyDevelopmentTarget(88, 150, 0.95, 70) > captaincyDevelopmentTarget(88, 150, 0.95));
const career = (aptitude: number, leadership: "none" | "captain" | "vice") => {
  let rating = 42, bank = 0;
  const values: number[] = [];
  for (let season = 1; season <= 16; season++) {
    const delta = calculateCaptaincyDevelopment({ captaincy: rating, age: 19 + season, ability: 88,
      matches: 14, teamMatches: 14, careerMatches: season * 14, aptitude,
      matchesCaptained: leadership === "captain" ? 14 : 0, matchesViceCaptained: leadership === "vice" ? 14 : 0,
      careerMatchesCaptained: leadership === "captain" ? season * 14 : 0,
      careerMatchesViceCaptained: leadership === "vice" ? season * 14 : 0 });
    bank += delta;
    const gain = Math.floor(bank); bank -= gain;
    rating = Math.min(95, Math.max(season * 14 >= 80 ? 70 : 0, rating + gain));
    values.push(rating);
  }
  return values;
};
const regular = career(0.95, "none"), captain = career(0.95, "captain"), vice = career(0.95, "vice");
assert.ok(regular[15] >= 80 && regular[15] < 90);
assert.ok(captain[15] >= 90 && captain[15] > regular[15]);
assert.ok(vice[15] > regular[15]);
assert.ok(career(0.05, "none")[15] < 80);
const normalized = initializeCareerPlayers({ veteran }, 2030).veteran;
assert.ok(normalized.captaincy! >= 70, "Real save initialization applies catch-up");
const stats = { matches: 14, teamMatches: 14, runs: 500, balls: 330, wickets: 0, runsConceded: 0, oversBowled: 0, matchesCaptained: 14 };
const developed = developPlayerAfterSeason(normalized, stats, 2031, "captaincy-test");
assert.equal(developed.careerState?.captaincyMatchesPlayed, 14);
assert.equal(developed.careerState?.captaincyMatchesLed, 14);
assert.deepEqual(developPlayerAfterSeason(developed, stats, 2031, "captaincy-test"), developed, "Repeated season processing cannot award twice");
assert.deepEqual(developed.careerState?.ratingHistory.filter(entry => entry.season < 2031), normalized.careerState?.ratingHistory, "Migration and development preserve past rating history");
console.log(JSON.stringify({ result: "Captaincy development passed", regular, vice, captain,
  veteranRange: [Math.min(...cohort.map(player => player.captaincy!)), Math.max(...cohort.map(player => player.captaincy!))] }));

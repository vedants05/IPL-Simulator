import type { Player } from "../types";

// A selection preference in ability points. Current bowling still matters
// as a career winds down, even when the player has hundreds of appearances.
export function paceExperience(p: Player) {
  if (p.role !== "Pace Bowler" || p.nationality !== "Overseas") return 0;
  const matches = (p.iplStats?.matches ?? 0) + .6 * (p.t20iStats?.matches ?? 0);
  const proven = Math.min(1, matches / 75);
  const ready = Math.min(1, Math.max(0, (p.currentBowling - 74) / 4));
  const variety = (p.bowlingHand === "Left-hand" || p.paceSpeedBand === "express") ? 1 : 0;
  // Extra seasons add less once a quick has an established body of work.
  return Math.sqrt(proven) * ready * (2.3 + .8 * variety);
}

// Match selection can use immediate speed even before a player builds an
// international record. Cap the combined edge in a close selection call.
export function paceSelectionBonus(p: Player) {
  if (p.role !== "Pace Bowler" || p.nationality !== "Overseas") return 0;
  const speed = p.paceSpeedBand === "express" ? 2 : p.paceSpeedBand === "fast" ? 1.25 : 0;
  const ready = Math.min(1, Math.max(0, (p.currentBowling - 74) / 4));
  // Give a young quick a route into a close XI when he already bowls at
  // first-team standard. Potential alone never earns the place.
  const emerging = Math.min(1, Math.max(0, (27 - p.age) / 2))
    * Math.min(1, Math.max(0, (p.currentBowling - 78) / 2));
  const phase = Math.max(p.powerplayBowling ?? 50, p.deathBowling ?? 50);
  const specialist = Math.min(1.5, Math.max(0, (phase - 52) / 3));
  return Math.min(4, paceExperience(p) + Math.max(speed, specialist) * ready + emerging * 1.5);
}

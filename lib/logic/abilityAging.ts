import type { Player } from "../types";

export function roleDeclineBase(player: Player, skill: "batting" | "bowling"): number {
  if (skill === "bowling") {
    if (player.role === "Spin Bowler" || (player.role === "All-Rounder" && player.bowlingStyle === "Spinner")) return 0.72;
    if (player.role === "Pace Bowler" || (player.role === "All-Rounder" && player.bowlingStyle === "Pacer")) return 1.16;
    return 0.9;
  }
  if (player.role === "WK-Batsman") return 1.05;
  return 0.92;
}

export function agingDecline(age: number): number {
  const yearsIntoDecline = Math.max(0, age - 32);
  return 0.15 * ((1.32 ** yearsIntoDecline - 1) / 0.32);
}

import type { Player, PlayerCareerRatingHistoryEntry } from "@/lib/types";
import { projectSkill } from "./abilityAging";

export type PlayerCareerStage = "Young Prospect" | "Developing" | "Approaching Peak" | "At Peak" | "Slowing Down" | "Twilight";

export interface CareerStageSeason {
  season: number;
  matches: number;
  runs: number;
  wickets: number;
}

function roleRating(role: Player["role"], batting: number, bowling: number): number {
  if (role === "Pace Bowler" || role === "Spin Bowler") return bowling;
  if (role === "All-Rounder") return (batting + bowling) / 2;
  return batting;
}

function seasonPerformance(role: Player["role"], season: CareerStageSeason): number {
  const runsPerMatch = season.runs / season.matches;
  const wicketsPerMatch = season.wickets / season.matches;
  if (role === "Pace Bowler" || role === "Spin Bowler") return wicketsPerMatch;
  if (role === "All-Rounder") return runsPerMatch / 60 + wicketsPerMatch / 2;
  return runsPerMatch / 30;
}

export function summarizeCareerSeasons(player: Player, seasons: CareerStageSeason[]) {
  const played = seasons.filter((season) => season.matches > 0).sort((a, b) => a.season - b.season);
  const established = played.filter((season) => season.matches >= 5);
  const comparable = established.length >= 2 ? established : played;
  const ranked = [...comparable].sort((a, b) => seasonPerformance(player.role, b) - seasonPerformance(player.role, a) || a.season - b.season);
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];
  const distinct = best && worst && seasonPerformance(player.role, best) !== seasonPerformance(player.role, worst);
  return { played, best: distinct ? best : undefined, worst: distinct ? worst : undefined };
}

export function careerAbilityComment(player: Player): string {
  const review = player.careerState?.latestDevelopment;
  if (review) {
    const report = (label: string, delta: number) =>
      label + (delta > 0 ? " improved." : delta < 0 ? " declined." : " held steady.");
    if (player.role === "All-Rounder") {
      return report("Batting", review.batting.abilityChange) + " " + report("Bowling", review.bowling.abilityChange);
    }
    return player.role === "Pace Bowler" || player.role === "Spin Bowler"
      ? report("Bowling", review.bowling.abilityChange) : report("Batting", review.batting.abilityChange);
  }
  const ratings = [...(player.careerState?.ratingHistory ?? [])].sort((a, b) => b.season - a.season);
  // An archived season already contains the post-review rating.
  const previous = ratings.find(row => row.season !== player.careerState?.lastDevelopmentSeason);
  if (!previous) return "Ability trend is still taking shape.";
  const change = roleRating(player.role, player.currentBatting, player.currentBowling) - roleRating(player.role, previous.batting, previous.bowling);
  if (change >= 1) return "Their ability is improving.";
  if (change <= -1) return "Their ability has eased from its recent level.";
  return "Their ability is holding steady.";
}

export function getPlayerCareerStage(player: Player, seasons: CareerStageSeason[]): PlayerCareerStage {
  const current = roleRating(player.role, player.currentBatting, player.currentBowling);
  const potential = roleRating(player.role, player.potentialBatting, player.potentialBowling);
  const headroom = Math.max(0, potential - current);
  const ratings = [...(player.careerState?.ratingHistory ?? [])]
    .sort((a, b) => a.season - b.season);
  const ratingValue = (entry: PlayerCareerRatingHistoryEntry) => roleRating(player.role, entry.batting, entry.bowling);
  const twoSeasonChange = ratings.length >= 3 ? current - ratingValue(ratings[ratings.length - 3]) : null;
  const meaningfulSeasons = seasons.filter((season) => season.matches >= 5)
    .sort((a, b) => a.season - b.season);
  const performance = meaningfulSeasons.map((season) => seasonPerformance(player.role, season));
  const strongSeasons = performance.filter((score) => score >= 0.9).length;
  const recentWeak = performance.length >= 2
    && performance.slice(-2).every((score) => score < 0.85)
    && performance[performance.length - 1] <= performance[performance.length - 2] + 0.05;

  // A widening gap to an old ceiling can reflect decline. Check sustained
  // losses first, including veterans still producing good match totals.
  const review = player.careerState?.latestDevelopment;
  const aging = review ? -roleRating(player.role, review.batting.agingLoss, review.bowling.agingLoss) : 0;
  const last = ratings.at(-2);
  const earlier = ratings.at(-3);
  const sustained = last && earlier && current < ratingValue(last) && ratingValue(last) < ratingValue(earlier);
  if (player.age >= 35 && twoSeasonChange !== null
    && ((twoSeasonChange <= -8 && recentWeak) || (sustained && twoSeasonChange <= -6 && aging >= 2))) return "Twilight";
  if (twoSeasonChange !== null && ((twoSeasonChange <= -4 && recentWeak && player.age >= 29)
    || (sustained && twoSeasonChange <= -2 && aging >= .5))) return "Slowing Down";
  if (aging >= 1 && review && roleRating(player.role, review.batting.abilityChange, review.bowling.abilityChange) < 0)
    return "Slowing Down";
  if (player.age <= 23 && headroom >= 10 && strongSeasons < 2) return "Young Prospect";
  if (headroom >= 3) {
    const upside = roleRating(player.role, projectSkill(player, "batting", 2, undefined, true),
      projectSkill(player, "bowling", 2, undefined, true)) - current;
    if (headroom >= 7 && strongSeasons < 2 && upside >= 1) return "Developing";
    if (upside > 0) return "Approaching Peak";
  }
  return "At Peak";
}

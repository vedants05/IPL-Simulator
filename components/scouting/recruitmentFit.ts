import type { Player } from "@/lib/types";
import { getAuctionRating } from "@/lib/logic/auctionMarket";

const keeperRoles: Record<string, string> = {
  "WK opener": "Opener",
  "WK middle order": "Middle order",
  "WK finisher": "Finisher",
};
const allRounderBattingRoles: Record<string, string> = {
  "Opening all-rounder": "Opener",
  "Finishing all-rounder": "Finisher",
};
const paceRoles: Record<string, Player["paceSpeedBand"]> = {
  "Express pace": "express",
  "Fast bowler": "fast",
  "Fast-medium bowler": "fast_medium",
  "Medium pacer": "medium",
};

export function recruitmentFit(player: Player, role: string): { rating: number; reason: string } | null {
  const bat = player.currentBatting;
  const bowl = player.currentBowling;
  const batter = player.role !== "Pace Bowler" && player.role !== "Spin Bowler";
  const pacer = player.role === "Pace Bowler" || player.bowlingStyle === "Pacer";
  const wrist = player.spinStyle === "leg_spin" || player.spinStyle === "left_arm_wrist_spin";
  const finger = player.spinStyle === "off_spin" || player.spinStyle === "left_arm_orthodox";
  const fit = (rating: number, reason: string) => ({ rating, reason });
  const keeper = player.isWicketkeeper || player.role === "WK-Batsman";
  if (keeperRoles[role]) return keeper ? recruitmentFit(player, keeperRoles[role]) : null;
  if (allRounderBattingRoles[role]) {
    if (player.role !== "All-Rounder") return null;
    const battingFit = recruitmentFit(player, allRounderBattingRoles[role]);
    return battingFit && fit(battingFit.rating * .8 + bowl * .2, battingFit.reason);
  }
  if (paceRoles[role]) return pacer && player.paceSpeedBand === paceRoles[role] && bowl >= 55 ? fit(bowl, role) : null;
  switch (role) {
    case "Any batter": return batter && bat >= 55 ? fit(bat, "Current batting ability") : null;
    case "Any spinner": return player.bowlingStyle === "Spinner" && bowl >= 55 ? fit(bowl, "Spin bowling ability") : null;
    case "Pace all-rounder": return player.role === "All-Rounder" && pacer ? fit(bowl * .6 + bat * .4, "Pace bowling and batting") : null;
    case "Spin all-rounder": return player.role === "All-Rounder" && player.bowlingStyle === "Spinner" ? fit(bowl * .6 + bat * .4, "Spin bowling and batting") : null;
    case "Opener": return batter && bat >= 55 ? fit((player.powerplayBatting ?? bat) + (player.isOpener ? 12 : 0), player.isOpener ? "Listed opener · powerplay batting" : "Projected opener · powerplay batting") : null;
    case "Top order": return batter && bat >= 55 ? fit(bat + (player.isOpener || player.hasBattedAt3 ? 10 : 0), player.isOpener || player.hasBattedAt3 ? "Opening or No. 3 experience" : "Projected top-order fit") : null;
    case "Middle order": return batter && !player.onlyOpensOrBenched && bat >= 55 ? fit((player.middleOversBatting ?? bat) + (player.hasBattedAt4 || player.hasBattedAt5 ? 10 : 0), player.hasBattedAt4 || player.hasBattedAt5 ? "No. 4 or No. 5 experience" : "Projected middle-order fit") : null;
    case "Finisher": return batter && !player.onlyOpensOrBenched && bat >= 55 ? fit((player.deathBatting ?? bat) + (player.isFinisher ? 12 : 0), player.isFinisher ? "Listed finisher · death batting" : "Projected finisher · death batting") : null;
    case "Anchor": return batter && bat >= 55 ? fit(bat * .8 + (player.battingConsistency ?? bat) * .2 + (player.isCoreBatter ? 6 : 0), "Projected anchor · batting consistency") : null;
    case "Wicketkeeper": return player.isWicketkeeper || player.role === "WK-Batsman" ? fit(bat, "Specialist wicketkeeper") : null;
    case "Powerplay pace": return pacer && bowl >= 55 ? fit(player.powerplayBowling ?? bowl, "Projected fit · powerplay pace") : null;
    case "Death bowler": return (pacer || player.bowlingStyle === "Spinner") && bowl >= 55 ? fit(player.deathBowling ?? bowl, "Projected fit · death bowling") : null;
    case "Middle overs pace": return pacer && bowl >= 55 ? fit(player.middleOversBowling ?? bowl, "Projected fit · middle-overs pace") : null;
    case "Finger spin": return finger ? fit(player.middleOversBowling ?? bowl, "Finger spin · middle overs") : null;
    case "Wrist spin": return wrist ? fit(player.middleOversBowling ?? bowl, "Wrist spin · middle overs") : null;
    case "Batting all-rounder": return player.role === "All-Rounder" ? fit(bat * .7 + bowl * .3, "Batting-led all-rounder") : null;
    case "Bowling all-rounder": return player.role === "All-Rounder" ? fit(bowl * .7 + bat * .3, "Bowling-led all-rounder") : null;
    case "Prospect": return player.age <= 23 ? fit(Math.max(player.potentialBatting, player.potentialBowling) * .75 + getAuctionRating(player) * .25, "Under 24 · potential and current ability") : null;
    default: return fit(getAuctionRating(player), "Squad cover · current ability");
  }
}

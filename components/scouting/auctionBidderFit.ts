import type { Player, Team } from "@/lib/types";
import type { CareerStaffContract } from "@/lib/logic/staffContracts";
import { getAuctionRating } from "@/lib/logic/auctionMarket";
import { recruitmentFit } from "./recruitmentFit";

export function auctionBidderFit(player: Player, roster: Player[], club: Team, coach: CareerStaffContract | null, year: number) {
  const pace = player.role === "Pace Bowler";
  const spin = player.role === "Spin Bowler";
  const batter = player.role === "Batsman";
  const phase = pace
    ? [["Powerplay pace", player.powerplayBowling], ["Death bowler", player.deathBowling], ["Middle overs pace", player.middleOversBowling]] as const
    : [];
  const paceRole = [...phase].filter(([, rating]) => rating != null)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0];
  const role = pace ? paceRole
    : spin ? "Any spinner"
    : player.role === "WK-Batsman" ? "Wicketkeeper"
    : batter ? (player.isOpener ? "Opener" : player.isFinisher ? "Finisher" : "Middle order")
    : player.currentBatting >= player.currentBowling ? "Batting all-rounder" : "Bowling all-rounder";
  const rating = (member: Player) => (role && recruitmentFit(member, role)?.rating) || getAuctionRating(member);
  const peers = roster.filter(member => {
    if (member.role !== player.role) return false;
    if (batter) {
      if (role === "Opener") return member.isOpener;
      if (role === "Finisher") return member.isFinisher;
      return !member.onlyOpensOrBenched && (!member.isOpener || member.hasBattedAt4 || member.hasBattedAt5);
    }
    if (paceRole) return rating(member) >= member.currentBowling - 3;
    if (player.role === "All-Rounder") return (member.currentBatting >= member.currentBowling) === (role === "Batting all-rounder");
    return true;
  }).sort((a, b) => rating(b) - rating(a));
  const places = role === "Opener" || role === "Middle order" ? 2 : 1;
  const incumbent = peers[places - 1];
  const upgrade = incumbent ? Math.max(0, rating(player) - rating(incumbent)) : 0;
  const label = (role ?? player.role).toLowerCase();
  const dna = club.dna;
  const bowling = pace || spin;
  const allRounder = player.role === "All-Rounder";
  const rolePreference = bowling ? dna.bowlValue : allRounder ? dna.alrValue : dna.batValue;
  const segment = pace ? "Pacers" : spin ? "Spinners" : allRounder ? "AllRounders" : "Batters";
  const origin = player.nationality === "Overseas" ? "overseas" : "indian";
  const segmentPreference = dna.segmentFocus?.[`${origin}${segment}`] ?? 62;
  const clubSeasons = player.iplHistory.filter(entry => entry.teamId === club.id && Number(entry.season) < year);
  const lastClubSeason = Math.max(0, ...clubSeasons.map(entry => Number(entry.season)));
  const familiarity = lastClubSeason ? Math.min(12, (5 + clubSeasons.length * 2 + (year - lastClubSeason <= 2 ? 4 : 0)) * dna.loyalty / 100) : 0;
  const upside = Math.max(0, Math.max(player.potentialBatting, player.potentialBowling) - getAuctionRating(player));
  const ageFit = player.age <= 24 ? (dna.prefYoungsters - 50) * (.08 + Math.min(12, upside) * .006)
    : player.age >= 31 ? (dna.experienceFocus - 50) * .13 : 0;
  const marqueeFit = Math.max(0, (player.reputation ?? 5) - 6) * (dna.bigNamesPref - 50) * .065;
  const strategy = coach?.preferredTeamStrategy?.toLowerCase() ?? "";
  const philosophy = coach?.coachingPhilosophy?.toLowerCase() ?? "";
  const coachFit = (bowling && /bowling|data/.test(strategy) ? 4 : 0)
    + (!bowling && /attack|aggressive/.test(strategy) ? Math.max(0, ((player.battingAggression ?? 65) - 65) / 7) : 0)
    + (player.age <= 24 && /youth|development/.test(strategy + " " + philosophy) ? Math.min(5, 2 + upside / 3) : 0);
  const reasons = [incumbent ? (upgrade >= 3 ? "Upgrade at " + label : "Cover at " + label) : "Needs " + label + " cover"];
  if (familiarity >= 3) reasons.push("Former club");
  if (coachFit >= 3 && coach) reasons.push("Fits " + coach.fullName + "’s approach");
  if (rolePreference >= 70 || segmentPreference >= 75) reasons.push("Recruitment priority");
  return {
    score: (incumbent ? upgrade + (dna.looksForDepth - 50) * .05 : 20 + (rating(player) - 65) * .5)
      + (rolePreference - 50) * .16 + (segmentPreference - 62) * .16
      + familiarity + ageFit + marqueeFit + coachFit,
    reason: reasons.join(" · "),
  };
}

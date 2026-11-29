import type { Player, Team } from "../types";
import type { StaffSeasonReview } from "./staffPerformanceReview";
import { appointAiTeamLeadership } from "./aiLeadership";

export function reviewCaptain(team: Team, review: StaffSeasonReview, previousTitle: boolean, captain?: Player): Team["captainReview"] {
  const captainId = team.captainContinuityId;
  if (!captainId) return undefined;
  const previous = team.captainReview;
  if (previous?.season === review.season && previous.captainId === captainId) return previous;
  const underperformed = review.finalPosition >= 7 && review.finalPosition - review.expectedPosition >= 2;
  const poorSeasons = underperformed ? 1 + (previous?.season === review.season - 1 && previous.captainId === captainId ? previous.poorSeasons : 0) : 0;
  const pressure = Math.max(0, review.effectivePressure - (previousTitle ? 20 : 0));
  const tenure = captain?.iplHistory?.filter((entry) => entry.teamId === team.id && Number(entry.season) <= review.season).length ?? 0;
  const loyaltyProtection = Math.min(15, tenure * 2 + Math.max(0, (captain?.reputation ?? 5) - 7) * 2);
  const adjustedPressure = Math.max(0, pressure - loyaltyProtection);
  let hash = 2166136261;
  for (const char of `${team.id}:${captainId}:${review.season}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const chance = Math.min(0.9, 0.5 + Math.max(0, adjustedPressure - 50) / 100);
  const replace = !previousTitle && poorSeasons >= 2 && adjustedPressure >= 50 && (hash >>> 0) / 4294967296 < chance;
  return { season: review.season, captainId, poorSeasons, pressure, replace,
    reason: replace ? "Consecutive seasons below the club’s expectations have put the captaincy under review." : previousTitle && underperformed ? "The previous season’s title has protected the captain after a disappointing season." : underperformed ? "The club is monitoring the captain after a disappointing season." : "The captain retains the club’s support." };
}

export function captaincySuccessor(team: Team, players: Record<string, Player>, season: number): Player | undefined {
  const captain = team.captainContinuityId;
  const squad = team.squad.map(id => players[id]).filter((p): p is Player => Boolean(p) && p.id !== captain);
  const appointment = appointAiTeamLeadership({ ...team, captainContinuityId: null }, squad, season);
  const candidate = appointment.captainId ? players[appointment.captainId] : undefined;
  return candidate && (candidate.captaincy ?? 0) >= 65 ? candidate : undefined;
}

import type { Player, Team } from "../types";
import type { StaffSeasonReview } from "./staffPerformanceReview";
import { rankCaptaincySuccessors } from "./aiLeadership";

export function reviewCaptain(team: Team, review: StaffSeasonReview, previousTitle: boolean, captain?: Player, players?: Record<string, Player>): Team["captainReview"] {
  const captainId = team.captainContinuityId;
  if (!captainId) return undefined;
  const previous = team.captainReview;
  if (previous?.season === review.season && previous.captainId === captainId) return previous;
  const shortfall = review.finalPosition - review.expectedPosition;
  const underperformed = shortfall > 0;
  const consecutive = previous?.season === review.season - 1 && previous.captainId === captainId;
  const poorSeasons = underperformed ? 1 + (consecutive ? previous.poorSeasons : 0) : 0;
  const squad = players ? team.squad.map(id => players[id]).filter(Boolean) : [];
  const candidates = squad.length ? rankCaptaincySuccessors(team, squad, review.season + 1) : [];
  const incumbent = candidates.find(item => item.player.id === captainId);
  const successor = candidates.find(item => item.player.id !== captainId && item.starts === 2);
  const tenure = captain?.iplHistory?.filter((entry) => entry.teamId === team.id && Number(entry.season) <= review.season).length ?? 0;
  const loyaltyProtection = Math.min(15, tenure * 2 + Math.max(0, (captain?.reputation ?? 5) - 7) * 2);
  const newCaptain = team.captainDismissal?.season === review.season;
  const pressure = Math.min(100, Math.max(0,
    0.55 * review.effectivePressure + shortfall * 4
    + (consecutive ? Math.min(24, previous.pressure * 0.25) : 0)
    + Math.min(16, Math.max(0, poorSeasons - 1) * 6)
    + (incumbent ? (2 - incumbent.starts) * 16 : 0)
    - loyaltyProtection - (previousTitle ? 24 : 0) - (newCaptain ? 12 : 0),
  ));
  let hash = 2166136261;
  for (const char of `${team.id}:${captainId}:${review.season}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const alternative = successor && incumbent ? Math.max(-18, Math.min(12, successor.score - incumbent.score)) : -14;
  const chance = Math.min(0.85, Math.max(0, (pressure + alternative - 48) / 58));
  const replace = (hash >>> 0) / 4294967296 < chance;
  return { season: review.season, captainId, poorSeasons, pressure, replace,
    reason: replace ? "Results against expectations and the captain’s selection prospects prompted a leadership review." : previousTitle && underperformed ? "The previous season’s title has protected the captain after a disappointing season." : underperformed ? "The club is monitoring the captain after a disappointing season." : "The captain retains the club’s support." };
}

export function captaincySuccessor(team: Team, players: Record<string, Player>, season: number): Player | undefined {
  const captain = team.captainContinuityId;
  const squad = team.squad.map(id => players[id]).filter(Boolean);
  return rankCaptaincySuccessors(team, squad, season)
    .find(({ player, starts }) => player.id !== captain && starts === 2 && (player.captaincy ?? 0) >= 65)?.player;
}

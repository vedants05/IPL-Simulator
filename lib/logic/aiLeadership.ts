import type { Player, Team } from "@/lib/types";

import { buildAiMatchLineups, currentAbility } from "./aiLineupSelector";
import { recordedCaptaincyExperience } from "./captaincyDevelopment";

export type AiCaptainReason = "retained-captain" | "sole-elite-leader" | "indian-three-year-leader" | "best-current-leader";
export type AiViceCaptainReason = "franchise-successor" | "second-best-current-leader";

export interface AiTeamLeadership {
  teamId: string;
  season: number;
  captainId: string | null;
  viceCaptainId: string | null;
  captainReason: AiCaptainReason | null;
  viceCaptainReason: AiViceCaptainReason | null;
}

export type AiLeagueLeadership = Record<string, AiTeamLeadership>;

const leadershipScore = (player: Player) => (player.captaincy ?? 50)
  + Math.min(3, recordedCaptaincyExperience(player) / 60)
  + Math.max(0, currentAbility(player) - 80) * 0.15;

const leadershipRanking = (left: Player, right: Player) => (
  leadershipScore(right) - leadershipScore(left)
  || (right.reputation ?? 0) - (left.reputation ?? 0)
  || currentAbility(right) - currentAbility(left)
  || left.age - right.age
  || left.name.localeCompare(right.name)
);

function representedTeamInSeason(
  player: Player,
  teamId: string,
  season: number,
  activeSeason: number,
): boolean {
  if (season === activeSeason && player.currentTeamId === teamId) return true;
  return (player.iplHistory ?? []).some((entry) => (
    Number(entry.season) === season && entry.teamId === teamId
  ));
}

export function hasConsecutiveFranchiseSeasons(
  player: Player,
  teamId: string,
  activeSeason: number,
  requiredSeasons = 3,
): boolean {
  return Array.from({ length: requiredSeasons }, (_, offset) => activeSeason - offset)
    .every((season) => representedTeamInSeason(player, teamId, season, activeSeason));
}

function isFranchiseSuccessor(player: Player, teamId: string, season: number): boolean {
  const potentialAbility = Math.max(player.potentialBatting ?? 0, player.potentialBowling ?? 0);
  return hasConsecutiveFranchiseSeasons(player, teamId, season)
    && player.nationality === "Indian"
    && player.age < 28
    && (player.captaincy ?? 0) >= 60
    && potentialAbility > 83
    && potentialAbility > currentAbility(player);
}

function canLead(team: Team, player: Player, season: number): boolean {
  return !player.isIplCaptaincyUnavailable
    && (player.iplCaptaincyUninterestedThroughSeason ?? -1) < season
    && !(team.captainDismissal?.playerId === player.id && team.captainDismissal.season >= season);
}

export function rankCaptaincySuccessors(team: Team, squad: readonly Player[], season: number) {
  const plans = buildAiMatchLineups(squad, { useProvisionalCaptain: false });
  return squad.filter(player => canLead(team, player, season)).map(player => {
    const starts = Number(plans.battingFirst.startingXI.includes(player.id))
      + Number(plans.bowlingFirst.startingXI.includes(player.id));
    const tenure = (player.iplHistory ?? []).filter(entry => entry.teamId === team.id).length;
    const runway = Math.max(0, Math.min(1, (38 - player.age) / 10));
    const score = (player.captaincy ?? 50) * 0.35 + starts * 11
      + Math.min(3, Math.max(0, currentAbility(player) - 72) / 5)
      + Math.min(15, recordedCaptaincyExperience(player) / 4)
      + runway * 10 + Math.min(10, tenure * 2)
      + (player.nationality === "Indian" ? 5 : 4)
      + (player.id === team.viceCaptainContinuityId ? 2 : 0);
    return { player, starts, score };
  }).sort((left, right) => right.score - left.score || leadershipRanking(left.player, right.player));
}

export function appointAiTeamLeadership(
  team: Team,
  squad: readonly Player[],
  season: number,
): AiTeamLeadership {
  const organicPlans = buildAiMatchLineups(squad, { useProvisionalCaptain: false });
  const bowlingFirstIds = new Set(organicPlans.bowlingFirst.startingXI);
  const bothLineups = organicPlans.battingFirst.startingXI
    .filter((playerId) => bowlingFirstIds.has(playerId));
  const commonStarterIds = new Set(bothLineups);
  const eligible = squad
    .filter((player) => commonStarterIds.has(player.id))
    .filter((player) => canLead(team, player, season));

  const eliteLeaders = eligible
    .filter((player) => (player.captaincy ?? 0) > 86)
    .sort(leadershipRanking);
  const soleEliteLeader = eliteLeaders.length === 1 ? eliteLeaders[0] : null;
  const threeYearIndianLeaders = eligible
    .filter((player) => (
      player.nationality === "Indian"
      && (player.captaincy ?? 0) >= 75
      && hasConsecutiveFranchiseSeasons(player, team.id, season)
    ))
    .sort(leadershipRanking);
  const captainIsInSquad = team.captainContinuityId
    && (team.retainedPlayers.includes(team.captainContinuityId) || squad.some((player) => player.id === team.captainContinuityId));
  const retainedCaptain = captainIsInSquad
    ? squad.find((player) => (
        player.id === team.captainContinuityId
        && canLead(team, player, season)
      )) ?? null
    : null;
  const captain = retainedCaptain
    ?? (team.captainDismissal?.season === season
      ? rankCaptaincySuccessors(team, squad, season).find(candidate => candidate.starts === 2)?.player
      : undefined)
    ?? soleEliteLeader
    ?? threeYearIndianLeaders[0]
    ?? [...eligible].sort(leadershipRanking)[0]
    ?? null;
  const captainReason: AiCaptainReason | null = captain
    ? retainedCaptain?.id === captain.id
      ? "retained-captain"
      : soleEliteLeader?.id === captain.id
      ? "sole-elite-leader"
      : threeYearIndianLeaders.some((player) => player.id === captain.id)
      ? "indian-three-year-leader"
      : "best-current-leader"
    : null;

  const viceCandidates = eligible.filter((player) => player.id !== captain?.id);
  const viceCaptainIsInSquad = team.viceCaptainContinuityId
    && (team.retainedPlayers.includes(team.viceCaptainContinuityId) || squad.some((player) => player.id === team.viceCaptainContinuityId));
  const retainedViceCaptain = viceCaptainIsInSquad
    ? squad.find((player) => (
        player.id === team.viceCaptainContinuityId
        && player.id !== captain?.id
        && canLead(team, player, season)
      )) ?? null
    : null;

  const successionCandidates = viceCandidates
    .filter((player) => isFranchiseSuccessor(player, team.id, season))
    .sort((left, right) => (
      (right.captaincy ?? 0) - (left.captaincy ?? 0)
      || Math.max(right.potentialBatting ?? 0, right.potentialBowling ?? 0)
        - Math.max(left.potentialBatting ?? 0, left.potentialBowling ?? 0)
      || leadershipRanking(left, right)
    ));
  const viceCaptain = retainedViceCaptain
    ?? successionCandidates[0]
    ?? [...viceCandidates].sort(leadershipRanking)[0]
    ?? null;
  const viceCaptainReason: AiViceCaptainReason | null = viceCaptain
    ? retainedViceCaptain?.id === viceCaptain.id
      ? "franchise-successor"
      : successionCandidates.some((player) => player.id === viceCaptain.id)
      ? "franchise-successor"
      : "second-best-current-leader"
    : null;

  return {
    teamId: team.id,
    season,
    captainId: captain?.id ?? null,
    viceCaptainId: viceCaptain?.id ?? null,
    captainReason,
    viceCaptainReason,
  };
}

export function appointAiLeagueLeadership(
  teams: Record<string, Team>,
  players: Record<string, Player>,
  userTeamId: string,
  season: number,
): AiLeagueLeadership {
  return Object.values(teams).reduce<AiLeagueLeadership>((appointments, team) => {
    if (team.id === userTeamId) return appointments;
    const squad = team.squad
      .map((playerId) => players[playerId])
      .filter((player): player is Player => Boolean(player));
    appointments[team.id] = appointAiTeamLeadership(team, squad, season);
    return appointments;
  }, {});
}

export function reconcileAiLeagueLeadership(
  saved: AiLeagueLeadership | undefined,
  teams: Record<string, Team>,
  players: Record<string, Player>,
  userTeamId: string,
  season: number,
): AiLeagueLeadership {
  return Object.values(teams).reduce<AiLeagueLeadership>((appointments, team) => {
    if (team.id === userTeamId) return appointments;
    const squad = team.squad
      .map((playerId) => players[playerId])
      .filter((player): player is Player => Boolean(player));
    const existing = saved?.[team.id];
    const squadIds = new Set(squad.map((player) => player.id));
    if (
      existing
      && existing.season === season
      && (!existing.captainId || squadIds.has(existing.captainId))
      && (!existing.captainId || canLead(team, players[existing.captainId], season))
      && (!team.captainDismissal || team.captainDismissal.season !== season
        || !team.captainContinuityId || existing.captainId === team.captainContinuityId)
      && (!existing.viceCaptainId || squadIds.has(existing.viceCaptainId))
      && (!existing.viceCaptainId || canLead(team, players[existing.viceCaptainId], season))
    ) {
      appointments[team.id] = existing;
      return appointments;
    }
    appointments[team.id] = appointAiTeamLeadership(team, squad, season);
    return appointments;
  }, {});
}

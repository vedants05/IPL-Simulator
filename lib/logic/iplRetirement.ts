import type { IplRetirement, Player, Team } from "../types";

const openingRetirements: Readonly<Record<string, Pick<IplRetirement, "formerTeamId" | "reason">>> = {
  "marco-jansen": { formerTeamId: "PBKS", reason: "international-focus" },
  "mitchell-marsh": { formerTeamId: "LSG", reason: "personal" },
  "liam-livingstone": { formerTeamId: "CSK", reason: "personal" },
};

export function recordIplRetirement(
  players: Record<string, Player>,
  teams: Record<string, Team>,
  playerId: string,
  retirement: IplRetirement,
): { players: Record<string, Player>; teams: Record<string, Team> } | undefined {
  const player = players[playerId];
  if (!player || player.isIplRetired) return undefined;

  const updatedPlayers = {
    ...players,
    [playerId]: {
      ...player, isIplRetired: true, iplRetirement: retirement,
      currentTeamId: null, isRetained: false, retainedByTeamId: null,
    },
  };

  const updatedTeams = { ...teams };
  for (const team of Object.values(teams)) {
    const wasCaptain = team.captainContinuityId === playerId;
    const wasViceCaptain = team.viceCaptainContinuityId === playerId;
    if (!wasCaptain && !wasViceCaptain && !team.squad.includes(playerId) && !team.retainedPlayers.includes(playerId)) continue;
    const squad = team.squad.filter((id) => id !== playerId);
    updatedTeams[team.id] = {
      ...team,
      squad,
      retainedPlayers: team.retainedPlayers.filter((id) => id !== playerId),
      overseasPlayersCurrent: squad.filter((id) => players[id]?.nationality === "Overseas").length,
      captainContinuityId: wasCaptain ? null : team.captainContinuityId,
      viceCaptainContinuityId: wasViceCaptain ? null : team.viceCaptainContinuityId,
    };
  }
  return { players: updatedPlayers, teams: updatedTeams };
}

export function applyOpeningIplRetirements(
  players: Record<string, Player>,
  teams: Record<string, Team>,
  announcedOn: string,
) {
  let result = { players, teams };
  for (const [playerId, details] of Object.entries(openingRetirements)) {
    result = recordIplRetirement(result.players, result.teams, playerId, { ...details, announcedOn }) ?? result;
  }
  return result;
}

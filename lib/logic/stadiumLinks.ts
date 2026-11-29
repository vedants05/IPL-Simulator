import { HOME_STADIUMS, getHomeStadium, type HomeStadium } from "@/lib/data/pitchCurator";
import type { StadiumFixture } from "./stadiumProfile";
import { getKnockoutStageLabel } from "./leagueSchedule";

export function stadiumForFixture(match: Pick<StadiumFixture, "simulation" | "stadiumId" | "pitchStats" | "stage" | "teamA" | "id" | "matchNumber" | "label">) {
  const stadiumId = match.simulation?.conditions?.stadiumId ?? match.stadiumId ?? match.pitchStats?.stadiumId;
  if (stadiumId) return HOME_STADIUMS.find(stadium => stadium.id === stadiumId);
  const name = match.simulation?.conditions?.stadiumName;
  if (name) return HOME_STADIUMS.find(stadium => stadium.name === name);
  // Playoff venues are assigned separately from the teams listed on the fixture.
  return (!match.stage || match.stage === "league") && !getKnockoutStageLabel(match) ? getHomeStadium(match.teamA) : undefined;
}

export function stadiumProfileHref(stadium: HomeStadium, returnTo?: string) {
  const path = `/game/stadiums/${stadium.id}`;
  return returnTo ? `${path}?${new URLSearchParams({ returnTo })}` : path;
}

export function resolveScheduledStadium(
  match: { id: string; stage?: string; teamA: string },
  season: number,
  playoffTeamIdsInOrder: readonly string[],
  previousSeason?: { championTeamId?: string; runnerUpTeamId?: string },
) {
  const hash = (value: string) => Array.from(value).reduce(
    (result, character) => (Math.imul(result, 31) + character.charCodeAt(0)) | 0,
    17,
  ) >>> 0;
  const stage = match.stage;
  let stadiumTeamId = match.teamA;
  let pitchId: string | undefined;

  if (stage === "final") {
    stadiumTeamId = previousSeason?.championTeamId ?? match.teamA;
  } else if (stage === "qualifier2") {
    stadiumTeamId = previousSeason?.runnerUpTeamId ?? match.teamA;
  } else if (stage === "qualifier1" || stage === "eliminator") {
    const playoffTeamIds = new Set(
      playoffTeamIdsInOrder.slice(0, 4),
    );
    const neutralVenuePool = HOME_STADIUMS.filter(
      (candidate) => !playoffTeamIds.has(candidate.teamId),
    );
    const qualifier1Pool = neutralVenuePool;
    const qualifier1 = [...qualifier1Pool].sort((a, b) => hash(`${season}:qualifier1:${a.id}`) - hash(`${season}:qualifier1:${b.id}`))[0];
    const qualifier1Teams = new Set([qualifier1?.teamId]);
    const eliminatorPool = stage === "eliminator"
      ? neutralVenuePool.filter(
          (candidate) => !qualifier1Teams.has(candidate.teamId),
        )
      : [];
    const selected = stage === "qualifier1"
      ? qualifier1
      : [...eliminatorPool].sort((a, b) => hash(`${season}:eliminator:${a.id}`) - hash(`${season}:eliminator:${b.id}`))[0];
    stadiumTeamId = selected?.teamId ?? match.teamA;
    pitchId = selected?.pitches[hash(`${season}:${match.id}:pitch`) % selected.pitches.length]?.id;
  }

  const stadium = getHomeStadium(stadiumTeamId);
  return { stadium, pitchId };
}

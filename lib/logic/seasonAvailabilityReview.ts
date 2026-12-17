import type { Player } from "../types";
import { internationalMilestonesForSeason } from "../data/internationalMilestones";
import { addDaysToDateKey } from "./careerCalendar";
import { getLeagueSeasonStartDate, getLeagueFixtureSlot, LEAGUE_FIXTURE_COUNT, generateKnockoutFixtures } from "./leagueSchedule";
import { injuryRandom, type PlayerInjury } from "./injuries";
import { countryId as internationalCountryId, type InternationalCareerState } from "./international";
import type { AvailabilityPeriod } from "./matchAvailability";
import { isT20IRetiredOn } from "./internationalRetirements";

const nationalBoards: Record<string, string> = {
  AUS: "Cricket Australia", ENG: "the ECB", SA: "Cricket South Africa",
  NZ: "New Zealand Cricket", WI: "Cricket West Indies", SL: "Sri Lanka Cricket",
  AFG: "the Afghanistan Cricket Board", BAN: "the Bangladesh Cricket Board",
  PAK: "the Pakistan Cricket Board", ZIM: "Zimbabwe Cricket", IRE: "Cricket Ireland",
};

export function seasonWindow(season: number) {
  const opener = getLeagueSeasonStartDate(season);
  const lastLeagueDay = getLeagueFixtureSlot(opener, LEAGUE_FIXTURE_COUNT - 1).date;
  const final = generateKnockoutFixtures(lastLeagueDay, season).find(fixture => fixture.stage === "final")!.date;
  return { opener, final };
}

export function generateSeasonAvailability(input: {
  season: number;
  seed: string;
  players: Record<string, Player>;
  activeInjuries: Record<string, PlayerInjury>;
  injuryHistory: readonly PlayerInjury[];
  performance?: Record<string, { matches?: number; oversBowled?: number }>;
  international?: Pick<InternationalCareerState, "fixtures">;
  previousInternational?: InternationalCareerState | null;
}): AvailabilityPeriod[] {
  const { season, players } = input;
  const { opener, final } = seasonWindow(season);
  const events = internationalMilestonesForSeason(season);
  const history = new Map<string, PlayerInjury>();
  const internationalRoles = new Map<string, { starter: boolean; captain: boolean; recentlyCapped: boolean }>();
  for (const profile of Object.values(input.previousInternational?.profiles ?? {})) {
    if (!profile.fullPlayerId) continue;
    const nationalTeam = input.previousInternational?.teams[profile.countryId];
    internationalRoles.set(profile.fullPlayerId, {
      starter: !!nationalTeam?.preferredXI.includes(profile.id),
      captain: nationalTeam?.captainId === profile.id,
      recentlyCapped: (input.previousInternational?.seasonStats[profile.id]?.matches ?? 0) > 0,
    });
  }
  for (const injury of input.injuryHistory) {
    if (injury.category !== "major" || injury.resolution === "worsened" || !injury.endedOn) continue;
    if (injury.endedOn > (history.get(injury.playerId)?.endedOn ?? "")) history.set(injury.playerId, injury);
  }

  return Object.values(players).flatMap((player): AvailabilityPeriod[] => {
    const { id: playerId } = player;
    const base = { id: `availability:${season}:${playerId}`, playerId, season, status: "confirmed" as const };
    const roll = (purpose: string) => injuryRandom(`${input.seed}:${base.id}:${purpose}`);
    const countryId = internationalCountryId(player);
    const overseas = player.nationality === "Overseas" && countryId !== "IND" && player.country !== "India";
    const international = overseas && player.isCapped;
    const strongerPlayer = Math.max(player.currentBatting, player.currentBowling) >= 85;
    const frontlinePace = player.role === "Pace Bowler" || (player.bowlingStyle === "Pacer" && player.currentBowling >= 80);
    const matches = input.performance?.[playerId]?.matches ?? 0;
    const heavyWorkload = matches >= 13 || (input.performance?.[playerId]?.oversBowled ?? 0) >= 48;
    const injury = input.activeInjuries[playerId];
    if (injury?.category === "major" && injury.estimatedReturnLatest >= opener) {
      return [{
        ...base, reason: "Rehabilitation", detail: `Recovery from ${injury.conditionName.toLowerCase()}.`, injuryId: injury.id,
        ...(injury.estimatedReturnEarliest <= final ? {
          status: "provisional", startsOn: opener, endsOn: injury.estimatedReturnLatest, reviewOn: injury.estimatedReturnEarliest,
        } as const : {}),
      }];
    }
    const recent = injury?.category === "major" ? injury : history.get(playerId);
    const recovery = recent?.endedOn ?? recent?.estimatedReturnLatest;
    if (recent && recovery && recovery >= addDaysToDateKey(opener, -42) && recovery < opener
      && recovery >= addDaysToDateKey(recent.startedOn, 45)
      && (international || (!overseas && strongerPlayer)) && roll("rehab") < (frontlinePace ? 0.75 : 0.55)) {
      const reconditioningEnd = addDaysToDateKey(recovery, frontlinePace ? 28 : 21);
      if (reconditioningEnd >= opener) {
        const restrictedReturn = reconditioningEnd <= addDaysToDateKey(opener, 6);
        return [{ ...base, reason: "Rehabilitation", detail: `Rebuilding match fitness after ${recent.conditionName.toLowerCase()}.`,
          ...(restrictedReturn ? { status: "restricted", restriction: "Gradual return to match workload" } as const : {}),
          startsOn: opener, endsOn: reconditioningEnd }];
      }
    }

    if (international && !isT20IRetiredOn(player, opener)) {
      const country = player.country;
      const clashes = input.international?.fixtures.filter(fixture => countryId && fixture.date >= opener && fixture.date <= final
        && (fixture.teamA === countryId || fixture.teamB === countryId)) ?? [];
      const clash = clashes[0];
      if (clash) {
        const dates = clashes.filter(fixture => fixture.seriesId === clash.seriesId).map(fixture => fixture.date).sort();
        return [{ ...base, reason: "International duty", status: "provisional", internationalSeriesId: clash.seriesId,
          startsOn: dates[0], endsOn: dates[dates.length - 1], reviewOn: dates[0],
          detail: "Selection for an overlapping T20I series is pending." }];
      }
      const ashes = events.find(event => event.name === "Ashes" && country && event.countries?.includes(country));
      const marqueeSeries = events.find(event => country && event.countries?.includes(country));
      const nearbyFinal = events.find(event => event.format === "Test" && !event.countries && event.startsOn <= addDaysToDateKey(final, 28));
      const odiEvent = events.find(event => event.format === "ODI");
      const nationalRole = internationalRoles.get(playerId);
      const milestone = (strongerPlayer && (ashes ?? marqueeSeries ?? (frontlinePace ? nearbyFinal : undefined))) || odiEvent;
      const probability = 0.025 + (country === "Australia" ? 0.035 : 0) + (strongerPlayer ? 0.035 : 0)
        + (frontlinePace ? 0.025 : 0) + (heavyWorkload ? 0.025 : 0) + (milestone ? 0.035 : 0)
        + (nationalRole?.captain ? 0.04 : nationalRole?.starter ? 0.025 : 0)
        + (ashes && strongerPlayer ? 0.14 : 0);
      if (roll("international-preparation") < probability * 0.88) {
        const wholeSeason = roll("international-duration") < (ashes ? 0.78 : 0.58);
        const boardRestriction = wholeSeason && strongerPlayer && frontlinePace && heavyWorkload && roll("board-release") < 0.25;
        const leavesEarly = roll("international-timing") < 0.5;
        const board = nationalBoards[countryId ?? ""] ?? "the national board";
        const reasons = [
          ...(milestone ? [
            `${player.name} is taking time away from the IPL to prepare for the upcoming ${milestone.name}.`,
            `In the simulation, ${board} has asked ${player.name} to set aside a preparation block ahead of the ${milestone.name}.`,
          ] : []),
          ...(heavyWorkload ? [
            `In the simulation, ${board} has asked ${player.name} to rest after a heavy season before returning to international duty.`,
            `${player.name} is taking a recovery break between a busy IPL campaign and the next international programme.`,
          ] : []),
          ...(frontlinePace ? [`${player.name} is rebuilding bowling loads ahead of the next international campaign.`] : []),
          ...(nationalRole?.captain ? [`${player.name} is setting aside time to prepare for the next international campaign as national captain.`] : []),
          ...(nationalRole && !nationalRole.recentlyCapped && !nationalRole.starter ? [
            `${player.name} is prioritising national preparation to compete for a return to the side.`,
          ] : []),
        ];
        const detail = boardRestriction
          ? `In the simulation, ${board} withheld IPL release to give ${player.name} time to recover${milestone ? ` before the ${milestone.name}` : " ahead of the next international programme"}.`
          : reasons[Math.floor(roll("international-explanation") * reasons.length)]
            ?? `${player.name} is keeping time free for training and recovery ahead of the next international programme.`;
        return [{ ...base, reason: boardRestriction ? "National board release withheld" : "Preparing for international commitments",
          detail,
          ...(wholeSeason ? {} : leavesEarly ? { startsOn: addDaysToDateKey(final, -14), endsOn: final }
            : { startsOn: opener, endsOn: addDaysToDateKey(opener, 13) }) }];
      }
    }
    if (heavyWorkload && roll("rest") < (frontlinePace ? 0.035 : 0.015)) {
      return [{ ...base, reason: "Workload management and rest", detail: "Heavy workload in the previous league season.",
        ...(roll("rest-duration") < 0.18 ? {} : { startsOn: opener, endsOn: addDaysToDateKey(opener, 9) }) }];
    }
    if (roll("personal") < 0.004) {
      return [{ ...base, reason: "Personal reasons", ...(roll("personal-duration") < 0.25 ? {}
        : { startsOn: opener, endsOn: addDaysToDateKey(opener, 13) }) }];
    }
    return [];
  });
}

export function reviewSeasonAvailability(
  periods: readonly AvailabilityPeriod[],
  season: number,
  date: string,
  injuries: Record<string, PlayerInjury>,
  injuryHistory: readonly PlayerInjury[],
  international?: InternationalCareerState | null,
  players: Record<string, Player> = {},
): AvailabilityPeriod[] {
  const { opener, final } = seasonWindow(season);
  return periods.flatMap((period): AvailabilityPeriod[] => {
    const player = players[period.playerId];
    if (player && period.season >= season && period.status !== "cleared"
      && (period.reason === "Preparing for international commitments" || period.reason === "National board release withheld" || period.reason === "International duty")) {
      const start = period.startsOn ?? (period.season === season ? opener : getLeagueSeasonStartDate(period.season));
      const reviewDate = date > start ? date : start;
      if ((!period.endsOn || period.endsOn >= reviewDate) && isT20IRetiredOn(player, reviewDate)) {
        return [{ ...period, status: "cleared", reviewOn: undefined }];
      }
    }
    if (period.season !== season || period.status === "cleared") return [period];
    if (period.injuryId) {
      const active = injuries[period.playerId];
      const recovered = injuryHistory.find(row => row.id === period.injuryId && row.resolution === "recovered");
      if (recovered?.endedOn && (!active || active.category !== "major")) {
        if (recovered.endedOn <= opener) return [{ ...period, status: "cleared", reviewOn: undefined }];
        if (period.status === "confirmed" && period.endsOn === addDaysToDateKey(recovered.endedOn, -1)) return [period];
        return [{ ...period, status: "confirmed", endsOn: addDaysToDateKey(recovered.endedOn, -1), reviewOn: undefined }];
      }
      if (period.status !== "provisional") return [period];
      if (active?.category === "major" && active.estimatedReturnEarliest > final && date < opener) {
        return [{ ...period, status: "confirmed", startsOn: undefined, endsOn: undefined, reviewOn: undefined }];
      }
      if (active?.category === "major" && (active.estimatedReturnLatest !== period.endsOn || active.id !== period.injuryId)) {
        return [{ ...period, injuryId: active.id, endsOn: active.estimatedReturnLatest, reviewOn: active.estimatedReturnEarliest }];
      }
    }
    if (period.status === "provisional" && period.internationalSeriesId && international) {
      const profile = Object.values(international.profiles).find(row => row.fullPlayerId === period.playerId);
      const squad = profile && international.teams[profile.countryId]?.seriesSquads?.[period.internationalSeriesId];
      if (profile && squad) return squad.includes(profile.id)
        ? [{ ...period, status: "confirmed", detail: "Selected for an overlapping T20I series.", reviewOn: undefined,
          ...(period.startsOn === opener && period.endsOn === final ? { startsOn: undefined, endsOn: undefined } : {}) }]
        : [{ ...period, status: "cleared", reviewOn: undefined }];
    }
    return [period];
  });
}

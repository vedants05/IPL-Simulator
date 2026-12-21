import { formatDisplayDate } from "./displayDate";
import { isPlayerMajorInjured, processMatchInjuries, reconcileInjuryRecoveries, type InjurySystemState, type MatchInjuryParticipant, type PlayerInjury } from "./injuries";
import type { Player } from "@/lib/types";
import type { InjuryActivity } from "@/lib/data/injuryReasons";

export type MatchPlayerAvailable = (playerId: string, date: string) => boolean;
export type MatchMedicalCheck = (id: string, date: string, playerIds: string[], evidence?: ReadonlyMap<string, InjuryActivity[]>) => void;

export function createNonIplMedicalBatch(initial: InjurySystemState, players: Readonly<Record<string, Player>>,
  competition: "International" | "SMAT", season: number, seed: string) {
  let state = initial;
  let available = createMedicalMatchAvailability(state.activeInjuries, state.injuryHistory, competition === "International");
  const checkMatch: MatchMedicalCheck = (id, date, playerIds, evidence) => {
    const participants: MatchInjuryParticipant[] = Array.from(new Set(playerIds)).flatMap(playerId => {
      const player = players[playerId];
      return player ? [{ player, teamId: player.currentTeamId || competition, activities: evidence?.get(playerId) }] : [];
    });
    if (!participants.length) return;
    const processed = processMatchInjuries(state, {
      matchId: `${competition}:${id}`, date, season, seed, participants, teamIds: [competition, competition], competition,
    });
    state = processed.state;
    if (processed.result.created.length || processed.result.worsened.length) {
      available = createMedicalMatchAvailability(state.activeInjuries, state.injuryHistory, competition === "International");
    }
  };
  return {
    checkMatch,
    available: (id: string, date: string) => available(id, date),
    finish: (date: string) => state === initial ? initial : reconcileInjuryRecoveries(state, date).state,
  };
}

export function isOffseasonInjuryCheckDate(date: string): boolean {
  return new Date(`${date}T00:00:00Z`).getUTCDay() === 1;
}

export function createMedicalMatchAvailability(active: Readonly<Record<string, PlayerInjury>>, history: readonly PlayerInjury[], includeMinor = false): MatchPlayerAvailable {
  const byPlayer = new Map<string, PlayerInjury[]>();
  for (const injury of [...history, ...Object.values(active)]) {
    if (!includeMinor && injury.category !== "major") continue;
    const entries = byPlayer.get(injury.playerId) ?? [];
    entries.push(injury);
    byPlayer.set(injury.playerId, entries);
  }
  return (id, date) => !byPlayer.get(id)?.some(injury =>
    injury.startedOn <= date && date < (injury.endedOn ?? injury.actualReturnDate));
}

export interface AvailabilityPeriod {
  id: string;
  playerId: string;
  season: number;
  reason:
    | "Season withdrawal"
    | "Banned until 2028 auction"
    | "Preparing for international commitments"
    | "International duty"
    | "National board release withheld"
    | "Rehabilitation"
    | "Workload management and rest"
    | "Personal reasons"
    | "Reason undisclosed";
  status: "confirmed" | "provisional" | "restricted" | "cleared";
  startsOn?: string;
  endsOn?: string;
  reviewOn?: string;
  nextEligibleSeason?: number;
  restriction?: string;
  detail?: string;
  injuryId?: string;
  internationalSeriesId?: string;
}

// Date-free windows cover the full IPL season, including the playoffs.
export const IPL_AVAILABILITY: readonly AvailabilityPeriod[] = [
  ...[
    ["kamindu-mendis", "Lahore Qalandars"],
    ["matthew-short", "Rawalpindi"],
    ["lockie-ferguson", "Quetta Gladiators"],
    ["michael-bracewell", "Peshawar Zalmi"],
    ["jake-fraser-mcgurk", "Multan Sultans"],
    ["wanindu-hasaranga", "Quetta Gladiators"],
    ["will-sutherland", "Quetta Gladiators"],
    ["riley-meredith", "Rawalpindiz"],
    ["matt-henry", "Islamabad United"],
    ["jonny-bairstow", "Islamabad United"],
    ["mark-chapman", "Islamabad United"],
    ["aaron-hardie", "Peshawar Zalmi"],
    ["lance-morris", "Multan Sultans"],
    ["adil-rashid", "Karachi Kings"],
    ["sikandar-raza", "Lahore Qalandars"],
  ].map(([playerId, club]): AvailabilityPeriod => ({
    id: `${playerId}-psl-2027`, playerId, season: 2027,
    status: "confirmed", reason: "Season withdrawal",
    detail: `Unavailable for IPL 2027 due to a commitment to ${club} in the PSL.`,
  })),
  ...[2027, 2028, 2029].map((season): AvailabilityPeriod => ({
    id: `kusal-mendis-psl-${season}`, playerId: "kusal-mendis", season,
    reason: "Season withdrawal", status: "confirmed", nextEligibleSeason: 2030,
    detail: "Kusal Mendis has committed to Peshawar Zalmi in the PSL for three seasons.",
  })),
  {
    id: "duckett-2027", playerId: "ben-duckett", season: 2027,
    status: "confirmed", reason: "Season withdrawal",
    detail: "Ben Duckett is absent from the 2027 auction after withdrawing in 2026 to focus on England.",
  },
  {
    id: "wiese-2027", playerId: "david-wiese", season: 2027,
    status: "confirmed", reason: "Season withdrawal",
    detail: "David Wiese withdrew from the 2027 auction.",
  },
  {
    id: "bethell-2027",
    playerId: "jacob-bethell",
    season: 2027,
    reason: "Rehabilitation",
    status: "confirmed",
    detail: "Jacob Bethell will miss the auction and the 2027 IPL season while recovering from surgery on his right knee.",
  },
  ...[2027, 2028, 2029].map((season): AvailabilityPeriod => ({
    id: `nissanka-psl-${season}`, playerId: "pathum-nissanka", season,
    reason: "Season withdrawal", status: "confirmed", nextEligibleSeason: 2030,
    detail: "Pathum Nissanka is committed to Karachi Kings in the PSL for three seasons. He can enter the IPL auction again for 2030.",
  })),
  {
    id: "brook-2027",
    playerId: "harry-brook",
    season: 2027,
    reason: "Banned until 2028 auction",
    status: "confirmed",
    detail: "Delhi Capitals bought Brook at the 2025 auction. He withdrew before the season to prepare for England commitments, triggering the IPL’s two-season ban for withdrawing after being bought.",
  },
  { id: "head-2027", playerId: "travis-head", season: 2027, reason: "Preparing for international commitments", status: "confirmed", detail: "Cricket Australia requested an Ashes preparation block." },
  { id: "starc-2027", playerId: "mitchell-starc", season: 2027, reason: "Preparing for international commitments", status: "confirmed", detail: "Cricket Australia requested an Ashes preparation block." },
];

export function getIplAvailability(playerId: string, season: number, date?: string, periods = IPL_AVAILABILITY) {
  return periods.find((period) =>
    period.playerId === playerId && period.season === season && period.status !== "cleared"
    && (!date || ((!period.startsOn || period.startsOn <= date) && (!period.endsOn || date <= period.endsOn))),
  );
}

export function isIplMatchUnavailable(playerId: string, season: number, date?: string, periods = IPL_AVAILABILITY) {
  return getIplAvailability(playerId, season, date, periods)?.status === "confirmed";
}

export function isPlayerUnavailableForIpl(injuries: Readonly<Record<string, PlayerInjury>>, playerId: string, season: number, date?: string, periods = IPL_AVAILABILITY) {
  return isPlayerMajorInjured(injuries, playerId) || isIplMatchUnavailable(playerId, season, date, periods);
}

export function isIplAuctionWithdrawn(playerId: string, season: number, periods = IPL_AVAILABILITY) {
  const period = getIplAvailability(playerId, season, undefined, periods);
  return period?.status === "confirmed" && !period.startsOn && !period.endsOn;
}

export function iplAvailabilityWindow(period: AvailabilityPeriod) {
  if (period.status === "cleared") return "Available for IPL selection";
  if (period.nextEligibleSeason) return `Full ${period.season} IPL season · next eligible in ${period.nextEligibleSeason}`;
  if (period.status === "confirmed" && !period.startsOn && !period.endsOn) {
    return `Full ${period.season} IPL season · next eligible in ${period.season + 1}`;
  }
  return [
    period.startsOn ? `From ${formatDisplayDate(period.startsOn)}` : "From season opener",
    period.endsOn ? `through ${formatDisplayDate(period.endsOn)}` : "end date pending",
    period.reviewOn && `review ${formatDisplayDate(period.reviewOn)}`,
    period.restriction,
  ].filter(Boolean).join(" · ");
}

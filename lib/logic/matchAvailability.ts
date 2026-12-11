import { formatDisplayDate } from "./displayDate";
import { isPlayerMajorInjured, type PlayerInjury } from "./injuries";

export interface AvailabilityPeriod {
  id: string;
  playerId: string;
  season: number;
  reason:
    | "Season withdrawal"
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
  restriction?: string;
  detail?: string;
  injuryId?: string;
  internationalSeriesId?: string;
}

// Date-free windows cover the full IPL season, including the playoffs.
export const IPL_AVAILABILITY: readonly AvailabilityPeriod[] = [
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

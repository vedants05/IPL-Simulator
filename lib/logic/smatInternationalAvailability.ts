import { addDaysToDateKey } from "./careerCalendar";
import { internationalTeamName, type InternationalCareerState } from "./international";
import type { MatchPlayerAvailable } from "./matchAvailability";
import type { SmatSeason } from "./smat";

type DutyWindow = { title: string; start: string; end: string };

/** Match dates are not the whole commitment. Include preparation, travel and recovery. */
export function createSmatInternationalPlan(career: InternationalCareerState | null | undefined, season: SmatSeason): {
  available: MatchPlayerAvailable;
  releaseDays: ReadonlyMap<string, ReadonlySet<string>>;
  onDuty: MatchPlayerAvailable;
  dutyForPlayer: (id: string) => ReadonlyArray<DutyWindow & { returnsOn: string; confirmed: boolean }>;
} {
  const india = career?.teams.IND;
  if (!career || !india) return {
    available: () => true,
    releaseDays: new Map<string, Set<string>>(),
    onDuty: () => false,
    dutyForPlayer: () => [],
  };
  const fixtures = [...career.history.flatMap(year => year.fixtures), ...career.fixtures]
    .filter(match => match.teamA === "IND" || match.teamB === "IND")
    .sort((a, b) => a.date.localeCompare(b.date));
  const toPlayerId = (id: string) => career.profiles[id]?.fullPlayerId ?? (id.startsWith("full:") ? id.slice(5) : undefined);
  const latest = fixtures.filter(match => match.played && match.date < season.startsOn).slice(-8);
  const appearances = new Map<string, number>();
  for (const match of latest) {
    for (const id of (match.teamA === "IND" ? match.xiA : match.xiB) ?? []) {
      const playerId = toPlayerId(id);
      if (playerId) appearances.set(playerId, (appearances.get(playerId) ?? 0) + 1);
    }
  }
  const regulars = new Set(india.preferredXI.flatMap(id => toPlayerId(id) ?? []));
  for (const [id, matches] of Array.from(appearances)) if (matches >= 3) regulars.add(id);

  const commitments = new Map<string, DutyWindow>();
  const blocked = new Map<string, DutyWindow[]>();
  for (const match of fixtures) {
    const start = addDaysToDateKey(match.date, -4);
    const end = addDaysToDateKey(match.date, 2);
    const key = match.stage === "bilateral" ? match.seriesId : match.id.split(":").slice(0, 2).join(":");
    const title = match.stage === "bilateral"
      ? `${internationalTeamName(match.teamB)} tour of ${internationalTeamName(match.teamA)}`
      : "ICC Men’s T20 World Cup";
    const window = commitments.get(key) ?? { title, start, end };
    if (start < window.start) window.start = start;
    if (end > window.end) window.end = end;
    commitments.set(key, window);
    const squad = india.seriesSquads?.[key] ?? [];
    const xi = (match.teamA === "IND" ? match.xiA : match.xiB) ?? [];
    for (const id of [...squad, ...xi]) {
      const playerId = toPlayerId(id);
      if (!playerId) continue;
      const windows = blocked.get(playerId) ?? [];
      if (!windows.includes(window)) windows.push(window);
      blocked.set(playerId, windows);
    }
  }
  const dutyWindows = Array.from(commitments.values()).filter(window =>
    window.end >= addDaysToDateKey(season.startsOn, -2) && window.start <= addDaysToDateKey(season.endsOn, 14));
  const windows = dutyWindows.map(window => ({
    start: addDaysToDateKey(window.start, -2), end: addDaysToDateKey(window.end, 2),
  }));
  const datesByTeam = new Map<string, string[]>();
  for (const match of season.fixtures) {
    if (match.stage !== "elite-group" && match.stage !== "plate-group") continue;
    for (const team of [match.teamA, match.teamB]) {
      const dates = datesByTeam.get(team) ?? [];
      dates.push(match.date);
      datesByTeam.set(team, dates);
    }
  }
  const releaseDays = new Map<string, Set<string>>();
  for (const [teamId, squad] of Object.entries(season.squads)) {
    const dates = (datesByTeam.get(teamId) ?? []).sort();
    let longest: string[] = [];
    let current: string[] = [];
    for (const date of dates) {
      if (windows.some(window => date >= window.start && date <= window.end)) {
        current = [];
        continue;
      }
      current.push(date);
      if (current.length > longest.length) longest = [...current];
    }
    for (const player of squad) {
      const id = player.fullPlayerId;
      if (!id || !regulars.has(id)) continue;
      const limit = (appearances.get(id) ?? 0) >= 6 ? 2 : 3;
      releaseDays.set(id, new Set(longest.length >= 2 ? longest.slice(0, limit) : []));
    }
  }
  const onDuty: MatchPlayerAvailable = (id, date) =>
    Boolean(blocked.get(id)?.some(window => window.start <= date && date <= window.end)
      || (regulars.has(id) && dutyWindows.some(window => window.start <= date && date <= window.end)));
  const available: MatchPlayerAvailable = (id, date) => {
    if (onDuty(id, date)) return false;
    return !regulars.has(id) || releaseDays.get(id)?.has(date) === true;
  };
  const dutyForPlayer = (id: string) => {
    const confirmed = blocked.get(id) ?? [];
    return dutyWindows.filter(window => confirmed.includes(window) || regulars.has(id))
      .map(window => ({ ...window, returnsOn: addDaysToDateKey(window.end, 1), confirmed: confirmed.includes(window) }));
  };
  return { available, releaseDays, onDuty, dutyForPlayer };
}

export function createSmatInternationalAvailability(career: InternationalCareerState | null | undefined, season: SmatSeason): MatchPlayerAvailable {
  return createSmatInternationalPlan(career, season).available;
}

import { isT20IRetiredOn, isT20IEligible } from "./internationalRetirements";
import type { Player } from "@/lib/types";
import type { InternationalCareerState, InternationalPlayerProfile } from "@/lib/logic/international";
import { INTERNATIONAL_TEAMS } from "@/lib/logic/international";

export interface SelectionPerformance {
  matches: number;
  runs: number;
  wickets: number;
  recent: Array<{ runs: number; wickets: number }>;
}

export type InternationalCareerStatus =
  | "National Team Captain" | "In the First XI" | "In the Squad"
  | "Call-Up Expected" | "Selection Contender" | "On the Selection Radar"
  | "Distant from Selection" | "T20I Retired" | "Selection Untracked";

const clamp = (value: number) => Math.max(0, Math.min(100, value));

export function getLastInternationalSelection(player: Player, career: InternationalCareerState | null | undefined, date: string) {
  if (isT20IRetiredOn(player, date)) return { label: "Retired", date: player.t20iRetirement?.effectiveOn };
  const nation = INTERNATIONAL_TEAMS.find((team) => team.name === (player.country ?? (player.nationality === "Indian" ? "India" : "")));
  const nationalTeam = nation && career?.teams[nation.id];
  if (!nation || !career || !nationalTeam) return { label: "Not recorded" };
  const id = `full:${player.id}`;
  const fixtures = [...career.fixtures, ...career.history.flatMap((season) => season.fixtures)]
    .filter((fixture) => fixture.date <= date && (fixture.teamA === nation.id || fixture.teamB === nation.id))
    .sort((a, b) => b.date.localeCompare(a.date) || b.matchNumber - a.matchNumber);
  const latest = fixtures.find((fixture) => {
    const key = fixture.stage === "bilateral" ? fixture.seriesId : `wc:${Number(fixture.date.slice(0, 4))}`;
    return nationalTeam.seriesSquads?.[key] !== undefined;
  });
  const key = latest && (latest.stage === "bilateral" ? latest.seriesId : `wc:${Number(latest.date.slice(0, 4))}`);
  const squad = key ? nationalTeam.seriesSquads?.[key] ?? nationalTeam.squad : nationalTeam.squad;
  const latestXI = latest && (latest.teamA === nation.id ? latest.xiA : latest.xiB);
  if (latestXI?.includes(id) || !latest && nationalTeam.preferredXI.includes(id)) return { label: "Playing", date: latest?.date };
  if (squad.includes(id)) return { label: "Selected", date: latest?.date };
  if (key && nationalTeam.seriesRested?.[key]?.includes(id)) return { label: "Rested", date: latest?.date };
  const profile = career.profiles[id];
  if (!profile || !isT20IEligible(profile, date)) return { label: "Not selected", date: latest?.date };
  const peers = Object.values(career.profiles).filter((candidate) => candidate.countryId === nation.id && roleOf(candidate) === roleOf(profile) && isT20IEligible(candidate, date))
    .sort((a, b) => merit(b, undefined, undefined) - merit(a, undefined, undefined) || a.id.localeCompare(b.id));
  const priorAppearances = fixtures.filter((fixture) => fixture.played && (!latest || fixture.date < latest.date)).slice(0, 5)
    .filter((fixture) => (fixture.teamA === nation.id ? fixture.xiA : fixture.xiB)?.includes(id)).length;
  const roleRank = peers.findIndex((candidate) => candidate.id === id);
  if (key && !nationalTeam.seriesRested?.[key] && priorAppearances >= 3 && roleRank >= 0 && roleRank < 2) return { label: "Rested", date: latest?.date };
  const outside = peers.filter((candidate) => !squad.includes(candidate.id));
  return { label: outside.findIndex((candidate) => candidate.id === id) < 2 && outside.some((candidate) => candidate.id === id) ? "Nearly selected" : "Not selected", date: latest?.date };
}

function roleOf(profile: InternationalPlayerProfile): string {
  if (profile.role === "WK-Batsman" || profile.isWicketkeeper) return "keeper";
  if (profile.role === "Pace Bowler") return "pace";
  if (profile.role === "Spin Bowler") return "spin";
  if (profile.role === "All-Rounder") return "all-rounder";
  return profile.isOpener || profile.battingPositions?.some((position) => position <= 2) ? "opener" : "batter";
}

function merit(profile: InternationalPlayerProfile, player: Player | undefined, performance: SelectionPerformance | undefined): number {
  const role = roleOf(profile);
  const bowling = role === "pace" || role === "spin";
  const allRounder = role === "all-rounder";
  const ability = allRounder ? profile.batting * 0.5 + profile.bowling * 0.5
    : bowling ? profile.bowling : profile.batting;
  const matches = performance?.matches ?? player?.careerState?.lastSeasonMatches ?? 0;
  const runs = performance?.runs ?? player?.careerState?.lastSeasonRuns ?? 0;
  const wickets = performance?.wickets ?? player?.careerState?.lastSeasonWickets ?? 0;
  const battingImpact = clamp(matches ? runs / matches / 0.5 : 50);
  const bowlingImpact = clamp(matches ? wickets / matches / 0.025 : 50);
  const seasonImpact = allRounder ? (battingImpact + bowlingImpact) / 2 : bowling ? bowlingImpact : battingImpact;
  const recent = performance?.recent.slice(0, 5) ?? [];
  const recentBatting = recent.length ? clamp(recent.reduce((sum, row) => sum + row.runs, 0) / recent.length / 0.5) : 50;
  const recentBowling = recent.length ? clamp(recent.reduce((sum, row) => sum + row.wickets, 0) / recent.length / 0.025) : 50;
  const recentImpact = allRounder ? (recentBatting + recentBowling) / 2 : bowling ? recentBowling : recentBatting;
  // A short season is blended with a neutral result so one match does not dominate.
  const seasonWeight = Math.min(1, matches / 5);
  const recentWeight = Math.min(1, recent.length / 5);
  return ability * 0.5 + (50 + (seasonImpact - 50) * seasonWeight) * 0.35
    + (50 + (recentImpact - 50) * recentWeight) * 0.15;
}

export function internationalSelectionCompetition(player: Player, career: InternationalCareerState | null | undefined, players: Record<string, Player>, performance: Record<string, SelectionPerformance>, date: string) {
  if (isT20IRetiredOn(player, date)) return { message: "Retired from T20 internationals." } as const;
  const profile = career?.profiles[`full:${player.id}`];
  const team = profile && career?.teams[profile.countryId];
  if (!career || !profile || !team) return { message: "Squad selection is not tracked for this player." } as const;
  if (!isT20IEligible(profile, date)) return { message: "Currently unavailable for international selection." } as const;
  const score = (candidate: InternationalPlayerProfile) => merit(candidate, candidate.fullPlayerId ? players[candidate.fullPlayerId] : undefined, candidate.fullPlayerId ? performance[candidate.fullPlayerId] : undefined);
  const peers = Object.values(career.profiles).filter((candidate) => candidate.countryId === profile.countryId && roleOf(candidate) === roleOf(profile) && isT20IEligible(candidate, date))
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
  const selected = team.squad.includes(profile.id);
  const squad = peers.filter((candidate) => team.squad.includes(candidate.id));
  const challengers = peers.filter((candidate) => !team.squad.includes(candidate.id));
  const ahead = selected ? [] : challengers.slice(0, Math.max(0, challengers.findIndex((candidate) => candidate.id === profile.id)));
  const vulnerable = [...squad].reverse().find((candidate) => candidate.id !== team.captainId) ?? null;
  const row = (candidate: InternationalPlayerProfile) => ({
    id: candidate.id, playerId: candidate.fullPlayerId, name: candidate.name,
    age: candidate.age,
    rating: candidate.role === "Pace Bowler" || candidate.role === "Spin Bowler" ? candidate.bowling
      : candidate.role === "All-Rounder" ? Math.round((candidate.batting + candidate.bowling) / 2) : candidate.batting,
    detail: team.captainId === candidate.id ? "Captain" : team.preferredXI.includes(candidate.id) ? "First XI" : team.squad.includes(candidate.id) ? "Squad" : "Challenger",
  });
  return {
    selected, ahead: ahead.map(row), vulnerable: vulnerable && row(vulnerable),
    squad: squad.map(row), challengers: challengers.slice(0, 3).map(row),
    role: ({ keeper: "Wicketkeepers", pace: "Pace bowlers", spin: "Spin bowlers", "all-rounder": "All-rounders", opener: "Opening batters", batter: "Middle-order batters" } as Record<string, string>)[roleOf(profile)],
  };
}

export function getInternationalCareerStatus(
  player: Player,
  career: InternationalCareerState | null | undefined,
  players: Record<string, Player>,
  performance: Record<string, SelectionPerformance>,
): InternationalCareerStatus {
  if (isT20IRetiredOn(player, career?.reconciledOn ?? `${(career?.season ?? 9999) - 1}-06-01`)) return "T20I Retired";
  const nation = INTERNATIONAL_TEAMS.find((team) => team.name === (player.country ?? (player.nationality === "Indian" ? "India" : "")));
  if (!nation?.core || !career?.teams[nation.id]) return "Selection Untracked";
  const team = career.teams[nation.id];
  const id = `full:${player.id}`;
  if (team.captainId === id) return "National Team Captain";
  if (team.preferredXI.includes(id)) return "In the First XI";
  if (team.squad.includes(id)) return "In the Squad";

  const profile = career.profiles[id];
  if (!profile) return "Distant from Selection";
  const role = roleOf(profile);
  const score = merit(profile, player, performance[player.id]);
  const peers = Object.values(career.profiles).filter((candidate) =>
    candidate.countryId === nation.id && isT20IEligible(candidate, career.reconciledOn ?? `${career.season - 1}-06-01`) && roleOf(candidate) === role);
  const outside = peers.filter((candidate) => !team.squad.includes(candidate.id))
    .sort((a, b) => merit(b, b.fullPlayerId ? players[b.fullPlayerId] : undefined, b.fullPlayerId ? performance[b.fullPlayerId] : undefined)
      - merit(a, a.fullPlayerId ? players[a.fullPlayerId] : undefined, a.fullPlayerId ? performance[a.fullPlayerId] : undefined));
  const squadScores = peers.filter((candidate) => team.squad.includes(candidate.id))
    .map((candidate) => merit(candidate, candidate.fullPlayerId ? players[candidate.fullPlayerId] : undefined,
      candidate.fullPlayerId ? performance[candidate.fullPlayerId] : undefined));
  const cutoff = squadScores.length ? Math.min(...squadScores) : nation.strength;
  const matches = performance[player.id]?.matches ?? player.careerState?.lastSeasonMatches ?? 0;
  const runs = performance[player.id]?.runs ?? player.careerState?.lastSeasonRuns ?? 0;
  const wickets = performance[player.id]?.wickets ?? player.careerState?.lastSeasonWickets ?? 0;
  const callUpQualified = player.currentBatting >= 86 || player.currentBowling >= 86
    || runs >= 400 || wickets >= 21
    || (Math.max(player.currentBatting, player.currentBowling) >= Math.max(78, nation.strength - 13)
      && matches >= 5 && (runs >= 250 || wickets >= 12));
  const outsideRank = outside.findIndex((candidate) => candidate.id === id);
  if (team.pendingDebuts[id] !== undefined || player.internationalCallUpSeason !== undefined && !player.internationalDebutDate
    || callUpQualified && outsideRank >= 0 && outsideRank < 2) return "Call-Up Expected";
  if (score >= cutoff - 8) return "Selection Contender";
  if (score >= cutoff - 18) return "On the Selection Radar";
  return "Distant from Selection";
}

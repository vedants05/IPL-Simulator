import { isT20IRetiredOn, isT20IEligible } from "./internationalRetirements";
import type { Player } from "@/lib/types";
import type { InternationalCareerState, InternationalPlayerProfile } from "@/lib/logic/international";
import { INTERNATIONAL_TEAMS, bowlingFamily, internationalMerit, isInternationalBattingOption, isInternationalOpener } from "@/lib/logic/international";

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
  const decision = nationalTeam.latestSelection;
  if (decision && decision.key === key && decision.unavailable.includes(id)) return { label: "Unavailable", date: latest?.date };
  if (squad.includes(id)) return { label: "Selected", date: latest?.date };
  if (key && nationalTeam.seriesRested?.[key]?.includes(id)) return { label: "Rested", date: latest?.date };
  if (decision && decision.key === key) return { label: decision.reserves.includes(id) ? "Nearly selected" : "Not selected", date: latest?.date };
  const profile = career.profiles[id];
  if (!profile || !isT20IEligible(profile, date)) return { label: "Not selected", date: latest?.date };
  const peers = Object.values(career.profiles).filter((candidate) => candidate.countryId === nation.id && qualifies(candidate, roleOf(profile)) && isT20IEligible(candidate, date))
    .sort((a, b) => internationalMerit(b, routeSkill(roleOf(profile)), nationalTeam.internationalStanding[b.id]) - internationalMerit(a, routeSkill(roleOf(profile)), nationalTeam.internationalStanding[a.id]) || a.id.localeCompare(b.id));
  const priorAppearances = fixtures.filter((fixture) => fixture.played && (!latest || fixture.date < latest.date)).slice(0, 5)
    .filter((fixture) => (fixture.teamA === nation.id ? fixture.xiA : fixture.xiB)?.includes(id)).length;
  const roleRank = peers.findIndex((candidate) => candidate.id === id);
  if (key && !nationalTeam.seriesRested?.[key] && priorAppearances >= 3 && roleRank >= 0 && roleRank < 2) return { label: "Rested", date: latest?.date };
  const outside = peers.filter((candidate) => !squad.includes(candidate.id));
  return { label: outside.findIndex((candidate) => candidate.id === id) < 2 && outside.some((candidate) => candidate.id === id) ? "Nearly selected" : "Not selected", date: latest?.date };
}

function roleOf(p: InternationalPlayerProfile) {
  if (p.bowling > p.batting && internationalMerit(p, "bowl") >= 50) return bowlingFamily(p) ?? "bowl";
  if (isInternationalOpener(p)) return "open";
  return p.isWicketkeeper ? "keep" : "bat";
}

type Route = ReturnType<typeof roleOf>;
const routes: Record<Route, string> = {
  open: "Opening batters", bat: "Batters", keep: "Wicketkeepers",
  pace: "Pace bowlers", spin: "Spin bowlers", bowl: "Bowlers",
};

function qualifies(p: InternationalPlayerProfile, route: Route) {
  switch (route) {
    case "open": return isInternationalOpener(p) && isInternationalBattingOption(p);
    case "bat": return isInternationalBattingOption(p);
    case "keep": return Boolean(p.isWicketkeeper);
    case "bowl": return internationalMerit(p, "bowl") >= 50;
    default: return bowlingFamily(p) === route && internationalMerit(p, "bowl") >= 50;
  }
}

function routeSkill(route: Route) {
  if (route === "open") return "open";
  return route === "keep" || route === "bat" ? "bat" : "bowl";
}

export function internationalSelectionCompetition(player: Player, career: InternationalCareerState | null | undefined, players: Record<string, Player>, performance: Record<string, SelectionPerformance>, date: string) {
  if (isT20IRetiredOn(player, date)) return { message: "Retired from T20 internationals." } as const;
  const profile = career?.profiles[`full:${player.id}`];
  const team = profile && career?.teams[profile.countryId];
  if (!career || !profile || !team) return { message: "Squad selection is not tracked for this player." } as const;
  if (!isT20IEligible(profile, date)) return { message: "Currently unavailable for international selection." } as const;
  const pool = Object.values(career.profiles).filter(p => p.countryId === profile.countryId && isT20IEligible(p, date));
  const rank = (route: Route) => {
    const score = (p: InternationalPlayerProfile) => internationalMerit(p, routeSkill(route), team.internationalStanding[p.id]);
    return pool.filter(p => qualifies(p, route)).sort((a,b) => score(b) - score(a) || a.name.localeCompare(b.name));
  };
  const primary = roleOf(profile);
  const peers = rank(primary);
  const rankings = (Object.keys(routes) as Route[]).filter(route => qualifies(profile, route)
    && !(route === "bowl" && bowlingFamily(profile))).map(route => ({
      label: routes[route], rank: rank(route).findIndex(p => p.id === profile.id) + 1,
    }));
  const selected = team.squad.includes(profile.id);
  const squad = peers.filter((candidate) => team.squad.includes(candidate.id));
  const challengers = peers.filter((candidate) => !team.squad.includes(candidate.id));
  const ahead = selected ? [] : challengers.slice(0, Math.max(0, challengers.findIndex((candidate) => candidate.id === profile.id)));
  const vulnerable = [...squad].reverse().find((candidate) => candidate.id !== team.captainId) ?? null;
  const row = (candidate: InternationalPlayerProfile) => ({
    id: candidate.id, playerId: candidate.fullPlayerId, name: candidate.name,
    age: candidate.age,
    rating: routeSkill(primary) === "bowl" ? candidate.bowling : candidate.batting,
    detail: team.captainId === candidate.id ? "Captain" : team.preferredXI.includes(candidate.id) ? "First XI" : team.squad.includes(candidate.id) ? "Squad" : "Challenger",
  });
  return {
    selected, ahead: ahead.map(row), vulnerable: vulnerable && row(vulnerable),
    squad: squad.map(row), challengers: challengers.slice(0, 3).map(row),
    role: routes[primary], rankings,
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
  const merit = (p: InternationalPlayerProfile) => internationalMerit(p, routeSkill(role), team.internationalStanding[p.id]);
  const score = merit(profile);
  const peers = Object.values(career.profiles).filter(candidate =>
    candidate.countryId === nation.id && isT20IEligible(candidate, career.reconciledOn ?? String(career.season - 1) + "-06-01") && qualifies(candidate, role));
  const outside = peers.filter(candidate => !team.squad.includes(candidate.id)).sort((a,b) => merit(b) - merit(a));
  const squadScores = peers.filter(candidate => team.squad.includes(candidate.id)).map(merit);
  const cutoff = squadScores.length ? Math.min(...squadScores) : nation.strength;
  const matches = performance[player.id]?.matches ?? player.careerState?.lastSeasonMatches ?? 0;
  const runs = performance[player.id]?.runs ?? player.careerState?.lastSeasonRuns ?? 0;
  const wickets = performance[player.id]?.wickets ?? player.careerState?.lastSeasonWickets ?? 0;
  const callUpQualified = player.currentBatting >= 86 || player.currentBowling >= 86
    || runs >= 400 || wickets >= 21
    || (Math.max(player.currentBatting, player.currentBowling) >= Math.max(78, nation.strength - 13)
      && matches >= 5 && (runs >= 250 || wickets >= 12));
  const outsideRank = outside.findIndex((candidate) => candidate.id === id);
  if (callUpQualified && outsideRank >= 0 && outsideRank < 2 && score >= cutoff - 3) return "Call-Up Expected";
  if (score >= cutoff - 8) return "Selection Contender";
  if (score >= cutoff - 18) return "On the Selection Radar";
  return "Distant from Selection";
}

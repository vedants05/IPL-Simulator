import type { AuctionState, Player, Team } from "@/lib/types";
import { HISTORICAL_LEAGUE_HISTORY, type LeagueHistorySeason } from "@/lib/data/leagueHistory";
import { getBowlingFamily } from "@/lib/logic/matchSimulation";
import { getAuctionTypeForSeason } from "@/lib/logic/auctionCycle";
import { getRawAuctionPotential, getRawAuctionRating, isFullTimeKeeper, isPlayerAuctionEligible } from "@/lib/logic/auctionMarket";
import { INTERNATIONAL_TEAMS, type InternationalCareerState } from "@/lib/logic/international";
import { isIplAuctionWithdrawn, type AvailabilityPeriod } from "@/lib/logic/matchAvailability";
import { evaluateMiniAuctionRetention } from "@/lib/logic/miniAuctionRetention";
import type { ScoutingReport } from "@/lib/logic/scoutingAssignments";
import { SMAT_TEAMS, type SmatCareerState, type SmatPlayerStats } from "@/lib/logic/smat";

type Competition = "SMAT" | "T20I";
type Totals = { matches: number; runs: number; wickets: number };
type Result = {
  date: string;
  opponent: string;
  runs: number;
  balls: number;
  wickets: number;
  conceded: number;
  position?: number;
};
type Fixture = { id: string; date: string; teamA: string; teamB: string; played: boolean };
type Entry = { id: string; name: string; age: number; team: string; role: string; profileId?: string };

type Input = {
  players: Record<string, Player>;
  teams: Record<string, Team>;
  userTeamId: string | null;
  season: number;
  leagueHistory?: readonly LeagueHistorySeason[];
  date: string;
  auction: AuctionState | null;
  availability: readonly AvailabilityPeriod[];
  reports: ScoutingReport[];
  smat: SmatCareerState;
  international: InternationalCareerState | null;
};

const domesticTeams = new Map(SMAT_TEAMS.map(team => [team.id, team.name]));
const nationalTeams = new Map(INTERNATIONAL_TEAMS.map(team => [team.id, team.name]));

export type Outlook = { label: string; detail: string; priority: number; season?: number };
export type Prospect = Entry & {
  competition: Competition;
  totals: Totals;
  recent: Result[];
  outlook: Outlook;
  highPotential: boolean;
  report?: ScoutingReport;
  score: number;
  latest?: string;
};

type SquadRole = { label: string; minimum: number; target: number; qualifies: (player: Player) => boolean;
  now: (player: Player) => number; potential: (player: Player) => number };

const squadRoles: SquadRole[] = [
  { label: "Wicketkeeping", minimum: 70, target: 2, qualifies: isFullTimeKeeper,
    now: player => player.currentBatting, potential: player => player.potentialBatting },
  { label: "Opening", minimum: 74, target: 3, qualifies: player => !!player.isOpener,
    now: player => player.currentBatting, potential: player => player.potentialBatting },
  { label: "Finishing", minimum: 72, target: 2, qualifies: player => !!player.isFinisher,
    now: player => player.currentBatting, potential: player => player.potentialBatting },
  { label: "Pace", minimum: 73, target: 4, qualifies: player => getBowlingFamily(player) === "pace",
    now: player => player.currentBowling, potential: player => player.potentialBowling },
  { label: "Spin", minimum: 72, target: 3, qualifies: player => getBowlingFamily(player) === "spin",
    now: player => player.currentBowling, potential: player => player.potentialBowling },
];

export type AuctionPick = {
  player: Player; outlook: Outlook; report?: ScoutingReport; form?: Prospect;
  label: string; reason: string;
};
export type RadarArticle = {
  prospect: Prospect;
  headline: string;
  summary: string;
  watch: string;
  date?: string;
};

export type FixtureWatch = { date: string; matchup: string; players: string[] };

export function figures(stats: Pick<Totals, "runs" | "wickets">) {
  return [stats.runs ? `${stats.runs} runs` : "", stats.wickets ? `${stats.wickets} wkts` : ""]
    .filter(Boolean).join(" · ") || "0 runs";
}

export function resultFigure(result: Result) {
  return result.position === undefined || result.wickets * 24 > result.runs ? `${result.wickets}/${result.conceded}` : `${result.runs} (${result.balls})`;
}

function buildArticle(prospect: Prospect): RadarArticle {
  const { name, team, competition, recent, totals } = prospect;
  const [firstName] = name.split(" ");
  const batting = recent.filter(result => result.position !== undefined);
  const opened = batting.slice(-2);
  const previous = batting.slice(0, -2);
  const last = recent.at(-1);
  if (opened.length === 2 && previous.length >= 2 &&
    opened.every(result => result.position! <= 2) && previous.every(result => result.position! >= 3)) {
    return { prospect, date: last?.date, headline: `${name} moves up to open`,
      summary: `${firstName} opened the batting in his last two recorded innings for ${team}, after batting lower down in the preceding ${previous.length}. He scored ${opened.reduce((sum, result) => sum + result.runs, 0)} runs across those two innings.`,
      watch: "See whether the opening role sticks over the next few matches." };
  }
  if (competition === "T20I" && recent.length === 5) {
    const early = recent.slice(0, 2);
    const late = recent.slice(2);
    const rate = (matches: Result[], metric: "runs" | "wickets") =>
      matches.reduce((total, match) => total + match[metric], 0) / matches.length;
    const runRise = rate(late, "runs") - rate(early, "runs");
    const wicketRise = rate(late, "wickets") - rate(early, "wickets");
    if (runRise >= 20 || wicketRise >= 1) {
      const metric = runRise >= wicketRise * 24 ? "runs" : "wickets";
      return { prospect, date: last?.date, headline: `${name} finds form for ${team}`,
        summary: `${firstName} averaged ${rate(late, metric).toFixed(1)} ${metric} per recorded appearance across the last three, up from ${rate(early, metric).toFixed(1)} across the previous two. His latest appearance was against ${last!.opponent}.`,
        watch: "See whether he sustains that output in the next series." };
    }
  }
  const standout = [...recent].sort((a, b) => (b.runs + 24 * b.wickets) - (a.runs + 24 * a.wickets))[0];
  if (standout && (standout.runs >= 45 || standout.wickets >= 3)) {
    const bowling = standout.wickets * 24 > standout.runs;
    return { prospect, date: standout.date,
      headline: bowling ? `${name} takes ${standout.wickets} against ${standout.opponent}` : `${name} hits ${standout.runs} against ${standout.opponent}`,
      summary: `${resultFigure(standout)} for ${team} stood out in the scorecards. ${firstName} has ${figures(totals)} in ${totals.matches} recorded ${competition} appearances.`,
      watch: totals.matches < 4 ? "Watch for repeat performances as the sample grows." :
        bowling ? "Watch whether he keeps taking wickets against different batting sides." :
          "Watch how he scores against different bowling attacks." };
  }
  return { prospect, date: last?.date,
    headline: competition === "SMAT" ? `${name} emerges for ${team}` : `${name} builds a T20I record for ${team}`,
    summary: `${figures(totals)} in ${totals.matches} recorded appearances. ${firstName} is ${prospect.age} and has ${prospect.highPotential ? "a high potential estimate in your scouting reports" : "room to build a larger performance sample"}.`,
    watch: "Track his role and output the next time this team plays." };
}

function recentScorecards<T extends Fixture>(fixtures: readonly T[], date: string) {
  return fixtures.filter(match => match.played && match.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function buildPerformanceRadar(input: Input) {
  const { auction, availability, date, international, players, reports, season, smat, teams, userTeamId } = input;
  const poolLive = auction?.phase === "live";
  const nextSeason = auction && auction.phase !== "completed" ? auction.season : season + 1;
  const auctionType = auction && auction.season === nextSeason ? auction.type : getAuctionTypeForSeason(nextSeason);
  const auctionPool = new Set(poolLive ? auction.allPlayerIds : []);
  const resolved = new Set(poolLive ? [...auction.soldPlayerIds, ...auction.unsoldPlayerIds] : []);
  const contracts = new Map(Object.values(teams).flatMap(team => team.squad.map(id => [id, team.id] as const)));
  const bestReports = new Map<string, ScoutingReport>();
  for (const report of reports) {
    const previous = bestReports.get(report.playerId);
    if (!previous || report.confidence > previous.confidence) bestReports.set(report.playerId, report);
  }

  const outlooks = new Map<string, Outlook>();
  function outlook(player: Player): Outlook {
    const cached = outlooks.get(player.id);
    if (cached) return cached;
    const holder = teams[contracts.get(player.id) ?? player.currentTeamId ?? ""];
    const report = bestReports.get(player.id);
    let value: Outlook = { label: "Track for a future auction", detail: "Entry is unconfirmed.", priority: 0 };
    if (auctionPool.has(player.id) && !resolved.has(player.id)) {
      value = { label: "Confirmed in pool", detail: `${nextSeason} ${auctionType} auction`, priority: 4, season: nextSeason };
    } else if (isIplAuctionWithdrawn(player.id, nextSeason, availability)) {
      value = { label: "Withdrawn", detail: `Unavailable for the ${nextSeason} auction.`, priority: 0 };
    } else if (!holder && report?.isNewDiscovery && report.scheduledAuctionSeason >= nextSeason) {
      value = { label: "Scouting discovery", detail: `Scouting report lists ${report.scheduledAuctionSeason}. Pool entry unconfirmed.`,
        priority: report.scheduledAuctionSeason === nextSeason ? 3 : 1, season: report.scheduledAuctionSeason };
    } else if (!isPlayerAuctionEligible(player)) {
      value = { label: "Development watch", detail: "This player does not currently qualify for the IPL auction.", priority: 0 };
    } else if (!holder && !poolLive) {
      value = { label: "Unattached", detail: `Could enter the ${nextSeason} pool. Entry unconfirmed.`, priority: 3, season: nextSeason };
    } else if (holder && !poolLive && player.setForRelease) {
      value = { label: "Marked for release", detail: `${holder.shortName} · ${nextSeason} release plans`, priority: 3, season: nextSeason };
    } else if (holder && !poolLive && auctionType === "mini") {
      const decision = evaluateMiniAuctionRetention(player, holder, players, nextSeason);
      if (!decision.shouldKeep && !decision.mandatory) {
        value = { label: "Possible release", detail: `${holder.shortName} · ${nextSeason} retention forecast`, priority: 2, season: nextSeason };
      }
    } else if (holder && !poolLive && auctionType === "mega") {
      value = { label: "Retention pending", detail: `${holder.shortName} · ${nextSeason} mega auction`, priority: 1, season: nextSeason };
    }
    outlooks.set(player.id, value);
    return value;
  }

  function eligible(player: Player) {
    return !(userTeamId && (contracts.get(player.id) === userTeamId || player.currentTeamId === userTeamId))
      && !resolved.has(player.id) && !player.isIplRetired;
  }

  const domestic = smat.activeSeason;
  const domesticLogs = new Map<string, Result[]>();
  const internationalLogs = new Map<string, Result[]>();
  function record(logs: Map<string, Result[]>, id: string, result: Result) {
    const matches = logs.get(id) ?? [];
    const last = matches.at(-1);
    if (last?.date === result.date && last.opponent === result.opponent) Object.assign(last, result);
    else matches.push(result);
    logs.set(id, matches);
  }

  for (const match of recentScorecards(domestic?.fixtures ?? [], date)) {
    const card = match.scorecard;
    if (!card) continue;
    for (const [batting, bowling, opponent] of [
      [card.inningsA.batting, card.inningsB.bowling, match.teamB],
      [card.inningsB.batting, card.inningsA.bowling, match.teamA],
    ] as const) {
      const other = domesticTeams.get(opponent) ?? opponent;
      const byId = new Map<string, Result>();
      batting.forEach((line, index) => {
        if (!line.balls && !line.runs && !line.dismissed) return;
        byId.set(line.playerId, { date: match.date, opponent: other, runs: line.runs, balls: line.balls,
          wickets: 0, conceded: 0, position: index + 1 });
      });
      bowling.forEach(line => {
        const result = byId.get(line.playerId) ?? { date: match.date, opponent: other, runs: 0, balls: 0, wickets: 0, conceded: 0 };
        result.wickets = line.wickets;
        result.conceded = line.runs;
        byId.set(line.playerId, result);
      });
      byId.forEach((result, id) => record(domesticLogs, id, result));
    }
  }

  const previousInternational = international?.history.reduce<InternationalCareerState["history"][number] | undefined>(
    (latest, archive) => !latest || archive.season > latest.season ? archive : latest, undefined);
  // Keep the article and its totals in the same competition cycle.
  const hasInternationalResults = Object.values(international?.seasonStats ?? {}).some(value => value.matches > 0);
  const intlStats = (hasInternationalResults ? international?.seasonStats : previousInternational?.seasonStats) ?? {};
  const intlResults = (hasInternationalResults ? international?.fixtures : previousInternational?.fixtures) ?? [];
  for (const match of recentScorecards(intlResults, date)) {
    const card = match.scorecard;
    if (!card) continue;
    for (const [batting, bowling, opponent] of [
      [card[0].batting, card[1].bowling, match.teamB], [card[1].batting, card[0].bowling, match.teamA],
    ] as const) {
      const other = nationalTeams.get(opponent) ?? opponent;
      const byId = new Map<string, Result>();
      batting.forEach(([id, runs, balls], index) => byId.set(id, {
        date: match.date, opponent: other, runs, balls, wickets: 0, conceded: 0, position: index + 1,
      }));
      bowling.forEach(([id, , conceded, wickets]) => {
        const result = byId.get(id) ?? { date: match.date, opponent: other, runs: 0, balls: 0, wickets: 0, conceded: 0 };
        result.wickets = wickets;
        result.conceded = conceded;
        byId.set(id, result);
      });
      byId.forEach((result, id) => record(internationalLogs, id, result));
    }
  }

  function prospect(entry: Entry, competition: Competition, totals: Totals, allResults: Result[]): Prospect | undefined {
    const player = entry.profileId ? players[entry.profileId] : undefined;
    if (player && !eligible(player)) return;
    if (!player && entry.profileId) return;
    const report = player && bestReports.get(player.id);
    const highPotential = (report?.potentialRange[0] ?? 0) >= 78;
    const careerMatches = player?.iplStats.matches ?? 0;
    const intlMatches = competition === "T20I" ? international?.careerStats[entry.id]?.matches ?? totals.matches : 0;
    const emerging = competition === "SMAT" ? entry.age <= 23 : entry.age <= 27 && intlMatches <= 25;
    if (!emerging || careerMatches >= 24 || (player && player.isCapped && competition === "SMAT" && entry.age > 21)) return;
    const market = player ? outlook(player) : { label: "Track in competition", detail: "No IPL auction profile in this save.", priority: 0 };
    if (player && market.priority === 0 && (careerMatches >= 10 || market.label === "Withdrawn")) return;
    if (!totals.matches && !highPotential && !(market.priority >= 2 && entry.age <= 21)) return;
    const recent = allResults.slice(-5);
    const latest = recent.at(-1)?.date;
    const score = (totals.runs + totals.wickets * 24) / (totals.matches + 2) + (highPotential ? 14 : 0);
    return { ...entry, competition, totals, recent, outlook: market, highPotential, report, score, latest };
  }

  const domesticProspects = Object.values(domestic?.squads ?? {}).flatMap(squad => squad.flatMap(member => {
    const profileId = member.fullPlayerId ?? (member.id.startsWith("full:") ? member.id.slice(5) : undefined);
    const row = prospect({ id: member.id, profileId, name: member.name, team: domesticTeams.get(member.teamId) ?? member.teamId,
      age: profileId ? players[profileId]?.age ?? member.age : member.age, role: member.role }, "SMAT",
      domestic?.playerStats[member.id] ?? { matches: 0, runs: 0, wickets: 0 }, domesticLogs.get(member.id) ?? []);
    return row ? [row] : [];
  }));
  const overseasProspects = Object.values(international?.profiles ?? {}).flatMap(member => {
    if (member.isT20IRetired) return [];
    const profileId = member.fullPlayerId ?? (member.id.startsWith("full:") ? member.id.slice(5) : undefined);
    const row = prospect({ id: member.id, profileId, name: member.name, team: nationalTeams.get(member.countryId) ?? member.countryId,
      age: profileId ? players[profileId]?.age ?? member.age : member.age, role: member.role }, "T20I",
      intlStats[member.id] ?? { matches: 0, runs: 0, wickets: 0 }, internationalLogs.get(member.id) ?? []);
    return row ? [row] : [];
  });

  const all = [...domesticProspects, ...overseasProspects];
  const byForm = (a: Prospect, b: Prospect) => b.score - a.score || (b.latest ?? "").localeCompare(a.latest ?? "");
  const editorialScore = (row: Prospect) => row.score + (row.outlook.priority >= 2 ? 14 : 0) + (row.competition === "SMAT" ? 8 : 0);
  const ordered = all.filter(row => row.totals.matches && (row.totals.runs >= 40 || row.totals.wickets >= 3))
    .sort((a, b) => editorialScore(b) - editorialScore(a) || byForm(a, b));
  const featured = new Set<string>();
  const articles = ordered.filter(row => {
    const id = row.profileId ?? row.id;
    if (featured.has(id)) return false;
    featured.add(id);
    return true;
  }).slice(0, 3).map(buildArticle);

  const formByPlayer = new Map<string, Prospect>();
  for (const row of [...all].sort(byForm)) {
    if (row.profileId && !formByPlayer.has(row.profileId)) formByPlayer.set(row.profileId, row);
  }

  const ownTeam = userTeamId ? teams[userTeamId] : undefined;
  const ownSquad = (ownTeam?.squad ?? []).map(id => players[id]).filter(Boolean);
  const overseasTight = !!ownTeam && ownSquad.filter(player => player.nationality === "Overseas").length >= ownTeam.overseasPlayersMax - 1;
  const depth = ownTeam ? squadRoles.map(role => {
    const qualified = ownSquad.filter(role.qualifies);
    const current = qualified.filter(player => role.now(player) >= role.minimum).length;
    const future = qualified.filter(player => player.age < 32 && (
      role.now(player) >= role.minimum || (player.age <= 25 && role.potential(player) >= role.minimum + 3)
    )).length;
    return { role, current, future, gap: Math.max(0, role.target - current), futureGap: Math.max(0, role.target - future) };
  }).sort((a, b) => (b.gap + b.futureGap * 0.5) / b.role.target - (a.gap + a.futureGap * 0.5) / a.role.target) : [];

  const market = Object.values(players).flatMap(player => {
    if (!eligible(player) || !isPlayerAuctionEligible(player)) return [];
    const current = getRawAuctionRating(player);
    const potential = getRawAuctionPotential(player);
    if (current < 70 && potential < 78) return [];
    const status = outlook(player);
    if (status.priority < 2 || status.season !== nextSeason) return [];
    const availability = status.priority === 4 ? 6 : status.priority === 3 ? 3 : 0;
    const form = formByPlayer.get(player.id);
    return [{ player, outlook: status, current, potential, availability, report: bestReports.get(player.id), form }];
  });

  const ledger: AuctionPick[] = [];
  const selected = new Set<string>();
  function select(label: string, reason: string, options: typeof market, rank: (entry: typeof market[number]) => number) {
    const pick = options.filter(entry => !selected.has(entry.player.id))
      .sort((a, b) => rank(b) - rank(a) || a.player.name.localeCompare(b.player.name))[0];
    if (!pick) return false;
    selected.add(pick.player.id);
    ledger.push({ ...pick, label, reason });
    return true;
  }

  for (const { role, gap, futureGap } of depth) {
    if (!gap && !futureGap) continue;
    const ready = gap > 0;
    const fits = market.filter(({ player }) => role.qualifies(player) && (ready
      ? role.now(player) >= role.minimum : player.age <= 25 && role.potential(player) >= role.minimum + 3));
    if (select(ready ? `${role.label} need` : `Future ${role.label.toLowerCase()} depth`,
      ready ? `${gap} short of your squad depth target` : `${futureGap} short of your future depth target`,
      fits, entry => (ready ? role.now(entry.player) : role.potential(entry.player))
        + entry.availability + (overseasTight && entry.player.nationality === "Indian" ? 4 : 0))) break;
  }

  select("Ready now", "Strong current playing ability", market,
    entry => entry.current + entry.availability);
  select("High upside", "High projected ability for his role", market.filter(entry =>
    entry.player.age <= 25 && entry.potential >= 78 && entry.potential >= entry.current + 4),
    entry => entry.potential + entry.availability + (entry.potential - entry.current) * 0.18);
  if (ledger.length < 3) {
    select("Another option", "Strong current playing ability", market, entry => entry.current + entry.availability);
  }
  const dispatchTeams = new Map<string, string[]>();
  for (const row of [...all].sort(byForm)) {
    const key = `${row.competition}/${row.team}`;
    const names = dispatchTeams.get(key) ?? [];
    if (names.length < 2 && !names.includes(row.name)) names.push(row.name);
    dispatchTeams.set(key, names);
  }
  const watch = (fixtures: Fixture[], competition: Competition): FixtureWatch[] => {
    const names = competition === "SMAT" ? domesticTeams : nationalTeams;
    return fixtures.filter(match => !match.played && match.date >= date)
      .sort((a, b) => a.date.localeCompare(b.date)).map(match => {
        const a = names.get(match.teamA) ?? match.teamA;
        const b = names.get(match.teamB) ?? match.teamB;
        return { date: match.date, matchup: `${a} vs ${b}`,
          players: [...(dispatchTeams.get(`${competition}/${a}`) ?? []), ...(dispatchTeams.get(`${competition}/${b}`) ?? [])].slice(0, 2) };
      }).slice(0, 12);
  };
  function deskProspects(competition: Competition): Prospect[] {
    const primary = competition === "SMAT" ? domesticProspects : overseasProspects;
    const selections: Prospect[] = [];
    const seen = new Set<string>();
    function add(candidate: Prospect) {
      const key = candidate.profileId ?? candidate.id;
      if (selections.length === 3 || seen.has(key)) return;
      seen.add(key);
      selections.push(candidate);
    }
    [...primary].sort(byForm).forEach(add);
    if (selections.length === 3) return selections;

    const fallback: { entry: Entry; totals: Totals; recent: Result[]; rank: number }[] = [];
    function consider(entry: Entry, totals: Totals | undefined, recent: Result[], potential?: number) {
      const player = entry.profileId ? players[entry.profileId] : undefined;
      if ((entry.profileId && (!player || !eligible(player))) || seen.has(entry.profileId ?? entry.id)) return;
      const record = totals ?? { matches: 0, runs: 0, wickets: 0 };
      const ceiling = player ? getRawAuctionPotential(player) : potential ?? 0;
      const form = (record.runs + record.wickets * 24) / (record.matches + 2);
      const rank = ceiling + form * 0.65 - Math.max(0, entry.age - 21) * 1.6
        - Math.min(24, (player?.iplStats.matches ?? 0) * 0.45);
      fallback.push({ entry, totals: record, recent: recent.slice(-5), rank });
    }
    if (competition === "SMAT") {
      for (const squad of Object.values(domestic?.squads ?? {})) {
        for (const member of squad) {
          const profileId = member.fullPlayerId ?? (member.id.startsWith("full:") ? member.id.slice(5) : undefined);
          consider({ id: member.id, profileId, name: member.name, age: profileId ? players[profileId]?.age ?? member.age : member.age,
            role: member.role, team: domesticTeams.get(member.teamId) ?? member.teamId },
            domestic?.playerStats[member.id], domesticLogs.get(member.id) ?? [], member.potential);
        }
      }
    } else {
      for (const member of Object.values(international?.profiles ?? {})) {
        if (member.isT20IRetired) continue;
        const profileId = member.fullPlayerId ?? (member.id.startsWith("full:") ? member.id.slice(5) : undefined);
        consider({ id: member.id, profileId, name: member.name, age: profileId ? players[profileId]?.age ?? member.age : member.age,
          role: member.role, team: nationalTeams.get(member.countryId) ?? member.countryId },
          intlStats[member.id], internationalLogs.get(member.id) ?? [], Math.max(member.batting, member.bowling));
      }
    }
    function fill() {
      fallback.sort((a, b) => b.rank - a.rank || a.entry.name.localeCompare(b.entry.name));
      for (const { entry, totals, recent, rank } of fallback) {
        if (selections.length === 3) break;
        const player = entry.profileId ? players[entry.profileId] : undefined;
        const report = player ? bestReports.get(player.id) : undefined;
        add({ ...entry, competition, totals, recent, score: rank, report,
          highPotential: (report?.potentialRange[0] ?? 0) >= 78,
          outlook: { label: "Squad watch", detail: "Competition prospect", priority: 0 } });
      }
    }
    fill();
    if (selections.length < 3) {
      // Before competition squads load, use real players from the matching talent pool.
      fallback.length = 0;
      for (const player of Object.values(players)) {
        if (competition === "SMAT" ? player.nationality !== "Indian" : player.nationality !== "Overseas" || player.isT20IRetired) continue;
        consider({ id: player.id, profileId: player.id, name: player.name, age: player.age, role: player.role,
          team: competition === "SMAT" ? player.state ?? "Indian player pool" : player.country ?? "Overseas player pool" }, undefined, []);
      }
      fill();
    }
    return selections;
  }

  const dispatches = (["SMAT", "T20I"] as const).map(competition => {
    const prospects = deskProspects(competition);
    const fixtures = watch(competition === "SMAT" ? domestic?.fixtures ?? [] : international?.fixtures ?? [], competition);
    return { competition, prospects, fixture: fixtures.find(fixture => fixture.players.length > 0) ?? fixtures[0] };
  });
  const archive = smat.history.reduce<SmatCareerState["history"][number] | undefined>(
    (latest, edition) => !latest || edition.season > latest.season ? edition : latest, undefined);
  const activeResults = !!domestic?.fixtures.some(fixture => fixture.played);
  const editionArchive = activeResults ? (domestic?.completed ? smat.history.find(item => item.season === domestic.season) : undefined) : archive;
  const smatHighlights: Array<{ id: string; label: string; name: string; detail: string; value?: string; insight?: string; profileId?: string }> = [];
  const smatMembers = new Map(Object.values(domestic?.squads ?? {}).flat().map(member => [member.id, member]));
  const featuredDomestic = new Set<string>();
  const normalizeName = (name: string) => name.trim().toLowerCase();
  const majorAwardWinners = new Set(
    [...HISTORICAL_LEAGUE_HISTORY, ...(input.leagueHistory ?? [])]
      .filter(edition => edition.season <= season)
      .flatMap(edition => [edition.orangeCap?.name ?? "", edition.purpleCap?.name ?? "", edition.mvp?.name ?? ""])
      .filter(Boolean).map(normalizeName),
  );
  function smatProfile(id: string) {
    return smatMembers.get(id)?.fullPlayerId ?? (id.startsWith("full:") ? id.slice(5) : undefined);
  }
  function canShow(id: string, archivedName?: string) {
    const profileId = smatProfile(id);
    const player = profileId ? players[profileId] : undefined;
    const name = player?.name ?? smatMembers.get(id)?.name ?? archivedName;
    // A young player can already be established through sustained IPL output or reputation.
    if ((name && majorAwardWinners.has(normalizeName(name))) ||
      (player && ((player.reputation ?? 0) >= 8 || player.iplStats.matches >= 24
        || player.iplStats.runs >= 600 || player.iplStats.wickets >= 30))) return false;
    return !featuredDomestic.has(profileId ?? id) && (!userTeamId || !profileId ||
      (contracts.get(profileId) !== userTeamId && player?.currentTeamId !== userTeamId));
  }
  function addHighlight(id: string, label: string, name: string, detail: string, value?: string, insight?: string) {
    const profileId = smatProfile(id);
    featuredDomestic.add(profileId ?? id);
    smatHighlights.push({ id, label, name, detail, value, insight, profileId });
  }

  const currentStats = Object.entries(domestic?.playerStats ?? {});
  const careerStats = Object.entries(smat.playerCareerStats ?? {});
  const strikeRate = (stats: SmatPlayerStats) => (stats.balls ?? 0) >= 40 ? stats.runs * 100 / stats.balls! : undefined;
  const economy = (stats: SmatPlayerStats) => (stats.bowlingBalls ?? 0) >= 36 && stats.runsConceded !== undefined
    ? stats.runsConceded * 6 / stats.bowlingBalls! : undefined;
  const battingAverage = (stats: SmatPlayerStats) => (stats.dismissals ?? 0) >= 3 ? stats.runs / stats.dismissals! : undefined;
  function rateDetail(stats: SmatPlayerStats, bowling: boolean) {
    const rate = bowling ? economy(stats) : strikeRate(stats);
    if (rate === undefined) return `${stats.matches} played`;
    return bowling ? `${rate.toFixed(2)} econ · ${stats.matches} played` : `${rate.toFixed(1)} SR · ${stats.matches} played`;
  }
  for (const [metric, label, archived] of [
    ["runs", "Run scorer", editionArchive?.leadingRunScorer],
    ["wickets", "Wicket taker", editionArchive?.leadingWicketTaker],
  ] as const) {
    if (!activeResults && archived && archived.value > 0 && canShow(archived.playerId, archived.name)) {
      addHighlight(archived.playerId, label, archived.name,
        domesticTeams.get(archived.teamId) ?? archived.teamId, `${archived.value} ${metric}`);
      continue;
    }
    const top = (activeResults ? currentStats : careerStats).filter(([id, stats]) =>
      stats[metric] > 0 && smatMembers.has(id) && canShow(id))
      .sort(([idA, a], [idB, b]) => b[metric] - a[metric] || idA.localeCompare(idB))[0];
    if (!top) continue;
    const [id, stats] = top;
    const member = smatMembers.get(id)!;
    addHighlight(id, activeResults ? label : `Career ${metric}`, member.name,
      domesticTeams.get(member.teamId) ?? member.teamId, `${stats[metric]} ${metric}`, rateDetail(stats, metric === "wickets"));
  }

  if (activeResults) {
    const innings = Array.from(domesticLogs).flatMap(([id, results]) =>
      smatMembers.has(id) && canShow(id) ? results.filter(result => result.runs >= 30).map(result => ({ id, result })) : [])
      .sort((a, b) => b.result.runs - a.result.runs || a.result.balls - b.result.balls)[0];
    if (innings) {
      const member = smatMembers.get(innings.id)!;
      addHighlight(innings.id, "Standout innings", member.name,
        `${domesticTeams.get(member.teamId) ?? member.teamId} vs ${innings.result.opponent}`,
        `${innings.result.runs} (${innings.result.balls})`, innings.result.balls ? `${(innings.result.runs * 100 / innings.result.balls).toFixed(1)} SR` : undefined);
    }
  }

  if (activeResults) {
    for (const { label, getRate, unit, ascending, precision } of [
      { label: "Fast scoring", getRate: strikeRate, unit: "SR", ascending: false, precision: 1 },
      { label: "Run control", getRate: economy, unit: "econ", ascending: true, precision: 2 },
      { label: "Batting average", getRate: battingAverage, unit: "avg", ascending: false, precision: 1 },
    ]) {
      const top = currentStats.flatMap(([id, stats]) => {
        const member = smatMembers.get(id);
        const rate = getRate(stats);
        return member && canShow(id) && rate !== undefined ? [{ id, member, rate, stats }] : [];
      }).sort((a, b) => (ascending ? a.rate - b.rate : b.rate - a.rate) || a.id.localeCompare(b.id))[0];
      if (!top) continue;
      const { id, member, rate, stats } = top;
      addHighlight(id, label, member.name, domesticTeams.get(member.teamId) ?? member.teamId,
        `${rate.toFixed(precision)} ${unit}`, `${unit === "econ" ? stats.wickets + " wkts" : stats.runs + " runs"} · ${stats.matches} played`);
    }
  }
  const deskIds = new Set(dispatches[0].prospects.map(row => row.id));
  const watchList = Array.from(smatMembers.values()).filter(member => {
    const player = players[smatProfile(member.id) ?? ""];
    return member.age <= 25 && canShow(member.id) && !player?.isIplRetired;
  });
  function watchRank(member: typeof watchList[number]) {
    const player = players[smatProfile(member.id) ?? ""];
    return member.potential - Math.max(0, member.age - 19) * 1.5
      - Math.min(18, (player?.iplStats.matches ?? 0) * 0.4) - (deskIds.has(member.id) ? 5 : 0);
  }
  watchList.sort((a, b) => watchRank(b) - watchRank(a) || a.name.localeCompare(b.name));
  const battingWatch = watchList.find(member => member.role === "Batsman" || member.role === "WK-Batsman");
  const bowlingWatch = watchList.find(member => member.role === "Pace Bowler" || member.role === "Spin Bowler");
  const diverseWatch = !smatHighlights.length ? [battingWatch, bowlingWatch, ...watchList] : watchList;
  for (const member of diverseWatch) {
    if (smatHighlights.length >= 6) break;
    if (!member || !canShow(member.id)) continue;
    const report = bestReports.get(smatProfile(member.id) ?? "");
    const role = member.role === "WK-Batsman" ? "Wicketkeeper-batter" : member.role;
    const player = players[smatProfile(member.id) ?? ""];
    const current = player ? getRawAuctionRating(player) : undefined;
    const stats = activeResults ? domestic?.playerStats[member.id] : smat.playerCareerStats?.[member.id];
    const hasStats = stats && (stats.runs > 0 || stats.wickets > 0);
    const bowling = member.role === "Pace Bowler" || member.role === "Spin Bowler";
    const rating = current !== undefined ? `CA ${current}` : bowling ? `Bowl ${member.bowling}` :
      member.role === "All-Rounder" ? `Bat ${member.batting} · Bowl ${member.bowling}` : `Bat ${member.batting}`;
    const insight = hasStats ? rateDetail(stats, bowling) : report ? `${rating} · PA ${report.potentialRange.join("–")}` : rating;
    addHighlight(member.id, (report?.potentialRange[0] ?? 0) >= 78 ? "Scouted prospect" : role,
      member.name, `${domesticTeams.get(member.teamId) ?? member.teamId} · Age ${member.age}`,
      hasStats ? figures(stats) : undefined, insight);
  }
  const domesticResults = { highlights: smatHighlights,
    edition: activeResults ? domestic?.season : archive?.season,
    archived: !activeResults && !!archive };
  return { articles, ledger, dispatches, domesticResults, nextSeason, auctionType };
}

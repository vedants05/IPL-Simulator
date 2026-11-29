import { formatPrice } from "./auctionRules";
import { getKnockoutStageLabel } from "./leagueSchedule";
import type { MatchSimulationRecord } from "./matchSimulation";
import type { LeagueHistorySeason, LeagueHistoryStanding } from "@/lib/data/leagueHistory";
import type { AuctionState, Team, TradeRecord } from "@/lib/types";
import type { CareerStaffState, StaffEmploymentEvent } from "./staffContracts";
import type { DeveloperActivity } from "./developerActivity";

export interface ManagerTimelineEvent {
  id: string;
  season: number;
  date?: string;
  title: string;
  detail?: string;
  result?: string;
  highlight?: string;
  championship?: boolean;
}

export interface TimelineMatchHighlights {
  lastBall?: string;
  comeback?: string;
  performance?: string;
  batting?: { name: string; runs: number };
  bowling?: { name: string; wickets: number; runs: number };
  captainId?: string;
}

interface TimelineFixture {
  id: string;
  matchNumber: number;
  date?: string;
  time?: string;
  stage?: string;
  label?: string;
  teamA: string;
  teamB: string;
  played: boolean;
  winner?: string;
  scoreA?: { runs: number; wickets: number };
  scoreB?: { runs: number; wickets: number };
  simulation?: MatchSimulationRecord;
  archivedResultText?: string;
  timelineHighlights?: TimelineMatchHighlights;
}

const betterBowling = (a: { wickets: number; runs: number }, b: { wickets: number; runs: number }) =>
  b.wickets - a.wickets || a.runs - b.runs;

const headCoach = (roles?: string[]) => roles?.includes("head_coach") ?? false;
const coachAppointed = (event: StaffEmploymentEvent) => headCoach(event.roles)
  && (event.kind === "appointed" || (event.kind === "role_changed" && event.previousRoles !== undefined && !headCoach(event.previousRoles)));
const coachDeparted = (event: StaffEmploymentEvent) => event.kind === "role_changed"
  ? headCoach(event.previousRoles) && !headCoach(event.roles)
  : headCoach(event.roles) && (event.kind === "released" || event.kind === "contract_expired");

function coachDepartureStory(event: StaffEmploymentEvent, name: string, club: string): string {
  if (event.kind === "role_changed") return `${name} stepped out of the head coach role at ${club} during the ${event.season} season.`;
  switch (event.reason ?? (event.kind === "contract_expired" ? "contract_expired" : undefined)) {
    case "contract_expired": return `${name} left ${club} after their contract expired without a renewal in ${event.season}.`;
    case "club_sacked": return `${club} dismissed ${name} as head coach in ${event.season}.`;
    case "staff_resigned": return `${name} resigned as head coach of ${club} in ${event.season}.`;
    case "mutual_termination": return `${name} and ${club} agreed to end their contract in ${event.season}.`;
    case "retired": return `${name} retired while serving as head coach of ${club} in ${event.season}.`;
    default: return `${name} left the head coach role at ${club} in ${event.season}.`;
  }
}

export function summarizeTimelineMatch(match: MatchSimulationRecord, teamId: string): TimelineMatchHighlights {
  const batting = match.innings.find((innings) => innings.battingTeamId === teamId);
  const opposition = match.innings.find((innings) => innings.bowlingTeamId === teamId);
  const batter = batting?.batting.filter((entry) => !entry.didNotBat).sort((a, b) => b.runs - a.runs)[0];
  const bowler = opposition?.bowling.map((entry) => ({ name: entry.name, wickets: entry.wickets, runs: entry.runsConceded }))
    .filter((entry) => entry.wickets > 0).sort(betterBowling)[0];
  const result: TimelineMatchHighlights = {
    batting: batter && { name: batter.name, runs: batter.runs },
    bowling: bowler,
    captainId: match.lineups[teamId]?.captainId ?? undefined,
  };
  if (match.winnerId !== teamId) return result;
  const chase = match.innings[1];
  const balls = (match.conditions?.weather?.secondInningsOvers ?? 20) * 6;
  if (chase.battingTeamId === teamId && !match.superOver?.played && chase.target && chase.runs >= chase.target) {
    if (chase.legalBalls >= balls) {
      const last = chase.oversDetail.at(-1)?.deliveries.at(-1);
      result.lastBall = last?.isLegal ? last.commentary : "The target was reached with no legal balls remaining.";
    }
    const collapse = chase.fallOfWickets.find((entry) => entry.wicket >= 5 && entry.score <= 60);
    if (collapse) result.comeback = `Recovered from ${collapse.score}/${collapse.wicket} to win the chase.`;
  } else if (chase.bowlingTeamId === teamId && !match.superOver?.played && chase.target) {
    const startOfFinalOver = chase.oversDetail.find((over) => over.number === balls / 6 - 1);
    const needed = startOfFinalOver && chase.target - startOfFinalOver.scoreAfter;
    if (needed && needed <= 6 && chase.legalBalls > balls - 6) {
      result.comeback = `Defended ${needed} ${needed === 1 ? "run" : "runs"} in the final over.`;
    }
  }
  const partnership = batting?.partnerships.slice().sort((a, b) => b.runs - a.runs)[0];
  if (batter && batter.runs >= 100) result.performance = `${batter.name} scored ${batter.runs}.`;
  else if (bowler && bowler.wickets >= 5) result.performance = `${bowler.name} took ${bowler.wickets}/${bowler.runs}.`;
  else if (partnership && partnership.runs >= 100) result.performance = `${partnership.batterNames.join(" and ")} put on ${partnership.runs}.`;
  return result;
}

type StatsArchive = { season: number; fixtures: unknown[]; timelineFixtures?: unknown[]; playerMatchLogs?: Record<string, unknown[]> };

export function buildManagerTimeline({ teamId, teams, names, initialSeason, currentSeason, fixtures, standings, archives, history, staff, activity, trades, auction }: {
  teamId: string;
  teams: Record<string, Team>;
  names: (id: string) => string;
  initialSeason: number;
  currentSeason: number;
  fixtures: TimelineFixture[];
  standings: Pick<LeagueHistoryStanding, "teamId">[];
  archives: StatsArchive[];
  history: LeagueHistorySeason[];
  staff: CareerStaffState;
  activity: DeveloperActivity[];
  trades: TradeRecord[];
  auction: AuctionState | null;
}): ManagerTimelineEvent[] {
  if (!teamId) return [];
  const events: ManagerTimelineEvent[] = [];
  const teamName = (id: string) => teams[id]?.name ?? id;
  const club = teamName(teamId);
  events.push({ id: "career-start", season: initialSeason, title: "Managerial career begins", detail: `You took charge of ${club}.` });
  const fixturesBySeason = new Map<number, Map<string, TimelineFixture>>();
  const addFixture = (season: number, fixture: TimelineFixture) => {
    if (season < initialSeason || season > currentSeason || !fixture?.id) return;
    if (!fixturesBySeason.has(season)) fixturesBySeason.set(season, new Map());
    const seasonFixtures = fixturesBySeason.get(season)!;
    const previous = seasonFixtures.get(fixture.id);
    if (previous?.played && !fixture.played) return;
    seasonFixtures.set(fixture.id, { ...previous, ...fixture });
  };
  for (const archive of archives) {
    for (const fixture of (archive.timelineFixtures ?? archive.fixtures ?? []) as TimelineFixture[]) addFixture(archive.season, fixture);
  }
  for (const fixture of fixtures) addFixture(fixture.date ? Number(fixture.date.slice(0, 4)) : currentSeason, fixture);
  const outcomes = new Map(history.filter((row) => row.season >= initialSeason && row.season <= currentSeason && row.source === "career").map((row) => [row.season, row]));
  const seasons = Array.from(new Set([...Array.from(fixturesBySeason.keys()), ...Array.from(outcomes.keys())])).sort((a, b) => a - b);
  const finalNotes = new Map<number, { detail?: string; highlight?: string }>();
  let matches = 0, wins = 0, streak = 0, longestStreak = 0, teamBest = 0, battingBest = 0;
  let bowlingBest = { wickets: 0, runs: 0 };
  let completeMatchHistory = true;
  let qualified = false;
  const captainChanges = activity.filter((event) => event.id.startsWith(`manager-captain:${teamId}:`));
  let captain: string | undefined;

  for (const season of seasons) {
    const ordered = Array.from(fixturesBySeason.get(season)?.values() ?? []).sort((a, b) =>
      (a.date ?? "").localeCompare(b.date ?? "") || (a.time ?? "").localeCompare(b.time ?? "") || a.matchNumber - b.matchNumber);
    const hasLeague = ordered.some((fixture) => !getKnockoutStageLabel(fixture));
    const own = (match: TimelineFixture) => match.teamA === teamId || match.teamB === teamId;
    const outcome = outcomes.get(season);
    const leagueStandings = outcome?.standings ?? (season === currentSeason ? standings : undefined);
    const standing = outcome?.standings?.find((row) => row.teamId === teamId);
    if (!hasLeague && (!standing || standing.played > 0)) {
      if (standing) {
        if (completeMatchHistory) {
          for (const milestone of [1, 50, 100, 200]) {
            if (matches < milestone && matches + standing.played >= milestone) {
              events.push({ id: `career-match:${milestone}`, season, title: milestone === 1 ? "First match in charge" : `${milestone} matches in charge` });
            }
          }
          if (!wins && standing.won > 0) events.push({ id: "career-first-win", season, title: "First win" });
        }
        matches += standing.played;
        wins += standing.won;
      } else {
        completeMatchHistory = false;
      }
      streak = 0;
    }
    const points = new Map<string, number>();
    const remaining = new Map<string, number>();
    const league = ordered.filter((match) => !getKnockoutStageLabel(match));
    for (const match of league) for (const id of [match.teamA, match.teamB]) remaining.set(id, (remaining.get(id) ?? 0) + 1);
    const clinched = (places: number) => Array.from(remaining).filter(([id, left]) =>
      id !== teamId && (points.get(id) ?? 0) + 2 * left >= (points.get(teamId) ?? 0)).length < places;
    const eliminated = () => Array.from(points).filter(([id, value]) =>
      id !== teamId && value > (points.get(teamId) ?? 0) + 2 * (remaining.get(teamId) ?? 0)).length >= 4;
    const scheduledLeagueCount = Object.keys(teams).length * 7;
    const canAssessQualification = hasLeague && league.length === scheduledLeagueCount;
    const oldLogs = archives.find((entry) => entry.season === season)?.playerMatchLogs ?? {};
    const matchIds = new Set(ordered.filter((match) => match.played && own(match)).map((match) => match.id));
    const performances = new Map<string, Array<{ name: string; runs: number; wickets: number; conceded: number }>>();
    for (const [playerId, logs] of Object.entries(oldLogs)) for (const raw of logs) {
      const log = raw as { id: string; opponentId: string; batting?: string; bowling?: string };
      if (!log || log.opponentId === teamId || !matchIds.has(log.id)) continue;
      const figures = log.bowling?.match(/^(\d+)\/(\d+)/);
      const rows = performances.get(log.id) ?? [];
      rows.push({ name: names(playerId), runs: Number(log.batting?.match(/^\d+/)?.[0] ?? 0), wickets: Number(figures?.[1] ?? 0), conceded: Number(figures?.[2] ?? 0) });
      performances.set(log.id, rows);
    }
    let leagueMatches = 0;
    for (const match of ordered) {
      if (!match.played) continue;
      const stage = getKnockoutStageLabel(match);
      const wasTopTwo = canAssessQualification && clinched(2);
      const wasQualified = canAssessQualification && clinched(4);
      const wasEliminated = canAssessQualification && eliminated();
      if (!stage) {
        leagueMatches++;
        for (const id of [match.teamA, match.teamB]) {
          remaining.set(id, (remaining.get(id) ?? 1) - 1);
          points.set(id, (points.get(id) ?? 0) + (match.winner ? Number(match.winner === id) * 2 : 1));
        }
      }
      const place = leagueStandings?.findIndex((row) => row.teamId === teamId) ?? -1;
      const settled = leagueMatches === league.length && place >= 0;
      const nowTopTwo = canAssessQualification && (clinched(2) || settled && place < 2);
      const nowQualified = canAssessQualification && (clinched(4) || settled && place < 4);
      const nowEliminated = canAssessQualification && (eliminated() || settled && place >= 4);
      const ours = own(match);
      const won = match.winner === teamId;
      const score = match.teamA === teamId ? match.scoreA : match.scoreB;
      const result = match.simulation?.resultText ?? match.archivedResultText ?? [
        match.winner ? `${teamName(match.winner)} won.` : "No winner recorded.",
        match.scoreA && match.scoreB ? `${match.teamA} ${match.scoreA.runs}/${match.scoreA.wickets} · ${match.teamB} ${match.scoreB.runs}/${match.scoreB.wickets}` : "",
      ].filter(Boolean).join(" ");
      const highlights = match.timelineHighlights ?? (match.simulation && summarizeTimelineMatch(match.simulation, teamId));
      const reasons: string[] = [], details: string[] = [], records: string[] = [];
      if (!stage) {
        if (!wasQualified && nowQualified) {
          reasons.push(qualified ? "Playoff place secured" : "First playoff qualification");
          qualified = true;
        }
        if (!wasTopTwo && nowTopTwo) reasons.push("Top-two finish secured");
        if (!wasEliminated && nowEliminated) reasons.push("Playoff hopes ended");
        if (reasons.length && place >= 0 && settled) details.push(`${club} finished #${place + 1} in the league as the regular season came to a close.`);
      }
      if (ours) {
        matches++;
        if (won) wins++;
        streak = won ? streak + 1 : 0;
        if (completeMatchHistory && [1, 50, 100, 200].includes(matches)) reasons.push(matches === 1 ? "First match in charge" : `${matches} matches in charge`);
        if (completeMatchHistory && won && wins === 1) reasons.push("First win");
        if (streak > longestStreak) {
          longestStreak = streak;
          if (streak >= 3) records.push(`${club} win ${streak} in a row`);
        }
        if (score && score.runs > teamBest) {
          teamBest = score.runs;
          records.push(`New team high: ${score.runs}/${score.wickets}`);
        }
        const logged = performances.get(match.id) ?? [];
        const batter = highlights?.batting ?? logged.slice().sort((a, b) => b.runs - a.runs)[0];
        const bowler = highlights?.bowling ?? logged.map((entry) => ({ ...entry, runs: entry.conceded })).sort(betterBowling)[0];
        if (batter && batter.runs > battingBest) {
          battingBest = batter.runs;
          records.unshift(`${batter.name} sets a new batting record with ${batter.runs}`);
        }
        if (bowler && bowler.wickets > 0 && betterBowling(bowler, bowlingBest) < 0) {
          bowlingBest = bowler;
          records.unshift(`${bowler.name} sets a new bowling record with ${bowler.wickets}/${bowler.runs}`);
        }
        if (stage && stage !== "Final") {
          reasons.unshift(won ? stage === "Eliminator" ? "Eliminator won" : "Reached the IPL final"
            : stage === "Qualifier 1" ? "Lost Qualifier 1" : `Eliminated in ${stage}`);
          if (!qualified) {
            reasons.push("First recorded playoff appearance");
            qualified = true;
          }
        }
        if (stage === "Final" && !outcome) reasons.unshift(won ? `${season} IPL champions` : "IPL runners-up");
        if (highlights?.lastBall) { reasons.push("Last-ball win"); details.push(highlights.lastBall); }
        if (/super over/i.test(result) || match.simulation?.superOver?.played) reasons.push("Super Over finish");
        else if (won && /won by [1-3] runs?\b/i.test(result)) reasons.push("Narrow defence");
        if (highlights?.comeback) { reasons.push("Comeback win"); details.push(highlights.comeback); }
        if (won && (stage || nowQualified && !wasQualified)) {
          const performance = highlights?.performance
            ?? (batter && batter.runs >= 100 ? `${batter.name} scored ${batter.runs}.` : undefined)
            ?? (bowler && bowler.wickets >= 5 ? `${bowler.name} took ${bowler.wickets}/${bowler.runs}.` : undefined);
          if (performance) details.push(performance);
        }
        if (highlights?.captainId) {
          if (captain !== highlights.captainId && !captainChanges.some((event) => event.season === season && event.id.endsWith(`:${highlights.captainId}`))) {
            const name = names(highlights.captainId);
            const opponent = teamName(match.teamA === teamId ? match.teamB : match.teamA);
            events.push({
              id: `captain:${match.id}`, season, date: match.date,
              title: `${name} leads the side`,
              detail: `${name} captained ${club} against ${opponent} in ${season}.`,
            });
          }
          captain = highlights.captainId;
        }
      }
      if (ours && reasons.length && !details.length) {
        const opponent = teamName(match.teamA === teamId ? match.teamB : match.teamA);
        if (stage === "Qualifier 1" && !won) details.push(`${opponent} went straight to the final, leaving ${club} another chance in Qualifier 2.`);
        else if (stage && won && stage !== "Final") details.push(stage === "Eliminator"
          ? `${club} beat ${opponent} in the Eliminator to keep their title hopes alive.`
          : `${club} booked a place in the final by beating ${opponent} in ${stage}.`);
        else if (stage && !won && stage !== "Final") details.push(`${club}’s playoff run ended against ${opponent} in the ${stage}.`);
        else if (reasons.includes("First win")) details.push(`Your first win in charge of ${club} came against ${opponent}.`);
        else if (reasons.includes("First match in charge")) details.push(`Your first match in charge of ${club} was against ${opponent}.`);
        else if (reasons.some((reason) => /matches in charge$/.test(reason))) details.push(`You reached the milestone against ${opponent} in your ${season} campaign with ${club}.`);
      }
      if (!details.length && reasons.some((reason) => /playoff place|playoff qualification|top-two|playoff hopes/i.test(reason))) {
        details.push(reasons.includes("Playoff hopes ended")
          ? `After this result, ${club} could no longer finish in the top four.`
          : `This result guaranteed ${club} a ${reasons.includes("Top-two finish secured") ? "top-two league finish" : "place in the playoffs"}.`);
      }
      if (ours && !reasons.length && records.length) {
        details.push(`The record came against ${teamName(match.teamA === teamId ? match.teamB : match.teamA)} during ${club}’s ${season} campaign.`);
      }
      const detail = details.slice(0, 2).join(" ") || undefined;
      const highlight = reasons[1] ?? records[0];
      if (stage === "Final" && outcome) {
        finalNotes.set(season, { detail, highlight: reasons.find((reason) => /last-ball|comeback|super over|narrow/i.test(reason)) ?? records[0] });
        continue; // The season card covers the final.
      }
      if (reasons.length || records.length) events.push({
        id: `match:${match.id}`, season, date: match.date,
        title: reasons[0] ?? records[0],
        result, detail, highlight: reasons.length ? highlight : undefined,
        championship: stage === "Final" && won,
      });
    }
  }

  let titles = 0;
  for (const [season, outcome] of Array.from(outcomes.entries()).sort(([a], [b]) => a - b)) {
    const champion = outcome.championTeamId === teamId;
    const runnerUp = outcome.runnerUpTeamId === teamId;
    const index = outcome.standings?.findIndex((row) => row.teamId === teamId) ?? -1;
    const row = index >= 0 ? outcome.standings?.[index] : undefined;
    const final = Array.from(fixturesBySeason.get(season)?.values() ?? []).find((match) => match.played && getKnockoutStageLabel(match) === "Final");
    if (champion) titles++;
    const finalResult = final?.simulation?.resultText ?? final?.archivedResultText;
    const playedFinal = champion || runnerUp;
    const notes = playedFinal ? finalNotes.get(season) : undefined;
    events.push({
      id: `season:${season}`, season, date: final?.date,
      championship: champion,
      title: champion ? `${season} IPL champions` : runnerUp ? "IPL runners-up" : `${season} season review`,
      result: playedFinal ? finalResult ?? `Final vs ${teamName(champion ? outcome.runnerUpTeamId : outcome.championTeamId)}` : undefined,
      detail: [
        champion && titles === 1 && `${club} lifted their first IPL trophy under your management.`,
        row && `They finished #${index + 1} in the league with ${row.won} wins and ${row.lost} losses${row.noResults ? `, plus ${row.noResults} without a result` : ""}.`,
        notes?.detail,
      ].filter(Boolean).join(" "),
      highlight: notes?.highlight,
    });
    for (const [label, honour] of [["Orange Cap", outcome.orangeCap], ["Purple Cap", outcome.purpleCap], ["MVP", outcome.mvp], ["Emerging Player", outcome.emergingPlayer]] as const) {
      if (honour?.teamId === teamId) events.push({
        id: `award:${season}:${label}`, season, date: final?.date, title: `${honour.name} wins ${label}`,
        detail: label === "Orange Cap" ? `${honour.name} finished the ${season} IPL as its leading run-scorer while playing for ${club}.`
          : label === "Purple Cap" ? `${honour.name} led the ${season} IPL in wickets while playing for ${club}.`
          : `${honour.name} earned the ${label} award for their performances with ${club} in ${season}.`,
      });
    }
  }

  const coachingHistory = staff.employmentHistory.filter((event) => event.teamId === teamId);
  const titleEvents = events.filter((event) => event.championship && event.id.startsWith("season:"));
  for (let index = 0; index < coachingHistory.length; index++) {
    const event = coachingHistory[index];
    const appointed = coachAppointed(event);
    const departed = coachDeparted(event);
    if (!appointed && !departed) continue;
    const name = staff.contracts[event.staffId]?.fullName ?? staff.generatedProfiles?.[event.staffId]?.fullName ?? "The head coach";
    let detail = `${name} took charge as head coach of ${club} in ${event.season}.`;
    if (departed) {
      detail = coachDepartureStory(event, name, club);
      const prior = coachingHistory.slice(0, index).filter((entry) => entry.staffId === event.staffId);
      const appointment = prior.reverse().find((entry) => coachAppointed(entry) || coachDeparted(entry));
      const start = appointment && coachAppointed(appointment) ? appointment : undefined;
      const won = titleEvents.filter((title) => {
        const reviewedAsCoach = staff.performanceReviews?.some((review) =>
          review.teamId === teamId && review.season === title.season && review.headCoachStaffId === event.staffId);
        if (title.season > event.season || (title.date && title.date > event.effectiveOn)) return false;
        if (title.date === event.effectiveOn) return reviewedAsCoach;
        if (start) return title.date ? title.date > start.effectiveOn : title.season > start.season && title.season < event.season;
        return reviewedAsCoach;
      }).length;
      if (won) detail += ` ${club} won ${won === 1 ? "an IPL title" : `${won} IPL titles`} with ${name} as head coach during that spell.`;
    }
    events.push({
      id: `coach:${event.id}`, season: event.season, date: event.effectiveOn,
      title: `${name} ${appointed ? "appointed head coach" : "leaves the head coach role"}`, detail,
    });
  }
  for (const event of captainChanges) {
    const previous = event.detail.startsWith("Previous captain: ") ? event.detail.slice("Previous captain: ".length) : undefined;
    const appointed = event.title.endsWith(" appointed captain");
    const detail = appointed
      ? `${event.title.replace(/ appointed captain$/, "")} took over as captain of ${club} in ${event.season}.${previous ? ` They succeeded ${previous}.` : ""}`
      : `${previous ?? "The captain"} stepped down as captain of ${club} in ${event.season}.`;
    events.push({ ...event, detail });
  }
  const additions = new Map<string, { season: number; date?: string; price: number; playerId: string; lot: number }>();
  for (const event of activity) {
    if (event.id.startsWith("trade:opening:")) continue;
    if (event.id.startsWith("trade:") && (event.title.startsWith(`${club} traded with `) || event.title.endsWith(` traded with ${club}`))) {
      const movement = /^(.+?) → (.+?); (.+?) → ([^.]+)\./.exec(event.detail);
      if (movement) {
        const [, firstPlayers, firstClub, secondPlayers, secondClub] = movement;
        const exchanged = firstClub === club
          ? { incoming: firstPlayers, outgoing: secondPlayers, partner: secondClub }
          : { incoming: secondPlayers, outgoing: firstPlayers, partner: firstClub };
        events.push({ ...event, detail: `${club} brought in ${exchanged.incoming} from ${exchanged.partner}, sending ${exchanged.outgoing} the other way.` });
      } else {
        events.push(event);
      }
    }
    const sale = /^auction-sale:\d+:(\d+):([^:]+):([^:]+):(\d+)$/.exec(event.id);
    if (sale?.[3] === teamId) additions.set(`${event.season}:${sale[1]}:${sale[2]}`, { season: event.season, date: event.date, lot: Number(sale[1]), playerId: sale[2], price: Number(sale[4]) });
  }
  for (const trade of trades) {
    if (trade.source === "opening") continue;
    if (trade.fromTeamId !== teamId && trade.toTeamId !== teamId) continue;
    const from = trade.fromTeamId === teamId;
    const outgoing = from ? trade.outgoingPlayerIds : trade.incomingPlayerIds;
    const incoming = from ? trade.incomingPlayerIds : trade.outgoingPlayerIds;
    events.push({ id: `trade:${trade.id}`, season: trade.season, date: trade.date,
      title: `Trade with ${teamName(from ? trade.toTeamId : trade.fromTeamId)}`,
      detail: `${club} brought in ${incoming.map(names).join(", ")} from ${teamName(from ? trade.toTeamId : trade.fromTeamId)}, sending ${outgoing.map(names).join(", ")} the other way.` });
  }
  if (auction) for (const sale of auction.saleHistory) {
    const key = `${auction.season}:${sale.lot}:${sale.playerId}`;
    if (sale.teamId === teamId && !additions.has(key)) additions.set(key, { ...sale, season: auction.season });
  }
  let recordPrice = 0;
  for (const sale of Array.from(additions.values()).sort((a, b) => a.season - b.season || a.lot - b.lot)) {
    if (sale.season < initialSeason || sale.price <= recordPrice) continue;
    recordPrice = sale.price;
    events.push({ id: `signing:${sale.season}:${sale.lot}`, season: sale.season, date: sale.date,
      title: `Record signing: ${names(sale.playerId)}`,
      detail: `${club} paid ${formatPrice(sale.price)} for ${names(sale.playerId)} at the ${sale.season} auction, making it your most expensive signing at the time.` });
  }
  return Array.from(new Map(events.filter((event) => event.season >= initialSeason && event.season <= currentSeason)
    .map((event) => [event.id, event])).values())
    .sort((a, b) => a.season - b.season || (a.date ?? "").localeCompare(b.date ?? ""));
}

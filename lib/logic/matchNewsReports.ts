import type { MatchSimulationRecord } from "./matchSimulation";
import type { UnifiedMatchRecord } from "../../components/match/MatchScorecardModal";

interface MatchContext {
  simulation?: MatchSimulationRecord;
  matchNumber: number;
  stage?: string;
  result: string;
  scoreLine: string;
  teams: Record<string, { name: string }>;
  fixture?: Pick<UnifiedMatchRecord, "teamA" | "teamB" | "scoreA" | "scoreB" | "scorecard">;
}
interface Performance {
  playerId: string;
  teamId: string;
  runs: number;
  balls: number;
  wickets: number;
  conceded: number;
}

function story(title: string, subheading: string, paragraphs: string[], scoreLine: string) {
  const prose = paragraphs.filter(Boolean).join("\n\n");
  return {
    title, subheading,
    content: [prose, scoreLine].filter(Boolean).join("\n\n"),
    sections: [{ text: prose }, { heading: "Scorecard", text: scoreLine, kind: "package" as const }],
  };
}

const nameOf = (context: MatchContext, teamId: string) => context.teams[teamId]?.name ?? teamId;
const inningsScore = (innings: { runs: number; wickets: number }) => `${innings.runs}/${innings.wickets}`;

export function buildPerformanceReport(context: MatchContext, playerName: string, performance: Performance, teamWon: boolean) {
  const { simulation } = context;
  const battingInnings = simulation?.innings.find(innings => innings.battingTeamId === performance.teamId);
  const bowlingInnings = simulation?.innings.find(innings => innings.bowlingTeamId === performance.teamId);
  const legacyBatting = context.fixture?.teamA === performance.teamId ? context.fixture.scorecard?.inningsA : context.fixture?.scorecard?.inningsB;
  const batting = (battingInnings?.batting ?? legacyBatting?.batting)?.find(row => row.id === performance.playerId);
  const bowling = bowlingInnings?.bowling.find(row => row.id === performance.playerId);
  const team = nameOf(context, performance.teamId);
  const hit = performance.runs >= 50;
  const figures = `${performance.wickets} for ${performance.conceded}`;
  const knock = `${performance.runs}${batting?.notOut ? " not out" : ""} from ${performance.balls} balls`;
  const both = hit && performance.wickets >= 3;
  const headline = both ? `${playerName} makes an impact in both innings for ${team}`
    : hit ? `${playerName} hits ${performance.runs}${batting?.notOut ? "*" : ""}${teamWon ? ` as ${team} win` : ` for ${team}`}`
      : `${playerName} takes ${figures} ${teamWon ? `in ${team} win` : `for ${team}`}`;
  const standout = both ? `${knock} and figures of ${figures}` : hit ? knock : figures;
  const result = simulation?.resultText || context.result;
  const venue = simulation?.conditions.stadiumName ? ` at ${simulation.conditions.stadiumName}` : "";
  const outcome = result.replace(/[.!]$/, "");
  const introduction = both
    ? `${playerName} contributed in both innings${venue}, making ${knock} and taking ${figures}. ${outcome}.`
    : hit
      ? `${playerName} made ${knock}${venue}${teamWon ? ` to help ${team} to victory` : ` for ${team}`}. ${outcome}.`
      : `${playerName} took ${figures}${venue}${bowlingInnings?.wickets ? `, accounting for ${performance.wickets} of the ${bowlingInnings.wickets} wickets to fall` : ""}. ${outcome}.`;
  const battingDetails: string[] = [];
  const closing: string[] = [];
  if (hit && performance.balls > 0) {
    const strikeRate = (100 * performance.runs / performance.balls).toFixed(1);
    const totals = context.fixture?.teamA === performance.teamId ? context.fixture.scoreA : context.fixture?.scoreB;
    const teamRuns = battingInnings?.runs ?? totals?.runs;
    const share = teamRuns ? Math.round(100 * performance.runs / teamRuns) : 0;
    const boundaries = batting?.fours === undefined || batting.sixes === undefined ? ""
      : ` ${batting.fours} fours and ${batting.sixes} sixes supplied ${batting.fours * 4 + batting.sixes * 6} of those runs.`;
    battingDetails.push(share >= 50
      ? `The innings depended heavily on ${playerName}, who supplied ${share}% of ${team}'s runs while scoring at a strike rate of ${strikeRate}.${boundaries}`
      : `${playerName} kept the scoring moving at a strike rate of ${strikeRate}.${boundaries}`);
  }
  const partnership = battingInnings?.partnerships?.filter(pair => pair.batterIds.includes(performance.playerId) && pair.runs > 0)
    .sort((a, b) => b.runs - a.runs)[0];
  if (hit && partnership) {
    const partnerIndex = partnership.batterIds.findIndex(id => id !== performance.playerId);
    const partner = partnership.batterNames[partnerIndex];
    if (partner) battingDetails.push(`The most productive stretch came alongside ${partner}, when the pair added ${partnership.runs} in ${partnership.balls} balls.`);
  }
  if (hit && battingInnings) {
    const deliveries = battingInnings.oversDetail?.flatMap(over => over.deliveries ?? []) ?? [];
    let runs = 0;
    const hundred = deliveries.find(ball => {
      if (ball.strikerId !== performance.playerId) return false;
      runs += ball.runsOffBat;
      return runs >= 100;
    });
    if (hundred) battingDetails.push(`${playerName} reached three figures at ${hundred.displayBall}, with ${team} at ${hundred.scoreAfter}/${hundred.wicketsAfter}.${hundred.runsOffBat === 4 || hundred.runsOffBat === 6 ? " The milestone came with a boundary." : ""}`);
  }
  if (hit && battingInnings?.target) {
    closing.push(batting?.notOut
      ? `Chasing ${battingInnings.target}, ${team} finished on ${inningsScore(battingInnings)} with ${playerName} still at the crease.`
      : `That contribution took ${team} part of the way towards their target of ${battingInnings.target}. They finished on ${inningsScore(battingInnings)}.`);
  }
  if (performance.wickets > 0 && bowlingInnings) {
    const economy = bowling?.balls ? ` The spell cost ${(6 * performance.conceded / bowling.balls).toFixed(2)} runs per over.` : "";
    const victims = bowlingInnings.batting.filter(row => row.bowlerId === performance.playerId).map(row => row.name);
    closing.push(`${both ? "With the ball, " : ""}${playerName} ${victims.length ? `removed ${new Intl.ListFormat("en-GB").format(victims)}` : "made several breakthroughs"} as ${nameOf(context, bowlingInnings.battingTeamId)} finished on ${inningsScore(bowlingInnings)}.${economy}`);
  }
  const preview = teamWon ? `A return of ${standout} stood out in ${team}'s victory.`
    : `${standout.charAt(0).toUpperCase() + standout.slice(1)} was the individual highlight for ${team}. ${context.result.replace(/[.!]$/, "")}.`;
  return story(headline, preview, [introduction, battingDetails.join(" "), closing.join(" ")], context.scoreLine);
}

export function buildFixtureReport(context: MatchContext, winnerId?: string) {
  const { simulation } = context;
  const result = simulation?.resultText || context.result;
  const first = simulation?.innings[0];
  const second = simulation?.innings[1];
  const chaseOvers = simulation?.conditions?.weather?.secondInningsOvers;
  const opening = `${result.replace(/[.!]$/, "")}${simulation?.conditions.stadiumName ? ` at ${simulation.conditions.stadiumName}` : ""}.`;
  const paragraphs = [opening];
  const closing: string[] = [];
  const approach = context.matchNumber % 3;
  const rainShortened = Boolean(chaseOvers && chaseOvers < 20);
  const inningsParagraphs: string[] = [];
  if (!simulation && context.fixture) {
    const { teamA, teamB, scoreA, scoreB, scorecard } = context.fixture;
    for (const [clubId, score, card] of [[teamA, scoreA, scorecard?.inningsA], [teamB, scoreB, scorecard?.inningsB]] as const) {
      const top = card?.batting?.filter(row => (row.balls ?? 0) > 0).slice().sort((a, b) => (b.runs ?? 0) - (a.runs ?? 0))[0];
      const bowler = card?.bowling?.filter(row => (row.wickets ?? 0) > 0).slice().sort((a, b) => (b.wickets ?? 0) - (a.wickets ?? 0))[0];
      if (!score || (!top && !bowler)) continue;
      const club = nameOf(context, clubId);
      paragraphs.push([
        `${club} finished on ${inningsScore(score)}.`,
        top ? `${top.name} led their scoring with ${top.runs ?? 0} from ${top.balls} balls.` : "",
        bowler?.runsConceded !== undefined ? `${bowler.name} took ${bowler.wickets} for ${bowler.runsConceded} for the opposition.` : "",
      ].filter(Boolean).join(" "));
    }
  }
  for (const innings of [first, second]) {
    if (!innings) continue;
    const battingTeam = nameOf(context, innings.battingTeamId);
    const best = innings.batting.filter(row => !row.didNotBat).sort((a, b) => b.runs - a.runs)[0];
    const bowler = innings.bowling.filter(row => row.wickets > 0).sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];
    const stand = innings.partnerships?.slice().sort((a, b) => b.runs - a.runs)[0];
    const milestones = [
      best ? `${best.name} led the scoring with ${best.runs}${best.notOut ? " not out" : ""} from ${best.balls} balls.` : "",
      stand?.runs >= 25 ? `${stand.batterNames.join(" and ")} shared the innings' biggest stand, putting on ${stand.runs} from ${stand.balls} balls.` : "",
      bowler ? `${bowler.name} led the wicket takers in the innings with ${bowler.wickets} for ${bowler.runsConceded}.` : "",
    ];
    const powerplay = innings.oversDetail?.slice(0, 6);
    const sixth = powerplay?.length === 6 ? powerplay[5] : undefined;
    const isChase = innings === second && Boolean(innings.target);
    const target = isChase
      ? `${approach === 1 ? "The chase began with" : "In reply,"} ${battingTeam} ${approach === 1 ? "needing" : "needed"} ${innings.target} to win${rainShortened ? ` from ${chaseOvers} overs after rain shortened the chase` : ""}.`
      : "";
    const start = sixth ? `${battingTeam} reached ${inningsScore({ runs: sixth.scoreAfter, wickets: sixth.wicketsAfter })} after six overs.` : "";
    const finish = `${battingTeam} finished on ${inningsScore(innings)}.`;
    if (approach === 1 && !rainShortened) {
      const anchor = best && stand && stand.runs >= 25 && stand.batterIds.includes(best.id)
        ? `${best.name} made ${best.runs}${best.notOut ? " not out" : ""} from ${best.balls} balls and helped put together the innings' biggest stand of ${stand.runs} runs.`
        : milestones[0];
      inningsParagraphs.push([target, anchor, finish, milestones[2]].filter(Boolean).join(" "));
    } else if (approach === 2 && !rainShortened) {
      const resistance = bowler && bowler.wickets >= 2
        ? `${bowler.name} gave ${nameOf(context, innings.bowlingTeamId)} a way into the innings, taking ${bowler.wickets} for ${bowler.runsConceded}.`
        : "";
      inningsParagraphs.push([target, resistance || start, milestones[0], milestones[1], finish].filter(Boolean).join(" "));
    } else {
      inningsParagraphs.push([target || `${battingTeam} had first use of the pitch.`, start, ...milestones, finish].filter(Boolean).join(" "));
    }
  }
  const over16 = second?.oversDetail?.[15];
  if (second?.target && over16 && second.oversDetail.length > 16 && over16.scoreAfter < second.target) {
    const required = second.target - over16.scoreAfter;
    closing.push(`After 16 overs, ${nameOf(context, second.battingTeamId)} were ${over16.scoreAfter}/${over16.wicketsAfter} and needed another ${required} runs.`);
  }
  if (approach === 1 && !rainShortened && simulation?.playerOfTheMatchName) {
    paragraphs[0] = `${simulation.playerOfTheMatchName} took the match award. ${opening}`;
  } else if (simulation?.playerOfTheMatchName) closing.push(`The match award went to ${simulation.playerOfTheMatchName}.`);
  if (approach === 2 && !rainShortened && inningsParagraphs.length === 2 && closing.length) {
    paragraphs.push(closing.join(" "), ...inningsParagraphs);
  } else {
    paragraphs.push(...inningsParagraphs, closing.join(" "));
  }
  const winner = winnerId ? nameOf(context, winnerId) : undefined;
  const title = winner && second?.target && !simulation?.superOver && !/DLS|rain/i.test(result)
    ? second.battingTeamId === winnerId ? `${winner} chase down ${second.target} against ${nameOf(context, second.bowlingTeamId)}`
      : `${winner} hold off ${nameOf(context, second.battingTeamId)} in defence of ${first?.runs ?? second.target - 1}`
    : result;
  const preview = simulation?.playerOfTheMatchName ? `${simulation.playerOfTheMatchName} took the match award as ${context.result.replace(/[.!]$/, "")}.` : context.scoreLine;
  return story(title, preview, paragraphs, context.scoreLine);
}

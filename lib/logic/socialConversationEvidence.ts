import type { MatchSimulationRecord } from './matchSimulation';
import type { PublishedSocialPost } from './socialPublication';
import type { ReplyPoint } from './socialReplyInterpretation';
import { formatLongDatesInText } from './displayDate';

export interface SocialConversationEvidence {
  match?: MatchSimulationRecord;
  teamName: (id: string) => string;
}

export function conversationFact(point: ReplyPoint, root: PublishedSocialPost, evidence: SocialConversationEvidence) {
  const { match, teamName } = evidence;
  const { factQuestion, subject, candidates, team } = point;
  const facts = root.evidence;
  const id = subject?.id ?? facts?.playerId;
  const innings = match?.innings ?? [];
  const batter = innings.flatMap(entry => entry.batting).find(row => row.id === id && !row.didNotBat);
  const bowler = innings.flatMap(entry => entry.bowling).find(row => row.id === id && row.balls > 0);
  const weather = match?.conditions?.weather;
  const matchingEvent = !subject || !facts?.playerId || facts.playerId === subject.id;
  if (point.hypothetical || candidates?.length || /\b(?:last season|last year|last week|previous (?:match|game|season|year)|next (?:game|match|season)|career|other (?:match|game))\b/i.test(point.text)) return undefined;

  switch (factQuestion) {
    case 'runs':
    case 'balls':
    case 'strikeRate':
      if (batter) return `${batter.name} made ${batter.runs}${batter.notOut ? '*' : ''} from ${batter.balls}${batter.balls ? ` at a strike rate of ${(100 * batter.runs / batter.balls).toFixed(1)}` : ''}.`;
      if (factQuestion === 'runs' && team) {
        const entry = innings.find(row => row.battingTeamId === team.id);
        if (entry) return `${team.name} finished on ${entry.runs}/${entry.wickets}.`;
      }
      break;
    case 'wickets':
    case 'conceded':
    case 'economy':
      if (bowler) return `${bowler.name} took ${bowler.wickets} for ${bowler.runsConceded} from ${Math.floor(bowler.balls / 6)}${bowler.balls % 6 ? `.${bowler.balls % 6}` : ''} overs, at ${(6 * bowler.runsConceded / bowler.balls).toFixed(2)} an over.`;
      break;
    case 'winner': {
      const winner = match?.winnerId ?? root.match?.winner;
      if (winner) return `${teamName(winner)} won the match${match?.superOver?.played ? ' in the Super Over' : ''}.`;
      break;
    }
    case 'target': {
      const target = weather?.revisedTarget ?? innings[1]?.target;
      if (target) return `The ${weather?.dlsApplied ? 'revised ' : ''}target was ${target}${weather?.secondInningsOvers ? ` from ${weather.secondInningsOvers} overs` : ''}.`;
      break;
    }
    case 'overs':
      if (weather?.secondInningsOvers) return `The chasing side had ${weather.secondInningsOvers} overs${weather.dlsApplied ? ' after the rain adjustment' : ''}.`;
      break;
    case 'award':
      if (point.aspect === 'record' && root.tag === 'SeasonHonours' && root.graphic) return `${root.graphic.detail} won the ${root.graphic.title}.`;
      if (match?.playerOfTheMatchName && !/who won (?:the )?(?:orange|purple)|emerging player|season mvp/i.test(point.text)) return `${match.playerOfTheMatchName} was player of the match.`;
      break;
    case 'fee': {
      if (root.tag !== 'Auction' || !matchingEvent) break;
      const fee = facts?.feeCr ?? /₹\s*([\d.]+)\s*Cr/i.exec(root.graphic?.detail ?? root.comment)?.[1];
      const name = root.graphic?.title ?? subject?.name;
      if (fee !== undefined && name) return `${name} went for ₹${fee} Cr at that auction.`;
      break;
    }
    case 'tradeStatus': {
      if (!matchingEvent) break;
      const status = facts?.tradeStatus ?? (root.tag === 'TradeDesk' ? 'confirmed' : root.tag === 'TradeWatch' ? 'reported' : undefined);
      if (status) return status === 'confirmed' ? 'Both clubs completed the trade reported in this post.' : 'This post was reporting interest. There was no confirmation in that update.';
      break;
    }
    case 'return':
      if (matchingEvent && facts?.absenceThrough) return `The published availability window runs through ${formatLongDatesInText(facts.absenceThrough)}.`;
      if (matchingEvent && facts?.absenceSeason) return `The update says he’ll miss the full ${facts.absenceSeason} IPL season.`;
      break;
    case 'battingPosition':
      if (batter && !/who opened/i.test(point.text)) return `${batter.name} batted at No. ${batter.battingPosition} in this match.`;
      if (team) {
        const openers = innings.find(entry => entry.battingTeamId === team.id)?.batting.filter(row => !row.didNotBat && row.battingPosition <= 2);
        if (openers?.length === 2) return `${openers.map(row => row.name).join(' and ')} opened for ${team.name}.`;
      }
      break;
    case 'appearance': {
      if (!subject || !match || Object.keys(match.lineups).length < 2) break;
      const played = Object.values(match.lineups).some(lineup => [...lineup.startingXI, ...lineup.finalXI, ...(lineup.impactSubs ?? [])].includes(subject.id));
      return `${subject.name} ${played ? 'appeared' : 'didn’t appear'} in this match.`;
    }
    case 'bowlingOver': {
      const explicit = /\b(\d+)(?:st|nd|rd|th)\b/i.exec(point.text);
      const spell = team ? innings.find(entry => entry.bowlingTeamId === team.id)
        : innings.filter(entry => entry.bowling.some(row => row.id === subject?.id)).at(0);
      const over = explicit ? spell?.oversDetail.find(row => row.number === Number(explicit)) : spell?.oversDetail.at(-1);
      if (over) return `${over.bowlerName} bowled the ${explicit ? explicit[0] : 'last'} over of that innings.`;
      break;
    }
  }

  // Old editions may only have the published figures after the fixture rolls out of the season view.
  if (!match && root.tag === 'BattingStats' && ['runs', 'balls', 'strikeRate'].includes(factQuestion ?? '')) {
    const stat = /^([^:\n]+):\s*(\d+\*?) off (\d+)(?: at a strike rate of ([\d.]+))?/i.exec(root.comment);
    if (stat && (!subject || stat[1].toLowerCase() === subject.name.toLowerCase())) return `${stat[1]} made ${stat[2]} from ${stat[3]}${stat[4] ? ` at a strike rate of ${stat[4]}` : ''}.`;
  }
  return undefined;
}

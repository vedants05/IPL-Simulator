import type { NewsArticle } from "../../components/news/NewsPage";
import type { AuctionState, Player, Team, TradeRecord } from "../types";
import { buildAutomaticLineupSelection } from "./automaticLineupBuilder";
import { isAiBowlingOption } from "./aiLineupSelector";
import { addDaysToDateKey, daysBetweenDateKeys } from "./careerCalendar";
import { getIplAvailability, iplAvailabilityWindow, type AvailabilityPeriod } from "./matchAvailability";
import type { CareerStaffState } from "./staffContracts";
import type { PlayerInjury } from "./injuries";

interface PreseasonInput {
  season: number;
  day: string;
  opener: string;
  auctionDate: string;
  userTeamId: string;
  players: Record<string, Player>;
  teams: Record<string, Team>;
  auction?: Pick<AuctionState, "season" | "phase" | "saleHistory"> | null;
  previousTable?: readonly { teamId: string; won?: number; lost?: number; points?: number }[];
  previousChampion?: string;
  previousRunnerUp?: string;
  previousAwards?: { orangeCap?: { name: string; teamId: string }; purpleCap?: { name: string; teamId: string } };
  previousPlayerStats?: Readonly<Record<string, unknown>>;
  fixtures: readonly { teamA: string; teamB: string; date?: string }[];
  availability: readonly AvailabilityPeriod[];
  injuries: Record<string, PlayerInjury>;
  staff: CareerStaffState;
  trades: readonly TradeRecord[];
  brand: NonNullable<NewsArticle["brand"]>;
}

const list = (items: readonly string[]) => new Intl.ListFormat("en-GB").format(items);
const names = (players: readonly Player[]) => list(players.map(player => player.name));
const ability = (player: Player) => Math.max(player.currentBatting, player.currentBowling);
const rating = (players: readonly Player[], skill: "currentBatting" | "currentBowling") =>
  players.length ? Math.round(players.reduce((sum, player) => sum + player[skill], 0) / players.length) : 0;
const strongest = (players: readonly Player[], skill: "currentBatting" | "currentBowling", count = 3) =>
  players.slice().sort((a, b) => b[skill] - a[skill] || a.id.localeCompare(b.id)).slice(0, count);
const label = (team: Team) => team.shortName || team.name;
const isKeeper = (player: Player) => player.role === "WK-Batsman" || player.isWicketkeeper;
const isBat = (player: Player) => player.role === "Batsman" || isKeeper(player) || player.role === "All-Rounder";

export function preseasonPublicationDates(opener: string, auctionDate: string, count: number): string[] {
  const preferred = addDaysToDateKey(opener, -21);
  const start = auctionDate > preferred ? auctionDate : preferred;
  const duration = daysBetweenDateKeys(start, opener);
  if (duration < 1 || count < 1) return [];
  return Array.from({ length: count }, (_, index) =>
    addDaysToDateKey(start, Math.floor(index * (duration - 1) / Math.max(1, count - 1))));
}

function clubProfile(input: PreseasonInput, team: Team) {
  const squad = team.squad.map(id => input.players[id]).filter(Boolean);
  const clubFixtures = input.fixtures.filter(fixture => (fixture.teamA === team.id || fixture.teamB === team.id) && fixture.date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const clubOpener = clubFixtures[0]?.date ?? input.opener;
  const flagged = squad.flatMap(player => {
    const period = getIplAvailability(player.id, input.season, clubOpener, input.availability);
    const injury = input.injuries[player.id];
    if (period) return [{
      player,
      summary: `${period.reason.toLowerCase()} (${iplAvailabilityWindow(period)})`,
      detail: period.detail?.trim(),
      absent: period.status === "confirmed",
    }];
    if (injury && injury.estimatedReturnLatest >= clubOpener) {
      return [{ player, summary: `${injury.conditionName.toLowerCase()}, with fitness to be assessed before the opener`, detail: undefined, absent: injury.estimatedReturnEarliest > clubOpener }];
    }
    return [];
  });
  const absent = new Set(flagged.filter(row => row.absent).map(row => row.player.id));
  const available = squad.filter(player => !absent.has(player.id));
  const selection = buildAutomaticLineupSelection(available, { captainId: team.captainContinuityId, viceCaptainId: team.viceCaptainContinuityId });
  const battingXI = selection.battingFirstXI.map(id => input.players[id]).filter(Boolean);
  const bowlingXI = selection.bowlingFirstXI.map(id => input.players[id]).filter(Boolean);
  const starting = new Set(battingXI.map(player => player.id));
  const batters = squad.filter(isBat);
  const keepers = squad.filter(isKeeper);
  const allRounders = squad.filter(player => player.role === "All-Rounder");
  const bowling = squad.filter(isAiBowlingOption);
  const pace = bowling.filter(player => player.role === "Pace Bowler" || player.bowlingStyle === "Pacer");
  const spin = bowling.filter(player => !pace.includes(player));
  const sales = (input.auction?.season === input.season ? input.auction.saleHistory : []).filter(sale => sale.teamId === team.id && input.players[sale.playerId])
    .sort((a, b) => b.price - a.price);
  const incomingTrades = input.trades.filter(record => record.season === input.season - 1 || (record.source === "opening" && record.season === input.season))
    .flatMap(record => record.fromTeamId === team.id ? record.incomingPlayerIds : record.toTeamId === team.id ? record.outgoingPlayerIds : [])
    .map(id => input.players[id]).filter(player => player && team.squad.includes(player.id));
  const departures = Object.values(input.players).filter(player => !team.squad.includes(player.id)
    && player.iplHistory?.some(row => Number(row.season) === input.season - 1 && row.teamId === team.id))
    .sort((a, b) => ability(b) - ability(a));
  const coach = Object.values(input.staff.contracts).find(contract => contract.teamId === team.id && contract.status === "contracted" && contract.roles.includes("head_coach"));
  const review = input.staff.performanceReviews.filter(row => row.teamId === team.id && row.season < input.season)
    .sort((a, b) => b.season - a.season)[0];
  const rank = input.previousTable?.findIndex(row => row.teamId === team.id) ?? -1;
  const youngsters = squad.filter(player => player.age <= 23).sort((a, b) => ability(b) - ability(a));
  return { team, squad, clubFixtures, flagged, battingXI, bowlingXI, starting, batters, keepers, allRounders, bowling, pace, spin,
    sales, incomingTrades, departures, coach, review, rank, youngsters, selection };
}

type Club = ReturnType<typeof clubProfile>;

function unitCopy(group: Player[], starting: Set<string>, skill: "currentBatting" | "currentBowling", unit: string): string {
  if (!group.length) return `The squad has no established ${unit} options recorded.`;
  const first = group.filter(player => starting.has(player.id));
  const cover = group.filter(player => !starting.has(player.id));
  return [
    first.length ? `${names(strongest(first, skill))} lead the projected ${unit} group, whose ${first.length} starters average ${rating(first, skill)} for current ability.`
      : `The projected batting-first XI has no established ${unit} option.`,
    cover.length ? `The squad has ${cover.length} further ${unit} ${cover.length === 1 ? "option" : "options"}, led by ${names(strongest(cover, skill))}.`
      : `Cover is thin if one of the first-choice ${unit} options drops out.`,
  ].join(" ");
}

function squadReview(input: PreseasonInput, club: Club, date: string): NewsArticle {
  const { team, squad, flagged, battingXI, bowlingXI, starting, batters, keepers, allRounders, pace, spin, bowling, sales,
    incomingTrades, departures, coach, review, rank, youngsters, selection, clubFixtures } = club;
  const short = label(team);
  const newcomer = sales[0] && input.players[sales[0].playerId];
  const concern = flagged[0];
  const third = battingXI[2];
  const otherThird = strongest(batters.filter(player => player.hasBattedAt3 && player.id !== third?.id && !flagged.some(row => row.absent && row.player.id === player.id)), "currentBatting", 1)[0];
  const bowlingGap = pace.length < 3 ? "pace" : spin.length < 2 ? "spin" : "";
  const captain = team.captainContinuityId ? input.players[team.captainContinuityId] : undefined;
  const pressure = review && coach?.staffId === review.headCoachStaffId && review.finalPosition > review.expectedPosition;
  const outlook = rank >= 0
    ? `${team.name} start from a ${rank + 1 === 1 ? "first-place" : `No. ${rank + 1}`} league finish last season.`
    : `${team.name} have ${squad.length} players on the books heading into the opener.`;
  const target = review ? `The last board review used a target of No. ${review.expectedPosition}${pressure ? ` and recorded a finish of No. ${review.finalPosition}` : ""}.` : "";
  const hook = concern ? {
    text: `${concern.player.name}'s opening-week availability is affected by ${concern.summary}.`,
    headlines: [`${short}'s opening XI may need a rethink`, `${short} weigh their options with ${concern.player.name}'s availability in focus`, `How will ${short} cover their opening-week absences?`],
  } : bowlingGap ? {
    text: `There is a selection cost to carrying only ${bowlingGap === "pace" ? pace.length : spin.length} established ${bowlingGap} options, especially if a starter is unavailable.`,
    headlines: [`${short} have a ${bowlingGap} question to answer before the opener`, `How far can ${short} stretch their ${bowlingGap} options?`, `The bowling spot ${short} can least afford to lose`],
  } : third && otherThird ? {
    text: `${third.name} projects at No. 3, with ${otherThird.name} offering another way to set up the middle order.`,
    headlines: [`${short}'s batting order hinges on the call at No. 3`, `${third.name} has the inside track at No. 3 for ${short}`, `Who should walk in first after an early wicket for ${short}?`],
  } : {
    text: newcomer ? `${newcomer.name} was the club's biggest recorded buy and ${starting.has(newcomer.id) ? "projects to start" : "faces competition for a place"}.`
      : `The balance of ${pace.length} pace and ${spin.length} spin options gives the coaching staff several ways to set up the attack.`,
    headlines: newcomer ? [`${short}'s auction strategy meets its first test`, `Where ${newcomer.name} fits into ${short}'s preseason plans`, `What did ${short} get for their biggest auction spend?`]
      : [`A look inside ${short}'s plans for the new season`, `${short} put their squad depth to the test`, `Where can ${short} find an edge this season?`],
  };
  const desk = input.brand === "cricbuzz" ? 1 : input.brand === "newsletter" ? 2 : 0;
  const bought = sales.slice(0, 4).map(sale => `${input.players[sale.playerId].name} for ₹${(sale.price / 100).toFixed(2)} Cr`);
  const market = [
    `${team.retainedPlayers.filter(id => team.squad.includes(id)).length} retained players remain in the squad.`,
    bought.length ? `The leading auction buys were ${list(bought)}.` : "There are no auction purchases recorded for this squad.",
    incomingTrades.length ? `The club also brought in ${names(incomingTrades)} through trades.` : "",
    departures.length ? `Among the players from last season no longer in the squad are ${names(departures.slice(0, 4))}.` : "",
  ].filter(Boolean).join(" ");
  const shape = [
    captain ? `${captain.name} is the recorded captain.` : "The available squad records leave the captaincy open.",
    keepers.length ? `${names(keepers)} ${keepers.length === 1 ? "is" : "are"} the recognised keeping ${keepers.length === 1 ? "option" : "options"}.` : "Wicketkeeping cover is a selection concern.",
  ].filter(Boolean).join(" ");
  const overseasBalance = `The squad includes ${squad.filter(player => player.nationality === "Overseas").length} overseas players, with ${battingXI.filter(player => player.nationality === "Overseas").length} in the projected batting-first side.`;
  const discussion = third && otherThird ? `The first wicket is where the batting plan comes into view. ${third.name} is the projected No. 3, while ${otherThird.name} can also play there. The choice affects who follows the openers and whether the side needs to spend an overseas place higher up the order. ${third.nationality !== otherThird.nationality ? "The domestic option would leave a slot free for another overseas player elsewhere in the XI." : "Both options carry the same overseas selection cost, leaving the decision to batting fit."}`
    : `A second selection question is how much batting to carry alongside the attack. The squad has ${allRounders.filter(isAiBowlingOption).length} established all-round bowling options, and ${bowling.filter(player => starting.has(player.id)).length} established bowling options in the projected batting-first side.`;
  const batDepth = [
    unitCopy(batters, starting, "currentBatting", "batting"),
    batters.some(player => player.isOpener) ? `Recognised opening options include ${names(strongest(batters.filter(player => player.isOpener), "currentBatting"))}.` : "",
    batters.some(player => player.hasBattedAt3 || player.hasBattedAt4) ? `The top of the middle order has cover from ${names(strongest(batters.filter(player => player.hasBattedAt3 || player.hasBattedAt4), "currentBatting"))}.` : "",
    batters.some(player => player.isFinisher) ? `For the closing overs, ${names(strongest(batters.filter(player => player.isFinisher), "currentBatting"))} give the squad finishing cover.` : "",
  ].filter(Boolean).join(" ");
  const phaseOptions = (skill: "powerplayBowling" | "deathBowling") =>
    bowling.filter(player => bowlingXI.includes(player) && typeof player[skill] === "number")
      .sort((a, b) => (b[skill] ?? 0) - (a[skill] ?? 0) || b.currentBowling - a.currentBowling).slice(0, 2);
  const newBall = phaseOptions("powerplayBowling");
  const death = phaseOptions("deathBowling");
  const projectedSpin = spin.filter(player => bowlingXI.includes(player));
  const battingFirstOnly = battingXI.filter(player => !bowlingXI.includes(player));
  const bowlingFirstOnly = bowlingXI.filter(player => !battingXI.includes(player));
  const tossDifference = battingFirstOnly.length && bowlingFirstOnly.length
    ? `The toss changes the starting combination. ${names(battingFirstOnly)} would start when batting first, while ${names(bowlingFirstOnly)} would come into the XI if ${short} field first.`
    : "";
  const bowlingDepth = [
    unitCopy(pace, starting, "currentBowling", "pace"),
    unitCopy(spin, starting, "currentBowling", "spin"),
    [`The captain has ${bowling.filter(player => starting.has(player.id)).length} established options in the projected batting-first XI.`,
      newBall.length ? `${names(newBall)} are candidates to take the new ball.` : "",
      projectedSpin.length ? `${names(projectedSpin)} offer spin through the middle overs.` : "",
      death.length ? `At the other end of the innings, ${names(death)} are options to close it out.` : "",
    ].filter(Boolean).join(" "),
  ].join("\n\n");
  const availability = flagged.length ? flagged.map(row => {
    const status = row.absent ? "projects to miss the opener" : "is still in contention for the opener";
    const detail = row.detail ? ` ${row.detail.replace(/[.!?]$/, "")}.` : "";
    return `${row.player.name} ${status}, with ${row.summary} listed in the availability report.${detail}`;
  }).join(" ")
    : "No absence is recorded for the opening fixture at the time of this preview.";
  const early = clubFixtures.slice(0, 3).map(fixture => {
    const home = fixture.teamA === team.id;
    const opponent = input.teams[home ? fixture.teamB : fixture.teamA];
    return `${home ? "home to" : "away at"} ${opponent?.name ?? (home ? fixture.teamB : fixture.teamA)} on ${fixture.date}`;
  });
  const fielders = squad.filter(player => (player.fieldingRating ?? 0) > 0).sort((a, b) => (b.fieldingRating ?? 0) - (a.fieldingRating ?? 0)).slice(0, 3);
  const people = [
    coach ? `${coach.fullName} leads the coaching staff${coach.startSeason ? `, having taken charge in ${coach.startSeason}` : ""}.` : "",
    allRounders.length ? `All-round cover comes from ${names(allRounders.slice().sort((a, b) => ability(b) - ability(a)).slice(0, 4))}.` : "",
    fielders.length ? `${names(fielders)} lead the squad's recorded fielding ratings.` : "",
    youngsters.length ? `Among those aged 23 or younger, ${names(youngsters.slice(0, 3))} are the strongest options by current ability. ${youngsters.some(player => starting.has(player.id)) ? "At least one is already in the projected side." : "Their route into the side starts with competition for a place."}` : "",
  ].filter(Boolean).join(" ");
  const intro = `${outlook} ${hook.text} ${target}`.trim();
  const sections = [
    { heading: "Squad changes", text: market },
    {
      heading: "How the XI fits together",
      text: [shape, overseasBalance, discussion, tossDifference].filter(Boolean).join("\n\n"),
      kind: "package" as const,
      lineup: {
        rows: Array.from({ length: Math.max(battingXI.length, bowlingXI.length) }, (_, index) => ({
          battingFirst: battingXI[index]?.name,
          bowlingFirst: bowlingXI[index]?.name,
        })),
        impact: {
          battingFirst: input.players[selection.battingFirstImpactPlayerId ?? ""]?.name,
          bowlingFirst: input.players[selection.bowlingFirstImpactPlayerId ?? ""]?.name,
        },
      },
    },
    { heading: "Batting depth", text: batDepth },
    { heading: "Pace, spin and the sixth option", text: bowlingDepth },
    { heading: "Leadership and the supporting cast", text: people },
    { heading: "Availability and the opening run", text: `${availability} ${early.length ? `The opening fixtures are ${list(early)}. Home games are at ${team.homeGround}.` : `Their home ground is ${team.homeGround}.`}` },
    { heading: "What to watch", text: concern
      ? `Watch who takes ${concern.player.name}'s place if the opener comes too soon. That choice could also change how the side uses its Impact Player.`
      : bowlingGap ? `The first selection test is whether ${short} commit a place to their thinner ${bowlingGap} group or trust the other bowlers to cover the overs.`
        : third && otherThird ? `An early wicket will reveal whether ${short} stick with ${third.name} at No. 3 or give ${otherThird.name} the first chance to settle the middle order.`
          : `The opening team sheet will show whether ${short} prioritise cover with the ball or use the Impact Player to extend the batting.`, kind: "watch" as const },
  ];
  const order = desk === 0 ? [1, 2, 3, 0, 4, 5, 6] : desk === 1 ? [0, 1, 5, 2, 3, 4, 6] : [5, 4, 1, 0, 2, 3, 6];
  const focus = concern ? 5 : bowlingGap ? 3 : third && otherThird ? 1 : newcomer ? 0 : 4;
  if (desk !== 1) order.splice(0, 0, ...order.splice(order.indexOf(focus), 1));
  const ordered = [{ text: intro }, ...order.map(index => sections[index])].filter(section => section.text.trim());
  return {
    ...article(input, `club:${team.id}`, hook.headlines[desk], hook.text, ordered, date,
      team.id === input.userTeamId ? "user_team" : "team_summaries", "Preseason Squad Review", team.id),
    editorialRevision: 1,
  };
}

function article(input: PreseasonInput, key: string, title: string, subheading: string, sections: NonNullable<NewsArticle["sections"]>,
  date: string, category: NewsArticle["category"], tag: string, teamId?: string): NewsArticle {
  return {
    id: `preseason:${input.season}:${input.brand}:${key}`, title, subheading, sections,
    content: sections.map(section => section.text).join("\n\n"), publishedAt: date, timestamp: date,
    expiresAt: addDaysToDateKey(input.opener, 14), category, tag, teamId, brand: input.brand, priority: 66,
    author: input.brand === "cricinfo" ? "Cricinfo Analysis" : input.brand === "cricbuzz" ? "Cricbuzz Staff" : "IPL Daily",
    readTime: `${Math.max(2, Math.ceil(sections.map(section => section.text).join(" ").split(/\s+/).length / 200))} min read`,
  };
}

interface LeagueFeature {
  forecastPlayerIds?: string[];
  key: string;
  headlines: [string, string, string];
  preview: string;
  paragraphs: string[];
  teamId?: string;
}

const featureHeadings: Record<string, [[string, string], [string, string], [string, string]]> = {
  "auction-impact": [["The case for paying up", "Where the money changes selection"], ["The bids that drew attention", "From auction table to team sheet"], ["Who gets bumped?", "The first hint of value"]],
  "title-defence": [["What carries over", "Where the defence could be tested"], ["The shape of the champions' XI", "Holding the side together"], ["How much of the winning side is left?", "The first thing to watch"]],
  "most-to-prove": [["The scale of the turnaround", "Where the points might come from"], ["Work to do after the reset", "Signs of progress"], ["How do they get back in the race?", "One win only goes so far"]],
  "squad-depth": [["The first change to the XI", "What the bench can actually cover"], ["Options in reserve", "Where the cover ends"], ["Who comes in when Plan A goes wrong?", "Count roles, not names"]],
  "orange-cap": [["The contenders", "Where the extra runs could come from"], ["The projected batting slots", "Who gets the deliveries?"], ["The case for each batter", "Watch the order"]],
  "purple-cap": [["The bowlers in the race", "Where the wickets are likely to come"], ["From the new ball to the death", "Keeping hold of the key overs"], ["Three ways into the wickets", "Who gets called on again?"]],
  emerging: [["The clearest routes into the XI", "What turns a chance into a place"], ["Young players in contention", "Beyond the debut"], ["Who has a job from game one?", "Who sticks when the side changes?"]],
  coaches: [["The boardroom context", "What the early games can tell us"], ["Different jobs, different expectations", "The first fixtures"], ["Where is the pressure coming from?", "The first visible signs"]],
  availability: [["The immediate selection calls", "When the plans might change"], ["Absences and available options", "Planning beyond opening week"], ["Who takes the vacant spot?", "What happens if the wait goes on?"]],
  playoffs: [["The favourites", "What could upset the forecast"], ["Four squads with a case", "The risks behind the ratings"], ["Where do the wins come from?", "When to rethink the picks"]],
  "opening-pairs": [["How the pairs fit together", "The first six overs"], ["The opening combinations", "Testing the new-ball plan"], ["Who complements whom?", "Watch what happens after the first wicket"]],
  attacks: [["The strongest combinations", "How to use the overs"], ["The roles inside each attack", "Keeping options back"], ["Whose over is it?", "The sixth bowler matters"]],
  "opening-week": [["The games to watch", "What to look for on opening night"], ["The opening matchups", "The first tactical clues"], ["Where the plans collide", "What to take into the next round"]],
};

const featureDeskLeads: Record<string, [string, string]> = {
  "auction-impact": ["The auction prices are settled. The next question is whether the most expensive arrivals change a position in the XI or merely give the coach another option for it.", "Imagine naming the side the day before the auction. Which of the biggest buys would make you cross a name out, and how much else would that force you to change?"],
  "title-defence": ["The holders start the new season with their selection continuity under the spotlight. The batting order and the bowling cover give different answers about how much can be carried forward.", "A title defence starts with the same trophy and a different set of decisions. Start with the team sheet and see how much of last year's cricket the champions can still play."],
  "most-to-prove": ["The lower half of last season's table gives these clubs a clear benchmark. The squad changes offer clues about which of the missing wins they might find.", "Which of last year's defeats would you most like to play again with the new squad? That is a useful way to judge whether a club has solved a problem or simply added a few names."],
  "squad-depth": ["Keeper cover, spare overs and the ability to switch an overseas player are the practical tests behind this depth comparison.", "Pick any player from the first XI and take him out. If the replacement costs you a bowler, a keeper or an overseas slot somewhere else, the bench is thinner than it first looked."],
  "orange-cap": ["The projected batting positions give the leading run scorers their first advantage. Last year's returns help distinguish the players already making use of those positions.", "The Orange Cap often starts with a mundane advantage. Every opening night gives an opener first use of the ball, while a teammate at No. 3 might spend the powerplay watching."],
  "purple-cap": ["Expected selection and overs usage shape the wickets forecast. The contenders are likely to get their chances at different points in the innings.", "Ask a captain who gets the 19th over, then ask who gets the second. The answers can explain more about the wickets race than the order of the names on a squad list."],
  emerging: ["The preseason projections give some young players a defined batting position or a way into the attack. Others will need a vacancy or a change of tactics.", "The young player to keep an eye on is often the one with a specific job. Look for the batter sent in after an early wicket or the bowler trusted with an over that cannot be hidden."],
  coaches: ["Last season's board reviews establish the starting point for several coaching jobs. The opening schedule helps put those expectations in context.", "Two coaches can lose the same number of games in April and have very different conversations with the board. The target they were given, and what happened last year, explain the difference."],
  availability: ["The opening projections already account for confirmed absences. The available cover shows which sides can make a direct replacement and which may have to change their balance.", "The absence that most changes a team may belong to the player who does two jobs. When the replacement covers only one of them, the selectors have another decision to make."],
  playoffs: ["The projected top orders and bowling attacks point to the leading preseason cases. Depth gives some of the favourites more scope to absorb a change than others.", "Put the ratings aside for a moment and ask how each side wins a tight game. Can it defend an ordinary score? Can it chase after an early wicket? The most convincing playoff cases give you more than one answer."],
  "opening-pairs": ["The new-ball matchups offer the first test of the projected opening pairs. Handedness, the next batter in and last season's output all help explain what is at stake.", "You can learn a lot about an opening pair before either batter gets to 30. Watch how quickly the captain changes the field and what happens when the strike changes hands."],
  attacks: ["The strongest attacks on paper still have to find a bowler for each phase. The projected XIs show where those choices are straightforward and where one player may have to double up.", "Start at the 16th over with a defendable total and one frontline bowler already finished. Which captain would still have two good choices? That is a better test of a complete attack than naming its biggest star."],
  "opening-week": ["Opening week brings the first selection decisions into view. The early fixtures give several projected combinations a direct test against the opposition's new-ball options.", "Before you check the score, check who takes the new ball and who walks out to face it. The opening fixtures give several preseason plans a chance to show up in the cricket itself."],
};

const dailyWatch: Record<string, string> = {
  "auction-impact": "On opening night, check whether the marquee signing has a defined role. In a close game, look again at who is trusted to do the job that appeared to justify the bid.",
  "title-defence": "The first clue may be who plays when the champions want a different balance. A title-winning core is more useful when the captain can change the team around it without losing what worked.",
  "most-to-prove": "Watch the games these clubs are in late. Do they have someone to bowl the penultimate over or a batter capable of finishing the chase? Those were the kinds of points the new squads were assembled to win.",
  "squad-depth": "Wait for the first forced change. If one reserve slots in and the rest of the lineup looks familiar, you have seen something a long squad list alone cannot tell you.",
  "orange-cap": "Keep an eye on how often the contenders make it out of the powerplay. An opener who is still there when spin comes on can turn several useful scores into season-defining ones.",
  "purple-cap": "Look at the bowler who gets called back when a partnership needs breaking. A captain's choice in that moment can tell you who will get enough chances to stay in the race.",
  emerging: "The moment to watch is the game after a quiet debut. Keeping the same role gives a young player a chance to respond. Moving him straight out tells a different story about how settled his place is.",
  coaches: "Check what changes after the first defeat. A role kept through a bad result suggests conviction. Three changes to the same part of the XI tell you the staff are still searching for a solution.",
  availability: "Watch the first team sheet after the return. The player making way, and the role he had been covering, can tell you how far the club had to move from its preferred combination.",
  playoffs: "Look past the round-one table. A side winning in more than one way is giving a stronger early signal than a favourite whose points all come from the same player or phase.",
  "opening-pairs": "Watch who takes the strike after a boundary. If the pair can keep changing the matchup while keeping the scoreboard moving, the bowling side may have to abandon its plan before the powerplay is over.",
  attacks: "Note who gets an over before the chase becomes urgent. If the captain can use a sixth option early, the best death bowlers can be saved for when the batting side has to take risks.",
  "opening-week": "Take one detail from each fixture into the next round. It could be a new-ball pairing, the batter who comes in after the first wicket or the moment a captain changes the attack. That is how the opening plans begin to make sense.",
};

function leagueFeatures(input: PreseasonInput, clubs: Club[]): LeagueFeature[] {
  const features: LeagueFeature[] = [];
  const add = (key: string, headlines: LeagueFeature["headlines"], preview: string, paragraphs: string[], teamId?: string) => {
    features.push({ key, headlines, preview, paragraphs, teamId });
  };
  const leaders = <T,>(values: T[], score: (value: T) => number, count = 3) =>
    values.slice().sort((a, b) => score(b) - score(a)).slice(0, count);
  const previousStats = (player: Player) => {
    const archived = input.previousPlayerStats?.[player.id];
    return archived && typeof archived === "object"
      ? archived as Partial<NonNullable<Player["iplHistory"][number]["seasonStats"]>>
      : player.iplHistory?.find(row => Number(row.season) === input.season - 1 && row.seasonStats)?.seasonStats;
  };
  const priorRow = (club: Club) => input.previousTable?.find(row => row.teamId === club.team.id);
  const lastSeason = (club: Club) => {
    const row = priorRow(club);
    if (!row) return "";
    const record = row.won === undefined ? "" : ` with ${row.won} ${row.won === 1 ? "win" : "wins"}${row.lost === undefined ? "" : ` and ${row.lost} defeats`}`;
    return `${club.team.name} finished No. ${club.rank + 1}${record} last season.`;
  };
  const batLine = (player: Player) => {
    const stats = previousStats(player);
    if (stats?.runs && stats.balls && stats.balls > 0) return `${stats.runs} IPL runs last season at a strike rate of ${(stats.runs * 100 / stats.balls).toFixed(1)}`;
    return stats?.runs ? `${stats.runs} IPL runs last season` : "";
  };
  const bowlLine = (player: Player) => {
    const stats = previousStats(player);
    const overs = Math.floor(stats?.oversBowled ?? 0);
    const balls = overs * 6 + Math.round(((stats?.oversBowled ?? 0) - overs) * 10);
    if (!stats?.wickets) return "";
    return `${stats.wickets} IPL wickets last season${balls > 0 && typeof stats.runsConceded === "number" && Number.isFinite(stats.runsConceded) ? ` at ${(stats.runsConceded * 6 / balls).toFixed(2)} runs an over` : ""}`;
  };
  const openingPair = (club: Club) => club.battingXI.slice(0, 2);
  const reserves = (club: Club, group: Player[]) => group.filter(player =>
    !club.battingXI.includes(player) && !club.bowlingXI.includes(player) && !club.flagged.some(row => row.player.id === player.id && row.absent));
  const matchup = (club: Club, other: Club) => {
    const opening = openingPair(club);
    const attack = strongest(other.bowlingXI.filter(player => other.pace.includes(player)), "currentBowling", 2);
    return opening.length === 2 && attack.length
      ? `${names(opening)} are projected to open for ${label(club.team)}. If ${names(attack)} get the new ball for ${label(other.team)}, that contest will test how freely the openers can score before the field spreads.`
      : "";
  };
  const purchases = leaders(clubs.flatMap(club => club.sales.map(sale => ({ ...sale, club }))), sale => sale.price);
  if (purchases.length) {
    const lead = purchases[0];
    const marquee = input.players[lead.playerId];
    add("auction-impact", [
      `What ${label(lead.club.team)} bought with their bid for ${marquee.name}`,
      `${marquee.name} heads the auction buys under early scrutiny`,
      lead.club.starting.has(marquee.id) ? "Big bids, immediate jobs" : "A big price and a place still to win",
    ],
      `${label(lead.club.team)} spent ₹${(lead.price / 100).toFixed(2)} Cr on ${input.players[lead.playerId].name}. The projected XIs give a first indication of how the major buys will be used.`,
      [`The auction can change a team in two ways. A signing can solve a first-XI problem immediately, or it can free up a place elsewhere by covering more than one job. ${lead.club.team.name}'s bid for ${input.players[lead.playerId].name} is the first one to examine in that light.`,
      ...purchases.map(sale => {
        const player = input.players[sale.playerId];
        const club = sale.club;
        const slot = club.battingXI.indexOf(player);
        const peers = strongest(club.squad.filter(candidate => candidate.role === player.role && candidate.id !== player.id), isAiBowlingOption(player) ? "currentBowling" : "currentBatting", 2);
        const output = [batLine(player), bowlLine(player)].filter(Boolean);
        const position = slot >= 0 && slot < 7 ? `The projected batting order has him at No. ${slot + 1}.`
          : club.bowlingXI.includes(player) ? "He makes the projected XI when the side fields first." : "His place is still a selection decision.";
        return [`${club.team.name} spent ₹${(sale.price / 100).toFixed(2)} Cr on ${player.name}. ${position}`,
          output.length ? `His recent IPL return gives the bid some context. He recorded ${list(output)}.` : "",
          peers.length ? `With ${names(peers)} already available in the same role, the signing also changes the competition for that spot.` : "",
          player.nationality === "Overseas" ? "Using him means committing an overseas place, so the decision also affects which imports can play alongside him." : "As an Indian option, he gives the club room to use its overseas places elsewhere.",
        ].filter(Boolean).join(" ");
      }), `There is also a question of what ${label(lead.club.team)} can change without making another signing. ${openingPair(lead.club).length === 2 ? `The projection starts with ${names(openingPair(lead.club))}. If that pairing stays together, the new arrival has to fit around the order it sets up.` : "The projected order remains unsettled, leaving the value of the signing tied to where the club eventually finds room."}`,
      "The first team sheets will tell us which bids bought an immediate role. For the others, the more revealing moment may come when a starter is unavailable and the captain has to use the squad he bought."]);
  }
  const champion = clubs.find(club => club.team.id === input.previousChampion);
  if (champion) add("title-defence", [`How ${label(champion.team)} are set up for their title defence`, `${label(champion.team)} begin title defence with ${champion.squad.length} in the squad`, `Can ${label(champion.team)} do it again?`],
    `The champions have ${champion.pace.length} established pace options and ${champion.spin.length} spin options as they prepare to defend the title.`,
    [`${champion.team.name} start the season with the trophy${input.previousRunnerUp && input.teams[input.previousRunnerUp] ? ` after beating ${input.teams[input.previousRunnerUp].name} in the final` : ""}. ${lastSeason(champion)} The first question of the defence is how much of the side that won it can still be put on the field.`.replace(/  +/g, " "),
      `${champion.squad.filter(player => player.iplHistory?.some(row => Number(row.season) === input.season - 1 && row.teamId === champion.team.id)).length} members of the current squad were on their books last season. ${openingPair(champion).length === 2 ? `The batting currently starts with ${names(openingPair(champion))}, giving the rest of the order a clear point of reference.` : "The final shape of the batting order remains open."} ${champion.departures.length ? `There are roles to replace after the departures of ${names(champion.departures.slice(0, 3))}.` : "The larger tactical question is whether the same batting and bowling balance still suits this squad."}`,
      `${unitCopy(champion.bowling, champion.starting, "currentBowling", "bowling")} Carrying a spare bowling option matters especially when the first plan fails, because it gives the captain a way out without asking a frontline bowler to operate outside his usual overs.`,
      champion.flagged.length ? `${names(champion.flagged.map(row => row.player))} have availability considerations around the opener. That makes the opening XI a test of role coverage as well as continuity. A change at the top or in the attack may also force a different Impact Player choice.` : "The defence should be judged over the first run of fixtures. A settled XI can get the team through opening night, but a title defence asks whether its combinations still work when the conditions or opposition demand a change."], champion.team.id);

  const table = clubs.filter(club => club.rank >= 0);
  const chasers = leaders(table.filter(club => club.rank >= 4), club => club.rank);
  if (chasers.length) add("most-to-prove", [
    `How ${label(chasers[0].team)} and the chasing pack can close the gap`,
    `${list(chasers.map(club => label(club.team)))} have ground to make up`,
    "How do you climb out of the bottom half?",
  ],
    `${list(chasers.map(club => label(club.team)))} face the task of closing the gap after finishing in the lower part of the table.`,
    [`Repeating the same season with a few different names will leave these clubs in much the same place. Fourth place is the useful target${input.previousTable?.[3]?.points === undefined ? "" : ` after the final playoff place went to a team on ${input.previousTable[3].points} points last year`}. The job is to identify where the squad can turn a close game into a win.`,
      ...chasers.map((club, index) => {
        const addition = club.sales[0] && input.players[club.sales[0].playerId];
        const attack = strongest(club.pace, "currentBowling", 2);
        const top = openingPair(club);
        const fourth = input.previousTable?.[3]?.won;
        const wins = priorRow(club)?.won;
        const gap = fourth !== undefined && wins !== undefined ? fourth - wins : 0;
        const change = addition ? `The most expensive auction addition, ${addition.name}, changes the competition among the ${addition.role.toLowerCase()} options.`
          : club.incomingTrades.length ? `The club turned to the trade market for ${names(club.incomingTrades)}.` : "";
        const challenge = club.spin.length <= 1 ? "Spin cover is the vulnerable part of the squad if the first choice is unavailable."
          : club.pace.length <= 2 ? "The squad may have to lean on the same seamers through several difficult matchups."
            : top.length === 2 ? `A settled start from ${names(top)} would let the club pick the middle order around finishing rather than early repairs.`
              : "The opening combination is the first decision to settle.";
        const record = `${lastSeason(club)}${gap > 0 ? ` That was ${gap} ${gap === 1 ? "win" : "wins"} short of fourth place on wins alone.` : ""}`;
        return (index === 1 ? [challenge, record, change] : index === 2 ? [change, challenge, record] : [record, change, challenge])
          .filter(Boolean).join(" ") + (attack.length && index === 2 ? ` With ${names(attack)} available, there is at least a basis for taking the initiative with the new ball.` : "");
      }), "The point of the opening weeks is to establish what can be repeated. A single win can come from one player having an exceptional night. A turnaround needs a batting order and an attack that can recover when that player has an ordinary one."]);

  const depth = leaders(clubs, club => Math.min(club.batters.length, 8) + Math.min(club.bowling.length, 8) + Math.min(club.keepers.length, 2));
  add("squad-depth", [
    `Why ${label(depth[0].team)} can afford to change their XI`,
    "Batting cover and spare overs separate the deepest squads",
    "The bench you’d want when the first plan falls apart",
  ],
    `${label(depth[0].team)} lead this comparison of batting, bowling and wicketkeeping cover.`,
    ["A deep squad should be able to make a change without making two more to accommodate it. Losing a keeper can change the batting order, and swapping a domestic bowler for an import can force a completely different Impact Player. The headcount is useful only once those decisions are put in front of the selectors.",
      ...depth.map((club, index) => {
        const cover = reserves(club, club.keepers);
        const benchBat = strongest(reserves(club, club.batters), "currentBatting", 2);
        const benchBowl = strongest(reserves(club, club.bowling), "currentBowling", 2);
        const keeping = cover.length ? `Behind the projected XIs, ${names(cover)} can cover the gloves.` : "There is no recognised keeper available outside the projected XIs.";
        const batting = benchBat.length ? `${names(benchBat)} offer ways to change the batting without reshuffling the whole side.` : "The projected sides already draw heavily on the available batting.";
        const bowling = benchBowl.length ? `If the surface calls for a change of attack, ${names(benchBowl)} stand out among the available reserves.` : "There is little established bowling cover outside the two projected sides.";
        return [`${club.team.name} have ${club.batters.length} recognised batting options, ${club.bowling.length} bowling options and ${club.keepers.length} keepers in the squad.`, ...[[keeping, batting, bowling], [bowling, keeping, batting], [batting, bowling, keeping]][index]].join(" ");
      }), "The bench to trust is the one with usable alternatives in the same role. An extra opener is valuable when an opener is missing. If the gap is a keeper or a bowler for the last four overs, that same depth can disappear on the team sheet."]);

  const openers = clubs.flatMap(club => club.battingXI.slice(0, 3).map((player, index) => ({ player, club, slot: index + 1 })));
  const orange = leaders(openers, ({ player, slot }) => player.currentBatting + (4 - slot) * 3 + (previousStats(player)?.runs ?? 0) / 60);
  if (orange.length) add("orange-cap", [
    `${orange[0].player.name} has a head start in the Orange Cap race`,
    `Orange Cap watch begins in ${label(orange[0].club.team)}'s top order`,
    input.previousAwards?.orangeCap && input.previousAwards.orangeCap.name !== orange[0].player.name
      ? `Who can take the Orange Cap from ${input.previousAwards.orangeCap.name}?` : "The run race could be won in the powerplay",
  ],
    `${orange[0].player.name} heads a shortlist that weighs projected batting position alongside last season's runs.`,
    [`${input.previousAwards?.orangeCap ? `${input.previousAwards.orangeCap.name} won last season's Orange Cap. ` : ""}The first question in the run race is who will face the most balls. Openers can build a tally through ordinary nights as well as exceptional ones, while a No. 3 depends more on how often a wicket falls early. This shortlist starts with the projected order and then asks who has already turned that opportunity into runs.`,
      ...orange.map(({ player, club, slot }, index) => {
        const output = batLine(player);
        const partner = slot < 3 ? openingPair(club).find(candidate => candidate.id !== player.id) : undefined;
        const team = label(club.team);
        const assignment = slot === 3 ? `bat at No. 3 for ${team}` : `open for ${team}${partner ? ` alongside ${partner.name}` : ""}`;
        const careerRuns = player.iplStats?.runs ?? 0;
        if (index === 0) {
          return `${player.name} is projected to ${assignment}${output ? `, coming off ${output}` : ""}. ${slot === 3
            ? "An early wicket would give him time to build an innings, although a strong opening stand can leave him with fewer balls to face."
            : "His place at the top gives him time to build a score even in modest chases, when the middle order may barely be needed."}`;
        }
        if (index === 1) {
          const opening = output ? `${player.name} put together ${output}.`
            : careerRuns ? `${player.name} comes into the campaign with ${careerRuns.toLocaleString("en-GB")} career IPL runs.`
              : `${player.name} has a chance to make an impression on the run race this year.`;
          return `${opening} The projection has him down to ${assignment}. ${slot === 3
            ? "His tally will partly depend on whether he usually arrives early enough to build a long innings."
            : "Watch how often he bats deep into the middle overs. Turning good starts into long innings is where he can gain ground on the rest of the field."}`;
        }
        const selection = partner ? `His partnership with ${partner.name} is part of the projected XI for ${team}.`
          : `The projection has him down to ${assignment}.`;
        return `${player.name} ${output ? `brings ${output} into the new campaign` : "also has a route into the race through his batting position"}. ${selection} The first few team sheets will show how firmly he holds that spot once the side settles on its preferred balance.`;
      }), "The opening fortnight can clarify the order faster than it clarifies form. A player moved down to make room for a new signing can lose a meaningful share of his season's deliveries even if his batting itself is unchanged."]);
  const purple = leaders(clubs.flatMap(club => club.bowlingXI.filter(isAiBowlingOption).map(player => ({ player, club }))),
    ({ player }) => player.currentBowling + (player.bowlingUsage === "frontline" ? 4 : 0) + (previousStats(player)?.wickets ?? 0) / 2);
  if (purple.length) add("purple-cap", [
    `The overs that could put ${purple[0].player.name} in the Purple Cap race`,
    `${label(purple[0].club.team)}'s ${purple[0].player.name} sets the pace in the wickets forecast`,
    "New ball or last over? The different routes to the Purple Cap",
  ],
    `${purple[0].player.name} leads the shortlist, with projected selection and previous wicket tallies shaping the picks.`,
    [`${input.previousAwards?.purpleCap ? `${input.previousAwards.purpleCap.name} took last season's Purple Cap. ` : ""}The race for wickets can take very different routes. A new-ball bowler gets a chance against fresh batters, a spinner can force mistakes as the middle order tries to raise the tempo, and a closer may get several chances in a single over against a side hitting out.`,
      ...purple.map(({ player, club }, index) => {
        const output = bowlLine(player);
        const spin = club.spin.includes(player);
        const usage = spin ? "His route is to make the middle overs count, when batters must decide which matchups to take on."
          : (player.deathBowling ?? 0) > (player.powerplayBowling ?? 0) ? "The closing overs could be his most valuable source of wickets, particularly when the opposition has to attack every ball."
            : "Taking an early over would give him a chance to set the innings back before the opposition settles.";
        const evidence = output ? `He finished with ${output}.` : `He enters the campaign with ${player.iplStats?.wickets ?? 0} career IPL wickets.`;
        if (index === 1) return [
          output ? `For ${player.name}, ${output} are a starting point.` : `${player.name} enters the race with ${player.iplStats?.wickets ?? 0} IPL wickets to his name.`,
          `The opening projection puts him in ${label(club.team)}'s attack.`, usage,
        ].join(" ");
        const selection = index === 2
          ? `Then there is ${player.name}, whose place in ${label(club.team)}'s projected attack gives him a way into the race.`
          : `${player.name} is in ${label(club.team)}'s projected bowling-first side${player.bowlingUsage === "frontline" ? " as a frontline option" : ""}.`;
        return [selection, evidence, usage].join(" ");
      }), "The count rewards wicket-taking under pressure, and the scorecard can flatter a bowler asked to finish an innings that someone else controlled. In the early games, watch who keeps the same overs when the conditions change. Those are the roles most likely to sustain a challenge."]);

  const youthCandidates = clubs.flatMap(club => club.youngsters.flatMap(player => {
    const careerMatches = player.iplStats?.matches ?? 0;
    const historyMatches = player.iplHistory.reduce((total, row) => total + (row.seasonStats?.matches ?? 0), 0);
    const matches = Math.max(careerMatches, historyMatches);
    return matches > 14 || club.flagged.some(row => row.player.id === player.id && row.absent) ? [] : [{ player, club, matches }];
  }));
  const prospects = leaders(youthCandidates, ({ player, club, matches }) =>
    ability(player) + (club.starting.has(player.id) || club.bowlingXI.includes(player) ? 8 : 0) - matches / 2, youthCandidates.length);
  const rolePicks = [
    prospects.find(({ player }) => player.role === "Pace Bowler"),
    prospects.find(({ player }) => player.role === "Spin Bowler"),
    prospects.find(({ player }) => isBat(player)),
  ].filter((entry): entry is (typeof prospects)[number] => Boolean(entry));
  const young = Array.from(new Set([...rolePicks, ...prospects])).slice(0, 3)
    .sort((a, b) => prospects.indexOf(a) - prospects.indexOf(b));
  if (young.length) add("emerging", [
    `Where ${young[0].player.name} and the next wave fit in`,
    `${young[0].player.name} leads the young players to watch`,
    "Who could break through this season?",
  ],
    `${young[0].player.name} leads a watchlist of players aged 23 or under who have played at most 14 IPL matches.`,
    ["This is a breakthrough watch. The shortlist starts with players who have played no more than one IPL league season's worth of matches, then looks for a route into the side. A batter might have to wait for a vacancy in a settled order, while a bowler may get a chance as soon as a surface calls for a different attack.",
      ...young.map(({ player, club, matches }, index) => {
        const slot = club.battingXI.indexOf(player);
        const fieldsFirst = club.bowlingXI.includes(player);
        const bowling = isAiBowlingOption(player);
        const rival = strongest(club.squad.filter(candidate => candidate.id !== player.id && candidate.role === player.role),
          bowling ? "currentBowling" : "currentBatting", 1)[0];
        const output = bowling ? bowlLine(player) : batLine(player);
        const specialist = player.role === "Pace Bowler" || player.role === "Spin Bowler";
        const bowlingRole = player.role === "Spin Bowler" ? "a spin option through the middle overs"
          : (player.deathBowling ?? 0) > (player.powerplayBowling ?? 0) ? "a seam option for the closing overs" : "a seam option with the new ball";
        const middleOrderRole = [player.hasBattedAt3, player.hasBattedAt4, player.hasBattedAt5, player.hasBattedAt6, player.hasBattedAt7][slot - 2];
        const selected = slot >= 0 || fieldsFirst;
        const selection = specialist
          ? `He could give the captain ${bowlingRole}. ${fieldsFirst ? "The bowling-first projection already has room for him." : "A change in the balance of the attack could give him a first opportunity."}`
          : selected
            ? slot >= 0 && slot < 2 && player.isOpener ? "His opening role is reflected in the projected batting-first side."
              : middleOrderRole ? `The projected batting-first side gives him a familiar job at No. ${slot + 1}.`
                : "He makes a projected XI, with his place in the batting order still to settle."
            : "A change to the combination or a vacancy in the XI could give him a chance.";
        const intro = index === 0 ? `At ${player.age}, ${player.name} is already part of the selection conversation at ${label(club.team)}.`
          : index === 1 && rival ? `The competition with ${rival.name} makes ${player.name}, ${player.age}, an interesting selection for ${label(club.team)}.`
            : `${label(club.team)} have another ${player.role.toLowerCase()} option in the ${player.age}-year-old ${player.name}.`;
        const experience = matches ? `He has played ${matches} IPL ${matches === 1 ? "match" : "matches"}${output ? ` and has ${output} to build on` : ""}.` : "He is still waiting for his IPL debut.";
        return [intro, index === 1 ? experience : selection, index === 1 ? selection : experience,
          rival && index !== 1 ? `Competition includes ${rival.name}, so the opportunity depends in part on when the club has both available.` : "",
        ].filter(Boolean).join(" ");
      }), "A promotion is meaningful if it lasts past the first selection change. Watch who keeps a batting position or bowling assignment after a quiet match. That is a stronger sign of trust than an appearance on opening night."]);

  const coaches = leaders(clubs.filter(club => club.coach), club => club.review?.headCoachStaffId === club.coach?.staffId ? club.review?.effectivePressure ?? 0 : 0);
  if (coaches.length) {
    const highest = coaches[0];
    const underPressure = highest.review?.headCoachStaffId === highest.coach?.staffId && (highest.review?.effectivePressure ?? 0) >= 35;
    add("coaches", underPressure ? ["Which head coaches start under the most pressure?", "The board reviews that will follow coaches into opening week", "Whose job depends on a fast start?"]
      : ["What boards will expect from their head coaches", "The jobs to watch as a new coaching season begins", "Which coaches have the biggest task this season?"],
      underPressure ? `${highest.coach?.fullName} leads the pressure watch after the latest board review.` : "The available board reviews offer a benchmark for the opening weeks.",
      ["A bad start can mean different things to different boards. Where the previous campaign ended short of the target, the remaining coach needs evidence that the same problems are being addressed. A new coach at a club with the same record begins with a different task, establishing a team that can carry out the plan.",
      ...coaches.map(club => {
        const coach = club.coach!;
        const review = club.review;
        const position = review ? `The club finished No. ${review.finalPosition} against a board expectation of No. ${review.expectedPosition}.` : "";
        const ownReview = review?.headCoachStaffId === coach.staffId;
        const response = ownReview && review.finalPosition > review.expectedPosition
          ? `That shortfall belongs to this coaching tenure. The review put job security at ${review.security.replaceAll("_", " ")}, so a repeat of last season's results would carry more weight than an isolated defeat.`
          : ownReview ? "The previous finish met or beat the target, giving the coach a stronger case for continuity."
            : coach.startSeason === input.season ? "This is a new tenure and the prior campaign gives the appointment its starting point."
              : "The opening results will give the first evidence of how this squad responds to the current staff.";
        const fixtures = club.clubFixtures.slice(0, 2).map(fixture => input.teams[fixture.teamA === club.team.id ? fixture.teamB : fixture.teamA]?.shortName).filter((name): name is string => Boolean(name));
        return [`${coach.fullName} leads ${club.team.name}${coach.startSeason ? ` after taking charge in ${coach.startSeason}` : ""}.`, position, response,
          fixtures.length ? `The first ${fixtures.length > 1 ? "tests are" : "test is"} against ${list(fixtures)}.` : "",
        ].filter(Boolean).join(" ");
      }), `One decision to track at ${highest.team.name} is ${highest.battingXI[2] ? `the No. 3 spot, where ${highest.battingXI[2].name} projects to bat. That position has to work when a wicket falls in the first over and when the openers have already set the pace. It is an early test of whether the order can adapt without being rewritten.` : "whether the top order settles quickly enough for the coaching staff to build a plan around it. Repeated changes can make it harder to tell whether the problem is the person in a role or the role itself."}`,
      "A review can explain why the pressure exists. It cannot tell us that a dismissal is imminent. The early team sheets and results will show whether each staff has a settled response when the first plan fails."]);
  }

  const disrupted = leaders(clubs.filter(club => club.flagged.length), club => club.flagged.length);
  if (disrupted.length) add("availability", [
    `The early selection calls facing ${label(disrupted[0].team)}`,
    `${disrupted[0].flagged[0].player.name}'s availability puts the opening XI in focus`,
    "Who gets the call when a first choice is missing?",
  ],
    `${list(disrupted.map(club => label(club.team)))} have recorded availability issues to work around as the season begins.`,
    ["An opening-week absence can change the shape of a side before the first ball. Replacing a batter is relatively simple when there is cover for the same position. Losing a frontline bowler or an overseas all-rounder can change the balance of the XI and the value of the Impact Player at the same time.",
      ...disrupted.map(club => {
        const confirmed = club.flagged.filter(row => row.absent);
        const uncertain = club.flagged.filter(row => !row.absent);
        const lead = confirmed[0] ?? uncertain[0];
        const bowling = isAiBowlingOption(lead.player);
        const cover = strongest((bowling ? club.bowlingXI : club.battingXI.slice(0, 6))
          .filter(player => player.id !== lead.player.id && player.role === lead.player.role), bowling ? "currentBowling" : "currentBatting", 2);
        const details = club.flagged.map(row => `${row.player.name} ${row.absent ? "is expected to miss the opener" : "remains a selection question"} because of ${row.summary}.${row.detail ? ` ${row.detail.replace(/[.!?]$/, "")}.` : ""}`).join(" ");
        return [`At ${club.team.name}, the first concern is how to handle the ${lead.player.role.toLowerCase()} role.`, details,
          cover.length ? `The projection already includes ${names(cover)} in the same role, which gives the selectors an option if they need to hold the rest of the XI together.`
            : "The projected lineup has little direct cover in that role, so a change may also affect the order or the bowling allocation.",
        ].join(" ");
      }), `For ${label(disrupted[0].team)}, the trade-off extends to the toss. The projected batting-first and bowling-first sides ${disrupted[0].battingXI.some(player => !disrupted[0].bowlingXI.includes(player)) ? "already call on different starters. A returning player could displace someone from only one of those combinations, leaving the other intact" : "draw on much of the same group. That makes it worth watching whether the next availability update changes an actual starting spot or simply gives the captain a different Impact Player option"}.`,
      "The return windows matter as much as the opening night. Covering one match can justify an improvised XI. If the absence stretches into the next run of games, the club has to decide which combination can work repeatedly."]);

  const contenders = leaders(clubs.filter(club => club.battingXI.length), club =>
    rating(club.battingXI.slice(0, 6), "currentBatting") + rating(club.bowlingXI.filter(isAiBowlingOption), "currentBowling"), 4);
  if (contenders.length) add("playoffs", [
    `Can anyone match ${label(contenders[0].team)} for balance?`,
    `${label(contenders[0].team)} lead the preseason playoff forecast`,
    "Four playoff places and more than one way to win them",
  ],
    `${list(contenders.map(club => label(club.team)))} stand out in the projected balance between batting and bowling.`,
    ["The strongest projected XI is a useful starting point for a playoff forecast. The tougher question is where that XI can win games on a night when its best player has little influence. A strong top six can offset some bowling risk. A varied attack gives a team a second route to points when its batting has an off night.",
      ...contenders.map((club, index) => {
        const batting = rating(club.battingXI.slice(0, 6), "currentBatting");
        const bowlers = club.bowlingXI.filter(isAiBowlingOption);
        const bowling = rating(bowlers, "currentBowling");
        const group = strongest(batting >= bowling ? club.battingXI.slice(0, 6) : bowlers, batting >= bowling ? "currentBatting" : "currentBowling", 2);
        const edge = group.length ? `${names(group)} are central to the ${batting >= bowling ? "batting" : "bowling"} case.` : "";
        const risk = club.flagged.some(row => row.absent) ? "Confirmed opening absences already put the squad's cover to work."
          : bowlers.length < 6 ? "The projected attack has limited room to move if a frontline option has a bad night."
            : "The extra options with the ball give the captain scope to change matchups without sacrificing the shape of the XI.";
        return [`${club.team.name} rate ${batting} across the projected top six and ${bowling} across their established bowling-first options.`, index % 2 ? risk : edge, lastSeason(club), index % 2 ? edge : risk].filter(Boolean).join(" ");
      }), "Treat the projected top four as a preseason forecast. Watch for changes to the opening pairs and for attacks forced to lean on the same bowlers in every situation. Those are the changes most likely to make the early table diverge from the squad comparison."]);

  const openingPairs = leaders(clubs.filter(club => club.battingXI.length >= 2), club => rating(club.battingXI.slice(0, 2), "currentBatting"));
  if (openingPairs.length) add("opening-pairs", [
    `How ${names(openingPair(openingPairs[0]))} could set the tempo for ${label(openingPairs[0].team)}`,
    "Three projected opening combinations to watch",
    "Which pair makes the captain change his field first?",
  ],
    `${names(openingPairs[0].battingXI.slice(0, 2))} lead the comparison on combined batting ability.`,
    ["The best opening pair has to do more than survive the new ball. An early boundary can force a captain to change his lengths or bring on spin ahead of schedule. If both batters need the same deliveries to score, a disciplined attack can contain the pair with one plan.",
      ...openingPairs.map((club, index) => {
        const [first, second] = openingPair(club);
        const third = club.battingXI[2];
        const fixture = club.clubFixtures[0];
        const opponent = fixture && clubs.find(candidate => candidate.team.id === (fixture.teamA === club.team.id ? fixture.teamB : fixture.teamA));
        const seamers = opponent?.bowlingXI.filter(player => opponent.pace.includes(player)) ?? [];
        const earlyThreat = seamers.slice().sort((a, b) =>
          (b.powerplayBowling ?? b.currentBowling) - (a.powerplayBowling ?? a.currentBowling)
          || b.currentBowling - a.currentBowling)[0];
        const firstStats = previousStats(first);
        const secondStats = previousStats(second);
        const strikeRate = (stats: ReturnType<typeof previousStats>) =>
          stats?.runs !== undefined && stats.balls && stats.balls > 0 ? 100 * stats.runs / stats.balls : undefined;
        const firstRuns = firstStats?.runs;
        const secondRuns = secondStats?.runs;
        const firstRate = strikeRate(firstStats);
        const secondRate = strikeRate(secondStats);
        const differentHands = first.battingStyle !== second.battingStyle;
        const evidence = [
          firstRuns ? `${first.name} scored ${firstRuns} IPL runs last season` : "",
          secondRuns ? `${second.name} made ${secondRuns}${firstRuns ? "" : " IPL runs last season"}` : "",
        ].filter(Boolean);

        if (index === 0) {
          const paceSplit = firstRate !== undefined && secondRate !== undefined && Math.abs(firstRate - secondRate) >= 12;
          const faster = firstRate !== undefined && secondRate !== undefined && firstRate >= secondRate ? first : second;
          const partner = faster === first ? second : first;
          const rates = firstRate !== undefined && secondRate !== undefined
            ? `Their IPL strike rates last season were ${firstRate.toFixed(1)} and ${secondRate.toFixed(1)}, respectively.`
            : evidence.length ? `${evidence.join(" and ")}.` : "";
          return [
            `${club.team.name}'s opening plan begins with ${first.name} and ${second.name}.`,
            rates,
            paceSplit
              ? `That difference gives ${faster.name} a case to take on more of the early attacking while ${partner.name} keeps the strike moving. If ${faster.name} is tied down or goes early, the scoring burden could change quickly.`
              : `The appeal is having two batters who can share the initiative. If both spend the opening overs looking for the same scoring shot, a bowler can take it away from both at once.`,
            earlyThreat && opponent ? `The first test could come from ${earlyThreat.name} if ${label(opponent.team)} give him the new ball.` : "",
          ].filter(Boolean).join(" ");
        }

        if (index === 1) {
          return [
            `For ${club.team.name}, the question is what an early wicket does to the batting order. ${first.name} and ${second.name} are projected to start${third ? `, with ${third.name} waiting at No. 3` : ""}.`,
            firstRuns && secondRuns
              ? `The two openers scored ${firstRuns + secondRuns} individual IPL runs between them last season. Either can give the side an innings to build around.`
              : evidence.length ? `${evidence[0]}, giving this combination some recent IPL output to build on.` : "",
            third ? `That depth at the top helps when one opener is dismissed, but it still leaves ${third.name} a decision to make if the wicket falls before the field goes back. Keeping the run rate moving could mean taking risks before settling in.`
              : "Their chance to control the innings comes from batting through the fielding restrictions. An early wicket puts more responsibility on the surviving opener to set the pace.",
          ].filter(Boolean).join(" ");
        }

        return [
          differentHands
            ? `Every single by ${first.name} or ${second.name} gives ${club.team.name} a different matchup. The projected left-right pairing can make a bowler reset the line or force a change to the field.`
            : `${first.name} and ${second.name} will ask a different question for ${club.team.name}. Two ${first.battingStyle === "Left-hand" ? "left-handers" : "right-handers"} can keep the pressure on if they find scoring options on different sides of the ground.`,
          evidence.length ? `${evidence.join(" and ")}.` : "",
          differentHands
            ? `The advantage depends on getting off strike. Dot balls let the bowling side stay with a favourable matchup, however the pair looks on the team sheet.`
            : `The risk is that the same field and length could contain both if neither can get the ball into a different area.`,
          earlyThreat ? `Watch how they handle ${earlyThreat.name} if he takes the early overs in their opener.` : "",
        ].filter(Boolean).join(" ");
      }), "The first six overs are worth watching even when a pair fails. How often they rotate the strike, which balls they choose to attack and whether the incoming batter can keep the same tempo will say more about the combination than one stand."]);

  const attacks = leaders(clubs.filter(club => club.bowling.length), club => rating(strongest(club.bowling, "currentBowling", 5), "currentBowling"));
  if (attacks.length) add("attacks", [
    `Where ${label(attacks[0].team)} and their bowling rivals have the edge`,
    "Pace, spin and the league’s leading attacks",
    "Who still has an over in hand when the chase gets tight?",
  ],
    `${label(attacks[0].team)} lead the comparison of the five strongest bowling options in each squad.`,
    ["Five good bowlers can take a team through 20 overs on a cooperative pitch. Defending a score becomes harder when the opposition takes one bowler out of the game. The attack that still has a credible option for the next over is the one a captain can trust.",
      ...attacks.map(club => {
        const selected = club.bowlingXI.filter(isAiBowlingOption);
        const top = strongest(club.bowling, "currentBowling", 5);
        const seam = selected.filter(player => club.pace.includes(player));
        const phase = (skill: "powerplayBowling" | "deathBowling") =>
          seam.filter(player => typeof player[skill] === "number").sort((a, b) => (b[skill] ?? 0) - (a[skill] ?? 0))[0];
        const newBall = phase("powerplayBowling");
        const closer = phase("deathBowling");
        const spin = selected.filter(player => club.spin.includes(player));
        const lead = top[0];
        const output = lead && bowlLine(lead);
        return [
          `${club.team.name}'s five strongest bowling options average ${rating(top, "currentBowling")} for ability. The projected XI gives a better idea of how those options might be used.`,
          newBall && newBall.id === closer?.id ? `${newBall.name} is an option at both ends of the innings, making the decision to save an over for the finish especially important.`
            : [newBall ? `${newBall.name} could lead the new-ball work.` : "", closer ? `${closer.name} gives the side a different option for the closing overs.` : ""].filter(Boolean).join(" "),
          spin.length ? `Between those spells, ${names(spin.slice(0, 3))} can give the captain a change of pace.` : "The projected attack has little spin, which limits the change of pace available in the middle overs.",
          output ? `${lead.name} brings ${output} into that mix.` : "",
        ].filter(Boolean).join(" ");
      }), "The opening matches will show which attacks can adjust mid-innings. The first clue is often the sixth option. If the captain can use it before the final overs, the frontline bowlers can be kept back for the matchups they are best suited to."]);

  const fixtures = input.fixtures.filter(fixture => fixture.date && fixture.date >= input.opener)
    .slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 3);
  if (fixtures.length) add("opening-week", ["The first fixtures that will put preseason plans to the test", "Opening week puts the new squads on show", "The first games to circle on the calendar"],
    `${input.teams[fixtures[0].teamA]?.name ?? fixtures[0].teamA} meet ${input.teams[fixtures[0].teamB]?.name ?? fixtures[0].teamB} on ${fixtures[0].date} to open the schedule.`,
    ["Opening week puts the auction and the first choice XIs in front of real opposition. There are immediate tests of the combinations, from opening pairs facing the new ball to the decisions captains make about when to bring on spin or use an Impact Player.",
    ...fixtures.map((fixture, index) => {
      const home = clubs.find(club => club.team.id === fixture.teamA);
      const away = clubs.find(club => club.team.id === fixture.teamB);
      const context = [home, away].filter((club): club is Club => Boolean(club));
      const missing = context.flatMap(club => club.squad.filter(player =>
        getIplAvailability(player.id, input.season, fixture.date, input.availability)?.status === "confirmed"
        || (input.injuries[player.id]?.estimatedReturnEarliest ?? "") > (fixture.date ?? input.opener)));
      const meeting = `${home?.team.name ?? fixture.teamA} host ${away?.team.name ?? fixture.teamB} on ${fixture.date}${home?.team.homeGround ? ` at ${home.team.homeGround}` : ""}.`;
      const contest = home && away ? (index === 1 ? matchup(away, home) : matchup(home, away)) : "";
      return [meeting, contest, missing.length ? `${names(missing)} ${missing.length === 1 ? "is" : "are"} expected to miss the game, giving at least one team a selection decision before the toss.` : "",
        index === 2 && away ? lastSeason(away) : ""].filter(Boolean).join(" ");
    }), (() => {
      const away = clubs.find(club => club.team.id === fixtures[0].teamB);
      const home = clubs.find(club => club.team.id === fixtures[0].teamA);
      const counter = home && away ? matchup(away, home) : "";
      return counter ? `The opener has an interesting contest when the innings are reversed, too. ${counter}`
        : "An early wicket shifts the focus to the next batter in. That is when an opening fixture can reveal whether the batting order was built to survive an awkward start or to keep setting the pace after a good one.";
    })(), "The first result will get the headline. The decisions worth carrying into the next round are who holds a new role, who bowls the difficult overs and whether the toss changes what each side can put on the field."]);
  for (const feature of features) {
    const candidates = feature.key === "orange-cap" ? orange : feature.key === "purple-cap" ? purple : feature.key === "emerging" ? young : undefined;
    if (candidates) feature.forecastPlayerIds = candidates.map(candidate => candidate.player.id);
  }
  return features;
}

export function buildPreseasonNews(input: PreseasonInput): NewsArticle[] {
  if (!input.day || !input.opener || !input.auctionDate || input.day > addDaysToDateKey(input.opener, 14)
    || (input.auction?.season === input.season && input.auction.phase !== "completed")) return [];
  const teams = Object.values(input.teams).filter(team => team.squad.length).sort((a, b) => a.id.localeCompare(b.id));
  if (!teams.length) return [];
  const publicationStart = preseasonPublicationDates(input.opener, input.auctionDate, 1)[0];
  if (!publicationStart || input.day < publicationStart) return [];
  const offset = input.season % teams.length;
  const clubs = [...teams.slice(offset), ...teams.slice(0, offset)].map(team => clubProfile(input, team));
  const features = leagueFeatures(input, clubs);
  const desk = input.brand === "cricbuzz" ? 1 : input.brand === "newsletter" ? 2 : 0;
  const clubDates = preseasonPublicationDates(input.opener, input.auctionDate, clubs.length);
  const featureDates = preseasonPublicationDates(input.opener, input.auctionDate, features.length + 1).slice(1);
  return [
    ...clubs.flatMap((club, index) => clubDates[index] <= input.day ? [squadReview(input, club, clubDates[index])] : []),
    ...features.flatMap((feature, index) => {
      if (!(featureDates[index] <= input.day)) return [];
      const [lead, ...body] = feature.paragraphs;
      const conclusion = body.pop();
      const [mainHeading, closingHeading] = featureHeadings[feature.key][desk];
      const [cricbuzzLead, dailyLead] = featureDeskLeads[feature.key];
      const defendingAward = feature.key === "orange-cap" ? input.previousAwards?.orangeCap?.name
        : feature.key === "purple-cap" ? input.previousAwards?.purpleCap?.name : undefined;
      const awardContext = defendingAward ? ` ${defendingAward} won the award last season.` : "";
      const runnerUp = feature.key === "title-defence" && input.previousRunnerUp ? input.teams[input.previousRunnerUp]?.name : undefined;
      const finalContext = runnerUp ? ` The title was settled against ${runnerUp} in last season's final.` : "";
      const [first, ...rest] = body;
      const sections = desk === 1
        ? [{ text: cricbuzzLead + awardContext + finalContext }, { heading: mainHeading, text: body.join("\n\n") }, { heading: closingHeading, text: conclusion }]
        : desk === 2
          ? [{ text: [dailyLead + awardContext + finalContext, feature.key === "opening-pairs" ? undefined : first].filter(Boolean).join("\n\n") }, { heading: mainHeading, text: (feature.key === "opening-pairs" ? body : rest).join("\n\n") }, { heading: closingHeading, text: dailyWatch[feature.key], kind: "watch" as const }]
          : [{ text: lead }, { heading: mainHeading, text: body.join("\n\n") }, { heading: closingHeading, text: conclusion }];
      const story = article(input, feature.key, feature.headlines[desk], feature.preview,
        sections.flatMap(section => section.text ? [{ ...section, text: section.text }] : []),
        featureDates[index], "tournament_league", "Preseason Preview", feature.teamId);
      if (feature.forecastPlayerIds) story.forecastPlayerIds = feature.forecastPlayerIds;
      return [["orange-cap", "emerging", "opening-pairs"].includes(feature.key) ? { ...story, editorialRevision: 1 } : story];
    }),
  ];
}

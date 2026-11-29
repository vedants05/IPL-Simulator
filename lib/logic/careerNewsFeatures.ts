import type { NewsArticle } from "../../components/news/NewsPage";
import type { UnifiedMatchRecord } from "../../components/match/MatchScorecardModal";
import type { AuctionState, Player, Team, TradeRecord } from "../types";
import { addDaysToDateKey } from "./careerCalendar";
import { formatPrice as money } from "./auctionRules";

type Brand = NonNullable<NewsArticle["brand"]>;
type SeasonReturn = { teamId: string; runs: number; wickets: number; matches?: number; balls: number };
type Edition = {
  season: number; day: string; brand: Brand; teams: Record<string, Team>; players: Record<string, Player>;
  fixtures: UnifiedMatchRecord[]; stats: Record<string, SeasonReturn>; standings: { teamId: string; points: number; won: number; lost: number }[];
  auction?: AuctionState | null; auctionDay: string; retentionDay: string; userTeamId: string;
  reviewExpiry?: string;
  reviewsOnly?: boolean;
  final?: UnifiedMatchRecord; trades: TradeRecord[]; previews: NewsArticle[];
};
const list = (items: string[]) => new Intl.ListFormat("en-GB").format(items);
const rating = (p: Player) => Math.max(p.currentBatting, p.currentBowling);
const role = (p: Player) => p.role.toLowerCase();
const prior = (p: Player, year: number) => p.iplHistory?.filter(h => Number(h.season) === year - 1 && h.teamId !== "UNSOLD").at(-1);
const plural = (n: number, word: string) => n + " " + word + (n === 1 ? "" : "s");
const matches = (n: number) => n + (n === 1 ? " match" : " matches");
const record = (games: UnifiedMatchRecord[], id: string) => plural(games.filter(g => g.winner === id).length, "win") + " from " + matches(games.length);
const clubGames = (games: UnifiedMatchRecord[], id: string) => games.filter(g => g.teamA === id || g.teamB === id);
const output = (s: { runs: number; wickets: number }) => s.runs + " runs and " + plural(s.wickets, "wicket");

export function buildCareerFeatures(e: Edition): NewsArticle[] {
  const stories: NewsArticle[] = [];
  const club = (id: string) => e.teams[id]?.shortName || id;
  const name = (id: string) => e.players[id]?.name || id;
  function publish(key: string, date: string, tag: string, category: NewsArticle["category"], teamId: string | undefined,
    titles: string[], subheading: string, paragraphs: string[], heading: string, analysis: string[]) {
    if (!date || date > e.day) return;
    const sections = e.brand === "cricbuzz"
      ? [{ text: paragraphs.join("\n\n") }, { heading, text: analysis[0] }, ...analysis.slice(1).map(text => ({ text }))]
      : e.brand === "newsletter"
        ? [{ text: paragraphs[0] }, ...paragraphs.slice(1).map(text => ({ text })), { heading, text: analysis.join("\n\n") }]
        : [{ text: paragraphs.join("\n\n") }, { heading, text: analysis.join("\n\n") }];
    const content = sections.map(s => s.text).join("\n\n");
    stories.push({
      id: ["career-feature", e.season, e.brand, key].join(":"), brand: e.brand, tag, category, teamId,
      title: titles[e.brand === "cricinfo" ? 0 : e.brand === "cricbuzz" ? 1 : 2], subheading, sections, content,
      author: { cricinfo: "Cricinfo Analysis", cricbuzz: "Cricbuzz Features", newsletter: "IPL Daily" }[e.brand],
      publishedAt: date, timestamp: date,
      expiresAt: key.startsWith("review-") && e.reviewExpiry ? e.reviewExpiry : addDaysToDateKey(date, 35), priority: 65,
      readTime: Math.max(1, Math.ceil(content.split(/\s+/).length / 200)) + " min read"
    });
  }
  const games = e.fixtures.filter(g => g.played && g.date && g.date <= e.day).sort((a, b) => a.date!.localeCompare(b.date!) || a.matchNumber - b.matchNumber);
  const opponent = (g: UnifiedMatchRecord, id: string) => club(g.teamA === id ? g.teamB : g.teamA);
  function matchLine(g: UnifiedMatchRecord, id: string) {
    const a = g.teamA === id ? g.scoreA : g.scoreB, b = g.teamA === id ? g.scoreB : g.scoreA;
    return g.simulation?.resultText || g.archivedResultText || (club(id) + (g.winner === id ? " beat " : g.winner ? " lost to " : " played ") + opponent(g, id)
      + (a && b ? " (" + a.runs + "/" + a.wickets + " against " + b.runs + "/" + b.wickets + ")" : ""));
  }
  const rows = Object.entries(e.stats).filter(([id]) => e.players[id]);
  for (let index = 0; index < e.standings.length; index++) {
    const standing = e.standings[index];
    const id = standing.teamId, side = club(id), played = clubGames(games, id);
    if (!played.length) continue;
    const league = played.filter(g => !g.stage || g.stage.toLowerCase() === "league");
    const first = league.slice(0, Math.ceil(league.length / 2)), last = league.slice(first.length);
    const clubRows = rows.filter(([, s]) => s.teamId === id);
    const leader = (metric: "runs" | "wickets") => clubRows.filter(([, s]) => s[metric] > 0).sort((a, b) => b[1][metric] - a[1][metric]);
    const bat = leader("runs"), bowl = leader("wickets");
    const end = played[played.length - 1];
    const leagueFixtures = e.fixtures.filter(g => !g.stage || g.stage.toLowerCase() === "league");
    const lastLeagueDay = leagueFixtures.length && leagueFixtures.every(g => g.played && g.date) ? leagueFixtures.map(g => g.date!).sort().at(-1) : undefined;
    const eliminated = end.winner && end.winner !== id && ["eliminator", "qualifier2"].includes(end.stage?.toLowerCase() ?? "");
    const reviewDay = index >= 4 && lastLeagueDay ? addDaysToDateKey(lastLeagueDay, e.standings.length - index)
      : eliminated && end.date ? addDaysToDateKey(end.date, 2)
        : e.final?.date ? addDaysToDateKey(e.final.date, e.final.winner === id ? 4 : 2) : undefined;
    if (reviewDay && first.length && last.length && bat.length && bowl.length) {
      const delta = last.filter(g => g.winner === id).length - first.filter(g => g.winner === id).length;
      const ending = played[played.length - 1], champion = e.final?.winner === id;
      const verdict = champion ? "the season that built a champion" : delta >= 2 ? "a recovery measured in wins" : delta <= -2 ? "where the early momentum went" : "the margins behind a " + standing.points + "-point season";
      const b = bat[0], w = bowl[0], playoffs = played.filter(g => !league.includes(g));
      const turning = last.find(g => g.winner === id) || last[0];
      const support = bat.slice(1, 3);
      const turns = played.flatMap(g => {
        const innings = g.simulation?.innings.find(inn => inn.battingTeamId === id);
        return innings ? innings.batting.filter(p => !p.didNotBat).map(p => ({ p, g })) : [];
      });
      const high = turns.slice().sort((a, b) => b.p.runs - a.p.runs)[0];
      const projection = e.previews.find(a => a.teamId === id && a.sections?.some(s => s.lineup))?.sections?.find(s => s.lineup)?.lineup?.rows[2]?.battingFirst;
      const threes = turns.filter(x => x.p.battingPosition === 3 && x.g.simulation?.battingFirstTeamId === id);
      const used = Array.from(new Set(threes.map(x => x.p.name)));
      const reviewExtras: string[] = [];
      if (high && high.p.runs >= 40) reviewExtras.push("One innings puts the season totals in perspective. Against " + opponent(high.g, id) + ", " + high.p.name + " made " + high.p.runs + (high.p.notOut ? " unbeaten" : "") + " from " + high.p.balls + " balls. " + (high.g.winner === id ? "That contribution came in a win" : "Even that effort could not secure a win") + ", a reminder of how much else had to go right around the leading bat.");
      if (projection && used.length) {
        const starts = threes.filter(x => x.p.name === projection).length;
        reviewExtras.push("The preseason review pencilled in " + projection + " at No. 3 when batting first. Across the " + threes.length + " recorded innings in which that position was used, " + (starts === threes.length ? "he took it every time. The question for next season is who can cover a role the club barely had to share." : starts === 0 ? "it went instead to " + list(used) + ". The XI that took the field solved the first-wicket question differently from the side on paper." : "he batted there " + starts + " times. " + list(used.filter(n => n !== projection)) + " also took a turn, leaving a genuine choice over who should follow the openers next season."));
      }
      const away = league.filter(g => g.teamB === id), home = league.filter(g => g.teamA === id);
      if (home.length && away.length) {
        const wins = (xs: UnifiedMatchRecord[]) => xs.filter(g => g.winner === id).length;
        const gap = wins(home) / home.length - wins(away) / away.length;
        reviewExtras.push(Math.abs(gap) > .3
          ? "There was another split in the fixture list. At home " + side + " recorded " + record(home, id) + ", compared with " + record(away, id) + " away. " + (gap > 0 ? "Their home fixtures sustained the campaign; finding a way to carry that return on the road would change the arithmetic of a playoff bid." : "It was the away programme that sustained the campaign. Their own fixtures offered considerably less security than the phrase home advantage suggests.")
          : "Home and away form tell much the same story: " + record(home, id) + " as the home side and " + record(away, id) + " on the road. A change of ground alone did little to alter the odds for this team.");
      }
      const breaks = league.flatMap((g, i) => i === 0 || (g.winner === id) !== (league[i - 1].winner === id) ? [i] : []);
      const stretches = breaks.map((start, i) => league.slice(start, breaks[i + 1] ?? league.length)).sort((a, b) => b.length - a.length);
      const streak = stretches[0];
      if (streak?.length >= 3) {
        const opening = streak[0], closing = streak[streak.length - 1], won = opening.winner === id;
        reviewExtras.push("From the meeting with " + opponent(opening, id) + " through the game against " + opponent(closing, id) + ", " + side + (won ? " won " : " went without a win in ") + streak.length + " straight league fixtures. " + (won ? "That run alone accounted for " + streak.length * 2 + " points. It gave the club room to absorb a poor night elsewhere in the calendar." : "Across that whole stretch there was no pair of winning points to bank. Looking for a single evening on which the season slipped would understate how long the pressure lasted."));
      }
      const margin = standing.points - (e.standings[3]?.points ?? standing.points);
      if (e.standings.length > 4) reviewExtras.push(index === 3 ? "The last playoff place belonged to " + side + ". Fifth-placed " + club(e.standings[4].teamId) + " finished " + (standing.points === e.standings[4].points ? "level on points. Even one additional point for the chasing club would have changed who progressed." : (standing.points - e.standings[4].points) + " points behind. That was all the breathing room left when the league fixtures ran out.") :
        index > 3 ? "Fourth place closed on " + e.standings[3].points + " points. " + (margin === 0 ? side + " matched that total but finished below " + club(e.standings[3].teamId) + " in the standings. In this campaign, counting wins alone misses the decisive distinction." : side + " finished " + Math.abs(margin) + " points short. " + (Math.abs(margin) <= 2 ? "A single extra win would have brought qualification back into the conversation." : "Closing that gap would have required better results across more than one evening.")) :
          side + " ended the league " + (margin ? margin + " points clear of the fourth-place total" : "level on points with fourth place") + ". " + (index < 2 ? "Their position brought the protection of Qualifier 1: one playoff defeat would still leave a route to the final." : "Third place left no such cushion. Every match from the Eliminator onwards was a knockout."));
      publish("review-" + id, reviewDay, "Season in review", "team_summaries", id,
        [side + " in review: " + verdict, side + " went from " + record(first, id) + " to " + record(last, id), name(b[0]) + " and the season " + side + " built around " + b[1].runs + " runs"],
        side + " finished the league in position " + (index + 1) + ". The path there ran through " + name(b[0]) + "'s batting and " + name(w[0]) + "'s work with the ball.",
        [(e.brand === "newsletter" && high ? high.p.name + "'s " + high.p.runs + " against " + opponent(high.g, id) + " was the largest individual innings in the available scorecards. It is a good place to begin a review of how " + side + " made their runs. " : e.brand === "cricbuzz" && playoffs.length ? "The last team across from " + side + " was " + opponent(ending, id) + ". The road to that meeting began in a very different part of the fixture list. " : "") + side + " reached halfway with " + record(first, id) + ". By the time the league programme closed, the second half had brought " + record(last, id) + ". " + (delta >= 2 ? "The closing weeks changed what looked possible at halfway." : delta <= -2 ? "The cushion built in the opening weeks proved much harder to defend than to establish." : "Neither half tells a particularly different story on its own. The individual results give that steady-looking record its character."),
        "Against " + opponent(turning, id) + ", the scorebook records how one of those evenings unfolded: " + matchLine(turning, id) + ". " + (turning.simulation?.playerOfTheMatchName ? turning.simulation.playerOfTheMatchName + " took the match award. " : "") + (playoffs.length ? "The league finish earned a further " + plural(playoffs.length, "playoff appearance") + ". Their campaign eventually ended against " + opponent(ending, id) + ": " + matchLine(ending, id) + "." : "That league return left them outside the playoffs. Their last opportunity to add points came against " + opponent(ending, id) + ".")],
        (e.brand === "newsletter" ? "The supporting cast around " + name(b[0]) : e.brand === "cricbuzz" ? "How " + side + " found their wickets" : "Where the runs and wickets came from"), [
        name(b[0]) + " supplied " + b[1].runs + " runs" + (b[1].balls ? " from " + b[1].balls + " deliveries" : "") + ". " + (support.length ? "The next contributions came from " + list(support.map(([pid, s]) => name(pid) + " (" + s.runs + ")")) + ". " + (support[0][1].runs * 1.5 < b[1].runs ? "That gap matters when judging the batting: replacing the leading scorer on an off night was a considerably bigger assignment than the table alone suggests." : "There was another substantial source of runs when the leading scorer missed out.") : "The recorded batting returns offer no comparable second contribution."),
        name(w[0]) + " accounted for " + plural(w[1].wickets, "wicket") + ". " + (bowl[1] ? name(bowl[1][0]) + " supplied " + bowl[1][1].wickets + " more. Between them they took " + Math.round((w[1].wickets + bowl[1][1].wickets) * 100 / bowl.reduce((sum, [, s]) => sum + s.wickets, 0)) + "% of the wickets credited to the club's bowlers. That is the share of the attack the next selection meeting has to account for whenever either is missing." : "The recorded wickets rested entirely with one bowler, a particularly exposed position from which to plan another campaign."), ...reviewExtras]);
    }
    if (e.reviewsOnly) continue;
    for (let i = 3; i < played.length; i++) {
      const four = played.slice(i - 3, i + 1), xis = four.map(g => g.simulation?.lineups[id]?.startingXI);
      const before = xis[0], settled = xis[1];
      if (!before || !settled || xis.some(x => x?.length !== 11) || !xis.slice(2).every(x => settled.every(pid => x!.includes(pid)))) continue;
      const ins = settled.filter(pid => !before.includes(pid)), outs = before.filter(pid => !settled.includes(pid));
      if (!ins.length || !outs.length) continue;
      const opponents = four.slice(1).map(g => opponent(g, id));
      publish("settled-" + id, four[3].date!, "Selection notebook", "team_summaries", id,
        [side + " find an XI they can keep", list(ins.map(name)) + " came in. Three games later the XI was still together", side + "'s team sheet tells the story of three rounds"],
        "The same eleven started against " + list(opponents) + ", after a change from the side that faced " + opponent(four[0], id) + ".",
        [(four.slice(1).every(g => g.winner === id) ? "Three matches, three wins and the same eleven names. The winning sequence began against " : four.slice(1).every(g => g.winner !== id) ? "The results offered every excuse to change personnel. Instead, the side chosen against " : "The change first appeared on the team sheet against ") + opponents[0] + (four.slice(1).every(g => g.winner !== id) ? " survived three fixtures without a win" : "") + ". " + list(ins.map(name)) + " came into the starting side, with " + list(outs.map(name)) + " dropping out of the eleven that had faced " + opponent(four[0], id) + ". What looked like a selection for one opponent became something more when the names went up for the next two games.",
        matchLine(four[1], id) + ". When " + opponents[1] + " came around, the selectors kept all eleven starters. " + matchLine(four[2], id) + "."],
        "The third team sheet", ["By the fixture against " + opponents[2] + ", those players had kept their places through two separate selection meetings. " + matchLine(four[3], id) + ". Together those three outings yielded " + record(four.slice(1), id) + ".",
        "The continuity is in the starting personnel. The toss can still change who bats where, and an Impact Player can change who finishes the game. The meaningful commitment from " + side + " was giving " + list(ins.map(name)) + " a place before any of those later decisions had to be made."]); break;
    }
  }
  if (e.reviewsOnly) return stories;
  if (e.final?.date) for (const metric of ["runs", "wickets"] as const) {
    const cap = metric === "runs" ? "Orange Cap" : "Purple Cap";
    const preview = e.previews.find(a => a.id.endsWith(metric === "runs" ? ":orange-cap" : ":purple-cap"));
    const chart = rows.filter(([, s]) => s[metric] > 0).sort((a, b) => b[1][metric] - a[1][metric]);
    const picks = preview && chart.filter(([id]) => (preview.forecastPlayerIds ? preview.forecastPlayerIds.includes(id) : preview.content.includes(name(id))));
    if (!preview || !picks?.length || chart.length < 2) continue;
    const [pid, s] = chart[0], rival = chart[1], pick = picks[0], mentioned = picks.some(([id]) => id === pid);
    publish("forecast-" + metric, addDaysToDateKey(e.final.date, metric === "runs" ? 2 : 4), "Forecast revisited", "tournament_league", s.teamId,
      [cap + " revisited: where the preseason field finished", name(pid) + " and the " + cap + " forecast revisited", "From the shortlist to " + s[metric] + " " + metric],
      "Our preseason preview ran under “" + preview.title + "”. The completed leaderboard gives that argument a reckoning.",
      ["Before the first fixture, the preview made its case this way: “" + preview.subheading + "” It was a judgment made before anyone knew how many opportunities each player would actually get.",
      name(pid) + " finished on " + s[metric] + " " + metric + " for " + club(s.teamId) + ", " + (s[metric] === rival[1][metric] ? "level on the count with " : "ahead of ") + name(rival[0]) + " on " + rival[1][metric] + ". " + (mentioned ? "The eventual leader had featured in the original discussion." : "The highest return came from outside the names discussed in that preview.")],
      "How the named contenders fared", ["Of the players discussed before the season, " + name(pick[0]) + " posted the highest total: " + pick[1][metric] + " " + metric + ". " + (picks.length > 1 ? "The same piece also mentioned " + list(picks.slice(1, 4).map(([id, v]) => name(id) + " (" + v[metric] + ")")) + "." : "That gives the original assessment a concrete benchmark."),
      metric === "runs" ? name(pid) + " faced " + s.balls + " deliveries across the campaign. " + name(rival[0]) + " faced " + rival[1].balls + ". The opportunities those two actually received are a useful final check on a forecast built partly on where each batter was expected to come in." : "The gap between the leading two was " + plural(s.wickets - rival[1].wickets, "wicket") + ". " + (s.wickets - rival[1].wickets <= 3 ? "A single spell could have reversed that order. The preseason shortlist identified who might get the overs, but a margin this small leaves little room for certainty." : "That separation took more than a fortunate breakthrough. It shows how far the chasing group had to travel to turn a plausible preseason challenge into a winning campaign.") + ""]);
  }
  const youth = e.previews.find(a => a.id.endsWith(":emerging"));
  const prospects = youth?.forecastPlayerIds?.filter(id => e.players[id]);
  if (e.final?.date && youth && prospects?.length) {
    const ordered = prospects.slice().sort((a, b) => (e.stats[b]?.matches ?? 0) - (e.stats[a]?.matches ?? 0));
    const lead = ordered[0], appearances = e.stats[lead]?.matches ?? 0;
    const accounts = ordered.map(id => {
      const s = e.stats[id], p = e.players[id];
      if (!s?.matches) return p.name + " featured in the preseason selection discussion but recorded no appearances. The opportunity envisaged in March never became an innings or a spell against which to judge him.";
      const award = games.find(g => g.simulation?.playerOfTheMatchId === id);
      return p.name + " played " + matches(s.matches) + " for " + club(s.teamId) + ". " + (s.wickets > s.runs / 15 ? "With " + plural(s.wickets, "wicket") + ", his clearest contribution came with the ball." : "He made " + s.runs + " runs from " + s.balls + " balls" + (s.wickets ? ", alongside " + plural(s.wickets, "wicket") : "") + ".") + (award ? " Against " + opponent(award, s.teamId) + " he also took the match award." : "");
    });
    publish("forecast-breakthrough", addDaysToDateKey(e.final.date, 5), "Breakthrough watch revisited", "player_news", e.stats[lead]?.teamId,
      ["Which preseason prospects earned a place?", name(lead) + " and the verdict on the youth watchlist", "From the watchlist to the team sheet"],
      "The original shortlist featured " + list(prospects.map(name)) + ". A season of selection decisions now separates a projected chance from an actual one.",
      ["The preseason edition asked readers to follow these players because they were both young and relatively new to the IPL. Its headline was “" + youth.title + "”. The test was whether their clubs could find them meaningful work once points were at stake.", accounts[0]],
      "Where the opportunities went", [...accounts.slice(1), appearances ? name(lead) + " recorded the most appearances among the names on that shortlist, with " + appearances + ". The next question is what sort of responsibility follows those opportunities: returning as an established selection is a different assignment from competing for a first opening." : "Across the whole group there was no recorded appearance. That makes this a forecast about openings that never materialised, rather than evidence about what the players might have done with them."]);
  }
  for (const t of e.trades.filter(t => t.season === e.season - 1 && t.source !== "opening")) {
    const sides = [{ id: t.toTeamId, ids: t.outgoingPlayerIds }, { id: t.fromTeamId, ids: t.incomingPlayerIds }];
    const appearances = sides.map(side => clubGames(games, side.id).slice(0, 6));
    if (![...t.incomingPlayerIds, ...t.outgoingPlayerIds].some(pid => e.players[pid] && rating(e.players[pid]) >= 84)) continue;
    if (appearances.some(g => g.length < 6) || sides.some(side => !side.ids.length)) continue;
    const date = appearances.map(g => g[5].date!).sort().at(-1)!;
    if (appearances.some((group, i) => group.some(g => !g.simulation?.lineups[sides[i].id]))) continue;
    const paragraphs = sides.map((side, i) => {
      const group = appearances[i];
      return "For " + club(side.id) + ", the exchange brought in " + list(side.ids.map(name)) + ". " + side.ids.map(pid => {
        const starts = group.filter(g => g.simulation!.lineups[side.id].startingXI.includes(pid));
        return name(pid) + (starts.length ? " started " + starts.length + " of the first six, beginning against " + opponent(starts[0], side.id) : " did not make the starting eleven in that stretch") + ".";
      }).join(" ") + " The team took " + record(group, side.id) + " over the same period. " + side.ids.flatMap(pid => {
        const batting = group.flatMap(g => g.simulation?.innings?.filter(inn => inn.battingTeamId === side.id).flatMap(inn => inn.batting.filter(b => b.id === pid && !b.didNotBat).map(b => ({ b, g }))) ?? []);
        const bowling = group.flatMap(g => g.simulation?.innings?.filter(inn => inn.bowlingTeamId === side.id).flatMap(inn => inn.bowling.filter(b => b.id === pid).map(b => ({ b, g }))) ?? []);
        const bestBat = batting.sort((a, b) => b.b.runs - a.b.runs)[0], bestBowl = bowling.sort((a, b) => b.b.wickets - a.b.wickets || a.b.runsConceded - b.b.runsConceded)[0];
        if (bestBowl && bestBowl.b.wickets >= 3) return [name(pid) + " made his biggest intervention with " + bestBowl.b.wickets + " for " + bestBowl.b.runsConceded + " against " + opponent(bestBowl.g, side.id) + "."];
        if (bestBat && bestBat.b.runs >= 25) return [name(pid) + " contributed " + batting.reduce((n, x) => n + x.b.runs, 0) + " runs across those games, including " + bestBat.b.runs + " against " + opponent(bestBat.g, side.id) + "."];
        return [];
      }).join(" ");
    });
    const starts = sides.map((side, i) => appearances[i].reduce((total, g) => total + side.ids.filter(pid => g.simulation!.lineups[side.id].startingXI.includes(pid)).length, 0));
    const tradeLead = starts.includes(0)
      ? "Six fixtures into the season, the most revealing part of this deal is an empty space on the team sheet. " + club(sides[starts.indexOf(0)].id) + " have yet to give any of their acquisitions a start. On auction night the exchange looked like a change of personnel; the first month has made it a question of opportunity."
      : starts.every((n, i) => n === 6 * sides[i].ids.length)
        ? "Neither dressing room has had to wait to see what it bought. Every player in the exchange started each of his new club's first six fixtures. With selection settled on both sides, the interesting question is what those regular places produced."
        : "Both clubs found room for a new arrival in the opening six games. How often they did so tells a more useful story than lining up the players' names on either side of the original announcement.";
    publish("trade-" + t.id, date, "Trade revisited", "transfers_auctions", sides.find(s => s.id === e.userTeamId)?.id || t.toTeamId,
      ["Six games on from the " + club(t.fromTeamId) + "–" + club(t.toTeamId) + " exchange", "Who actually played after " + club(t.toTeamId) + " made their move?", list(t.outgoingPlayerIds.map(name)) + " and the first six team sheets"],
      "The deal sent " + list(t.outgoingPlayerIds.map(name)) + " one way and " + list(t.incomingPlayerIds.map(name)) + " the other. Both clubs have now had six chances to select them.",
      [tradeLead + (t.explanation ? " The reason recorded at the time was: " + t.explanation : ""), paragraphs[0]],
      "The other dressing room", [paragraphs[1], "Those first six selections measure opportunity. A player held back as cover can still earn a place later, while a regular starter has already displaced someone in the matchday plans. That distinction matters when the two sides next weigh what the exchange delivered."]);
  }
  auctionFeatures(e, publish);
  return stories;
}

type Publisher = (key: string, date: string, tag: string, category: NewsArticle["category"], teamId: string | undefined,
  titles: string[], subheading: string, paragraphs: string[], heading: string, analysis: string[]) => void;

function auctionFeatures(e: Edition, publish: Publisher) {
  const desk = e.brand === "cricinfo" ? 0 : e.brand === "cricbuzz" ? 1 : 2;
  const opening = (key: string, lines: string[]) => {
    const seed = Array.from(key).reduce((sum, c) => sum + c.charCodeAt(0), e.season);
    return lines[(seed + desk) % lines.length];
  };
  const a = e.auction;
  if (!a || a.season !== e.season || a.phase === "retention" || (!a.allPlayerIds.length && !a.saleHistory.length)) return;
  const team = (id: string) => e.teams[id]?.shortName || id;
  const sales = Array.from(new Map(a.saleHistory.map(s => [s.playerId, s])).values()).filter(s => e.players[s.playerId] && s.price > 0);
  const pool = Array.from(new Set([...a.allPlayerIds, ...sales.map(s => s.playerId), ...a.unsoldPlayerIds])).map(id => e.players[id]).filter(Boolean);
  const clubs = Object.values(e.teams);
  const retained = (t: Team) => t.retainedPlayers.map(id => e.players[id]).filter(Boolean);
  const candidates = (p: Player) => clubs.filter(t => !retained(t).some(q => q.role === p.role));
  const priorLine = (p: Player) => {
    const stats = p.iplStats;
    const career = stats?.matches ? (p.currentBowling > p.currentBatting
      ? "His IPL record includes " + plural(stats.wickets, "wicket") + " in " + stats.matches + " appearances."
      : "Across " + stats.matches + " IPL appearances he has made " + stats.runs + " runs.") : "";
    const old = prior(p, e.season), s = old?.seasonStats;
    const contract = old ? "At " + team(old.teamId) + ", " + p.name + (s ? " played " + matches(s.matches) + " last season and returned " + output(s) : " carried a contract worth " + money(old.price)) + "." : p.name + " enters this market as a " + role(p) + " with a listed base price of " + money(p.basePrice) + ".";
    return [contract, career].filter(Boolean).join(" ");
  };
  const offer = (p: Player) => p.name + " (" + money(p.basePrice) + " base)";
  const publishMarket = (key: string, date: string, teamId: string | undefined, titles: string[], preview: string, lead: string[], heading: string, analysis: string[]) => {
    const extra: string[] = [];
    if (teamId && ["battle", "return", "late"].includes(key)) {
      const purchases = sales.filter(s => s.teamId === teamId);
      const total = purchases.reduce((sum, s) => sum + s.price, 0);
      const expensive = purchases.slice().sort((a, b) => b.price - a.price)[0];
      if (expensive && purchases.length > 1) {
        const affordable = purchases.filter(s => s.price === e.players[s.playerId].basePrice);
        extra.push(team(teamId) + " closed the auction having spent " + money(total) + " across " + plural(purchases.length, "purchase") + ". " + e.players[expensive.playerId].name + " accounted for " + Math.round(expensive.price * 100 / total) + "% of that outlay. " + (affordable.length ? "At the other end of the book, " + list(affordable.slice(0, 3).map(s => e.players[s.playerId].name)) + " came in at base price. Those quieter lots helped the club make room for its more expensive work." : "Every successful purchase cost more than its opening price. Even the less prominent signings drew on money beyond the minimum the club could have budgeted for them."));
      }
    }
    const supporting = extra.length ? [...analysis, ...extra] : analysis;
    publish(key, date, "Auction analysis", "transfers_auctions", teamId, titles, preview, lead, heading, supporting);
  };
  const release = pool.filter(p => prior(p, e.season) && rating(p) >= 81).sort((p, q) => rating(q) - rating(p))[0];
  if (release) {
    const old = prior(release, e.season)!, options = candidates(release).filter(t => t.id !== old.teamId);
    const peers = pool.filter(p => p.id !== release.id && p.role === release.role).sort((p, q) => rating(q) - rating(p));
    if (options.length && peers.length) publishMarket("release", e.retentionDay, old.teamId,
      [team(old.teamId) + " put " + release.name + " back within reach", "Who has a place for " + release.name + "?", "The vacancy " + release.name + " leaves behind"],
      "A " + money(old.price) + " contract has given way to a " + money(release.basePrice) + " starting price. " + team(options[0].id) + " have no retained " + role(release) + " specialist.",
      [opening(release.id, [
        priorLine(release) + " Putting him into the pool changes the terms for both sides. His former club can still try to bring him back, but must now let the rest of the league set the price.",
        "Until retention day, any club looking at " + release.name + " had to reckon with " + team(old.teamId) + " holding his contract. That obstacle has gone. " + priorLine(release),
        "The most interesting name on the release sheet for " + team(options[0].id) + " might belong to another dressing room. " + release.name + " is available, and his previous club have just surrendered the certainty of keeping him. " + priorLine(release)]),
      "The clearest fit on paper is " + team(options[0].id) + ". Look down their retained list and there is no player classified as a " + role(release) + ". An all-rounder or a change of balance might cover the work; buying " + release.name + " would address the role directly."],
      "What else is on the board", ["The alternatives include " + list(peers.slice(0, 3).map(offer)) + ". Those are opening prices. Once the bidding starts there is no guarantee the apparent cheaper route stays cheaper.",
      team(old.teamId) + " also have a decision here. Their old price gives them a useful reference if they re-enter; it gives them no priority over another club prepared to go further. The squad fits explain who could bid, ahead of any evidence that they will."]);
  }
  const shortages = Array.from(new Set(pool.filter(p => p.nationality === "Indian").map(p => p.role))).map(r => ({
    r, available: pool.filter(p => p.nationality === "Indian" && p.role === r && (p.iplStats?.matches ?? 0) >= 10).sort((p, q) => rating(q) - rating(p)),
    needs: clubs.filter(t => !retained(t).some(p => p.nationality === "Indian" && p.role === r))
  })).filter(g => g.available.length && g.needs.length > g.available.length).sort((g, h) => (h.needs.length - h.available.length) - (g.needs.length - g.available.length));
  const scarce = shortages[0];
  if (scarce) {
    const { r, available, needs } = scarce, lead = available[0];
    publishMarket("shortage", addDaysToDateKey(e.auctionDay, -4), undefined,
      ["The domestic " + r.toLowerCase() + " market has fewer experienced options than vacancies", team(needs[0].id) + " have company in the search for a " + r.toLowerCase(), lead.name + " sits in a surprisingly narrow auction field"],
      plural(needs.length, "club") + " retained no Indian specialist in the role. Only " + available.length + " in the pool have at least ten IPL appearances.",
      [list(needs.map(t => t.shortName)) + " approach the auction with the same gap in their retained groups. None has an Indian player classified as a " + r.toLowerCase() + ". They can take another route to a balanced eleven, but they cannot all take the experienced domestic route.",
      "Start with " + lead.name + ". His " + lead.iplStats?.matches + " IPL appearances make him one of the few players a club can assess over a meaningful sample. His bidding starts at " + money(lead.basePrice) + ", before any premium for that scarcity."],
      "What happens when the first name goes", ["The experienced domestic field consists of " + list(available.map(offer)) + ". Once a name is sold the clubs still waiting lose an option, irrespective of how much money they have held back.",
      "An overseas signing widens the field but uses one of the four places in the XI. The other way out is to trust a domestic player with fewer than ten appearances. For " + team(needs[0].id) + ", that is the decision hiding behind what looks like a straightforward vacancy."]);
  }
  const user = e.teams[e.userTeamId];
  if (user) {
    const core = retained(user);
    const depth = (p: Player) => core.filter(q => q.role === p.role).length;
    const missing = pool.slice().sort((p, q) => depth(p) - depth(q) || rating(q) - rating(p));
    const first = missing[0], alt = first && missing.find(p => p.role !== first.role) || missing.find(p => p.id !== first?.id && p.basePrice !== first.basePrice);
    if (first && alt) {
      const budget = a.teamPurses[user.id]?.remaining;
      const opening = budget === undefined ? undefined : budget + sales.filter(s => s.teamId === user.id).reduce((n, s) => n + s.price, 0);
      publishMarket("briefing", addDaysToDateKey(e.auctionDay, -2), user.id,
        [user.shortName + "'s auction brief starts with the retained XI", "Where should " + user.shortName + " spend first?", first.name + " or room for two? Inside " + user.shortName + "'s auction choices"],
        first.name + " and " + alt.name + " offer two ways into the market. The retained group explains why both deserve a look.",
        [user.shortName + " have kept " + plural(core.length, "player") + (core.length ? ", including " + list(core.slice(0, 3).map(p => p.name)) : "") + ". " + (opening !== undefined ? "Their auction spending room opens at " + money(opening) + ". " : "") + "The first decision is which part of that group needs an immediate starter.",
        first.name + " offers a " + role(first) + " in a department with " + plural(depth(first), "retained specialist") + ". " + priorLine(first) + " His base price is the entry point; it tells the club nothing about what a second bidder might demand."],
        "Two ways to spend the purse", [alt.name + " gives the club " + (alt.role === first.role ? "another option in that same role" : "an alternative first move at " + role(alt)) + ". " + priorLine(alt) + " At base price the pair would cost " + money(first.basePrice + alt.basePrice) + " between them.",
        "If the first target attracts a contest, every extra bid comes out of the money available for the second. Waiting keeps both routes open financially, but leaves " + user.shortName + " exposed to another club taking its preferred player first. These are choices available to the club before the sale."]);
    }
  }
  if (a.phase !== "completed" || !sales.length) return;
  const known = (id: string) => e.players[id].name;
  const battle = sales.map(s => ({ ...s, bids: (s.bids ?? []).slice().sort((a, b) => a.amount - b.amount) })).filter(s => new Set(s.bids.map(b => b.teamId)).size >= 2).sort((s, t) => t.bids.length - s.bids.length || t.price - s.price)[0];
  if (battle) {
    const p = e.players[battle.playerId], others = battle.bids.filter(b => b.teamId !== battle.teamId), rival = others.at(-1)!;
    const difference = battle.price - rival.amount;
    const bidders = Array.from(new Set(battle.bids.map(b => team(b.teamId))));
    publishMarket("battle", e.auctionDay, battle.teamId,
      [p.name + " and the bidding that took him to " + money(battle.price), team(rival.teamId) + " stayed in for " + p.name + ". " + team(battle.teamId) + " took him home", "Inside the contest for " + p.name],
      list(bidders) + " appear in the bid ledger. The player's final price came in at " + money(battle.price) + " against a base of " + money(p.basePrice) + ".",
      [(bidders.length > 2 ? "This was never just a contest between the last two clubs. " + list(bidders) + " all appear in the surviving ledger. " : difference > 0 && difference <= 50 ? money(difference) + " separated the winning price from the highest rival bid on record. For a player who started at " + money(p.basePrice) + ", the final step was a narrow one. " : "Start with the price the room first put on " + p.name + ", then follow it through to the sale. ") + "The lowest recorded bid was " + money(battle.bids[0].amount) + " from " + team(battle.bids[0].teamId) + ". By the time " + p.name + "'s sale was booked to " + team(battle.teamId) + ", the ledger contained " + plural(battle.bids.length, "bid") + " across " + plural(bidders.length, "club") + ".",
      "The highest recorded bid from another club came from " + team(rival.teamId) + " at " + money(rival.amount) + ". The sale went through at " + money(battle.price) + ". Those numbers show how far the contest went; they leave each club's private ceiling an open question."],
      "What the price bought", [priorLine(p) + " The successful bid gives " + team(battle.teamId) + " a " + role(p) + " who " + (p.nationality === "Indian" ? "can play without drawing on the overseas allowance." : "would occupy an overseas place whenever selected."),
      "For " + team(rival.teamId) + ", the money committed in the bidding remained available after the sale. The player did not. That is the real dividing line in this lot: one club moves on with spending room, the other with a specific option for its eleven."]);
  }
  const groups = Array.from(new Set(sales.map(s => e.players[s.playerId].role))).map(r => sales.filter(s => e.players[s.playerId].role === r)).filter(g => new Set(g.map(s => s.teamId)).size >= 3);
  const chain = groups.sort((g, h) => h.length - g.length)[0];
  if (chain) {
    const one = chain[0], two = chain.find(s => s.teamId !== one.teamId)!, three = chain.find(s => s.teamId !== one.teamId && s.teamId !== two.teamId && chain.indexOf(s) > chain.indexOf(two))!;
    if (three) publishMarket("domino", addDaysToDateKey(e.auctionDay, 1), undefined,
      ["Three purchases that redrew the " + role(e.players[one.playerId]) + " market", "After " + known(one.playerId) + " went, what was left?", team(three.teamId) + " took a different route through the same auction pool"],
      list([one, two, three].map(s => known(s.playerId))) + " went to three different clubs. The sale order explains how the alternatives narrowed.",
      [opening(one.playerId, [
        team(one.teamId) + " made the first move in this sequence, taking " + known(one.playerId) + " for " + money(one.price) + ". For the clubs still looking for that type of player, the question immediately changed. Matching that deal was no longer an option.",
        "Work backwards from " + team(three.teamId) + "'s purchase and the auction looks rather different. By the time they secured " + known(three.playerId) + ", two comparable players already had homes. The sequence began when " + team(one.teamId) + " paid " + money(one.price) + " for " + known(one.playerId) + ".",
        "A price list puts the most expensive signing first. The order of sale tells a more revealing story here. " + known(one.playerId) + " came off the board for " + money(one.price) + " at " + team(one.teamId) + ", while the other two clubs in this sequence still had their purchases ahead of them."]),
      team(two.teamId) + " subsequently secured " + known(two.playerId) + " at " + money(two.price) + ". " + priorLine(e.players[two.playerId]) + " The two prices give a comparison within the role even though the players brought different records to the sale."],
      "The choice facing the later buyer", [team(three.teamId) + " were the later buyer of " + known(three.playerId) + ", paying " + money(three.price) + ". By then neither " + known(one.playerId) + " nor " + known(two.playerId) + " could be bought at any price.",
      "Across those three lots the clubs spent " + money(one.price + two.price + three.price) + ". The order tells us which choices were still possible at each sale. It leaves room for a simpler explanation, too: each club may have secured the player it wanted from the outset."]);
  }
  const unsold = a.unsoldPlayerIds.filter(id => e.players[id] && !sales.some(s => s.playerId === id)).map(id => e.players[id]).sort((p, q) => rating(q) - rating(p))[0];
  if (unsold && rating(unsold) >= 78) {
    const peers = sales.filter(s => e.players[s.playerId].role === unsold.role);
    if (peers.length) publishMarket("unsold", addDaysToDateKey(e.auctionDay, 2), undefined,
      [unsold.name + " went unsold in a market that bought his role", "There were buyers for a " + role(unsold) + ". Why did " + unsold.name + " miss out?", "The name still on the board: " + unsold.name],
      "His base was " + money(unsold.basePrice) + ". Elsewhere, " + team(peers[0].teamId) + " found room for " + known(peers[0].playerId) + ".",
      [(peers.every(s => s.price < unsold.basePrice) ? "Every successful purchase in this role cost less than the opening bid for " + unsold.name + ". Price is a sensible place to begin the inquiry. " : peers.some(s => s.price > unsold.basePrice * 3) ? "Clubs were prepared to spend heavily on this role. At least one purchase cleared three times " + unsold.name + "'s base, yet his own name was still on the unsold list. " : "") + priorLine(unsold) + " When the auction closed, no club held his contract. Lack of activity across the whole role is one explanation the sale book rules out.",
      "There were " + plural(peers.length, "purchase") + " of players listed in that role. They included " + list(peers.slice(0, 3).map(s => known(s.playerId) + " to " + team(s.teamId) + " for " + money(s.price))) + ". That gives his unsold listing a more useful comparison than the headline price of the auction."],
      "The cost of a place", ["The cheapest successful purchase in this group was " + money(Math.min(...peers.map(s => s.price))) + ", against " + money(unsold.basePrice) + " just to open the bidding for " + unsold.name + ". Starting prices and final prices answer different questions, but they set the limits of the choice clubs had.",
      unsold.nationality === "Overseas" ? "There was a second cost beyond the purse. Selecting him would use one of four overseas places, forcing a comparison with overseas players in entirely different roles. It is a plausible constraint; the sale book records no individual club's reason for passing." : "As an Indian player he would have left every overseas place available. The unanswered question is where a club saw enough playing time to justify his price, given the other options it actually signed."]);
  }
  const buyback = sales.filter(s => prior(e.players[s.playerId], e.season)?.teamId === s.teamId).sort((s, t) => t.price - s.price)[0];
  if (buyback) {
    const p = e.players[buyback.playerId], old = prior(p, e.season)!, diff = buyback.price - old.price;
    const matched = p.iplHistory?.find(row => Number(row.season) === e.season && row.teamId === buyback.teamId)?.isRtm;
    const mechanism = matched ? team(buyback.teamId) + " exercised their right to match. They let the bidding establish the cost, then used the card to keep the player at " + money(buyback.price) + "." : "";
    publishMarket("return", addDaysToDateKey(e.auctionDay, 3), buyback.teamId,
      [team(buyback.teamId) + " bring " + p.name + " back " + (diff < 0 ? "for less" : diff > 0 ? "at a premium" : "on the same money"), "The long way back to " + team(buyback.teamId) + " for " + p.name, p.name + "'s shirt stays the same after a trip through the auction"],
      "His previous contract stood at " + money(old.price) + ". The return was settled at " + money(buyback.price) + " on the open market.",
      [opening(p.id, [
        priorLine(p) + " For the duration of the sale he was an option for every other franchise. By its end, his former club had secured the same player under a freshly priced contract.",
        "Put the two squad sheets side by side and " + p.name + " looks like a player who never moved. The accounts tell a different story. His contract went back into the pool before " + team(buyback.teamId) + " bought him at " + money(buyback.price) + ". " + priorLine(p),
        "There was no new dressing room waiting for " + p.name + " when his lot closed. What changed hands was the right to keep him, and " + team(buyback.teamId) + " had to secure that for a second time. " + priorLine(p)]),
      mechanism + (matched ? " " : "") + (diff < 0 ? "The saving comes to " + money(-diff) + ". That is money the club could allocate elsewhere while keeping a familiar option in the side." : "The cost of bringing him back " + (diff ? "rose by " + money(diff) : "matched his previous price") + ". Sending the contract through the auction offered no financial saving this time.")],
      "What stayed in the dressing room", ["As a " + role(p) + ", " + p.name + " returns to a group that already knows where he can fit. The club avoids having to fill his particular role with a newcomer even as the players around him change.",
      sales.some(s => s.teamId === buyback.teamId && s !== buyback) ? "The same auction brought " + list(sales.filter(s => s.teamId === buyback.teamId && s !== buyback).slice(0, 3).map(s => known(s.playerId) + " (" + money(s.price) + ")")) + " to " + team(buyback.teamId) + ". Read alongside those contracts, the buyback was one decision in a wider rebuild." : "He was the club's only recorded purchase in this sale. For this part of their rebuild, familiarity carried all the way through to the hammer."]);
  }
  const accelerated = new Set(a.sets.filter(set => /accelerat/i.test(set.id + " " + set.name)).flatMap(set => set.playerIds));
  const late = sales.filter(s => accelerated.has(s.playerId)).at(-1);
  if (late) {
    const p = e.players[late.playerId], other = sales.filter(s => s.teamId === late.teamId && s !== late);
    publishMarket("late", addDaysToDateKey(e.auctionDay, 4), late.teamId,
      [team(late.teamId) + " find " + p.name + " in the accelerated pool", p.name + " gets his opening late in the auction", "The late " + money(late.price) + " addition to " + team(late.teamId) + "'s squad"],
      "The accelerated list offered one more route into the squad for a " + role(p) + ". " + team(late.teamId) + " used it.",
      [(p.basePrice === late.price ? "The listed minimum was enough to secure " + p.name + "'s contract. " : "Even in the accelerated pool, the price of " + p.name + " went above the minimum: " + money(late.price) + " against a base of " + money(p.basePrice) + ". ") + team(late.teamId) + " still had business in the accelerated field. " + p.name + " secured a contract at " + money(late.price) + " after appearing in that pool.",
      priorLine(p) + " His final price " + (p.basePrice === late.price ? "matched his base" : "compares with a listed base of " + money(p.basePrice)) + ". The late purchase gave him the same opportunity to compete for a place as a player signed much earlier."],
      "How the last addition fits", [other.length ? "The rest of the club's work included " + list(other.slice(0, 3).map(s => known(s.playerId) + " at " + money(s.price))) + ". Against that spending, " + p.name + "'s contract rounds out the options available for selection." : "This was the only purchase credited to the club. An accelerated nomination produced the one addition they carried out of the room.",
      p.nationality === "Indian" ? "There is flexibility in a domestic purchase this late. The club can try him in the eleven without changing its overseas combination, which matters when an injury or a change of surface calls for a different balance." : "Using him in the XI will require an overseas place. His immediate competition therefore extends beyond the other players in his own role, an important qualification to any claim that the purchase guarantees him a start."]);
  }
}

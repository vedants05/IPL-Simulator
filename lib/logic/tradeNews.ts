import type { NewsArticle } from "../../components/news/NewsPage";
import { confirmationHeadline } from "./tradeConfirmationHeadlines";
import type { Player, Team, TradeRecord } from "../types";
import { addNewsDays } from "./newsArticlePolicy";
import { allRounderTradeClass, getTradeOverseasLimit, getTradeSalaryBand } from "./tradeEngine";
import { getTradeablePlayers } from "./tradeAvailability";
import { getTopSevenBattingPositions } from "./playerBattingPositions";

const outlets = ["cricinfo", "cricbuzz", "newsletter"] as const;
const authors = ["Cricinfo", "Cricbuzz", "IPL Daily"];
export const tradeStages = {
  marquee: ["rumour", "suitors", "advanced", "completed"],
  major: ["rumour", "advanced", "completed"],
  routine: ["completed"],
} as const;
type Stage = typeof tradeStages.marquee[number] | "speculation" | "collapsed";
const tags: Record<Stage, string> = {
  rumour: "Trade rumour", suitors: "Trade interest", advanced: "Advanced talks",
  completed: "Trade confirmed", speculation: "Trade speculation", collapsed: "Trade talks ended",
};
const rating = (p: Player) => Math.max(p.currentBatting ?? 0, p.currentBowling ?? 0);
const tierOf = (value: number) => value >= 90 ? "marquee" : value >= 87 ? "major" : "routine";

function contribution(player: Player): string {
  const slots = getTopSevenBattingPositions(player);
  const batting = slots.includes(1) || slots.includes(2) ? "opening batting"
    : slots.includes(3) ? "top-order batting" : slots.length ? "middle-order batting" : "specialist batting";
  switch (player.role) {
    case "Pace Bowler": return player.bowlingStyle ? `${player.bowlingStyle.toLowerCase()} overs` : "pace overs";
    case "Spin Bowler": return player.bowlingStyle ? `${player.bowlingStyle.toLowerCase()} overs` : "spin overs";
    case "WK-Batsman": return `wicketkeeping and ${batting}`;
    case "All-Rounder": {
      const profile = allRounderTradeClass(player);
      return profile === "batting" ? `${batting} with another bowling option`
        : profile === "bowling" ? "bowling depth with lower-order batting cover"
          : "an all-round option in both innings";
    }
    default: return `${batting} cover`;
  }
}

export function renderTradeStory(trade: TradeRecord, players: Record<string, Player>, teams: Record<string, Team>, stage: Stage, variant: number, alternatives: string[] = [], usedHeadlines = new Set<string>()): NewsArticle[] {
  const outgoing = trade.outgoingPlayerIds.map(id => players[id]);
  const incoming = trade.incomingPlayerIds.map(id => players[id]);
  if (!outgoing.length || !incoming.length || [...outgoing, ...incoming].some(player => !player)) return [];
  const target = incoming.reduce((best, player) => rating(player) > rating(best) ? player : best);
  const tier = tierOf(rating(target));
  const version = tier === "routine" ? 0 : variant;
  const from = teams[trade.fromTeamId]?.name ?? trade.fromTeamId;
  const to = teams[trade.toTeamId]?.name ?? trade.toTeamId;
  const names = (group: Player[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(group.map(player => player.name));
  const completed = stage === "completed";
  const arrivals = names(incoming);
  const departures = names(outgoing);
  const exchange = completed
    ? `${from} receive ${names(incoming)}, while ${to} receive ${names(outgoing)}.`
    : `The proposed exchange would send ${names(incoming)} to ${from} and ${names(outgoing)} to ${to}.`;
  const tradeOff = (club: string, received: Player[], sent: Player[]) =>
    `${club} ${completed ? "gain" : "would gain"} ${received.map(contribution).join(" and ")} in exchange for ${sent.map(contribution).join(" and ")}.`;
  const roleHeadline = `${incoming[0].role.toLowerCase()} for ${outgoing[0].role.toLowerCase()}`;
  const stageLead: Record<Stage, string> = {
    rumour: `${target.name} has emerged as a possible trade target.`,
    suitors: `${from} are weighing up a move for ${target.name}.`,
    advanced: `${from} and ${to} have narrowed talks to a package involving ${target.name}. The exchange is still subject to final checks.`,
    completed: `${from} and ${to} have completed their exchange.`,
    speculation: `${target.name} is a player to watch as ${from} consider their squad balance. The exchange is a possible fit based on the two squads, with no talks reported.`,
    collapsed: `Talks over ${target.name} ended with the proposed exchange unsigned.`,
  };
  const status = tags[stage];
  const detail = trade.explanation?.replace(/^AI trade: /, "").replace(/[.!?]+$/, "");
  const lead = stageLead[stage];
  const preview = `${target.name} ${completed ? "joins" : stage === "collapsed" ? "stays with the current club after talks with" : "is linked with"} ${from}. The ${completed ? "deal" : "discussion"} turns on ${contribution(target)} and what ${to} ${completed ? "get" : "could get"} in return.`;
  const next: Record<Stage, string> = {
    rumour: "A firmer signal would be a named return package or another club making a move of its own. Until then, the two squads offer a guide to what a workable exchange might look like.",
    suitors: "A serious bidder has to cover the departing player's duties as well as find a place for the newcomer. The return package will help distinguish a club with room to deal from one that simply has a vacancy.",
    advanced: "The next step is final approval. The package still has to pass the game's roster and salary checks, and a change to either squad can affect whether it goes through.",
    completed: "The first team sheets will show where the arrivals fit. The biggest selection question for each club is how it covers the duties it gave up while making room for the new signing.",
    speculation: "The fit is worth watching while the window is open. A named proposal from either club would be the first sign that this scenario has moved beyond market analysis.",
    collapsed: "Both sides can revisit their squad needs with a different partner while the window remains open. The proposed package gives an indication of the roles they could look for elsewhere.",
  };
  return outlets.map((brand, index) => {
    const headlines = [
      [`${status} · What ${roleHeadline} means for both XIs`, `${status} · Where ${names(incoming)} ${completed ? "fit" : "could fit"} at ${from}`, `${status} · The role ${to} ${completed ? "gain" : "could gain"} in the ${target.name} exchange`],
      [`${status} · ${target.name} and the ${from}–${to} package`, `${status} · ${names(outgoing)} ${completed ? "head" : "could head"} to ${to}`, `${status} · ${from} ${completed ? "land" : "eye"} ${names(incoming)}`],
      [`${status} · ${target.name} and the trade-off facing both clubs`, `${status} · How would ${from} cover the departing roles?`, `${status} · What does this deal give ${to}?`],
    ];
    const buyer = tradeOff(from, incoming, outgoing);
    const seller = tradeOff(to, outgoing, incoming);
    const angles = [
      [buyer + " " + seller, buyer + " The next selection decision is how to cover the departing players' duties.", seller + " The knock-on effect comes when the captain picks the balance of the XI."],
      [exchange, `The return for ${to} ${completed ? "is" : "would be"} ${names(outgoing)}. ${seller}`, `The package sends ${names(incoming)} toward ${from}. ${buyer}`],
      [`The question for both sets of supporters is where the newcomers fit. ${buyer} ${seller}`, `For ${from} supporters, the question is how the side covers the roles it gives up. ${buyer}`, `For ${to} supporters, the appeal depends on how often the newcomers get into the side. ${seller}`],
    ];
    const stageHeadline: Record<Stage, string> = {
      rumour: `${from} weigh move for ${target.name}`,
      suitors: `The market for ${target.name} takes shape`,
      advanced: `${from} close in on ${target.name} exchange`,
      completed: `${from} sign ${target.name} in deal with ${to}`,
      speculation: `Could ${target.name} solve a squad need for ${from}?`,
      collapsed: `${from} talks for ${target.name} end without a deal`,
    };
    const packageSection = { heading: completed ? "The confirmed exchange" : "The package in play", text: exchange, kind: "package" as const };
    const analysis = { heading: ["How the XIs change", "Why the deal makes sense", "The selection debate"][index], text: index === 1 && version === 0 ? `${buyer} ${seller}` : angles[index][version] };
    const sections: NonNullable<NewsArticle["sections"]> = [
      ...(completed ? [packageSection] : []),
      { heading: ["The situation", "The latest", "Why it matters"][index], text: detail ? `${lead} ${detail}.` : lead },
      ...(completed ? [analysis] : index === 1 ? [packageSection, analysis] : [analysis, packageSection]),
      ...(alternatives.length ? [{ heading: "Other clubs to watch", text: alternatives.join("\n\n") }] : []),
      { heading: completed ? "What to watch next season" : "What happens next", text: next[stage], kind: "watch" },
    ];
    const title = completed ? confirmationHeadline({
      from: teams[trade.fromTeamId]?.shortName || from, to: teams[trade.toTeamId]?.shortName || to,
      incoming, outgoing, arrivals, departures,
    }, index, headlineHash(`${trade.id}:${index}:${variant}`), usedHeadlines)
      : index === 1 && version === 0 ? stageHeadline[stage] : headlines[index][version].replace(`${status} · `, "");
    if (completed) usedHeadlines.add(title);
    return {
      id: `trade:${trade.id}:${stage}:${brand}`,
      title,
      subheading: preview,
      content: sections.map(section => section.text).join("\n\n"),
      sections,
      category: "transfers_auctions", tag: status,
      timestamp: trade.date, publishedAt: trade.date, expiresAt: completed ? undefined : addNewsDays(trade.date, 14),
      teamId: trade.fromTeamId, playerId: target.id, author: authors[index], readTime: tier === "routine" ? "1 min read" : "2 min read", brand,
      priority: tier === "marquee" ? 68 : tier === "major" ? 53 : 30,
    };
  });
}

function headlineHash(id: string) {
  let hash = 2166136261;
  for (const character of id) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return hash >>> 0;
}

const variantFor = (id: string) => headlineHash(id) % 3;

export function buildTradeNews(records: readonly TradeRecord[], players: Record<string, Player>, teams: Record<string, Team>): NewsArticle[] {
  const usedHeadlines = new Set<string>();
  return records.filter(trade => trade.source !== "opening" && trade.date >= `${trade.season}-01-01`)
    .flatMap(trade => renderTradeStory(trade, players, teams, "completed", variantFor(trade.id), [], usedHeadlines));
}

export function buildNegotiationNews(
  negotiations: readonly { offer: TradeRecord; closesOn: string; status: string; resolvedOn?: string }[],
  players: Record<string, Player>,
  teams: Record<string, Team>,
  day: string,
): NewsArticle[] {
  return negotiations.flatMap(({ offer, closesOn, status, resolvedOn }) => {
    const target = offer.incomingPlayerIds.map(id => players[id]).filter(Boolean).sort((a, b) => rating(b) - rating(a))[0];
    if (!target) return [];
    const tier = tierOf(rating(target));
    const stages = tier === "routine" ? ["rumour"] as const : tradeStages[tier].filter(stage => stage !== "completed");
    const leadDays = Math.max(1, Math.round((Date.parse(closesOn) - Date.parse(offer.date)) / 86_400_000));
    const stories: NewsArticle[] = stages.flatMap((stage, index) => {
      const offset = index === 0 ? 0 : Math.max(1, Math.floor(leadDays * (stage === "advanced" ? 0.85 : 0.45)));
      if (stage === "suitors" && leadDays < 3) return [];
      const date = addNewsDays(offer.date, offset);
      if (date >= closesOn) return [];
      if (date > day || (resolvedOn && date >= resolvedOn)) return [];
      const seller = teams[offer.toTeamId];
      const alternatives = seller && target.currentTeamId === seller.id && (stage === "suitors" || (stage === "rumour" && rating(target) < 90))
        ? findSpeculativeReturns(target, seller, teams, players, offer.season, new Set([offer.fromTeamId]))
          .slice(0, 2).map(({ club, offered }) => `${club.name} could offer ${offered.name} and acquire ${contribution(target)} in return. That pairing is a possible fit based on squad balance.`)
        : [];
      return renderTradeStory({ ...offer, date }, players, teams, stage, variantFor(`${offer.id}:${stage}`), alternatives)
        .map(article => ({ ...article, expiresAt: addNewsDays(resolvedOn ?? closesOn, 14) }));
    });
    if (status === "collapsed" && resolvedOn && resolvedOn <= day) {
      stories.push(...renderTradeStory({ ...offer, date: resolvedOn, explanation: undefined }, players, teams, "collapsed", variantFor(offer.id)));
    }
    return stories;
  });
}

function findSpeculativeReturns(target: Player, seller: Team, teams: Record<string, Team>, players: Record<string, Player>, season: number, excludedClubs: Set<string>, excludedPlayers = new Set<string>()) {
  const overseas = (club: Team) => club.squad.filter(id => players[id]?.nationality === "Overseas").length;
  const overseasDelta = (incoming: Player, outgoing: Player) => Number(incoming.nationality === "Overseas") - Number(outgoing.nationality === "Overseas");
  const candidates = Object.values(teams).filter(club => club.id !== seller.id && !excludedClubs.has(club.id)).flatMap(club => club.squad.flatMap(id => {
      const offered = players[id];
      if (!offered || excludedPlayers.has(id) || id === club.captainContinuityId
        || offered.age >= 37 || Math.abs(rating(offered) - rating(target)) > 2
        || (offered.iplHistory?.filter(row => row.teamId === club.id).length ?? 0) > 10) return [];
      if (overseas(club) + overseasDelta(target, offered) > getTradeOverseasLimit(club, players)
        || overseas(seller) + overseasDelta(offered, target) > getTradeOverseasLimit(seller, players)) return [];
      const cost = getTradeSalaryBand(target, season).demand - getTradeSalaryBand(offered, season).demand;
      if (cost > club.remainingPurse || -cost > seller.remainingPurse) return [];
      const count = (team: Team, player: Player) => team.squad.filter(pid => players[pid]?.role === player.role).length;
      const fit = count(club, offered) - count(club, target) + count(seller, target) - count(seller, offered);
      return fit > 0 ? [{ club, offered, fit }] : [];
  })).sort((a, b) => b.fit - a.fit);
  return candidates.filter((candidate, index) => candidates.findIndex(other => other.club.id === candidate.club.id) === index);
}

export function buildTradeSpeculation(players: Record<string, Player>, teams: Record<string, Team>, season: number, day: string, records: readonly TradeRecord[], seasonStats: Record<number, Record<string, unknown>> = {}, protectedIds: readonly string[] = []): NewsArticle[] {
  const traded = new Set([...protectedIds, ...records.flatMap(trade => [...trade.incomingPlayerIds, ...trade.outgoingPlayerIds])]);
  const market = { players, teams, season, excludedIds: traded, seasonStats };
  const block = getTradeablePlayers(market);
  const watchlist = getTradeablePlayers({ ...market, nearest: true }).filter(row => (row.proximity ?? 0) >= 0.4);
  const listedIds = new Set(block.map(row => row.playerId));
  const candidates = [...block, ...watchlist.filter(row => !listedIds.has(row.playerId))].filter(row => row.rating >= 87);
  const offset = Math.floor(Date.parse(day) / 604_800_000) % Math.max(1, candidates.length);
  for (const entry of [...candidates.slice(offset), ...candidates.slice(0, offset)]) {
    const target = players[entry.playerId];
    const seller = teams[entry.teamId];
    if (!target || !seller) continue;
    const candidate = findSpeculativeReturns(target, seller, teams, players, season, new Set(), traded)[0];
    if (!candidate) continue;
    const { club, offered } = candidate;
    const spare = rating(target) - rating(offered) === 2
      ? club.squad.map(id => players[id]).find(player =>
        player && player.id !== offered.id && !traded.has(player.id)
        && player.id !== club.captainContinuityId && player.id !== club.viceCaptainContinuityId
        && player.age < 30 && player.nationality === "Indian" && rating(player) >= 75 && rating(player) <= 80
        && club.squad.length > 18 && seller.squad.length < 25
        && club.squad.filter(id => players[id]?.role === player.role).length >= 4
        && seller.squad.filter(id => players[id]?.role === player.role).length <= 2
        && (player.iplHistory?.filter(row => row.teamId === club.id).length ?? 0) <= 10
        && getTradeSalaryBand(offered, season).demand + getTradeSalaryBand(player, season).demand
          <= seller.remainingPurse + getTradeSalaryBand(target, season).demand)
      : undefined;
    const id = `market:${season}:${day}:${target.id}:${candidate.offered.id}`;
    return renderTradeStory({
      id, season, date: day, fromTeamId: candidate.club.id, toTeamId: seller.id,
      incomingPlayerIds: [target.id], outgoingPlayerIds: spare ? [offered.id, spare.id] : [offered.id], salaries: {}, explanation: entry.reason,
    }, players, teams, "speculation", variantFor(id));
  }
  // A quiet market can still produce a watchlist without inventing an offer.
  const stars = Object.values(teams).flatMap(club => club.squad.flatMap(id => {
    const player = players[id];
    return player && rating(player) >= 87 && !traded.has(id) ? [{ club, player }] : [];
  })).sort((a, b) => rating(b.player) - rating(a.player) || a.player.id.localeCompare(b.player.id));
  const pick = stars[Math.floor(Date.parse(day) / 604_800_000) % Math.max(1, stars.length)];
  if (!pick) return [];
  const { club, player } = pick;
  const others = club.squad.map(id => players[id]).filter(member => member && member.id !== player.id && member.role === player.role);
  const titles = [
    `Could anyone put together a deal for ${player.name}?`,
    `${player.name} on the trade watch as ${club.shortName} weigh their squad`,
    `What would it take for ${club.shortName} to move ${player.name}?`,
  ];
  const subheading = `A look at whether a move for the ${club.name} star could make sense. No offer or talks have been reported.`;
  const sections = [
    { text: `${player.name} would attract attention as ${contribution(player)} if ${club.name} ever considered an exchange. For now, this is market speculation. There is no indication that the club has put him on the trade block.` },
    { heading: "What a deal would need", text: others.length
      ? `${club.shortName} have ${others.length} other squad ${others.length === 1 ? "member" : "members"} in his listed role. Any proposal would still need to account for the quality they would lose and give them a reason to change their preferred side.`
      : `Moving ${player.name} would leave ${club.shortName} without another player in his listed role. A credible return would need to cover that gap or give the club enough value elsewhere to change its approach.` },
  ];
  return outlets.map((brand, index) => ({
    id: `trade:watch:${season}:${day}:${player.id}:${brand}`,
    title: titles[index], subheading, content: sections.map(section => section.text).join("\n\n"), sections,
    category: "transfers_auctions", tag: tags.speculation, timestamp: day, publishedAt: day,
    expiresAt: addNewsDays(day, 14), teamId: club.id, playerId: player.id, author: authors[index],
    readTime: "1 min read", brand, priority: 53,
  }));
}

import type { NewsArticle } from "../../components/news/NewsPage";
import type { Player } from "../types";
import { formatDisplayDate } from "./displayDate";
import { isIplAuctionWithdrawn, type AvailabilityPeriod } from "./matchAvailability";
import { addNewsDays } from "./newsArticlePolicy";

export function buildAvailabilityNews(
  periods: readonly AvailabilityPeriod[],
  players: Record<string, Player>,
  season: number,
  retentionDate: string,
): NewsArticle[] {
  return periods.flatMap(period => {
    const player = players[period.playerId];
    if (!player || period.season !== season || period.status !== "confirmed") return [];
    const name = player.name;
    const full = isIplAuctionWithdrawn(player.id, season, periods);
    const scope = full ? `the entire ${season} IPL season` : `part of the ${season} IPL season`;
    const headlines = {
      "Banned until 2028 auction": `${name} banned until the 2028 IPL auction`,
      "Preparing for international commitments": full ? `${name} to skip IPL ${season} for international preparation` : `${name} to miss part of IPL ${season} for international preparation`,
      "National board release withheld": `${name} unavailable for IPL ${season} after board withholds release`,
      "International duty": `International duty to sideline ${name} during IPL ${season}`,
      "Rehabilitation": `${name} to miss ${scope} while rebuilding fitness`,
      "Workload management and rest": `${name} to sit out ${scope} to manage workload`,
      "Personal reasons": `${name} to miss ${scope} for personal reasons`,
    };
    const window = full ? `${name} will miss the entire IPL campaign.`
      : period.startsOn && period.endsOn
        ? `The confirmed absence runs from ${formatDisplayDate(period.startsOn)} to ${formatDisplayDate(period.endsOn)}.`
        : period.endsOn ? `The absence runs from the season opener through ${formatDisplayDate(period.endsOn)}.`
          : `The absence begins on ${formatDisplayDate(period.startsOn)}. A return date is pending.`;
    const headline = headlines[period.reason as keyof typeof headlines];
    const context = period.reason === "Personal reasons" || period.reason === "Reason undisclosed"
      ? "" : period.detail ?? "";
    const publishedAt = period.reason === "International duty" ? period.startsOn ?? retentionDate : retentionDate;
    const banned = period.reason === "Banned until 2028 auction";
    return [{
      id: `news:availability:${period.id}`,
      title: headline ?? `${name} ruled out of ${scope}`,
      subheading: window,
      content: [window, context, banned ? `${name} is eligible to enter the 2028 auction.` : full
        ? `The withdrawal takes ${name} out of the auction pool for this season.`
        : `The absence applies to fixtures within that window.`].filter(Boolean).join("\n\n"),
      category: "player_news",
      tag: full && !banned ? "IPL Withdrawal" : "Player Availability",
      timestamp: publishedAt,
      publishedAt,
      expiresAt: addNewsDays(publishedAt, 30),
      playerId: player.id,
      author: "IPL News Desk",
      readTime: "1 min read",
    }];
  });
}

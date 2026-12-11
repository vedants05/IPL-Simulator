import type { NewsArticle } from "../../components/news/NewsPage";
import type { IplRetirement, Player } from "../types";
import { addNewsDays } from "./newsArticlePolicy";

const reasons: Record<IplRetirement["reason"], string> = {
  "international-focus": "The decision gives them more room to focus on their international commitments.",
  workload: "They are easing their playing schedule to manage their workload across the year.",
  personal: "They have stepped away from the IPL for personal reasons.",
};

export function buildIplRetirementNews(
  players: Record<string, Player>,
  teamName: (id: string) => string | undefined,
  currentDate: string,
): NewsArticle[] {
  return Object.values(players).flatMap((player) => {
    const retirement = player.iplRetirement;
    if (!player.isIplRetired || !retirement || retirement.announcedOn > currentDate) return [];
    const formerClub = retirement.formerTeamId && teamName(retirement.formerTeamId);
    const reason = reasons[retirement.reason];
    return [{
      id: `ipl-retirement:${player.id}:${retirement.announcedOn}`,
      title: `${player.name} retires from the IPL`,
      subheading: reason,
      content: `${player.name} has stepped away from the IPL${formerClub ? `, leaving ${formerClub} without the option to retain them` : ""}. ${reason} They remain eligible for selection outside the IPL.`,
      category: "player_news",
      tag: "IPL Retirement",
      publishedAt: retirement.announcedOn,
      timestamp: retirement.announcedOn,
      expiresAt: addNewsDays(retirement.announcedOn, 30),
      playerId: player.id,
      teamId: retirement.formerTeamId,
      associatedEntityIds: { playerId: player.id, teamId: retirement.formerTeamId },
      author: "IPL Desk",
      readTime: "1 min read",
    }];
  });
}

import type { PublishedSocialPost } from "./socialPublication";

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function formatSocialTimestamp(
  publishedAt: string,
  gameDate: string,
  platform: PublishedSocialPost["platform"],
): string {
  const day = publishedAt.slice(0, 10);
  const today = gameDate.slice(0, 10);
  const date = new Date(day);
  if (!Number.isFinite(date.getTime())) return publishedAt;

  if (day === today) {
    if (publishedAt.includes("T") && gameDate.includes("T")) {
      const minutes = Math.floor((Date.parse(gameDate) - Date.parse(publishedAt)) / 60_000);
      if (minutes >= 60) return `${Math.floor(minutes / 60)}h`;
      if (minutes > 0) return `${minutes}m`;
      if (minutes === 0) return "Just now";
    }
    return "Today";
  }

  if (day.slice(0, 4) !== today.slice(0, 4)) {
    return `${shortDate.format(date)}, ${date.getUTCFullYear()}`;
  }

  const daysAgo = (Date.parse(today) - date.getTime()) / 86_400_000;
  if (platform === "reddit" && daysAgo >= 1 && daysAgo <= 7) {
    return daysAgo === 1 ? "1 day ago" : `${daysAgo} days ago`;
  }
  return shortDate.format(date);
}

import type { ClubFigureTier } from "@/lib/data/clubFigures";

export function hallOfFameStanding(score: number): string {
  if (score >= 90) return "All-Time IPL Great";
  if (score >= 80) return "Era-Defining Career";
  if (score >= 65) return "Hall of Fame Calibre";
  if (score >= 55) return "Hall of Fame Conversation";
  if (score >= 40) return "Notable IPL Career";
  if (score >= 25) return "Established IPL Contributor";
  if (score >= 10) return "Building an IPL Record";
  return "Limited IPL Footprint";
}

export function clubLegacyStanding(points: number, tier: ClubFigureTier | null, current: boolean, returned: boolean, noAppearances: boolean): string {
  if (!current) {
    if (tier === "legend") return points >= 300 ? "Defined an Era at the Club" : "Remembered as a Club Legend";
    if (tier === "icon") return points >= 160 ? "Helped Shape the Club" : "Remembered as a Club Icon";
    if (tier === "hero") return points >= 90 ? "A Celebrated Club Hero" : "Remembered as a Club Hero";
    if (noAppearances && points === 0) return "Signed, No Appearances";
    return points >= 20 ? "Made a Contribution" : "Former Squad Member";
  }
  if (tier === "legend") return points >= 300 ? "Defining Club Legend" : "Club Legend";
  if (tier === "icon") return points >= 160 ? "Cornerstone of the Club" : "Club Icon";
  if (tier === "hero") return points >= 90 ? "Standout Club Hero" : "Club Hero";
  return points >= 20 ? "Building a Place at the Club" : returned ? "Back at the Club" : "New to the Club's Story";
}


import type { ClubFigureTier } from "@/lib/data/clubFigures";
import { HISTORICAL_LEAGUE_HISTORY, type LeagueHistorySeason } from "@/lib/data/leagueHistory";
import { canonicalClubTeamId } from "@/lib/logic/clubFigureProgression";
import type { Player } from "@/lib/types";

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

export function clubLegacyStanding(
  points: number,
  tier: ClubFigureTier | null,
  player: Pick<Player, "currentTeamId" | "iplHistory" | "iplStats">,
  teamId: string,
  currentSeason: number,
  leagueHistory: readonly LeagueHistorySeason[],
  currentClubStats?: Pick<Player["iplStats"], "matches" | "runs" | "wickets">,
): string {
  const clubId = canonicalClubTeamId(teamId);
  const current = player.currentTeamId !== null && canonicalClubTeamId(player.currentTeamId) === clubId;
  const history = [...player.iplHistory].filter(entry => entry.teamId !== "UNSOLD" && Number(entry.season) <= currentSeason)
    .sort((a, b) => Number(b.season) - Number(a.season));
  const clubHistory = history.filter(entry => canonicalClubTeamId(entry.teamId) === clubId);
  const otherClubIndex = history.findIndex(entry => canonicalClubTeamId(entry.teamId) !== clubId);
  const returned = current && otherClubIndex >= 0 && history.slice(otherClubIndex + 1)
    .some(entry => canonicalClubTeamId(entry.teamId) === clubId);
  const seasons = new Set(clubHistory.map(entry => Number(entry.season)));
  const titleEligibleSeasons = new Set(clubHistory.filter(entry => entry.seasonStats?.matches !== 0).map(entry => Number(entry.season)));
  const champions = new Map([...HISTORICAL_LEAGUE_HISTORY, ...leagueHistory].map(edition =>
    [edition.season, canonicalClubTeamId(edition.championTeamId)] as const));
  const titleWinner = Array.from(titleEligibleSeasons).some(season => champions.get(season) === clubId);
  const recordedStats = new Map<number, Pick<Player["iplStats"], "matches" | "runs" | "wickets">>();
  for (const entry of clubHistory) {
    const year = Number(entry.season);
    if (entry.seasonStats && (recordedStats.get(year)?.matches ?? -1) < entry.seasonStats.matches) {
      recordedStats.set(year, entry.seasonStats);
    }
  }
  if (currentClubStats) {
    recordedStats.set(currentSeason, currentClubStats);
  }
  const clubTotals = Array.from(recordedStats.values()).reduce((sum, stats) => ({
    matches: sum.matches + stats.matches, runs: sum.runs + stats.runs, wickets: sum.wickets + stats.wickets,
  }), { matches: 0, runs: 0, wickets: 0 });
  // Imported careers may only have aggregate IPL stats. Attribute those only
  // when a recorded club history exists and every stint belongs to this club.
  if (clubHistory.length && history.length === clubHistory.length && (!player.currentTeamId || current)) {
    clubTotals.matches = Math.max(clubTotals.matches, player.iplStats.matches);
    clubTotals.runs = Math.max(clubTotals.runs, player.iplStats.runs);
    clubTotals.wickets = Math.max(clubTotals.wickets, player.iplStats.wickets);
  }
  const noAppearances = !clubTotals.matches && clubHistory.length > 0
    && clubHistory.every(entry => entry.seasonStats?.matches === 0);
  const established = clubTotals.matches >= 12 || clubTotals.runs >= 250 || clubTotals.wickets >= 12;
  if (!current) {
    if (tier === "legend") return points >= 300 ? "Defined an Era at the Club" : "Remembered as a Club Legend";
    if (tier === "icon") return points >= 160 ? "Helped Shape the Club" : "Remembered as a Club Icon";
    if (tier === "hero") return points >= 90 ? "A Celebrated Club Hero" : "Remembered as a Club Hero";
    if (titleWinner) return "Title Winner with the Club";
    if (established) return "Established Club Contributor";
    if (noAppearances && points === 0) return "Signed, No Appearances";
    return points >= 20 || clubTotals.matches > 0 ? "Made a Contribution" : "Former Squad Member";
  }
  if (tier === "legend") return points >= 300 ? "Defining Club Legend" : "Club Legend";
  if (tier === "icon") return points >= 160 ? "Cornerstone of the Club" : "Club Icon";
  if (tier === "hero") return points >= 90 ? "Standout Club Hero" : "Club Hero";
  if (titleWinner) return "Title Winner with the Club";
  if (established) return "Established Club Contributor";
  if (seasons.size >= 3) return noAppearances ? "Long-Serving Squad Member" : "Established at the Club";
  if (returned && points < 20) return "Back at the Club";
  return points >= 20 || clubTotals.matches > 0 || Array.from(seasons).some(season => season < currentSeason)
    ? "Building a Place at the Club" : "New to the Club's Story";
}


import type { Player } from "../types";

// Provisional price before a player enters a career. Market registration below
// uses public evidence from that career, never hidden current or potential skill.
export function calculateBasePrice(isCapped: boolean, _nationality: string, _rating: number, reputation: number) {
  if (!isCapped) return 30;
  return reputation >= 8 ? 200 : reputation >= 6 ? 100 : 75;
}

function fraction(value: number) {
  return Math.max(0, Math.min(1, value));
}

// Registration uses the same thresholds across careers and seasons. The IPL
// shortlists guide the spread of bands, never an individual player's price.
export function registrationPrice(p: Player, season: number, unsold = false) {
  const last = p.iplHistory?.find(h => Number(h.season) === season - 1 && h.teamId !== "UNSOLD");
  const stats = last?.seasonStats;
  const iplMatches = p.iplStats?.matches ?? 0;
  const internationalMatches = p.t20iStats?.matches ?? 0;
  const t20Matches = Math.max(p.careerStats?.batting?.matches ?? 0, p.careerStats?.bowling?.matches ?? 0);
  const overseas = p.nationality === "Overseas";
  const standing = fraction(((p.reputation ?? 5) - 4) / 5);
  const salary = fraction((last?.price ?? 0) / 900);
  const exposure = fraction(iplMatches / 45);

  // Missing stats are neutral. A known season spent on the bench matters.
  const form = stats ? fraction(Math.max((stats.runs ?? 0) / 400, (stats.wickets ?? 0) / 18))
    * fraction(stats.matches / 8) : 0;
  const recent = stats ? .12 * (fraction(stats.matches / 12) - .5) + .14 * form : 0;
  // Blank historical seasons also use "UNSOLD". Only count actual auction misses.
  const misses = Math.max(unsold ? 1 : 0, last ? 0 : p.careerState?.unsoldAuctionStreak ?? 0);
  const caution = misses ? .24 + .12 * Math.min(2, misses - 1) : 0;
  const ageDiscount = .12 * fraction((p.age - 33) / 6);

  const evidence = (overseas ? .11 : -.16) + .55 * standing
    + .14 * exposure + .20 * fraction(internationalMatches / 50)
    + .06 * fraction(t20Matches / 150) + .27 * salary - ageDiscount;
  // Elite veterans can rely on their track record. Limit the carry-over
  // so even a big name responds to going unsold in a previous auction.
  const trackRecord = fraction((standing - .6) / .4) * fraction(Math.max(iplMatches / 40, internationalMatches / 50));
  const score = Math.round(100 * (Math.min(.8, Math.max(trackRecord, evidence)) + recent - caution));

  if (!p.isCapped) return score >= 38 ? 50 : score >= 17 ? 40 : 30;
  if (score >= 63) return 200;
  if (score >= 56) return 150;
  if (score >= 54) return 125;
  return score >= 38 ? 100 : 75;
}

export function registerAuctionPlayers(
  players: Record<string, Player>, season: number, unsold = new Set<string>(),
): Record<string, Player> {
  return Object.fromEntries(Object.entries(players).map(([id,p]) => [id,
    p.registrationSeason === season ? p : {
      ...p, registrationSeason: season, basePrice: registrationPrice(p, season, unsold.has(id)),
    },
  ]));
}

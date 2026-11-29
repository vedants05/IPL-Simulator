import type { Player, Team } from "../types";
import { mergePlayerIplHistory } from "./playerHistory";

export interface TradeAvailability {
  playerId: string;
  teamId: string;
  kind: "club" | "player";
  reason: string;
  rating: number;
  proximity?: number;
  motive?: "captaincy" | "other";
}

// Stable for a player/club/season: revisiting the hub must not reroll requests.
export function seasonalTradeRoll(key: string): number {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) / 4294967296;
}

export function getTradeablePlayers({ players, teams, season, excludedIds = new Set<string>(), nearest = false, seasonStats = {} }: {
  players: Record<string, Player>;
  teams: Record<string, Team>;
  season: number;
  excludedIds?: ReadonlySet<string>;
  /** Return a watchlist only; this does not change trade availability. */
  nearest?: boolean;
  seasonStats?: Record<number, Record<string, unknown>>;
}): TradeAvailability[] {
  const candidates: TradeAvailability[] = [];
  for (const team of Object.values(teams)) {
    const squad = team.squad.map(id => players[id]).filter((p): p is Player => Boolean(p));
    const ratings = squad.map(p => Math.max(p.currentBatting, p.currentBowling)).sort((a, b) => b - a);
    const threshold = Math.max(75, (ratings[0] ?? 80) - 10);
    for (const player of squad) {
      const rating = Math.max(player.currentBatting, player.currentBowling);
      if (rating < threshold || excludedIds.has(player.id) || (player.lastTradedSeason ?? 0) >= season - 1) continue;
      const history = mergePlayerIplHistory([], player.iplHistory).filter(h => Number(h.season) <= season)
        .map(h => {
          const raw = seasonStats[Number(h.season)]?.[player.id] as Partial<NonNullable<typeof h.seasonStats>> | undefined;
          if (!raw || typeof raw.matches !== "number" || raw.matches <= 0) return h;
          return { ...h, seasonStats: { matches: raw.matches, runs: raw.runs ?? 0, balls: raw.balls ?? 0, wickets: raw.wickets ?? 0, runsConceded: raw.runsConceded ?? 0, oversBowled: raw.oversBowled ?? 0 } };
        })
        .sort((a, b) => Number(b.season) - Number(a.season));
      // Only the uninterrupted current stint counts; returning players start afresh.
      const stint = [] as typeof history;
      for (const entry of history) {
        if (entry.teamId !== team.id || (stint.length && Number(stint.at(-1)!.season) - Number(entry.season) !== 1)) break;
        stint.push(entry);
      }
      if (!stint.length || Number(stint[0].season) < season - 1) continue;
      const assessmentStint = Number(stint[0].season) === season && (stint[0].seasonStats?.matches ?? 0) < 10 ? stint.slice(1) : stint;
      const played = assessmentStint.filter(h => (h.seasonStats?.matches ?? 0) >= 10);
      const established = played.length >= 2 && played[0] === assessmentStint[0] && played[1] === assessmentStint[1];
      if (!nearest && !established) continue;
      const recent = assessmentStint.slice(0, 2).filter(h => (h.seasonStats?.matches ?? 0) >= 10);
      const bowling = player.role === "Pace Bowler" || player.role === "Spin Bowler";
      const allRounder = player.role === "All-Rounder";
      const poorSeasons = recent.filter(h => {
        const s = h.seasonStats!;
        const poorBat = s.runs / s.matches < 15 && (s.balls > 0 && s.runs / s.balls * 100 < 120);
        const poorBowl = s.wickets / s.matches < 0.65 && s.oversBowled > 0 && s.runsConceded / s.oversBowled > 9;
        return allRounder ? poorBat && poorBowl : bowling ? poorBowl : poorBat;
      }).length;
      const poor = poorSeasons === 2;
      const excellentSeasons = recent.filter(h => {
        const s = h.seasonStats!;
        const bat = s.runs / s.matches >= 30 && s.balls > 0 && s.runs / s.balls * 100 >= 140;
        const bowl = s.wickets / s.matches >= 1.5 && s.oversBowled > 0 && s.runsConceded / s.oversBowled <= 8.5;
        return allRounder ? bat || bowl : bowling ? bowl : bat;
      }).length;
      const excellent = excellentSeasons === 2;
      const years = new Set(stint.map(h => Number(h.season)));
      const titles = new Set((player.iplTitleSeasons ?? []).filter(y => years.has(y))).size;
      const finals = (player.iplRunnerUpSeasons ?? []).some(y => years.has(y));
      const captain = team.captainContinuityId ? players[team.captainContinuityId] : undefined;
      let kind: TradeAvailability["kind"] = "club";
      let reason = "";
      let chance = 0;
      let motive: TradeAvailability["motive"] = "other";
      if (poor) {
        reason = "The club is open to a move after two seasons below expectations and a prolonged dip in form.";
        chance = 0.5;
      } else if (player.age >= 34 && team.captainContinuityId !== player.id) {
        reason = "The club is considering a trade as it looks to build a younger core around its veteran star.";
        chance = 0.2;
      } else if (stint.length >= 4 && titles >= 2) {
        kind = "player"; reason = `After winning ${titles} titles with ${team.shortName}, the player wants a new challenge.`; chance = 0.18;
      } else if (excellent && stint.length >= 3 && captain && captain.id !== player.id
        && (player.captaincy ?? 0) >= 80 && (player.captaincy ?? 0) >= (captain.captaincy ?? 0) + 5
        && player.careerState?.lastSeasonMatchesCaptained === 0 && !player.isIplCaptaincyUnavailable
        && (player.iplCaptaincyUninterestedThroughSeason ?? 0) < season) {
        kind = "player"; motive = "captaincy"; reason = "The player wants a captaincy opportunity after excelling without leading the side."; chance = 0.25;
      } else if (excellent && stint.length >= 3 && titles === 0 && !finals) {
        kind = "player"; reason = `The player wants a move after ${stint.length} seasons without a title or final, despite outstanding performances.`; chance = 0.3;
      }
      if (nearest) {
        const paths: Array<{ kind: TradeAvailability["kind"]; score: number; reason: string }> = [];
        if (poorSeasons > 0) paths.push({ kind: "club", score: poorSeasons / 2,
          reason: poor ? "Two seasons below expectations have raised questions about their future at the club." : "A difficult season may be testing the club’s patience with the player." });
        if (team.captainContinuityId !== player.id) paths.push({ kind: "club", score: Math.max(0, Math.min(1, (player.age - 29) / 5)),
          reason: player.age >= 34 ? "The club may consider moving its veteran star as it builds for the future." : `The club may eventually consider a younger replacement as the player approaches the later stages of their career.` });
        if (titles >= 2) paths.push({ kind: "player", score: Math.min(1, stint.length / 4),
          reason: `After ${titles} titles with ${team.shortName}, the player may be ready for a new challenge.` });
        if (excellentSeasons > 0 && titles === 0 && !finals) paths.push({ kind: "player", score: Math.min(1, stint.length / 3) * excellentSeasons / 2,
          reason: "The player may be growing frustrated by the lack of trophies and finals despite their strong performances." });
        if (excellentSeasons > 0 && captain && captain.id !== player.id && (player.captaincy ?? 0) >= 80
          && (player.captaincy ?? 0) >= (captain.captaincy ?? 0) + 5 && player.careerState?.lastSeasonMatchesCaptained === 0
          && !player.isIplCaptaincyUnavailable && (player.iplCaptaincyUninterestedThroughSeason ?? 0) < season) paths.push({ kind: "player", score: Math.min(1, stint.length / 3) * excellentSeasons / 2,
          reason: "The player may be growing restless without a chance to captain the side." });
        const closest = paths.sort((a, b) => b.score - a.score)[0];
        const evidence = recent.length / 2;
        candidates.push({ playerId: player.id, teamId: team.id, rating, kind: closest?.kind ?? "club",
          proximity: (closest?.score ?? 0) * evidence,
          reason: closest && closest.score > 0 ? closest.reason : !established
            ? "There is not enough recent match information to assess their situation."
            : "There are currently no clear signs that the player or club is considering a move.",
        });
        continue;
      }
      if (!reason || seasonalTradeRoll(`${player.id}:${team.id}:${season}`) >= chance) continue;
      candidates.push({ playerId: player.id, teamId: team.id, kind, reason, rating, motive });
    }
  }
  // A small market of notable names, never a league-wide clear-out.
  const counts = new Map<string, number>();
  return candidates.sort((a, b) => (nearest ? (b.proximity ?? 0) - (a.proximity ?? 0) : 0) || b.rating - a.rating || a.playerId.localeCompare(b.playerId)).filter(candidate => {
    const count = counts.get(candidate.teamId) ?? 0;
    counts.set(candidate.teamId, count + 1);
    return count < 2;
  }).slice(0, 6);
}

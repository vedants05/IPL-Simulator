import type { Player } from "@/lib/types";

export const CAPTAINCY_DEVELOPMENT_VERSION = 1;
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

/** Career T20 totals include other competitions. Take the largest supported
 * total, rather than adding overlapping IPL, international and career totals. */
export function recordedCaptaincyExperience(player: Player): number {
  const bySeason = new Map<string, number>();
  for (const entry of player.iplHistory ?? []) {
    bySeason.set(entry.season, Math.max(bySeason.get(entry.season) ?? 0, entry.seasonStats?.matches ?? 0));
  }
  return Math.max(0, player.careerStats?.batting?.matches ?? 0, player.careerStats?.bowling?.matches ?? 0,
    player.iplStats?.matches ?? 0, player.t20iStats?.matches ?? 0,
    Array.from(bySeason.values()).reduce((sum, matches) => sum + matches, 0), player.careerState?.captaincyMatchesPlayed ?? 0);
}

/** Independent stable seed: does not change the regen's other attributes. */
export function captaincyAptitude(playerId: string): number {
  let hash = 2166136261;
  for (const character of `captaincy-aptitude:${playerId}`) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967295;
}

export function captaincyExperienceFloor(ability: number, careerMatches: number): number {
  return ability >= 82 && careerMatches >= 80 ? 70 : 0;
}

export function captaincyDevelopmentTarget(ability: number, careerMatches: number, aptitude: number,
  matchesLed = 0, matchesVice = 0): number {
  const experience = clamp(careerMatches / 80);
  const general = 45 + 20 * experience + clamp((ability - 65) * 0.3, 0, 6)
    + 14 * clamp(aptitude) * experience;
  const leadership = Math.min(10, Math.max(0, matchesLed) * 0.15 + Math.max(0, matchesVice) * 0.06);
  return Math.min(95, Math.max(captaincyExperienceFloor(ability, careerMatches), general + leadership));
}

export interface CaptaincyDevelopmentInput {
  captaincy: number; age: number; ability: number; matches: number; teamMatches: number;
  matchesCaptained?: number; matchesViceCaptained?: number; variation?: number;
  careerMatches?: number; careerMatchesCaptained?: number; careerMatchesViceCaptained?: number; aptitude?: number;
}

export function calculateCaptaincyDevelopment(input: CaptaincyDevelopmentInput): number {
  const matches = Math.max(0, input.matches);
  if (!matches || input.captaincy >= 95) return 0;
  const target = captaincyDevelopmentTarget(input.ability, input.careerMatches ?? matches, input.aptitude ?? 0.5,
    input.careerMatchesCaptained ?? input.matchesCaptained, input.careerMatchesViceCaptained ?? input.matchesViceCaptained);
  const gap = Math.max(0, target - input.captaincy);
  const participation = clamp(matches / Math.max(1, input.teamMatches, matches));
  const leadershipShare = clamp(((input.matchesCaptained ?? 0) + (input.matchesViceCaptained ?? 0) * 0.5) / Math.max(1, input.teamMatches, matches));
  const pace = Math.min(6 + leadershipShare * 2, gap * (0.22 + leadershipShare * 0.06));
  return Math.min(95 - input.captaincy, gap, pace * participation * clamp(matches / 8)
    * clamp(input.variation ?? 1, 0.9, 1.1));
}

/** Versioned catch-up for old saves and initial database players. */
export function reconcileCaptaincyDevelopment(player: Player): Player {
  const state = player.careerState;
  if (!state || (state.captaincyDevelopmentVersion ?? 0) >= CAPTAINCY_DEVELOPMENT_VERSION) return player;
  const aptitude = state.captaincyAptitude ?? captaincyAptitude(player.id);
  const matches = recordedCaptaincyExperience(player);
  const ability = Math.max(player.currentBatting, player.currentBowling);
  const led = state.captaincyMatchesLed ?? state.lastSeasonMatchesCaptained ?? 0;
  const vice = state.captaincyViceMatches ?? state.lastSeasonMatchesViceCaptained ?? 0;
  const current = player.captaincy ?? 50;
  const target = captaincyDevelopmentTarget(ability, matches, aptitude, led, vice);
  const catchUp = matches >= 40 && ability >= 78 ? Math.min(current + 8, Math.floor(target - 4)) : current;
  // Qualifying veterans receive the agreed minimum immediately; more mature
  // players with high aptitude can already be credible 80+ candidates.
  const experienced = ability >= 82 && matches >= 80 ? Math.floor(target - 2) : 0;
  return { ...player, captaincy: Math.max(current, catchUp, experienced, captaincyExperienceFloor(ability, matches)),
    careerState: { ...state, captaincyDevelopmentVersion: CAPTAINCY_DEVELOPMENT_VERSION, captaincyAptitude: aptitude,
      captaincyMatchesPlayed: state.captaincyMatchesPlayed ?? 0, captaincyMatchesLed: led, captaincyViceMatches: vice } };
}

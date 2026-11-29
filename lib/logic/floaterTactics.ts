import type { Player } from "@/lib/types";
import type { FloaterRule } from "./tacticalMatchPlan";

export function finishingSuitability(player: Player): number {
  return player.currentBatting * 0.6 + (player.deathBatting ?? 50) * 0.25
    + (player.battingAggression ?? player.aggression ?? 50) * 0.15 + (player.isFinisher ? 5 : 0);
}

export function recoverySuitability(player: Player): number {
  return player.currentBatting * 0.65 + (player.middleOversBatting ?? 50) * 0.2
    + (player.battingConsistency ?? player.consistency ?? 50) * 0.15;
}

/** Skipping a stronger batter needs a larger situational advantage. Only the
 * final two overs relax that protection for an exceptional finishing option. */
export function shouldOvertakeBatter(player: Player, scheduled: Player, kind: "finisher" | "stabiliser", ballsRemaining = 120): boolean {
  const qualityGap = Math.max(0, scheduled.currentBatting - player.currentBatting);
  const lastBurst = kind === "finisher" && ballsRemaining <= 12;
  const protection = qualityGap * (lastBurst ? 0.6 : 1.5)
    + (scheduled.currentBatting >= 85 && qualityGap > 0 ? (lastBurst ? 1 : 3) : 0);
  const suitability = kind === "finisher" ? finishingSuitability : recoverySuitability;
  return suitability(player) >= suitability(scheduled) + 3 + protection;
}

export function describeFloaterRule(rule: FloaterRule, name: string, compact = false): string {
  if (compact && rule.kind) {
    const slot = rule.earliestPosition === rule.latestPosition ? `No. ${rule.earliestPosition}` : `Nos. ${rule.earliestPosition}–${rule.latestPosition}`;
    const matchup = rule.preferredBowling ? ` Prefer ${rule.preferredBowling}.` : "";
    if (rule.kind === "finisher") return `${name} can finish at ${slot} from over ${rule.fromOver} (${Math.max(1, rule.fromOver - 2)} in urgent chases), at Attack or higher.${matchup}`;
    return `${name} can rebuild at ${slot} in overs ${rule.fromOver}–${rule.untilOver ?? 13} after quick wickets if better suited. Settle up to six balls unless the chase is urgent.${matchup}`;
  }
  const slots = `positions ${rule.earliestPosition}–${rule.latestPosition}`;
  const matchup = rule.preferredBowling ? ` Prefer this promotion against ${rule.preferredBowling}.` : "";
  if (rule.kind === "finisher") return `${name} may move into ${slots} from over ${rule.fromOver} to finish at Attack or higher; an urgent chase can bring entry forward by two overs.${matchup}`;
  if (rule.kind === "stabiliser") return `${name} may move into ${slots} during overs ${rule.fromOver}–${rule.untilOver ?? 13} after two wickets in three overs or an early collapse, when better suited to recovery than the next batter. Settle for up to six balls; urgent chases release the recovery instruction.${matchup}`;
  return `${name} may move into ${slots} during overs ${rule.fromOver}–${rule.untilOver ?? 20} ${rule.trigger === "spin" || rule.trigger === "pace" ? `against ${rule.trigger}` : rule.trigger === "wickets" ? `with ${rule.wickets ?? 3} wickets down` : rule.trigger === "required-rate" ? `when the required rate reaches ${rule.requiredRate}` : "when a wicket falls"}${rule.protectCollapse ? ", with early-collapse protection" : ""}.`;
}

/** Temporary intent applies only after an actual tactical promotion. */
export function promotedFloaterIntent(kind: FloaterRule["kind"], intent: number, ballsFaced: number,
  over: number, totalOvers: number, recentWickets: number, wickets: number, requiredRate?: number): number {
  const urgent = requiredRate !== undefined && requiredRate >= 10;
  if (kind === "finisher") return Math.max(intent, 0.13);
  if (kind === "stabiliser" && ballsFaced < 6 && over < Math.ceil(totalOvers * 0.7)
    && !urgent && (recentWickets >= 2 || (wickets >= 3 && over <= Math.ceil(totalOvers * 0.4)))) return -0.12;
  return intent;
}

import type { Player } from "@/lib/types";
import type { PublishedSocialPost } from "./socialPublication";
import type { MatchSimulationRecord } from "./matchSimulation";
import { selectPreferredKeeper } from "./wicketkeeping";

// A publication records facts, never a Studio index or rendered pixels.
export type PhotoEvent = {
  playerId: string;
  teamId: string;
  opponentId?: string;
  homeId?: string;
  kind: "batting" | "bowling" | "award" | "captain" | "keeperCatch" | "stumping" |
    "catch" | "runOut" | "miss" | "sale" | "orange" | "purple" | "debut" | "dismissal";
  runs?: number;
  wickets?: number;
  fee?: number;
  lbw?: boolean;
  lost?: boolean;
};

const batting = ["Lofted drive", "Pull shot", "Running between wickets", "Cover drive", "Slog sweep", "Reverse sweep"];
const pace = ["Fast delivery", "Delivery bound", "Bowling follow-through", "Fast release"];
const spin = ["Spin delivery", "Spin delivery stride", "Bowling grip"];
const celebration = ["Quiet celebration", "Arms spread", "Jumping fist pump"];
const keeperTakes = ["Chest-height take", "Low take", "Leaping take", "Keeper dive", "One-handed reach"];

// Return only eligible illustrations. An empty list leaves the original text card intact.
export function publicationPoses(player: Player, event: PhotoEvent): string[] {
  if (player.id !== event.playerId || !event.teamId) return [];
  const keeper = player.role === "WK-Batsman" || player.isWicketkeeper || player.isPartTimeWk;
  const style = player.bowlingStyle;
  const bowlingRole = player.role === "All-Rounder" || player.role === "Pace Bowler" || player.role === "Spin Bowler";
  const bowls = bowlingRole && player.bowlingUsage !== "does_not_bowl" && !!player.bowlingHand &&
    ((style === "Pacer" && player.role !== "Spin Bowler" && !player.spinStyle) ||
     (style === "Spinner" && player.role !== "Pace Bowler"));
  switch (event.kind) {
    case "sale": return event.fee && event.fee > 0 && Number.isFinite(event.fee) ? ["Sold at auction", "Signing announcement"] : [];
    case "purple":
    case "orange": return event.kind === "purple" && !bowls ? [] : ["Cap presentation", "Cap winner", "Cap interview"];
    case "captain": return event.lost ? ["Hands on hips"] : ["Setting the field", "Directing the field"];
    case "award": return event.lost ? ["Quiet celebration"] : celebration;
    case "miss": return ["Missed chance", "Hands on hips"];
    case "keeperCatch": return keeper ? [...keeperTakes, "Glove raised"] : [];
    case "stumping": return keeper ? ["Keeper appeal", "Glove raised", "Low take", ...(event.opponentId ? ["Ready behind the stumps"] : [])] : [];
    case "catch": return ["High catch", "Diving catch", "Boundary balance"];
    case "runOut": return ["Wind up to throw", "Throw follow-through", "Boundary pickup", "Chasing the ball", "Diving stop"];
    case "dismissal": return ["Walking off", "Leaving the field", "Dismissal reaction"];
    case "debut":
      if (player.role === "Batsman" || player.role === "WK-Batsman") return ["Walking to the crease", "Cross-bat practice"];
      return bowls ? ["Waiting at the mark", "Inspecting the ball"] : [];
    case "batting":
      if ((event.runs ?? 0) >= 100) return ["Century salute", "Bat and helmet salute"];
      if ((event.runs ?? 0) >= 50) return [...batting, "Acknowledging the crowd"];
      return batting;
    case "bowling": {
      if (!bowls) return [];
      if ((event.wickets ?? 0) >= 5) return ["Five-wicket haul", "Acknowledging the stand"];
      const poses = style === "Pacer" ? [...pace] : [...spin];
      if (style === "Spinner") {
        const left = player.bowlingHand === "Left-hand";
        if (player.spinStyle === (left ? "left_arm_wrist_spin" : "leg_spin")) poses.push("Wrist spin gather");
        if (player.spinStyle === (left ? "left_arm_orthodox" : "off_spin")) poses.push("High finger spin release");
      } else if (player.bowlingHand === "Right-hand" && /^(matheesha pathirana|lasith malinga)$/i.test(player.name.trim())) {
        // The roster has speed bands but no slinging-action attribute.
        poses.push("Slinging delivery");
      }
      if (event.wickets) poses.push("Wicket celebration");
      if (event.lbw) poses.push("Kneeling appeal");
      return poses;
    }
  }
}

export function publicationPose(id: string, player: Player, event: PhotoEvent) {
  const poses = publicationPoses(player, event);
  if (!poses.length) return;
  let seed = 0;
  for (const ch of id) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
  return poses[seed % poses.length];
}

export function socialPhoto(post: PublishedSocialPost): PhotoEvent | undefined {
  if (post.parentId || post.authorKind === "manager") return;
  if (post.photo) return post.photo;
  const playerId = post.evidence?.playerId;
  if (playerId && post.id.startsWith("event:sale:") && post.teamIds?.length === 1)
    return { playerId, teamId: post.teamIds[0], kind: "sale", fee: post.evidence?.feeCr };
}

// Use the match XI, including impact substitutions, even after a transfer.
export function matchPhotoEvents(sim: MatchSimulationRecord, players: Record<string, Player>, home: string, away: string) {
  const events = new Map<string, PhotoEvent>();
  const set = (suffix: string, playerId: string, teamId: string, kind: PhotoEvent["kind"], facts: Partial<PhotoEvent> = {}) => {
    if (!players[playerId] || (teamId !== home && teamId !== away)) return;
    events.set(suffix, { playerId, teamId, homeId: home, opponentId: teamId === home ? away : home,
      kind, lost: !!sim.winnerId && sim.winnerId !== teamId, ...facts });
  };
  const innings = sim.innings;
  const best = innings.flatMap(i => i.batting).filter(b => b.balls > 0).sort((a,b) => b.runs-a.runs || a.balls-b.balls)[0];
  const spell = innings.flatMap(i => i.bowling).filter(b => b.balls > 0).sort((a,b) => b.wickets-a.wickets || a.runsConceded-b.runsConceded)[0];
  const topRuns = innings.flatMap(i => i.batting).sort((a,b) => b.runs-a.runs)[0];
  const topWickets = innings.flatMap(i => i.bowling).sort((a,b) => b.wickets-a.wickets)[0];
  for (const i of innings) {
    if (topRuns && i.batting.includes(topRuns)) {
      for (const key of ["hundred", "fan-batter"]) set(key,topRuns.id,i.battingTeamId,"batting",{runs:topRuns.runs});
    }
    if (topWickets && i.bowling.includes(topWickets)) set("maiden",topWickets.id,i.bowlingTeamId,"bowling");
    if (best && i.batting.includes(best)) {
      for (const suffix of ["batting","losing-innings"]) {
        set(suffix, best.id, i.battingTeamId, suffix === "losing-innings" && !best.notOut ? "dismissal" : "batting", {runs: best.runs});
      }
    }
    if (spell && i.bowling.includes(spell)) {
      set("spell", spell.id, i.bowlingTeamId, "bowling", { wickets: spell.wickets,
        lbw: i.batting.some(b => b.dismissalKind === "lbw" && b.bowlerId === spell.id) });
    }
    const lineup = sim.lineups?.[i.bowlingTeamId];
    if (lineup?.finalXI?.includes(sim.playerOfTheMatchId) || i.bowling.some(b => b.id === sim.playerOfTheMatchId))
      for (const suffix of ["award","player","fan-award-caption"]) set(suffix,sim.playerOfTheMatchId,i.bowlingTeamId,"award");
    if (i.batting.some(b => b.id === sim.playerOfTheMatchId))
      for (const suffix of ["award","player","fan-award-caption"]) set(suffix,sim.playerOfTheMatchId,i.battingTeamId,"award");
    if (lineup?.captainId) set("captain:"+i.bowlingTeamId,lineup.captainId,i.bowlingTeamId,"captain");
  }
  return events;
}

export function fieldingHighlight(sim: MatchSimulationRecord, players: Record<string, Player>) {
  // Prefer a recorded dropped chance on occasion, without inventing a dismissal.
  if (sim.seed?.length && sim.seed.charCodeAt(sim.seed.length - 1) % 5 === 0) {
    for (const i of sim.innings) for (const over of i.oversDetail ?? []) {
      const drop = over.deliveries?.find(d => d.fieldingEvent?.kind === "dropped-catch");
      const playerId = drop?.fieldingEvent?.fielderId;
      if (drop && playerId && players[playerId] && sim.lineups?.[i.bowlingTeamId]?.finalXI?.includes(playerId)) {
        return {photo: {playerId, teamId:i.bowlingTeamId, opponentId:i.battingTeamId,kind:"miss"} satisfies PhotoEvent,
          comment: players[playerId].name + " dropped " + drop.strikerName + " at " + drop.displayBall + "."};
      }
    }
  }
  const chances = sim.innings.flatMap(i => i.batting.map(b => ({i,b})))
    .filter(({b}) => b.fielderId && players[b.fielderId] && ["caught","run-out","stumped"].includes(b.dismissalKind ?? ""))
    .sort((a,b) => b.b.runs-a.b.runs);
  for (const {i,b} of chances) {
    const playerId = b.fielderId!;
    const teamId = i.bowlingTeamId;
    const xi = sim.lineups?.[teamId]?.finalXI ?? [];
    if (!xi.includes(playerId)) continue;
    const keeper = selectPreferredKeeper(xi.map(id => players[id]).filter(Boolean))?.id === playerId;
    if (b.dismissalKind === "stumped" && !keeper) continue;
    if (b.dismissalKind === "run-out" && keeper) continue;
    const kind = b.dismissalKind === "stumped" ? "stumping" : b.dismissalKind === "run-out" ? "runOut" : keeper ? "keeperCatch" : "catch";
    const action = kind === "stumping" ? "stumped" : kind === "runOut" ? "ran out" : "caught";
    return { photo: {playerId,teamId,opponentId:i.battingTeamId,kind} satisfies PhotoEvent,
      comment: players[playerId].name + " " + action + " " + b.name + " for " + b.runs + "." };
  }
}

"use client";

import { useMemo, useState } from "react";
import type { Player } from "@/lib/types";
import { buildAutomaticLineupSelection } from "@/lib/logic/automaticLineupBuilder";
import { canPlayerBatAtPosition, isAiBowlingOption, orderStartingXI } from "@/lib/logic/aiLineupSelector";
import { getTopSevenBattingPositions } from "@/lib/logic/playerBattingPositions";
import s from "./AuctionPlan.module.css";

const labels = ["Open", "Open", "Top", "Middle", "Middle", "Finish", "Finish", "Lower", "Tail", "Tail", "Tail"];
const isKeeper = (player: Player) => player.role === "WK-Batsman" || player.isWicketkeeper;

function projectLineup(available: Player[], overseasLimit: number) {
  const byId = new Map(available.map(player => [player.id, player]));
  if (available.length >= 11) {
    const ids = buildAutomaticLineupSelection(available).bowlingFirstXI;
    const selection = ids.flatMap(id => byId.get(id) ?? []);
    if (selection.length === 11 && selection.filter(player => player.nationality === "Overseas").length <= overseasLimit) {
      return selection;
    }
  }

  // Keep vacant positions visible when the draft cannot furnish a full XI.
  const ordered = Array.from(new Map([
    ...orderStartingXI(available, [], "bowlingFirst").filter(player => byId.has(player.id)),
    ...available,
  ].map(player => [player.id, player])).values());
  const lineup: (Player | undefined)[] = Array(11).fill(undefined);
  const used = new Set<string>();
  let overseas = 0;
  function place(player: Player, index: number) {
    if (used.has(player.id) || lineup[index] || (player.nationality === "Overseas" && overseas >= overseasLimit)) return;
    lineup[index] = player;
    used.add(player.id);
    if (player.nationality === "Overseas") overseas++;
  }

  for (const player of ordered) {
    const preferred = getTopSevenBattingPositions(player);
    const exact = preferred.find(position => !lineup[position - 1]);
    if (exact !== undefined) place(player, exact - 1);
  }
  for (const player of ordered) {
    if (used.has(player.id)) continue;
    const index = lineup.findIndex((member, slot) => !member && slot >= 2 &&
      (canPlayerBatAtPosition(player, slot + 1) || (slot >= 7 && isAiBowlingOption(player))));
    if (index !== -1) place(player, index);
  }
  return lineup;
}

export default function ProjectedXI({ retained, targets, backups, overseasLimit }: {
  retained: Player[]; targets: Player[];
  backups: { player: Player; primaryId?: string; role: string }[];
  overseasLimit: number;
}) {
  const retainedIds = new Set(retained.map(player => player.id));
  const lineup = useMemo(() => projectLineup(
    Array.from(new Map([...targets, ...retained].map(player => [player.id, player])).values()),
    overseasLimit,
  ), [retained, targets, overseasLimit]);
  const selected = lineup.filter((player): player is Player => Boolean(player));
  const selectedIds = new Set(selected.map(player => player.id));
  const alternatives = Array.from(new Map([...retained, ...targets]
    .filter(player => !selectedIds.has(player.id)).map(player => [player.id, player])).values());
  const targetIds = new Set(targets.map(player => player.id));
  const [alternativePage, setAlternativePage] = useState(0);
  const page = Math.min(alternativePage, Math.max(0, Math.ceil(alternatives.length / 4) - 1));
  const bowlers = selected.filter(isAiBowlingOption);
  const keeper = selected.find(isKeeper);
  const overseas = selected.filter(player => player.nationality === "Overseas").length;
  const openers = selected.filter(player => canPlayerBatAtPosition(player, 1)).length;
  const gaps = [
    !keeper && (selected.some(player => player.isPartTimeWk) ? "Specialist wicketkeeper" : "Wicketkeeper"),
    openers < 2 && (2 - openers) + " opening " + (openers === 1 ? "spot" : "spots"),
    bowlers.length < 5 && (5 - bowlers.length) + " bowling options",
    !bowlers.some(player => (player.bowlingStyle === "Spinner" || player.role === "Spin Bowler")) && "Spin",
    !bowlers.some(player => (player.bowlingStyle === "Pacer" || player.role === "Pace Bowler")
      && (player.powerplayBowling ?? player.currentBowling) >= 70) && "New-ball pace",
    !bowlers.some(player => (player.deathBowling ?? player.currentBowling) >= 75) && "Death bowling",
    !selected.some(player => player.isFinisher) && "Finisher",
    ...[2, 3, 4].filter(index => !lineup[index]).map(index => "No. " + (index + 1) + " batter"),
  ].filter(Boolean);

  return <section className={s.projectedXI} aria-label="Projected XI">
    <h3>Projected XI <small>{selected.length}/11 filled · {overseas}/{overseasLimit} OS · {bowlers.length} bowling options</small></h3>
    <ol className={s.xiPositions}>
      {labels.map((label, index) => {
        const player = lineup[index];
        const status = player ? retainedIds.has(player.id) ? "Retained" : "Primary target" : "Open";
        const outOfPosition = player && index < 7 && !canPlayerBatAtPosition(player, index + 1);
        return <li key={index} data-status={status} tabIndex={player ? 0 : undefined}
          data-game-tooltip={player ? [player.name, status, player.role, outOfPosition && "Projected out of position"].filter(Boolean).join(" · ") : label + " · Open"}>
          <div className={s.xiStarter}>
            <small>{index + 1} {label}{player?.id === keeper?.id && player ? " · WK" : ""}</small>
            <strong>{player ? player.name.trim().split(/\s+/).at(-1) : "Open"}</strong>
          </div>
          {player && backups.filter(backup => backup.primaryId === player.id).map(({ player: backup }) =>
            <span key={backup.id} className={s.xiBackup} tabIndex={0}
              data-game-tooltip={backup.name + " · Backup for " + player.name}>
              {backup.name.trim().split(/\s+/).at(-1)}
            </span>)}
        </li>;
      })}
    </ol>
    {backups.some(backup => !backup.primaryId || !selectedIds.has(backup.primaryId)) && <div className={s.xiAlternatives}>
      <b>Backups for other roles</b>
      <ul>{backups.filter(backup => !backup.primaryId || !selectedIds.has(backup.primaryId)).map(({player, role}) =>
        <li key={player.id}>{role} · <strong>{player.name}</strong></li>)}</ul>
    </div>}
    {alternatives.length > 0 && <div className={s.xiAlternatives}>
      <b>Other options</b>
      <ul>{alternatives.slice(page * 4, page * 4 + 4).map(player => <li key={player.id}>
        <strong>{player.name}</strong> · {retainedIds.has(player.id) ? "Retained" : targetIds.has(player.id) ? "Target" : ""}
      </li>)}</ul>
      {alternatives.length > 4 && <span>
        <button aria-label="Previous options" disabled={!page} onClick={() => setAlternativePage(page - 1)}>←</button>
        <button aria-label="Next options" disabled={(page + 1) * 4 >= alternatives.length} onClick={() => setAlternativePage(page + 1)}>→</button>
      </span>}
    </div>}
    <footer><span><b>Priority gaps</b> {gaps.length ? gaps.slice(0, 4).join(" · ") : "XI covered"}</span>
      <small><b className={s.xiRetained}>Retained</b> · <b className={s.xiTarget}>Target</b></small></footer>
  </section>;
}

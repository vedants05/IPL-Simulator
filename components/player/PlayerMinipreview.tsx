"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import type { MinipreviewFixture } from "./PlayerMinipreviewContent";
import type { TeamLeadershipContinuity } from "@/lib/logic/captaincy";
import type { InternationalCareerState } from "@/lib/logic/international";
import type { Player, Team } from "@/lib/types";

export type { MinipreviewFixture } from "./PlayerMinipreviewContent";
const PlayerMinipreviewContent = dynamic(() => import("./PlayerMinipreviewContent"), { ssr: false });

export function PlayerMinipreviewIcon({ player, onPreview, onLeave, onOpenPlayer, small = false, matchTextSize = false }: {
  player: Player;
  onPreview: (player: Player, element: HTMLButtonElement) => void;
  onLeave: () => void;
  onOpenPlayer: (id: string) => void;
  small?: boolean;
  matchTextSize?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={`Minipreview for ${player.name}`}
      onMouseEnter={(event) => onPreview(player, event.currentTarget)}
      onMouseLeave={onLeave}
      onFocus={(event) => onPreview(player, event.currentTarget)}
      onBlur={onLeave}
      onClick={(event) => { event.stopPropagation(); onOpenPlayer(player.id); }}
      className={`pointer-events-auto relative z-10 inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-bg text-text-secondary hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${matchTextSize ? "size-[1em] self-center align-middle leading-none" : small ? "size-4" : "size-6"}`}
    >
      <svg viewBox="0 0 24 24" className="size-full" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="7.6" r="4.4" />
        <path d="M2 24v-2a10 10 0 0 1 20 0v2Z" />
      </svg>
    </button>
  );
}

export function usePlayerMinipreview({ players, teams, fixtures, internationalCareer, season, leadershipByTeam, onOpenPlayer, zIndex }: {
  players: Record<string, Player>;
  teams: Record<string, Team>;
  fixtures: MinipreviewFixture[];
  internationalCareer: InternationalCareerState | null;
  season: number;
  leadershipByTeam: Record<string, TeamLeadershipContinuity>;
  onOpenPlayer: (id: string) => void;
  zIndex?: number;
}) {
  const [selected, setSelected] = useState<{ player: Player; anchor: DOMRect } | null>(null);
  const closePreview = useCallback(() => setSelected(null), []);
  const openPreview = (player: Player, element: HTMLButtonElement) => {
    setSelected({ player, anchor: element.getBoundingClientRect() });
  };
  const openPlayerProfile = (id: string) => { closePreview(); onOpenPlayer(id); };
  const teamId = selected?.player.currentTeamId ?? "";
  return {
    openPreview, openPlayerProfile, closePreview,
    preview: selected ? <PlayerMinipreviewContent
      player={selected.player} players={players} team={teams[teamId]} teams={teams}
      leadership={leadershipByTeam[teamId]} season={season} fixtures={fixtures}
      internationalCareer={internationalCareer} anchor={selected.anchor}
      onClose={closePreview} zIndex={zIndex}
    /> : null,
  };
}

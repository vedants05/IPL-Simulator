"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import ProfileLoading from "@/components/shared/ProfileLoading";
import { useTeamProfileNavigation } from "@/components/team/TeamProfileNavigationShell";
import { PLAYER_PROFILE_PARAM } from "@/lib/logic/gameNavigation";
import { playerProfilePageHref, usePlayerProfilePresentation } from "./PlayerProfilePresentation";
import type { PlayerProfileModalProps } from "./PlayerProfileModal";

const PlayerProfileModal = dynamic(() => import("./PlayerProfileModal").then(module => module.PlayerProfileModal), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 px-8">
      <div className="w-full max-w-[1400px] overflow-hidden rounded-lg border border-border">
        <ProfileLoading kind="player" />
      </div>
    </div>
  ),
});

export function PlayerProfileEntry(props: PlayerProfileModalProps) {
  const { playerId } = props;
  const openProfile = useTeamProfileNavigation();
  const presentation = usePlayerProfilePresentation();

  useEffect(() => {
    if (!playerId || presentation !== "page") return;
    const origin = new URL(window.location.href);
    const fromProfileQuery = origin.searchParams.has(PLAYER_PROFILE_PARAM);
    origin.searchParams.delete(PLAYER_PROFILE_PARAM);
    const href = playerProfilePageHref(playerId, origin.pathname + origin.search + origin.hash);
    openProfile(href, fromProfileQuery);
  }, [playerId, presentation, openProfile]);

  return playerId && presentation === "popup" ? <PlayerProfileModal {...props} /> : null;
}

"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Team } from "@/lib/types";

export default function ClubLegacySelector({ teamIds, selectedTeamId, teams, onSelect }: {
  teamIds: string[];
  selectedTeamId: string;
  teams: Record<string, Team>;
  onSelect: (teamId: string) => void;
}) {
  const selectedIndex = teamIds.indexOf(selectedTeamId);
  return (
    <div className="ml-auto flex shrink-0 items-center gap-0" role="group" aria-label="Club legacy teams">
      <button type="button" aria-label="Previous club legacy" disabled={selectedIndex <= 0}
        onClick={() => onSelect(teamIds[selectedIndex - 1])}
        className="rounded text-text-secondary hover:text-accent disabled:opacity-25">
        <ChevronLeft size={12} aria-hidden="true" />
      </button>
      <div className="w-[78px] overflow-hidden">
        <div className="flex w-max transition-transform duration-300 ease-in-out motion-reduce:transition-none"
          style={{ transform: `translateX(${(1 - selectedIndex) * 26}px)` }}>
          {teamIds.map((teamId, index) => (
            <button key={teamId} type="button"
              aria-label={`Show ${teams[teamId]?.name ?? teamId} legacy`}
              aria-pressed={teamId === selectedTeamId}
              tabIndex={Math.abs(index - selectedIndex) <= 1 ? 0 : -1}
              title={teams[teamId]?.name}
              onClick={() => onSelect(teamId)}
              className={`w-[26px] shrink-0 py-0.5 text-center font-space-mono !text-[9px] transition-opacity duration-300 motion-reduce:transition-none ${teamId === selectedTeamId ? "font-bold text-accent opacity-100" : "font-normal text-text-secondary opacity-60 hover:opacity-90"}`}>
              {teams[teamId]?.shortName ?? teamId}
            </button>
          ))}
        </div>
      </div>
      <button type="button" aria-label="Next club legacy" disabled={selectedIndex >= teamIds.length - 1}
        onClick={() => onSelect(teamIds[selectedIndex + 1])}
        className="rounded text-text-secondary hover:text-accent disabled:opacity-25">
        <ChevronRight size={12} aria-hidden="true" />
      </button>
    </div>
  );
}

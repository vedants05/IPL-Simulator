"use client";

import { useSyncExternalStore } from "react";

type Presentation = "page" | "popup";
const storageKey = "ipl-player-profile-presentation";
const changeEvent = "ipl-player-profile-presentation-changed";

function subscribe(onChange: () => void) {
  window.addEventListener(changeEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function getPlayerProfilePresentation(): Presentation {
  return window.localStorage.getItem(storageKey) === "popup" ? "popup" : "page";
}

export function usePlayerProfilePresentation() {
  return useSyncExternalStore(subscribe, getPlayerProfilePresentation, () => "page" as const);
}

export function playerProfilePageHref(playerId: string, returnTo: string) {
  return `/game/players/${encodeURIComponent(playerId)}?${new URLSearchParams({ returnTo })}`;
}

export default function PlayerProfilePresentationSetting() {
  const presentation = usePlayerProfilePresentation();

  return (
    <label className="flex items-center justify-between gap-2 border-t border-[var(--ink)]/15 pt-2">
      <span className="text-[9px] font-bold uppercase tracking-wider text-text-secondary">Player profiles</span>
      <select
        className="rounded border border-border bg-surface px-2 py-1 text-xs text-text-primary"
        value={presentation}
        onChange={(event) => {
          window.localStorage.setItem(storageKey, event.target.value);
          window.dispatchEvent(new Event(changeEvent));
        }}
      >
        <option value="page">Pages</option>
        <option value="popup">Pop-ups</option>
      </select>
    </label>
  );
}

"use client";

import { useEffect } from "react";
import { useGameStore } from "@/lib/store/gameStore";
import { activityFromTransition, mergeDeveloperActivity, type DeveloperActivity } from "@/lib/logic/developerActivity";

/** Record actual career changes independently of whether the developer panel is open. */
export default function DeveloperActivityLifecycle() {
  useEffect(() => {
    let active = true;
    let pending: DeveloperActivity[] = [];
    let scheduled = false;
    let pendingSaveId = "";
    let checkedRoster: ReturnType<typeof useGameStore.getState>["players"] | undefined;
    let hasPlayers = false;
    const unsubscribe = useGameStore.subscribe((next, previous) => {
      if (!next.saveId || next.saveId !== previous.saveId) return;
      if (checkedRoster !== previous.players) {
        checkedRoster = previous.players;
        hasPlayers = Object.keys(checkedRoster).length > 0;
      }
      if (!hasPlayers) return;
      const changes = activityFromTransition(previous, next);
      if (!changes.length) return;
      if (pendingSaveId !== next.saveId) pending = [];
      pendingSaveId = next.saveId;
      pending.push(...changes);
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        if (!active) return;
        const events = pending;
        const saveId = pendingSaveId;
        pending = [];
        useGameStore.setState(state => state.saveId === saveId && events.length ? { developerActivity: mergeDeveloperActivity(state.developerActivity, events) } : state);
      });
    });
    return () => { active = false; unsubscribe(); };
  }, []);
  return null;
}

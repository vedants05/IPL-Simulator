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
    const unsubscribe = useGameStore.subscribe((next, previous) => {
      if (!next.saveId || next.saveId !== previous.saveId || !Object.keys(previous.players).length) return;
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

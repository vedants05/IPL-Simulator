"use client";

import { useEffect } from "react";
import { useGameStore } from "@/lib/store/gameStore";

let lastChecked: {saveId: string; time: number} | undefined;
const pending = new Map<string, Promise<void>>();

export default function SupabasePlayerSync() {
  const saveId = useGameStore((state) => state.saveId);
  const refreshPlayersFromSupabase = useGameStore((state) => state.refreshPlayersFromSupabase);

  useEffect(() => {
    if (!saveId || (lastChecked?.saveId === saveId && Date.now() - lastChecked.time < 300_000)) return;
    const check = () => {
      if (useGameStore.getState().saveId !== saveId || pending.has(saveId)) return;
      const request = refreshPlayersFromSupabase(true)
        .then(() => { if (useGameStore.getState().saveId === saveId) lastChecked = { saveId, time: Date.now() }; })
        .catch(error => console.error("Failed to refresh saved player data:", error))
        .finally(() => pending.delete(saveId));
      pending.set(saveId, request);
    };
    let idle: number | undefined;
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(check, {timeout: 4000});
      else check();
    }, 750);
    return () => { window.clearTimeout(timer); if (idle !== undefined) window.cancelIdleCallback(idle); };
  }, [saveId, refreshPlayersFromSupabase]);

  return null;
}

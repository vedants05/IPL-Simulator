"use client";
import { useEffect, useRef } from 'react';
import type { SmatSeason } from "@/lib/logic/smat";
import { smatStorageKey } from "@/lib/logic/smat";
import { useGameStore } from '@/lib/store/gameStore';
import { internationalCareerNeedsReconcile, internationalStorageKey, internationalTeamName, reconcileInternationalCareer, type InternationalCareerState } from '@/lib/logic/international';
import { loadInternationalCareer, saveInternationalCareer } from '@/lib/storage/internationalStorage';
import { progressInternationalRelationships } from '@/lib/logic/careerRelationships';
import { createNonIplMedicalBatch } from '@/lib/logic/matchAvailability';
import { internationalRetirementActivities, internationalSelectionActivities, mergeDeveloperActivity } from '@/lib/logic/developerActivity';

// Share the completed tournament already loaded by the overview without
// reparsing the domestic archive each time an international match is due.
let domestic: { key: string; endsOn: string; playerStats: SmatSeason["playerStats"] } | undefined;
export function recordDomesticSelectionForm(key: string, season: SmatSeason | null) {
  if (season?.completed) domestic = { key, endsOn: season.endsOn, playerStats: season.playerStats };
  else if (domestic?.key !== key || (season && domestic.endsOn >= season.startsOn)) domestic = undefined;
}

/** One game-wide owner: calendar progression works on every career screen. */
export default function InternationalLifecycle() {
  const date = useGameStore(s => s.currentDate), season = useGameStore(s => s.currentSeason);
  const players = useGameStore(s => s.players), saveId = useGameStore(s => s.saveId);
  const seed = useGameStore(s => s.fixtureSeed), teamId = useGameStore(s => s.userTeamId);
  const medicalKey = useGameStore(s => Object.values(s.activeInjuries)
    .map(injury => [injury.id, injury.startedOn, injury.actualReturnDate].join(':')).sort().join('|'));
  const loaded = useRef<{ key: string; state: InternationalCareerState | null; medicalKey: string } | null>(null);
  const key = internationalStorageKey(saveId || seed || teamId || 'career');
  useEffect(() => {
    if (!saveId || !Object.keys(players).length) return;
    let cancelled = false;
    void (async () => {
      const saved = loaded.current?.key === key ? loaded.current.state : await loadInternationalCareer(key);
      if (cancelled) return;
      const live = useGameStore.getState();
      const refreshAvailability = loaded.current?.key === key
        ? loaded.current.medicalKey !== medicalKey : Boolean(medicalKey || Object.values(saved?.teams ?? {}).some(team => team.injuryReplacementIds?.length));
      loaded.current = { key, state: saved, medicalKey };
      if (saved && !refreshAvailability && !internationalCareerNeedsReconcile(saved, season, date, live.players)) return;
      const medical = createNonIplMedicalBatch(live, live.players, "International", season, seed || saveId);
      const strategies: Record<string, string> = {};
      for (const coach of Object.values(live.careerStaff.contracts)) {
        if (coach.status === "contracted" && coach.nationalTeamId && coach.nationalFormat === "t20" && coach.roles.includes("head_coach")) {
          strategies[coach.nationalTeamId] = [coach.preferredTeamStrategy, coach.coachingPhilosophy].join(" ");
        }
      }
      const result = reconcileInternationalCareer(saved, season, date, live.players, seed || saveId, medical.available, refreshAvailability, medical.checkMatch, {
        strategies, domestic: domestic?.key === smatStorageKey(saveId) ? domestic : undefined,
      });
      if (cancelled) return;
      const injuries = medical.finish(date);
      loaded.current = { key, state: result.state, medicalKey };
      useGameStore.setState(state => {
        const nextPlayers = Object.keys(result.playerUpdates).length ? { ...state.players, ...result.playerUpdates } : state.players;
        const careerRelationships = progressInternationalRelationships({ state: state.careerRelationships,
          fixtures: result.state.fixtures, players: nextPlayers, staff: state.careerStaff, season: result.state.season, teamName: internationalTeamName });
        const events = [...internationalRetirementActivities(result.playerUpdates), ...internationalSelectionActivities(saved, result.state, nextPlayers)];
        const developerActivity = events.length ? mergeDeveloperActivity(state.developerActivity, events) : state.developerActivity;
        const medicalUpdate = injuries === live ? {} : {
          activeInjuries: injuries.activeInjuries, injuryHistory: injuries.injuryHistory,
          processedInjuryMatchIds: injuries.processedInjuryMatchIds,
        };
        return injuries === live && nextPlayers === state.players && careerRelationships === state.careerRelationships && developerActivity === state.developerActivity ? state : { ...medicalUpdate, players: nextPlayers, careerRelationships, developerActivity };
      });
      await saveInternationalCareer(key, result.state);
    })().catch(error => console.error('Unable to progress international career:', error));
    return () => { cancelled = true; };
  }, [date, season, players, key, saveId, seed, medicalKey]);
  return null;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import type { ProfileModalMatch } from "@/components/player/PlayerProfileModal";
import { useTeamProfileNavigation } from "@/components/team/TeamProfileNavigationShell";
import ProfileLoading from "@/components/shared/ProfileLoading";
import { playerProfilePageHref } from "@/components/player/PlayerProfilePresentation";
import { createPlayerProfilePreview, PLAYER_PROFILE_PREVIEW_ID } from "@/components/player/playerProfilePreview";
import { useDeveloperToolsEnabled } from "@/lib/logic/developerTools";
import { parseCareerSnapshot, readCareerSnapshot } from "@/lib/logic/careerSnapshotStorage";
import { internationalCareerStatsForPlayer, internationalStorageKey, type InternationalCareerState } from "@/lib/logic/international";
import { smatCareerT20StatsForPlayer, smatStorageKey, type SmatCareerState } from "@/lib/logic/smat";
import { parseSmatCareer } from "@/lib/logic/smatStorage";
import { getCachedTeamProfileCareer } from "@/lib/logic/teamProfileCareerCache";
import { loadInternationalCareer, subscribeInternationalCareer } from "@/lib/storage/internationalStorage";
import { useGameStore } from "@/lib/store/gameStore";

const PlayerAnalysisPage = dynamic(() => import("@/components/scouting/PlayerAnalysisPage"), { ssr: false });
const PlayerProfileModal = dynamic(() => import("@/components/player/PlayerProfileModal").then(module => module.PlayerProfileModal), {
  ssr: false,
  loading: () => <ProfileLoading kind="player" />,
});

export default function PlayerProfilePage({ params }: { params: { playerId: string } }) {
  const { playerId } = params;
  const router = useRouter();
  const openProfile = useTeamProfileNavigation();
  const searchParams = useSearchParams();
  const origin = searchParams.get("returnTo");
  const returnTo = origin && /^\/game(?:\/|\?|$)/.test(origin) && !origin.includes("\\") ? origin : "/game/overview";
  const saveId = useGameStore((state) => state.saveId);
  const userTeamId = useGameStore((state) => state.userTeamId);
  const fixtureSeed = useGameStore((state) => state.fixtureSeed);
  const playerExists = useGameStore((state) => Boolean(state.players[playerId] || state.retiredPlayerSnapshots[playerId]));
  const developerToolsEnabled = useDeveloperToolsEnabled();
  const isPreview = (developerToolsEnabled || process.env.NODE_ENV === "development") && playerId === PLAYER_PROFILE_PREVIEW_ID;
  const previewTemplate = useGameStore((state) => isPreview
    ? state.players["hardik-pandya"] ?? Object.values(state.players).find((player) => player.role === "All-Rounder")
    : undefined);
  const previewIdol = useGameStore((state) => isPreview
    ? state.players["virat-kohli"] ?? Object.values(state.players).find((player) => player.id !== previewTemplate?.id)
    : undefined);
  const currentDate = useGameStore((state) => isPreview ? state.currentDate : "");
  const previewSeason = useGameStore((state) => isPreview ? state.currentSeason : undefined);
  const preview = useMemo(() => previewTemplate && previewIdol
    ? createPlayerProfilePreview(previewTemplate, previewIdol, currentDate, previewSeason)
    : undefined, [previewTemplate, previewIdol, currentDate, previewSeason]);
  const showPreviewAnalysis = Boolean(preview && searchParams.get("view") === "analysis");
  const previewAnalysisTeams = useGameStore((state) => showPreviewAnalysis ? state.teams : undefined);
  const bookmarkKey = `ipl-test-profile-bookmark:${saveId}`;
  const [previewBookmarked, setPreviewBookmarked] = useState(false);
  useEffect(() => {
    if (isPreview) setPreviewBookmarked(sessionStorage.getItem(bookmarkKey) === "1");
  }, [isPreview, bookmarkKey]);
  const togglePreviewBookmark = () => {
    const next = !previewBookmarked;
    setPreviewBookmarked(next);
    sessionStorage.setItem(bookmarkKey, next ? "1" : "0");
  };
  const [fixtures, setFixtures] = useState<ProfileModalMatch[]>();
  const [smatCareer, setSmatCareer] = useState<SmatCareerState | null>(null);
  const [internationalCareer, setInternationalCareer] = useState<InternationalCareerState | null>(null);

  useEffect(() => {
    if (!userTeamId) return;
    const cached = getCachedTeamProfileCareer<{ fixtures: ProfileModalMatch[]; smatCareer?: SmatCareerState }>(saveId, userTeamId);
    try {
      const saved = cached ? null : readCareerSnapshot(localStorage, saveId, userTeamId);
      const matches = cached?.fixtures ?? (saved ? parseCareerSnapshot(saved.serialized).fixtures : undefined);
      setFixtures(Array.isArray(matches) ? matches : undefined);
    } catch (error) {
      setFixtures(undefined);
      console.error("Unable to load player profile fixtures:", error);
    }
    if (cached?.smatCareer) {
      setSmatCareer(cached.smatCareer);
      return;
    }
    try {
      const saved = localStorage.getItem(smatStorageKey(saveId || userTeamId || fixtureSeed || "career"));
      setSmatCareer(saved ? parseSmatCareer(saved) : null);
    } catch (error) {
      setSmatCareer(null);
      console.error("Unable to load SMAT career:", error);
    }
  }, [saveId, userTeamId, fixtureSeed]);

  useEffect(() => {
    const key = internationalStorageKey(saveId || fixtureSeed || userTeamId || "career");
    let active = true;
    let received = false;
    setInternationalCareer(null);
    const unsubscribe = subscribeInternationalCareer((updatedKey, career) => {
      if (updatedKey !== key) return;
      received = true;
      setInternationalCareer(career);
    });
    if (!received) void loadInternationalCareer(key).then((career) => {
      if (active && !received) setInternationalCareer(career);
    }).catch((error) => console.error("Unable to load international career:", error));
    return () => {
      active = false;
      unsubscribe();
    };
  }, [saveId, fixtureSeed, userTeamId]);

  const profileHref = playerProfilePageHref(playerId, returnTo);
  if (preview && showPreviewAnalysis && previewAnalysisTeams) {
    return (
      <div className="flex h-[calc(100vh-3rem)] min-h-0 flex-col overflow-hidden bg-surface">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-2">
          <h1 className="font-anton text-lg uppercase text-text-primary">Test Player Analysis</h1>
          <Link href={profileHref} className="rounded border border-border px-3 py-1 text-xs font-semibold text-text-primary hover:border-accent">
            Back to test profile
          </Link>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <PlayerAnalysisPage
            players={{ [playerId]: preview.player }}
            teams={previewAnalysisTeams}
            userTeamId={userTeamId}
            currentSeason={Number(currentDate.slice(0, 4))}
            fixtures={preview.fixtures.map(({ simulation, ...fixture }) => fixture)}
            scoutingReports={[]}
            shortlist={previewBookmarked ? [playerId] : []}
            onToggleShortlist={togglePreviewBookmark}
            onOpenProfile={() => router.push(profileHref)}
            initialPlayerId={playerId}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-3rem)] min-h-0 flex-col overflow-hidden">
      {playerExists || preview ? (
        <PlayerProfileModal
          key={playerId}
          playerId={playerId}
          preview={preview}
          analysisHref={preview ? `${profileHref}&view=analysis` : undefined}
          isShortlisted={preview ? previewBookmarked : undefined}
          onToggleShortlist={preview ? togglePreviewBookmark : undefined}
          returnTo={returnTo}
          onClose={() => router.push(returnTo)}
          onOpenPlayer={(id) => openProfile(playerProfilePageHref(id, returnTo))}
          customFixtures={preview?.fixtures ?? fixtures}
          additionalCareerT20Stats={smatCareerT20StatsForPlayer(smatCareer, playerId)}
          internationalCareer={internationalCareer}
          internationalStats={internationalCareer ? internationalCareerStatsForPlayer(internationalCareer, playerId) : undefined}
        />
      ) : (
        <div className="flex items-start justify-between p-4">
          <h1 className="text-lg font-bold">Player profile unavailable</h1>
          <Link href={returnTo} aria-label="Close player profile" className="rounded border border-border p-2 hover:bg-surface">
            <X size={17} aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
}

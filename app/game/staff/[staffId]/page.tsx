"use client";

import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import ProfileLoading from "@/components/shared/ProfileLoading";
import type { ProfileModalMatch } from "@/components/player/PlayerProfileModal";
import { useGameStore } from "@/lib/store/gameStore";
import { getCachedTeamProfileCareer } from "@/lib/logic/teamProfileCareerCache";

const LinkedStaffProfile = dynamic(() => import("@/components/club/StaffManagementPage").then(module => module.LinkedStaffProfile), {
  ssr: false,
  loading: () => <ProfileLoading kind="staff" />,
});

export default function StaffProfilePage({ params }: { params: { staffId: string } }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const origin = searchParams.get("returnTo");
  const returnTo = origin && /^\/game(?:\/|\?|$)/.test(origin) && !origin.includes("\\") ? origin : "/game/overview?tab=club&subtab=staffmanagement";
  const saveId = useGameStore((state) => state.saveId);
  const userTeamId = useGameStore((state) => state.userTeamId);
  const fixtures = getCachedTeamProfileCareer<{ fixtures: ProfileModalMatch[] }>(saveId, userTeamId)?.fixtures;
  return <div className="h-[calc(100vh-3rem)] min-h-0 overflow-hidden">
    <LinkedStaffProfile key={params.staffId} page staffId={params.staffId} customFixtures={fixtures} onClose={() => router.push(returnTo)} />
  </div>;
}

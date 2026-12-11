"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { LinkedStaffProfile } from "@/components/club/StaffManagementPage";
import type { ProfileModalMatch } from "@/components/player/PlayerProfileModal";
import { useGameStore } from "@/lib/store/gameStore";
import { getCachedTeamProfileCareer } from "@/lib/logic/teamProfileCareerCache";

function decodeStaffId(routeId: string): string {
  try {
    return decodeURIComponent(routeId);
  } catch {
    return routeId;
  }
}

export default function StaffProfilePage({ params }: { params: { staffId: string } }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const staffId = decodeStaffId(params.staffId);
  const origin = searchParams.get("returnTo");
  const returnTo = origin && /^\/game(?:\/|\?|$)/.test(origin) && !origin.includes("\\") ? origin : "/game/overview?tab=club&subtab=staffmanagement";
  const saveId = useGameStore((state) => state.saveId);
  const userTeamId = useGameStore((state) => state.userTeamId);
  const fixtures = getCachedTeamProfileCareer<{ fixtures: ProfileModalMatch[] }>(saveId, userTeamId)?.fixtures;
  return <div className="h-[calc(100vh-3rem)] min-h-0 overflow-hidden">
    <LinkedStaffProfile key={staffId} page staffId={staffId} customFixtures={fixtures} onClose={() => router.push(returnTo)} />
  </div>;
}

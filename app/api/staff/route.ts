import { NextResponse } from "next/server";
import { readDesktopData } from "@/lib/server/desktopData";

import { calculateStaffRoleRatings } from "@/lib/logic/staffRatings";
import { getStaffContractSeed } from "@/lib/data/staffContractSeeds";
import { STAFF_ADDITION_TRAITS, STAFF_DIRECTORY_ADDITIONS } from "@/lib/data/staffDirectoryAdditions";
import { resolveStaffAffinityProfile } from "@/lib/data/staffAffinities";
import { supabase } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

const MI_STARTING_ROLES: Readonly<Record<string, string>> = {
  "kieron-pollard": "head_coach",
  "sachin-tendulkar": "mentor",
  "robin-uthappa": "batting_coach",
  "t-dilip": "fielding_coach",
  "mitchell-mcclenaghan": "pace_bowling_coach",
  "dhawal-kulkarni": "pace_bowling_coach",
};

type StaffSourceMember = Parameters<typeof calculateStaffRoleRatings>[0] & {
  id: string;
  slug: string;
  country: string | null;
  primary_role: string;
  secondary_roles?: readonly string[] | null;
  current_real_team_id?: string | null;
  staff_traits?: Record<string, boolean | number>;
};

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (id !== null && !/^[a-z0-9_-]{1,100}$/i.test(id)) return NextResponse.json({ members: [], assignments: [] });
    const addition = STAFF_DIRECTORY_ADDITIONS.find(member => member.id === id);
    const bundled = await readDesktopData("staff");
    const membersQuery = () => supabase.from("staff_members").select("*").eq("is_active", true);
    const assignmentsQuery = () => supabase.from("staff_starting_assignments")
      .select("staff_id, team_id, role, start_season").eq("start_season", 2026).eq("is_active", true);
    const [membersResult, assignmentsResult, traitsResult] = bundled ? [
      { data: bundled.members, error: null },
      { data: bundled.assignments, error: null },
      { data: null, error: null },
    ] : await Promise.all([
      id ? (addition ? membersQuery().eq("slug", addition.slug) : membersQuery().eq("id", id)) : membersQuery().order("full_name"),
      id ? assignmentsQuery().eq("staff_id", id) : assignmentsQuery(),
      id ? supabase.from("staff_traits").select("*").eq("staff_id", id) : supabase.from("staff_traits").select("*"),
    ]);

    if (membersResult.error) throw membersResult.error;
    if (assignmentsResult.error) throw assignmentsResult.error;
    if (traitsResult.error) throw traitsResult.error;

    const traitsByStaff = new Map((traitsResult.data ?? []).map((traits) => [traits.staff_id, traits]));
    for (const member of STAFF_DIRECTORY_ADDITIONS) {
      if (!traitsByStaff.has(member.id)) traitsByStaff.set(member.id, {
        staff_id: member.id,
        ...STAFF_ADDITION_TRAITS[member.slug],
      });
    }
    // The checked-in additions are visible in local/new saves even before the
    // accompanying Supabase migration has been applied. A migrated row wins.
    const databaseMembers: StaffSourceMember[] = membersResult.data ?? [];
    const databaseSlugs = new Set(databaseMembers.map((member) => member.slug));
    const members: StaffSourceMember[] = [
      ...databaseMembers,
      ...STAFF_DIRECTORY_ADDITIONS.filter((member) => !databaseSlugs.has(member.slug)).map((member) => ({
        ...member,
        secondary_roles: [...member.secondary_roles],
        current_real_team_id: null,
        real_contract_end_year: null,
        image_url: null,
        is_available: true,
        is_generated: false,
        is_active: true,
        profile_confidence: "medium",
      })),
    ];
    const zaheerId = members.find((member) => member.slug === "zaheer-khan")?.id;
    const morganId = members.find((member) => member.slug === "eoin-morgan")?.id;
    const miMembers = members.filter(member => Object.hasOwn(MI_STARTING_ROLES, member.slug));
    if (!id && miMembers.length !== Object.keys(MI_STARTING_ROLES).length) {
      throw new Error("Mumbai Indians' starting staff profiles are incomplete.");
    }
    const miIds = new Set(miMembers.map(member => member.id));
    const startingAssignments: import("@/lib/logic/staffContracts").StaffStartingAssignment[] = assignmentsResult.data ?? [];
    const assignments = startingAssignments
      .filter((assignment) => (assignment.staff_id !== morganId || assignment.team_id !== "CSK")
        && assignment.staff_id !== zaheerId && assignment.team_id !== "MI" && !miIds.has(assignment.staff_id));
    if (zaheerId) assignments.push({ staff_id: zaheerId, team_id: "CSK", role: "head_coach", start_season: 2026 });
    for (const member of miMembers) {
      assignments.push({ staff_id: member.id, team_id: "MI", role: MI_STARTING_ROLES[member.slug], start_season: 2027 });
    }
    return NextResponse.json({
      members: members.filter(member => !id || member.id === id).map((member) => {
        const contract = getStaffContractSeed(member.slug);
        const staffTraits = traitsByStaff.get(member.id) ?? member.staff_traits ?? {};
        const miRole = miIds.has(member.id) ? MI_STARTING_ROLES[member.slug] : null;
        const wasWithMi = member.current_real_team_id === "MI" || startingAssignments.some(
          assignment => assignment.staff_id === member.id && assignment.team_id === "MI",
        );
        const currentTeamId = miRole ? "MI" : wasWithMi ? null
          : member.slug === "eoin-morgan" && member.current_real_team_id === "CSK" ? null
          : member.slug === "zaheer-khan" ? "CSK" : member.current_real_team_id;
        const contractStart = miRole && member.slug !== "sachin-tendulkar" ? 2027
          : wasWithMi && !miRole ? null : contract?.appointmentYear ?? null;
        const contractEnd = wasWithMi && !miRole ? null : contract?.contractEndYear ?? null;
        const traitLabels = Object.entries(staffTraits)
          .filter(([, value]) => value === true)
          .map(([trait]) => trait);
        const traitPreferences = Object.fromEntries(Object.entries(staffTraits).filter(([, value]) => typeof value === "number"));
        return {
          ...member,
          primary_role: miRole ?? member.primary_role,
          secondary_roles: miRole && miRole !== member.primary_role
            ? Array.from(new Set([member.primary_role, ...(member.secondary_roles ?? [])])).filter(role => role !== miRole)
            : member.secondary_roles,
          current_real_team_id: currentTeamId,
          affinity_profile: resolveStaffAffinityProfile({
            slug: member.slug,
            country: member.country,
            currentTeamId,
          }),
          contract_start_year: contractStart,
          contract_end_year: contractEnd,
          contract_status: contractStart == null ? "uncontracted" : contractEnd == null ? "rolling" : "fixed_term",
          coaching_attributes: {
          batting: member.batting_coaching,
          pace_bowling: member.pace_bowling_coaching,
          spin_bowling: member.spin_bowling_coaching,
          fielding: member.fielding_coaching,
          wicketkeeping: member.wicketkeeping_coaching,
          technical_coaching: member.technical_coaching,
          tactical_knowledge: member.tactical_knowledge,
          player_development: member.player_development,
          youth_development: member.youth_development,
          judging_ability: member.judging_ability,
          judging_potential: member.judging_potential,
          man_management: member.man_management,
          motivation: member.motivation,
          },
          role_ratings: calculateStaffRoleRatings(member),
          traits: traitLabels,
          trait_preferences: traitPreferences,
          staff_traits: staffTraits,
        };
      }),
      assignments: id ? assignments.filter(assignment => assignment.staff_id === id) : assignments,
    });
  } catch (error) {
    console.error("API error fetching staff:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to load staff" },
      { status: 500 },
    );
  }
}

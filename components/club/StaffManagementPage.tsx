"use client";
import { formatDisplayDate } from "@/lib/logic/displayDate";
import ProfileLoading from "@/components/shared/ProfileLoading";
import { useTeamProfileNavigation } from "@/components/team/TeamProfileNavigationShell";

import { Children, cloneElement, isValidElement, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { generatedStaffFace } from "@/lib/logic/playerToStaffConversion";
import { playerFaceRecipe } from "@/lib/logic/regenFace";
import { ArrowDown, ArrowUp, ArrowUpDown, Bot, BriefcaseBusiness, Lock, Pencil, RefreshCw, Settings2, UserMinus, UserPlus, UsersRound, X } from "lucide-react";

import ExpandableProfileTile from "@/components/player/ExpandableProfileTile";
import { useEditorAccess } from "@/lib/store/editorAccessStore";
import type { Team } from "@/lib/types";
import { useGameStore } from "@/lib/store/gameStore";
import { calculateInitialStaffNegotiationPatience, calculateStaffMoveInterest, calculateStaffRecruitmentInterest, calculateStaffRenewalInterest, calculateStaffSalaryDemand, createStaffNegotiationSession, evaluateStaffNegotiationRound, matchesStaffCounterPackage } from "@/lib/logic/staffNegotiations";
import { getStaffClubAffinity, type StaffAffinityProfile, type StaffClubAffinity } from "@/lib/data/staffAffinities";
import { addDaysToDateKey } from "@/lib/logic/careerCalendar";
import { getCachedStaffDirectory, loadStaffDirectory, loadStaffMember } from "@/lib/logic/staffDirectoryClient";
import { staffAgeOnDate } from "@/lib/logic/staffRatings";
import { relationshipProfileLabel, relationshipsForPerson } from "@/lib/logic/careerRelationships";
import { getStaffPreferenceColor, getStaffRatingColor } from "@/lib/theme/staffRatingColors";
import { NationalTeamFlag } from "@/components/shared/NationalTeamFlag";
import { internationalTeamName } from "@/lib/logic/international";
import { staffContractOfferIssue, staffPoachingCompensation, type CareerStaffContract } from "@/lib/logic/staffContracts";
import { staffRolesAreCompatible } from "@/lib/logic/staffRoleRules";
import type { ProfileModalMatch } from "@/components/player/PlayerProfileModal";

const StaffEditorModal = dynamic(() => import("@/components/club/StaffEditorModal").then(module => module.StaffEditorModal));
const StaffPortrait = dynamic(() => import("@/components/shared/RegenFacePortrait"), { ssr: false });

const nationalEmployer = (contract?: CareerStaffContract) => contract?.nationalTeamId
  ? `${internationalTeamName(contract.nationalTeamId)} ${contract.nationalFormat === "test" ? "Test" : "T20"}`
  : null;

interface StaffMember extends Record<string, unknown> {
  id: string;
  full_name: string;
  known_as: string | null;
  primary_role: string;
  secondary_roles: string[];
  current_real_team_id: string | null;
  date_of_birth: string | null;
  current_ability: number | null;
  potential_ability: number | null;
  is_available?: boolean;
  role_ratings?: Record<string, number>;
  affinity_profile?: StaffAffinityProfile;
}
interface StartingAssignment {
  staff_id: string;
  team_id: string;
  role: string;
  start_season: number;
}

interface StaffResponse {
  members: StaffMember[];
  assignments: StartingAssignment[];
  error?: string;
}

interface PersonnelRelationship {
  dynamic_id: number;
  dynamic_type_name: string;
  rating: number;
  partner_name: string;
  partner_type: "player" | "staff";
  partner_id: string;
  partner_role: string;
  subject_reason: string;
  story: string | null;
}

import { PlayerProfileEntry as LinkedPlayerProfile } from "@/components/player/PlayerProfileEntry";

interface StaffManagementPageProps {
  teams: Team[];
  mode?: "club" | "league";
  initialStaffSlug?: string | null;
  customFixtures?: ProfileModalMatch[];
}

type StaffMarketSortKey = "staff_member" | "role_fit" | "ca" | "pa" | "interest" | "demand" | "club_link" | "budget" | "status";
const STAFF_COLUMNS: StaffMarketSortKey[] = ["staff_member", "role_fit", "ca", "pa", "club_link", "interest", "demand", "budget", "status"];
const DEFAULT_STAFF_COLUMN_ORDER: StaffMarketSortKey[] = ["staff_member", "status", "role_fit", "ca", "pa", "club_link", "interest", "demand", "budget"];
const STAFF_COLUMN_WIDTHS = ["minmax(0,1fr)", "minmax(0,1fr)", "2.25rem", "2.25rem", "minmax(0,1fr)", "minmax(0,.85fr)", "minmax(0,.75fr)", "minmax(0,.5fr)", "minmax(0,.7fr)"];
const STAFF_COLUMN_STORAGE = "ipl-staff-market-column-order";
const STAFF_COLUMN_VISIBILITY_STORAGE = "ipl-staff-market-hidden-columns";
const STAFF_COLUMN_LABELS: Record<StaffMarketSortKey, string> = { staff_member: "Staff member", status: "Status", role_fit: "Role / fit", ca: "CA", pa: "PA", club_link: "Club link", interest: "Interest", demand: "Demand", budget: "Budget" };
function StaffMarketCells({ order, children }: { order: StaffMarketSortKey[]; children: ReactNode }) {
  return Children.toArray(children).map((child, index) => !order.includes(STAFF_COLUMNS[index]) ? null : isValidElement<{ style?: CSSProperties }>(child)
    ? cloneElement(child, { key: STAFF_COLUMNS[index], style: { ...child.props.style, gridColumn: order.indexOf(STAFF_COLUMNS[index]) + 1, gridRow: 1 } })
    : child);
}
type StaffMarketSortDirection = "asc" | "desc";

const TEAM_ORDER = ["CSK", "MI", "RCB", "KKR", "RR", "SRH", "GT", "PBKS", "LSG", "DC"];

const ROLE_ORDER = [
  "head_coach",
  "mentor",
  "assistant_coach",
  "batting_coach",
  "spin_bowling_coach",
  "pace_bowling_coach",
  "fielding_coach",
  "wicketkeeping_coach",
  "coach",
];

const humanizeValue = (value: string) => {
  const readable = value.replace(/_/g, " ").trim();
  return readable ? readable.charAt(0).toUpperCase() + readable.slice(1) : readable;
};

const roleLabel = (role: string) => humanizeValue(role);

const ratingForRole = (member: StaffMember, role: string) => (
  member.role_ratings?.[role] ?? member.current_ability
);

const formatSalary = (value: unknown): string => typeof value === "number"
  ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value)
  : String(value ?? "Not recorded");

const formatCompactSalary = (value: unknown): string => {
  if (typeof value !== "number") return String(value ?? "Not recorded");

  const absoluteValue = Math.abs(value);
  const unit = absoluteValue >= 10_000_000
    ? { divisor: 10_000_000, suffix: "Cr" }
    : { divisor: 100_000, suffix: "L" };
  const conciseValue = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value / unit.divisor);

  return `\u20B9${conciseValue}${unit.suffix}`;
};

const initials = (name: string) => name
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part.charAt(0).toUpperCase())
  .join("");

const fieldLabel = (field: string) => field
  .replace(/_/g, " ")
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const HUMANIZED_VALUE_FIELDS = new Set([
  "primary_role",
  "secondary_roles",
  "role",
  "coaching_philosophy",
  "preferred_team_strategy",
  "personality",
  "profile_confidence",
  "employment_status",
]);

const formatFieldValue = (value: unknown, field?: string): string => {
  if (value === null || value === undefined || value === "") return "Not recorded";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.length > 0 ? value.map((item) => formatFieldValue(item, field)).join(", ") : "None";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  if (typeof value === "string" && (HUMANIZED_VALUE_FIELDS.has(field ?? "") || value.includes("_"))) {
    return humanizeValue(value);
  }
  return String(value);
};

function StaffProfileRedirect({ staffId, onClose }: { staffId: string; onClose: () => void }) {
  const openProfile = useTeamProfileNavigation();
  const openProfileRef = useRef(openProfile);
  openProfileRef.current = openProfile;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const origin = new URL(window.location.href);
    origin.searchParams.delete("staffProfile");
    const returnTo = origin.pathname + origin.search;
    closeRef.current();
    openProfileRef.current(`/game/staff/${encodeURIComponent(staffId)}?returnTo=${encodeURIComponent(returnTo)}`);
  }, [staffId]);
  return <ProfileLoading kind="staff" />;
}

function StaffProfileModal(props: Parameters<typeof StaffProfileContent>[0]) {
  return props.page ? <StaffProfileContent {...props} /> : <StaffProfileRedirect staffId={props.member.id} onClose={props.onClose} />;
}

function StaffProfileContent({
  page = false,
  member,
  assignment,
  team,
  allowContractActions,
  customFixtures,
  onClose,
}: {
  page?: boolean;
  member: StaffMember;
  assignment: StartingAssignment;
  team?: Team;
  allowContractActions: boolean;
  customFixtures?: ProfileModalMatch[];
  onClose: () => void;
}) {
  const teams = useGameStore((state) => state.teams);
  const careerStaff = useGameStore((state) => state.careerStaff);
  const careerRelationships = useGameStore((state) => state.careerRelationships);
  const players = useGameStore((state) => state.players);
  const retiredPlayerSnapshots = useGameStore((state) => state.retiredPlayerSnapshots);
  const userTeamId = useGameStore((state) => state.userTeamId);
  const currentSeason = useGameStore((state) => state.currentSeason);
  const currentDate = useGameStore((state) => state.currentDate);
  const appointStaffMember = useGameStore((state) => state.appointStaffMember);
  const renewStaffMember = useGameStore((state) => state.renewStaffMember);
  const releaseStaffMember = useGameStore((state) => state.releaseStaffMember);
  const poachStaffMember = useGameStore((state) => state.poachStaffMember);
  const setStaffNegotiationCooldown = useGameStore((state) => state.setStaffNegotiationCooldown);
  const setStaffNegotiationSession = useGameStore((state) => state.setStaffNegotiationSession);
  const careerContract = careerStaff.contracts[member.id];
  const staffOverride = useGameStore((state) => state.staffOverrides[member.id]);
  const frozenStaffAttributes = useGameStore((state) => state.frozenStaffAttributes[member.id]);
  const isEdited = Boolean(
    (staffOverride && Object.keys(staffOverride).length > 0)
    || (frozenStaffAttributes && Object.keys(frozenStaffAttributes).length > 0),
  );
  const [isEditing, setIsEditing] = useState(false);
  const { enabled: editorEnabled } = useEditorAccess();
  useEffect(() => { if (!editorEnabled) setIsEditing(false); }, [editorEnabled]);
  const relationshipSlug = careerContract?.staffSlug ?? String(member.slug ?? member.id);
  const relationships = useMemo<PersonnelRelationship[]>(() => relationshipsForPerson(
    careerRelationships, players, careerStaff,
    { kind: "staff", id: relationshipSlug, name: String(member.full_name ?? relationshipSlug) },
  ).map(({ record, partner, description }, index) => ({
    dynamic_id: index,
    dynamic_type_name: relationshipProfileLabel(record),
    rating: record.rating,
    partner_name: partner.name,
    partner_type: partner.kind,
    partner_id: partner.kind === "staff" ? Object.values(careerStaff.contracts).find((contract) => contract.staffSlug === partner.id)?.staffId ?? "" : partner.id,
    partner_role: partner.kind === "staff" ? "Staff" : "Player",
    subject_reason: description,
    story: null,
  })), [careerRelationships, players, careerStaff, relationshipSlug, member.full_name]);
  const negotiationCooldownUntil = careerStaff.negotiationCooldowns[member.id];
  const negotiationCoolingDown = Boolean(negotiationCooldownUntil && currentDate < negotiationCooldownUntil);
  const isFreeAgent = careerContract?.status === "free_agent";
  const isUserStaff = careerContract?.status === "contracted" && careerContract.teamId === userTeamId;
  const isOtherClubStaff = careerContract?.status === "contracted" && careerContract.teamId !== userTeamId;
  const [contractAction, setContractAction] = useState<"hire" | "poach" | "renew" | null>(null);
  const [offerRoles, setOfferRoles] = useState<string[]>([member.primary_role]);
  const [offerPrimaryRole, setOfferPrimaryRole] = useState(member.primary_role);
  const [offerEndSeason, setOfferEndSeason] = useState(String(currentSeason + 2));
  const [offerSalary, setOfferSalary] = useState(() => String(((member.salary_expectation as number | null) ?? 10_000_000) / 10_000_000));
  const [contractMessage, setContractMessage] = useState<string | null>(null);
  const [staffCounterOffer, setStaffCounterOffer] = useState<number | null>(null);
  const [negotiationPatience, setNegotiationPatience] = useState(70);
  const [negotiationEnded, setNegotiationEnded] = useState(false);
  const [negotiationHasStarted, setNegotiationHasStarted] = useState(false);
  const [showNegotiationExitWarning, setShowNegotiationExitWarning] = useState(false);
  const [showTerminationConfirm, setShowTerminationConfirm] = useState(false);
  const traitsRowRef = useRef<HTMLDivElement>(null);
  const traitsContentRef = useRef<HTMLDivElement>(null);
  const [traitsScale, setTraitsScale] = useState(1);
  const [linkedStaffId, setLinkedStaffId] = useState<string | null>(null);
  const [linkedPlayerId, setLinkedPlayerId] = useState<string | null>(null);
  const [relationshipTooltip, setRelationshipTooltip] = useState<{ text: string; left: number; top: number; below: boolean } | null>(null);
  const showRelationshipTooltip = (element: HTMLElement, text: string) => {
    const bounds = element.getBoundingClientRect();
    setRelationshipTooltip({
      text,
      left: Math.max(12, Math.min(bounds.left, window.innerWidth - 332)),
      top: bounds.top >= 100 ? bounds.top - 6 : bounds.bottom + 6,
      below: bounds.top < 100,
    });
  };
  useEffect(() => setRelationshipTooltip(null), [member.id, linkedStaffId, linkedPlayerId]);
  const savedNegotiation = careerStaff.activeNegotiations[member.id];
  const persistedNegotiation = useMemo(() => {
    const agreed = savedNegotiation?.rounds.at(-1)?.offered;
    const completed = careerContract?.status === "contracted" && careerContract.teamId === savedNegotiation?.teamId
      && agreed && careerContract.annualSalary === agreed.annualSalary && careerContract.endSeason === agreed.endSeason
      && careerContract.primaryRole === agreed.primaryRole && careerContract.roles.length === agreed.roles.length
      && agreed.roles.every(role => careerContract.roles.includes(role));
    // Older saves may have recorded acceptance before a transfer failed to complete.
    return savedNegotiation?.status === "accepted" && agreed && !completed
      ? { ...savedNegotiation, status: "active" as const, latestCounter: agreed }
      : savedNegotiation;
  }, [savedNegotiation, careerContract]);
  useEffect(() => {
    if (!contractAction || persistedNegotiation?.status !== "active" || persistedNegotiation.action !== contractAction) return;
    setNegotiationPatience(persistedNegotiation.patience);
    setStaffCounterOffer(persistedNegotiation.latestCounter?.annualSalary ?? null);
    setNegotiationHasStarted(persistedNegotiation.rounds.length > 0);
  }, [contractAction, persistedNegotiation]);
  const rawCoachingObj = (member.coaching_attributes && typeof member.coaching_attributes === "object" ? member.coaching_attributes : null)
    ?? careerContract?.coachingAttributes
    ?? null;
  const coachingAttributes = rawCoachingObj
    ? Object.entries(rawCoachingObj as Record<string, number>).filter(([, val]) => val !== null && val !== undefined && typeof val === "number")
    : [];
  const rawTraits = (Array.isArray(member.traits) && member.traits.length > 0 ? member.traits : null)
    ?? (careerContract as any)?.traits
    ?? null;
  const traits = Array.isArray(rawTraits) && rawTraits.length > 0
    ? rawTraits.map(String)
    : [
        ...(Number(member.reputation ?? 5) >= 7 ? ["Natural Leader", "Player Motivator"] : []),
        ...(member.primary_role === "batting_coach" ? ["Role Specialist", "Hands-on Coach"] : []),
        ...(member.primary_role === "pace_bowling_coach" || member.primary_role === "spin_bowling_coach" ? ["Role Specialist", "Tactical Innovator"] : []),
        ...(member.primary_role === "head_coach" ? ["Tactical Innovator", "Hands-on Coach"] : []),
        "Disciplinarian",
        "Youth Developer",
      ].slice(0, 3);

  useEffect(() => {
    const row = traitsRowRef.current;
    const content = traitsContentRef.current;
    if (!row || !content) return;
    const fitTraits = () => setTraitsScale(Math.min(1, row.clientWidth / Math.max(1, content.offsetWidth)));
    const observer = new ResizeObserver(fitTraits);
    observer.observe(row);
    observer.observe(content);
    fitTraits();
    return () => observer.disconnect();
  }, [traits]);

  const rawTraitPrefs = (member.trait_preferences && typeof member.trait_preferences === "object" ? member.trait_preferences : null)
    ?? (careerContract as any)?.traitPreferences
    ?? {
      batting_aggression: 60,
      bowling_attack_bias: 60,
      youth_trust: 55,
      spin_preference: member.primary_role === "spin_bowling_coach" ? 75 : 50,
      pace_preference: member.primary_role === "pace_bowling_coach" ? 75 : 50,
      data_analytics_reliance: 55,
    };

  const loyaltyPreference = typeof member.loyalty === "number" ? member.loyalty : careerContract?.loyalty;
  const traitPreferences = [
    ...Object.entries(rawTraitPrefs as Record<string, number>)
      .filter(([key, val]) => key !== "loyalty" && typeof val === "number")
      .sort((left, right) => right[1] - left[1])
      .slice(0, 8),
    ...(typeof loyaltyPreference === "number" ? [["loyalty", loyaltyPreference] as [string, number]] : []),
  ].sort((left, right) => right[1] - left[1]);
  const roleRatings = Object.entries(member.role_ratings ?? {})
    .sort((left, right) => right[1] - left[1]);
  const topRoleRatings = roleRatings.slice(0, 3);
  const otherRoleRatings = roleRatings.slice(3);
  const profileAge = staffAgeOnDate(member.date_of_birth, currentDate);
  const generated = careerStaff.generatedProfiles[member.id];
  const sourceId = generated?.source_player_id;
  const staffFace = generated && sourceId && (generated.faceRecipe
    ?? playerFaceRecipe(players[sourceId] ?? retiredPlayerSnapshots[sourceId] ?? {})
    ?? generatedStaffFace(sourceId, String(member.country ?? "")));
  const profileCountry = member.country
    ? (member.affinity_profile?.homeRegion ? `${member.country} (${member.affinity_profile.homeRegion})` : String(member.country))
    : null;
  const normalizedOfferRoles = [
    offerPrimaryRole,
    ...offerRoles.filter((role) => role !== offerPrimaryRole && staffRolesAreCompatible([offerPrimaryRole, role])),
  ].slice(0, 2);
  const offerSecondaryRole = normalizedOfferRoles[1] ?? "";
  const offeredSalaryRupees = Math.max(0, Math.round(Number(offerSalary || 0) * 10_000_000));
  const selectedRoleRating = Number(careerContract?.roleRatings[offerPrimaryRole] ?? member.role_ratings?.[offerPrimaryRole] ?? careerContract?.currentAbility ?? member.current_ability ?? 50);
  const liveSalaryExpectation = careerContract?.annualSalary ?? Number(member.salary_expectation ?? 0);
  const currentAffinity = careerContract?.teamId ? getStaffClubAffinity(careerContract.affinityProfile, careerContract.teamId) : careerContract?.nationalTeamId ? 45 : 0;
  const destinationAffinity = careerContract ? getStaffClubAffinity(careerContract.affinityProfile, userTeamId) : 0;
  const remainingContractSeasons = careerContract?.endSeason == null ? 1 : Math.max(0, careerContract.endSeason - currentSeason + 1);
  const salaryDemand = calculateStaffSalaryDemand({
    salaryExpectation: liveSalaryExpectation,
    reputation: careerContract?.reputation ?? Number(member.reputation ?? 0),
    roleRating: selectedRoleRating,
    roleCount: normalizedOfferRoles.length,
    offeredRoles: normalizedOfferRoles,
    offeredRoleRatings: { ...member.role_ratings, ...careerContract?.roleRatings },
    startSeason: currentSeason,
    endSeason: offerEndSeason === "rolling" ? null : Number(offerEndSeason),
    poaching: contractAction === "poach",
    nationalTeamAppointment: Boolean(careerContract?.nationalTeamId),
    currentPrimaryRole: careerContract?.primaryRole ?? member.primary_role,
    offeredPrimaryRole: offerPrimaryRole,
    incumbentRenewal: contractAction === "renew",
    currentRoleCount: careerContract?.roles.length ?? 1,
    loyalty: careerContract?.loyalty ?? Number(member.loyalty ?? 50),
    ambition: careerContract?.ambition ?? Number(member.ambition ?? 50),
    adaptability: careerContract?.adaptability ?? Number(member.adaptability ?? 50),
    currentAffinity,
    destinationAffinity,
    remainingContractSeasons,
  });
  const negotiationPatienceFor = (action: "hire" | "poach" | "renew") => calculateInitialStaffNegotiationPatience({
    salaryExpectation: liveSalaryExpectation,
    reputation: careerContract?.reputation ?? Number(member.reputation ?? 0),
    roleRating: selectedRoleRating,
    roleCount: normalizedOfferRoles.length,
    startSeason: currentSeason,
    endSeason: offerEndSeason === "rolling" ? null : Number(offerEndSeason),
    poaching: action === "poach",
    nationalTeamAppointment: Boolean(careerContract?.nationalTeamId),
    incumbentRenewal: action === "renew",
    loyalty: careerContract?.loyalty ?? Number(member.loyalty ?? 50),
    ambition: careerContract?.ambition ?? Number(member.ambition ?? 50),
    adaptability: careerContract?.adaptability ?? Number(member.adaptability ?? 50),
    currentAffinity,
    destinationAffinity,
    remainingContractSeasons,
  });
  const userFinance = careerStaff.financesByTeam[userTeamId];
  const availableBudget = Math.max(0, (userFinance?.annualBudget ?? 0) - (userFinance?.committedSalary ?? 0));
  const maximumNegotiationSalary = availableBudget + (contractAction === "renew" ? careerContract?.annualSalary ?? 0 : 0);
  const transferCompensation = contractAction === "poach" && careerContract ? staffPoachingCompensation(careerContract, currentSeason) : 0;

  const submitContractOffer = () => {
    if (!contractAction) return;
    if (negotiationCoolingDown) {
      setContractMessage(`Negotiations are unavailable until ${formatDisplayDate(negotiationCooldownUntil)}.`);
      return;
    }
    const proposedPackage = { annualSalary: offeredSalaryRupees, primaryRole: offerPrimaryRole, roles: normalizedOfferRoles, endSeason: offerEndSeason === "rolling" ? null : Number(offerEndSeason) };
    const validationInput = { ...proposedPackage, staffId: member.id, teamId: userTeamId, action: contractAction, season: currentSeason, date: currentDate };
    const issue = staffContractOfferIssue(useGameStore.getState().careerStaff, validationInput);
    if (issue) {
      setContractMessage(issue);
      return;
    }
    setNegotiationHasStarted(true);
    const negotiationProfile = {
      salaryExpectation: liveSalaryExpectation,
      reputation: careerContract?.reputation ?? Number(member.reputation ?? 0),
      roleRating: selectedRoleRating,
      roleCount: normalizedOfferRoles.length,
      offeredRoles: normalizedOfferRoles,
      offeredRoleRatings: { ...member.role_ratings, ...careerContract?.roleRatings },
      startSeason: currentSeason,
      endSeason: offerEndSeason === "rolling" ? null : Number(offerEndSeason),
      poaching: contractAction === "poach",
      nationalTeamAppointment: Boolean(careerContract?.nationalTeamId),
      currentPrimaryRole: careerContract?.primaryRole ?? member.primary_role,
      offeredPrimaryRole: offerPrimaryRole,
      incumbentRenewal: contractAction === "renew",
      currentRoleCount: careerContract?.roles.length ?? 1,
      loyalty: careerContract?.loyalty ?? Number(member.loyalty ?? 50),
      ambition: careerContract?.ambition ?? Number(member.ambition ?? 50),
      adaptability: careerContract?.adaptability ?? Number(member.adaptability ?? 50),
      currentAffinity,
      destinationAffinity,
      remainingContractSeasons,
    };
    const currentSession = persistedNegotiation?.status === "active" && persistedNegotiation.action === contractAction
      ? persistedNegotiation
      : createStaffNegotiationSession({ ...negotiationProfile, staffId: member.id, teamId: userTeamId, action: contractAction, openedOn: currentDate });
    const evaluation = evaluateStaffNegotiationRound(currentSession, {
      ...negotiationProfile,
      currentDate,
      offeredPackage: {
        annualSalary: offeredSalaryRupees,
        primaryRole: offerPrimaryRole,
        roles: normalizedOfferRoles,
        endSeason: offerEndSeason === "rolling" ? null : Number(offerEndSeason),
      },
    });
    const matchedCounter = matchesStaffCounterPackage(currentSession, {
      annualSalary: offeredSalaryRupees, primaryRole: offerPrimaryRole, roles: normalizedOfferRoles,
      endSeason: offerEndSeason === "rolling" ? null : Number(offerEndSeason),
    });
    if (evaluation.accepted) {
      const completionIssue = staffContractOfferIssue(useGameStore.getState().careerStaff, validationInput, true);
      if (completionIssue) { setContractMessage(completionIssue); return; }
    }
    setStaffNegotiationSession(member.id, evaluation.session);
    if (evaluation.accepted && !matchedCounter && contractAction === "renew" && careerContract) {
      const renewalInterest = calculateStaffRenewalInterest({
        loyalty: careerContract.loyalty, ambition: careerContract.ambition,
        adaptability: careerContract.adaptability, clubAffinity: currentAffinity,
        currentSalary: careerContract.annualSalary, offeredSalary: offeredSalaryRupees,
        remainingContractSeasons,
      });
      if (!renewalInterest.interested) {
        setNegotiationEnded(true);
        setStaffNegotiationSession(member.id, { ...evaluation.session, status: "failed" });
        setStaffNegotiationCooldown(member.id, addDaysToDateKey(currentDate, 14));
        setContractMessage("The staff member has rejected renewal and will consider their future.");
        return;
      }
    }
    if (evaluation.accepted && !matchedCounter && contractAction === "poach" && careerContract) {
      const moveInterest = calculateStaffMoveInterest({
        loyalty: careerContract.loyalty, ambition: careerContract.ambition,
        adaptability: careerContract.adaptability, currentAffinity, destinationAffinity,
        currentSalary: careerContract.annualSalary, offeredSalary: offeredSalaryRupees,
        currentRoleRating: careerContract.roleRatings[careerContract.primaryRole] ?? careerContract.currentAbility,
        offeredRoleRating: selectedRoleRating, currentPrimaryRole: careerContract.primaryRole,
        offeredPrimaryRole: offerPrimaryRole, remainingContractSeasons,
        nationalTeamAppointment: Boolean(careerContract.nationalTeamId),
      });
      if (!moveInterest.interested) {
        setNegotiationEnded(true);
        setStaffNegotiationSession(member.id, { ...evaluation.session, status: "failed" });
        setStaffNegotiationCooldown(member.id, addDaysToDateKey(currentDate, 14));
        setContractMessage("The staff member has rejected the approach for sporting and personal reasons.");
        return;
      }
    }
    if (!evaluation.accepted) {
      setNegotiationPatience(evaluation.patienceAfter);
      setStaffCounterOffer(evaluation.counterPackage?.annualSalary ?? null);
      setNegotiationEnded(evaluation.outcome === "walked-away");
      if (evaluation.outcome === "walked-away") {
        setStaffNegotiationCooldown(member.id, addDaysToDateKey(currentDate, 7));
      }
      setContractMessage(evaluation.outcome === "countered"
        ? `${evaluation.message} ${evaluation.signals.join(" · ")}`
        : `${evaluation.message} ${evaluation.signals.join(" · ")}`);
      return;
    }
    if (offeredSalaryRupees > availableBudget + (contractAction === "renew" ? careerContract?.annualSalary ?? 0 : 0)) {
      setContractMessage("This offer exceeds the club's available annual staff budget.");
      return;
    }
    const endSeason = offerEndSeason === "rolling" ? null : Number(offerEndSeason);
    const contractInput = {
          staffId: member.id,
          teamId: userTeamId,
          roles: normalizedOfferRoles,
          primaryRole: offerPrimaryRole,
          endSeason,
          annualSalary: offeredSalaryRupees,
        };
    const completed = contractAction === "hire"
      ? appointStaffMember(contractInput)
      : contractAction === "poach"
        ? poachStaffMember(contractInput)
        : renewStaffMember({
          staffId: member.id,
          endSeason,
          annualSalary: offeredSalaryRupees,
          roles: normalizedOfferRoles,
          primaryRole: offerPrimaryRole,
        });
    setContractMessage(completed
      ? contractAction === "renew" ? "Contract renewal accepted." : "Contract accepted. The staff member has joined your club."
      : "The contract could not be completed. Check the role, staff budget and available club cash.");
    if (completed) setContractAction(null);
    if (completed) setStaffCounterOffer(null);
    if (completed) setStaffNegotiationSession(member.id, null);
    if (!completed) {
      setStaffNegotiationSession(member.id, currentSession);
      setStaffCounterOffer(currentSession.latestCounter?.annualSalary ?? null);
      setNegotiationHasStarted(currentSession.rounds.length > 0);
      setContractMessage(staffContractOfferIssue(useGameStore.getState().careerStaff, validationInput, true)
        ?? "The contract could not be completed. Your agreed package has been kept; check the staff member's current club and role availability before retrying.");
    }
  };
  const requestNegotiationClose = () => {
    if (negotiationHasStarted && !negotiationEnded) {
      setShowNegotiationExitWarning(true);
      return;
    }
    setContractAction(null);
  };
  const abandonNegotiation = () => {
    setStaffNegotiationCooldown(member.id, addDaysToDateKey(currentDate, 7));
    setShowNegotiationExitWarning(false);
    setNegotiationEnded(true);
    setContractAction(null);
    setStaffNegotiationSession(member.id, null);
  };
  const traitProfileFacts: Array<[string, unknown, string]> = [
    ["Personality", member.personality, "personality"],
    ["Strategy", member.preferred_team_strategy, "preferred_team_strategy"],
    ["Philosophy", member.coaching_philosophy, "coaching_philosophy"],
  ];
  const activeClubId = careerContract
    ? (careerContract.status === "contracted" ? careerContract.teamId : null)
    : member.current_real_team_id;
  const clubAffinities: StaffClubAffinity[] = (careerContract?.affinityProfile?.clubs ?? member.affinity_profile?.clubs ?? [])
    .filter((club) => Boolean(club.teamId) && club.teamId !== "UNSOLD")
    .map((club) => ({
      ...club,
      reasons: [
        ...club.reasons.filter((reason) => reason !== "current_club"),
        ...(club.teamId === activeClubId ? ["current_club" as const] : []),
      ],
    }));
  if (activeClubId && teams[activeClubId] && !clubAffinities.some((club) => club.teamId === activeClubId)) {
    clubAffinities.push({ teamId: activeClubId, strength: 68, reasons: ["current_club"] });
  }

  if (linkedStaffId) return <LinkedStaffProfile staffId={linkedStaffId} customFixtures={customFixtures} onClose={() => setLinkedStaffId(null)} />;
  if (linkedPlayerId) return <LinkedPlayerProfile playerId={linkedPlayerId} customFixtures={customFixtures} onClose={() => setLinkedPlayerId(null)} />;

  return (
    <div
      className={page ? "flex h-full min-h-0 w-full" : "fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5"}
      onMouseDown={page ? undefined : onClose}
    >
      <div
        role={page ? "region" : "dialog"}
        aria-modal={page ? undefined : true}
        aria-label={`${member.full_name} staff profile`}
        className={page ? "flex h-full min-h-0 w-full flex-col overflow-hidden bg-surface" : "flex h-[calc(100vh-1.5rem)] max-h-[97vh] w-full max-w-[96vw] 2xl:max-w-7xl flex-col overflow-hidden rounded-lg border-2 border-border bg-surface shadow-2xl sm:h-[calc(100vh-2.5rem)]"}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b-2 border-border px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            {staffFace ? <div className="size-14 shrink-0 overflow-hidden rounded border border-border">
              <StaffPortrait recipe={staffFace} age={profileAge ?? 40} playerId={sourceId} />
            </div> : <div
              className="flex size-14 shrink-0 items-center justify-center rounded-full font-anton text-xl"
              style={{ backgroundColor: team?.primaryColor ?? "var(--accent)", color: team?.textColor ?? "#fff" }}
            >
              {initials(member.full_name)}
            </div>}
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-space-mono text-[9px] font-bold uppercase tracking-wider text-text-secondary">
                Staff profile
                {isEdited && (
                  <span
                    className="rounded-[2px] border border-accent/60 bg-accent/10 px-1.5 py-0.5 font-space-mono text-[8px] font-bold uppercase tracking-normal text-accent"
                    title="This staff member has manual edits or frozen ratings in this save"
                  >
                    Edited
                  </span>
                )}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="min-w-0 font-anton text-2xl uppercase leading-tight text-text-primary sm:text-3xl">{member.full_name}</h2>
                {(profileCountry || profileAge !== null) && (
                  <div className="flex flex-col font-space-mono text-[9px] font-bold uppercase leading-tight tracking-wider text-text-secondary">
                    {profileCountry && <span>{profileCountry}</span>}
                    {profileAge !== null && <span>{profileAge} years old</span>}
                  </div>
                )}
              </div>
              <p className="mt-1 font-space-mono text-[9px] font-bold uppercase tracking-wider text-text-secondary">
                {roleLabel(assignment.role)}{" \u00B7 "}{nationalEmployer(careerContract) ?? team?.name ?? assignment.team_id}
              </p>
            </div>
          </div>

          <div className="flex w-full min-w-0 items-start gap-2 xl:w-auto">
            <div className={`grid min-w-0 flex-1 grid-cols-1 gap-2 md:flex-none ${allowContractActions && (isFreeAgent || isUserStaff || isOtherClubStaff) ? "md:grid-cols-[18rem_12rem_20rem]" : "md:grid-cols-[12rem_20rem]"}`}>
            {allowContractActions && (isFreeAgent || isUserStaff || isOtherClubStaff) && (
              <div className="min-h-[3.75rem] rounded-lg border border-border bg-bg px-2 py-1">
                <p className="font-space-mono text-[9px] font-bold uppercase leading-tight tracking-wider text-text-secondary">Contract actions</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {isFreeAgent && (
                    <button type="button" onClick={() => {
                      setOfferRoles([member.primary_role]);
                      setOfferPrimaryRole(member.primary_role);
                      setContractAction("hire");
                      setContractMessage(null);
                      setStaffCounterOffer(null);
                      setNegotiationPatience(negotiationPatienceFor("hire"));
                      setNegotiationEnded(false);
                      setNegotiationHasStarted(false);
                    }} disabled={negotiationCoolingDown} className="flex items-center gap-1.5 rounded bg-accent px-2 py-1 font-space-mono text-[8.5px] font-bold uppercase text-white hover:bg-accent/85 disabled:cursor-not-allowed disabled:opacity-40">
                      <UserPlus size={13} /> {negotiationCoolingDown ? `Available ${formatDisplayDate(negotiationCooldownUntil)}` : "Offer contract"}
                    </button>
                  )}
                  {isUserStaff && (
                    <>
                      <button type="button" onClick={() => {
                        setOfferEndSeason(String(Math.max(currentSeason + 1, careerContract?.endSeason ?? currentSeason + 2)));
                        setOfferSalary(String((careerContract?.annualSalary ?? 10_000_000) / 10_000_000));
                        setOfferRoles(careerContract?.roles?.slice(0, 2) ?? [member.primary_role]);
                        setOfferPrimaryRole(careerContract?.primaryRole ?? member.primary_role);
                        setContractAction("renew");
                        setContractMessage(null);
                        setStaffCounterOffer(null);
                        setNegotiationPatience(negotiationPatienceFor("renew"));
                        setNegotiationEnded(false);
                        setNegotiationHasStarted(false);
                      }} disabled={negotiationCoolingDown} className="rounded bg-accent px-2 py-1 font-space-mono text-[8.5px] font-bold uppercase text-white hover:bg-accent/85 disabled:cursor-not-allowed disabled:opacity-40">
                        {negotiationCoolingDown ? `Available ${formatDisplayDate(negotiationCooldownUntil)}` : "Renew contract"}
                      </button>
                      <button type="button" onClick={() => {
                        setContractAction(null);
                        setContractMessage(null);
                        setShowTerminationConfirm(true);
                      }} className="flex items-center gap-1.5 rounded border border-danger/40 bg-danger/10 px-2 py-1 font-space-mono text-[8.5px] font-bold uppercase text-danger hover:bg-danger/20">
                        <UserMinus size={13} /> Terminate
                      </button>
                    </>
                  )}
                  {isOtherClubStaff && (
                    <button type="button" onClick={() => {
                      const existingRoles = careerContract?.roles?.slice(0, 2) ?? [member.primary_role];
                      setOfferRoles(existingRoles);
                      setOfferPrimaryRole(existingRoles.includes(careerContract?.primaryRole ?? "") ? careerContract!.primaryRole : existingRoles[0]);
                      setContractAction("poach");
                      setContractMessage(null);
                      setStaffCounterOffer(null);
                      setNegotiationPatience(negotiationPatienceFor("poach"));
                      setNegotiationEnded(false);
                      setNegotiationHasStarted(false);
                    }} disabled={negotiationCoolingDown} className="flex items-center gap-1.5 rounded bg-accent px-2 py-1 font-space-mono text-[8.5px] font-bold uppercase text-white hover:bg-accent/85 disabled:cursor-not-allowed disabled:opacity-40">
                      <UserPlus size={13} /> {negotiationCoolingDown ? `Available ${formatDisplayDate(negotiationCooldownUntil)}` : "Approach staff"}
                    </button>
                  )}
                </div>

              </div>
            )}

              <div className="flex h-[3.75rem] min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-bg px-3 py-2">
                <div className="min-w-0">
                  <p className="-translate-y-1.5 font-space-mono text-[9px] font-bold uppercase leading-tight tracking-wider text-text-secondary">Ability</p>
                  <p className="font-anton text-xl leading-none text-text-primary">{ratingForRole(member, member.primary_role) ?? "–"}</p>
                </div>
                <div className="h-6 w-px shrink-0 bg-border" />
                <div className="min-w-0">
                  <p className="-translate-y-1.5 font-space-mono text-[9px] font-bold uppercase leading-tight tracking-wider text-text-secondary">Potential</p>
                  <p className="text-right font-anton text-xl leading-none text-text-primary">{formatFieldValue(member.potential_ability)}</p>
                </div>
              </div>
              <div className="flex h-[3.75rem] min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-bg px-3 py-2">
                <div className="shrink-0">
                  <p className="-translate-y-1.5 whitespace-nowrap font-space-mono text-[9px] font-bold uppercase leading-tight tracking-wider text-text-secondary">Contract Start</p>
                  <p className="font-anton text-xl leading-none text-text-primary">{member.contract_start_year ? formatFieldValue(member.contract_start_year) : "–"}</p>
                </div>
                <div className="h-6 w-px shrink-0 bg-border" />
                <div className="shrink-0">
                  <p className="-translate-y-1.5 whitespace-nowrap font-space-mono text-[9px] font-bold uppercase leading-tight tracking-wider text-text-secondary">Contract End</p>
                  <p className="font-anton text-xl leading-none text-text-primary">
                    {member.contract_end_year ? formatFieldValue(member.contract_end_year) : (member.contract_status === "uncontracted" ? "Free Agent" : "Rolling")}
                  </p>
                </div>
                <div className="h-6 w-px shrink-0 bg-border" />
                <div className="min-w-0">
                  <p className="-translate-y-1.5 whitespace-nowrap font-space-mono text-[9px] font-bold uppercase leading-tight tracking-wider text-text-secondary">Salary</p>
                  <p className="font-anton text-xl leading-none text-text-primary">
                    {formatCompactSalary(member.annual_salary ?? member.salary_expectation)}
                  </p>
                </div>
              </div>
            </div>
            {careerContract && editorEnabled && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="ml-1 flex h-9 shrink-0 items-center gap-1.5 rounded border border-border bg-surface px-3 font-space-mono text-[9px] font-bold uppercase tracking-wider text-text-primary transition-all hover:border-accent hover:bg-accent/5 hover:text-accent"
                title="Edit this staff member's profile, attributes and contract"
              >
                <Pencil size={13} />
                <span>Edit Staff</span>
              </button>
            )}
            <button type="button" onClick={onClose} className="ml-1 flex size-9 shrink-0 items-center justify-center rounded border border-border text-text-primary hover:bg-black/5 dark:hover:bg-white/10" aria-label="Close staff profile">
              <X size={17} />
            </button>
          </div>
          <div ref={traitsRowRef} className="w-full min-w-0 overflow-hidden border-t border-[var(--ink)] pt-3">
            <div ref={traitsContentRef} className="flex w-max flex-nowrap items-center gap-2" style={{ transform: `scale(${traitsScale})`, transformOrigin: "left center" }}>
              {traits.map((trait) => (
                <span key={trait} className="shrink-0 whitespace-nowrap rounded border border-accent/40 !bg-white px-2.5 py-1 font-space-mono text-[8px] font-bold uppercase tracking-wider !text-slate-900">
                  {fieldLabel(trait)}
                </span>
              ))}
            </div>
          </div>
        </header>
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden bg-bg/40 gap-2 p-2 lg:grid-cols-[21.5rem_minmax(0,1fr)] lg:gap-2">
          {/* LEFT SIDEBAR: Club Connections, Contract Actions */}
          <div className="flex min-h-0 flex-col gap-2 overflow-y-auto lg:overflow-hidden">
            <div className="grid min-h-[4.5rem] min-w-0 grid-cols-3 gap-1 rounded border border-border bg-surface p-3">
                {traitProfileFacts.map(([label, value, field]) => (
                  <div key={field} className="min-w-0 rounded border border-border bg-bg p-1.5">
                    <p className="font-space-mono text-[7px] font-bold uppercase leading-tight text-text-secondary">{label}</p>
                    <p className="mt-0.5 break-words text-[9px] font-semibold leading-tight text-text-primary">{formatFieldValue(value, field)}</p>
                  </div>
                ))}
            </div>
            <div className="flex h-[200px] shrink-0 flex-col overflow-hidden rounded border border-border bg-surface p-4">
              <h3 className="mb-2 shrink-0 font-space-mono text-[13px] font-extrabold uppercase tracking-wide text-text-primary">Club connections</h3>
              <div className="min-h-0 flex-1 overflow-y-auto">
              {clubAffinities.length > 0 ? (
                <div className="flex flex-wrap content-start gap-1">
                  {clubAffinities.map((affinity) => (
                    <span key={affinity.teamId} className="max-w-full rounded border border-border bg-bg px-2 py-0.5 font-space-mono text-[8px] font-bold uppercase leading-snug text-text-primary">
                      {affinity.teamId}{" \u00B7 "}{affinity.strength}<span className="ml-1 text-text-secondary">{affinity.reasons.map(fieldLabel).join("\u00B7")}</span>
                    </span>
                  ))}
                </div>
              ) : <p className="text-xs text-text-secondary">No specific IPL club connection recorded.</p>}
              </div>
            </div>

            <ExpandableProfileTile label="personnel relationships" className="h-[294px] w-full shrink-0 lg:h-auto lg:min-h-0 lg:flex-1" expandedWidthMultiplier={1.8} expansionScale={1.9}>
              {(expanded) => (
            <div className="flex h-full min-h-0 flex-col overflow-hidden rounded border border-border bg-surface p-5">
              <h3 className="mb-2 shrink-0 font-space-mono text-[13px] font-extrabold uppercase tracking-wide text-text-primary">Personnel relationships</h3>
              {relationships.length === 0 && !expanded && (
                <p className="text-xs text-text-secondary">No personnel relationships recorded.</p>
              )}
              {(relationships.length > 0 || expanded) && (
                <div className={`flex min-h-0 flex-1 gap-3 ${expanded ? "flex-row" : "flex-col"}`}>
                  {(expanded ? ["player", "staff"] : ["all"]).map((kind) => {
                    const entries = kind === "all" ? relationships : relationships.filter((relationship) => relationship.partner_type === kind);
                    return <div key={kind} className="flex min-h-0 min-w-0 flex-1 flex-col">
                      {expanded && <h4 className="mb-1 shrink-0 border-b border-border pb-1 font-space-mono text-[9px] font-bold uppercase text-text-secondary">{kind === "player" ? "Player relationships" : "Staff relationships"}</h4>}
                      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                      {entries.length === 0 && <p className="text-xs text-text-secondary">No {kind} relationships recorded.</p>}
                  {entries.map((relationship) => {
                    const targetPlayerId = relationship.partner_type === "player"
                      ? players[relationship.partner_id]?.id
                        ?? Object.values(players).find((player) => player.name === relationship.partner_name)?.id
                        ?? Object.values(retiredPlayerSnapshots).find((snapshot) => snapshot.name === relationship.partner_name)?.id
                      : null;
                    const canOpen = relationship.partner_type === "staff" ? Boolean(relationship.partner_id) : Boolean(targetPlayerId);
                    return (
                      <button
                        key={relationship.dynamic_id}
                        type="button"
                        disabled={!canOpen}
                        className="flex min-h-7 w-full items-center gap-2 rounded border border-border/70 bg-bg px-2 py-0.5 text-left enabled:cursor-pointer enabled:hover:border-accent/60 enabled:hover:bg-accent/5 enabled:focus-visible:outline enabled:focus-visible:outline-2 enabled:focus-visible:outline-accent"
                        aria-label={`${relationship.partner_name}, ${relationship.dynamic_type_name}. ${relationship.subject_reason || "No reason recorded."}`}
                        onClick={() => {
                          setRelationshipTooltip(null);
                          if (relationship.partner_type === "staff") setLinkedStaffId(relationship.partner_id);
                          else if (targetPlayerId) setLinkedPlayerId(targetPlayerId);
                        }}
                        onMouseEnter={(event) => showRelationshipTooltip(event.currentTarget, relationship.subject_reason || "No reason recorded.")}
                        onMouseLeave={() => setRelationshipTooltip(null)}
                        onFocus={(event) => showRelationshipTooltip(event.currentTarget, relationship.subject_reason || "No reason recorded.")}
                        onBlur={() => setRelationshipTooltip(null)}
                      >
                        <span className={expanded ? "flex w-8 shrink-0 items-center justify-center font-anton text-[24px] leading-none text-accent" : "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-accent/70 bg-accent/10 font-anton text-[10px] leading-none text-accent"} aria-label={`Relationship strength ${relationship.rating}`}>
                          {relationship.rating}
                        </span>
                        <span className="flex min-w-0 flex-col leading-tight">
                          <span className="truncate font-space-mono text-[10px] font-bold text-text-primary">{relationship.partner_name}</span>
                          <span className={`truncate font-space-mono uppercase text-accent ${expanded ? "text-[11px]" : "text-[8px]"}`}>{relationship.dynamic_type_name}</span>
                        </span>
                      </button>
                    );
                  })}
                      </div>
                    </div>;
                  })}
                </div>
              )}
            </div>
              )}
            </ExpandableProfileTile>


          </div>

          {/* RIGHT MAIN COLUMN: Top Roles, 3-Column Attributes & Preferences */}
          <div className="flex min-h-0 flex-col gap-2 overflow-hidden">
            {topRoleRatings.length > 0 && (
              <section className="flex shrink-0 flex-col rounded border border-border bg-surface p-5 [@media(max-height:800px)]:p-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h3 className="font-space-mono text-[13px] font-extrabold uppercase tracking-wide text-text-primary">Top coaching positions</h3>
                  <span className="font-space-mono text-[7px] uppercase text-text-secondary">Suitability rating</span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {topRoleRatings.map(([role, rating], index) => {
                    const isPrimary = role === member.primary_role;
                    const isSecondary = !isPrimary && member.secondary_roles?.includes(role);
                    return (
                      <div
                        key={role}
                        className={`relative overflow-hidden rounded-md border p-3 ${isPrimary ? "border-accent bg-accent/10" : "border-border bg-bg"}`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <div className="min-w-0">
                            <p className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">#{index + 1} fit</p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-anton text-sm uppercase leading-tight text-text-primary">{roleLabel(role)}</p>
                              {isPrimary && <span className="rounded border border-accent/50 bg-accent/10 px-1.5 py-0.5 font-space-mono text-[7px] font-bold text-accent">Primary Role</span>}
                              {isSecondary && <span className="rounded border border-border bg-surface px-1.5 py-0.5 font-space-mono text-[7px] font-bold text-text-secondary">Secondary Role</span>}
                            </div>
                          </div>
                          <span className="shrink-0 font-anton text-2xl tabular-nums leading-none text-text-primary">{rating}</span>
                        </div>
                        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-border">
                          <div className="h-full rounded-full bg-accent" style={{ width: `${rating}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                {otherRoleRatings.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {otherRoleRatings.map(([role, rating]) => (
                      <span key={role} className="rounded border border-border/70 bg-bg px-2.5 py-1 font-space-mono text-[8px] font-bold uppercase text-text-secondary">
                        {roleLabel(role)}
                        {role === member.primary_role && <span className="ml-1 rounded border border-accent/50 bg-accent/20 px-1 py-0.5 text-[7px] font-bold leading-none text-text-primary" title="Primary role" aria-label="Primary role">{"1\u00B0 Role"}</span>}
                        {role !== member.primary_role && member.secondary_roles?.includes(role) && <span className="ml-1 rounded border border-gold/50 bg-gold/20 px-1 py-0.5 text-[7px] font-bold leading-none text-text-primary" title="Secondary role" aria-label="Secondary role">{"2\u00B0 Role"}</span>}
                        <strong className="ml-1 text-text-primary">{rating}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </section>
            )}

            {coachingAttributes.length > 0 && (() => {
              const attrMap = new Map<string, number>(coachingAttributes as [string, number][]);

              const coachingKeys = [
                "batting",
                "batting_coaching",
                "pace_bowling",
                "pace_bowling_coaching",
                "spin_bowling",
                "spin_bowling_coaching",
                "fielding",
                "fielding_coaching",
                "wicketkeeping",
                "wicketkeeping_coaching",
              ];

              const knowledgeKeys = [
                "tactical_knowledge",
                "tactical",
                "technical",
                "technical_coaching",
                "judging_ability",
                "judging_potential",
              ];

              const managerialKeys = [
                "man_management",
                "motivation",
                "player_development",
                "youth_development",
              ];

              const renderAttributeRow = (key: string) => {
                const value = attrMap.get(key);
                if (value === undefined || value === null) return null;
                const ratingColor = getStaffRatingColor(value);
                return (
                  <div key={key} className="grid grid-cols-[9.5rem_minmax(0,1fr)_1.75rem] items-center gap-2">
                    <span className="font-space-mono text-[8.5px] font-bold uppercase text-text-secondary whitespace-nowrap" title={fieldLabel(key)}>
                      {key === "tactical_knowledge" ? "Tactical" : fieldLabel(key).replace(" Coaching", "")}
                      {frozenStaffAttributes && `attr:${key}` in frozenStaffAttributes && (
                        <Lock size={8} className="ml-1 inline-block align-middle text-accent" aria-label="Frozen" />
                      )}
                    </span>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#252a34]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(0, Math.min(100, value * 5))}%`,
                          backgroundColor: ratingColor,
                        }}
                      />
                    </div>
                    <span
                      className="text-right font-space-mono text-[10px] font-bold"
                      style={{ color: ratingColor }}
                    >
                      {value}
                    </span>
                  </div>
                );
              };

              const classifiedKeys = new Set([...coachingKeys, ...knowledgeKeys, ...managerialKeys]);
              const otherKeys = Array.from(attrMap.keys()).filter((k) => !classifiedKeys.has(k) && k !== "reputation");

              return (
                <section className="flex shrink-0 flex-col rounded border border-border bg-surface p-5 pt-2 [@media(max-height:800px)]:p-4 [@media(max-height:800px)]:pt-2">
                  <h3 className="mb-2 font-space-mono text-[13px] font-extrabold uppercase tracking-wide text-text-primary">Skills</h3>
                  <div className="grid grid-cols-3 gap-5">
                    <div className="flex flex-col justify-between gap-2 [@media(max-height:800px)]:gap-2">
                      <h4 className="border-b border-border/60 pb-1 font-space-mono text-[12px] font-extrabold uppercase tracking-wider text-accent">
                        Domains
                      </h4>
                      {coachingKeys.map(renderAttributeRow)}
                    </div>

                    <div className="flex flex-col gap-2 [@media(max-height:800px)]:gap-2">
                      <h4 className="border-b border-border/60 pb-1 font-space-mono text-[12px] font-extrabold uppercase tracking-wider text-gold">
                        Knowledge
                      </h4>
                      {knowledgeKeys.map(renderAttributeRow)}
                    </div>

                    <div className="flex flex-col gap-2 [@media(max-height:800px)]:gap-2">
                      <h4 className="border-b border-border/60 pb-1 font-space-mono text-[12px] font-extrabold uppercase tracking-wider text-success">
                        Managerial
                      </h4>
                      {managerialKeys.map(renderAttributeRow)}
                      {otherKeys.map(renderAttributeRow)}
                    </div>
                  </div>
                </section>
              );
            })()}

            {traitPreferences.length > 0 && (
              <section className="flex min-h-0 flex-1 flex-col rounded border border-border bg-surface p-3">
                <h3 className="mb-2 font-space-mono text-[13px] font-extrabold uppercase tracking-wide text-text-primary">Behavioural preferences</h3>
                <div className="grid min-h-0 flex-1 grid-cols-1 content-between gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {traitPreferences.map(([preference, value]) => {
                    const boundedValue = Math.max(0, Math.min(100, value));
                    const preferenceColor = getStaffPreferenceColor(boundedValue);
                    return (
                      <div key={preference} className="grid min-w-0 grid-cols-[minmax(0,1fr)_1.75rem] items-center gap-x-2 gap-y-0.5">
                        <span className="col-span-2 whitespace-normal font-space-mono text-[7px] font-bold uppercase leading-tight text-text-secondary" title={fieldLabel(preference)}>{fieldLabel(preference)}</span>
                        <div className="h-1.5 overflow-hidden rounded-sm border border-border bg-bg shadow-inner">
                          <div className="h-full" style={{ width: `${boundedValue}%`, backgroundColor: preferenceColor }} />
                        </div>
                        <span className="text-right font-space-mono text-[10px] font-bold tabular-nums" style={{ color: preferenceColor }}>{boundedValue}</span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>

        {isEditing && editorEnabled && careerContract && (
          <StaffEditorModal contract={careerContract} onClose={() => setIsEditing(false)} />
        )}
        {contractAction && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm" role="presentation" onMouseDown={requestNegotiationClose}>
            <div role="dialog" aria-modal="true" aria-labelledby="staff-negotiation-title" className="w-full max-w-2xl overflow-hidden rounded-lg border-2 border-accent bg-surface shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
              <div className="flex items-start justify-between gap-4 border-b-2 border-accent/30 bg-accent/10 px-5 py-4">
                <div>
                  <p className="font-space-mono text-[8px] font-bold uppercase tracking-[0.2em] text-accent">Contract negotiation</p>
                  <h3 id="staff-negotiation-title" className="mt-1 font-anton text-2xl uppercase leading-none text-text-primary">{member.full_name}</h3>
                  <p className="mt-2 text-xs text-text-secondary">Build a complete package. Their priorities and minimum position are private, and your conduct across rounds affects the talks.</p>
                </div>
                <button type="button" onClick={requestNegotiationClose} className="flex size-9 shrink-0 items-center justify-center rounded border border-border text-text-primary hover:bg-black/5 dark:hover:bg-white/10" aria-label="Close negotiation"><X size={17} /></button>
              </div>

              <div className="border-b border-border bg-bg/70 px-5 py-3">
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <span className="font-space-mono text-[8px] font-bold uppercase tracking-wider text-text-secondary">Negotiation patience</span>
                  <span className="font-space-mono text-[9px] font-bold tabular-nums" style={{ color: negotiationPatience >= 70 ? "#22c55e" : negotiationPatience >= 40 ? "#3b82f6" : negotiationPatience >= 20 ? "#facc15" : "#ef4444" }}>{negotiationPatience}/100</span>
                </div>
                <div className="h-2 overflow-hidden rounded-sm border border-border bg-surface">
                  <div className="h-full transition-[width] duration-300" style={{ width: `${negotiationPatience}%`, backgroundColor: negotiationPatience >= 70 ? "#22c55e" : negotiationPatience >= 40 ? "#3b82f6" : negotiationPatience >= 20 ? "#facc15" : "#ef4444" }} />
                </div>
                <p className="mt-1.5 font-space-mono text-[7px] uppercase text-text-secondary">Patience reflects the offer gap, role, security, market leverage and negotiating conduct.</p>
                <p className="mt-1 font-space-mono text-[7px] uppercase text-text-secondary">Trust: {persistedNegotiation?.status === "active" ? persistedNegotiation.trust : "Not established"}{persistedNegotiation?.status === "active" ? "/100" : ""}</p>
                {negotiationHasStarted && !negotiationEnded && <p className="mt-1 font-space-mono text-[7px] font-bold uppercase text-accent">Leaving now will fail negotiations and make this staff member unavailable for seven days.</p>}
              </div>

              <div className="grid grid-cols-2 gap-4 px-5 py-5">
                <label className="font-space-mono text-[8px] font-bold uppercase text-text-secondary">
                  Primary role
                  <select value={offerPrimaryRole} onChange={(event) => {
                    const role = event.target.value;
                    setOfferPrimaryRole(role);
                    setOfferRoles((current) => [role, ...current.filter((candidate) => candidate !== role && staffRolesAreCompatible([role, candidate]))].slice(0, 2));
                    setContractMessage(null);
                    setStaffCounterOffer(null);
                  }} className="mt-1.5 block w-full rounded border border-border bg-bg px-3 py-2 text-xs text-text-primary">
                    {ROLE_ORDER.map((role) => <option key={role} value={role}>{roleLabel(role)} · {member.role_ratings?.[role] ?? "–"}</option>)}
                  </select>
                </label>
                <label className="font-space-mono text-[8px] font-bold uppercase text-text-secondary">
                  Secondary role
                  <select value={offerSecondaryRole} onChange={(event) => {
                    const role = event.target.value;
                    setOfferRoles(role ? [offerPrimaryRole, role] : [offerPrimaryRole]);
                    setContractMessage(null);
                    setStaffCounterOffer(null);
                  }} className="mt-1.5 block w-full rounded border border-border bg-bg px-3 py-2 text-xs text-text-primary">
                    <option value="">No secondary role</option>
                    {ROLE_ORDER.filter((role) => role !== offerPrimaryRole && staffRolesAreCompatible([offerPrimaryRole, role])).map((role) => <option key={role} value={role}>{roleLabel(role)} · {member.role_ratings?.[role] ?? "–"}</option>)}
                  </select>
                </label>
                <label className="font-space-mono text-[8px] font-bold uppercase text-text-secondary">
                  Contract end
                  <select value={offerEndSeason} onChange={(event) => { setOfferEndSeason(event.target.value); setStaffCounterOffer(null); setContractMessage(null); }} className="mt-1.5 block w-full rounded border border-border bg-bg px-3 py-2 text-xs text-text-primary">
                    <option value="rolling">Rolling</option>
                    {Array.from({ length: 6 }, (_, index) => currentSeason + index).map((season) => <option key={season} value={season}>After {season} season</option>)}
                  </select>
                </label>
                <label className="font-space-mono text-[8px] font-bold uppercase text-text-secondary">
                  Annual salary · crore
                  <input type="number" min="0.5" step="0.05" value={offerSalary} onChange={(event) => setOfferSalary(event.target.value)} className="mt-1.5 block w-full rounded border border-border bg-bg px-3 py-2 text-xs text-text-primary" />
                </label>
              </div>

              <div className="mx-5 grid grid-cols-4 gap-3">
                <div className="rounded border border-border bg-bg p-3"><p className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Offer type</p><p className="mt-1 font-anton text-sm uppercase text-text-primary">{contractAction === "poach" ? (careerContract?.nationalTeamId ? "National team approach" : "Club approach") : contractAction === "renew" ? "Renewal" : "Free-agent offer"}</p></div>
                <div className="rounded border border-border bg-bg p-3"><p className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Proposed roles</p><p className="mt-1 font-anton text-sm uppercase text-text-primary">{normalizedOfferRoles.map(roleLabel).join(" + ")}</p></div>
                <div className={`rounded border p-3 ${staffCounterOffer ? "border-gold/50 bg-gold/10" : "border-accent/40 bg-accent/5"}`}><p className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">{staffCounterOffer ? "Proposed package" : "Market position"}</p><p className="mt-1 font-anton text-sm uppercase text-text-primary">{staffCounterOffer ? `${formatSalary(staffCounterOffer)} · ${roleLabel(persistedNegotiation?.latestCounter?.primaryRole ?? offerPrimaryRole)}` : salaryDemand >= maximumNegotiationSalary * 0.85 ? "Premium terms likely" : "Competitive terms likely"}</p></div>
                <div className="rounded border border-border bg-bg p-3"><p className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Remaining staff budget</p><p className="mt-1 font-anton text-sm uppercase text-text-primary">{formatSalary(maximumNegotiationSalary)}</p></div>
              </div>

              {transferCompensation > 0 && <p className="mx-5 mt-3 rounded border border-border/20 px-3 py-2 text-[11px] text-text-secondary">Annual salary {formatSalary(offeredSalaryRupees)} comes from the staff budget. Transfer compensation of {formatSalary(transferCompensation)} is a one-off payment from club cash.</p>}
              {contractMessage && <p className="mx-5 mt-4 rounded border border-accent/30 bg-accent/5 px-3 py-2.5 font-space-mono text-[8px] font-bold uppercase leading-relaxed text-text-primary">{contractMessage}</p>}

              <div className="flex items-center justify-end gap-3 px-5 py-5">
                {staffCounterOffer && <button type="button" onClick={() => {
                  const counter = persistedNegotiation?.latestCounter;
                  if (!counter) return;
                  setOfferSalary(String(counter.annualSalary / 10_000_000));
                  setOfferPrimaryRole(counter.primaryRole);
                  setOfferRoles(counter.roles);
                  setOfferEndSeason(counter.endSeason === null ? "rolling" : String(counter.endSeason));
                }} className="rounded border border-gold bg-gold/10 px-4 py-2.5 font-space-mono text-[8px] font-bold uppercase text-gold">Match package</button>}
                <button type="button" onClick={requestNegotiationClose} className="rounded border border-border bg-surface px-4 py-2.5 font-space-mono text-[8px] font-bold uppercase text-text-primary">{negotiationEnded ? "Close" : negotiationHasStarted ? "Exit talks" : "Cancel"}</button>
                <button type="button" onClick={submitContractOffer} disabled={negotiationEnded} className="rounded bg-accent px-5 py-2.5 font-space-mono text-[8px] font-bold uppercase text-white disabled:cursor-not-allowed disabled:opacity-40">{negotiationEnded ? "Negotiation ended" : "Submit offer"}</button>
              </div>
            </div>
          </div>
        )}

        {showNegotiationExitWarning && (
          <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm" role="presentation" onMouseDown={() => setShowNegotiationExitWarning(false)}>
            <div role="alertdialog" aria-modal="true" aria-labelledby="exit-negotiation-title" className="w-full max-w-lg overflow-hidden rounded-lg border-2 border-warning bg-surface shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
              <div className="border-b-2 border-warning/30 bg-warning/10 px-5 py-4">
                <p className="font-space-mono text-[8px] font-bold uppercase tracking-[0.2em] text-warning">Active negotiation warning</p>
                <h3 id="exit-negotiation-title" className="mt-1 font-anton text-2xl uppercase text-text-primary">Abandon talks with {member.full_name}?</h3>
                <p className="mt-2 text-xs leading-relaxed text-text-secondary">This counts as a failed negotiation. They will become uninterested in further talks and cannot be approached again for seven days.</p>
              </div>
              <div className="flex justify-end gap-3 px-5 py-5">
                <button type="button" onClick={() => setShowNegotiationExitWarning(false)} className="rounded border border-border px-4 py-2.5 font-space-mono text-[8px] font-bold uppercase text-text-primary">Continue negotiating</button>
                <button type="button" onClick={abandonNegotiation} className="rounded bg-warning px-4 py-2.5 font-space-mono text-[8px] font-bold uppercase text-black">Fail negotiations</button>
              </div>
            </div>
          </div>
        )}

        {showTerminationConfirm && isUserStaff && (
            <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm" role="presentation" onMouseDown={() => setShowTerminationConfirm(false)}>
              <div role="alertdialog" aria-modal="true" aria-labelledby="terminate-staff-title" className="w-full max-w-lg overflow-hidden rounded-lg border-2 border-danger bg-surface shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
                <div className="flex items-start gap-4 border-b-2 border-danger/30 bg-danger/10 px-5 py-4">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-danger text-white"><UserMinus size={20} /></div>
                  <div>
                    <p className="font-space-mono text-[8px] font-bold uppercase tracking-[0.2em] text-danger">Contract termination</p>
                    <h3 id="terminate-staff-title" className="mt-1 font-anton text-2xl uppercase leading-none text-text-primary">Release {member.full_name}?</h3>
                    <p className="mt-2 text-xs leading-relaxed text-text-secondary">This immediately removes the staff member from your club and places them in the free-agent market.</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 px-5 py-5">
                  <div className="rounded border border-border bg-bg p-3"><p className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Primary role</p><p className="mt-1 font-anton text-sm uppercase text-text-primary">{roleLabel(careerContract.primaryRole)}</p></div>
                  <div className="rounded border border-border bg-bg p-3"><p className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Contract end</p><p className="mt-1 font-anton text-sm uppercase text-text-primary">{careerContract.endSeason ?? "Rolling"}</p></div>
                  <div className="rounded border border-danger/30 bg-danger/5 p-3"><p className="font-space-mono text-[7px] font-bold uppercase text-danger">Compensation</p><p className="mt-1 font-anton text-sm uppercase text-danger">{formatSalary(careerContract.annualSalary)}</p></div>
                </div>
                <div className="mx-5 border border-warning/30 bg-warning/10 px-3 py-2.5 font-space-mono text-[8px] font-bold uppercase leading-relaxed text-text-primary">The compensation charge is applied immediately. This action cannot be undone.</div>
                <div className="flex justify-end gap-3 px-5 py-5">
                  <button type="button" onClick={() => setShowTerminationConfirm(false)} className="rounded border border-border bg-surface px-4 py-2.5 font-space-mono text-[8px] font-bold uppercase text-text-primary hover:border-accent">Keep staff member</button>
                  <button type="button" onClick={() => {
                    const released = releaseStaffMember({ staffId: member.id, reason: "club_sacked" });
                    setShowTerminationConfirm(false);
                    setContractMessage(released ? "Contract terminated. The staff member is now a free agent." : "The contract could not be terminated.");
                  }} className="flex items-center gap-2 rounded bg-danger px-4 py-2.5 font-space-mono text-[8px] font-bold uppercase text-white hover:bg-danger/85"><UserMinus size={14} /> Confirm termination</button>
                </div>
              </div>
            </div>
          )}

      </div>
      {relationshipTooltip && createPortal(
        <div
          role="tooltip"
          className="pointer-events-none fixed z-[200] max-w-[320px] whitespace-pre-line rounded border border-accent/50 bg-surface px-3 py-2 font-space-mono text-[10px] leading-snug text-text-primary shadow-xl"
          style={{ left: relationshipTooltip.left, top: relationshipTooltip.top, transform: relationshipTooltip.below ? undefined : "translateY(-100%)" }}
        >
          {relationshipTooltip.text}
        </div>,
        document.body
      )}
    </div>
  );
}

export function LinkedStaffProfile(props: { staffId: string; customFixtures?: ProfileModalMatch[]; onClose: () => void; page?: boolean }) {
  return props.page ? <StaffProfilePageContent {...props} /> : <StaffProfileRedirect staffId={props.staffId} onClose={props.onClose} />;
}

function StaffProfilePageContent({ staffId, customFixtures, onClose }: { staffId: string; customFixtures?: ProfileModalMatch[]; onClose: () => void }) {
  const [directory, setDirectory] = useState<StaffResponse | null>(() => getCachedStaffDirectory() as unknown as StaffResponse | null);
  const [profile, setProfile] = useState<{ id: string; member: StaffMember | null } | null>(null);
  const [error, setError] = useState(false);
  const careerStaff = useGameStore((state) => state.careerStaff);
  const teams = useGameStore((state) => state.teams);
  const initializeCareerStaff = useGameStore((state) => state.initializeCareerStaff);
  const delegated = useGameStore((state) => state.delegateStaffToCeo);
  const generatedMember = careerStaff.generatedProfiles[staffId];

  useEffect(() => {
    if (generatedMember || (directory && careerStaff.initialized)) return;
    let active = true;
    setError(false);
    if (careerStaff.initialized) {
      loadStaffMember(staffId).then(member => {
        if (active) setProfile({ id: staffId, member: member as unknown as StaffMember | null });
      }).catch(() => { if (active) setError(true); });
      return () => { active = false; };
    }
    loadStaffDirectory().then((result) => {
      if (!active) return;
      const data = result as unknown as StaffResponse;
      initializeCareerStaff(data.members, data.assignments);
      setDirectory(data);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [staffId, generatedMember, directory, careerStaff.initialized, initializeCareerStaff]);

  let member: StaffMember | undefined = generatedMember
    ? { ...generatedMember, current_ability: generatedMember.current_ability ?? null, potential_ability: generatedMember.potential_ability ?? null }
    : directory?.members.find((entry) => entry.id === staffId) ?? (profile?.id === staffId ? profile.member ?? undefined : undefined);
  const contract = careerStaff.contracts[staffId];
  if (member && contract) {
    member = {
        ...member,
        coaching_attributes: contract.coachingAttributes,
        ...contract.coachingAttributes,
        current_real_team_id: contract.teamId,
        full_name: contract.fullName,
        country: contract.country,
        date_of_birth: contract.dateOfBirth ?? member.date_of_birth,
        loyalty: contract.loyalty,
        ambition: contract.ambition,
        adaptability: contract.adaptability,
        coaching_philosophy: contract.coachingPhilosophy ?? member.coaching_philosophy,
        preferred_team_strategy: contract.preferredTeamStrategy ?? member.preferred_team_strategy,
        secondary_roles: contract.roles.filter((role) => role !== contract.primaryRole),
        primary_role: contract.primaryRole,
        role_ratings: contract.roleRatings,
        current_ability: contract.currentAbility,
        potential_ability: contract.potentialAbility,
        reputation: contract.reputation,
        experience_years: contract.experienceYears,
        development_phase: contract.developmentPhase,
        retirement_age: contract.retirementAge,
        learning_rate: contract.learningRate,
        is_available: contract.status === "free_agent",
        contract_start_year: contract.startSeason,
        contract_end_year: contract.endSeason,
        contract_status: contract.status === "free_agent"
          ? "uncontracted"
          : contract.contractType === "rolling" ? "rolling" : "fixed_term",
        annual_salary: contract.annualSalary,
        traits: (contract as any).traits ?? member.traits,
        trait_preferences: (contract as any).traitPreferences ?? member.trait_preferences,
      };
  }
  const assignment = member ? {
    staff_id: staffId,
    team_id: contract?.teamId ?? member.current_real_team_id ?? "Free agent",
    role: contract?.primaryRole ?? member.primary_role,
    start_season: contract?.startSeason ?? 2026,
  } : undefined;
  if (member && assignment) {
    return <StaffProfileModal page member={member} assignment={assignment} team={teams[assignment.team_id]} allowContractActions={!delegated} customFixtures={customFixtures} onClose={onClose} />;
  }
  if (!error && !directory && profile?.id !== staffId) return <ProfileLoading kind="staff" />;
  return (
    <div className="flex h-full items-center justify-center p-4">
      <div className="rounded border border-border bg-surface p-5 text-sm text-text-primary" onMouseDown={(event) => event.stopPropagation()}>
        Staff profile unavailable.
        <button type="button" className="ml-4 text-accent" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

export default function StaffManagementPage({ teams, mode = "club", initialStaffSlug = null, customFixtures }: StaffManagementPageProps) {
  const [data, setData] = useState<StaffResponse | null>(() => getCachedStaffDirectory() as unknown as StaffResponse | null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [marketScope, setMarketScope] = useState<"free_agents" | "contracted">("free_agents");
  const [staffSearch, setStaffSearch] = useState("");
  const [staffColumnOrder, setStaffColumnOrder] = useState(DEFAULT_STAFF_COLUMN_ORDER);
  const [hiddenStaffColumns, setHiddenStaffColumns] = useState<StaffMarketSortKey[]>([]);
  const [columnSettingsOpen, setColumnSettingsOpen] = useState(false);
  const [movingStaffColumn, setMovingStaffColumn] = useState<StaffMarketSortKey | null>(null);
  const columnOrderRef = useRef(staffColumnOrder);
  const columnHold = useRef<{ timer: ReturnType<typeof setTimeout>; key: StaffMarketSortKey; x: number; y: number; original: StaffMarketSortKey[]; active: boolean } | null>(null);
  const suppressColumnClick = useRef(false);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(STAFF_COLUMN_STORAGE) ?? "null");
      if (Array.isArray(saved) && saved.length === STAFF_COLUMNS.length && new Set(saved).size === STAFF_COLUMNS.length && saved.every(key => STAFF_COLUMNS.includes(key))) {
        const order = saved;
        columnOrderRef.current = order;
        setStaffColumnOrder(order);
      }
      const hidden: unknown = JSON.parse(localStorage.getItem(STAFF_COLUMN_VISIBILITY_STORAGE) ?? "[]");
      if (Array.isArray(hidden) && hidden.length < STAFF_COLUMNS.length && hidden.every(key => STAFF_COLUMNS.includes(key))) setHiddenStaffColumns(hidden);
    } catch { /* Keep the default order if browser storage is unavailable. */ }
    return () => { if (columnHold.current) clearTimeout(columnHold.current.timer); };
  }, []);
  const finishColumnMove = (cancelled = false) => {
    const hold = columnHold.current;
    if (!hold) return;
    clearTimeout(hold.timer);
    if (hold.active) {
      if (cancelled) { columnOrderRef.current = hold.original; setStaffColumnOrder(hold.original); }
      else { try { localStorage.setItem(STAFF_COLUMN_STORAGE, JSON.stringify(columnOrderRef.current)); } catch { /* Reordering still works without persistence. */ } }
    }
    columnHold.current = null;
    setMovingStaffColumn(null);
  };
  const [roleFilter, setRoleFilter] = useState("all");
  const [minimumCA, setMinimumCA] = useState(0);
  const [minimumPA, setMinimumPA] = useState(0);
  const [clubLinkFilter, setClubLinkFilter] = useState("all");
  const [staffMarketSort, setStaffMarketSort] = useState<{
    key: StaffMarketSortKey;
    direction: StaffMarketSortDirection;
  }>({ key: "role_fit", direction: "desc" });
  const [budgetFilter, setBudgetFilter] = useState<"all" | "within" | "over">("all");
  const [interestFilter, setInterestFilter] = useState<"all" | "open_plus" | "interested_plus" | "very_interested">("all");
  const [interestedOnly, setInterestedOnly] = useState(false);
  const [selectedLeagueTeamId, setSelectedLeagueTeamId] = useState<string | null>(null);
  const careerStaff = useGameStore((state) => state.careerStaff);
  const currentSeason = useGameStore((state) => state.currentSeason);
  const currentDate = useGameStore((state) => state.currentDate);
  const careerSeasonArchives = useGameStore((state) => state.careerSeasonArchives);
  const userTeamId = useGameStore((state) => state.userTeamId);
  const delegateStaffToCeo = useGameStore((state) => state.delegateStaffToCeo);
  const setDelegateStaffToCeo = useGameStore((state) => state.setDelegateStaffToCeo);
  const initializeCareerStaff = useGameStore((state) => state.initializeCareerStaff);

  useEffect(() => {
    let active = true;
    setError(null);

    loadStaffDirectory(reloadKey > 0)
      .then((result) => {
        if (!active) return;
        const typedResult = result as unknown as StaffResponse;
        initializeCareerStaff(typedResult.members, typedResult.assignments);
        setData(typedResult);
      })
      .catch((fetchError) => {
        if (!active) return;
        setError(fetchError instanceof Error ? fetchError.message : "Unable to load staff");
      });

    return () => { active = false; };
  }, [initializeCareerStaff, reloadKey]);

  const displayData = useMemo<StaffResponse | null>(() => {
    if (!data || !careerStaff.initialized) return data;
    const databaseIds = new Set(data.members.map((member) => member.id));
    const saveGeneratedMembers = Object.values(careerStaff.generatedProfiles ?? {})
      .filter((member) => !databaseIds.has(member.id)) as StaffMember[];
    const members = [...data.members, ...saveGeneratedMembers].map((member) => {
      const contract = careerStaff.contracts[member.id];
      if (!contract) return member;
      return {
        ...member,
        coaching_attributes: contract.coachingAttributes,
        ...contract.coachingAttributes,
        current_real_team_id: contract.teamId,
        full_name: contract.fullName,
        country: contract.country,
        date_of_birth: contract.dateOfBirth ?? member.date_of_birth,
        loyalty: contract.loyalty,
        ambition: contract.ambition,
        adaptability: contract.adaptability,
        coaching_philosophy: contract.coachingPhilosophy ?? member.coaching_philosophy,
        preferred_team_strategy: contract.preferredTeamStrategy ?? member.preferred_team_strategy,
        secondary_roles: contract.roles.filter((role) => role !== contract.primaryRole),
        primary_role: contract.primaryRole,
        role_ratings: contract.roleRatings,
        current_ability: contract.currentAbility,
        potential_ability: contract.potentialAbility,
        reputation: contract.reputation,
        experience_years: contract.experienceYears,
        development_phase: contract.developmentPhase,
        retirement_age: contract.retirementAge,
        learning_rate: contract.learningRate,
        is_available: contract.status === "free_agent",
        contract_start_year: contract.startSeason,
        contract_end_year: contract.endSeason,
        contract_status: contract.status === "free_agent"
          ? "uncontracted"
          : contract.contractType === "rolling" ? "rolling" : "fixed_term",
        annual_salary: contract.annualSalary,
        traits: (contract as any).traits ?? member.traits,
        trait_preferences: (contract as any).traitPreferences ?? member.trait_preferences,
      };
    });
    const assignments = Object.values(careerStaff.contracts).flatMap((contract) => (
      contract.status === "contracted" && contract.teamId
        ? contract.roles.map((role) => ({
            staff_id: contract.staffId,
            team_id: contract.teamId!,
            role,
            start_season: contract.startSeason ?? 2026,
          }))
        : []
    ));
    return { ...data, members, assignments };
  }, [careerStaff, data]);

  const memberById = useMemo(() => new Map(
    (displayData?.members ?? []).map((member) => [member.id, member]),
  ), [displayData?.members]);

  useEffect(() => {
    if (!initialStaffSlug || !displayData) return;
    const linkedMember = displayData.members.find((member) => member.slug === initialStaffSlug);
    if (linkedMember) setSelectedStaffId(linkedMember.id);
  }, [displayData, initialStaffSlug]);

  const orderedTeams = useMemo(() => [...teams].sort((left, right) => {
    const leftIndex = TEAM_ORDER.indexOf(left.id);
    const rightIndex = TEAM_ORDER.indexOf(right.id);
    return (leftIndex === -1 ? 999 : leftIndex) - (rightIndex === -1 ? 999 : rightIndex);
  }), [teams]);

  const assignmentsByTeam = useMemo(() => {
    const grouped = new Map<string, StartingAssignment[]>();
    (displayData?.assignments ?? []).forEach((assignment) => {
      const current = grouped.get(assignment.team_id) ?? [];
      current.push(assignment);
      grouped.set(assignment.team_id, current);
    });
    grouped.forEach((assignments) => assignments.sort((left, right) => {
      const leftIndex = ROLE_ORDER.indexOf(left.role);
      const rightIndex = ROLE_ORDER.indexOf(right.role);
      return (leftIndex === -1 ? 999 : leftIndex) - (rightIndex === -1 ? 999 : rightIndex);
    }));
    return grouped;
  }, [displayData?.assignments]);

  const freeAgents = useMemo(() => {
    const assignedIds = new Set((displayData?.assignments ?? []).map((assignment) => assignment.staff_id));
    return (displayData?.members ?? [])
      // The assignment is authoritative. A stale availability flag must not
      // make an otherwise unattached staff profile disappear from the directory.
      .filter((member) => careerStaff.contracts[member.id]?.status === "free_agent"
        && member.current_real_team_id === null && !assignedIds.has(member.id))
      .sort((left, right) => {
        const leftRole = ROLE_ORDER.indexOf(left.primary_role);
        const rightRole = ROLE_ORDER.indexOf(right.primary_role);
        const roleDifference = (leftRole === -1 ? 999 : leftRole) - (rightRole === -1 ? 999 : rightRole);
        return roleDifference || left.full_name.localeCompare(right.full_name);
      });
  }, [careerStaff.contracts, displayData?.assignments, displayData?.members]);
  const contractedRecruitmentTargets = useMemo(() => (displayData?.members ?? [])
    .filter((member) => {
      const contract = careerStaff.contracts[member.id];
      return contract?.status === "contracted" && contract.teamId !== userTeamId;
    })
    .sort((left, right) => (ratingForRole(right, right.primary_role) ?? 0) - (ratingForRole(left, left.primary_role) ?? 0)),
  [careerStaff.contracts, displayData?.members, userTeamId]);
  const userAssignments = assignmentsByTeam.get(userTeamId) ?? [];
  const userStaffEntries = Array.from(new Set(userAssignments.map((assignment) => assignment.staff_id)))
    .map((staffId) => {
      const member = memberById.get(staffId);
      if (!member) return null;
      const assignments = userAssignments.filter((assignment) => assignment.staff_id === staffId);
      const contract = careerStaff.contracts[staffId];
      const primaryAssignment = assignments.find((assignment) => assignment.role === contract?.primaryRole) ?? assignments[0];
      return { member, primaryAssignment, secondaryAssignments: assignments.filter((assignment) => assignment !== primaryAssignment) };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  const recruitmentAvailableBudget = Math.max(0,
    (careerStaff.financesByTeam[userTeamId]?.annualBudget ?? 0)
    - (careerStaff.financesByTeam[userTeamId]?.committedSalary ?? 0),
  );
  const recruitmentDemandById = useMemo(() => new Map(
    [...freeAgents, ...contractedRecruitmentTargets].map((member) => {
      const contract = careerStaff.contracts[member.id];
      const offeredRole = roleFilter === "all" ? member.primary_role : roleFilter;
      return [member.id, calculateStaffSalaryDemand({
        salaryExpectation: Number(member.salary_expectation ?? contract?.annualSalary ?? 0),
        reputation: Number(member.reputation ?? contract?.reputation ?? 50),
        roleRating: Number(member.role_ratings?.[offeredRole] ?? member.current_ability ?? 50),
        roleCount: 1,
        startSeason: currentSeason,
        endSeason: currentSeason + 2,
        poaching: contract?.status === "contracted",
        nationalTeamAppointment: Boolean(contract?.nationalTeamId),
        currentPrimaryRole: contract?.primaryRole ?? member.primary_role,
        offeredPrimaryRole: offeredRole,
      })] as const;
    }),
  ), [careerStaff.contracts, contractedRecruitmentTargets, currentSeason, freeAgents, roleFilter]);
  const recruitmentInterestById = useMemo(() => new Map(
    [...freeAgents, ...contractedRecruitmentTargets].map((member) => {
      const contract = careerStaff.contracts[member.id];
      const offeredRole = roleFilter === "all" ? member.primary_role : roleFilter;
      const currentAffinity = contract?.teamId ? getStaffClubAffinity(contract.affinityProfile, contract.teamId) : contract?.nationalTeamId ? 45 : 0;
      const destinationAffinity = getStaffClubAffinity(contract?.affinityProfile ?? member.affinity_profile, userTeamId);
      const coolingDown = Boolean(careerStaff.negotiationCooldowns[member.id] && currentDate < careerStaff.negotiationCooldowns[member.id]);
      return [member.id, calculateStaffRecruitmentInterest({
        salaryExpectation: Number(member.salary_expectation ?? contract?.annualSalary ?? 0),
        reputation: Number(member.reputation ?? contract?.reputation ?? 50),
        roleRating: Number(member.role_ratings?.[offeredRole] ?? member.current_ability ?? 50),
        roleCount: 1,
        startSeason: currentSeason,
        endSeason: currentSeason + 2,
        poaching: contract?.status === "contracted",
        nationalTeamAppointment: Boolean(contract?.nationalTeamId),
        loyalty: contract?.loyalty ?? Number(member.loyalty ?? 50),
        ambition: contract?.ambition ?? Number(member.ambition ?? 50),
        adaptability: contract?.adaptability ?? Number(member.adaptability ?? 50),
        currentAffinity,
        destinationAffinity,
        remainingContractSeasons: contract?.endSeason == null ? 1 : Math.max(0, contract.endSeason - currentSeason + 1),
      }, coolingDown)] as const;
    }),
  ), [careerStaff.contracts, careerStaff.negotiationCooldowns, contractedRecruitmentTargets, currentDate, currentSeason, freeAgents, roleFilter, userTeamId]);
  const filteredRecruitmentPool = useMemo(() => {
    const pool = marketScope === "free_agents" ? freeAgents : contractedRecruitmentTargets;
    const query = staffSearch.trim().toLowerCase();
    const strongestClubLink = (member: StaffMember) => (member.affinity_profile?.clubs ?? [])
      .filter((affinity) => Boolean(affinity.teamId) && affinity.teamId !== "UNSOLD")
      .sort((left, right) => right.strength - left.strength)[0];
    return pool.filter((member) => {
      const currentAbility = member.current_ability ?? 0;
      const potentialAbility = member.potential_ability ?? 0;
      const roleMatch = roleFilter === "all"
        || member.primary_role === roleFilter
        || member.secondary_roles?.includes(roleFilter)
        || (member.role_ratings?.[roleFilter] ?? 0) >= 60;
      const demand = recruitmentDemandById.get(member.id) ?? 0;
      const interest = recruitmentInterestById.get(member.id) ?? { score: 0, label: "Very reluctant" as const };
      const failedTalks = Boolean(careerStaff.negotiationCooldowns[member.id] && currentDate < careerStaff.negotiationCooldowns[member.id]);
      const interestMatches = interestFilter === "all"
        || (interestFilter === "open_plus" && interest.score >= 50)
        || (interestFilter === "interested_plus" && interest.score >= 65)
        || (interestFilter === "very_interested" && interest.score >= 80);
      return (!query || member.full_name.toLowerCase().includes(query) || (member.known_as ?? "").toLowerCase().includes(query))
        && roleMatch
        && currentAbility >= minimumCA
        && potentialAbility >= minimumPA
        && (clubLinkFilter === "all" || getStaffClubAffinity(member.affinity_profile, clubLinkFilter) > 0)
        && interestMatches
        && (!interestedOnly || !failedTalks)
        && (budgetFilter === "all" || (budgetFilter === "within" ? demand <= recruitmentAvailableBudget : demand > recruitmentAvailableBudget));
    }).sort((left, right) => {
      const leftDemand = recruitmentDemandById.get(left.id) ?? 0;
      const rightDemand = recruitmentDemandById.get(right.id) ?? 0;
      const leftRole = roleFilter === "all" ? left.primary_role : roleFilter;
      const rightRole = roleFilter === "all" ? right.primary_role : roleFilter;
      const leftLink = strongestClubLink(left);
      const rightLink = strongestClubLink(right);
      const leftContract = careerStaff.contracts[left.id];
      const rightContract = careerStaff.contracts[right.id];
      const leftInterest = recruitmentInterestById.get(left.id)?.score ?? 0;
      const rightInterest = recruitmentInterestById.get(right.id)?.score ?? 0;
      let comparison = 0;
      switch (staffMarketSort.key) {
        case "staff_member": comparison = left.full_name.localeCompare(right.full_name); break;
        case "role_fit": comparison = (ratingForRole(left, leftRole) ?? -1) - (ratingForRole(right, rightRole) ?? -1); break;
        case "ca": comparison = (left.current_ability ?? -1) - (right.current_ability ?? -1); break;
        case "pa": comparison = (left.potential_ability ?? -1) - (right.potential_ability ?? -1); break;
        case "demand": comparison = leftDemand - rightDemand; break;
        case "interest": comparison = leftInterest - rightInterest; break;
        case "club_link": comparison = (leftLink?.strength ?? -1) - (rightLink?.strength ?? -1)
          || (leftLink?.teamId ?? "").localeCompare(rightLink?.teamId ?? ""); break;
        case "budget": comparison = Number(leftDemand <= recruitmentAvailableBudget) - Number(rightDemand <= recruitmentAvailableBudget); break;
        case "status": comparison = (marketScope === "free_agents" ? "Available" : teams.find((team) => team.id === leftContract?.teamId)?.shortName ?? nationalEmployer(leftContract) ?? "Contracted")
          .localeCompare(marketScope === "free_agents" ? "Available" : teams.find((team) => team.id === rightContract?.teamId)?.shortName ?? nationalEmployer(rightContract) ?? "Contracted"); break;
      }
      const directedComparison = staffMarketSort.direction === "asc" ? comparison : -comparison;
      return directedComparison || left.full_name.localeCompare(right.full_name);
    });
  }, [budgetFilter, careerStaff.contracts, careerStaff.negotiationCooldowns, clubLinkFilter, contractedRecruitmentTargets, currentDate, freeAgents, interestedOnly, interestFilter, marketScope, minimumCA, minimumPA, recruitmentAvailableBudget, recruitmentDemandById, recruitmentInterestById, roleFilter, staffMarketSort, staffSearch, teams]);

  const toggleStaffMarketSort = (key: StaffMarketSortKey) => {
    setStaffMarketSort((current) => ({
      key,
      direction: current.key === key
        ? current.direction === "asc" ? "desc" : "asc"
        : key === "staff_member" || key === "status" ? "asc" : "desc",
    }));
  };

  const staffMarketSortPreset = staffMarketSort.key === "role_fit" && staffMarketSort.direction === "desc"
    ? "rating"
    : staffMarketSort.key === "demand"
      ? staffMarketSort.direction === "asc" ? "demand_low" : "demand_high"
      : staffMarketSort.key === "budget" && staffMarketSort.direction === "desc"
        ? "affordable_first"
        : "column";

  const visibleStaffColumns = staffColumnOrder.filter(key => !hiddenStaffColumns.includes(key));
  const StaffMarketSortHeader = ({ sortKey, label, align = "left" }: {
    sortKey: StaffMarketSortKey;
    label: string;
    align?: "left" | "center" | "right";
  }) => {
    if (hiddenStaffColumns.includes(sortKey)) return null;
    const active = staffMarketSort.key === sortKey;
    const Icon = active ? staffMarketSort.direction === "asc" ? ArrowUp : ArrowDown : ArrowUpDown;
    return (
      <button
        type="button"
        onClick={() => { if (suppressColumnClick.current) { suppressColumnClick.current = false; return; } toggleStaffMarketSort(sortKey); }}
        data-staff-column={sortKey}
        style={{ gridColumn: visibleStaffColumns.indexOf(sortKey) + 1, gridRow: 1 }}
        title="Click to sort. Hold for 2 seconds, then drag to move this column. Press Escape to cancel."
        className={`flex min-w-0 select-none touch-none items-center gap-1 hover:text-accent ${movingStaffColumn === sortKey ? "cursor-grabbing rounded bg-accent/15 ring-2 ring-inset ring-accent" : "cursor-pointer"} ${align === "center" ? "justify-center" : align === "right" ? "justify-end" : "justify-start"} ${active ? "text-accent" : ""}`}
        aria-label={`Sort by ${label} ${active ? staffMarketSort.direction === "asc" ? "descending" : "ascending" : ""}`.trim()}
      >
        <span className="truncate">{label}</span><Icon size={9} className="shrink-0" />
      </button>
    );
  };
  const recruitmentMarketColumns = "";
  const recruitmentGridStyle = { gridTemplateColumns: visibleStaffColumns.map(key => STAFF_COLUMN_WIDTHS[STAFF_COLUMNS.indexOf(key)]).join(" ") };

  const selectedMember = selectedStaffId ? memberById.get(selectedStaffId) : undefined;
  const selectedAssignment = displayData?.assignments.find((assignment) => (
    assignment.staff_id === selectedStaffId && assignment.role === selectedMember?.primary_role
  )) ?? displayData?.assignments.find((assignment) => assignment.staff_id === selectedStaffId)
    ?? (selectedMember ? { staff_id: selectedMember.id, team_id: nationalEmployer(careerStaff.contracts[selectedMember.id]) ?? "Free agent", role: selectedMember.primary_role, start_season: 2026 } : undefined);
  const selectedTeam = selectedAssignment ? teams.find((team) => team.id === selectedAssignment.team_id) : undefined;
  const expiringContractCount = Object.values(careerStaff.contracts).filter((contract) => (
    contract.status === "contracted" && contract.endSeason === currentSeason
  )).length;
  const userFinance = careerStaff.financesByTeam[userTeamId];
  const userStaffContracts = Object.values(careerStaff.contracts).filter((contract) => (
    contract.status === "contracted" && contract.teamId === userTeamId
  ));
  const occupiedUserRoles = new Set(userStaffContracts.flatMap((contract) => contract.roles));
  const coreStaffRoles = ["head_coach", "batting_coach", "pace_bowling_coach", "spin_bowling_coach", "fielding_coach"];
  const vacantUserRoles = coreStaffRoles.filter((role) => !occupiedUserRoles.has(role));
  const recentStaffEvents = careerStaff.employmentHistory
    .slice(-4)
    .reverse();
  const visibleTeams = mode === "club"
    ? orderedTeams.filter((team) => team.id === userTeamId)
    : orderedTeams;
  const leagueStaffEvents = [...careerStaff.employmentHistory]
    .filter((event) => event.teamId !== userTeamId)
    .reverse();

  if (!data && !error) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center border-2 border-border bg-surface">
        <div className="flex flex-col items-center gap-3 text-text-secondary">
          <RefreshCw className="size-6 animate-spin text-accent" />
          <span className="font-space-mono text-[10px] font-bold uppercase tracking-[0.2em]">Loading league staff</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center border-2 border-danger/30 bg-danger/5 p-8 text-center">
        <div>
          <p className="font-anton text-xl uppercase text-text-primary">Staff data unavailable</p>
          <p className="mt-2 text-sm text-text-secondary">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            className="mt-5 rounded border border-border bg-surface px-4 py-2 font-space-mono text-[9px] font-bold uppercase tracking-widest text-text-primary hover:border-accent"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (String(mode) === "club") {
    const userTeam = teams.find((team) => team.id === userTeamId);
    const budgetUsedPct = Math.min(100, ((userFinance?.committedSalary ?? 0) / Math.max(1, userFinance?.annualBudget ?? 1)) * 100);
    return (
      <div className="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-4">
        <div className="h-[44px] shrink-0">
        <header className="flex items-center justify-between rounded-lg border-2 border-border bg-surface px-5 py-1">
          <div className="flex items-center gap-3">
            <div className="flex size-8 items-center justify-center rounded bg-[var(--ink)] text-bg"><BriefcaseBusiness className="size-5" /></div>
            <div>
              <p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.22em] text-text-secondary">{userTeam?.name ?? userTeamId} · cricket operations</p>
              <h2 className="font-anton text-xl uppercase leading-none text-text-primary">Staff Management</h2>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-5 font-space-mono text-[8px] font-bold uppercase text-text-secondary">
              <span>{userStaffEntries.length} staff</span>
              <span>{vacantUserRoles.length} core vacancies</span>
              <span>{userStaffContracts.filter((contract) => contract.endSeason === currentSeason).length} expiring</span>
            </div>
            <button
              type="button"
              aria-pressed={delegateStaffToCeo}
              onClick={() => setDelegateStaffToCeo(!delegateStaffToCeo)}
              className={`flex items-center gap-2 rounded border px-3 py-1 font-space-mono text-[7px] font-bold uppercase tracking-wider transition-colors ${delegateStaffToCeo ? "border-success/50 bg-success/10 text-success" : "border-border bg-bg text-text-primary hover:border-accent"}`}
            >
              <Bot className="size-3.5" />
              {delegateStaffToCeo ? "CEO in control" : "Delegate to CEO"}
            </button>
          </div>
        </header>
        </div>

        <div className="grid min-h-0 flex-[0_1_auto] grid-cols-[minmax(0,2fr)_minmax(17rem,0.72fr)] gap-3">
          <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border-2 border-border bg-surface">
            <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-1">
              <div><p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.18em] text-accent">Current contracts</p><h3 className="font-anton text-base uppercase text-text-primary">Your Staff</h3></div>
              <span className="font-space-mono text-[8px] font-bold uppercase text-text-secondary">{delegateStaffToCeo ? "CEO-managed · profiles are view only" : "Select a profile to renew, change roles or terminate"}</span>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-2 content-start overflow-y-auto">
              {userStaffEntries.map(({ member, primaryAssignment, secondaryAssignments }) => {
                const contract = careerStaff.contracts[member.id];
                return (
                  <button key={member.id} type="button" onClick={() => setSelectedStaffId(member.id)} className="group flex min-h-[42px] items-center gap-3 border-b border-r border-hairline px-4 py-0.5 text-left hover:bg-black/[0.025] dark:hover:bg-white/[0.025]">
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent/10 font-space-mono text-[9px] font-bold text-text-primary">{initials(member.full_name)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold leading-tight text-text-primary group-hover:underline">{member.known_as?.trim() || member.full_name}</p>
                      <p className="mt-0.5 truncate font-space-mono text-[7px] font-bold uppercase text-text-secondary">Primary · {roleLabel(primaryAssignment.role)} {ratingForRole(member, primaryAssignment.role) ?? "–"}</p>
                      {secondaryAssignments[0] && <p className="truncate font-space-mono text-[7px] font-bold uppercase text-accent">Secondary · {roleLabel(secondaryAssignments[0].role)} {ratingForRole(member, secondaryAssignments[0].role) ?? "–"}</p>}
                    </div>
                    <div className="shrink-0 text-right"><p className="font-anton text-sm text-text-primary">{formatSalary(contract?.annualSalary ?? 0)}</p><p className="font-space-mono text-[6px] uppercase text-text-secondary">{contract?.endSeason ?? "Rolling"}</p></div>
                  </button>
                );
              })}
            </div>
          </section>

          <aside className="grid min-h-0 grid-rows-2 gap-3">
            <section className="flex min-h-0 flex-col rounded-lg border-2 border-border bg-surface px-4 py-2">
              <div className="flex items-center justify-between"><p className="font-space-mono text-[7px] font-bold uppercase tracking-wider text-text-secondary">Annual staff budget</p><span className="font-anton text-lg text-text-primary">{budgetUsedPct.toFixed(0)}%</span></div>
              <p className="font-anton text-xl text-text-primary">{formatSalary(userFinance?.committedSalary ?? 0)} <span className="text-sm text-text-secondary">/ {formatSalary(userFinance?.annualBudget ?? 0)}</span></p>
              <div className="mt-auto h-2 overflow-hidden rounded bg-border"><div className={`h-full ${budgetUsedPct >= 95 ? "bg-danger" : budgetUsedPct >= 80 ? "bg-gold" : "bg-accent"}`} style={{ width: `${budgetUsedPct}%` }} /></div>
              <p className="mt-1 font-space-mono text-[7px] uppercase text-text-secondary">Available {formatSalary(Math.max(0, (userFinance?.annualBudget ?? 0) - (userFinance?.committedSalary ?? 0)))}</p>
            </section>
            <section className="min-h-0 rounded-lg border-2 border-border bg-surface px-4 py-2">
              <div className="flex items-center justify-between"><p className="font-space-mono text-[7px] font-bold uppercase tracking-wider text-text-secondary">Core role coverage</p><span className={`font-anton text-lg ${vacantUserRoles.length ? "text-danger" : "text-success"}`}>{5 - vacantUserRoles.length}/5</span></div>
              <div className="mt-1 flex flex-wrap gap-1">{coreStaffRoles.map((role) => <span key={role} className={`rounded border px-2 py-0.5 font-space-mono text-[6px] font-bold uppercase ${occupiedUserRoles.has(role) ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger"}`}>{roleLabel(role)}</span>)}</div>
            </section>
          </aside>
        </div>

        <section className="flex min-h-0 min-w-0 flex-[1.12] flex-col overflow-hidden rounded-lg border-2 border-border bg-surface">
          <div className="relative z-20 flex min-w-0 shrink-0 flex-nowrap items-center justify-between gap-2 border-b-2 border-border px-3 py-2">
            <div className="shrink-0"><h3 className="font-anton text-sm uppercase text-text-primary">Staff Market</h3></div>
            <div className="staff-market-filters flex min-w-0 flex-1 flex-nowrap items-center justify-end gap-1">
              <div className="flex shrink-0 overflow-hidden rounded border border-border bg-bg p-0.5">
                <button type="button" onClick={() => setMarketScope("free_agents")} className={`whitespace-nowrap px-1.5 py-1 font-space-mono text-[6.5px] font-bold uppercase ${marketScope === "free_agents" ? "bg-accent text-white" : "text-text-secondary"}`}>Free agents · {freeAgents.length}</button>
                <button type="button" onClick={() => setMarketScope("contracted")} className={`whitespace-nowrap px-1.5 py-1 font-space-mono text-[6.5px] font-bold uppercase ${marketScope === "contracted" ? "bg-accent text-white" : "text-text-secondary"}`}>Contracted · {contractedRecruitmentTargets.length}</button>
              </div>
              <input value={staffSearch} onChange={(event) => setStaffSearch(event.target.value)} placeholder="Search staff" className="w-[6.5rem] min-w-0 shrink rounded border border-border bg-bg px-2 py-1.5 text-[9px] text-text-primary outline-none focus:border-accent" />
              <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className="w-[7.75rem] min-w-0 shrink rounded border border-border bg-bg px-1.5 py-1.5 font-space-mono text-[7px] text-text-primary"><option value="all">All roles</option>{ROLE_ORDER.map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}</select>
              <select value={minimumCA} onChange={(event) => setMinimumCA(Number(event.target.value))} className="w-[4.75rem] shrink rounded border border-border bg-bg px-1.5 py-1.5 font-space-mono text-[7px] text-text-primary">{[0, 60, 65, 70, 75, 80, 85].map((value) => <option key={value} value={value}>CA {value ? `${value}+` : "Any"}</option>)}</select>
              <select value={minimumPA} onChange={(event) => setMinimumPA(Number(event.target.value))} className="w-[4.75rem] shrink rounded border border-border bg-bg px-1.5 py-1.5 font-space-mono text-[7px] text-text-primary">{[0, 60, 65, 70, 75, 80, 85].map((value) => <option key={value} value={value}>PA {value ? `${value}+` : "Any"}</option>)}</select>
              <select value={clubLinkFilter} onChange={(event) => setClubLinkFilter(event.target.value)} className="w-[7.75rem] min-w-[7.75rem] shrink-0 rounded border border-border bg-bg px-1.5 py-1.5 font-space-mono text-[7px] text-text-primary"><option value="all">Any club link</option>{orderedTeams.map((team) => <option key={team.id} value={team.id}>Linked {team.shortName}</option>)}</select>
              <select value={interestFilter} onChange={(event) => setInterestFilter(event.target.value as typeof interestFilter)} className="w-[7.25rem] min-w-0 shrink rounded border border-border bg-bg px-1.5 py-1.5 font-space-mono text-[7px] text-text-primary"><option value="all">Any interest</option><option value="open_plus">Open+</option><option value="interested_plus">Interested+</option><option value="very_interested">Very interested</option></select>
              <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded border border-border bg-bg px-2 py-1.5 font-space-mono text-[7px] font-bold uppercase text-text-secondary">
                <input type="checkbox" checked={interestedOnly} onChange={(event) => setInterestedOnly(event.target.checked)} className="size-3 accent-[var(--accent)]" /> Interested only
              </label>
              <select value={staffMarketSortPreset} onChange={(event) => {
                const preset = event.target.value;
                if (preset === "rating") setStaffMarketSort({ key: "role_fit", direction: "desc" });
                if (preset === "demand_low") setStaffMarketSort({ key: "demand", direction: "asc" });
                if (preset === "demand_high") setStaffMarketSort({ key: "demand", direction: "desc" });
                if (preset === "affordable_first") setStaffMarketSort({ key: "budget", direction: "desc" });
              }} className="w-[7rem] min-w-0 shrink rounded border border-border bg-bg px-1.5 py-1.5 font-space-mono text-[7px] text-text-primary"><option value="column" disabled>Sort: Column</option><option value="rating">Best fit</option><option value="demand_low">Demand ↑</option><option value="demand_high">Demand ↓</option><option value="affordable_first">Affordable first</option></select>
              <select value={budgetFilter} onChange={(event) => setBudgetFilter(event.target.value as typeof budgetFilter)} className="w-[6.75rem] min-w-0 shrink rounded border border-border bg-bg px-1.5 py-1.5 font-space-mono text-[7px] text-text-primary"><option value="all">Any budget</option><option value="within">Within budget</option><option value="over">Over budget</option></select>
              <button type="button" aria-label="Configure staff market columns" aria-expanded={columnSettingsOpen} onClick={() => setColumnSettingsOpen(open => !open)} className="shrink-0 rounded border border-border bg-bg p-1.5 text-text-primary hover:border-accent"><Settings2 size={14} /></button>
            </div>
            {columnSettingsOpen && <div role="dialog" aria-label="Staff market columns" className="absolute right-2 top-full z-30 w-56 rounded border border-border bg-surface p-2 shadow-xl">
              <div className="mb-1 flex items-center justify-between"><strong className="font-space-mono text-[9px] uppercase">Columns</strong><button type="button" aria-label="Close column settings" onClick={() => setColumnSettingsOpen(false)}><X size={14}/></button></div>
              {staffColumnOrder.map((key, index) => <div key={key} className="flex items-center gap-1 py-0.5 text-xs">
                <label className="flex min-w-0 flex-1 items-center gap-2"><input type="checkbox" checked={!hiddenStaffColumns.includes(key)} disabled={!hiddenStaffColumns.includes(key) && visibleStaffColumns.length === 1} onChange={event => {
                  const next = event.target.checked ? hiddenStaffColumns.filter(item => item !== key) : [...hiddenStaffColumns, key];
                  setHiddenStaffColumns(next);
                  try { localStorage.setItem(STAFF_COLUMN_VISIBILITY_STORAGE, JSON.stringify(next)); } catch { /* Keep the session preference. */ }
                }}/><span className="truncate">{STAFF_COLUMN_LABELS[key]}</span></label>
                {([-1, 1] as const).map(direction => <button key={direction} type="button" aria-label={`Move ${STAFF_COLUMN_LABELS[key]} ${direction === -1 ? "up" : "down"}`} disabled={index + direction < 0 || index + direction >= staffColumnOrder.length} onClick={() => {
                  const next = [...staffColumnOrder];
                  [next[index], next[index + direction]] = [next[index + direction], next[index]];
                  columnOrderRef.current = next;
                  setStaffColumnOrder(next);
                  try { localStorage.setItem(STAFF_COLUMN_STORAGE, JSON.stringify(next)); } catch { /* Keep the session preference. */ }
                }} className="rounded border border-border p-1 disabled:opacity-30">{direction === -1 ? <ArrowUp size={11}/> : <ArrowDown size={11}/>}</button>)}
              </div>)}
            </div>}
          </div>
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div style={recruitmentGridStyle} tabIndex={-1}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              const key = (event.target as HTMLElement).closest<HTMLElement>("[data-staff-column]")?.dataset.staffColumn as StaffMarketSortKey | undefined;
              if (!key) return;
              suppressColumnClick.current = false;
              event.currentTarget.setPointerCapture(event.pointerId);
              const header = event.currentTarget;
              const hold = { key, x: event.clientX, y: event.clientY, original: [...columnOrderRef.current], active: false, timer: setTimeout(() => {
                hold.active = true; suppressColumnClick.current = true; setMovingStaffColumn(key); header.focus();
              }, 2000) };
              columnHold.current = hold;
            }}
            onPointerMove={(event) => {
              const hold = columnHold.current;
              if (!hold) return;
              if (!hold.active) {
                if (Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 6) { suppressColumnClick.current = true; finishColumnMove(true); }
                return;
              }
              const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-staff-column]");
              const key = target?.dataset.staffColumn as StaffMarketSortKey | undefined;
              if (!target || !key || key === hold.key || !event.currentTarget.contains(target)) return;
              const order = columnOrderRef.current.filter(column => column !== hold.key);
              const bounds = target!.getBoundingClientRect();
              order.splice(order.indexOf(key) + (event.clientX > bounds.left + bounds.width / 2 ? 1 : 0), 0, hold.key);
              if (order.join() !== columnOrderRef.current.join()) { columnOrderRef.current = order; setStaffColumnOrder(order); }
            }}
            onPointerUp={() => {
              const hold = columnHold.current;
              if (!hold) return;
              if (!hold.active) toggleStaffMarketSort(hold.key);
              suppressColumnClick.current = true;
              finishColumnMove();
              setTimeout(() => { suppressColumnClick.current = false; }, 0);
            }}
            onPointerCancel={() => finishColumnMove(true)}
            onLostPointerCapture={() => finishColumnMove(true)}
            onKeyDown={(event) => { if (event.key === "Escape") finishColumnMove(true); }}
            className={`sticky top-0 z-10 grid w-full min-w-0 shrink-0 ${recruitmentMarketColumns} gap-1.5 border-b border-border bg-surface px-3 py-1.5 font-space-mono text-[7px] font-bold uppercase text-text-secondary`}>
            <StaffMarketSortHeader sortKey="staff_member" label="Staff member" />
            <StaffMarketSortHeader sortKey="role_fit" label="Role / fit" />
            <StaffMarketSortHeader sortKey="ca" label="CA" align="center" />
            <StaffMarketSortHeader sortKey="pa" label="PA" align="center" />
            <StaffMarketSortHeader sortKey="club_link" label="Club link" />
            <StaffMarketSortHeader sortKey="interest" label="Interest" />
            <StaffMarketSortHeader sortKey="demand" label="Demand" align="right" />
            <StaffMarketSortHeader sortKey="budget" label="Budget" align="center" />
            <StaffMarketSortHeader sortKey="status" label="Status" />
          </div>
          <div className="w-full min-w-0">
            {filteredRecruitmentPool.map((member) => {
              const contract = careerStaff.contracts[member.id];
              const displayRole = roleFilter === "all" ? member.primary_role : roleFilter;
              const visibleAffinities = [...(member.affinity_profile?.clubs ?? [])
                .filter((affinity) => Boolean(affinity.teamId) && affinity.teamId !== "UNSOLD")]
                .sort((left, right) => right.strength - left.strength)
                .slice(0, 3);
              const demand = recruitmentDemandById.get(member.id) ?? 0;
              const withinBudget = demand <= recruitmentAvailableBudget;
              const interest = recruitmentInterestById.get(member.id) ?? { score: 0, label: "Very reluctant" as const };
              const interestColor = interest.score >= 80 ? "#22c55e" : interest.score >= 65 ? "#3b82f6" : interest.score >= 50 ? "#facc15" : interest.score >= 35 ? "#f97316" : "#ef4444";
              const cooldownUntil = careerStaff.negotiationCooldowns[member.id];
              return (
                <button type="button" key={member.id} style={recruitmentGridStyle} onClick={() => setSelectedStaffId(member.id)} className={`grid w-full min-w-0 ${recruitmentMarketColumns} items-center gap-1.5 border-b border-hairline px-3 py-2 text-left hover:bg-accent/[0.04]`}>
                  <StaffMarketCells order={visibleStaffColumns}>
                  <span className="min-w-0"><span className="block truncate text-xs font-bold text-text-primary">{member.known_as?.trim() || member.full_name}</span><span className="block truncate font-space-mono text-[6px] uppercase text-text-secondary">{String(member.country ?? "Unknown")} · Age {staffAgeOnDate(member.date_of_birth, currentDate) ?? "–"}</span></span>
                  <span className="min-w-0 truncate font-space-mono text-[7px] font-bold uppercase text-text-primary">{roleLabel(displayRole)} <strong className="text-accent">{ratingForRole(member, displayRole) ?? "–"}</strong></span>
                  <span className="text-center font-anton text-sm text-text-primary">{member.current_ability ?? "–"}</span><span className="text-center font-anton text-sm text-text-primary">{member.potential_ability ?? "–"}</span>
                  <span className="flex min-w-0 flex-wrap gap-1 overflow-hidden font-space-mono text-[7px] font-bold uppercase text-text-secondary">
                    {visibleAffinities.length > 0
                      ? visibleAffinities.map((affinity) => (
                        <span key={affinity.teamId} className="whitespace-nowrap rounded border border-border bg-bg px-1.5 py-0.5">
                          {affinity.teamId} · {affinity.strength}
                        </span>
                      ))
                      : <span>None</span>}
                  </span>
                  <span className="min-w-0"><span className="block truncate font-space-mono text-[7px] font-bold uppercase" style={{ color: interestColor }}>{interest.label}</span><span className="mt-1 block h-1.5 overflow-hidden rounded-sm border border-border bg-bg"><span className="block h-full" style={{ width: `${interest.score}%`, backgroundColor: interestColor }} /></span>{cooldownUntil && currentDate < cooldownUntil && <span className="mt-0.5 block truncate font-space-mono text-[6px] uppercase text-danger">Unavailable until {formatDisplayDate(cooldownUntil)}</span>}</span>
                  <span className="min-w-0 truncate text-right font-space-mono text-[8px] font-bold text-text-primary">{formatSalary(demand)}</span>
                  <span className={`text-center font-space-mono text-[7px] font-bold uppercase ${withinBudget ? "text-success" : "text-danger"}`}>{withinBudget ? "Within" : "Over"}</span>
                  <span className={`min-w-0 truncate text-left font-space-mono text-[7px] font-bold uppercase ${marketScope === "free_agents" ? "text-success" : "text-gold"}`}>{marketScope === "free_agents" ? "Available" : teams.find((team) => team.id === contract?.teamId)?.shortName ?? nationalEmployer(contract) ?? "Contracted"}</span>
                  </StaffMarketCells>
                </button>
              );
            })}
            {filteredRecruitmentPool.length === 0 && <div className="flex h-full min-h-20 items-center justify-center font-space-mono text-[9px] uppercase text-text-secondary">No staff match these filters</div>}
          </div>
          </div>
        </section>
        {selectedMember && selectedAssignment && <StaffProfileModal member={selectedMember} assignment={selectedAssignment} team={selectedTeam} allowContractActions={!delegateStaffToCeo} customFixtures={customFixtures} onClose={() => setSelectedStaffId(null)} />}
      </div>
    );
  }

  if (mode === "league") {
    const activeTeam = visibleTeams.find((team) => team.id === selectedLeagueTeamId) ?? visibleTeams[0];
    const activeAssignments = activeTeam ? assignmentsByTeam.get(activeTeam.id) ?? [] : [];
    const activeStaff = Array.from(new Set(activeAssignments.map((assignment) => assignment.staff_id))).map((staffId) => {
      const member = memberById.get(staffId);
      if (!member) return null;
      const assignments = activeAssignments.filter((assignment) => assignment.staff_id === staffId);
      const primary = assignments.find((assignment) => assignment.role === member.primary_role) ?? assignments[0];
      return { member, primary, secondary: assignments.find((assignment) => assignment !== primary) };
    }).filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    const headCoach = activeTeam ? Object.values(careerStaff.contracts).find((contract) => contract.teamId === activeTeam.id && contract.status === "contracted" && contract.roles.includes("head_coach")) : undefined;
    const review = activeTeam ? [...careerStaff.performanceReviews].sort((left, right) => right.season - left.season).find((item) => item.teamId === activeTeam.id && item.headCoachStaffId === headCoach?.staffId) : undefined;
    const directory = marketScope === "free_agents" ? freeAgents : contractedRecruitmentTargets;
    const activeVacancySearches = activeTeam ? careerStaff.recruitmentSearches.filter((search) => (
      search.teamId === activeTeam.id && search.status === "active"
    )) : [];
    const exactPersonnelDate = (event: typeof careerStaff.employmentHistory[number]) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(event.effectiveOn)) return event.effectiveOn;
      const archivedFixtures = careerSeasonArchives.find((archive) => archive.season === event.season)?.fixtures as Array<{ stage?: string; date?: string }> | undefined;
      const finalDate = archivedFixtures?.find((fixture) => fixture.stage === "final")?.date;
      if (finalDate && /^\d{4}-\d{2}-\d{2}$/.test(finalDate)) return addDaysToDateKey(finalDate, 1);
      return `${event.season}-06-02`;
    };
    const rawPersonnelChanges = activeTeam ? careerStaff.employmentHistory.filter((event) => event.teamId === activeTeam.id) : [];
    const personnelChanges = rawPersonnelChanges
      .filter((event) => {
        const sameTransaction = (candidate: typeof event) => candidate.staffId === event.staffId
          && candidate.teamId === event.teamId && candidate.effectiveOn === event.effectiveOn;
        if (event.kind === "contract_renewed") return !rawPersonnelChanges.some((candidate) => sameTransaction(candidate) && candidate.kind === "role_changed");
        if (event.kind === "role_changed") return !rawPersonnelChanges.some((candidate) => sameTransaction(candidate) && candidate.kind === "appointed");
        return true;
      })
      .map((event) => {
        if (event.kind !== "appointed") return event;
        const roleChange = rawPersonnelChanges.find((candidate) => candidate.staffId === event.staffId
          && candidate.teamId === event.teamId && candidate.effectiveOn === event.effectiveOn && candidate.kind === "role_changed");
        return roleChange ? { ...event, roles: roleChange.roles } : event;
      })
      .map((event) => ({ ...event, displayDate: exactPersonnelDate(event) }))
      .sort((left, right) => {
        const dateOrder = right.displayDate.localeCompare(left.displayDate);
        if (dateOrder !== 0) return dateOrder;
        const sequence = (kind: typeof left.kind) => kind === "released" || kind === "contract_expired" ? 0
          : kind === "role_changed" || kind === "contract_renewed" ? 1 : 2;
        return sequence(left.kind) - sequence(right.kind) || right.id.localeCompare(left.id);
      });
    const personnelChangeLabel = (event: typeof personnelChanges[number]) => {
      if (event.kind === "appointed") return "Hired";
      if (event.kind === "contract_renewed") return "Contract renewed";
      if (event.kind === "role_changed") return "Roles changed";
      if (event.kind === "contract_expired") return "Contract expired";
      if (event.reason === "club_sacked") return "Fired";
      if (event.reason === "staff_resigned") return "Resigned";
      if (event.reason === "retired") return "Retired";
      return "Left club";
    };
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden p-4">
        <header className="flex shrink-0 items-center justify-between border-2 border-border bg-surface px-5 py-1">
          <div className="flex items-center gap-3"><div className="flex size-6 items-center justify-center bg-[var(--ink)] text-bg"><UsersRound className="size-4" /></div><div><p className="font-space-mono text-[8px] font-bold uppercase tracking-[0.2em] text-text-secondary">League staff intelligence · {currentSeason}</p><h2 className="font-anton text-xl uppercase leading-none text-text-primary">Coaching Directory</h2></div></div>
          <div className="flex divide-x divide-border font-space-mono text-[8px] font-bold uppercase text-text-secondary"><span className="px-4"><b className="mr-1 font-anton text-base text-text-primary">{contractedRecruitmentTargets.length}</b> employed</span><span className="px-4"><b className="mr-1 font-anton text-base text-text-primary">{freeAgents.length}</b> available</span><span className="pl-4"><b className="mr-1 font-anton text-base text-text-primary">{expiringContractCount}</b> expiring</span></div>
        </header>

        <nav className="grid shrink-0 grid-cols-5 border-x-2 border-b-2 border-border bg-surface xl:grid-cols-10" aria-label="Select club">
          {visibleTeams.map((team) => {
            const selected = team.id === activeTeam?.id;
            const count = new Set((assignmentsByTeam.get(team.id) ?? []).map((assignment) => assignment.staff_id)).size;
            return <button key={team.id} type="button" onClick={() => setSelectedLeagueTeamId(team.id)} className={`relative flex items-center justify-center gap-2 border-r border-border px-2 py-1 last:border-r-0 ${selected ? "bg-accent/10" : "hover:bg-black/[0.025] dark:hover:bg-white/[0.025]"}`}><span className="flex size-6 items-center justify-center rounded font-anton text-[11px]" style={{ backgroundColor: team.primaryColor, color: team.textColor ?? "#fff" }}>{team.shortName}</span><span className="hidden text-left xl:block"><span className="block font-anton text-sm uppercase leading-none text-text-primary">{team.shortName}</span><span className="block font-space-mono text-[6px] font-bold uppercase text-text-secondary">{count} staff</span></span>{selected && <span className="absolute inset-x-0 bottom-0 h-1 bg-accent" />}</button>;
          })}
        </nav>

        <main className="grid min-h-0 flex-1 grid-rows-[18rem_minmax(0,1fr)] gap-3 pt-3">
          <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_19rem] gap-3">
            <section className="flex min-h-0 flex-col overflow-hidden border-2 border-border bg-surface">
              <div className="flex shrink-0 items-center justify-between border-b-2 border-border px-5 py-2" style={{ borderTop: `5px solid ${activeTeam?.primaryColor ?? "var(--accent)"}` }}>
                <div><p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.18em] text-text-secondary">{activeTeam?.name} · Coaching department</p><h3 className="mt-1 font-anton text-xl uppercase leading-none text-text-primary">Current Staff</h3></div>
                <div className="flex divide-x divide-border text-right">
                  <div className="px-4"><p className="font-space-mono text-[6px] font-bold uppercase text-text-secondary">Personnel</p><p className="mt-1 font-anton text-base leading-none text-text-primary">{activeStaff.length} <span className="font-space-mono text-[6px] uppercase text-text-secondary">· {activeAssignments.length} roles</span></p></div>
                  <div className="px-4"><p className="font-space-mono text-[6px] font-bold uppercase text-text-secondary">Staff spend</p><p className="mt-1 font-anton text-base leading-none text-text-primary">{formatSalary(activeTeam ? careerStaff.financesByTeam[activeTeam.id]?.committedSalary ?? 0 : 0)}</p></div>
                  <div className="pl-4"><p className="font-space-mono text-[6px] font-bold uppercase text-text-secondary">Expiring {currentSeason}</p><p className="mt-1 font-anton text-base leading-none text-text-primary">{activeTeam ? Object.values(careerStaff.contracts).filter((contract) => contract.teamId === activeTeam.id && contract.endSeason === currentSeason).length : 0}</p></div>
                </div>
              </div>
              <div className="grid min-h-0 flex-1 auto-rows-[minmax(50px,25%)] grid-cols-2 content-start overflow-y-auto">
                {activeStaff.map(({ member, primary, secondary }) => {
                  const contract = careerStaff.contracts[member.id];
                  return <button key={member.id} type="button" onClick={() => setSelectedStaffId(member.id)} className="group flex min-h-[50px] items-center gap-3 border-b border-r border-hairline px-4 py-1 text-left hover:bg-accent/5"><span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-black/[0.055] font-space-mono text-[8px] font-bold text-text-primary dark:bg-white/[0.08]">{initials(member.full_name)}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-text-primary group-hover:underline">{member.known_as?.trim() || member.full_name}</span><span className="mt-1 block truncate font-space-mono text-[7px] font-bold uppercase text-text-secondary">{roleLabel(primary.role)}{secondary ? ` · ${roleLabel(secondary.role)}` : ""}</span></span><span className="text-right"><span className="block font-anton text-lg leading-none text-text-primary">{ratingForRole(member, primary.role) ?? "–"}</span><span className="mt-1 block font-space-mono text-[6px] uppercase text-text-secondary">{contract?.endSeason ?? "Rolling"}</span></span></button>;
                })}
                {activeVacancySearches.map((search) => {
                  const interim = search.interimStaffId ? memberById.get(search.interimStaffId) : null;
                  return <div key={search.id} className="flex min-h-[50px] items-center gap-3 border-b border-r border-gold/30 bg-gold/5 px-4 py-1"><span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-gold font-anton text-lg text-gold">+</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-text-primary">Vacant · {roleLabel(search.role)}</span><span className="mt-1 block truncate font-space-mono text-[7px] font-bold uppercase text-gold">Replacement search active{interim ? ` · ${interim.full_name} interim` : ""}</span></span><span className="shrink-0 text-right"><span className="block font-space-mono text-[6px] font-bold uppercase text-text-secondary">Decision</span><span className="mt-1 block font-space-mono text-[7px] text-text-primary">{formatDisplayDate(search.decisionOn)}</span></span></div>;
                })}
              </div>
            </section>

            <aside className="flex min-h-0 flex-col overflow-hidden border-2 border-border bg-surface">
              <div className="shrink-0 border-b-2 border-border px-4 py-3"><p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.18em] text-text-secondary">Club timeline</p><div className="mt-1 flex items-center justify-between"><h3 className="font-anton text-lg uppercase leading-none text-text-primary">Personnel Changes</h3><span className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">{personnelChanges.length} recorded</span></div></div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {personnelChanges.map((event) => {
                  const member = memberById.get(event.staffId);
                  const departure = event.kind === "released" || event.kind === "contract_expired";
                  const roleChange = event.kind === "role_changed";
                  return (
                    <button key={event.id} type="button" onClick={() => member && setSelectedStaffId(member.id)} disabled={!member} className="block w-full border-b border-hairline px-4 py-3 text-left hover:bg-black/[0.025] disabled:cursor-default dark:hover:bg-white/[0.025]">
                      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-xs font-bold text-text-primary">{member?.full_name ?? event.staffId}</p><p className={`mt-1 font-space-mono text-[7px] font-bold uppercase ${departure ? "text-danger" : "text-success"}`}>{personnelChangeLabel(event)}</p></div><span className="shrink-0 font-space-mono text-[7px] text-text-secondary">{formatDisplayDate(event.displayDate)}</span></div>
                      <p className="mt-2 truncate font-space-mono text-[7px] uppercase text-text-secondary">{roleChange && event.previousRoles?.length ? `${event.previousRoles.map(roleLabel).join(" + ")} → ` : ""}{event.roles.length ? event.roles.map(roleLabel).join(" + ") : event.reason ? humanizeValue(event.reason) : "No role recorded"}</p>
                    </button>
                  );
                })}
                {personnelChanges.length === 0 && <div className="flex h-full min-h-32 items-center justify-center px-5 text-center"><p className="font-space-mono text-[8px] font-bold uppercase leading-relaxed text-text-secondary">No hires, departures, renewals or role changes recorded yet</p></div>}
              </div>
            </aside>
          </div>

          <section className="flex min-h-0 flex-col overflow-hidden border-2 border-border bg-surface">
            <div className="flex shrink-0 items-center justify-between border-b-2 border-border px-4 py-2.5"><div className="flex items-center gap-5"><div><p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.16em] text-text-secondary">League-wide directory</p><h3 className="font-anton text-base uppercase leading-none text-text-primary">Staff Market</h3></div><div className="flex overflow-hidden rounded border border-border bg-bg"><button type="button" onClick={() => setMarketScope("free_agents")} className={`px-4 py-2 font-space-mono text-[7px] font-bold uppercase ${marketScope === "free_agents" ? "bg-accent text-white" : "text-text-secondary"}`}>Free agents · {freeAgents.length}</button><button type="button" onClick={() => setMarketScope("contracted")} className={`px-4 py-2 font-space-mono text-[7px] font-bold uppercase ${marketScope === "contracted" ? "bg-[var(--ink)] text-bg" : "text-text-secondary"}`}>Other staff · {contractedRecruitmentTargets.length}</button></div></div><span className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Select a name for the full profile</span></div>
            <div className="grid min-h-0 flex-1 grid-cols-3 content-start overflow-y-auto">
              {directory.map((member) => {
                const contract = careerStaff.contracts[member.id]; const club = teams.find((team) => team.id === contract?.teamId); const role = contract?.primaryRole ?? member.primary_role;
                return <button key={member.id} type="button" onClick={() => setSelectedStaffId(member.id)} className="group flex min-w-0 items-center gap-3 border-b border-r border-hairline px-4 py-2 text-left hover:bg-accent/5">{marketScope === "contracted" && !club && contract?.nationalTeamId ? <NationalTeamFlag teamId={contract.nationalTeamId} className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded border border-black/10 text-xs" /> : <span className="flex size-8 shrink-0 items-center justify-center rounded font-anton text-[9px]" style={{ backgroundColor: marketScope === "contracted" ? club?.primaryColor ?? "var(--border)" : "var(--border)", color: marketScope === "contracted" ? club?.textColor ?? "#fff" : "var(--text-primary)" }}>{marketScope === "contracted" ? club?.shortName ?? contract?.nationalTeamId ?? "?" : initials(member.full_name)}</span>}<span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-text-primary group-hover:underline">{member.known_as?.trim() || member.full_name}</span><span className="mt-0.5 block truncate font-space-mono text-[7px] font-bold uppercase text-text-secondary">{roleLabel(role)}{club ? ` · ${club.shortName}` : nationalEmployer(contract) ? ` · ${nationalEmployer(contract)}` : ""}</span></span><span className="font-anton text-base text-text-primary">{ratingForRole(member, role) ?? "–"}</span></button>;
              })}
            </div>
          </section>
        </main>
        {selectedMember && selectedAssignment && <StaffProfileModal member={selectedMember!} assignment={selectedAssignment!} team={selectedTeam} allowContractActions={false} customFixtures={customFixtures} onClose={() => setSelectedStaffId(null)} />}
      </div>
    );
  }

  if (false) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-4">
        <header className="flex shrink-0 items-center justify-between rounded-lg border-2 border-border bg-surface px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded bg-[var(--ink)] text-bg"><UsersRound className="size-5" /></div>
            <div>
              <p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.22em] text-text-secondary">League staff intelligence · {currentSeason}</p>
              <h2 className="font-anton text-xl uppercase leading-none text-text-primary">League Staff</h2>
            </div>
          </div>
          <div className="flex items-center gap-5 font-space-mono text-[8px] font-bold uppercase text-text-secondary">
            <span>{visibleTeams.length} other clubs</span>
            <span>{contractedRecruitmentTargets.length} contracted staff</span>
            <span>{freeAgents.length} free agents</span>
            <span>{expiringContractCount} expiring</span>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1.55fr)_minmax(12rem,0.72fr)] gap-3 overflow-hidden">
          <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border-2 border-border bg-surface">
            <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2">
              <div><p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.18em] text-accent">Club overview</p><h3 className="font-anton text-base uppercase leading-none text-text-primary">Coaching Teams</h3></div>
              <span className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Select any name for profile, roles and contract</span>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-3 gap-px overflow-hidden bg-border xl:grid-cols-5">
              {visibleTeams.map((team) => {
                const assignments = assignmentsByTeam.get(team.id) ?? [];
                const staffEntries = Array.from(new Set(assignments.map((assignment) => assignment.staff_id))).map((staffId) => {
                  const member = memberById.get(staffId);
                  if (!member) return null;
                  const staffAssignments = assignments.filter((assignment) => assignment.staff_id === staffId);
                  const primaryAssignment = staffAssignments.find((assignment) => assignment.role === member.primary_role) ?? staffAssignments[0];
                  return { member, primaryAssignment, secondaryAssignment: staffAssignments.find((assignment) => assignment !== primaryAssignment) };
                }).filter((entry): entry is NonNullable<typeof entry> => entry !== null);
                const currentHeadCoach = Object.values(careerStaff.contracts).find((contract) => contract.status === "contracted" && contract.teamId === team.id && contract.roles.includes("head_coach"));
                const latestReview = [...careerStaff.performanceReviews].sort((left, right) => right.season - left.season)
                  .find((review) => review.teamId === team.id && review.headCoachStaffId === currentHeadCoach?.staffId);
                const pressure = latestReview?.effectivePressure ?? 0;
                return (
                  <article key={team.id} className="flex min-h-0 flex-col overflow-hidden bg-surface" style={{ borderTop: `4px solid ${team.primaryColor}` }}>
                    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline px-2.5 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded font-anton text-[10px]" style={{ backgroundColor: team.primaryColor, color: team.textColor ?? "#fff" }}>{team.shortName}</span>
                        <div className="min-w-0"><p className="truncate font-anton text-sm uppercase leading-none text-text-primary">{team.shortName}</p><p className="mt-0.5 font-space-mono text-[6px] font-bold uppercase text-text-secondary">{staffEntries.length} staff</p></div>
                      </div>
                      <div className="shrink-0 text-right"><p className="font-anton text-[11px] leading-none text-text-primary">{formatSalary(careerStaff.financesByTeam[team.id]?.committedSalary ?? 0)}</p><p className={`mt-1 font-space-mono text-[6px] font-bold uppercase ${!currentHeadCoach || pressure >= 65 ? "text-danger" : pressure >= 35 ? "text-gold" : "text-success"}`}>{!currentHeadCoach ? "Vacant" : `${latestReview ? humanizeValue(latestReview.security) : "Secure"} ${pressure.toFixed(0)}`}</p></div>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto">
                      {staffEntries.map(({ member, primaryAssignment, secondaryAssignment }) => (
                        <button key={member.id} type="button" onClick={() => setSelectedStaffId(member.id)} className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-hairline px-2.5 py-1.5 text-left hover:bg-accent/5">
                          <div className="min-w-0"><p className="truncate text-[11px] font-bold leading-tight text-text-primary group-hover:underline">{member.known_as?.trim() || member.full_name}</p><p className="truncate font-space-mono text-[6px] font-bold uppercase text-text-secondary">{roleLabel(primaryAssignment.role)}{secondaryAssignment ? ` + ${roleLabel(secondaryAssignment.role)}` : ""}</p></div>
                          <div className="text-right"><span className="font-anton text-sm leading-none text-text-primary">{ratingForRole(member, primaryAssignment.role) ?? "–"}</span>{secondaryAssignment && <span className="ml-1 font-space-mono text-[6px] font-bold text-accent">/{ratingForRole(member, secondaryAssignment.role) ?? "–"}</span>}</div>
                        </button>
                      ))}
                      {staffEntries.length === 0 && <p className="px-3 py-5 text-center font-space-mono text-[7px] font-bold uppercase text-text-secondary">No staff assigned</p>}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <div className="grid min-h-0 grid-cols-2 gap-3 overflow-hidden">
            <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border-2 border-border bg-surface">
              <div className="flex shrink-0 items-center justify-between border-b border-border px-3 py-2"><div><p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.16em] text-accent">Available now</p><h3 className="font-anton text-sm uppercase leading-none text-text-primary">Free Agents</h3></div><span className="font-space-mono text-[7px] font-bold text-text-secondary">{freeAgents.length}</span></div>
              <div className="grid min-h-0 flex-1 grid-cols-2 content-start overflow-y-auto">
                {freeAgents.map((member) => (
                  <button key={member.id} type="button" onClick={() => setSelectedStaffId(member.id)} className="group flex min-w-0 items-center gap-2 border-b border-r border-hairline px-3 py-1.5 text-left hover:bg-accent/5">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent/10 font-space-mono text-[6px] font-bold text-text-primary">{initials(member.full_name)}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-bold text-text-primary group-hover:underline">{member.known_as?.trim() || member.full_name}</span><span className="block truncate font-space-mono text-[6px] font-bold uppercase text-text-secondary">{roleLabel(member.primary_role)}</span></span>
                    <span className="font-anton text-sm text-text-primary">{ratingForRole(member, member.primary_role) ?? "–"}</span>
                  </button>
                ))}
                {freeAgents.length === 0 && <p className="col-span-2 px-3 py-5 text-center font-space-mono text-[7px] font-bold uppercase text-text-secondary">No free agents</p>}
              </div>
            </section>

            <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border-2 border-border bg-surface">
              <div className="flex shrink-0 items-center justify-between border-b border-border px-3 py-2"><div><p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.16em] text-gold">League directory</p><h3 className="font-anton text-sm uppercase leading-none text-text-primary">Other Staff</h3></div><span className="font-space-mono text-[7px] font-bold text-text-secondary">{contractedRecruitmentTargets.length}</span></div>
              <div className="grid min-h-0 flex-1 grid-cols-2 content-start overflow-y-auto">
                {contractedRecruitmentTargets.map((member) => {
                  const contract = careerStaff.contracts[member.id];
                  const club = teams.find((team) => team.id === contract?.teamId);
                  return (
                    <button key={member.id} type="button" onClick={() => setSelectedStaffId(member.id)} className="group flex min-w-0 items-center gap-2 border-b border-r border-hairline px-3 py-1.5 text-left hover:bg-gold/5">
                      {!club && contract?.nationalTeamId ? <NationalTeamFlag teamId={contract.nationalTeamId} className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded border border-black/10 text-xs" /> : <span className="flex size-6 shrink-0 items-center justify-center rounded font-anton text-[7px]" style={{ backgroundColor: club?.primaryColor ?? "var(--border)", color: club?.textColor ?? "#fff" }}>{club?.shortName ?? contract?.nationalTeamId ?? "?"}</span>}
                      <span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-bold text-text-primary group-hover:underline">{member.known_as?.trim() || member.full_name}</span><span className="block truncate font-space-mono text-[6px] font-bold uppercase text-text-secondary">{roleLabel(contract?.primaryRole ?? member.primary_role)}</span></span>
                      <span className="font-anton text-sm text-text-primary">{ratingForRole(member, contract?.primaryRole ?? member.primary_role) ?? "–"}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
        {selectedMember && selectedAssignment && <StaffProfileModal member={selectedMember!} assignment={selectedAssignment!} team={selectedTeam} allowContractActions={false} customFixtures={customFixtures} onClose={() => setSelectedStaffId(null)} />}
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 overflow-y-auto pr-1">
      <div className="mb-5 flex flex-col gap-3 border-2 border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded bg-[var(--ink)] text-bg">
            <BriefcaseBusiness className="size-5" />
          </div>
          <div>
            <p className="font-space-mono text-[8px] font-bold uppercase tracking-[0.2em] text-text-secondary">{mode === "club" ? "Your club · contracts and recruitment" : `League staff intelligence · ${currentSeason}`}</p>
            <h2 className="font-anton text-2xl uppercase leading-none text-text-primary">{mode === "club" ? "Staff Management" : "League Staff"}</h2>
          </div>
        </div>
        <div className="flex items-center gap-4 font-space-mono text-[9px] font-bold uppercase tracking-wider text-text-secondary">
          <span>{visibleTeams.length} {visibleTeams.length === 1 ? "club" : "clubs"}</span>
          <span>{mode === "club" ? userStaffContracts.length : displayData?.assignments.filter((assignment) => assignment.team_id !== userTeamId).length ?? 0} staff</span>
          <span>{expiringContractCount} expiring</span>
        </div>
      </div>

      {mode === "club" && <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <section className="border-2 border-border bg-surface p-4">
          <p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.2em] text-text-secondary">Annual staff budget</p>
          <p className="mt-2 font-anton text-2xl text-text-primary">{formatSalary(userFinance?.annualBudget ?? 0)}</p>
          <div className="mt-3 h-2 overflow-hidden rounded bg-border">
            <div className="h-full bg-accent" style={{ width: `${Math.min(100, ((userFinance?.committedSalary ?? 0) / Math.max(1, userFinance?.annualBudget ?? 1)) * 100)}%` }} />
          </div>
          <p className="mt-2 font-space-mono text-[8px] font-bold uppercase text-text-secondary">
            {formatSalary(userFinance?.committedSalary ?? 0)} committed to salaries
          </p>
        </section>
        <section className="border-2 border-border bg-surface p-4">
          <p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.2em] text-text-secondary">Core vacancies</p>
          <p className="mt-2 font-anton text-2xl text-text-primary">{vacantUserRoles.length}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {vacantUserRoles.length > 0
              ? vacantUserRoles.map((role) => <span key={role} className="rounded border border-danger/30 bg-danger/10 px-2 py-1 font-space-mono text-[7px] font-bold uppercase text-danger">{roleLabel(role)}</span>)
              : <span className="font-space-mono text-[8px] font-bold uppercase text-success">All core roles covered</span>}
          </div>
        </section>
        <section className="border-2 border-border bg-surface p-4">
          <p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.2em] text-text-secondary">Recent league activity</p>
          <div className="mt-2 space-y-2">
            {recentStaffEvents.length > 0 ? recentStaffEvents.map((event) => (
              <div key={event.id} className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-semibold text-text-primary">{memberById.get(event.staffId)?.full_name ?? "Staff member"}</span>
                <span className="shrink-0 font-space-mono text-[7px] font-bold uppercase text-text-secondary">{event.teamId ?? "FA"} · {humanizeValue(event.kind)}</span>
              </div>
            )) : <p className="font-space-mono text-[8px] uppercase text-text-secondary">No career transactions yet</p>}
          </div>
        </section>
      </div>}

      {true && (
        <section className="mb-4 overflow-hidden border-2 border-border bg-surface">
          <div className="flex items-center justify-between border-b-2 border-border px-4 py-3">
            <div>
              <p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.2em] text-text-secondary">Career transaction register</p>
              <h3 className="mt-1 font-anton text-lg uppercase text-text-primary">All League Hires &amp; Departures</h3>
            </div>
            <span className="font-space-mono text-[8px] font-bold uppercase text-text-secondary">{leagueStaffEvents.length} recorded</span>
          </div>
          <div className="max-h-56 divide-y divide-hairline overflow-y-auto">
            {leagueStaffEvents.map((event) => {
              const eventTeam = teams.find((team) => team.id === event.teamId);
              return (
                <div key={event.id} className="grid grid-cols-[7rem_minmax(0,1fr)_9rem_8rem] items-center gap-3 px-4 py-2.5 text-xs">
                  <span className="font-space-mono text-[8px] font-bold text-text-secondary">{formatDisplayDate(event.effectiveOn)}</span>
                  <span className="truncate font-bold text-text-primary">{memberById.get(event.staffId)?.full_name ?? event.staffId}</span>
                  <span className="truncate font-space-mono text-[8px] font-bold uppercase text-text-secondary">{eventTeam?.shortName ?? event.teamId ?? "Free agent"}</span>
                  <span className={`text-right font-space-mono text-[8px] font-bold uppercase ${event.kind === "appointed" || event.kind === "contract_renewed" ? "text-success" : "text-danger"}`}>{humanizeValue(event.kind)}</span>
                </div>
              );
            })}
            {leagueStaffEvents.length === 0 && <p className="px-4 py-6 text-center font-space-mono text-[9px] uppercase text-text-secondary">No league staff movements recorded yet</p>}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {visibleTeams.map((team) => {
          const assignments = assignmentsByTeam.get(team.id) ?? [];
          const staffEntries = Array.from(new Set(assignments.map((assignment) => assignment.staff_id)))
            .map((staffId) => {
              const member = memberById.get(staffId);
              if (!member) return null;
              const staffAssignments = assignments.filter((assignment) => assignment.staff_id === staffId);
              const primaryAssignment = staffAssignments.find((assignment) => assignment.role === member.primary_role)
                ?? staffAssignments[0];
              return {
                member,
                primaryAssignment,
                secondaryAssignments: staffAssignments.filter((assignment) => assignment !== primaryAssignment),
              };
            })
            .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
          const activeSearches = careerStaff.recruitmentSearches.filter((search) => (
            search.teamId === team.id && search.status === "active"
          ));
          const currentHeadCoach = Object.values(careerStaff.contracts).find((contract) => (
            contract.status === "contracted" && contract.teamId === team.id && contract.roles.includes("head_coach")
          ));
          const latestReview = [...careerStaff.performanceReviews]
            .sort((left, right) => right.season - left.season)
            .find((review) => review.teamId === team.id && review.headCoachStaffId === currentHeadCoach?.staffId);
          const securityLabel = !currentHeadCoach
            ? "Vacant"
            : latestReview ? humanizeValue(latestReview.security) : "Secure";
          const displayedPressure = latestReview?.effectivePressure ?? 0;
          const securityColor = !currentHeadCoach
            ? "text-danger"
            : !latestReview
              ? "text-success"
            : latestReview.effectivePressure >= 65
              ? "text-danger"
              : latestReview.effectivePressure >= 35
                ? "text-gold"
                : "text-success";
          return (
            <section key={team.id} className="overflow-hidden border-2 border-border bg-surface shadow-sm">
              <div
                className="flex items-center justify-between border-b-2 border-border px-4 py-3"
                style={{ borderTop: `5px solid ${team.primaryColor}` }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex size-10 shrink-0 items-center justify-center rounded font-anton text-sm"
                    style={{ backgroundColor: team.primaryColor, color: team.textColor ?? "#fff" }}
                  >
                    {team.shortName}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-anton text-lg uppercase leading-none text-text-primary">{team.name}</h3>
                    <p className="mt-1 font-space-mono text-[8px] font-bold uppercase tracking-wider text-text-secondary">{staffEntries.length} staff · {assignments.length} positions</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-right">
                  {true && (
                    <div className="border-r border-border pr-3">
                      <p className="font-space-mono text-[7px] font-bold uppercase tracking-wider text-text-secondary">Head coach security</p>
                      <p className={`mt-0.5 font-space-mono text-[8px] font-bold uppercase ${securityColor}`}>{securityLabel}{currentHeadCoach ? ` · ${displayedPressure.toFixed(0)}` : ""}</p>
                    </div>
                  )}
                  <div>
                    <p className="font-space-mono text-[7px] font-bold uppercase tracking-wider text-text-secondary">Annual staff spend</p>
                    <p className="mt-0.5 font-anton text-base leading-none text-text-primary">
                      {formatSalary(careerStaff.financesByTeam[team.id]?.committedSalary ?? 0)}
                    </p>
                  </div>
                  <UsersRound className="size-5 text-text-secondary" />
                </div>
              </div>

              <div className="divide-y divide-hairline">
                {staffEntries.map(({ member, primaryAssignment, secondaryAssignments }) => {
                  return (
                    <button
                      type="button"
                      key={member.id}
                      onClick={() => setSelectedStaffId(member.id)}
                      className="group w-full px-4 py-3 text-left transition-colors hover:bg-black/[0.025] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent dark:hover:bg-white/[0.025]"
                      aria-label={`View ${member.known_as?.trim() || member.full_name}'s staff profile`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-black/[0.06] font-space-mono text-[9px] font-bold text-text-primary dark:bg-white/[0.08]">
                          {initials(member.full_name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-barlow text-sm font-bold text-text-primary underline-offset-2 group-hover:underline">{member.known_as?.trim() || member.full_name}</p>
                          <p className="font-space-mono text-[8px] font-bold uppercase tracking-[0.14em] text-text-secondary">{roleLabel(primaryAssignment.role)}</p>
                        </div>
                        {ratingForRole(member, primaryAssignment.role) !== null && (
                          <div className="shrink-0 text-right">
                            <p className="font-anton text-lg leading-none text-text-primary">{ratingForRole(member, primaryAssignment.role)}</p>
                            <p className="mt-1 font-space-mono text-[7px] font-bold uppercase text-text-secondary">Primary rating</p>
                          </div>
                        )}
                      </div>
                      {secondaryAssignments.map((assignment) => (
                        <div key={assignment.role} className="ml-12 mt-2 flex items-center justify-between gap-3 border-l-2 border-accent/40 bg-accent/5 px-3 py-2">
                          <div className="min-w-0">
                            <p className="font-space-mono text-[7px] font-bold uppercase tracking-[0.16em] text-accent">Secondary role</p>
                            <p className="mt-0.5 truncate font-space-mono text-[8px] font-bold uppercase tracking-[0.12em] text-text-primary">{roleLabel(assignment.role)}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-anton text-base leading-none text-text-primary">{ratingForRole(member, assignment.role) ?? "–"}</p>
                            <p className="mt-1 font-space-mono text-[6px] font-bold uppercase text-text-secondary">Role ability</p>
                          </div>
                        </div>
                      ))}
                    </button>
                  );
                })}
                {activeSearches.map((search) => {
                  const interim = search.interimStaffId ? memberById.get(search.interimStaffId) : undefined;
                  return (
                    <div key={search.id} className="flex items-center justify-between gap-3 bg-gold/5 px-4 py-3">
                      <div className="min-w-0">
                        <p className="font-barlow text-sm font-bold text-text-primary">Vacant · {roleLabel(search.role)}</p>
                        <p className="mt-1 font-space-mono text-[7px] font-bold uppercase tracking-wider text-text-secondary">
                          {interim ? `${interim.full_name} serving as interim` : "No interim available"}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-space-mono text-[7px] font-bold uppercase text-gold">Recruiting</p>
                        <p className="mt-1 font-space-mono text-[7px] text-text-secondary">Decision {formatDisplayDate(search.decisionOn)}</p>
                      </div>
                    </div>
                  );
                })}
                {staffEntries.length === 0 && activeSearches.length === 0 && (
                  <div className="px-4 py-8 text-center font-space-mono text-[9px] uppercase tracking-wider text-text-secondary">No starting staff assigned</div>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {mode === "club" && <section className="mt-4 overflow-hidden border-2 border-border bg-surface shadow-sm">
          <div className="flex items-center justify-between border-b-2 border-border border-t-[5px] border-t-accent px-4 py-3">
            <div>
              <h3 className="font-anton text-lg uppercase leading-none text-text-primary">Free agents</h3>
              <p className="mt-1 font-space-mono text-[8px] font-bold uppercase tracking-wider text-text-secondary">{freeAgents.length} recruitable staff</p>
            </div>
            <BriefcaseBusiness className="size-5 text-text-secondary" />
          </div>
          <div className="grid grid-cols-1 divide-y divide-hairline md:grid-cols-2 md:divide-x md:divide-y-0 xl:grid-cols-3">
            {freeAgents.map((member) => (
              <button
                type="button"
                key={member.id}
                onClick={() => setSelectedStaffId(member.id)}
                className="group flex w-full items-center gap-3 border-b border-hairline px-4 py-3 text-left transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.025]"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/10 font-space-mono text-[9px] font-bold text-text-primary">{initials(member.full_name)}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-text-primary group-hover:underline">{member.known_as?.trim() || member.full_name}</p>
                  <p className="font-space-mono text-[8px] font-bold uppercase tracking-wider text-text-secondary">{roleLabel(member.primary_role)}</p>
                </div>
                <span className="font-anton text-lg text-text-primary">{ratingForRole(member, member.primary_role) ?? "–"}</span>
              </button>
            ))}
            {freeAgents.length === 0 && (
              <div className="px-4 py-8 text-center font-space-mono text-[9px] uppercase tracking-wider text-text-secondary md:col-span-2 xl:col-span-3">
                No unattached staff found
              </div>
            )}
          </div>
        </section>}
      {mode === "club" && <section className="mt-4 overflow-hidden border-2 border-border bg-surface shadow-sm">
        <div className="flex items-center justify-between border-b-2 border-border border-t-[5px] border-t-gold px-4 py-3">
          <div>
            <h3 className="font-anton text-lg uppercase leading-none text-text-primary">Contracted Recruitment Targets</h3>
            <p className="mt-1 font-space-mono text-[8px] font-bold uppercase tracking-wider text-text-secondary">Approach staff at another club and define their new responsibilities</p>
          </div>
          <UserPlus className="size-5 text-text-secondary" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
          {contractedRecruitmentTargets.map((member) => {
            const contract = careerStaff.contracts[member.id];
            const club = teams.find((team) => team.id === contract?.teamId);
            return (
              <button type="button" key={member.id} onClick={() => setSelectedStaffId(member.id)} className="group flex items-center gap-3 border-b border-r border-hairline px-4 py-3 text-left transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.025]">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold/10 font-space-mono text-[9px] font-bold text-text-primary">{initials(member.full_name)}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-text-primary group-hover:underline">{member.known_as?.trim() || member.full_name}</p>
                  <p className="font-space-mono text-[8px] font-bold uppercase tracking-wider text-text-secondary">{club?.shortName ?? nationalEmployer(contract) ?? contract?.teamId} · {roleLabel(contract?.primaryRole ?? member.primary_role)}</p>
                </div>
                <span className="font-anton text-lg text-text-primary">{ratingForRole(member, contract?.primaryRole ?? member.primary_role) ?? "–"}</span>
              </button>
            );
          })}
        </div>
      </section>}
      {selectedMember && selectedAssignment && (
        <StaffProfileModal
          customFixtures={customFixtures}
          member={selectedMember}
          assignment={selectedAssignment}
          team={selectedTeam}
          allowContractActions={mode === "club"}
          onClose={() => setSelectedStaffId(null)}
        />
      )}
    </div>
  );
}

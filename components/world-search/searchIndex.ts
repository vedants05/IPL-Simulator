import type { StaffDirectoryPayload } from "@/lib/logic/staffDirectoryClient";
import type { CareerStaffState } from "@/lib/logic/staffContracts";
import type { HistoricalPlayerSnapshot } from "@/lib/logic/careerLifecycle";
import type { Player, Team } from "@/lib/types";
import { INTERNATIONAL_TEAMS, type InternationalCareerState } from "@/lib/logic/international";
import { SMAT_TEAMS, type SmatCareerState } from "@/lib/logic/smat";
import { HOME_STADIUMS } from "@/lib/data/pitchCurator";
import { internationalMatchVenues } from "@/lib/data/internationalVenues";
import { smatMatchVenues } from "@/lib/data/smatVenues";
import { smatRegionalTeams } from "@/lib/data/smatRegions";
import { cityPlace, countryPlace, indianOrigin, normalize, type Place } from "./geography";

export const categories = {
  player: "Players", retired: "Retired players", staff: "Staff", team: "Teams", stadium: "Stadiums",
} as const;
export type Category = keyof typeof categories;
type Venue = (typeof smatMatchVenues.all)[number];
export type SearchEntry = {
  id: string;
  kind: Category;
  name: string;
  detail: string;
  aliases?: string;
  origin?: Place;
  based?: Place;
  href?: string;
  venue?: Venue;
};
export type IndexedEntry = SearchEntry & { normalizedName: string; search: string };

const indianTeamRegions = new Map(Object.entries(smatRegionalTeams).flatMap(([region, ids]) => ids.map(id => [id, region] as const)));
const indianTeamCities: Record<string, string> = {
  BENGAL: "Kolkata", DELHI: "Delhi", HYDERABAD: "Hyderabad", JHARKHAND: "Ranchi", KARNATAKA: "Bengaluru",
  MUMBAI: "Mumbai", PUNJAB: "Mohali", RAJASTHAN: "Jaipur", SAURASHTRA: "Rajkot",
  TAMIL_NADU: "Chennai", UTTARAKHAND: "Dehradun", VIDARBHA: "Nagpur",
};

const detail = (...parts: Array<string | undefined>) => parts.filter(Boolean).join(" · ");
const formatRole = (role?: string) => role?.replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase());
const profile = (kind: string, id: string) => "/game/" + kind + "/" + encodeURIComponent(id);
const india = { countries: ["in"] };
const allVenues = Array.from(new Map([...internationalMatchVenues.all, ...smatMatchVenues.all].map(venue => [venue.id, venue])).values());
const canonicalTeamPlaces = new Map<string, Place | undefined>(HOME_STADIUMS.map(venue => [venue.teamId, cityPlace(venue.location)]));
const nationalTeamNames = new Map(INTERNATIONAL_TEAMS.map(team => [team.id, team.name]));
const domesticTeamNames = new Map(SMAT_TEAMS.map(team => [team.id, team.name]));
const domesticTeamPlaces = new Map(SMAT_TEAMS.map(team => [team.id,
  cityPlace(indianTeamCities[team.id]) ?? { ...india, region: indianTeamRegions.get(team.id) },
]));

function personPlace(country?: string, state?: string) {
  const place = countryPlace(country);
  if (place?.countries.includes("in")) return { ...place, region: indianOrigin(state), city: cityPlace(state)?.city };
  return place;
}

export function buildWorldIndex({
  players, retired, teams, staff, directory, international, smat,
}: {
  players: Record<string, Player>;
  retired: Record<string, HistoricalPlayerSnapshot>;
  teams: Record<string, Team>;
  staff: CareerStaffState;
  directory: StaffDirectoryPayload["members"];
  international: InternationalCareerState | null;
  smat: SmatCareerState | null;
}): IndexedEntry[] {
  const entries: SearchEntry[] = [];
  const franchisePlace = (id?: string | null) => id ? cityPlace(teams[id]?.city) ?? canonicalTeamPlaces.get(id) : undefined;
  for (const player of Object.values(players)) {
    if (retired[player.id]) continue;
    const employer = player.currentTeamId ?? player.retainedByTeamId;
    entries.push({
      kind: "player", id: player.id, name: player.name, detail: detail(player.role, employer ? teams[employer]?.name : undefined),
      aliases: detail(player.country, player.state, player.nationality),
      origin: personPlace(player.country ?? player.nationality, player.state), based: franchisePlace(employer),
      href: profile("players", player.id),
    });
  }
  for (const player of Object.values(retired)) {
    const lastTeam = (player.iplHistory ?? []).reduce<Player["iplHistory"][number] | undefined>(
      (latest, record) => !latest || record.season > latest.season ? record : latest, undefined,
    )?.teamId;
    entries.push({
      kind: "retired", id: player.id, name: player.name, detail: detail(player.role, "Retired " + player.retirementSeason, lastTeam ? teams[lastTeam]?.name : undefined),
      aliases: detail(player.country, player.state, player.nationality),
      origin: personPlace(player.country ?? player.nationality, player.state), based: franchisePlace(lastTeam),
      href: profile("players", player.id),
    });
  }
  for (const player of Object.values(international?.profiles ?? {})) {
    if (player.fullPlayerId || player.unavailable) continue;
    entries.push({
      kind: "player", id: player.id, name: player.name, detail: detail(player.role, nationalTeamNames.get(player.countryId)),
      origin: countryPlace(player.countryId),
    });
  }
  for (const squad of Object.values(smat?.activeSeason?.squads ?? {})) {
    for (const player of squad) {
      if (player.fullPlayerId) continue;
      // The roster records the state team, but not a birthplace for generated players.
      entries.push({
        kind: "player", id: player.id, name: player.name, detail: detail(player.role, domesticTeamNames.get(player.teamId), "SMAT"),
        origin: india, based: domesticTeamPlaces.get(player.teamId),
      });
    }
  }
  const staffDirectory = new Map([...directory, ...Object.values(staff.generatedProfiles)].map(person => [person.id, person]));
  for (const id of Array.from(new Set([...Array.from(staffDirectory.keys()), ...Object.keys(staff.contracts)]))) {
    const person = staffDirectory.get(id);
    const contract = staff.contracts[id];
    const name = contract?.fullName ?? person?.full_name;
    if (typeof name !== "string" || !name) continue;
    const country = contract?.country || (typeof person?.country === "string" ? person.country : undefined);
    const region = person && "state" in person && typeof person.state === "string" ? person.state : undefined;
    const role = contract?.primaryRole ?? person?.primary_role;
    const nationalTeam = contract?.nationalTeamId ?? undefined;
    const employer = contract?.teamId ? teams[contract.teamId]?.name : nationalTeam ? nationalTeamNames.get(nationalTeam) : undefined;
    entries.push({
      kind: "staff", id, name,
      detail: detail(typeof role === "string" ? formatRole(role) : undefined, employer, contract?.status === "retired" ? "Retired" : undefined),
      aliases: detail(typeof person?.known_as === "string" ? person.known_as : undefined, country),
      origin: personPlace(country, region),
      based: franchisePlace(contract?.teamId) ?? countryPlace(nationalTeam),
      href: profile("staff", id),
    });
  }
  for (const team of Object.values(teams)) {
    const place = franchisePlace(team.id) ?? india;
    entries.push({
      kind: "team", id: team.id, name: team.name,
      detail: detail("IPL", team.city, team.homeGround), aliases: team.shortName,
      origin: place, based: place, href: profile("teams", team.id),
    });
  }
  for (const team of INTERNATIONAL_TEAMS) {
    const place = countryPlace(team.id);
    const squadSize = international?.teams[team.id]?.squad.length;
    entries.push({
      kind: "team", id: "national:" + team.id, name: team.name,
      detail: detail("National team", squadSize ? squadSize + " players" : undefined), aliases: team.shortName,
      origin: place, based: place,
    });
  }
  for (const team of SMAT_TEAMS) {
    const place = domesticTeamPlaces.get(team.id);
    entries.push({
      kind: "team", id: "domestic:" + team.id, name: team.name,
      detail: detail("SMAT", team.division === "plate" ? "Plate at career start" : undefined),
      aliases: team.shortName, origin: place, based: place,
    });
  }
  for (const venue of allVenues) {
    const place = cityPlace(venue.location) ?? countryPlace(venue.country);
    entries.push({
      kind: "stadium", id: venue.id, name: venue.name, detail: detail(venue.location, venue.country),
      aliases: venue.aliases.join(" "), origin: place, based: place, venue,
      href: profile("stadiums", venue.id),
    });
  }
  return entries.map(entry => ({
    ...entry,
    normalizedName: normalize(entry.name),
    search: normalize(detail(entry.name, entry.detail, entry.aliases, categories[entry.kind])),
  })).sort((a, b) => a.name.localeCompare(b.name));
}

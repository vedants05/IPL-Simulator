import { HOME_STADIUMS } from "./pitchCurator";

const pitchProfiles = {
  B: { label: "Balanced", runs: 0, pace: 0, spin: 0 },
  F: { label: "Flat and true", runs: 8, pace: -0.10, spin: -0.10 },
  S: { label: "Seam-friendly", runs: -5, pace: 0.35, spin: 0 },
  P: { label: "Firm and bouncy", runs: 2, pace: 0.22, spin: 0 },
  T: { label: "Dry turner", runs: -6, pace: 0, spin: 0.38 },
  L: { label: "Slow and low", runs: -8, pace: 0.10, spin: 0.20 },
} as const;

type ProfileCode = keyof typeof pitchProfiles;
export type MatchPitchProfile = (typeof pitchProfiles)[ProfileCode];
export const balancedMatchPitch: MatchPitchProfile = pitchProfiles.B;

export interface MatchVenueAssignment {
  venueId?: string;
  pitchId?: string;
}

interface MatchPitch {
  id: string;
  label: string;
  profile: MatchPitchProfile;
}

export interface MatchVenue {
  id: string;
  name: string;
  location: string;
  country: string;
  straightMetres: number;
  wideMetres: number;
  pitches: MatchPitch[];
  aliases: readonly string[];
}

export type VenueEntry = readonly [
  id: string, name: string, location: string, profiles: readonly ProfileCode[],
  straightMetres: number, wideMetres: number, aliases?: readonly string[],
];

export function makeMatchVenues(country: string, entries: readonly VenueEntry[]): MatchVenue[] {
  return entries.map(([id, name, location, profiles, straightMetres, wideMetres, aliases = []]) => ({
    id, name, location, country, straightMetres, wideMetres, aliases,
    pitches: profiles.map((code, index) => ({
      id: `${id}-${index + 1}`, label: pitchProfiles[code].label, profile: pitchProfiles[code],
    })),
  }));
}

// These are the catalogue's published IPL defaults. Club pitch preparation is save-specific.
const iplVenueProfiles: Record<string, readonly ProfileCode[]> = {
  "eden-gardens": ["F", "T", "S"],
  "m-chinnaswamy-stadium": ["F", "L"],
  "wankhede-stadium": ["P", "T"],
  "ma-chidambaram-stadium": ["T", "B"],
  "arun-jaitley-stadium": ["F", "L"],
  "ekana-cricket-stadium": ["L", "S"],
  "rajiv-gandhi-international-stadium": ["F", "T"],
  "narendra-modi-stadium": ["P", "L", "B"],
  "sawai-mansingh-stadium": ["B", "L"],
  "maharaja-yadavindra-singh-stadium": ["S", "P"],
};

export const sharedIplVenues: MatchVenue[] = HOME_STADIUMS.map(stadium => {
  const pitches = stadium.pitches.map((pitch, index) => ({
    id: pitch.id, label: pitch.name,
    profile: pitchProfiles[iplVenueProfiles[stadium.id]?.[index] ?? "B"],
  }));
  const preferred = pitches.findIndex(pitch => pitch.id === stadium.defaultPitchId);
  if (preferred > 0) pitches.unshift(...pitches.splice(preferred, 1));
  return {
    id: stadium.id, name: stadium.name, location: stadium.location, country: "India",
    ...stadium.defaultBoundaryDimensions,
    aliases: stadium.teamId === "SRH" ? ["Rajiv Gandhi International Stadium, Hyderabad"] : [],
    pitches,
  };
});

export const matchVenueName = (venue: MatchVenue): string => `${venue.name}, ${venue.location}`;

export function assignMatchVenue(venue: MatchVenue, index: number): Required<MatchVenueAssignment> {
  const alternate = index % (venue.pitches.length * 2 - 1);
  const pitchIndex = alternate % 2 === 0 ? 0 : (alternate + 1) / 2;
  return { venueId: venue.id, pitchId: venue.pitches[pitchIndex].id };
}

export function indexMatchVenues(venues: readonly MatchVenue[]) {
  const byId = new Map(venues.map(venue => [venue.id, venue]));
  const pitches = new Map(venues.flatMap(venue => venue.pitches.map(pitch => [pitch.id, pitch] as const)));
  return {
    all: venues,
    venue: (id?: string) => id ? byId.get(id) : undefined,
    pitch: (id?: string) => id ? pitches.get(id) : undefined,
  };
}

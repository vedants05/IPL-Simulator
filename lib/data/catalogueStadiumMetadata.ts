import type { CuratorPitch, PitchPreference } from "./pitchCurator";

export interface CatalogueStadiumMetadata {
  capacity: number;
  opened: number;
  outfield: {
    speed: "Lightning Fast" | "Fast" | "Medium-Fast" | "Medium";
    grass: string;
    drainage: string;
  };
}

const defaultOutfield: CatalogueStadiumMetadata["outfield"] = {
  speed: "Fast",
  grass: "Bermuda turf",
  drainage: "Good natural drainage",
};

export const catalogueStadiumMetadata: Record<string, CatalogueStadiumMetadata> = {
  // SMAT Domestic Venues
  "holkar-stadium": {
    capacity: 30000,
    opened: 1926,
    outfield: { speed: "Lightning Fast", grass: "Bermuda turf", drainage: "Good sub-surface drainage" },
  },
  "emerald-high-school-ground": {
    capacity: 2000,
    opened: 2010,
    outfield: { speed: "Fast", grass: "Local turf", drainage: "Standard drainage" },
  },
  "niranjan-shah-stadium": {
    capacity: 28000,
    opened: 2013,
    outfield: { speed: "Fast", grass: "Lush Bermuda", drainage: "Modern sub-surface drainage" },
  },
  "aca-vdca-visakhapatnam": {
    capacity: 27500,
    opened: 2003,
    outfield: { speed: "Fast", grass: "Coastal Bermuda", drainage: "Quick-dry sandy base" },
  },
  "mca-stadium-gahunje": {
    capacity: 42700,
    opened: 2012,
    outfield: { speed: "Fast", grass: "Bermuda turf", drainage: "Sub-air drainage system" },
  },
  "dy-patil-academy-ambi": {
    capacity: 3000,
    opened: 2010,
    outfield: { speed: "Medium-Fast", grass: "Bermuda turf", drainage: "Good natural drainage" },
  },
  "motera-ground-b": {
    capacity: 5000,
    opened: 2020,
    outfield: { speed: "Fast", grass: "Bermuda turf", drainage: "Sand-based quick drainage" },
  },
  "gymkhana-ground-secunderabad": {
    capacity: 5000,
    opened: 1950,
    outfield: { speed: "Medium-Fast", grass: "Local turf", drainage: "Standard drainage" },
  },
  "nagaland-cricket-stadium": {
    capacity: 10000,
    opened: 2012,
    outfield: { speed: "Medium-Fast", grass: "Hill turf", drainage: "Sloped natural drainage" },
  },
  "sovima-cricket-ground": {
    capacity: 2000,
    opened: 2015,
    outfield: { speed: "Medium", grass: "Local turf", drainage: "Good natural drainage" },
  },
  "vca-jamtha": {
    capacity: 45000,
    opened: 2008,
    outfield: { speed: "Fast", grass: "Bermuda turf", drainage: "Modern sub-surface drainage" },
  },
  "vca-civil-lines": {
    capacity: 40000,
    opened: 1969,
    outfield: { speed: "Medium-Fast", grass: "Traditional turf", drainage: "Standard drainage" },
  },
  "jsca-international-stadium": {
    capacity: 50000,
    opened: 2013,
    outfield: { speed: "Fast", grass: "Bermuda turf", drainage: "Sub-surface drainage" },
  },
  "jsca-oval-ground": {
    capacity: 5000,
    opened: 2013,
    outfield: { speed: "Medium-Fast", grass: "Bermuda turf", drainage: "Good natural drainage" },
  },
  "abhimanyu-cricket-academy": {
    capacity: 3000,
    opened: 2015,
    outfield: { speed: "Medium-Fast", grass: "Valley turf", drainage: "Good natural drainage" },
  },
  "maharana-pratap-college-ground": {
    capacity: 25000,
    opened: 2016,
    outfield: { speed: "Fast", grass: "Lush Bermuda", drainage: "Modern sub-surface drainage" },
  },
  "ekana-ground-b": {
    capacity: 5000,
    opened: 2017,
    outfield: { speed: "Medium-Fast", grass: "Bermuda turf", drainage: "Sand-based drainage" },
  },
  "jadavpur-second-campus": {
    capacity: 5000,
    opened: 2005,
    outfield: { speed: "Medium-Fast", grass: "Lush green turf", drainage: "Good natural drainage" },
  },
  "is-bindra-stadium": {
    capacity: 26950,
    opened: 1993,
    outfield: { speed: "Fast", grass: "Lush green turf", drainage: "Good sub-surface drainage" },
  },
  "niranjan-shah-ground-c": {
    capacity: 3000,
    opened: 2013,
    outfield: { speed: "Fast", grass: "Bermuda turf", drainage: "Good natural drainage" },
  },
  "pvg-raju-aca-complex": {
    capacity: 4000,
    opened: 2015,
    outfield: { speed: "Medium-Fast", grass: "Coastal Bermuda", drainage: "Good natural drainage" },
  },
  "sharad-pawar-academy-bkc": {
    capacity: 5000,
    opened: 2007,
    outfield: { speed: "Fast", grass: "Bermuda turf", drainage: "Good coastal drainage" },
  },
  "ksca-alur": {
    capacity: 3000,
    opened: 2013,
    outfield: { speed: "Fast", grass: "Red-soil turf", drainage: "Good natural drainage" },
  },
  "daly-college-ground": {
    capacity: 3000,
    opened: 1882,
    outfield: { speed: "Fast", grass: "Heritage turf", drainage: "Standard drainage" },
  },

  // International Venues
  mcg: { capacity: 100024, opened: 1853, outfield: { speed: "Fast", grass: "Ryegrass & Couch", drainage: "World-class sub-air system" } },
  scg: { capacity: 48000, opened: 1848, outfield: { speed: "Fast", grass: "Kikuyu & Ryegrass", drainage: "Modern sub-surface drainage" } },
  "adelaide-oval": { capacity: 53500, opened: 1871, outfield: { speed: "Lightning Fast", grass: "Couch & Ryegrass", drainage: "Sub-surface drainage" } },
  gabba: { capacity: 37000, opened: 1895, outfield: { speed: "Fast", grass: "Couch turf", drainage: "Sub-surface drainage" } },
  "perth-stadium": { capacity: 61266, opened: 2018, outfield: { speed: "Lightning Fast", grass: "Couch turf", drainage: "Sub-air drainage system" } },
  "lord-s": { capacity: 31100, opened: 1814, outfield: { speed: "Medium-Fast", grass: "Perennial Ryegrass", drainage: "Sub-surface drainage" } },
  "the-oval": { capacity: 27500, opened: 1845, outfield: { speed: "Fast", grass: "Perennial Ryegrass", drainage: "Modern sub-surface drainage" } },
  edgbaston: { capacity: 25000, opened: 1882, outfield: { speed: "Fast", grass: "Perennial Ryegrass", drainage: "Sub-surface drainage" } },
  "old-trafford": { capacity: 26000, opened: 1857, outfield: { speed: "Medium-Fast", grass: "Perennial Ryegrass", drainage: "Modern sub-surface drainage" } },
  headingley: { capacity: 18350, opened: 1890, outfield: { speed: "Medium-Fast", grass: "Perennial Ryegrass", drainage: "Sub-surface drainage" } },
  "trent-bridge": { capacity: 17500, opened: 1838, outfield: { speed: "Lightning Fast", grass: "Perennial Ryegrass", drainage: "Sub-surface drainage" } },
  "rose-bowl": { capacity: 25000, opened: 2001, outfield: { speed: "Fast", grass: "Perennial Ryegrass", drainage: "Modern sub-surface drainage" } },
  wanderers: { capacity: 34000, opened: 1956, outfield: { speed: "Lightning Fast", grass: "Kikuyu turf", drainage: "Good highveld drainage" } },
  newlands: { capacity: 25000, opened: 1888, outfield: { speed: "Fast", grass: "Kikuyu turf", drainage: "Sub-surface drainage" } },
  "supersport-park": { capacity: 22000, opened: 1986, outfield: { speed: "Lightning Fast", grass: "Kikuyu turf", drainage: "Good highveld drainage" } },
  kingsmead: { capacity: 25000, opened: 1923, outfield: { speed: "Medium-Fast", grass: "Coastal Kikuyu", drainage: "Sub-surface drainage" } },
  "st-georges-park": { capacity: 19000, opened: 1889, outfield: { speed: "Medium-Fast", grass: "Kikuyu turf", drainage: "Good natural drainage" } },
  "eden-park": { capacity: 42000, opened: 1900, outfield: { speed: "Lightning Fast", grass: "Ryegrass", drainage: "Sub-surface drainage" } },
  "bay-oval": { capacity: 10000, opened: 2005, outfield: { speed: "Fast", grass: "Ryegrass", drainage: "Sand-based drainage" } },
  "wellington-regional-stadium": { capacity: 34500, opened: 2000, outfield: { speed: "Fast", grass: "Ryegrass", drainage: "Modern sub-surface drainage" } },
  "hagley-oval": { capacity: 18000, opened: 1867, outfield: { speed: "Fast", grass: "Ryegrass", drainage: "Good natural drainage" } },
  "university-oval": { capacity: 3500, opened: 1900, outfield: { speed: "Medium-Fast", grass: "Ryegrass", drainage: "Good natural drainage" } },
  "r-premadasa-stadium": { capacity: 35000, opened: 1986, outfield: { speed: "Medium-Fast", grass: "Tropical turf", drainage: "Modern sub-surface drainage" } },
  "pallekele-international-stadium": { capacity: 35000, opened: 2009, outfield: { speed: "Fast", grass: "Tropical turf", drainage: "Sloped natural drainage" } },
  "rangiri-dambulla-stadium": { capacity: 16800, opened: 2000, outfield: { speed: "Medium-Fast", grass: "Tropical turf", drainage: "Good natural drainage" } },
  "sinhalese-sports-club": { capacity: 10000, opened: 1952, outfield: { speed: "Medium-Fast", grass: "Tropical turf", drainage: "Standard drainage" } },
  "mahinda-rajapaksa-stadium": { capacity: 35000, opened: 2011, outfield: { speed: "Fast", grass: "Tropical turf", drainage: "Modern sub-surface drainage" } },
  "the-grange": { capacity: 5000, opened: 1832, outfield: { speed: "Medium-Fast", grass: "Ryegrass", drainage: "Good natural drainage" } },
  titwood: { capacity: 2500, opened: 1874, outfield: { speed: "Medium", grass: "Ryegrass", drainage: "Standard drainage" } },
  "gaddafi-stadium": { capacity: 27000, opened: 1959, outfield: { speed: "Fast", grass: "Bermuda turf", drainage: "Modern sub-surface drainage" } },
  "rawalpindi-cricket-stadium": { capacity: 15000, opened: 1992, outfield: { speed: "Fast", grass: "Bermuda turf", drainage: "Good natural drainage" } },
  "sher-e-bangla-stadium": { capacity: 25416, opened: 2006, outfield: { speed: "Medium-Fast", grass: "Bermuda turf", drainage: "Sub-surface drainage" } },
  "sylhet-international-stadium": { capacity: 18500, opened: 2007, outfield: { speed: "Fast", grass: "Hill turf", drainage: "Good natural drainage" } },
  "dubai-international-stadium": { capacity: 25000, opened: 2009, outfield: { speed: "Fast", grass: "Desert Bermuda", drainage: "Sand-based drainage" } },
  "sharjah-cricket-stadium": { capacity: 16000, opened: 1982, outfield: { speed: "Fast", grass: "Desert Bermuda", drainage: "Sand-based drainage" } },
  "grand-prairie-stadium": { capacity: 15000, opened: 2008, outfield: { speed: "Fast", grass: "Bermuda turf", drainage: "Modern sub-surface drainage" } },
  "great-park-stadium": { capacity: 10000, opened: 2026, outfield: { speed: "Fast", grass: "Bermuda turf", drainage: "Modern sub-surface drainage" } },
  "harare-sports-club": { capacity: 10000, opened: 1900, outfield: { speed: "Medium-Fast", grass: "Kikuyu turf", drainage: "Good natural drainage" } },
  "kensington-oval": { capacity: 28000, opened: 1882, outfield: { speed: "Fast", grass: "Coastal Bermuda", drainage: "Modern sub-surface drainage" } },
  "providence-stadium": { capacity: 15000, opened: 2007, outfield: { speed: "Medium-Fast", grass: "Tropical turf", drainage: "Sub-surface drainage" } },
  "brian-lara-cricket-academy": { capacity: 15000, opened: 2017, outfield: { speed: "Fast", grass: "Tropical turf", drainage: "Modern sub-surface drainage" } },
  "daren-sammy-cricket-ground": { capacity: 15000, opened: 2002, outfield: { speed: "Fast", grass: "Coastal Bermuda", drainage: "Good natural drainage" } },
  "sir-vivian-richards-stadium": { capacity: 10000, opened: 2007, outfield: { speed: "Fast", grass: "Coastal Bermuda", drainage: "Good natural drainage" } },
  malahide: { capacity: 11500, opened: 1861, outfield: { speed: "Medium-Fast", grass: "Perennial Ryegrass", drainage: "Good natural drainage" } },
  stormont: { capacity: 7000, opened: 1949, outfield: { speed: "Medium-Fast", grass: "Perennial Ryegrass", drainage: "Good natural drainage" } },
};

export function getCatalogueStadiumMetadata(stadiumId: string): CatalogueStadiumMetadata {
  return catalogueStadiumMetadata[stadiumId] ?? {
    capacity: 15000,
    opened: 2000,
    outfield: defaultOutfield,
  };
}

interface PitchProfileTemplate {
  variants: readonly { name: string; type: string }[];
  characteristics: readonly string[];
  expectedFirstInningsScore: { min: number; max: number };
  favours: readonly PitchPreference[];
  doesNotFavour: readonly PitchPreference[];
}

const pitchProfileTemplates: Record<string, PitchProfileTemplate> = {
  "Flat and true": {
    variants: [
      { name: "The Highway Belter", type: "Flat Track" },
      { name: "True Batting Deck", type: "Hard Flat Deck" },
      { name: "Strokeplay Featherbed", type: "Flat Batting Track" },
    ],
    characteristics: [
      "Pace bowling comes onto the bat cleanly with minimal lateral seam movement",
      "True, even bounce limits sharp deviation for spin through the middle overs",
      "The rolled surface remains hard and high-scoring across both innings",
    ],
    expectedFirstInningsScore: { min: 190, max: 215 },
    favours: ["aggressive-batters", "openers", "top-order-batters", "high-rated-batters"],
    doesNotFavour: ["pace-bowlers", "spin-bowlers"],
  },
  "Seam-friendly": {
    variants: [
      { name: "Live Green Seamer", type: "Green and Moist" },
      { name: "Fresh Grass Seam Strip", type: "Grass and Seam Friendly" },
      { name: "New-Ball Movement Deck", type: "Seam Friendly" },
    ],
    characteristics: [
      "Live grass cover offers pronounced seam and swing during the opening overs",
      "Hard-length pace bowling extracts brisk carry and late deviation off the seam",
      "Movement eases slightly once the new ball softens and surface moisture dries",
    ],
    expectedFirstInningsScore: { min: 155, max: 175 },
    favours: ["pace-bowlers", "high-rated-pace-bowlers", "controlled-batters"],
    doesNotFavour: ["aggressive-batters", "openers"],
  },
  "Firm and bouncy": {
    variants: [
      { name: "Hard Pace & Carry Deck", type: "High Pace and Bounce" },
      { name: "Red-Clay Express Strip", type: "Hard Red Soil with High Bounce" },
      { name: "Steep-Bounce Fast Track", type: "Hard and Bouncy" },
    ],
    characteristics: [
      "Compacted clay base generates steep bounce and brisk carry through to the keeper",
      "Back-of-a-length fast bowling hurries batters on cross-batted strokes",
      "True pace onto the bat rewards well-timed strokeplay square of the wicket",
    ],
    expectedFirstInningsScore: { min: 175, max: 195 },
    favours: ["pace-bowlers", "high-rated-pace-bowlers", "high-rated-batters", "top-order-batters"],
    doesNotFavour: ["spin-bowlers"],
  },
  "Dry turner": {
    variants: [
      { name: "Black-Soil Dry Turner", type: "Slow and Dry" },
      { name: "Abrasive Spin Strip", type: "Dry and Spin Friendly" },
      { name: "Middle-Overs Dustbowl", type: "Turn and Bounce" },
    ],
    characteristics: [
      "Spin bowling grips and holds sharply in the dry, abrasive top layer",
      "Cutters and slower balls grow more effective through the middle overs",
      "Scoring slows further as footmarks roughen and the surface wears",
    ],
    expectedFirstInningsScore: { min: 150, max: 170 },
    favours: ["spin-bowlers", "controlled-batters", "middle-order-batters", "high-rated-batters"],
    doesNotFavour: ["aggressive-batters", "chasing-team"],
  },
  "Slow and low": {
    variants: [
      { name: "Two-Paced Gripping Strip", type: "Low and Gripping" },
      { name: "Worn Low-Bounce Deck", type: "Dry and Cracked" },
      { name: "Sticky Slower-Ball Track", type: "Low and Slow" },
    ],
    characteristics: [
      "Subdued, two-paced bounce forces batters to manufacture their own power",
      "Off-pace deliveries, cutters, and spin grip in the surface and induce mistimed shots",
      "Timing through the line becomes progressively harder against the older ball",
    ],
    expectedFirstInningsScore: { min: 145, max: 165 },
    favours: ["spin-bowlers", "controlled-batters", "middle-order-batters"],
    doesNotFavour: ["aggressive-batters", "openers"],
  },
  Balanced: {
    variants: [
      { name: "Sporting Center Strip", type: "Balanced True-Bounce Surface" },
      { name: "Even-Contest Match Deck", type: "Even Contest" },
      { name: "Rolled All-Round Clay", type: "Balanced Clay" },
    ],
    characteristics: [
      "Offers early new-ball carry and subtle movement before settling for strokeplay",
      "Consistent bounce rewards both disciplined bowling and measured shot selection",
      "Spin comes into play modestly in the second half without dominating the contest",
    ],
    expectedFirstInningsScore: { min: 168, max: 188 },
    favours: ["high-rated-batters", "controlled-batters", "high-rated-pace-bowlers"],
    doesNotFavour: ["aggressive-batters"],
  },
};

function hashPitchKey(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return h >>> 0;
}

const outfieldScoreOffset: Record<CatalogueStadiumMetadata["outfield"]["speed"], number> = {
  "Lightning Fast": 5,
  Fast: 1,
  "Medium-Fast": -2,
  Medium: -5,
};

export function buildCatalogueCuratorPitch(
  pitch: { id: string; label: string },
  venue?: { id: string; straightMetres: number; wideMetres: number },
  index = 0,
): CuratorPitch {
  const template = pitchProfileTemplates[pitch.label] ?? pitchProfileTemplates.Balanced;
  const variantIdx = (hashPitchKey(venue?.id ?? pitch.id) + index) % template.variants.length;
  const variant = template.variants[variantIdx];
  let delta = 0;
  if (venue) {
    const meta = getCatalogueStadiumMetadata(venue.id);
    const avgBoundary = (venue.straightMetres + venue.wideMetres) / 2;
    delta = Math.round((68 - avgBoundary) * 1.1) + (outfieldScoreOffset[meta.outfield.speed] ?? 0);
  }
  const min = Math.max(130, Math.round((template.expectedFirstInningsScore.min + delta) / 5) * 5);
  const max = Math.max(min + 15, Math.round((template.expectedFirstInningsScore.max + delta) / 5) * 5);
  return {
    id: pitch.id,
    name: variant.name,
    type: variant.type,
    characteristics: template.characteristics,
    expectedFirstInningsScore: { min, max },
    favours: template.favours,
    doesNotFavour: template.doesNotFavour,
  };
}

export interface CatalogueTeamTheme {
  primaryColor: string;
  secondaryColor: string;
}

const catalogueTeamThemes: Record<string, CatalogueTeamTheme> = {
  // Indian Domestic (SMAT)
  Vidarbha: { primaryColor: "#1d3f7a", secondaryColor: "#f08228" },
  Mumbai: { primaryColor: "#17488b", secondaryColor: "#f59e0b" },
  Karnataka: { primaryColor: "#9b1c2c", secondaryColor: "#facc15" },
  "Tamil Nadu": { primaryColor: "#1e4b8f", secondaryColor: "#fbbf24" },
  Bengal: { primaryColor: "#165b33", secondaryColor: "#e11d48" },
  Delhi: { primaryColor: "#1e3a8a", secondaryColor: "#ef4444" },
  Gujarat: { primaryColor: "#1d3557", secondaryColor: "#f4a261" },
  Punjab: { primaryColor: "#991b1b", secondaryColor: "#fbbf24" },
  Rajasthan: { primaryColor: "#25418f", secondaryColor: "#ec4899" },
  Hyderabad: { primaryColor: "#c2410c", secondaryColor: "#fcd34d" },
  "Uttar Pradesh": { primaryColor: "#1e40af", secondaryColor: "#fb923c" },
  "Madhya Pradesh": { primaryColor: "#1d4ed8", secondaryColor: "#fbbf24" },
  Saurashtra: { primaryColor: "#7c2d12", secondaryColor: "#f59e0b" },
  Andhra: { primaryColor: "#0f4c81", secondaryColor: "#facc15" },
  Maharashtra: { primaryColor: "#1e3a8a", secondaryColor: "#f97316" },
  Jharkhand: { primaryColor: "#14532d", secondaryColor: "#facc15" },
  Uttarakhand: { primaryColor: "#1e3a5f", secondaryColor: "#38bdf8" },
  Nagaland: { primaryColor: "#7f1d1d", secondaryColor: "#fbbf24" },

  // International & Global Franchises
  India: { primaryColor: "#1552a1", secondaryColor: "#ff9933" },
  Australia: { primaryColor: "#165b33", secondaryColor: "#facc15" },
  England: { primaryColor: "#172e54", secondaryColor: "#dc2626" },
  "South Africa": { primaryColor: "#0e6245", secondaryColor: "#f0b429" },
  "New Zealand": { primaryColor: "#18181b", secondaryColor: "#d4d4d8" },
  "Sri Lanka": { primaryColor: "#1b3668", secondaryColor: "#eab308" },
  Pakistan: { primaryColor: "#0f5132", secondaryColor: "#d9f99d" },
  Bangladesh: { primaryColor: "#0b5d3b", secondaryColor: "#ef4444" },
  "West Indies": { primaryColor: "#691929", secondaryColor: "#facc15" },
  Zimbabwe: { primaryColor: "#991b1b", secondaryColor: "#facc15" },
  Ireland: { primaryColor: "#15653b", secondaryColor: "#bef264" },
  Scotland: { primaryColor: "#1e2952", secondaryColor: "#c084fc" },
  "United States": { primaryColor: "#1a3161", secondaryColor: "#dc2626" },
  "United Arab Emirates": { primaryColor: "#782028", secondaryColor: "#d4af37" },
  "D. Y. Patil Sports Academy": { primaryColor: "#731724", secondaryColor: "#e2a832" },
  "Los Angeles Knight Riders": { primaryColor: "#3b1d5e", secondaryColor: "#d4af37" },
  "Texas Super Kings": { primaryColor: "#c99700", secondaryColor: "#1d4ed8" },
};

const stadiumThemeOverrides: Record<string, CatalogueTeamTheme> = {
  "lord-s": { primaryColor: "#7a1f2b", secondaryColor: "#e8c060" },
  "supersport-park": { primaryColor: "#125c46", secondaryColor: "#f0b429" },
  "vca-jamtha": { primaryColor: "#1d3f7a", secondaryColor: "#f08228" },
  "great-park-stadium": { primaryColor: "#3b1d5e", secondaryColor: "#d4af37" },
  "grand-prairie-stadium": { primaryColor: "#1b3c73", secondaryColor: "#f0b429" },
  "dubai-international-stadium": { primaryColor: "#735424", secondaryColor: "#e8c468" },
};

export function getCatalogueTeamTheme(teamName?: string, stadiumId?: string): CatalogueTeamTheme {
  if (stadiumId && stadiumThemeOverrides[stadiumId]) return stadiumThemeOverrides[stadiumId];
  if (teamName && catalogueTeamThemes[teamName]) return catalogueTeamThemes[teamName];
  return { primaryColor: "#345b46", secondaryColor: "#ffffff" };
}

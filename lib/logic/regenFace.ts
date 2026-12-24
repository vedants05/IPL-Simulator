import { EXTRA_HAIRSTYLES } from "./faceHairCollection";
import { HEAD_SHAPES } from "./faceHeadShapes";
import { EYE_DESIGNS } from "./faceEyeDesigns";
import { skinToneForSwatch, type SkinTone, type SkinToneRange } from "./faceSkinTone";

export const RETIRED_SHORT_BANTU_KNOTS = 72;
export const SHORT_BANTU_KNOTS_REPLACEMENT = 4; // Tight coils
export const RETIRED_LONG_SIDEBURNS = 15;
export function currentBeard(index: number) {
  if (index === RETIRED_LONG_SIDEBURNS) return 0;
  if (index === 10) return 3;
  if (index === 14) return 5;
  return index;
}
export const JOORA = 113;
export const CRICKET_CUT_START = JOORA + 1;
const CRICKET_CUTS = [
  "Broken quiff", "Single lock sweep", "Choppy mini fringe", "Split wave",
  "Forward ringlets", "Raked waves", "Close coil taper", "Upright sponge coils",
] as const;
export const SIKH_TURBAN = 8;
export const RETIRED_SPORTS_HEADBAND = 3;

/** Keep existing option indices stable for saved recipes. */
const INTERNATIONAL_FEATURES = HEAD_SHAPES.slice(60, 76).map(shape => shape.name);
export const FACE_OPTIONS = {
  head: HEAD_SHAPES.map(shape => shape.name),
  skin: ["Fair", "Light", "Warm olive", "Warm tan", "Tan", "Caramel", "Medium brown", "Rich brown", "Deep brown", "Dark brown", "Porcelain", "Fair rose", "Light peach", "Light olive", "Warm beige", "Light brown", "Muted olive", "Bronze", "Warm brown", "Neutral brown", "Soft brown", "Deep warm brown", "Deep neutral brown", "Ebony"],
  hairColour: ["Natural", "Jet black", "Soft black", "Espresso", "Dark brown", "Chocolate", "Chestnut", "Light brown", "Ash brown", "Dark blond", "Golden blond", "Sandy blond", "Platinum blond", "Auburn", "Copper", "Ginger", "Salt and pepper", "Steel grey", "Silver", "White", "Walnut", "Cool brown", "Dark sand", "Wheat blond", "Honey brown", "Strawberry blond"],
  browColour: ["Match hair", "Natural", "Jet black", "Soft black", "Espresso", "Dark brown", "Chocolate", "Chestnut", "Light brown", "Ash brown", "Dark blond", "Golden blond", "Sandy blond", "Platinum blond", "Auburn", "Copper", "Ginger", "Salt and pepper", "Steel grey", "Silver", "White", "Walnut", "Cool brown", "Dark sand", "Wheat blond", "Honey brown", "Strawberry blond"],
  beardColour: ["Match hair", "Natural", "Jet black", "Soft black", "Espresso", "Dark brown", "Chocolate", "Chestnut", "Light brown", "Ash brown", "Dark blond", "Golden blond", "Sandy blond", "Platinum blond", "Auburn", "Copper", "Ginger", "Salt and pepper", "Steel grey", "Silver", "White", "Walnut", "Cool brown", "Dark sand", "Wheat blond", "Honey brown", "Strawberry blond"],
  eyes: EYE_DESIGNS.map(design => design.name),
  nose: ["Straight", "Broad rounded", "Strong bridge", "Long narrow", "Slim", "Defined tip", "Wide bridge", "Soft rounded", ...INTERNATIONAL_FEATURES],
  ears: ["Average", "Small rounded", "Wide", "Long", "Prominent", "Attached lobes", "Close set", "Soft lobes"],
  mouth: ["Balanced", "Full lower lip", "Wide", "Small", "Defined bow", "Full lips", "Soft full", "Thin upper lip", ...INTERNATIONAL_FEATURES],
  brows: ["Natural", "Soft", "Thick", "Arched", "Straight", "Fine", "Broad", "Rounded", ...INTERNATIONAL_FEATURES],
  hair: ["Textured crop", "Buzz cut", "Side part", "Loose curls", "Tight coils", "Quiff", "Straight fringe", "Swept back", "Bald", "Crew cut", "Textured high fade", "Low taper curls", "Flat top", "Faux hawk", "Short twists", "Short afro", "Centre part", "Comb over", "Messy waves", "Tight curl fade", "High top fade", "Brushed forward", "Spiky crop", "Short dreadlocks", "Receding crop", ...EXTRA_HAIRSTYLES, "Wrapped joora (patka)", ...CRICKET_CUTS],
  beard: ["Clean shaven", "Light stubble", "Short beard", "Full beard", "Moustache", "Goatee", "Chin strap", "Soul patch",
    "Heavy stubble", "Short boxed beard", "Pointed beard", "Chevron moustache", "Pencil moustache", "Anchor beard", "Balbo beard", "Long sideburns"],
  accessory: ["None", "Round glasses", "Rectangular glasses", "", "Single stud", "Both studs", "Wire glasses", "Sport sunglasses", "Sikh turban"],
} as const;
export type FaceFeature = keyof typeof FACE_OPTIONS;
export type FaceRecipe = Record<FaceFeature, number> & { rootColour?: number; variation?: number; skinTone?: SkinTone };
export type FacePools = Record<FaceFeature, number[]>;
export const FACE_FEATURES = Object.keys(FACE_OPTIONS) as FaceFeature[];
export const SKIN_COLOURS = [
  "#e6bda1", "#dcb393", "#bf9e89", "#b78a6e", "#b78056", "#a66e48",
  "#945d3b", "#7b503d", "#6d4939", "#593b2f", "#efd2bc", "#e1b6a6",
  "#dfb396", "#c3a391", "#d0a383", "#b68c71", "#a28777", "#a67a60",
  "#9d6343", "#89664f", "#8f6c59", "#754835", "#654737", "#4d3429",
];
export const HAIR_COLOURS = ["#302922", "#141518", "#29282a", "#302725", "#42332d", "#62412c", "#75503a", "#8d6a4c", "#766958", "#9a825e", "#b49a67", "#bca782", "#d2c8ae", "#824b35", "#9c5e3b", "#ad734c", "#807d76", "#777a7e", "#aaa9a7", "#dcd9d2", "#503b32", "#675348", "#887059", "#b09374", "#966c4c", "#ae7959"];
export const DEFAULT_FACE: FaceRecipe = { head: 0, skin: 4, hairColour: 0, browColour: 0, beardColour: 0, eyes: 0, nose: 0, ears: 0, mouth: 0, brows: 0, hair: 0, beard: 0, accessory: 0 };
export const DEFAULT_FACE_GENERATION_AGE = 24;

const GREY_HAIR_MIN_AGES = [35, 45, 50, 55] as const;
const INDIA_SKIN_WEIGHTS = [1, 3, 4, 6, 10, 10, 9, 8, 6, 3, 0, 0, 1, 2, 6, 8, 2, 7, 10, 8, 6, 6, 5, 2] as const;
const INDIA_HAIR_COLOUR_WEIGHTS = [0, 24, 30, 11, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 1, 1, 1] as const;

// Relative sampling weights for generated squads. Saved recipes retain their palette indices.
const BROWN_HAIR_WEIGHTS = [0, 10, 15, 17, 15, 11, 6, 7, 6, 4, 3, 3, 1, 2, 1, 1, 2, 1, 1, 1];
// Fictional squad colour weights, in the order used by the hair-colour picker.
const LIGHT_BROWN_AND_BLOND = [0, 2, 4, 10, 18, 18, 12, 13, 7, 8, 3, 4, 1, 3, 1, 1, 2, 1, 1, 1];
const SRI_LANKAN_HAIR = [0, 15, 33, 27, 13, 4, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 1, 1, 1];
const IRISH_HAIR_WEIGHTS = BROWN_HAIR_WEIGHTS.map((weight, index) => index >= 13 && index <= 15 ? 3 : weight);
const DARK_HAIR_WEIGHTS = [0, 22, 26, 16, 10, 5, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1];
const LIGHTER_SKIN_WEIGHTS = [9, 10, 5, 4, 4, 2, 2, 2, 1, 1, 5, 7, 8, 6, 7, 4, 2, 2, 2, 1, 2, 1, 1, 1];
const DEEPER_SKIN_WEIGHTS = [2, 2, 3, 3, 4, 5, 8, 10, 10, 9, 1, 1, 1, 2, 2, 4, 3, 5, 7, 8, 8, 9, 9, 7];
// Art-direction multipliers for five equal depth bands (light to deep).
// Apply them to the existing swatches once; jitter supplies continuous depth.
function palette(base: readonly number[], depthBands: readonly number[], hairColour: readonly number[]) {
  const skin = base.map((weight, i) => {
    const band = Math.min(4, Math.floor(skinToneForSwatch(SKIN_COLOURS[i]).depth / 20));
    return weight ? Math.max(1, Math.round(weight * depthBands[band])) : 0;
  });
  const extra = hairColour === LIGHT_BROWN_AND_BLOND ? [18, 20, 16, 9, 8, 4]
    : hairColour === IRISH_HAIR_WEIGHTS || hairColour === BROWN_HAIR_WEIGHTS ? [9, 8, 5, 3, 4, 2]
    : [0, 0, 0, 0, 0, 0];
  return { skin, hairColour: [...hairColour, ...extra] };
}

const COUNTRY_PALETTES = new Map([
  ["India", palette(INDIA_SKIN_WEIGHTS, [.7, 1, 1.5, 1.3, .8], INDIA_HAIR_COLOUR_WEIGHTS)],
  ["Bangladesh", palette(INDIA_SKIN_WEIGHTS, [.55, .9, 1.45, 1.65, .85], INDIA_HAIR_COLOUR_WEIGHTS)],
  ["Sri Lanka", palette(INDIA_SKIN_WEIGHTS, [.35, .65, 1.5, 1.9, .95], SRI_LANKAN_HAIR)],
  ["Pakistan", palette(INDIA_SKIN_WEIGHTS, [1.3, 1.75, 1.35, .8, .45], INDIA_HAIR_COLOUR_WEIGHTS)],
  ["Afghanistan", palette(INDIA_SKIN_WEIGHTS, [2, 2.2, 1.25, .6, .35], DARK_HAIR_WEIGHTS)],
  ["Ireland", palette(LIGHTER_SKIN_WEIGHTS, [3.8, 1.45, .55, .35, .3], IRISH_HAIR_WEIGHTS)],
  ["England", palette(LIGHTER_SKIN_WEIGHTS, [2, 1.45, .85, .9, .85], LIGHT_BROWN_AND_BLOND)],
  ["Australia", palette(LIGHTER_SKIN_WEIGHTS, [1.35, 2.2, 1.2, .7, .65], LIGHT_BROWN_AND_BLOND)],
  ["New Zealand", palette(LIGHTER_SKIN_WEIGHTS, [1.3, 1.65, 1.6, 1.1, .75], BROWN_HAIR_WEIGHTS)],
  ["South Africa", palette(DEEPER_SKIN_WEIGHTS, [1.5, 1.35, .85, 1.15, 1.65], LIGHT_BROWN_AND_BLOND)],
  ["Zimbabwe", palette(DEEPER_SKIN_WEIGHTS, [.35, .65, 1, 1.8, 2], DARK_HAIR_WEIGHTS)],
  ["West Indies", palette(DEEPER_SKIN_WEIGHTS, [.4, .6, .95, 1.65, 2], DARK_HAIR_WEIGHTS)],
]);

// Fictional squad mix, in percent. These are overlapping art presets; they
// describe the generated portrait, not the player's identity or ancestry.
const PORTRAIT_FAMILIES = ["fairWavy", "mediumStraight", "brownWavy", "deepCoiled", "varied"] as const;
type PortraitFamily = typeof PORTRAIT_FAMILIES[number];
type FamilyMix = readonly [number, number, number, number, number];
const APPEARANCE_MIXES = {
  european: [82, 7, 3, 1, 7], southAsian: [1, 15, 75, 2, 7],
  straight: [4, 72, 13, 1, 10], coiled: [1, 2, 7, 81, 9],
  broad: [12, 18, 24, 16, 30], pacific: [3, 23, 30, 10, 34],
  centralAsian: [10, 30, 43, 1, 16],
} satisfies Record<string, FamilyMix>;

// Relative style frequencies for fictional players. Configure independently of face shape and texture.
const GROUP_GROOMING = {
  braided: { braidsAndLocs: 3, combed: .3 },
  combed: { braidsAndLocs: .25, combed: 1.5 },
  varied: { braidsAndLocs: 1, combed: 1 },
} as const;
type GroomingProfile = keyof typeof GROUP_GROOMING;
type Background = readonly [name: string, share: number, mix: keyof typeof APPEARANCE_MIXES, grooming: GroomingProfile];
// Tunable fictional intake shares. Multi-ancestry census responses are not
// mutually exclusive; these single-draw shares deliberately sum to 100.
export const OVERSEAS_FACE_GROUPS: Readonly<Partial<Record<string, readonly Background[]>>> = {
  "England": [
    ["White British and other European", 80, "european", "combed"],
    ["South Asian British", 8, "southAsian", "combed"],
    ["Other Asian British", 2, "straight", "combed"],
    ["Black British", 4, "coiled", "braided"],
    ["Mixed and other backgrounds", 6, "broad", "varied"],
  ],
  "Ireland": [
    ["Irish and other European", 88, "european", "combed"],
    ["South Asian", 4, "southAsian", "combed"],
    ["Other Asian", 2, "straight", "combed"],
    ["Black Irish and African", 2, "coiled", "braided"],
    ["Mixed and other backgrounds", 4, "broad", "varied"],
  ],
  "Australia": [
    ["European Australian", 67, "european", "combed"],
    ["South Asian Australian", 9, "southAsian", "combed"],
    ["East and Southeast Asian Australian", 10, "straight", "combed"],
    ["Aboriginal and Torres Strait Islander", 4, "pacific", "varied"],
    ["Pacific Islander", 3, "pacific", "varied"],
    ["African Australian", 2, "coiled", "braided"],
    ["Mixed and other backgrounds", 5, "broad", "varied"],
  ],
  "New Zealand": [
    ["European New Zealander", 58, "european", "combed"],
    ["Māori", 15, "pacific", "varied"],
    ["Pacific peoples", 8, "pacific", "varied"],
    ["South Asian", 8, "southAsian", "combed"],
    ["East and Southeast Asian", 7, "straight", "combed"],
    ["Mixed and other backgrounds", 4, "broad", "varied"],
  ],
  "South Africa": [
    ["Black African", 36, "coiled", "braided"],
    ["Coloured South African", 16, "broad", "varied"],
    ["White South African", 40, "european", "combed"],
    ["Indian and other Asian", 7, "southAsian", "combed"],
    ["Other backgrounds", 1, "broad", "varied"],
  ],
  "West Indies": [
    ["Afro-Caribbean", 64, "coiled", "braided"],
    ["Indo-Caribbean", 18, "southAsian", "combed"],
    ["Mixed Caribbean", 14, "broad", "varied"],
    ["European Caribbean", 2, "european", "combed"],
    ["Other Caribbean backgrounds", 2, "broad", "varied"],
  ],
  "Zimbabwe": [
    ["Shona", 52, "coiled", "braided"],
    ["Ndebele", 13, "coiled", "braided"],
    ["Other Black Zimbabwean backgrounds", 6, "coiled", "braided"],
    ["European Zimbabwean", 22, "european", "combed"],
    ["Mixed and other backgrounds", 7, "broad", "varied"],
  ],
  "Sri Lanka": [
    ["Sinhalese", 74, "southAsian", "combed"],
    ["Sri Lankan Tamil", 12, "southAsian", "combed"],
    ["Sri Lankan Moor", 10, "southAsian", "combed"],
    ["Malaiyaha Tamil", 3, "southAsian", "combed"],
    ["Other backgrounds", 1, "broad", "varied"],
  ],
  "Bangladesh": [
    ["Bengali", 97, "southAsian", "combed"],
    ["Chakma, Marma and other hill communities", 2, "straight", "combed"],
    ["Other backgrounds", 1, "broad", "varied"],
  ],
  "Afghanistan": [
    ["Pashtun", 43, "centralAsian", "combed"],
    ["Tajik", 27, "centralAsian", "combed"],
    ["Hazara", 10, "straight", "combed"],
    ["Uzbek", 9, "straight", "combed"],
    ["Other backgrounds", 11, "broad", "varied"],
  ],
  "Pakistan": [
    ["Punjabi", 44, "southAsian", "combed"],
    ["Pashtun", 18, "centralAsian", "combed"],
    ["Sindhi", 15, "southAsian", "combed"],
    ["Saraiki", 11, "southAsian", "combed"],
    ["Other backgrounds", 12, "broad", "varied"],
  ],
};

function weightedIndex(weights: readonly number[], random: () => number) {
  let draw = Math.min(99.999999, random() * 100);
  for (let i = 0; i < weights.length; i++) {
    draw -= weights[i];
    if (draw < 0) return i;
  }
  return weights.length - 1;
}

function drawPortraitBackground(country: string, random: () => number) {
  if (!Object.hasOwn(OVERSEAS_FACE_GROUPS, country)) return undefined;
  const groups = OVERSEAS_FACE_GROUPS[country]!;
  const group = groups[weightedIndex(groups.map(([, share]) => share), random)];
  return { name: group[0], family: PORTRAIT_FAMILIES[weightedIndex(APPEARANCE_MIXES[group[2]], random)], grooming: group[3], mix: group[2] };
}

const FAMILY_PALETTES = {
  fairWavy: palette(LIGHTER_SKIN_WEIGHTS, [4, 1.65, .38, .13, .08], LIGHT_BROWN_AND_BLOND),
  mediumStraight: palette(INDIA_SKIN_WEIGHTS, [2.6, 3, 1.4, .4, .15], DARK_HAIR_WEIGHTS),
  brownWavy: palette(INDIA_SKIN_WEIGHTS, [.5, .85, 1.5, 1.6, .8], INDIA_HAIR_COLOUR_WEIGHTS),
  deepCoiled: palette(DEEPER_SKIN_WEIGHTS, [.015, .06, .28, 1.7, 2.7], DARK_HAIR_WEIGHTS),
};

export function faceSkinTone(face: FaceRecipe): SkinTone {
  return face.skinTone ?? skinToneForSwatch(SKIN_COLOURS[face.skin]);
}

type Hairstyle = (typeof FACE_OPTIONS.hair)[number];

const COMMON_CRICKET_CUTS: readonly Hairstyle[] = [
  "Textured crop", "Buzz cut", "Side part", "Loose curls", "Quiff", "Crew cut",
  "Low taper curls", "Comb over", "French crop", "High and tight", "Low skin fade",
  "Scissor taper", "Curly crop", "Wavy crop", "Side swept fringe", "Classic gentleman taper",
];
const BRAIDS: readonly Hairstyle[] = ["Short box braids", "Cornrows straight back", "Zigzag cornrows", "Braided top knot", "Long box braids"];
const LOCS_TWISTS_AND_KNOTS: readonly Hairstyle[] = [
  "Short twists", "Short dreadlocks", "Sponge twists", "Twist top fade", "Short loc top", "Neck-length dreadlocks",
];
const COILED_CUTS: readonly Hairstyle[] = ["Tight coils", "Short afro", "Coiled crop", "Short finger coils", "Rounded afro", "Mini afro taper", "Close coil taper", "Upright sponge coils"];
const SOUTH_ASIAN_CRICKET_CUTS: readonly Hairstyle[] = [
  "Broken quiff", "Single lock sweep", "Raked waves",
  "Textured crop", "Side part", "Quiff", "Swept back", "Comb over", "Low skin fade",
  "Low taper curls", "Wavy crop", "Wavy quiff", "Brushed forward", "Side swept fringe",
];
const OCEANIAN_CRICKET_CUTS: readonly Hairstyle[] = [
  "Split wave", "Forward ringlets",
  "Wavy crop", "Side brushed crop", "Tousled short waves", "Soft bedhead", "Short surfer waves",
  "Long surfer waves", "Long wavy mullet", "Side swept fringe", "Textured crop",
];
const ENGLISH_CRICKET_CUTS: readonly Hairstyle[] = [
  "Choppy mini fringe", "Raked waves",
  "Textured crop", "French crop", "Crew cut", "Short feathered layers", "Side swept fringe", "Wavy curtain fringe",
  "Low skin fade", "Scissor taper",
];

// These are art direction for fictional men's cricket squads. The country
// changes the default style mix while manual choices retain the full catalogue.
const COUNTRY_HAIR_PREFERENCES: Readonly<Partial<Record<string, {
  common: readonly Hairstyle[];
  braidAndLocWeight: number;
}>>> = {
  India: { common: SOUTH_ASIAN_CRICKET_CUTS, braidAndLocWeight: 0 },
  "Sri Lanka": { common: [...SOUTH_ASIAN_CRICKET_CUTS, "Loose curls", "Curly crop", "Curly quiff"], braidAndLocWeight: 0 },
  Bangladesh: { common: [...SOUTH_ASIAN_CRICKET_CUTS, "Crew cut", "French crop", "Scissor taper"], braidAndLocWeight: 0 },
  Pakistan: { common: [...SOUTH_ASIAN_CRICKET_CUTS, "Slick side part", "Scissor taper"], braidAndLocWeight: 0 },
  Afghanistan: { common: [...SOUTH_ASIAN_CRICKET_CUTS, "Crew cut", "Textured slick back"], braidAndLocWeight: 0 },
  Ireland: { common: [...ENGLISH_CRICKET_CUTS, "Side part", "Scissor taper", "Wavy crop"], braidAndLocWeight: 1 },
  England: { common: ENGLISH_CRICKET_CUTS, braidAndLocWeight: 1 },
  Australia: { common: OCEANIAN_CRICKET_CUTS, braidAndLocWeight: 1 },
  "New Zealand": { common: [...OCEANIAN_CRICKET_CUTS, "Crew cut", "Tight coils", "Curly crop"], braidAndLocWeight: 1 },
  "South Africa": { common: [...COILED_CUTS, "Side part", "Wavy crop", "Scissor taper", "Crew cut", "Low skin fade", "Textured high fade", "Buzz cut"], braidAndLocWeight: 2 },
  Zimbabwe: { common: ["Close coil taper", "Upright sponge coils", "Split wave", "Tight coils", "Short afro", "Mini afro taper", "Crew cut", "Side part", "Scissor taper", "Bald", "Buzz cut", "Textured high fade"], braidAndLocWeight: 2 },
  "West Indies": { common: [...COILED_CUTS, "Textured high fade", "Tight curl fade", "Low skin fade", "Buzz cut"], braidAndLocWeight: 5 },
};

function countryHairPool(styles: number[], country: string, family?: PortraitFamily, grooming?: GroomingProfile): number[] {
  if (styles.length < 2) return styles;
  const name = country.trim();
  if (!Object.hasOwn(COUNTRY_HAIR_PREFERENCES, name)) return styles;
  const preferences = COUNTRY_HAIR_PREFERENCES[name];
  if (!preferences) return styles;

  const weighted = styles.flatMap(index => {
    const style = FACE_OPTIONS.hair[index];
    const weight = BRAIDS.includes(style) || LOCS_TWISTS_AND_KNOTS.includes(style)
      ? preferences.braidAndLocWeight
      : preferences.common.includes(style) ? 12 : COMMON_CRICKET_CUTS.includes(style) ? 3 : 1;
    const braided = BRAIDS.includes(style) || LOCS_TWISTS_AND_KNOTS.includes(style);
    const combed = ["Comb over", "Mature comb back", "Slick side part", "Hard part", "Straight fringe", "Centre part"].includes(style);
    // Relative to 4 for an ordinary cut. Keep shared cuts such as buzzes and fades broadly available.
    let textureWeight = 4;
    if (family === "deepCoiled") {
      if (braided || COILED_CUTS.includes(style)) textureWeight = 20;
      else if (/buzz|fade|crew cut|bald/i.test(style)) textureWeight = 7;
      else textureWeight = combed ? 1 : 2;
    } else if (family === "mediumStraight" || family === "brownWavy" || family === "fairWavy") {
      if (braided) textureWeight = 1;
      else if (family === "mediumStraight" && (combed || style === "Side part" || style === "French crop")) textureWeight = 16;
      else if (family !== "mediumStraight" && /wavy|wave|quiff|loose curl/i.test(style)) textureWeight = 16;
    }
    const profile = grooming && GROUP_GROOMING[grooming];
    const groupWeight = profile ? (braided ? profile.braidsAndLocs : combed ? profile.combed : 1) : 1;
    // Keep even an uncommon style possible for countries with a background mix.
    const tickets = Math.round((profile ? Math.max(1, weight) : weight) * textureWeight * groupWeight);
    return Array<number>(profile ? Math.max(1, tickets) : tickets).fill(index);
  });
  return weighted.length ? weighted : styles;
}

function isAgeAppropriateColour(feature: FaceFeature, index: number, age: number) {
  const colour = feature === "hairColour" ? index : feature === "browColour" || feature === "beardColour" ? index - 1 : -1;
  return colour < 16 || colour >= 20 || age >= GREY_HAIR_MIN_AGES[colour - 16];
}

function isSelectableFaceOption(feature: FaceFeature, index: number) {
  return Number.isInteger(index) && index >= 0 && index < FACE_OPTIONS[feature].length &&
    (feature !== "hair" || index !== RETIRED_SHORT_BANTU_KNOTS) &&
    (feature !== "beard" || currentBeard(index) === index) &&
    (feature !== "head" || !HEAD_SHAPES[index].retired) &&
    (feature !== "accessory" || index !== RETIRED_SPORTS_HEADBAND);
}

export function selectableFaceOptionIndices(feature: FaceFeature): number[] {
  return FACE_OPTIONS[feature].map((_, index) => index)
    .filter(index => isSelectableFaceOption(feature, index));
}

export function defaultFacePools(): FacePools {
  return Object.fromEntries(FACE_FEATURES.map(key => [
    key, key === "browColour" || key === "beardColour" ? [0] : selectableFaceOptionIndices(key),
  ])) as FacePools;
}
export function isFaceRecipe(value: unknown): value is FaceRecipe {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (record.rootColour !== undefined && (!Number.isInteger(record.rootColour) || Number(record.rootColour) < 1 || Number(record.rootColour) >= HAIR_COLOURS.length)) return false;
  const variation = record.variation;
  if (variation !== undefined && (typeof variation !== "number" || !Number.isInteger(variation) || variation < 0 || variation > 0xffffffff)) return false;
  const skinTone = record.skinTone as Partial<SkinTone> | undefined;
  if (skinTone !== undefined && (!skinTone || typeof skinTone.depth !== "number" || typeof skinTone.undertone !== "number" ||
    !Number.isFinite(skinTone.depth) || skinTone.depth < 0 || skinTone.depth > 100 ||
    !Number.isFinite(skinTone.undertone) || Math.abs(skinTone.undertone) > 100)) return false;
  return FACE_FEATURES.every(key => {
    const index = record[key];
    return typeof index === "number" && Number.isInteger(index) && index >= 0 && index < FACE_OPTIONS[key].length;
  });
}

export function playerFaceRecipe(player: { faceRecipe?: FaceRecipe | null; careerState?: { faceRecipe?: FaceRecipe } }): FaceRecipe | undefined {
  const recipe = player.faceRecipe === undefined ? player.careerState?.faceRecipe : player.faceRecipe;
  return isFaceRecipe(recipe) ? recipe : undefined;
}

export function copyFaceRecipe(recipe: FaceRecipe): FaceRecipe {
  const copy = { ...DEFAULT_FACE };
  for (const feature of FACE_FEATURES) copy[feature] = recipe[feature];
  if (recipe.rootColour !== undefined) copy.rootColour = recipe.rootColour;
  if (recipe.variation !== undefined) copy.variation = recipe.variation;
  if (recipe.skinTone) copy.skinTone = { depth: recipe.skinTone.depth, undertone: recipe.skinTone.undertone };
  return copy;
}
// Art direction for fictional squads. All profiles retain the national range.
// Curated combinations for the illustrated catalogue. Each pair selects
// a head and eye cut. The nose, mouth and brow use the head's own artwork.
type PortraitPair = readonly [head: number, eyes: number];
const LOCAL_PORTRAITS: Record<string, readonly PortraitPair[]> = {
  India: [[0, 0], [18, 9], [20, 4], [21, 5]],
  north: [[34, 2], [12, 10], [23, 7], [32, 11]],
  centralWest: [[8, 0], [45, 9], [28, 4], [7, 7]],
  south: [[30, 6], [43, 7], [4, 10], [18, 2]],
  east: [[21, 8], [32, 3], [33, 0], [2, 9]],
  northeast: [[5, 8], [35, 5], [10, 9], [20, 10], [17, 1]],
  Bangladesh: [[35, 8], [1, 1], [32, 11], [24, 0]],
  "Sri Lanka": [[6, 6], [31, 7], [12, 4], [25, 1]],
  Afghanistan: [[22, 6], [2, 2], [28, 10], [45, 2]],
  England: [[68, 22], [69, 23], [49, 1], [57, 2], [33, 12]],
  Ireland: [[70, 24], [71, 25], [56, 1], [50, 13], [57, 13]],
  Australia: [[72, 26], [48, 0], [54, 6], [52, 10], [34, 9]],
  "New Zealand": [[74, 28], [75, 29], [59, 6], [53, 8], [55, 7]],
  "South Africa": [[60, 14], [61, 15], [25, 0], [50, 2], [54, 9]],
  Zimbabwe: [[62, 16], [63, 17], [64, 18], [9, 1], [14, 6]],
  "West Indies": [[65, 19], [66, 20], [67, 21], [6, 0], [23, 13]],
};

const INDIAN_PORTRAIT_PROFILES = [
  { area: "north", states: ["Punjab", "Haryana", "Delhi", "Jammu & Kashmir", "Himachal Pradesh", "Uttarakhand"],
    depth: [1.2, 1.25, 1, .9, .8], styles: ["Side part", "Crew cut", "Textured crop"], beard: [1, 2, 9] },
  { area: "centralWest", states: ["Rajasthan", "Gujarat", "Maharashtra", "Goa", "Madhya Pradesh", "Chhattisgarh", "Uttar Pradesh", "Bihar"],
    depth: [.95, 1.12, 1.18, 1.05, .95], styles: ["Side swept fringe", "Quiff", "Scissor taper"], beard: [0, 1, 4] },
  { area: "south", states: ["Karnataka", "Kerala", "Tamil Nadu", "Andhra Pradesh", "Telangana"],
    depth: [.8, .9, 1.05, 1.22, 1.25], styles: ["Wavy crop", "Curly crop", "Low taper curls"], beard: [1, 2, 4] },
  { area: "east", states: ["West Bengal", "Odisha", "Jharkhand"],
    depth: [.9, 1, 1.16, 1.17, 1.05], styles: ["Comb over", "Curly crop", "French crop"], beard: [0, 1, 2], eyes: [0, 8, 10, 11] },
  { area: "northeast", states: ["Assam", "Tripura", "Meghalaya", "Nagaland", "Manipur", "Mizoram", "Sikkim", "Arunachal Pradesh"],
    depth: [1.14, 1.19, 1.05, .95, .85], styles: ["Straight fringe", "Two block cut", "Side part"], beard: [0, 1], eyes: [8, 9, 10, 11] },
];

// Overlapping style preferences for fictional squads. Every design remains available.
const FAMILY_EYE_PREFERENCES: Record<PortraitFamily, readonly number[]> = {
  fairWavy: [1, 2, 11, 12, 13],
  mediumStraight: [7, 8, 9, 10, 11],
  brownWavy: [0, 3, 4, 8, 12],
  deepCoiled: [0, 1, 6, 7, 12],
  varied: [],
};
// Shared silhouette preferences keep any shape available in any profile.
const FAMILY_HEAD_PREFERENCES: Partial<Record<PortraitFamily, readonly number[]>> = {
  fairWavy: [0, 7, 10, 33, 49, 50, 56, 57, 58],
  deepCoiled: [0, 6, 17, 33, 36, 48, 49, 54, 56, 59],
};
export interface FaceDrawDetails { group: string; texture: string; hairChance: number }
const TEAM_ARTWORK: Partial<Record<string, number[]>> = {
  "South Africa": [60, 61], Zimbabwe: [62, 63, 64], "West Indies": [65, 66, 67],
  England: [68, 69], Ireland: [70, 71], Australia: [72, 73], "New Zealand": [74, 75],
};
const BLACK_BACKGROUND_FEATURES: Partial<Record<FaceFeature, readonly number[]>> = {
  head: [60], eyes: [14], nose: [6, 8],
};

// Small preferences among the shared artwork for teams without a dedicated sheet.
const SOUTH_ASIAN_FEATURE_PREFERENCES: Partial<Record<string, {
  eyes: readonly number[]; nose: readonly number[]; brows: readonly number[];
}>> = {
  India: { eyes: [0, 3, 7, 11], nose: [0, 5, 7], brows: [0, 4, 7] },
  "Sri Lanka": { eyes: [2, 3, 7, 13], nose: [1, 5, 7], brows: [1, 3, 7] },
  Bangladesh: { eyes: [3, 5, 8, 11], nose: [0, 1, 7], brows: [0, 3, 5] },
  Pakistan: { eyes: [0, 2, 7, 10], nose: [0, 2, 5], brows: [2, 4, 7] },
  Afghanistan: { eyes: [2, 3, 6, 11], nose: [2, 3, 5], brows: [2, 3, 6] },
};

export function randomFace(pools: FacePools, previous: FaceRecipe, random = Math.random, age = DEFAULT_FACE_GENERATION_AGE, country?: string, skinRange?: SkinToneRange, explain?: (details: FaceDrawDetails) => void, lockedSkin?: SkinTone): FaceRecipe {
  const next = { ...previous };
  const selection = country?.trim();
  const state = selection?.startsWith("India: ") ? selection.slice(7) : undefined;
  const nationality = state ? "India" : selection;
  const stateProfile = state && INDIAN_PORTRAIT_PROFILES.find(profile => profile.states.includes(state));
  const presetKey = stateProfile ? stateProfile.area : nationality;
  const localPairs = presetKey && Object.hasOwn(LOCAL_PORTRAITS, presetKey) ? LOCAL_PORTRAITS[presetKey] : undefined;
  const statePalette = stateProfile && palette(INDIA_SKIN_WEIGHTS, stateProfile.depth, INDIA_HAIR_COLOUR_WEIGHTS);
  const background = nationality ? drawPortraitBackground(nationality, random) : undefined;
  const family = background?.family;
  const local = nationality ? TEAM_ARTWORK[nationality] : undefined;
  const localFeatures = local?.filter(index =>
    background?.mix === "coiled" ? index < 68 : family === "fairWavy" && index >= 68) ?? [];
  const groupPalette = family && family !== "varied" ? FAMILY_PALETTES[family] : undefined;
  const sharedFeatures = nationality ? SOUTH_ASIAN_FEATURE_PREFERENCES[nationality] : undefined;
  // One individual artwork donor lends coherence to eyes, brows, nose and
  // mouth across every group, while independent selections retain variation.
  const featureDraw = family ? random() : undefined;
  const grooming = family ? random() : undefined;
  for (const key of FACE_FEATURES) {
    const validOption = (index: number) => isSelectableFaceOption(key, index) && isAgeAppropriateColour(key, index, age);
    const valid = pools[key].filter(validOption);
    const fallback = validOption(previous[key]) ? previous[key] : DEFAULT_FACE[key];
    let choices = valid;
    const base = HEAD_SHAPES[next.head]?.base ?? 0;
    const native = base >= 16;
    const donor = native ? base - 8 : featureDraw === undefined ? undefined : featureDraw < .65
      ? HEAD_SHAPES[next.head].base % 8
      : Math.min(7, Math.floor((featureDraw - .65) * 8 / .35));
    let colourWeights: number[] | undefined;
    if (key === "head" && valid.length === selectableFaceOptionIndices("head").length) {
      const preferred = family && FAMILY_HEAD_PREFERENCES[family];
      choices = valid.flatMap(index => {
        // India and its state presets use the shared bases. The dedicated
        // overseas sheets otherwise also supply their native nose and brows.
        if (nationality === "India" && index >= 60) return [];
        const preferredPair = localPairs?.some(([head]) => head === index);
        const localWeight = preferredPair && (!local || localFeatures.includes(index)) ? 16 : 0;
        const weight = (HEAD_SHAPES[index].occasional ? 1 : 2) + (preferred && preferred.includes(index) ? 2 : 0) + localWeight;
        if (index < 60 || !local) return Array<number>(weight).fill(index);
        // Sheet A is pre-lightened before tinting. Avoid a second large lift
        // in the standard fair preset. Custom pools stay unrestricted.
        if (family === "fairWavy" && index < 68) return [];
        const matching = index < 68 ? family === "deepCoiled" : family === "fairWavy";
        const bonus = matching ? 32 : family === "varied" ? 4 : 0;
        return Array<number>(weight + bonus + (local.includes(index) ? bonus : 0)).fill(index);
      });
    }
    if (donor !== undefined && valid.length === FACE_OPTIONS[key].length &&
      (key === "brows" || key === "nose" || key === "mouth")) {
      const donors = family === "fairWavy" ? valid.filter(i => i < 8 || i >= 16) : valid;
      const localDonors = key === "mouth" ? [] : [
        ...localFeatures.flatMap(index => Array<number>(8).fill(index - 52)),
        ...(sharedFeatures?.[key] ?? []).flatMap(index => Array<number>(3).fill(index)),
      ];
      choices = [...donors, ...localDonors, ...Array<number>(native ? 72 : 18).fill(donor)];
    }
    if (key === "eyes" && valid.length === FACE_OPTIONS.eyes.length) {
      const preferences = stateProfile && stateProfile.eyes || (family ? FAMILY_EYE_PREFERENCES[family] : []);
      choices = valid.flatMap(index => Array<number>(2 + (index === donor ? 1 : 0)
        + (preferences.includes(index) ? 4 : 0)
        + (sharedFeatures?.eyes.includes(index) ? 2 : 0)).fill(index));
      if (family === "fairWavy") choices = choices.filter(i => i < 14 || i >= 22);
      choices.push(...localFeatures.flatMap(index => Array<number>(10).fill(index - 46)));
      if (native) choices.push(...Array<number>(140).fill(base - 2));
      // Keep the receiving lids on these bases when the narrow soft jaw swap looks too wide.
      if (base === 17 || base === 18) choices = choices.map(index => index === 19 ? base - 2 : index);
    }
    if (key === "accessory" && valid.includes(0) && valid.length === selectableFaceOptionIndices(key).length) {
      // Default portraits rarely wear eyewear. Keep manually limited pools equally selectable.
      choices = [...Array<number>(188).fill(0), ...Array<number>(3).fill(4), ...Array<number>(3).fill(5), ...valid.filter(index => index !== SIKH_TURBAN)];
      if (state?.toLowerCase() === "punjab") choices.push(...Array<number>(14).fill(SIKH_TURBAN));
    }
    if (key === "beard" && valid.length === selectableFaceOptionIndices(key).length) {
      const weights = [34, 27, 15, 4, 3, 2, 1, 1, 12, 5, 1, 1, 1, 1, 1, 1];
      choices = valid.flatMap(index => {
        const preferred = grooming !== undefined && (grooming < .4 ? index <= 1
          : grooming < .75 ? [1, 2, 8, 9].includes(index) : [3, 4, 5, 11, 13].includes(index));
        return Array<number>(weights[index] * (preferred ? 3 : 1) * (stateProfile && stateProfile.beard.includes(index) ? 2 : 1)).fill(index);
      });
    }
    const fullPool = key === "hair" ? valid.length === selectableFaceOptionIndices(key).length : pools[key].length === FACE_OPTIONS[key].length;
    if (key === "hair" && fullPool && state?.toLowerCase() !== "punjab") choices = valid.filter(index => index !== JOORA);
    if (nationality && fullPool) {
      if (key === "hair") choices = countryHairPool(choices, nationality, family, background?.grooming);
      if (key === "hair" && state?.toLowerCase() === "punjab") {
        choices = [...choices, ...Array<number>(Math.ceil(choices.length * .035)).fill(JOORA)];
      }
      if (key === "hair" && stateProfile) {
        choices = choices.flatMap(index => stateProfile.styles.includes(FACE_OPTIONS.hair[index]) ? [index, index, index] : [index]);
      }
      const palette = statePalette || COUNTRY_PALETTES.get(nationality);
      if (palette && (key === "skin" || key === "hairColour")) {
        const weights = palette[key];
        if (key === "hairColour") colourWeights = [];
        choices = valid.flatMap(index => {

          const groupWeight = groupPalette?.[key][index];
          const countryShare = nationality === "Sri Lanka" ? .75 : background?.mix === "coiled" ? .14 : .36;
          const weight = groupWeight === undefined ? weights[index] : countryShare * weights[index] + (1 - countryShare) * groupWeight;
          if (colourWeights) {
            colourWeights.push(weight);
            return [index];
          }
          return Array<number>(Math.round(weight * 2)).fill(index);
        });
      }
    }
    if (key === "hairColour" && pools.hairColour.length === FACE_OPTIONS.hairColour.length) {
      const skinDepth = (lockedSkin ?? faceSkinTone(next)).depth;
      const depth = Math.max(0, Math.min(1, (skinDepth - 20) / 58));
      const brightShadeFade = Math.max(0, Math.min(1, (skinDepth - 24) / 34));
      const weights = choices.map((index, i) => {
        // Fade copper, ginger and blond shades sooner than natural browns.
        const bright = (index >= 9 && index <= 15) || index === 23 || index === 25;
        const lightness = index >= 20 ? [1, 1.8, 3, 5, 3, 4][index - 20] : index >= 9 && index <= 12 ? 5.8 : index >= 13 && index <= 15 ? 4.2
          : index === 7 || index === 8 ? 2.5 : index === 5 || index === 6 ? 1.1 : 0;
        const fade = bright ? 8 * brightShadeFade ** 2 : 0;
        return (colourWeights?.[i] ?? 1) * Math.exp(-lightness * depth * depth - fade);
      });
      let draw = random() * weights.reduce((sum, weight) => sum + weight, 0);
      const selected = weights.findIndex(weight => (draw -= weight) < 0);
      next[key] = choices[selected] ?? fallback;
      continue;
    }
    const restricted = BLACK_BACKGROUND_FEATURES[key];
    if (nationality === "India" && fullPool && (key === "nose" || key === "brows")) {
      choices = choices.filter(index => index < 8);
    }
    if (restricted && fullPool && background?.mix !== "coiled") {
      choices = choices.filter(index => !restricted.includes(index));
    }
    next[key] = choices.length ? choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))] : fallback;
    if (key === "hair" && explain) {
      explain({ group: background?.name ?? state ?? "Country default", texture: family ?? "Unrestricted",
        hairChance: choices.length ? choices.filter(index => index === next.hair).length / choices.length : 1 });
    }
    if (key === "skin") {
      if (skinRange || pools.skin.length === SKIN_COLOURS.length) {
        const base = skinToneForSwatch(SKIN_COLOURS[next.skin]);
        const depth = skinRange
          ? skinRange[0] + random() * (skinRange[1] - skinRange[0])
          : Math.max(0, Math.min(100, base.depth + (random() - .5) * 10));
        // Ease the extremes of automatic swatches while retaining manual ranges.
        const adjusted = skinRange ? depth : depth < 20 ? 8 + .6 * depth
          : depth > 80 ? 80 + .55 * (depth - 80) : depth;
        // Retain some warmth and midtone depth on fair portraits.
        const depthForPaint = !skinRange && family === "fairWavy" ? 8 + .72 * Math.min(adjusted, 36) + .45 * Math.max(0, adjusted - 36) : adjusted;
        next.skinTone = { depth: Math.round(depthForPaint * 10) / 10, undertone: Math.round((random() - .5) * 65) };
      } else delete next.skinTone;
    }
  }
  next.variation = Math.floor(random() * 0x100000000) >>> 0;
  const pair = localPairs?.find(([head]) => head === next.head);
  if (localPairs && (!local || pair) && next.variation % 4 !== 0) {
    const base = HEAD_SHAPES[next.head].base;
    const source = base >= 16 ? base - 8 : base % 8;
    for (const feature of ["eyes", "nose", "mouth", "brows"] as const) {
      if (pools[feature].length !== FACE_OPTIONS[feature].length) continue;
      if (feature === "eyes") {
        if (pair) next.eyes = pair[1];
        else if (nationality !== "India" && base < 16 && next.eyes >= 14) next.eyes = source;
      } else if (pair || (base < 16 && next[feature] >= 8)) {
        if (nationality === "India" && source >= 8 && feature !== "mouth") continue;
        next[feature] = feature === "nose" && source === 6 ? 5 : source;
      }
    }
  }
  delete next.rootColour;
  // Use variation bits so adding root shading does not change subsequent seeded portraits.
  if (next.hair !== 8) {
    const roots: Record<number, number> = { 9: 21, 10: 22, 11: 22, 12: 8, 15: 6, 22: 21, 23: 22, 24: 6, 25: 6 };
    if (roots[next.hairColour]) next.rootColour = roots[next.hairColour];
  }
  return next;
}


/** Zero follows scalp hair; manual swatches use the same palette, offset by one. */
export function facialHairColour(recipe: FaceRecipe, feature: "browColour" | "beardColour"): number {
  const choice = recipe[feature] ?? 0;
  return choice === 0 ? (recipe.rootColour ?? recipe.hairColour) : choice - 1;
}

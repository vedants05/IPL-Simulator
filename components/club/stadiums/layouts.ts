import { getCatalogueBlueprint } from "./catalogueBlueprints";
import { getStadiumDefinition } from "./definitions";
import { getCatalogueStadiumMetadata } from "@/lib/data/catalogueStadiumMetadata";

export type Quality = "Basic" | "Standard" | "Modern" | "Premium" | "Elite";
export type Roof = "None" | "Partial canopy" | "Full roof" | "Cantilever" | "Landmark roof";
interface StandTemplate {
  id: string;
  name: string;
  tiers: number;
  capacityMultiplier: number;
  priceCrorePerModule: number;
  constructionDays: number;
  hospitality: boolean;
  supportsTierExpansion: boolean;
  color: string;
}

export interface StadiumModule {
  hospitalityBoxes?: number;
  visualTemplateId?: string;
  id: number;
  standName: string;
  templateId: string;
  quality: Quality;
  roof: Roof;
  capacity: number;
  baseCapacity: number;
  constructionYear: number;
  lastRefurbishedYear: number;
  condition: number;
  fanOpinion: number;
  maxTiers: number;
  empty?: boolean;
  grassBank?: boolean;
}

export const TEMPLATES: StandTemplate[] = [
  { id: "open-tier", name: "Open single tier", tiers: 1, capacityMultiplier: .72, priceCrorePerModule: 42, constructionDays: 150, hospitality: false, supportsTierExpansion: true, color: "#6f4b8b" },
  { id: "covered-tier", name: "Covered single tier", tiers: 1, capacityMultiplier: .65, priceCrorePerModule: 56, constructionDays: 180, hospitality: false, supportsTierExpansion: true, color: "#8256a0" },
  { id: "compact-two", name: "Compact two tier", tiers: 2, capacityMultiplier: .88, priceCrorePerModule: 78, constructionDays: 240, hospitality: false, supportsTierExpansion: true, color: "#5e347c" },
  { id: "standard-two", name: "Standard two tier", tiers: 2, capacityMultiplier: 1, priceCrorePerModule: 92, constructionDays: 285, hospitality: false, supportsTierExpansion: true, color: "#4a225f" },
  { id: "large-three", name: "Large three tier", tiers: 3, capacityMultiplier: 1.18, priceCrorePerModule: 132, constructionDays: 390, hospitality: false, supportsTierExpansion: true, color: "#351646" },
  { id: "four-grandstand", name: "Four-tier grandstand", tiers: 4, capacityMultiplier: 1.60, priceCrorePerModule: 188, constructionDays: 540, hospitality: false, supportsTierExpansion: false, color: "#25102f" },
  { id: "pavilion", name: "Pavilion stand", tiers: 2, capacityMultiplier: .78, priceCrorePerModule: 118, constructionDays: 330, hospitality: true, supportsTierExpansion: true, color: "#7a5b35" },
  { id: "heritage", name: "Heritage members' stand", tiers: 2, capacityMultiplier: .62, priceCrorePerModule: 136, constructionDays: 360, hospitality: true, supportsTierExpansion: false, color: "#8a6b3f" },
  { id: "classical-pavilion", name: "Classical colonnaded pavilion", tiers: 2, capacityMultiplier: .64, priceCrorePerModule: 162, constructionDays: 420, hospitality: true, supportsTierExpansion: false, color: "#c4ad80" },
  { id: "art-deco-pavilion", name: "Art Deco grand pavilion", tiers: 3, capacityMultiplier: .86, priceCrorePerModule: 232, constructionDays: 540, hospitality: true, supportsTierExpansion: false, color: "#4f7d7e" },
  { id: "garden-pavilion", name: "Garden terrace pavilion", tiers: 2, capacityMultiplier: .60, priceCrorePerModule: 184, constructionDays: 450, hospitality: true, supportsTierExpansion: false, color: "#52795d" },
  { id: "sandstone-arcade", name: "Sandstone arcade pavilion", tiers: 2, capacityMultiplier: .65, priceCrorePerModule: 174, constructionDays: 435, hospitality: true, supportsTierExpansion: false, color: "#bb936b" },
  { id: "victorian-pavilion", name: "Victorian brick pavilion", tiers: 2, capacityMultiplier: .66, priceCrorePerModule: 172, constructionDays: 430, hospitality: true, supportsTierExpansion: false, color: "#994e3c" },
  { id: "glass-sky-lounge", name: "Glass sky lounge", tiers: 3, capacityMultiplier: .79, priceCrorePerModule: 256, constructionDays: 570, hospitality: true, supportsTierExpansion: false, color: "#4c8a9f" },
  { id: "tensile-terrace", name: "Tensile canopy terrace", tiers: 1, capacityMultiplier: .68, priceCrorePerModule: 88, constructionDays: 240, hospitality: false, supportsTierExpansion: false, color: "#a4a999" },
  { id: "asymmetric-grandstand", name: "Asymmetric cantilever grandstand", tiers: 3, capacityMultiplier: 1.12, priceCrorePerModule: 248, constructionDays: 555, hospitality: true, supportsTierExpansion: false, color: "#637883" },
  { id: "hospitality-two", name: "Two-tier hospitality", tiers: 2, capacityMultiplier: .58, priceCrorePerModule: 154, constructionDays: 375, hospitality: true, supportsTierExpansion: true, color: "#8d2455" },
  { id: "hospitality-three", name: "Three-tier hospitality", tiers: 3, capacityMultiplier: .82, priceCrorePerModule: 205, constructionDays: 480, hospitality: true, supportsTierExpansion: false, color: "#68193d" },
  { id: "corporate", name: "Corporate-box stand", tiers: 2, capacityMultiplier: .48, priceCrorePerModule: 176, constructionDays: 420, hospitality: true, supportsTierExpansion: false, color: "#244b70" },
  { id: "media", name: "Media pavilion", tiers: 2, capacityMultiplier: .44, priceCrorePerModule: 164, constructionDays: 390, hospitality: true, supportsTierExpansion: false, color: "#3d5368" },
  { id: "premium", name: "Premium grandstand", tiers: 3, capacityMultiplier: .98, priceCrorePerModule: 218, constructionDays: 510, hospitality: true, supportsTierExpansion: false, color: "#573a13" },
  { id: "landmark", name: "Landmark grandstand", tiers: 4, capacityMultiplier: 1.16, priceCrorePerModule: 285, constructionDays: 720, hospitality: true, supportsTierExpansion: false, color: "#151a32" },
];

export const template = (id: string) => TEMPLATES.find((entry) => entry.id === id) ?? TEMPLATES[3];

const EDEN_GROUPS: Array<{ name: string; count: number; templateId: string; year: number; refurbished: number; condition: number; fan: number; maxTiers: number; capacity: number; roof: Roof }> = [
  { name: "B.C. Roy Club House", count: 2, templateId: "pavilion", year: 1970, refurbished: 2011, condition: 74, fan: 94, maxTiers: 3, capacity: 2500, roof: "Full roof" },
  { name: "B Stand", count: 2, templateId: "compact-two", year: 1987, refurbished: 2011, condition: 72, fan: 78, maxTiers: 3, capacity: 2700, roof: "Partial canopy" },
  { name: "C Stand", count: 2, templateId: "standard-two", year: 1987, refurbished: 2011, condition: 75, fan: 72, maxTiers: 3, capacity: 2950, roof: "Partial canopy" },
  { name: "D Stand", count: 3, templateId: "large-three", year: 1993, refurbished: 2011, condition: 78, fan: 81, maxTiers: 4, capacity: 3300, roof: "Full roof" },
  { name: "E Stand", count: 3, templateId: "large-three", year: 1993, refurbished: 2011, condition: 77, fan: 76, maxTiers: 4, capacity: 3300, roof: "Full roof" },
  { name: "F Stand", count: 3, templateId: "standard-two", year: 1987, refurbished: 2011, condition: 71, fan: 68, maxTiers: 3, capacity: 3000, roof: "Partial canopy" },
  { name: "G Stand", count: 2, templateId: "standard-two", year: 1987, refurbished: 2011, condition: 70, fan: 67, maxTiers: 3, capacity: 3000, roof: "Partial canopy" },
  { name: "H Stand", count: 2, templateId: "compact-two", year: 1987, refurbished: 2011, condition: 69, fan: 65, maxTiers: 3, capacity: 2700, roof: "Partial canopy" },
  { name: "J Stand", count: 1, templateId: "covered-tier", year: 1987, refurbished: 2011, condition: 68, fan: 62, maxTiers: 2, capacity: 2300, roof: "Partial canopy" },
  { name: "K Stand", count: 1, templateId: "covered-tier", year: 1987, refurbished: 2011, condition: 68, fan: 64, maxTiers: 2, capacity: 2300, roof: "Partial canopy" },
  { name: "L Stand", count: 1, templateId: "heritage", year: 1967, refurbished: 2011, condition: 73, fan: 88, maxTiers: 2, capacity: 2050, roof: "Full roof" },
  { name: "High Court Pavilion", count: 2, templateId: "pavilion", year: 1970, refurbished: 2011, condition: 76, fan: 90, maxTiers: 3, capacity: 2500, roof: "Full roof" },
];

function createEdenModules(): StadiumModule[] {
  let id = 0;
  return EDEN_GROUPS.flatMap((group) => Array.from({ length: group.count }, () => ({
    id: id++, standName: group.name, templateId: group.templateId, quality: "Modern" as Quality,
    roof: group.roof, capacity: group.capacity, baseCapacity: Math.round(group.capacity / template(group.templateId).capacityMultiplier), constructionYear: group.year,
    lastRefurbishedYear: group.refurbished, condition: group.condition,
    fanOpinion: group.fan, maxTiers: group.maxTiers,
    hospitalityBoxes: group.name === 'B Stand' ? 4 : group.name === 'L Stand' ? 7 : undefined,
  })));
}

type VenueStand = { name: string; modules: number; templateId: string; roof: Roof; maxTiers: number; weight: number; empty?: boolean; grassBank?: boolean };
type TeamStadium = { name: string; ends: [string, string]; capacity: number; association: string; opened: number; stands: VenueStand[] };

/**
 * Baseline venue facts are intentionally separate from upgrade templates. Capacities and
 * end names below are published venue facts; individual module capacities are a proportional
 * representation for the builder and always total exactly to the published venue capacity.
 */
export const TEAM_STADIUMS: Record<string, TeamStadium> = {
  CSK: { name: "M.A. Chidambaram Stadium", ends: ["Anna Pavilion End", "V. Pattabhiraman Gate End"], capacity: 38_200, association: "Tamil Nadu Cricket Association", opened: 1916, stands: [
    { name: "Anna Pavilion", modules: 2, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1.1 }, { name: "I Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "J Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "K Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "C-D-E Lower Tier", modules: 5, templateId: "covered-tier", roof: "Full roof", maxTiers: 2, weight: .9 }, { name: "C-D-E Upper Tier", modules: 5, templateId: "standard-two", roof: "Full roof", maxTiers: 3, weight: 1.05 }, { name: "M.K.M. Terrace", modules: 3, templateId: "covered-tier", roof: "Partial canopy", maxTiers: 2, weight: .8 },
  ] },
  DC: { name: "Arun Jaitley Stadium", ends: ["Stadium End", "Pavilion End"], capacity: 35_200, association: "Delhi & District Cricket Association", opened: 1883, stands: [
    { name: "Willingdon Pavilion", modules: 3, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1.05 }, { name: "North-East Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "East Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "South-East Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "South-West Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "West Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "North-West Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "Club House", modules: 3, templateId: "heritage", roof: "Full roof", maxTiers: 2, weight: .8 },
  ] },
  GT: { name: "Narendra Modi Stadium", ends: ["Adani Pavilion End", "Jio End"], capacity: 132_000, association: "Gujarat Cricket Association", opened: 2020, stands: [
    { name: "Adani Pavilion", modules: 3, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "East Bowl", modules: 6, templateId: "four-grandstand", roof: "Full roof", maxTiers: 4, weight: 1.25 }, { name: "North Bowl", modules: 3, templateId: "four-grandstand", roof: "Full roof", maxTiers: 4, weight: 1.2 }, { name: "West Bowl", modules: 6, templateId: "four-grandstand", roof: "Full roof", maxTiers: 4, weight: 1.25 }, { name: "South Bowl", modules: 3, templateId: "four-grandstand", roof: "Full roof", maxTiers: 4, weight: 1.2 }, { name: "Jio End Pavilion", modules: 3, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1 },
  ] },
  MI: { name: "Wankhede Stadium", ends: ["Garware Pavilion End", "Tata End"], capacity: 33_100, association: "Mumbai Cricket Association", opened: 1974, stands: [
    { name: "Garware Pavilion", modules: 3, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "Sunil Gavaskar Stand", modules: 3, templateId: "standard-two", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "Vijay Merchant Stand", modules: 3, templateId: "standard-two", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "Sachin Tendulkar Stand", modules: 3, templateId: "standard-two", roof: "Full roof", maxTiers: 3, weight: 1.05 }, { name: "Dilip Vengsarkar Stand", modules: 3, templateId: "standard-two", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "MCA Pavilion", modules: 3, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "North Stand", modules: 3, templateId: "covered-tier", roof: "Partial canopy", maxTiers: 2, weight: .9 }, { name: "East Stand", modules: 3, templateId: "covered-tier", roof: "Partial canopy", maxTiers: 2, weight: .9 },
  ] },
  PBKS: { name: "Maharaja Yadavindra Singh International Cricket Stadium", ends: ["North End", "South End"], capacity: 38_000, association: "Punjab Cricket Association", opened: 2021, stands: [
    { name: "South Pavilion", modules: 3, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "East Terrace A", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "East Terrace B", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "North Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "West Terrace A", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "West Terrace B", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "South-West Stand", modules: 3, templateId: "covered-tier", roof: "Full roof", maxTiers: 2, weight: .9 }, { name: "South-East Stand", modules: 3, templateId: "covered-tier", roof: "Full roof", maxTiers: 2, weight: .9 },
  ] },
  RR: { name: "Sawai Mansingh Stadium", ends: ["Van Vihar Colony End", "Garh Ganesh Temple End"], capacity: 30_000, association: "Rajasthan Cricket Association", opened: 1969, stands: [
    { name: "Madhavrao Scindia Pavilion", modules: 3, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "North Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "East Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "South Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "West Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "North-East Stand", modules: 3, templateId: "covered-tier", roof: "Partial canopy", maxTiers: 2, weight: .9 }, { name: "South-West Stand", modules: 3, templateId: "covered-tier", roof: "Partial canopy", maxTiers: 2, weight: .9 }, { name: "Members' Pavilion", modules: 3, templateId: "heritage", roof: "Full roof", maxTiers: 2, weight: .8 },
  ] },
  RCB: { name: "M. Chinnaswamy Stadium", ends: ["Pavilion End", "BEML End"], capacity: 33_800, association: "Karnataka State Cricket Association", opened: 1969, stands: [
    { name: "Pavilion", modules: 3, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "P Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "B Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "C Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "D Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "E Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "F Stand", modules: 3, templateId: "covered-tier", roof: "Partial canopy", maxTiers: 2, weight: .9 }, { name: "G-H Stand", modules: 3, templateId: "covered-tier", roof: "Partial canopy", maxTiers: 2, weight: .9 },
  ] },
  SRH: { name: "Rajiv Gandhi International Stadium", ends: ["Pavilion End", "North End"], capacity: 39_200, association: "Hyderabad Cricket Association", opened: 2003, stands: [
    { name: "Pavilion", modules: 3, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "North Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "North-East Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "East Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "South-East Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "South Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "West Stand", modules: 3, templateId: "standard-two", roof: "Partial canopy", maxTiers: 3, weight: 1 }, { name: "Members' Pavilion", modules: 3, templateId: "heritage", roof: "Full roof", maxTiers: 2, weight: .85 },
  ] },
  LSG: { name: "Bharat Ratna Shri Atal Bihari Vajpayee Ekana Cricket Stadium", ends: ["North End", "South End"], capacity: 50_100, association: "Uttar Pradesh Cricket Association", opened: 2017, stands: [
    { name: "South Pavilion", modules: 3, templateId: "pavilion", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "East Lower Tier", modules: 3, templateId: "standard-two", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "East Upper Tier", modules: 3, templateId: "large-three", roof: "Full roof", maxTiers: 4, weight: 1.15 }, { name: "North Stand", modules: 3, templateId: "large-three", roof: "Full roof", maxTiers: 4, weight: 1.15 }, { name: "West Upper Tier", modules: 3, templateId: "large-three", roof: "Full roof", maxTiers: 4, weight: 1.15 }, { name: "West Lower Tier", modules: 3, templateId: "standard-two", roof: "Full roof", maxTiers: 3, weight: 1 }, { name: "South-West Stand", modules: 3, templateId: "covered-tier", roof: "Full roof", maxTiers: 2, weight: .9 }, { name: "South-East Stand", modules: 3, templateId: "covered-tier", roof: "Full roof", maxTiers: 2, weight: .9 },
  ] },
};

function buildModulesFromStadium(stadium: TeamStadium): StadiumModule[] {
  const unitWeight = stadium.stands.reduce((sum, stand) => sum + (stand.empty ? 0 : stand.modules * stand.weight), 0);
  const nonEmptyIndices: Array<[number, number]> = [];
  stadium.stands.forEach((stand, g) => {
    if (!stand.empty) for (let m = 0; m < stand.modules; m++) nonEmptyIndices.push([g, m]);
  });
  const lastNonEmpty = nonEmptyIndices[nonEmptyIndices.length - 1];
  let allocated = 0;
  let id = 0;
  return stadium.stands.flatMap((stand, groupIndex) => Array.from({ length: stand.modules }, (_, moduleIndex) => {
    if (stand.empty) {
      return {
        id: id++, standName: stand.name, templateId: stand.templateId, quality: "Modern" as Quality, roof: "None" as Roof,
        capacity: 0, baseCapacity: 0, constructionYear: stadium.opened, lastRefurbishedYear: stadium.opened,
        condition: 90, fanOpinion: 75, maxTiers: 1, empty: true,
      };
    }
    const isLast = lastNonEmpty && lastNonEmpty[0] === groupIndex && lastNonEmpty[1] === moduleIndex;
    const capacity = isLast ? stadium.capacity - allocated : Math.round(stadium.capacity * stand.weight / unitWeight);
    allocated += capacity;
    return {
      id: id++, standName: stand.name, templateId: stand.templateId, quality: "Modern" as Quality, roof: stand.roof,
      capacity, baseCapacity: Math.round(capacity / template(stand.templateId).capacityMultiplier), constructionYear: stadium.opened,
      lastRefurbishedYear: stadium.opened < 2000 ? 2011 : stadium.opened, condition: stadium.opened < 2000 ? 74 : 88,
      fanOpinion: 70 + Math.min(18, Math.round(stand.weight * 8)), maxTiers: stand.maxTiers, empty: false,
      grassBank: stand.grassBank,
    };
  }));
}

export function createTeamModules(teamId: string): StadiumModule[] {
  const upper = teamId.toUpperCase();
  if (!(upper in TEAM_STADIUMS) && upper !== "KKR" && upper !== "PBK") {
    const bp = getCatalogueBlueprint(teamId);
    if (bp) {
      const meta = getCatalogueStadiumMetadata(teamId);
      const catalogueStadium: TeamStadium = {
        name: bp.name,
        ends: ["Pavilion End", "Far End"],
        capacity: meta.capacity,
        association: bp.name,
        opened: meta.opened,
        stands: bp.stands.map(([name, modules, templateId, roof, depth, flag]) => {
          const tpl = template(templateId);
          return {
            name,
            modules,
            templateId,
            roof: roof as Roof,
            maxTiers: tpl.tiers,
            weight: flag === "empty" ? 0 : Number(((depth / 34) * tpl.capacityMultiplier).toFixed(2)),
            empty: flag === "empty",
            grassBank: flag === "grass",
          };
        }),
      };
      return buildModulesFromStadium(catalogueStadium);
    }
  }
  teamId=getStadiumDefinition(teamId).teamId;
  if (teamId.toUpperCase() === "KKR") return createEdenModules();
  const stadium = TEAM_STADIUMS[teamId.toUpperCase()] ?? TEAM_STADIUMS.CSK;
  return buildModulesFromStadium(stadium);
}

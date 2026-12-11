import WorldMap from "@svg-maps/world";

export const worldShapes: { id: string; name: string; path: string }[] = WorldMap.locations;
export const worldView = WorldMap.viewBox.split(" ").map(Number) as Bounds;
export type Point = [number, number];
export type Bounds = [number, number, number, number];
export type Place = { countries: readonly string[]; region?: string; city?: string };

const combiningMarks = new RegExp("\\p{M}", "gu");
const wordSeparators = new RegExp("[^\\p{L}\\p{N}]+", "gu");
export const normalize = (value: string) => value.normalize("NFD").replace(combiningMarks, "").toLowerCase().replace(wordSeparators, " ").trim();

export const countries = [...worldShapes].sort((a, b) => a.name.localeCompare(b.name));
export const countryNames = new Map(countries.map(({ id, name }) => [id, name]));
const countryCodes = new Map(countries.map(({ id, name }) => [normalize(name), id]));
const names = new Intl.DisplayNames(["en"], { type: "region" });
for (const { id } of countries) {
  if (!/^[a-z]{2}$/i.test(id)) continue;
  const name = names.of(id.toUpperCase());
  if (name) countryCodes.set(normalize(name), id);
}

const westIndies = ["ag", "bb", "dm", "gd", "gy", "jm", "kn", "lc", "tt", "vc", "ms", "vi", "vg", "sx"];
const programmeCountries: Record<string, readonly string[]> = {
  IND: ["in"], AUS: ["au"], ENG: ["gb"], SA: ["za"], NZ: ["nz"], WI: westIndies,
  SL: ["lk"], PAK: ["pk"], BAN: ["bd"], AFG: ["af"], ZIM: ["zw"], IRE: ["ie", "gb"],
  SCO: ["gb"], NED: ["nl"], NEP: ["np"], USA: ["us"], CAN: ["ca"], NAM: ["na"],
  UAE: ["ae"], OMA: ["om"], PNG: ["pg"], UGA: ["ug"], KEN: ["ke"], HKG: ["hk"],
  MAS: ["my"], ITA: ["it"], JER: ["je"],
};
const countryAliases: Record<string, readonly string[]> = {
  indian: ["in"], australian: ["au"], english: ["gb"], scottish: ["gb"], welsh: ["gb"],
  england: ["gb"], scotland: ["gb"], wales: ["gb"], "northern ireland": ["gb"], uk: ["gb"],
  "west indies": westIndies, caribbean: westIndies, usa: ["us"], "united states of america": ["us"],
  uae: ["ae"], "south african": ["za"], "new zealander": ["nz"], "sri lankan": ["lk"],
  afghan: ["af"], pakistani: ["pk"], bangladeshi: ["bd"],
};
export function countryPlace(value?: string): Place | undefined {
  if (!value) return;
  const key = normalize(value);
  const code = countryCodes.get(key) ?? (countryNames.has(key) ? key : undefined);
  const programme = value.toUpperCase();
  const ids = (Object.hasOwn(countryAliases, key) ? countryAliases[key] : undefined)
    ?? (Object.hasOwn(programmeCountries, programme) ? programmeCountries[programme] : undefined)
    ?? (code ? [code] : undefined);
  return ids ? { countries: ids } : undefined;
}

export const regions: Record<string, string> = {
  an: "Andaman and Nicobar Islands", ap: "Andhra Pradesh", ar: "Arunachal Pradesh", as: "Assam", br: "Bihar",
  ch: "Chandigarh", ct: "Chhattisgarh", dd: "Daman and Diu", dl: "Delhi", dn: "Dadra and Nagar Haveli",
  ga: "Goa", gj: "Gujarat", hp: "Himachal Pradesh", hr: "Haryana", jh: "Jharkhand", jk: "Jammu and Kashmir",
  ka: "Karnataka", kl: "Kerala", la: "Ladakh", ld: "Lakshadweep", mh: "Maharashtra", ml: "Meghalaya",
  mn: "Manipur", mp: "Madhya Pradesh", mz: "Mizoram", nl: "Nagaland", or: "Odisha", pb: "Punjab",
  py: "Puducherry", rj: "Rajasthan", sk: "Sikkim", tg: "Telangana", tn: "Tamil Nadu", tr: "Tripura",
  up: "Uttar Pradesh", ut: "Uttarakhand", wb: "West Bengal",
};
type CityData = readonly [string, string, number, number, string?];
// City centres are used for the map clusters, including grounds outside the city proper.
const cityData: Record<string, CityData> = {
  ahmedabad: ["Ahmedabad", "in", 23.03, 72.58, "gj"],
  bengaluru: ["Bengaluru", "in", 12.97, 77.59, "ka"],
  chennai: ["Chennai", "in", 13.08, 80.27, "tn"],
  delhi: ["Delhi", "in", 28.61, 77.21, "dl"],
  dehradun: ["Dehradun", "in", 30.32, 78.03, "ut"],
  hyderabad: ["Hyderabad", "in", 17.39, 78.49, "tg"],
  indore: ["Indore", "in", 22.72, 75.86, "mp"],
  jaipur: ["Jaipur", "in", 26.91, 75.79, "rj"],
  kolkata: ["Kolkata", "in", 22.57, 88.36, "wb"],
  lucknow: ["Lucknow", "in", 26.85, 80.95, "up"],
  mohali: ["Mohali", "in", 30.70, 76.72, "pb"],
  mumbai: ["Mumbai", "in", 19.08, 72.88, "mh"],
  nagpur: ["Nagpur", "in", 21.15, 79.09, "mh"],
  pune: ["Pune", "in", 18.52, 73.86, "mh"],
  rajkot: ["Rajkot", "in", 22.30, 70.80, "gj"],
  ranchi: ["Ranchi", "in", 23.34, 85.31, "jh"],
  sovima: ["Sovima", "in", 25.86, 93.77, "nl"],
  visakhapatnam: ["Visakhapatnam", "in", 17.69, 83.22, "ap"],
  vizianagaram: ["Vizianagaram", "in", 18.11, 83.40, "ap"],
  melbourne: ["Melbourne", "au", -37.81, 144.96],
  sydney: ["Sydney", "au", -33.87, 151.21],
  adelaide: ["Adelaide", "au", -34.93, 138.60],
  brisbane: ["Brisbane", "au", -27.47, 153.03],
  perth: ["Perth", "au", -31.95, 115.86],
  london: ["London", "gb", 51.51, -0.13],
  birmingham: ["Birmingham", "gb", 52.49, -1.89],
  manchester: ["Manchester", "gb", 53.48, -2.24],
  leeds: ["Leeds", "gb", 53.80, -1.55],
  nottingham: ["Nottingham", "gb", 52.95, -1.15],
  southampton: ["Southampton", "gb", 50.91, -1.40],
  belfast: ["Belfast", "gb", 54.60, -5.93],
  edinburgh: ["Edinburgh", "gb", 55.95, -3.19],
  glasgow: ["Glasgow", "gb", 55.86, -4.25],
  malahide: ["Malahide", "ie", 53.45, -6.15],
  johannesburg: ["Johannesburg", "za", -26.20, 28.05],
  "cape town": ["Cape Town", "za", -33.92, 18.42],
  centurion: ["Centurion", "za", -25.86, 28.19],
  durban: ["Durban", "za", -29.86, 31.02],
  gqeberha: ["Gqeberha", "za", -33.96, 25.60],
  auckland: ["Auckland", "nz", -36.85, 174.76],
  "mount maunganui": ["Mount Maunganui", "nz", -37.65, 176.18],
  wellington: ["Wellington", "nz", -41.29, 174.78],
  christchurch: ["Christchurch", "nz", -43.53, 172.64],
  dunedin: ["Dunedin", "nz", -45.87, 170.50],
  colombo: ["Colombo", "lk", 6.93, 79.86],
  pallekele: ["Pallekele", "lk", 7.27, 80.72],
  dambulla: ["Dambulla", "lk", 7.86, 80.65],
  sooriyawewa: ["Sooriyawewa", "lk", 6.31, 81.02],
  lahore: ["Lahore", "pk", 31.52, 74.36],
  rawalpindi: ["Rawalpindi", "pk", 33.60, 73.05],
  dhaka: ["Dhaka", "bd", 23.81, 90.41],
  sylhet: ["Sylhet", "bd", 24.89, 91.87],
  dubai: ["Dubai", "ae", 25.20, 55.27],
  sharjah: ["Sharjah", "ae", 25.35, 55.39],
  "grand prairie": ["Grand Prairie", "us", 32.75, -97.00],
  irvine: ["Irvine", "us", 33.68, -117.83],
  harare: ["Harare", "zw", -17.83, 31.05],
  bridgetown: ["Bridgetown", "bb", 13.10, -59.62],
  providence: ["Providence", "gy", 6.76, -58.18],
  tarouba: ["Tarouba", "tt", 10.29, -61.43],
  "gros islet": ["Gros Islet", "lc", 14.08, -60.95],
  "north sound": ["North Sound", "ag", 17.10, -61.79],
};
const cityAliases: Record<string, string> = {
  bangalore: "bengaluru", bombay: "mumbai", madras: "chennai", calcutta: "kolkata", "new delhi": "delhi",
  motera: "ahmedabad", secunderabad: "hyderabad", uppal: "hyderabad", "salt lake": "kolkata",
  mullanpur: "mohali", "new chandigarh": "mohali", alur: "bengaluru", "bandra kurla complex": "mumbai",
  gahunje: "pune", ambi: "pune", jamtha: "nagpur", "civil lines": "nagpur", mirpur: "dhaka",
  vizag: "visakhapatnam", kandy: "pallekele", hambantota: "sooriyawewa",
};
export const cities = cityData;
export function cityKey(location?: string) {
  const key = normalize(location?.split(",")[0] ?? "");
  const id = Object.hasOwn(cityAliases, key) ? cityAliases[key] : key;
  return Object.hasOwn(cityData, id) ? id : undefined;
}
export function cityPlace(location?: string): Place | undefined {
  const city = cityKey(location);
  if (!city) return;
  return { countries: [cityData[city][1]], region: cityData[city][4], city };
}

const regionAliases: Record<string, string> = {
  orissa: "or", bengal: "wb", pondicherry: "py", "jammu kashmir": "jk", "uttaranchal": "ut",
  "nct of delhi": "dl", "dadra and nagar haveli and daman and diu": "dn",
};
const regionByName = new Map(Object.entries(regions).map(([id, name]) => [normalize(name), id]));
export function indianOrigin(value?: string) {
  const name = normalize(value ?? "");
  return regionByName.get(name) ?? (Object.hasOwn(regionAliases, name) ? regionAliases[name] : undefined) ?? cityPlace(value)?.region;
}

export function cityPoint(city: string, india: boolean): Point {
  const [, , latitude, longitude] = cityData[city];
  return geographicPoint(latitude, longitude, india);
}

// MapSVG geographic calibration for the bundled world and India paths.
const worldExtent = [-169.110266, 83.600842, 190.486279, -58.508473, 1009.6727, 665.96301];
const indiaExtent = [68.184010, 37.084109, 97.418146, 6.753659, 611.85999, 695.70178];
const mercator = (latitude: number) => Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360));

export function geographicPoint(latitude: number, longitude: number, india: boolean): Point {
  const [west, north, east, south, width, height] = india ? indiaExtent : worldExtent;
  const wrappedLongitude = !india && longitude < west ? longitude + 360 : longitude;
  return [
    width * (wrappedLongitude - west) / (east - west),
    height * (mercator(north) - mercator(latitude)) / (mercator(north) - mercator(south)),
  ];
}

const SVG_CMD_ARITY: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

interface SubpathBox {
  raw: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function parseSvgSubpaths(d: string): SubpathBox[] {
  const chunks = d.match(/[Mm][^Mm]*/g) ?? [];
  let cx = 0;
  let cy = 0;
  const results: SubpathBox[] = [];
  for (const chunk of chunks) {
    const tokens = chunk.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
    let sx = cx;
    let sy = cy;
    let cmd = "";
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const mark = (px: number, py: number) => {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    };
    let i = 0;
    const isNum = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]);
    const num = () => Number(tokens[i++]);
    let firstMoveAbs = chunk[0] === "M";
    let absMovePrefix = "";
    while (i < tokens.length) {
      if (/^[a-zA-Z]$/.test(tokens[i])) cmd = tokens[i++];
      const upper = cmd.toUpperCase();
      const rel = cmd !== upper;
      if (upper === "Z") {
        cx = sx;
        cy = sy;
        continue;
      }
      do {
        if (upper === "M") {
          const nx = num();
          const ny = num();
          cx = rel ? cx + nx : nx;
          cy = rel ? cy + ny : ny;
          sx = cx;
          sy = cy;
          mark(cx, cy);
          if (!absMovePrefix) {
            absMovePrefix = `M ${cx} ${cy}`;
          }
          cmd = rel ? "l" : "L";
          break;
        } else if (upper === "L" || upper === "T") {
          const nx = num();
          const ny = num();
          cx = rel ? cx + nx : nx;
          cy = rel ? cy + ny : ny;
          mark(cx, cy);
        } else if (upper === "H") {
          const nx = num();
          cx = rel ? cx + nx : nx;
          mark(cx, cy);
        } else if (upper === "V") {
          const ny = num();
          cy = rel ? cy + ny : ny;
          mark(cx, cy);
        } else if (upper === "C") {
          const x1 = num(), y1 = num(), x2 = num(), y2 = num(), nx = num(), ny = num();
          mark(rel ? cx + x1 : x1, rel ? cy + y1 : y1);
          mark(rel ? cx + x2 : x2, rel ? cy + y2 : y2);
          cx = rel ? cx + nx : nx;
          cy = rel ? cy + ny : ny;
          mark(cx, cy);
        } else if (upper === "S" || upper === "Q") {
          const x1 = num(), y1 = num(), nx = num(), ny = num();
          mark(rel ? cx + x1 : x1, rel ? cy + y1 : y1);
          cx = rel ? cx + nx : nx;
          cy = rel ? cy + ny : ny;
          mark(cx, cy);
        } else if (upper === "A") {
          num(); num(); num(); num(); num();
          const nx = num(), ny = num();
          cx = rel ? cx + nx : nx;
          cy = rel ? cy + ny : ny;
          mark(cx, cy);
        }
      } while (SVG_CMD_ARITY[cmd.toUpperCase()] > 0 && isNum());
    }
    const normalizedRaw = firstMoveAbs
      ? chunk
      : chunk.replace(
          /^m\s*[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?[\s,]+[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?\s*/,
          (_, offset, str) => {
            const tail = str.slice(offset + _.length);
            return /^[-+.\d]/.test(tail) ? `${absMovePrefix} l ` : `${absMovePrefix} `;
          },
        );
    if (Number.isFinite(minX)) {
      results.push({ raw: normalizedRaw, minX, minY, maxX, maxY });
    }
  }
  return results;
}

const countryClipBounds: Record<string, [number, number, number, number]> = {
  // Exclude remote sub-Antarctic / non-contiguous islands so the country fills the badge cleanly.
  au: [788, 488, 916, 602],
  za: [518, 522, 572, 572],
  nz: [938, 562, 980, 616],
  us: [122, 300, 292, 396],
};

const countryMapCache = new Map<string, { path: string; bounds: Bounds }>();

export function isolatedCountryMap(countryId?: string, point?: Point): { path: string; viewBox: string; span: number } | undefined {
  const shape = countryId ? worldShapes.find(entry => entry.id === countryId) : undefined;
  if (!shape) return undefined;
  let cached = countryMapCache.get(shape.id);
  if (!cached) {
    const subs = parseSvgSubpaths(shape.path);
    const clip = countryClipBounds[shape.id];
    const kept = clip
      ? subs.filter(b => b.maxX >= clip[0] && b.minX <= clip[2] && b.maxY >= clip[1] && b.minY <= clip[3])
      : subs;
    const active = kept.length ? kept : subs;
    const box = active.reduce(
      (acc, b) => ({
        minX: Math.min(acc.minX, b.minX),
        minY: Math.min(acc.minY, b.minY),
        maxX: Math.max(acc.maxX, b.maxX),
        maxY: Math.max(acc.maxY, b.maxY),
      }),
      { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
    );
    cached = {
      path: active.map(b => b.raw).join(" "),
      bounds: [box.minX, box.minY, Math.max(0.4, box.maxX - box.minX), Math.max(0.4, box.maxY - box.minY)],
    };
    countryMapCache.set(shape.id, cached);
  }
  let [minX, minY, width, height] = cached.bounds;
  let maxX = minX + width;
  let maxY = minY + height;
  if (point) {
    minX = Math.min(minX, point[0]);
    minY = Math.min(minY, point[1]);
    maxX = Math.max(maxX, point[0]);
    maxY = Math.max(maxY, point[1]);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const span = Math.max(w, h) * 1.18;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return {
    path: cached.path,
    viewBox: `${(cx - span / 2).toFixed(3)} ${(cy - span / 2).toFixed(3)} ${span.toFixed(3)} ${span.toFixed(3)}`,
    span,
  };
}

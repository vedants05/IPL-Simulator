import { internationalMatchVenues } from "./internationalVenues";
import { INTERNATIONAL_TEAMS } from "../logic/international";
import { SMAT_TEAMS } from "../logic/smat";

const residentTeams: Record<string, readonly string[]> = {
  "eden-gardens": ["Bengal"],
  "m-chinnaswamy-stadium": ["Karnataka"],
  "wankhede-stadium": ["Mumbai"],
  "ma-chidambaram-stadium": ["Tamil Nadu"],
  "arun-jaitley-stadium": ["Delhi"],
  "ekana-cricket-stadium": ["Uttar Pradesh"],
  "rajiv-gandhi-international-stadium": ["Hyderabad"],
  "narendra-modi-stadium": ["Gujarat"],
  "sawai-mansingh-stadium": ["Rajasthan"],
  "maharaja-yadavindra-singh-stadium": ["Punjab"],
  "holkar-stadium": ["Madhya Pradesh"], "emerald-high-school-ground": ["Madhya Pradesh"],
  "daly-college-ground": ["Madhya Pradesh"], "niranjan-shah-stadium": ["Saurashtra"],
  "niranjan-shah-ground-c": ["Saurashtra"], "aca-vdca-visakhapatnam": ["Andhra"], "pvg-raju-aca-complex": ["Andhra"],
  "mca-stadium-gahunje": ["Maharashtra"], "dy-patil-academy-ambi": ["D. Y. Patil Sports Academy"],
  "motera-ground-b": ["Gujarat"], "gymkhana-ground-secunderabad": ["Hyderabad"],
  "nagaland-cricket-stadium": ["Nagaland"], "sovima-cricket-ground": ["Nagaland"],
  "vca-jamtha": ["Vidarbha"], "vca-civil-lines": ["Vidarbha"],
  "jsca-international-stadium": ["Jharkhand"], "jsca-oval-ground": ["Jharkhand"],
  "abhimanyu-cricket-academy": ["Uttarakhand"], "maharana-pratap-college-ground": ["Uttarakhand"],
  "ekana-ground-b": ["Uttar Pradesh"], "jadavpur-second-campus": ["Bengal"], "is-bindra-stadium": ["Punjab"],
  "sharad-pawar-academy-bkc": ["Mumbai"], "ksca-alur": ["Karnataka"],
  mcg: ["Victoria", "Melbourne Stars"], scg: ["New South Wales", "Sydney Sixers"],
  "adelaide-oval": ["South Australia", "Adelaide Strikers"], gabba: ["Queensland", "Brisbane Heat"],
  "perth-stadium": ["Perth Scorchers"],
  "lord-s": ["Middlesex", "London Spirit"], "the-oval": ["Surrey", "Oval Invincibles"],
  edgbaston: ["Warwickshire", "Birmingham Bears", "Birmingham Phoenix"],
  "old-trafford": ["Lancashire", "Manchester Originals"], headingley: ["Yorkshire", "Northern Superchargers"],
  "trent-bridge": ["Nottinghamshire", "Notts Outlaws", "Trent Rockets"], "rose-bowl": ["Hampshire", "Southern Brave"],
  wanderers: ["Lions", "Joburg Super Kings"], newlands: ["Western Province", "MI Cape Town"],
  "supersport-park": ["Titans", "Pretoria Capitals"], kingsmead: ["Dolphins", "Durban's Super Giants"],
  "st-georges-park": ["Warriors", "Sunrisers Eastern Cape"],
  "eden-park": ["Auckland"], "bay-oval": ["Northern Districts"],
  "wellington-regional-stadium": ["Wellington"], "hagley-oval": ["Canterbury"], "university-oval": ["Otago"],
  "sinhalese-sports-club": ["Sinhalese Sports Club"],
  "the-grange": ["Grange Cricket Club"], titwood: ["Clydesdale Cricket Club"],
  "gaddafi-stadium": ["Lahore Qalandars"], "rawalpindi-cricket-stadium": ["Rawalpindi", "Islamabad United"],
  "sher-e-bangla-stadium": ["Dhaka Division"], "sylhet-international-stadium": ["Sylhet Division", "Sylhet Strikers"],
  "dubai-international-stadium": ["Dubai Capitals"], "sharjah-cricket-stadium": ["Sharjah Warriorz"],
  "grand-prairie-stadium": ["Texas Super Kings"], "great-park-stadium": ["Los Angeles Knight Riders"], "harare-sports-club": ["Harare Sports Club", "Mashonaland Eagles"],
  "kensington-oval": ["Barbados", "Barbados Royals"], "providence-stadium": ["Guyana", "Guyana Amazon Warriors"],
  "brian-lara-cricket-academy": ["Trinidad and Tobago", "Trinbago Knight Riders"],
  "daren-sammy-cricket-ground": ["Saint Lucia", "Saint Lucia Kings"], "sir-vivian-richards-stadium": ["Antigua and Barbuda", "Antigua and Barbuda Falcons"],
  malahide: ["Malahide Cricket Club"], stormont: ["Civil Service North of Ireland Cricket Club"],
};

const nationalSides: Record<string, string> = {
  "Northern Ireland": "Ireland",
  Barbados: "West Indies",
  Guyana: "West Indies",
  "Trinidad and Tobago": "West Indies",
  "Saint Lucia": "West Indies",
  "Antigua and Barbuda": "West Indies",
};

const simulatedDomesticTeams = new Set(SMAT_TEAMS.map(team => team.name));
const simulatedNationalTeams = new Set(INTERNATIONAL_TEAMS.map(team => team.name));

export function stadiumHomeTeams(id: string) {
  const international = internationalMatchVenues.venue(id);
  const national = international && (nationalSides[international.country] ?? international.country);
  const inGame = new Set<string>();
  const other = new Set<string>();
  for (const team of residentTeams[id] ?? []) {
    (simulatedDomesticTeams.has(team) ? inGame : other).add(team);
  }
  if (national) (simulatedNationalTeams.has(national) ? inGame : other).add(national);
  return { inGame: Array.from(inGame), other: Array.from(other).filter(team => !inGame.has(team)) };
}

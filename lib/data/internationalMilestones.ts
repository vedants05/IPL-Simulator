import { worldCupHosts } from "./internationalVenues";

export interface InternationalMilestone {
  name: string;
  startsOn: string;
  endsOn?: string;
  hosts: readonly string[];
  window: string;
  format: "ODI" | "Test" | "T20";
  countries?: readonly string[];
  projected?: boolean;
}

const published: readonly InternationalMilestone[] = [
  { name: "Border–Gavaskar Trophy", startsOn: "2027-01-21", endsOn: "2027-03-03", hosts: ["India"], window: "21 January–3 March 2027", format: "Test", countries: ["Australia", "India"] },
  { name: "World Test Championship final", startsOn: "2027-06-09", hosts: ["England"], window: "9–13 June 2027", format: "Test" },
  { name: "Ashes", startsOn: "2027-06-18", hosts: ["England"], endsOn: "2027-08-02", window: "18 June–2 August 2027", format: "Test", countries: ["Australia", "England"] },
  { name: "ODI World Cup", startsOn: "2027-10-02", hosts: ["South Africa", "Zimbabwe", "Namibia"], window: "October–November 2027", format: "ODI" },
  { name: "T20 World Cup", startsOn: "2028-10-12", endsOn: "2028-11-12", hosts: ["Australia", "New Zealand"], window: "12 October–12 November 2028", format: "T20" },
  { name: "World Test Championship final", startsOn: "2029-06-08", hosts: ["England"], window: "8–12 June 2029", format: "Test" },
  { name: "Champions Trophy", startsOn: "2029-10-09", hosts: ["India"], window: "9–28 October 2029", format: "ODI" },
  { name: "T20 World Cup", startsOn: "2030-07-04", endsOn: "2030-08-04", hosts: ["England", "Ireland", "Scotland"], window: "4 July–4 August 2030", format: "T20" },
  { name: "World Test Championship final", startsOn: "2031-06-12", hosts: ["England"], window: "12–16 June 2031", format: "Test" },
  { name: "ODI World Cup", startsOn: "2031-10-09", hosts: ["India", "Bangladesh"], window: "October–November 2031", format: "ODI" },
  { name: "T20 World Cup", startsOn: "2032-10-14", endsOn: "2032-11-14", hosts: [], window: "14 October–14 November 2032", format: "T20" },
  { name: "World Test Championship final", startsOn: "2033-06-09", hosts: [], window: "9–13 June 2033", format: "Test" },
  { name: "Champions Trophy", startsOn: "2033-10-02", hosts: [], window: "2–23 October 2033", format: "ODI" },
  { name: "T20 World Cup", startsOn: "2034-07-06", endsOn: "2034-08-06", hosts: [], window: "6 July–6 August 2034", format: "T20" },
  { name: "World Test Championship final", startsOn: "2035-06-07", hosts: [], window: "7–11 June 2035", format: "Test" },
  { name: "ODI World Cup", startsOn: "2035-10-02", hosts: [], window: "October–November 2035", format: "ODI" },
];

const T20_HOST_NAMES: Record<string, string> = {
  IND: "India", SL: "Sri Lanka", AUS: "Australia", NZ: "New Zealand",
  ENG: "England", SA: "South Africa", WI: "West Indies",
  IRE: "Ireland", SCO: "Scotland", ZIM: "Zimbabwe", USA: "United States",
  BAN: "Bangladesh", PAK: "Pakistan", UAE: "United Arab Emirates",
};

const TEST_FINAL_HOSTS = [["England"], ["Australia"], ["South Africa"], ["New Zealand"], ["India"]];
const ODI_WORLD_CUP_HOSTS = [["Australia", "New Zealand"], ["England", "Ireland", "Scotland"], ["South Africa", "Zimbabwe", "Namibia"], ["India", "Bangladesh"]];
const CHAMPIONS_TROPHY_HOSTS = [["Sri Lanka"], ["South Africa"], ["United Arab Emirates"], ["England"], ["Pakistan"], ["India"]];

function plannedHosts(event: InternationalMilestone, year: number): readonly string[] {
  switch (event.name) {
    case "T20 World Cup":
      return worldCupHosts(year).map(country => T20_HOST_NAMES[country] ?? country);
    case "World Test Championship final":
      return TEST_FINAL_HOSTS[((year - 2033) / 2) % TEST_FINAL_HOSTS.length];
    case "ODI World Cup":
      return ODI_WORLD_CUP_HOSTS[((year - 2035) / 4) % ODI_WORLD_CUP_HOSTS.length];
    case "Champions Trophy":
      return CHAMPIONS_TROPHY_HOSTS[((year - 2033) / 4) % CHAMPIONS_TROPHY_HOSTS.length];
    default:
      return event.hosts;
  }
}

export function internationalMilestonesForSeason(season: number): InternationalMilestone[] {
  const events = published.filter(event => event.startsOn.startsWith(String(season)));
  if (season > 2027 && season % 2 === 1) {
    const inEngland = (season - 2027) % 4 === 0;
    events.push({
      name: "Ashes", format: "Test", countries: ["Australia", "England"], projected: true,
      hosts: [inEngland ? "England" : "Australia"],
      startsOn: inEngland ? `${season}-06-01` : `${season}-11-01`,
      endsOn: inEngland ? `${season}-08-31` : `${season + 1}-01-31`,
      window: inEngland ? `June–August ${season}` : `November ${season}–January ${season + 1}`,
    });
  }
  if (season === 2029) events.push({
    name: "England v India Test series", startsOn: "2029-06-01", endsOn: "2029-08-31",
    hosts: ["England"], countries: ["England", "India"], window: "June–August 2029", format: "Test", projected: true,
  });
  if (season >= 2028 && season % 4 === 0) events.push({
    name: "Border–Gavaskar Trophy", startsOn: `${season}-11-01`, endsOn: `${season + 1}-01-31`,
    hosts: ["Australia"], window: `November ${season}–January ${season + 1}`, format: "Test",
    countries: ["Australia", "India"], projected: true,
  });
  if (season > 2035 && season % 2 === 1) {
    events.push({ name: "World Test Championship final", startsOn: `${season}-06-10`, window: `June ${season}`, format: "Test", hosts: [], projected: true });
    events.push({ name: season % 4 === 3 ? "ODI World Cup" : "Champions Trophy", startsOn: `${season}-10-01`, window: `October ${season}`, format: "ODI", hosts: [], projected: true });
  }
  if (season >= 2036 && season % 2 === 0) {
    const month = season % 4 === 0 ? "10" : "07";
    const window = month === "10" ? "October–November" : "July–August";
    events.push({
      name: "T20 World Cup", startsOn: `${season}-${month}-01`, endsOn: `${season}-${month === "10" ? "11-30" : "08-31"}`,
      window: `${window} ${season}`, format: "T20", hosts: [], projected: true,
    });
  }
  return events
    .map(event => event.hosts.length ? event : { ...event, hosts: plannedHosts(event, season), projected: true })
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}

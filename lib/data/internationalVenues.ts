import { assignMatchVenue, indexMatchVenues, makeMatchVenues, matchVenueName, sharedIplVenues, type MatchVenueAssignment } from "./matchVenues";

const indiaRotation = [
  "narendra-modi-stadium", "wankhede-stadium", "eden-gardens", "m-chinnaswamy-stadium",
  "ma-chidambaram-stadium", "arun-jaitley-stadium", "rajiv-gandhi-international-stadium",
];
const intlVenues = {
  IND: indiaRotation.map(id => sharedIplVenues.find(venue => venue.id === id)!),
  AUS: makeMatchVenues("Australia", [
    ["mcg", "Melbourne Cricket Ground", "Melbourne", ["B", "P", "F"], 76, 74],
    ["scg", "Sydney Cricket Ground", "Sydney", ["B", "T", "F"], 70, 68],
    ["adelaide-oval", "Adelaide Oval", "Adelaide", ["F", "B", "S"], 76, 62],
    ["gabba", "The Gabba", "Brisbane", ["P", "S", "B"], 74, 68],
    ["perth-stadium", "Perth Stadium", "Perth", ["P", "B"], 75, 70, ["Optus Stadium"]],
  ]),
  ENG: makeMatchVenues("England", [
    ["lord-s", "Lord’s", "London", ["B", "S", "F"], 69, 65, ["Lord's"]],
    ["the-oval", "The Oval", "London", ["F", "B", "T"], 72, 68, ["Kia Oval"]],
    ["edgbaston", "Edgbaston", "Birmingham", ["B", "F", "S"], 69, 65],
    ["old-trafford", "Old Trafford", "Manchester", ["B", "T", "S"], 73, 69, ["Emirates Old Trafford"]],
    ["headingley", "Headingley", "Leeds", ["S", "B"], 68, 64],
    ["trent-bridge", "Trent Bridge", "Nottingham", ["F", "S", "B"], 67, 63],
    ["rose-bowl", "Rose Bowl", "Southampton", ["B", "S"], 73, 70, ["Ageas Bowl", "Utilita Bowl"]],
  ]),
  SA: makeMatchVenues("South Africa", [
    ["wanderers", "Wanderers Stadium", "Johannesburg", ["P", "F", "B"], 69, 66],
    ["newlands", "Newlands", "Cape Town", ["B", "S", "T"], 71, 67],
    ["supersport-park", "SuperSport Park", "Centurion", ["P", "F"], 70, 65],
    ["kingsmead", "Kingsmead", "Durban", ["S", "B"], 70, 67],
    ["st-georges-park", "St George’s Park", "Gqeberha", ["B", "L"], 71, 67, ["St George's Park"]],
  ]),
  NZ: makeMatchVenues("New Zealand", [
    ["eden-park", "Eden Park", "Auckland", ["F", "B"], 60, 68],
    ["bay-oval", "Bay Oval", "Mount Maunganui", ["B", "F"], 69, 66],
    ["wellington-regional-stadium", "Wellington Regional Stadium", "Wellington", ["B", "S"], 68, 66, ["Sky Stadium", "Hnry Stadium"]],
    ["hagley-oval", "Hagley Oval", "Christchurch", ["S", "B"], 73, 70],
    ["university-oval", "University Oval", "Dunedin", ["S", "B"], 68, 65, ["University of Otago Oval"]],
  ]),
  SL: makeMatchVenues("Sri Lanka", [
    ["r-premadasa-stadium", "R. Premadasa Stadium", "Colombo", ["T", "B", "L"], 73, 69],
    ["pallekele-international-stadium", "Pallekele International Cricket Stadium", "Pallekele, Kandy District", ["B", "F", "S"], 73, 67, ["Pallekele International Stadium, Kandy"]],
    ["rangiri-dambulla-stadium", "Rangiri Dambulla International Stadium", "Dambulla", ["B", "T"], 74, 70],
    ["sinhalese-sports-club", "Sinhalese Sports Club Ground", "Colombo", ["B", "T"], 70, 66, ["SSC Ground"]],
    ["mahinda-rajapaksa-stadium", "Mahinda Rajapaksa International Stadium", "Sooriyawewa, Hambantota District", ["B", "F"], 76, 73, ["Mahinda Rajapaksa International Stadium, Hambantota"]],
  ]),
  SCO: makeMatchVenues("Scotland", [
    ["the-grange", "The Grange", "Edinburgh", ["S", "B"], 66, 63],
    ["titwood", "Titwood", "Glasgow", ["B", "S"], 66, 64],
  ]),
  PAK: makeMatchVenues("Pakistan", [
    ["gaddafi-stadium", "Gaddafi Stadium", "Lahore", ["F", "B", "T"], 71, 67],
    ["rawalpindi-cricket-stadium", "Rawalpindi Cricket Stadium", "Rawalpindi", ["F", "B"], 68, 64],
  ]),
  BAN: makeMatchVenues("Bangladesh", [
    ["sher-e-bangla-stadium", "Sher-e-Bangla National Cricket Stadium", "Mirpur, Dhaka", ["T", "L", "B"], 69, 65],
    ["sylhet-international-stadium", "Sylhet International Cricket Stadium", "Sylhet", ["B", "T"], 72, 67],
  ]),
  UAE: makeMatchVenues("United Arab Emirates", [
    ["dubai-international-stadium", "Dubai International Stadium", "Dubai", ["B", "F", "L"], 73, 68],
    ["sharjah-cricket-stadium", "Sharjah Cricket Stadium", "Sharjah", ["L", "F"], 66, 62],
  ]),
  USA: makeMatchVenues("United States", [
    ["grand-prairie-stadium", "Grand Prairie Cricket Stadium", "Grand Prairie, Texas", ["B", "F"], 68, 64],
    ["great-park-stadium", "Great Park Cricket Stadium", "Irvine, California", ["B", "F"], 68, 64],
  ]),
  ZIM: makeMatchVenues("Zimbabwe", [
    ["harare-sports-club", "Harare Sports Club", "Harare", ["B", "S"], 70, 67],
  ]),
  WI: [
    ...makeMatchVenues("Barbados", [["kensington-oval", "Kensington Oval", "Bridgetown", ["B", "P", "T"], 71, 68]]),
    ...makeMatchVenues("Guyana", [["providence-stadium", "Providence Stadium", "Providence", ["L", "T", "B"], 70, 68, ["Providence Stadium, Guyana", "Guyana National Stadium"]]]),
    ...makeMatchVenues("Trinidad and Tobago", [["brian-lara-cricket-academy", "Brian Lara Cricket Academy", "Tarouba", ["B", "L"], 72, 68, ["Brian Lara Cricket Academy, Trinidad"]]]),
    ...makeMatchVenues("Saint Lucia", [["daren-sammy-cricket-ground", "Daren Sammy Cricket Ground", "Gros Islet", ["F", "B"], 70, 65, ["Daren Sammy Cricket Ground, Saint Lucia"]]]),
    ...makeMatchVenues("Antigua and Barbuda", [["sir-vivian-richards-stadium", "Sir Vivian Richards Stadium", "North Sound", ["B", "L"], 73, 70, ["Sir Vivian Richards Stadium, Antigua"]]]),
  ],
  IRE: [
    ...makeMatchVenues("Ireland", [["malahide", "Malahide Cricket Ground", "Malahide, County Dublin", ["S", "B"], 67, 64, ["The Village"]]]),
    ...makeMatchVenues("Northern Ireland", [["stormont", "Stormont", "Belfast", ["B", "S"], 68, 65, ["Civil Service Cricket Ground"]]]),
  ],
};

const rotations: Readonly<Record<string, typeof intlVenues.IND>> = intlVenues;
const featuredVenueIds = new Set([
  "narendra-modi-stadium", "wankhede-stadium", "eden-gardens", "mcg", "scg", "adelaide-oval",
  "lord-s", "the-oval", "edgbaston", "wanderers", "newlands", "eden-park", "hagley-oval",
  "kensington-oval", "providence-stadium", "brian-lara-cricket-academy",
  "r-premadasa-stadium", "pallekele-international-stadium",
]);
const venues = Object.values(intlVenues).flat();
export const internationalMatchVenues = indexMatchVenues(venues);

const canonicalName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const venueByName = new Map(venues.flatMap(venue =>
  [venue.name, matchVenueName(venue), ...venue.aliases, ...venue.aliases.map(alias => `${alias}, ${venue.location}`)]
    .map(name => [canonicalName(name), venue] as const),
));

export function savedInternationalVenue(name: string) {
  return venueByName.get(canonicalName(name));
}

// Published editions and future simulated editions share the same host pool as the Events page.
const worldCupRotation = [
  ["IND", "SL"], ["AUS", "NZ"], ["ENG", "IRE", "SCO"], ["SA", "ZIM"], ["WI", "USA"],
  ["IND", "BAN"], ["AUS", "NZ"], ["ENG", "IRE", "SCO"], ["PAK", "UAE"],
];
const worldCupPools = worldCupRotation.map(hosts => {
  const grounds = hosts.flatMap(host => rotations[host]);
  const featured = grounds.filter(venue => featuredVenueIds.has(venue.id));
  return { grounds, featured: featured.length ? featured : grounds };
});
const editionIndex = (season: number) => Math.max(0, Math.floor((season - 2026) / 2)) % worldCupRotation.length;

export function worldCupHosts(season: number): string[] {
  return worldCupRotation[editionIndex(season)];
}

type InternationalVenueAssignment = MatchVenueAssignment & { venue: string };

export function bilateralVenue(hostCountry: string, matchNumber: number, seriesSeed: number): InternationalVenueAssignment {
  const grounds = rotations[hostCountry];
  if (!grounds?.length) return { venue: `${hostCountry} National Cricket Ground` };
  const venue = grounds[(matchNumber - 1 + seriesSeed) % grounds.length];
  return { venue: matchVenueName(venue), ...assignMatchVenue(venue, seriesSeed + matchNumber) };
}

export function worldCupVenue(season: number, fixtureIndex: number, stage?: "semi-final" | "final"): InternationalVenueAssignment {
  const { grounds, featured } = worldCupPools[editionIndex(season)];
  const pool = stage ? featured : grounds;
  // Reserve the lead ground for the final, with the preceding knockout fixtures rotating.
  const venue = pool[(fixtureIndex + (stage === "semi-final" ? 1 : 0)) % pool.length];
  return { venue: matchVenueName(venue), ...assignMatchVenue(venue, Math.floor(season / 2) + fixtureIndex) };
}

import { assignMatchVenue, indexMatchVenues, makeMatchVenues, sharedIplVenues } from "./matchVenues";

const domesticVenues = makeMatchVenues("India", [
  ["holkar-stadium", "Holkar Stadium", "Indore, Madhya Pradesh", ["F", "B"], 66, 62],
  ["emerald-high-school-ground", "Emerald High School Ground", "Indore, Madhya Pradesh", ["B", "F"], 67, 64],
  ["niranjan-shah-stadium", "Niranjan Shah Stadium", "Rajkot, Gujarat", ["F", "B"], 72, 67, ["Saurashtra Cricket Association Stadium"]],
  ["aca-vdca-visakhapatnam", "Dr. Y. S. Rajasekhara Reddy ACA–VDCA Cricket Stadium", "Visakhapatnam, Andhra Pradesh", ["B", "T"], 70, 66],
  ["mca-stadium-gahunje", "Maharashtra Cricket Association Stadium", "Gahunje, Pune district, Maharashtra", ["B", "F", "S"], 73, 69],
  ["dy-patil-academy-ambi", "D. Y. Patil Academy", "Ambi, Pune district, Maharashtra", ["B", "S"], 68, 65],
  ["motera-ground-b", "Narendra Modi Stadium Ground B", "Motera, Ahmedabad, Gujarat", ["B", "F"], 67, 64, ["Sardar Patel Stadium B Ground"]],
  ["gymkhana-ground-secunderabad", "Gymkhana Ground", "Secunderabad, Telangana", ["B", "F"], 67, 63, ["Gymkhana Ground, Hyderabad"]],
  ["nagaland-cricket-stadium", "Nagaland Cricket Stadium", "Sovima, Nagaland", ["B", "S"], 69, 65],
  ["sovima-cricket-ground", "Sovima Cricket Ground", "Sovima, Nagaland", ["B", "L"], 66, 63],
  ["vca-jamtha", "Vidarbha Cricket Association Stadium", "Jamtha, Nagpur, Maharashtra", ["B", "T", "F"], 75, 70],
  ["vca-civil-lines", "VCA Ground", "Civil Lines, Nagpur, Maharashtra", ["B", "L"], 69, 65],
  ["jsca-international-stadium", "JSCA International Stadium Complex", "Ranchi, Jharkhand", ["T", "B"], 72, 69],
  ["jsca-oval-ground", "JSCA Oval Ground", "Ranchi, Jharkhand", ["B", "T"], 68, 64],
  ["abhimanyu-cricket-academy", "Abhimanyu Cricket Academy", "Dehradun, Uttarakhand", ["S", "B"], 68, 64],
  ["maharana-pratap-college-ground", "Maharana Pratap Sports College Ground", "Dehradun, Uttarakhand", ["B", "S"], 67, 64],
  ["ekana-ground-b", "Ekana Cricket Stadium Ground B", "Lucknow, Uttar Pradesh", ["B", "L"], 68, 65],
  ["jadavpur-second-campus", "Jadavpur University Second Campus Ground", "Salt Lake, Kolkata, West Bengal", ["B", "T"], 66, 63],
  ["is-bindra-stadium", "PCA I. S. Bindra Stadium", "Mohali, Punjab", ["S", "B"], 72, 67],
  ["niranjan-shah-ground-c", "Niranjan Shah Stadium Ground C", "Rajkot, Gujarat", ["B", "F"], 68, 64, ["Saurashtra Cricket Association Stadium Ground C"]],
  ["pvg-raju-aca-complex", "Dr. P. V. G. Raju ACA Sports Complex", "Vizianagaram, Andhra Pradesh", ["B", "T"], 69, 66],
  ["sharad-pawar-academy-bkc", "Sharad Pawar Cricket Academy Ground", "Bandra Kurla Complex, Mumbai, Maharashtra", ["B", "S"], 66, 63],
  ["ksca-alur", "KSCA Cricket Ground", "Alur, Karnataka", ["B", "P"], 68, 64],
  ["daly-college-ground", "Daly College Ground", "Indore, Madhya Pradesh", ["F", "B"], 66, 62],
]);

export const smatMatchVenues = indexMatchVenues([...domesticVenues, ...sharedIplVenues]);

const indore = ["holkar-stadium", "emerald-high-school-ground"];
const dehradun = ["abhimanyu-cricket-academy", "maharana-pratap-college-ground"];
const sovima = ["nagaland-cricket-stadium", "sovima-cricket-ground"];
const rajkot = ["niranjan-shah-stadium", "niranjan-shah-ground-c"];
const bengaluru = ["m-chinnaswamy-stadium", "ksca-alur"];
const mohali = ["is-bindra-stadium", "maharaja-yadavindra-singh-stadium"];
const eliteHubs = [
  indore, rajkot, ["aca-vdca-visakhapatnam", "pvg-raju-aca-complex"],
  ["narendra-modi-stadium", "motera-ground-b"],
  ["rajiv-gandhi-international-stadium", "gymkhana-ground-secunderabad"],
  ["ekana-cricket-stadium", "ekana-ground-b"], ["eden-gardens", "jadavpur-second-campus"],
  ["wankhede-stadium", "sharad-pawar-academy-bkc"], mohali,
  ["jsca-international-stadium", "jsca-oval-ground"], dehradun, bengaluru,
  ["ma-chidambaram-stadium"], ["arun-jaitley-stadium"], ["sawai-mansingh-stadium"],
];
const superLeagueHubs = [
  ["mca-stadium-gahunje", "dy-patil-academy-ambi"], ["vca-jamtha", "vca-civil-lines"],
];
const plateHubs = [sovima, dehradun, sovima, rajkot];
// Compute the four-hub rotation once per repeating schedule.
const eliteRotations = Array.from({ length: eliteHubs.length * plateHubs.length }, (_, year) => {
  const start = year * 4 % eliteHubs.length;
  const plate = plateHubs[year % plateHubs.length];
  return [...eliteHubs.slice(start), ...eliteHubs.slice(0, start)].filter(hub => hub !== plate).slice(0, 4);
});

export function smatFixtureVenue(season: number, fixtureId: string) {
  const [stage, group, roundKey, gameKey] = fixtureId.split("-");
  const game = Number(gameKey ?? 0);
  const round = Number(roundKey ?? 0);
  const year = Math.max(0, season - 2027);

  const plateHub = plateHubs[year % plateHubs.length];
  const superHub = superLeagueHubs[year % superLeagueHubs.length];

  let venueId: string;
  let dayOffset = 0;
  let pitchRotation = year;
  if (stage === "elite" && group === "final") {
    venueId = year % 6 === 2 ? bengaluru[0] : year % 6 === 5 ? mohali[0] : superHub[0];
  } else if (stage === "plate" && group === "final") {
    venueId = plateHub[0];
  } else if (stage === "plate") {
    const plateGame = Number(roundKey);
    venueId = plateHub[(plateGame + year) % plateHub.length];
    pitchRotation += Number(group) * 2 + Math.floor(plateGame / 2);
  } else if (stage === "super") {
    venueId = superHub[Number(group)];
    pitchRotation += round * 2 + game;
  } else {
    const hub = eliteRotations[year % eliteRotations.length][group.charCodeAt(0) - 65];
    if (!hub) return undefined;
    const companion = hub === indore && year % 2 ? "daly-college-ground" : hub[1];
    venueId = game % 2 === 1 && companion ? companion : hub[0];
    if (!companion) dayOffset = Math.floor(game / 2);
    pitchRotation += round * 2 + Math.floor(game / 2);
  }

  const venue = smatMatchVenues.venue(venueId);
  return venue ? { ...assignMatchVenue(venue, pitchRotation), dayOffset } : undefined;
}

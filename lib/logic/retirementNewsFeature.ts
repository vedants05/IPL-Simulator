import type { Player, Team } from "../types";
import { normalizeClubFigureName } from "../data/clubFigures";
import { OTHER_LEAGUE_RECORDS, type OtherLeagueRecord } from "../data/leagueRecords";

const recordCopy: Record<string, (record: OtherLeagueRecord) => string> = {
  "batting-season": record => `At the time of his retirement, the IPL benchmark for runs in a season was ${record.value}.`,
  "bowling-season": record => `At the time of his retirement, ${record.value} wickets remained the IPL benchmark for a single season.`,
  "individual-score": record => `His ${record.value} still stood as the IPL's highest individual score when he retired.`,
  "bowling-figures": record => `His figures of ${record.value} still stood as the IPL's best when he retired.`,
  partnership: record => `He also had a share in the league's highest partnership at the time of his retirement, a stand of ${record.value} runs.`,
};

function championshipYears(years: readonly number[], season: number): number[] {
  return Array.from(new Set(years.filter(year => year <= season))).sort((a, b) => a - b);
}

export function buildRetirementFeature(input: {
  player: Player;
  honours?: Pick<Player, "iplTitleSeasons" | "iplRunnerUpSeasons" | "iplOrangeCapSeasons" | "iplPurpleCapSeasons" | "iplMvpSeasons">;
  titlePeers?: readonly Pick<Player, "name" | "iplTitleSeasons">[];
  season: number;
  seasons: number;
  brand?: string;
  teams: Record<string, Team>;
  archives: readonly { season: number; leagueRecords?: OtherLeagueRecord[] }[];
}): string {
  const { player, honours = player, seasons, brand, teams, season, archives } = input;
  const name = normalizeClubFigureName(player.name);
  const titles = championshipYears(honours.iplTitleSeasons ?? [], season);
  const runnerUp = championshipYears(honours.iplRunnerUpSeasons ?? [], season).filter(year => !titles.includes(year));
  const records = new Map(OTHER_LEAGUE_RECORDS.map(record => [record.id, record]));
  archives.filter(archive => archive.season <= season).slice().sort((a, b) => a.season - b.season)
    .forEach(archive => archive.leagueRecords?.forEach(record => records.set(record.id, record)));
  const held = Array.from(records.values()).filter(record => recordCopy[record.id]
    && (record.playerNames ?? [record.holder]).some(holder => normalizeClubFigureName(holder) === name));
  const benchmarks = held.map(record => recordCopy[record.id](record));

  const stats = player.iplStats;
  const totals = [
    stats?.runs ? `${stats.runs.toLocaleString("en-GB")} runs` : "",
    stats?.wickets ? `${stats.wickets.toLocaleString("en-GB")} wickets` : "",
  ].filter(Boolean).join(" and ");
  const record = `${player.name} has retired from the IPL${stats?.matches ? ` after ${stats.matches} appearances` : ""}${seasons > 1 ? ` across ${seasons} seasons` : ""}.`;
  const contribution = totals ? `His IPL record stands at ${totals}.` : "";
  const history = (player.iplHistory ?? []).filter(row => row.teamId !== "UNSOLD" && Number(row.season) <= season);
  const clubs = new Map<string, number>();
  history.forEach(row => clubs.set(row.teamId, (clubs.get(row.teamId) ?? 0) + 1));
  const mainClub = Array.from(clubs.entries()).sort((a, b) => b[1] - a[1])[0];
  const club = mainClub && mainClub[1] >= 3
    ? `${teams[mainClub[0]]?.name ?? mainClub[0]} accounted for ${mainClub[1]} of his recorded seasons, ${clubs.size === 1 ? "the only IPL club in his career record" : "his longest association in the league"}.` : "";
  const bowling = player.role === "Pace Bowler" || player.role === "Spin Bowler";
  const best = history.filter(row => (row.seasonStats?.[bowling ? "wickets" : "runs"] ?? 0) > 0)
    .sort((a, b) => (b.seasonStats?.[bowling ? "wickets" : "runs"] ?? 0) - (a.seasonStats?.[bowling ? "wickets" : "runs"] ?? 0))[0];
  const peak = best
    ? `His best season by ${bowling ? "wickets" : "runs"} in the available season logs came in ${best.season}, when he ${bowling ? `took ${best.seasonStats!.wickets} wickets` : `scored ${best.seasonStats!.runs} runs`} for ${teams[best.teamId]?.name ?? best.teamId}.`
    : "";
  const accolades = [
    ["the Orange Cap", honours.iplOrangeCapSeasons],
    ["the Purple Cap", honours.iplPurpleCapSeasons], ["the MVP award", honours.iplMvpSeasons],
  ] as const;
  const awards = accolades.flatMap(([label, years]) => {
    const eligibleYears = Array.from(new Set(years ?? [])).filter(year => year <= season).sort((a, b) => a - b);
    return eligibleYears.length ? [`He won ${label} in ${new Intl.ListFormat("en-GB").format(eligibleYears.map(String))}.`] : [];
  }).join(" ");
  const legacy = benchmarks.join(" ");
  const titleCounts = (input.titlePeers ?? []).filter(peer => normalizeClubFigureName(peer.name) !== name)
    .map(peer => championshipYears(peer.iplTitleSeasons ?? [], season).length);
  const nearest = titleCounts.reduce((most, count) => Math.max(most, count), 0);
  const distinction = titles.length >= 3 && nearest > 0 && titles.length >= nearest
    ? titles.length === nearest ? "That ties the highest title tally in the league's player records." : "That is the highest title tally in the league's player records."
    : "";
  const finals = runnerUp.length
    ? `His career record also shows ${runnerUp.length} ${runnerUp.length === 1 ? "runner-up finish" : "runner-up finishes"}.`
    : titles.length >= 3 && honours.iplRunnerUpSeasons !== undefined ? "His honours list includes no runner-up finishes." : "";
  const finalsContext = [
    titles.length ? `He won ${titles.length} IPL ${titles.length === 1 ? "title" : "titles"}, in ${new Intl.ListFormat("en-GB").format(titles.map(String))}.` : "",
    distinction, finals,
  ].filter(Boolean).join(" ");
  const career = [club, peak].filter(Boolean).join(" ");
  const honoursParagraph = [finalsContext, awards].filter(Boolean).join(" ");
  const lead = [record, contribution].filter(Boolean).join(" ");
  const paragraphs = brand === "newsletter" && legacy ? [legacy, lead, honoursParagraph, career]
    : brand === "cricbuzz" ? [lead, honoursParagraph, career, legacy] : [lead, legacy, career, honoursParagraph];
  return paragraphs.filter(Boolean).join("\n\n");
}

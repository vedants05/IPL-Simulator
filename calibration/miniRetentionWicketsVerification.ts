import assert from 'node:assert/strict';
import { reviewAIMiniAuctionRetentions } from '../lib/logic/miniAuctionRetention';
import type { Player, Team } from '../lib/types';

const makePlayer = (id: string, wickets: number): Player => ({
  id, name: id, currentTeamId: 'TST', role: 'Pace Bowler', bowlingStyle: 'Pacer', nationality: 'Indian', age: 29,
  currentBatting: 30, currentBowling: 82, potentialBatting: 30, potentialBowling: 84, reputation: 5, basePrice: 50,
  iplHistory: [{ teamId: 'TST', season: '2028', price: 50, seasonStats: { matches: 14, wickets, runs: 10, balls: 10, oversBowled: 50, runsConceded: 500 } }],
} as unknown as Player);
const candidates = [makePlayer('twelve-wickets', 12), makePlayer('five-wickets', 5), ...Array.from({ length: 4 }, (_, i) => makePlayer(`cover-${i}`, 15))];
const players = Object.fromEntries(candidates.map(player => [player.id, player]));
const team = { id: 'TST', name: 'Test', squad: candidates.map(player => player.id), retainedPlayers: [], maxSquadSize: 25, overseasPlayersMax: 8 } as unknown as Team;
const result = reviewAIMiniAuctionRetentions(team, players, 2029);
assert.ok(result.keptIds.includes('twelve-wickets'), '12 wickets in 14 matches must not be treated as a severe failure due to economy alone');
assert.match(result.releases['five-wickets'] ?? '', /Severely underperformed/, 'a poor wicket return with high economy remains eligible for release');

const prospect = makePlayer('young-batter', 0);
Object.assign(prospect, {
  age: 23, role: 'Batsman', currentBatting: 81, currentBowling: 30,
  potentialBatting: 89, potentialBowling: 30, hasBattedAt3: true,
  careerState: { ratingHistory: [
    { season: 2026, batting: 80, bowling: 30 },
    { season: 2028, batting: 81, bowling: 30 },
  ] },
});
const battingCover = Array.from({ length: 8 }, (_, i) => ({
  ...prospect, id: `batter-${i}`, age: 28, currentBatting: 85,
}));
const reviewProspect = (latest: { matches: number; runs: number; balls: number }, earlier?: typeof latest) => {
  const candidate = {
    ...prospect,
    iplHistory: [
      { teamId: 'TST', season: '2028', price: 50, seasonStats: latest },
      ...(earlier ? [{ teamId: 'TST', season: '2027', price: 50, seasonStats: earlier }] : []),
    ] as Player['iplHistory'],
  };
  const batters = [candidate, ...battingCover];
  return reviewAIMiniAuctionRetentions(
    { ...team, squad: batters.map(player => player.id) },
    Object.fromEntries(batters.map(player => [player.id, player])),
    2029,
  );
};
const goodSeason = { matches: 10, runs: 290, balls: 190 };
const poorSeason = { matches: 10, runs: 65, balls: 80 };
const shortSeason = { matches: 4, runs: 25, balls: 30 };
assert.ok(reviewProspect(goodSeason, poorSeason).keptIds.includes(prospect.id), 'flat ratings cannot override a productive season');
assert.ok(reviewProspect(shortSeason, poorSeason).keptIds.includes(prospect.id), 'limited opportunities are insufficient evidence');
assert.ok(reviewProspect(poorSeason).keptIds.includes(prospect.id), 'one poor season is insufficient for a strong prospect');
assert.match(reviewProspect(poorSeason, poorSeason).releases[prospect.id] ?? '', /Struggled across two seasons/, 'a strong prospect can still be released after sustained poor play');
const slowSeason = { matches: 15, runs: 201, balls: 210 };
assert.ok(reviewProspect(slowSeason, poorSeason).keptIds.includes(prospect.id), 'more than 200 runs rules out severe batting underperformance even at a low strike rate');
assert.match(reviewProspect({ ...slowSeason, runs: 200 }, poorSeason).releases[prospect.id] ?? '', /Struggled across two seasons/, 'exactly 200 runs can still be assessed for severe batting underperformance');
console.log('Mini-auction retention performance checks passed.');

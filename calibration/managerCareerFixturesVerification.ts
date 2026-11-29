import { strict as assert } from 'node:assert';
import { managerCareerFixtures } from '../lib/logic/managerCareerFixtures';

const league = { id: '1', teamA: 'KKR', teamB: 'MI', played: true, winner: 'KKR' };
const playoff = { ...league, id: '71', winner: 'MI' };
const archive = { season: 2027, fixtures: [playoff], timelineFixtures: [league, playoff] };
assert.deepEqual(managerCareerFixtures([archive], 2027, [league, playoff], 'KKR'), [playoff, league]);
assert.deepEqual(managerCareerFixtures([archive], 2028, [{ ...league, played: false }], 'KKR'), [playoff, league]);
const next = { ...league, winner: 'MI' };
assert.deepEqual(managerCareerFixtures([archive], 2028, [next], 'KKR'), [playoff, league, next]);
assert.deepEqual(managerCareerFixtures([{ season: 2027, fixtures: [playoff] }], 2028, [], 'KKR'), [playoff]);
assert.deepEqual(managerCareerFixtures([archive], 2028, [next], 'CSK'), []);
console.log('Verified career fixture totals across rollover, reused IDs, archive overlap and older saves.');

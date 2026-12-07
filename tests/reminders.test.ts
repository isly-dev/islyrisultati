import assert from 'node:assert/strict';
import { dueReminders, type RMatch } from '../lib/reminders';

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log('✓', name); };

const now = Date.parse('2026-12-12T12:00:00Z');
const h = (hours: number) => new Date(now + hours * 3600_000).toISOString();
const m = (id: number, md: number, inHours: number, status = 'TIMED'): RMatch => ({ id, matchday: md, kickoff: h(inHours), status });

test('avvisa chi ha pronostici mancanti nel turno che inizia entro 24 ore', () => {
  const due = dueReminders({
    now,
    matches: [m(1, 15, 8), m(2, 15, 30), m(3, 16, 200)],
    memberIds: ['a', 'b'],
    predictions: [{ user_id: 'a', match_id: 1 }, { user_id: 'a', match_id: 2 }, { user_id: 'b', match_id: 1 }],
    alreadySent: new Set(),
  });
  assert.deepEqual(due, [{ userId: 'b', matchday: 15, deadline: h(8), missing: [2] }]);
});

test('niente doppioni, niente turni lontani, partite rinviate ignorate', () => {
  const due = dueReminders({
    now,
    matches: [m(1, 15, 8), m(2, 15, 10, 'POSTPONED'), m(3, 16, 30)],
    memberIds: ['a', 'b'],
    predictions: [],
    alreadySent: new Set(['a:15']),
  });
  assert.deepEqual(due.map((d) => [d.userId, d.matchday, d.missing]), [['b', 15, [1]]]);
});

test('partite già iniziate non contano', () => {
  const due = dueReminders({ now, matches: [m(1, 15, -1), m(2, 15, 3)], memberIds: ['a'], predictions: [{ user_id: 'a', match_id: 2 }], alreadySent: new Set() });
  assert.equal(due.length, 0);
});

console.log(`\n${passed} test superati`);

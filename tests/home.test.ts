import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MatchLite } from '../lib/engine';
import { fold, nextUp } from '../lib/home';

const now = Date.parse('2026-12-17T20:00:00Z'), H = 3600_000;
const m = (id: number, h: number, status = 'TIMED', matchday = 1): MatchLite =>
  ({ id, matchday, kickoff: new Date(now + h * H).toISOString(), status, home_score: null, away_score: null });

test('in corso, poi la prima senza pronostico, poi la prossima', () => {
  const ms = [m(1, -30, 'FINISHED'), m(2, -1, 'IN_PLAY'), m(3, -0.5, 'IN_PLAY'), m(4, 2), m(5, 5), m(6, 100, 'TIMED', 2)];
  const live = nextUp(ms, new Set([3]), now);
  assert.deepEqual([live.kind, live.match!.id, live.more, live.left, live.at], ['live', 3, 1, 2, 0]); // prima quella pronosticata
  const rest = ms.slice(3), todo = nextUp(rest, new Set([4]), now);
  assert.deepEqual([todo.kind, todo.match!.id, todo.left], ['todo', 5, 1]);
  assert.equal(todo.at, nextUp(rest, new Set(), now).at); // salvando, la scheda non cambia posto
  assert.deepEqual([nextUp(rest, new Set([4, 5, 6]), now).kind, nextUp(rest, new Set([4, 5, 6]), now).left], ['next', 0]);
});
test('rinviate, finite e partite rimaste senza risultato non contano', () => {
  assert.equal(nextUp([m(1, -3.5), m(2, 3, 'POSTPONED'), m(3, -2, 'FINISHED')], new Set(), now).kind, 'none');
  assert.equal(nextUp([m(1, -0.1)], new Set(), now).kind, 'live'); // appena iniziata, prima del primo aggiornamento
});

test('tanti giochi: tre righe, gli altri si aprono, ma mai uno solo nascosto', () => {
  const n = (x: number) => Object.values(fold(Array.from({ length: x }))).map((l) => l.length);
  assert.deepEqual([0, 3, 4, 5].map(n), [[0, 0], [3, 0], [4, 0], [3, 2]]);
});

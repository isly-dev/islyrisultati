import assert from 'node:assert/strict';
import { onlyTeamsOf, weekLabel, weekOf } from '../lib/weeks';
import { computeGroup, matchdayStatus, type MatchLite } from '../lib/engine';

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log('✓', name); };

test('la settimana va da martedì a lunedì, ora italiana', () => {
  const tue = weekOf('2026-12-15T09:00:00Z'); // martedì
  assert.equal(weekOf('2026-12-17T20:00:00Z'), tue); // giovedì di Europa League
  assert.equal(weekOf('2026-12-20T19:45:00Z'), tue); // domenica di Serie A
  assert.equal(weekOf('2026-12-21T19:45:00Z'), tue); // lunedì sera
  assert.equal(weekOf('2026-12-21T23:30:00Z'), tue + 1); // a Roma è già martedì
  assert.equal(weekOf('2026-12-14T22:59:00Z'), tue - 1); // lunedì 23:59 a Roma
  assert.equal(weekOf('2026-07-06T21:59:00Z'), weekOf('2026-06-30T00:00:00Z')); // ora legale
});

test('etichette delle settimane', () => {
  assert.equal(weekLabel(weekOf('2026-12-17T20:00:00Z')), 'Settimana 15–21 dic');
  assert.equal(weekLabel(weekOf('2026-12-30T20:00:00Z')), 'Settimana 29 dic – 4 gen');
});

test('solo le partite delle squadre del campionato, per numero di squadra', () => {
  const m = (id: number, h: number | null, a: number | null) => ({ id, home_team_id: h, away_team_id: a });
  const ids = new Set([108, 10_000_110]); // Inter: football-data e ESPN
  assert.deepEqual(onlyTeamsOf([m(1, 108, 5), m(2, 7, 10_000_110), m(3, 7, 8), m(4, null, null)], ids).map((x) => x.id), [1, 2]);
});

test('una lega a settimane: coppe e campionato nello stesso turno, un Jolly a settimana', () => {
  const k = ['2026-12-16T20:00:00Z', '2026-12-17T20:00:00Z', '2026-12-20T14:00:00Z'];
  const ms: MatchLite[] = k.map((kickoff, i) => ({ id: i + 1, matchday: weekOf(kickoff), kickoff, status: 'FINISHED', home_score: 1, away_score: 0 }));
  const w = ms[0].matchday;
  assert.ok(ms.every((m) => m.matchday === w));
  assert.equal(matchdayStatus(ms, w), 'done');
  const g = computeGroup({
    memberIds: ['a'], matches: ms,
    predictions: [{ user_id: 'a', match_id: 1, home: 1, away: 0, is_joker: true }, { user_id: 'a', match_id: 3, home: 2, away: 1, is_joker: false }],
    rules: {},
  });
  assert.equal(g.stats.get('a')!.byMatchday[w], 4 * 2 + 3); // esatto col Jolly + differenza
});

console.log(`\n${passed} test superati`);

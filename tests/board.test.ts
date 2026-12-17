import assert from 'node:assert/strict';
import { test } from 'node:test';
import { autoFocus, board, headline, laterMinute, matchStamp, matchState, startMatch, strip, tally, type BoardMatch, type Cells } from '../lib/board';
import { translator } from '../lib/i18n';

const t = translator('it');

const m = (id: number, state: BoardMatch['state'], h = 15): BoardMatch => ({ id, home: 'A', away: 'B', tla: 'A B', state, hs: 1, as: 0, label: '', kickoff: `2026-12-19T${h}:00:00Z` });
const c = (pts: number, kind: any = pts ? 'tendency' : 'miss') => ({ text: '1–0', pts, kind, joker: false });
const players = [{ id: 'a', name: 'Anna', round: 5, total: 50 }, { id: 'b', name: 'Bruno', round: 8, total: 40 }, { id: 'c', name: 'Carla', round: 6, total: 60 }];
const cells: Cells = { 1: { a: c(0), b: c(4, 'exact'), c: c(0) } };

test('in evidenza e striscia: prima chi gioca, le future restano fuori', () => {
  const ms = [m(1, 'done', 12), m(2, 'live', 15), m(3, 'live', 16), m(4, 'next', 20), m(5, 'done', 13), m(6, 'void', 14)];
  assert.equal(autoFocus(ms)!.id, 3);
  assert.deepEqual(strip(ms).map((x) => x.id), [3, 2, 5, 1]);
  assert.equal(autoFocus([m(1, 'done', 12), m(4, 'next', 20)])!.id, 1);
  assert.equal(autoFocus([m(4, 'next', 20), m(2, 'next', 18)])!.id, 2);
  assert.equal(autoFocus([]), null);
  assert.deepEqual(strip([m(2, 'done', 15), m(1, 'done', 12)]).map((x) => x.id), [1, 2]); // giornata finita: in ordine
});
test('le frecce dicono quanto sposta la partita in corso', () => {
  const live = board(players, cells, m(1, 'live'), false);
  assert.deepEqual(live.map((r) => [r.id, r.rank, r.delta]), [['b', 1, 2], ['c', 2, -1], ['a', 3, -1]]);
  assert.ok(board(players, cells, m(1, 'done'), false).every((r) => r.delta === 0));
  assert.deepEqual(board(players, cells, m(1, 'live'), true).map((r) => r.id), ['c', 'a', 'b']);
});
test('la frase per chi guarda', () => {
  const live = m(1, 'live'), rows = board(players, cells, live, false);
  assert.equal(headline(rows, live, 'b', false, false, t), 'Così vai in testa!');
  assert.equal(headline(rows, live, 'a', false, false, t), 'Così scendi al 3° posto');
  const done = m(1, 'done'), r = board(players, cells, done, false);
  assert.equal(headline(r, done, 'b', false, true, t), 'Hai vinto la giornata!');
  assert.equal(headline(r, done, 'a', false, true, t), 'La giornata è di Bruno!');
  assert.equal(headline(r, done, 'b', true, true, t), 'Esatto per te');
});
test('il conto: esatti, a punti, sbagliati; chi non ha giocato resta fuori', () => {
  const cs: Cells = { 1: { a: c(2), b: c(4, 'exact'), c: { text: null, pts: 0, kind: null, joker: false } } };
  assert.deepEqual(tally(board(players, cs, m(1, 'live'), false), m(1, 'live')), { exact: 1, points: 1, miss: 0 });
  assert.deepEqual(tally(board(players, cells, m(1, 'done'), false), m(1, 'done')), { exact: 1, points: 0, miss: 2 });
  assert.equal(tally(board(players, cells, m(1, 'next'), false), m(1, 'next')), null);
  assert.equal(tally(board(players, {}, m(1, 'live'), false), m(1, 'live')), null);
});
test('a pari punti stessa posizione', () => {
  const r = board([{ id: 'a', name: 'A', round: 3, total: 0 }, { id: 'b', name: 'B', round: 3, total: 0 }, { id: 'c', name: 'C', round: 1, total: 0 }], {}, null, false);
  assert.deepEqual(r.map((x) => x.rank), [1, 1, 3]);
});
test('a che punto è una partita', () => {
  const now = Date.UTC(2026, 11, 19, 16), at = (status: string, h: number, minute: string | null = null) =>
    matchState({ id: 1, matchday: 1, kickoff: new Date(now + h * 3600_000).toISOString(), status, home_score: null, away_score: null, minute }, t, now);
  assert.equal(at('TIMED', 2).state, 'next');
  assert.deepEqual(at('IN_PLAY', -1, "63'"), { state: 'live', label: "In diretta, 63'" });
  assert.equal(at('PAUSED', -1).label, 'Intervallo');
  assert.equal(at('TIMED', -0.1).label, 'Sta per iniziare');
  assert.equal(at('TIMED', -5).label, 'Risultato in arrivo');
  assert.deepEqual(at('FINISHED', -3), { state: 'done', label: 'Finita' });
  assert.equal(at('POSTPONED', -3).state, 'void');
});
test("l'elenco parte dalla diretta, se no dall'ultima finita, se no dalla prossima", () => {
  const now = Date.UTC(2026, 11, 19, 16);
  const g = (id: number, status: string, h: number) => ({ id, matchday: 1, kickoff: new Date(now + h * 3600_000).toISOString(), status, home_score: 1, away_score: 0 });
  const old = g(1, 'TIMED', -200), a = g(2, 'FINISHED', -50), b = g(3, 'FINISHED', -20), l = g(4, 'IN_PLAY', -1), n = g(5, 'TIMED', 5), n2 = g(6, 'TIMED', 9);
  assert.equal(startMatch([old, a, b, l, n], now)!.id, 4);
  assert.equal(startMatch([old, a, b, n], now)!.id, 3); // una vecchia senza risultato non conta
  assert.equal(startMatch([n, n2], now)!.id, 5);
  assert.equal(startMatch([], now), undefined);
});
test('il minuto in diretta va solo avanti e da solo non fa ricaricare la pagina', () => {
  assert.equal(laterMinute("63'", "64'"), "64'");
  assert.equal(laterMinute("64'", "63'"), "64'");
  assert.equal(laterMinute("9'", "10'"), "10'");
  assert.equal(laterMinute("45'", "45'+2'"), "45'+2'");
  assert.equal(laterMinute("45'+2'", "46'"), "46'");
  assert.equal(laterMinute("63'", undefined), "63'");
  const row = { id: 1, status: 'TIMED', live_home: 0, live_away: 0, live_status: 'IN_PLAY', live_minute: "63'", updated_at: 'a' };
  assert.equal(matchStamp(row), matchStamp({ ...row, live_minute: "64'", updated_at: 'b' }));
  assert.notEqual(matchStamp(row), matchStamp({ ...row, live_home: 1 }));
  assert.notEqual(matchStamp(row), matchStamp({ ...row, live_status: 'PAUSED' }));
});

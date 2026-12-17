import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextWeek, cleanName, lineup, share, shuffleSides, spots, type Player } from '../lib/pickup';

const p = (id: string, going = true, side: 0 | 1 | null = null): Player => ({ id, user_id: null, guest_id: id, name: id, going, side });
const many = (n: number) => Array.from({ length: n }, (_, i) => p(`g${i}`));

test('i primi che rispondono giocano, gli altri aspettano', () => {
  const l = lineup({ size: 10, players: [...many(12), p('no', false)] });
  assert.equal(l.playing.length, 10);
  assert.deepEqual(l.waiting.map((x) => x.id), ['g10', 'g11']);
  assert.deepEqual(l.out.map((x) => x.id), ['no']);
  assert.equal(l.missing, 0);
  assert.deepEqual(l.teams.map((t) => t.length), [5, 5]);
});

test('squadre equilibrate nel numero anche se qualcuno rinuncia dopo il sorteggio', () => {
  // sei nella stessa squadra: il sesto passa dall'altra parte
  const l = lineup({ size: 10, players: many(6).map((x) => ({ ...x, side: 0 as const })) });
  assert.deepEqual(l.teams.map((t) => t.length), [5, 1]);
  const m = lineup({ size: 10, players: [p('a', true, 0), p('b', true, 0), p('c'), p('d')] });
  assert.deepEqual(m.teams.map((t) => t.map((x) => x.id)), [['a', 'b'], ['c', 'd']]);
});

test('il sorteggio divide a metà e non perde nessuno', () => {
  const s = shuffleSides(many(9));
  assert.equal(Object.keys(s).length, 9);
  assert.equal(Object.values(s).filter((x) => x === 1).length, 4);
});

test('quota a testa', () => {
  assert.equal(share(60, 10, 'it'), '6 €');
  assert.equal(share(65, 10, 'it'), '6,50 €');
  assert.equal(share(70, 16, 'it'), '4,40 €');
  assert.equal(share(65, 10, 'en'), '€6.50');
  assert.equal(share(null, 10, 'it'), null);
});

test('nome: una riga, 20 caratteri, emoji intere', () => {
  assert.equal(cleanName('  Gian\n Luca  '), 'Gian Luca');
  assert.equal([...cleanName('⚽'.repeat(30))].length, 20);
  assert.equal(cleanName('   '), '');
});

test('un posto sul campo per ogni giocatore, tutti dentro le linee', () => {
  for (const half of [5, 7, 8, 11]) {
    const s = spots(half);
    for (const side of s.places) {
      assert.equal(side.length, half);
      for (const { x, y } of side) assert.ok(x > s.edge(y) && x < 358 - s.edge(y) && y > s.top && y < s.bottom, `${half} ${x} ${y}`);
    }
    assert.ok(Math.max(...s.places[0].map((q) => q.y)) < s.middle && Math.min(...s.places[1].map((q) => q.y)) > s.middle);
  }
});

test('rigioca: stesso giorno e stessa ora, anche se cambia l\'ora legale o è passato un po\'', () => {
  const at = (iso: string) => +new Date(iso);
  assert.deepEqual(nextWeek('2026-12-10T19:30:00Z', at('2026-12-10T22:00:00Z')), { day: '2026-12-17', time: '20:30' });
  assert.deepEqual(nextWeek('2026-10-22T18:30:00Z', at('2026-10-23T08:00:00Z')), { day: '2026-10-29', time: '20:30' });
  assert.deepEqual(nextWeek('2026-12-10T19:30:00Z', at('2026-12-17T10:00:00Z')), { day: '2026-12-17', time: '20:30' }); // oggi, più tardi
  assert.deepEqual(nextWeek('2026-12-10T19:30:00Z', at('2026-12-17T19:30:00Z')), { day: '2026-12-24', time: '20:30' });
});

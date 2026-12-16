import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fate, inPlay, names, needText, stage } from '../lib/alive';
import type { MatchLite } from '../lib/engine';
import { translator } from '../lib/i18n';

const t = translator('it');

const now = Date.parse('2026-12-20T20:00:00Z');
const m = (status: string, h: number | null, a: number | null, kickoff = '2026-12-20T19:00:00Z'): MatchLite => ({ id: 1, matchday: 1, kickoff, status, home_score: h, away_score: a });
const f = (x: MatchLite, home: number, away: number) => fate(x, { home, away }, now);

test('ogni gol elimina chi non può più prendere l\'esatto', () => {
  assert.equal(f(m('IN_PLAY', 1, 0), 1, 1), 'alive');
  assert.equal(f(m('IN_PLAY', 1, 0), 1, 0), 'alive'); // esatto adesso, ma può ancora cadere
  assert.equal(f(m('PAUSED', 1, 0), 0, 1), 'out');
  assert.equal(f(m('FINISHED', 1, 0), 1, 0), 'exact');
  assert.equal(f(m('FINISHED', 1, 0), 2, 1), 'out');
});
test('il VAR toglie il gol: chi era caduto si rialza', () => {
  assert.equal(f(m('IN_PLAY', 2, 0), 1, 1), 'out');
  assert.equal(f(m('IN_PLAY', 1, 0), 1, 1), 'alive');
});
test('prima del via, appena iniziata, rinviata, senza pronostico', () => {
  assert.equal(f(m('TIMED', null, null, '2026-12-20T21:00:00Z'), 0, 0), 'waiting');
  assert.equal(f(m('TIMED', null, null), 0, 0), 'alive');
  assert.equal(f(m('POSTPONED', null, null), 0, 0), 'void');
  assert.equal(fate(m('IN_PLAY', 0, 0), undefined, now), 'none');
  assert.equal(inPlay(m('FINISHED', 1, 0), now), false);
  assert.equal(inPlay(m('POSTPONED', null, null), now), false);
  assert.equal(inPlay(m('TIMED', null, null), now), true);
});
test('cosa ti serve', () => {
  const s = { home: 1, away: 0 };
  assert.equal(needText({ home: 1, away: 1 }, s, 'Roma', 'Torino', t), 'Ti serve 1 gol Torino, poi basta così.');
  assert.equal(needText({ home: 2, away: 2 }, s, 'Roma', 'Torino', t), 'Ti servono 1 gol Roma e 2 gol Torino, poi basta così.');
  assert.match(needText(s, s, 'Roma', 'Torino', t), /non deve segnare più nessuno/);
});
test('nomi', () => {
  assert.equal(names(['Luca'], t), 'Luca');
  assert.equal(names(['Luca', 'Gigi'], t), 'Luca e Gigi');
  assert.equal(names(['a', 'b', 'c', 'd', 'e'], t), 'a, b, c e altri 2');
});
test('maglie dentro lo schermo e mai una sull\'altra, da 1 a 40 persone', () => {
  for (let n = 1; n <= 40; n++) for (const outs of [0, 1, n - 1]) {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`);
    const s = stage(ids.slice(outs), ids.slice(0, outs), ids[n - 1]);
    const box = ids.map((id) => { const q = s.spots.get(id)!; return { l: q.x * 3.9 - q.w / 2, r: q.x * 3.9 + q.w / 2, t: q.y, b: q.y + q.w * 0.9 + 18 }; });
    for (const [i, a] of box.entries()) {
      assert.ok(a.l >= 0 && a.r <= 390 && a.b <= s.height + 1, `${n}/${outs} fuori`);
      for (const b of box.slice(i + 1)) assert.ok(a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5, `${n}/${outs} sovrapposte`);
    }
  }
});

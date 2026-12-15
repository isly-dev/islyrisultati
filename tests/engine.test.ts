import assert from 'node:assert/strict';
import {
  basePoints, bracketOrder, computeGroup, cup, currentMatchday, DEFAULT_RULES, headToHead, openMatchday,
  matchdayStatus, roundRobin, standingsUpTo, type MatchLite, type PredLite,
} from '../lib/engine';

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log('✓', name); };

const R = DEFAULT_RULES;
test('punti base stile Kicktipp', () => {
  assert.equal(basePoints(2, 1, 2, 1, R).pts, 4);
  assert.equal(basePoints(3, 2, 2, 1, R).pts, 3);
  assert.equal(basePoints(1, 1, 2, 2, R).pts, 3); // pareggio non esatto = differenza
  assert.equal(basePoints(3, 0, 2, 1, R).pts, 2);
  assert.equal(basePoints(0, 1, 2, 1, R).pts, 0);
});

const m = (id: number, md: number, status: string, h: number | null, a: number | null, kickoff = '2026-12-06T19:45:00Z'): MatchLite =>
  ({ id, matchday: md, status, home_score: h, away_score: a, kickoff });
const p = (u: string, id: number, h: number, a: number, j = false): PredLite =>
  ({ user_id: u, match_id: id, home: h, away: a, is_joker: j });

test('Jolly raddoppia e bonus controcorrente', () => {
  const users = ['a', 'b', 'c', 'd', 'e'];
  const matches = [m(1, 1, 'FINISHED', 0, 1)];
  const preds = [p('a', 1, 0, 1, true), p('b', 1, 2, 0), p('c', 1, 1, 0), p('d', 1, 2, 1), p('e', 1, 1, 1)];
  const g = computeGroup({ memberIds: users, matches, predictions: preds });
  // a: esatto 4 x2 = 8, unico su 5 (20% <= 25%) => +1 = 9
  assert.equal(g.stats.get('a')!.total, 9);
  assert.equal(g.scored.get('a:1')!.contrarian, true);
  assert.equal(g.stats.get('b')!.total, 0);
  assert.equal(g.standings[0].userId, 'a');
});

test('controcorrente non scatta con meno di 4 pronostici', () => {
  const g = computeGroup({ memberIds: ['a', 'b'], matches: [m(1, 1, 'FINISHED', 0, 1)], predictions: [p('a', 1, 0, 1), p('b', 1, 2, 0)] });
  assert.equal(g.stats.get('a')!.total, 4);
});

test('partite live contano come provvisorie, future no', () => {
  const g = computeGroup({
    memberIds: ['a'],
    matches: [m(1, 1, 'IN_PLAY', 1, 0), m(2, 1, 'TIMED', null, null)],
    predictions: [p('a', 1, 1, 0), p('a', 2, 1, 0)],
  });
  assert.equal(g.stats.get('a')!.total, 4);
  assert.equal(g.scored.get('a:1')!.live, true);
  assert.equal(g.scored.has('a:2'), false);
});

test('domande bonus con più risposte valide e accenti', () => {
  const g = computeGroup({
    memberIds: ['a', 'b'], matches: [], predictions: [],
    bonusQuestions: [{ id: 'q', points: 10, correct_answer: 'Inter|Internazionale' }],
    bonusAnswers: [{ question_id: 'q', user_id: 'a', answer: '  internazionale ' }, { question_id: 'q', user_id: 'b', answer: 'Napoli' }],
  });
  assert.equal(g.stats.get('a')!.total, 10);
  assert.equal(g.stats.get('b')!.total, 0);
});

test('posizioni condivise a parità', () => {
  const g = computeGroup({
    memberIds: ['a', 'b', 'c'], matches: [m(1, 1, 'FINISHED', 1, 0)],
    predictions: [p('a', 1, 1, 0), p('b', 1, 1, 0), p('c', 1, 0, 0)],
  });
  assert.deepEqual(g.standings.map((s) => s.rank), [1, 1, 3]);
});

test('classifica fino a giornata', () => {
  const g = computeGroup({
    memberIds: ['a', 'b'],
    matches: [m(1, 1, 'FINISHED', 1, 0), m(2, 2, 'FINISHED', 0, 2)],
    predictions: [p('a', 1, 1, 0), p('b', 2, 0, 2), p('b', 1, 2, 0)],
  });
  assert.equal(standingsUpTo(['a', 'b'], g.stats, 1)[0].userId, 'a');
  assert.equal(g.standings[0].userId, 'b');
});

test('giornata corrente e stato giornata', () => {
  const ms = [m(1, 14, 'FINISHED', 1, 0), m(2, 14, 'POSTPONED', null, null), m(3, 15, 'TIMED', null, null)];
  assert.equal(currentMatchday(ms), 15);
  assert.equal(matchdayStatus(ms, 14), 'done');
  assert.equal(matchdayStatus(ms, 15), 'future');
});

test('pronostici: appena inizia l\'ultima partita si passa alla giornata dopo', () => {
  const ms = [
    m(1, 15, 'FINISHED', 1, 0, '2026-12-13T19:45:00Z'),
    m(2, 15, 'IN_PLAY', 0, 0, '2026-12-14T19:45:00Z'),
    m(3, 16, 'TIMED', null, null, '2026-12-18T19:45:00Z'),
  ];
  const sunday = Date.parse('2026-12-13T20:00:00Z'), monday = Date.parse('2026-12-14T20:00:00Z');
  assert.equal(openMatchday(ms, sunday), 15); // c'è ancora una partita aperta
  assert.equal(openMatchday(ms, monday), 16); // l'ultima è iniziata: tocca alla 16
  assert.equal(currentMatchday(ms), 15); // panoramica e home restano sulla giornata in corso
  assert.equal(openMatchday([m(4, 38, 'FINISHED', 1, 1)], monday), 38); // stagione finita
});

test('girone all\'italiana: tutti contro tutti una volta', () => {
  for (const n of [2, 5, 6, 12]) {
    const players = Array.from({ length: n }, (_, i) => `p${i}`);
    const rounds = roundRobin(players);
    const seen = new Set<string>();
    for (const round of rounds) {
      const inRound = new Set<string>();
      for (const [a, b] of round) {
        assert.ok(!inRound.has(a) && !inRound.has(b));
        inRound.add(a); inRound.add(b);
        seen.add([a, b].sort().join('-'));
      }
    }
    assert.equal(seen.size, (n * (n - 1)) / 2);
  }
});

test('scontri diretti: vittoria 3, pari 1, solo giornate concluse', () => {
  const pts: Record<string, number> = { 'a:1': 10, 'b:1': 5, 'a:2': 3, 'b:2': 3, 'a:3': 0, 'b:3': 9 };
  const res = headToHead(['a', 'b'], 1, [1, 2, 3], (u, md) => pts[`${u}:${md}`] ?? 0, (md) => (md < 3 ? 'done' : 'live'));
  const a = res.table.find((r) => r.userId === 'a')!;
  assert.equal(a.pts, 4);
  assert.equal(a.played, 2);
  assert.equal(res.fixtures.length, 3);
});

test('coppa: tabellone, parità alla testa di serie migliore', () => {
  assert.deepEqual(bracketOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  const seeded = ['s1', 's2', 's3', 's4', 's5'];
  const pts: Record<string, number> = { 's1:10': 5, 's4:10': 9, 's2:10': 6, 's3:10': 6, 's4:11': 7, 's2:11': 2 };
  const c = cup(seeded, 10, (u, md) => pts[`${u}:${md}`] ?? 0, () => 'done');
  assert.equal(c.rounds.length, 2);
  assert.equal(c.rounds[0].name, 'Semifinali');
  assert.equal(c.rounds[0].ties[0].winner, 's4'); // 1 vs 4: vince 4
  assert.equal(c.rounds[0].ties[1].winner, 's2'); // 2 vs 3 pari: passa 2
  assert.equal(c.champion, 's4');
});

test('coppa in corso: turni successivi da definire', () => {
  const c = cup(['a', 'b', 'c', 'd'], 5, () => 0, (md) => (md === 5 ? 'live' : 'future'));
  assert.equal(c.rounds[1].ties[0].a, null);
  assert.equal(c.champion, null);
});

console.log(`\n${passed} test superati`);

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayRange, signupOpen } from '../lib/tournament';

test('giorni del torneo', () => {
  assert.equal(dayRange('2026-12-10', '2026-12-10', 'it', '2026-12-01'), '10 dic');
  assert.equal(dayRange('2026-12-10', '2026-12-12', 'it', '2026-12-01'), '10–12 dic');
  assert.match(dayRange('2026-12-30', '2027-01-02', 'it', '2026-12-01'), /30 dic 2026\s?–\s?2 gen 2027/);
  assert.equal(dayRange('2026-12-10', '2026-12-12', 'en', '2026-12-01'), '10–12 Dec');
});

test('iscrizioni aperte', () => {
  const t = { signup_until: '2026-12-10', max_teams: 2, teams: 1 };
  assert.equal(signupOpen(t, '2026-12-10'), true);
  assert.equal(signupOpen(t, '2026-12-11'), false);
  assert.equal(signupOpen({ ...t, teams: 2 }, '2026-12-01'), false);
  assert.equal(signupOpen({ ...t, teams: [{}], cancelled: true }, '2026-12-01'), false);
});

import { bracket, groupSeeds, roundRobin, schedule, standings, winner, type TMatch } from '../lib/tournament';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

test('campionato: tutti contro tutti, una volta sola', () => {
  for (const n of [2, 3, 4, 5, 8]) {
    const rounds = roundRobin(ids(n), false);
    const pairs = rounds.flat().map(([h, a]) => [h, a].sort().join('-'));
    assert.equal(pairs.length, (n * (n - 1)) / 2);
    assert.equal(new Set(pairs).size, pairs.length);
    for (const r of rounds) assert.equal(new Set(r.flat()).size, r.length * 2); // nessuno gioca due volte nella stessa giornata
  }
  const back = roundRobin(ids(4), true);
  assert.equal(back.length, 6);
  assert.deepEqual(back[3], back[0].map(([h, a]) => [a, h]));
});

test('eliminazione diretta: 8 squadre e 6 squadre con chi passa senza giocare', () => {
  const eight = bracket(ids(8).map((team) => ({ team })));
  assert.deepEqual(eight.map((m) => m.round), [1, 1, 1, 1, 2, 2, 3]);
  assert.deepEqual(eight.filter((m) => m.round === 1).map((m) => [m.home, m.away]), [['t1', 't8'], ['t4', 't5'], ['t2', 't7'], ['t3', 't6']]);
  const six = bracket(ids(6).map((team) => ({ team })));
  const first = six.filter((m) => m.round === 1);
  assert.equal(first.length, 2);
  assert.deepEqual(six.filter((m) => m.round === 2).map((m) => [m.home, m.away]), [['t1', null], ['t2', null]]);
  assert.equal(new Set([...first.flatMap((m) => [m.home, m.away])]).size, 4);
  assert.equal(bracket(ids(2).map((team) => ({ team }))).length, 1);
});

test('gironi: due gironi, passano le prime due, nessun incrocio dello stesso girone in semifinale', () => {
  const r = schedule({ format: 'gironi', groups: 2, advance: 2, two_legs: false }, ids(8));
  assert.ok('matches' in r);
  const group = r.matches.filter((m) => m.stage === 'girone'), final = r.matches.filter((m) => m.stage === 'finale');
  assert.equal(group.length, 12);
  assert.deepEqual(final.filter((m) => m.round === 1).map((m) => [m.home_seed, m.away_seed]), [['A1', 'B2'], ['B1', 'A2']]);
  assert.equal(final.length, 3);
  assert.deepEqual(schedule({ format: 'gironi', groups: 4, advance: 2, two_legs: false }, ids(6)), { error: 'Troppi gironi per queste squadre' });
  assert.deepEqual(schedule({ format: 'gironi', groups: 2, advance: 3, two_legs: false }, ids(6)), { error: 'Passano troppe squadre per girone' });
  assert.deepEqual(schedule({ format: 'campionato', groups: 2, advance: 2, two_legs: false }, ['t1']), { error: 'Servono almeno 2 squadre' });
});

test('classifica, chi passa e chi vince ai rigori', () => {
  const teams = ids(3).map((id) => ({ id, name: id.toUpperCase() }));
  const m = (home: string, away: string, hg: number | null, ag: number | null, extra: Partial<TMatch> = {}): TMatch =>
    ({ id: home + away, stage: 'girone', grp: 0, round: 1, slot: 0, home, away, home_seed: null, away_seed: null, home_goals: hg, away_goals: ag, home_pens: null, away_pens: null, starts_at: null, ...extra });
  const games = [m('t1', 't2', 1, 1), m('t2', 't3', 3, 0), m('t3', 't1', 2, 1)];
  assert.deepEqual(standings(teams, games).map((r) => [r.id, r.pts, r.gf - r.ga]), [['t2', 4, 3], ['t3', 3, -2], ['t1', 1, -1]]);
  assert.deepEqual(groupSeeds(teams, games, 2), { A1: 't2', A2: 't3' });
  assert.equal(groupSeeds(teams, [...games, m('t1', 't3', null, null)], 2), null);
  assert.equal(winner(m('t1', 't2', 2, 2, { home_pens: 4, away_pens: 5 })), 't2');
  assert.equal(winner(m('t1', 't2', null, null)), null);
});

import { matchNews } from '../lib/tournament';

test('notifiche alle squadre: solo quello che è cambiato', () => {
  const base: TMatch = { id: 'm', stage: 'finale', grp: null, round: 2, slot: 0, home: 't1', away: null, home_seed: null, away_seed: null, home_goals: null, away_goals: null, home_pens: null, away_pens: null, starts_at: null };
  const what = (b: Partial<TMatch>, a: Partial<TMatch>) => matchNews([{ ...base, ...b }], [{ ...base, ...a }]).map((n) => n.what);
  assert.deepEqual(what({}, {}), []);
  assert.deepEqual(what({}, { away: 't2' }), ['avversario']); // chi ha vinto il turno prima
  assert.deepEqual(what({ away: 't2' }, { away: 't2', starts_at: '2026-12-30T17:00:00Z' }), ['fissata']);
  assert.deepEqual(what({ away: 't2', starts_at: '2026-12-30T17:00:00Z' }, { away: 't2', starts_at: '2026-12-30T18:00:00Z' }), ['spostata']);
  assert.deepEqual(what({ away: 't2', starts_at: '2026-12-30T17:00:00Z' }, { away: 't2', starts_at: '2026-12-30T17:00:00Z', home_goals: 1, away_goals: 0 }), []);
  assert.deepEqual(what({ away: 't2' }, { away: 't3' }), ['avversario']);
});

test('a pari punti contano gli scontri diretti, prima della differenza reti', () => {
  const teams = ids(3).map((id) => ({ id, name: id }));
  const m = (home: string, away: string, hg: number, ag: number): TMatch =>
    ({ id: home + away, stage: 'girone', grp: 0, round: 1, slot: 0, home, away, home_seed: null, away_seed: null, home_goals: hg, away_goals: ag, home_pens: null, away_pens: null, starts_at: null });
  // t1 e t2 a 3 punti; t1 ha battuto t2, anche se t2 ha una differenza reti migliore
  const games = [m('t1', 't2', 1, 0), m('t2', 't3', 5, 0), m('t3', 't1', 1, 0)];
  // t1 3 punti (dr 0), t2 3 punti (dr +4), t3 3 punti (dr -4): tutti pari, scontri diretti tutti 3 punti → differenza reti negli scontri = generale
  assert.deepEqual(standings(teams, games).map((r) => r.id), ['t2', 't1', 't3']);
  const two = [m('t1', 't2', 1, 0), m('t2', 't3', 5, 0), m('t1', 't3', 0, 0), m('t3', 't2', 0, 0)];
  // t1: 4 punti, dr +1; t2: 4 punti, dr +4; ma t1 ha vinto lo scontro diretto
  assert.deepEqual(standings(teams, two).map((r) => [r.id, r.pts]), [['t1', 4], ['t2', 4], ['t3', 2]]);
});

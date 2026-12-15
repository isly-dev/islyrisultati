import assert from 'node:assert/strict';
import { assignRounds, keepResult, seasonLabel, stabilizeRounds, type RawMatch } from '../lib/competitions';

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log('✓', name); };
let id = 0;
const m = (date: string, stage: string, matchday: number | null = null): RawMatch => ({ id: ++id, utcDate: `${date}T20:00:00Z`, stage, matchday });

test('campionato: il turno è la giornata', () => {
  const ms = [m('2026-08-23', 'REGULAR_SEASON', 1), m('2026-08-30', 'REGULAR_SEASON', 2)];
  const r = assignRounds(ms);
  assert.deepEqual([...r.values()], [{ round: 1, name: null }, { round: 2, name: null }]);
});

test('Champions: fase campionato, spareggi andata/ritorno, ottavi, finale', () => {
  const ms = [
    ...Array.from({ length: 8 }, (_, i) => m(`2026-09-${String(16 + i).padStart(2, '0')}`, 'LEAGUE_STAGE', i + 1)),
    m('2027-02-16', 'PLAYOFFS'), m('2027-02-17', 'PLAYOFFS'),
    m('2027-02-24', 'PLAYOFFS'), m('2027-02-25', 'PLAYOFFS'),
    m('2027-03-09', 'LAST_16'), m('2027-03-17', 'LAST_16'),
    m('2027-05-29', 'FINAL'),
  ];
  const r = assignRounds(ms);
  const by = (i: number) => r.get(ms[i].id)!;
  assert.equal(by(7).round, 8);
  assert.deepEqual(by(8), { round: 9, name: 'Spareggi · andata' });
  assert.deepEqual(by(9), { round: 9, name: 'Spareggi · andata' });
  assert.deepEqual(by(10), { round: 10, name: 'Spareggi · ritorno' });
  assert.deepEqual(by(12), { round: 11, name: 'Ottavi · andata' });
  assert.deepEqual(by(13), { round: 12, name: 'Ottavi · ritorno' });
  assert.deepEqual(by(14), { round: 13, name: 'Finale' });
});

test('Mondiali: gironi 1-3, poi turni secchi; finale e 3° posto insieme', () => {
  const ms = [
    m('2026-06-11', 'GROUP_STAGE', 1), m('2026-06-18', 'GROUP_STAGE', 2), m('2026-06-24', 'GROUP_STAGE', 3),
    m('2026-06-28', 'LAST_32'), m('2026-07-02', 'LAST_32'),
    m('2026-07-04', 'LAST_16'), m('2026-07-09', 'QUARTER_FINALS'), m('2026-07-14', 'SEMI_FINALS'),
    m('2026-07-18', 'THIRD_PLACE'), m('2026-07-19', 'FINAL'),
  ];
  const r = assignRounds(ms);
  const names = ms.map((x) => r.get(x.id)!);
  assert.deepEqual(names.slice(3, 5).map((x) => x.name), ['Sedicesimi', 'Sedicesimi']);
  assert.equal(names[3].round, 4);
  assert.deepEqual(names.slice(5).map((x) => x.round), [5, 6, 7, 8, 8]);
  assert.equal(names[9].name, 'Finale');
});

test('etichetta stagione', () => {
  assert.equal(seasonLabel('league', 2026), '2026/27');
  assert.equal(seasonLabel('tournament', 2028), '2028');
});

test('turni stabili: i turni salvati non cambiano, le fasi nuove vanno in coda', () => {
  // già salvati: fase campionato 1-8 e spareggi andata (9)
  const existing = new Map([
    [1, { matchday: 8, round_name: null }],
    [2, { matchday: 9, round_name: 'Spareggi · andata' }],
  ]);
  // il nuovo calcolo li numererebbe diversamente (es. è comparsa una fase prima)
  const computed = new Map([
    [1, { round: 8, name: null }],
    [2, { round: 10, name: 'Spareggi · andata' }],
    [3, { round: 10, name: 'Spareggi · andata' }], // nuova partita di una fase esistente
    [4, { round: 9, name: 'Qualificazioni' }],      // fase nuova
    [5, { round: 11, name: 'Spareggi · ritorno' }], // fase nuova
  ]);
  const r = stabilizeRounds(computed, existing);
  assert.equal(r.get(1)!.round, 8);
  assert.equal(r.get(2)!.round, 9);
  assert.equal(r.get(3)!.round, 9);
  assert.equal(r.get(4)!.round, 10);
  assert.equal(r.get(5)!.round, 11);
});

test('coppa a gara secca sparsa su settimane: un turno solo; andata e ritorno solo se si incontrano due volte', () => {
  const t = (date: string, stage: string, home: number, away: number): RawMatch => ({ ...m(date, stage), home, away });
  const secca = assignRounds([t('2026-12-02', 'ROUND_OF_16', 1, 2), t('2026-12-03', 'ROUND_OF_16', 3, 4), t('2027-01-13', 'ROUND_OF_16', 5, 6), t('2027-01-27', 'ROUND_OF_16', 7, 8)]);
  assert.deepEqual(new Set([...secca.values()].map((r) => r.name)), new Set(['Ottavi']));
  const doppia = assignRounds([t('2027-02-03', 'SEMI_FINALS', 1, 2), t('2027-02-04', 'SEMI_FINALS', 3, 4), t('2027-04-21', 'SEMI_FINALS', 2, 1), t('2027-04-22', 'SEMI_FINALS', 4, 3)]);
  assert.deepEqual([...doppia.values()].map((r) => r.name), ['Semifinali · andata', 'Semifinali · andata', 'Semifinali · ritorno', 'Semifinali · ritorno']);
  // squadre ancora da definire: si va per date come prima
  const tbd = assignRounds([m('2027-02-03', 'SEMI_FINALS'), m('2027-04-21', 'SEMI_FINALS')]);
  assert.deepEqual([...tbd.values()].map((r) => r.name), ['Semifinali · andata', 'Semifinali · ritorno']);
});

test('una copia vecchia dei dati non riporta "da giocare" una partita finita', () => {
  const r = (status: string, home_score: number | null, away_score: number | null) => ({ status, kickoff: '2026-12-14T19:45:00Z', home_score, away_score });
  const done = r('FINISHED', 1, 2);
  assert.deepEqual(keepResult(r('TIMED', null, null), done), done);
  assert.deepEqual(keepResult(r('IN_PLAY', 1, 1), done), done);
  assert.deepEqual(keepResult(r('FINISHED', 2, 2), done), r('FINISHED', 2, 2)); // correzione del risultato
  assert.deepEqual(keepResult(done, r('TIMED', null, null)), done);
  assert.deepEqual(keepResult(r('TIMED', null, null), undefined), r('TIMED', null, null));
});

console.log(`\n${passed} test superati`);

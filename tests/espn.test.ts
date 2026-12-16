import assert from 'node:assert/strict';
import {
  espnIdOf, leaguePhaseMatchdays, liveDays, mapStatus, moments, pairLive, syncMonths, TEAM_OFFSET, toRows, withLive,
  type EspnEvent, type Ours,
} from '../lib/espn';
import { assignRounds } from '../lib/competitions';
import { stageOf } from '../lib/espn';

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log('✓', name); };

const st = (name: string, state: 'pre' | 'in' | 'post', clock?: string): EspnEvent['status'] => ({ displayClock: clock, type: { name, state } });
const ev = (id: string, date: string, home: [string, string, string], away: [string, string, string], status = st('STATUS_SCHEDULED', 'pre'), score: [string, string] = ['0', '0'], slug?: string): EspnEvent => ({
  id, date, season: { year: 2026, slug },
  status,
  competitions: [{ competitors: [
    { homeAway: 'home', score: score[0], team: { id: home[0], displayName: home[1], shortDisplayName: home[1], abbreviation: home[2] } },
    { homeAway: 'away', score: score[1], team: { id: away[0], displayName: away[1], shortDisplayName: away[1], abbreviation: away[2] } },
  ] }],
});

test('stati ESPN tradotti in quelli di football-data', () => {
  assert.equal(mapStatus(st('STATUS_SCHEDULED', 'pre')), 'TIMED');
  assert.equal(mapStatus(st('STATUS_SCHEDULED', 'pre'), false), 'SCHEDULED');
  assert.equal(mapStatus(st('STATUS_FIRST_HALF', 'in')), 'IN_PLAY');
  assert.equal(mapStatus(st('STATUS_HALFTIME', 'in')), 'PAUSED');
  assert.equal(mapStatus(st('STATUS_FULL_TIME', 'post')), 'FINISHED');
  assert.equal(mapStatus(st('STATUS_FINAL_PEN', 'post')), 'FINISHED');
  assert.equal(mapStatus(st('STATUS_POSTPONED', 'post')), 'POSTPONED');
});

test('coppa da ESPN: squadre spostate, gol solo se giocata, turni con nomi italiani', () => {
  const { season, rows } = toRows([
    ev('1', '2026-12-02T20:00Z', ['111', 'Juventus', 'JUV'], ['103', 'Inter', 'INT'], st('STATUS_FINAL_PEN', 'post'), ['1', '1'], 'round-of-16'),
    ev('2', '2027-02-04T20:00Z', ['111', 'Juventus', 'JUV'], ['120', 'Roma', 'ROM'], undefined, ['0', '0'], 'quarterfinals'),
    ev('1', '2026-12-02T20:00Z', ['111', 'Juventus', 'JUV'], ['103', 'Inter', 'INT'], st('STATUS_FINAL_PEN', 'post'), ['1', '1'], 'round-of-16'), // stesso evento da due mesi
  ]);
  assert.equal(season, 2026);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].home!.id, TEAM_OFFSET + 111);
  assert.deepEqual([rows[0].homeScore, rows[0].awayScore, rows[0].status], [1, 1, 'FINISHED']);
  assert.deepEqual([rows[1].homeScore, rows[1].awayScore], [null, null]); // da giocare: niente 0-0
  const r = assignRounds(rows.map((x) => ({ id: x.id, utcDate: x.utcDate, matchday: x.matchday, stage: x.stage })));
  assert.deepEqual([r.get(1)!.name, r.get(2)!.name], ['Ottavi', 'Quarti']);
  const fa = assignRounds(toRows([ev('9', '2027-01-09T15:00Z', ['1', 'A', 'A'], ['2', 'B', 'B'], undefined, undefined, 'third-round')]).rows
    .map((x) => ({ id: x.id, utcDate: x.utcDate, matchday: x.matchday, stage: x.stage })));
  assert.equal(fa.get(9)!.name, 'Terzo turno');
});

test('girone unico di Europa League: giornate ricavate dalle date', () => {
  const mds = leaguePhaseMatchdays([
    { id: 1, utcDate: '2026-09-24T16:45Z' }, { id: 2, utcDate: '2026-09-24T19:00Z' }, { id: 3, utcDate: '2026-09-25T19:00Z' },
    { id: 4, utcDate: '2026-10-01T19:00Z' }, { id: 5, utcDate: '2026-10-22T19:00Z' },
  ]);
  assert.deepEqual([...[1, 2, 3, 4, 5].map((i) => mds.get(i))], [1, 1, 1, 2, 3]);
});

const ours = (id: number, kickoff: string, h: [string, string], a: [string, string]): Ours => ({
  id, kickoff, home: { name: h[0], short_name: h[0], tla: h[1] }, away: { name: a[0], short_name: a[0], tla: a[1] },
});

test('punteggio dal vivo: abbinato per orario e squadre, anche con due partite alla stessa ora', () => {
  const k = '2026-12-19T14:00:00Z';
  const m = pairLive(
    [ours(10, k, ['FC Internazionale Milano', 'INT'], ['Genoa CFC', 'GEN']), ours(11, k, ['AC Milan', 'MIL'], ['US Lecce', 'LEC'])],
    [
      ev('a', '2026-12-19T14:00Z', ['1', 'AC Milan', 'MIL'], ['2', 'Lecce', 'LEC'], st('STATUS_SECOND_HALF', 'in', "67'"), ['2', '0']),
      ev('b', '2026-12-19T14:00Z', ['3', 'Internazionale', 'INT'], ['4', 'Genoa', 'GEN'], st('STATUS_HALFTIME', 'in'), ['0', '1']),
    ],
  );
  assert.deepEqual(m.get(11), { live_home: 2, live_away: 0, live_status: 'IN_PLAY', live_minute: "67'", final: false });
  assert.deepEqual(m.get(10), { live_home: 0, live_away: 1, live_status: 'PAUSED', live_minute: null, final: false });
});

test('punteggio dal vivo: niente abbinamento se le squadre non tornano o la partita non è iniziata', () => {
  const k = '2026-12-19T14:00:00Z';
  const two = [ours(10, k, ['Juventus FC', 'JUV'], ['Torino FC', 'TOR']), ours(11, k, ['SSC Napoli', 'NAP'], ['Cagliari Calcio', 'CAG'])];
  assert.equal(pairLive(two, [ev('a', '2026-12-19T14:00Z', ['1', 'Sassuolo', 'SAS'], ['2', 'Parma', 'PAR'], st('STATUS_FIRST_HALF', 'in'))]).size, 0);
  assert.equal(pairLive([two[0]], [ev('a', '2026-12-19T14:00Z', ['1', 'Juventus', 'JUV'], ['2', 'Torino', 'TOR'])]).size, 0);
  assert.equal(pairLive([two[0]], [ev('a', '2026-12-19T16:00Z', ['1', 'Juventus', 'JUV'], ['2', 'Torino', 'TOR'], st('STATUS_FIRST_HALF', 'in'))]).size, 0);
});

test('risultato ufficiale da ESPN solo al 90° e con entrambe le squadre riconosciute', () => {
  const k = '2026-12-19T14:00:00Z';
  const juve = [ours(10, k, ['Juventus FC', 'JUV'], ['Torino FC', 'TOR'])];
  const fin = (away: [string, string, string], name: string, state: 'in' | 'post' = 'post') =>
    pairLive(juve, [ev('a', '2026-12-19T14:00Z', ['1', 'Juventus', 'JUV'], away, st(name, state), ['2', '1'])]).get(10)!.final;
  assert.equal(fin(['2', 'Torino', 'TOR'], 'STATUS_FULL_TIME'), true);
  assert.equal(fin(['2', 'Torino', 'TOR'], 'STATUS_SECOND_HALF', 'in'), false);
  assert.equal(fin(['2', 'Torino', 'TOR'], 'STATUS_FINAL_PEN'), false);
  assert.equal(fin(['9', 'Parma', 'PAR'], 'STATUS_FULL_TIME'), false);
});

test('il punteggio dal vivo vale finché non arriva quello ufficiale', () => {
  const base = { id: 1, status: 'TIMED', home_score: null, away_score: null };
  const live = { live_home: 1, live_away: 0, live_status: 'IN_PLAY', live_minute: "12'" };
  assert.deepEqual(withLive([{ ...base, ...live }])[0], { id: 1, status: 'IN_PLAY', home_score: 1, away_score: 0, minute: "12'" });
  const official = withLive([{ ...base, status: 'FINISHED', home_score: 2, away_score: 0, ...live }])[0];
  assert.deepEqual([official.status, official.home_score, official.minute], ['FINISHED', 2, null]);
  const none = withLive([{ ...base, live_home: null, live_away: null, live_status: null, live_minute: null }])[0];
  assert.equal(none.status, 'TIMED');
});

test('coppe da ESPN: il minuto arriva, ma solo mentre si gioca', () => {
  const min = (s: EspnEvent['status']) => toRows([ev('1', '2026-12-16T20:00Z', ['1', 'A', 'A'], ['2', 'B', 'B'], s)]).rows[0].minute;
  assert.equal(min(st('STATUS_FIRST_HALF', 'in', "31'")), "31'");
  assert.equal(min(st('STATUS_HALFTIME', 'in', "45'")), null);
  assert.equal(min(st('STATUS_FULL_TIME', 'post', "90'")), null);
  const cup = { status: 'IN_PLAY', home_score: 0, away_score: 1, live_home: null, live_away: null, live_status: null, live_minute: "31'" };
  assert.equal(withLive([cup])[0].minute, "31'");
  assert.equal(withLive([{ ...cup, status: 'FINISHED' }])[0].minute, null);
});

test('cosa è successo: gol, rigori segnati e sbagliati, autogol, cartellini', () => {
  const k = (type: string, team: string, minute: string, player?: string, scoringPlay = false, period = 1) =>
    ({ type: { type }, scoringPlay, period: { number: period }, clock: { displayValue: minute }, team: { id: team }, participants: player ? [{ athlete: { displayName: player } }] : [] });
  const r = moments({
    header: { competitions: [{ competitors: [{ homeAway: 'home', team: { id: '1' }, shootoutScore: 4 }, { homeAway: 'away', team: { id: '2' }, shootoutScore: 3 }] }] },
    keyEvents: [
      { type: { type: 'kickoff' } }, k('goal---header', '1', "14'", 'Barella', true), k('penalty---saved', '2', "30'", 'Esposito'), k('yellow-card', '2', "45'+1'"),
      k('substitution', '1', "46'", 'Uno', false, 2), k('penalty---scored', '2', "60'", 'Zaccagni', true, 2), k('own-goal', '1', "79'", 'Moreno', true, 2),
      k('penalty---missed', '1', "85'", 'Kessié', false, 2), k('red-card', '1', "100'", 'Due', false, 3), k('penalty---scored', '1', "120'", 'Tre', true, 5),
    ],
  });
  assert.deepEqual(r.moments.map((m) => [m.kind, m.side, m.minute, m.player, m.half]), [
    ['gol', 'home', "14'", 'Barella', 'Primo tempo'], ['parato', 'away', "30'", 'Esposito', 'Primo tempo'], ['giallo', 'away', "45'+1'", null, 'Primo tempo'],
    ['rigore', 'away', "60'", 'Zaccagni', 'Secondo tempo'], ['autogol', 'home', "79'", 'Moreno', 'Secondo tempo'],
    ['sbagliato', 'home', "85'", 'Kessié', 'Secondo tempo'], ['rosso', 'home', "100'", 'Due', 'Supplementari'],
  ]);
  assert.deepEqual(r.shootout, [4, 3]);
  assert.deepEqual(moments({}), { moments: [], shootout: null, possession: null, onTarget: null });
});

test('VAR dalla cronaca, al suo posto fra gli altri, e possesso palla', () => {
  const c = (text: string, minute: string, team: string, period = 1) => ({ text, play: { period: { number: period }, clock: { displayValue: minute }, team: { displayName: team }, participants: [{ athlete: { displayName: 'Stulic' } }] } });
  const s = (home: string) => ({
    header: { competitions: [{ competitors: [{ homeAway: 'home' as const, team: { id: '1', displayName: 'Lecce' } }, { homeAway: 'away' as const, team: { id: '2', displayName: 'Genoa' } }] }] },
    keyEvents: [
      { type: { type: 'yellow-card' }, period: { number: 1 }, clock: { displayValue: "45'+6'" }, team: { id: '1' } },
      { type: { type: 'goal' }, scoringPlay: true, period: { number: 2 }, clock: { displayValue: "46'" }, team: { id: '2' } },
    ],
    commentary: [
      c('VAR Decision: No Goal Lecce 1-2 Genoa.', "45'+4'", 'Lecce'), c('Delay in match (Genoa). VAR checking.', "50'", 'Genoa', 2), c('VAR Decision: Penalty Genoa.', "51'", 'Genoa', 2),
      c('VAR Decision: No Penalty Lecce.', "60'", 'Lecce', 2), c('VAR Decision: Card upgraded Tizio (Genoa).', "70'", 'Genoa', 2), c('VAR Decision: No Red Card Caio (Lecce).', "80'", 'Lecce', 2),
      c('VAR Decision: Goal Lecce 2-2 Genoa (Stulic).', "85'", 'Lecce', 2), { text: 'Match ends.' },
    ],
    boxscore: { teams: [{ homeAway: 'home', statistics: [{ name: 'possessionPct', displayValue: home }, { name: 'shotsOnTarget', displayValue: '0' }] }, { homeAway: 'away', statistics: [{ name: 'shotsOnTarget', displayValue: '4' }] }] },
  });
  const r = moments(s('62.7'));
  assert.deepEqual(r.moments.map((m) => [m.kind, m.side, m.minute]), [
    ['var-gol-no', 'home', "45'+4'"], ['giallo', 'home', "45'+6'"], ['gol', 'away', "46'"], ['var-rigore-si', 'away', "51'"], ['var-rigore-no', 'home', "60'"],
    ['var-cartellino', 'away', "70'"], ['var-rosso-no', 'home', "80'"], ['var-gol-si', 'home', "85'"],
  ]);
  assert.deepEqual(r.possession, [63, 37]);
  assert.deepEqual(r.onTarget, [0, 4]);
  assert.equal(moments(s('0.0')).onTarget, null);
  assert.equal(moments(s('0.0')).possession, null); // ESPN non lo sa
});

test('la partita giusta su ESPN, o nessuna', () => {
  const t = (name: string, tla: string) => ({ name, short_name: name, tla });
  const m: Ours = { id: 1, kickoff: '2026-12-19T14:00:00Z', home: t('Juventus', 'JUV'), away: t('Torino', 'TOR') };
  const other = ev('a', '2026-12-19T14:00Z', ['1', 'Sassuolo', 'SAS'], ['2', 'Parma', 'PAR']), right = ev('b', '2026-12-19T14:00Z', ['3', 'Juventus', 'JUV'], ['4', 'Torino', 'TOR']);
  assert.equal(espnIdOf(m, [other, right]), 'b');
  assert.equal(espnIdOf(m, [other]), null);
  assert.equal(espnIdOf(m, []), null);
});

test('date da chiedere a ESPN', () => {
  assert.deepEqual(liveDays(Date.parse('2026-12-19T01:00:00Z')), ['20261218', '20261219']);
  assert.deepEqual(liveDays(Date.parse('2026-12-19T15:00:00Z')), ['20261219']);
  assert.deepEqual(syncMonths(Date.parse('2026-12-15T10:00:00Z')), ['202611', '202612', '202701', '202702']);
});

test('fasi ESPN: turni numerati, preliminari e trentaduesimi', () => {
  assert.equal(stageOf('seventh-round'), 'ROUND_7');
  assert.equal(stageOf('3rd-round'), 'ROUND_3');
  assert.equal(stageOf('1st-round'), 'ROUND_1');
  assert.equal(stageOf('first-preliminary-round'), 'PRELIMINARY_1');
  assert.equal(stageOf('round-of-64'), 'ROUND_OF_64');
  assert.equal(stageOf('qualifying-round'), 'QUALIFICATION');
  const r = assignRounds([
    { id: 1, utcDate: '2026-09-01T18:00Z', matchday: null, stage: stageOf('first-preliminary-round'), home: 1, away: 2 },
    { id: 2, utcDate: '2026-10-28T18:00Z', matchday: null, stage: stageOf('first-round'), home: 3, away: 4 },
    { id: 3, utcDate: '2026-11-20T18:00Z', matchday: null, stage: stageOf('seventh-round'), home: 5, away: 6 },
  ]);
  assert.deepEqual([...r.entries()].sort((a, b) => a[1].round - b[1].round).map(([, x]) => x.name), ['Primo turno preliminare', 'Primo turno', 'Settimo turno']);
});

console.log(`\n${passed} test superati`);

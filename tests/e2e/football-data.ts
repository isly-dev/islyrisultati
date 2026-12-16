// Finto football-data.org: tre giornate di Serie A, tutte future finché il test non chiama /finisci.
import { createServer } from 'node:http';

const HOUR = 3600_000;
const now = Date.now();
const team = (id: number, name: string, tla: string) => ({ id, name, shortName: name, tla });
const T = [
  team(98, 'AC Milan', 'MIL'), team(108, 'Inter', 'INT'), team(109, 'Juventus', 'JUV'),
  team(100, 'AS Roma', 'ROM'), team(113, 'Napoli', 'NAP'), team(110, 'Lazio', 'LAZ'),
];
const ROUNDS = [[[0, 5], [1, 3], [2, 4]], [[5, 1], [3, 2], [4, 0]], [[0, 1], [2, 5], [4, 3]]];
const RESULTS = [[2, 1], [2, 1], [1, 1]];

const matches = ROUNDS.flatMap((pairs, r) => pairs.map(([h, a], i) => ({
  id: 1000 + r * 10 + i,
  utcDate: new Date(now + (2 + i + r * 168) * HOUR).toISOString(),
  status: 'TIMED',
  matchday: r + 1,
  stage: 'REGULAR_SEASON',
  homeTeam: T[h],
  awayTeam: T[a],
  score: { fullTime: { home: null as number | null, away: null as number | null } },
})));

// Coppa Italia nella stessa settimana della giornata 2: Juventus (in Serie A) e una partita tra squadre di Serie C
const espnTeam = (id: string, name: string, abbreviation: string) => ({ id, displayName: name, shortDisplayName: name, abbreviation });
const coppa = [['901', espnTeam('111', 'Juventus', 'JUV'), espnTeam('950', 'Pro Vercelli', 'PRO')], ['902', espnTeam('951', 'Alessandria', 'ALE'), espnTeam('952', 'Novara', 'NOV')]]
  .map(([id, home, away]) => ({
    id, date: matches.find((m) => m.matchday === 2)!.utcDate, season: { year: 2026, slug: 'round-of-16' },
    status: { type: { name: 'STATUS_SCHEDULED', state: 'pre' } },
    competitions: [{ competitors: [{ homeAway: 'home', score: '0', team: home }, { homeAway: 'away', score: '0', team: away }] }],
  }));

let serieA: unknown[] = [];

createServer((req, res) => {
  // al posto di ESPN, così i test non dipendono da internet: squadre di Serie A e due partite di Coppa Italia
  if (req.url?.startsWith('/espn/')) {
    res.setHeader('content-type', 'application/json');
    if (req.url.startsWith('/espn/ita.1/teams')) { res.end(JSON.stringify({ sports: [{ leagues: [{ teams: [{ team: { id: '111' } }] }] }] })); return; }
    if (req.url.startsWith('/espn/ita.coppa_italia/scoreboard')) { res.end(JSON.stringify({ events: coppa })); return; }
    if (req.url.startsWith('/espn/ita.1/scoreboard')) { res.end(JSON.stringify({ events: serieA })); return; }
    if (req.url.startsWith('/espn/ita.1/summary?event=801')) {
      const k = (type: string, team: string, minute: string, player: string, scoringPlay: boolean) =>
        ({ type: { type }, scoringPlay, period: { number: 1 }, clock: { displayValue: minute }, team: { id: team }, participants: [{ athlete: { displayName: player } }] });
      res.end(JSON.stringify({
        header: { competitions: [{ competitors: [{ homeAway: 'home', team: { id: '104', displayName: 'AS Roma' } }, { homeAway: 'away', team: { id: '111', displayName: 'Juventus' } }] }] },
        commentary: [{ text: 'VAR Decision: No Goal AS Roma 1-0 Juventus.', play: { period: { number: 1 }, clock: { displayValue: "25'" }, team: { displayName: 'Juventus' }, participants: [{ athlete: { displayName: 'Kenan Yildiz' } }] } }],
        boxscore: { teams: [{ homeAway: 'home', statistics: [{ name: 'possessionPct', displayValue: '58.4' }, { name: 'shotsOnTarget', displayValue: '7' }] }, { homeAway: 'away', statistics: [{ name: 'shotsOnTarget', displayValue: '3' }] }] },
        keyEvents: [k('penalty---scored', '104', "12'", 'Paulo Dybala', true), k('penalty---missed', '111', "20'", 'Dusan Vlahovic', false), k('yellow-card', '111', "31'", 'Weston McKennie', false)],
      }));
      return;
    }
    res.end('{"events":[]}');
    return;
  }
  // Roma-Juventus: per ESPN è finita 2-0, football-data la dà ancora da giocare
  if (req.url === '/fischio') {
    const m = matches.find((x) => x.matchday === 2 && x.homeTeam.tla === 'ROM')!;
    m.utcDate = new Date(now - 2 * HOUR).toISOString();
    serieA = [{
      id: '801', date: m.utcDate, season: { year: 2026 }, status: { type: { name: 'STATUS_FULL_TIME', state: 'post' } },
      competitions: [{ competitors: [{ homeAway: 'home', score: '2', team: espnTeam('104', 'AS Roma', 'ROMA') }, { homeAway: 'away', score: '0', team: espnTeam('111', 'Juventus', 'JUV') }] }],
    }];
  }
  if (req.url === '/finisci') {
    matches.filter((m) => m.matchday === 1).forEach((m, i) => {
      m.utcDate = new Date(now - (5 - i) * HOUR).toISOString();
      m.status = 'FINISHED';
      m.score.fullTime = { home: RESULTS[i][0], away: RESULTS[i][1] };
    });
  }
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ filters: { season: '2026' }, matches }));
}).listen(3199, '127.0.0.1');

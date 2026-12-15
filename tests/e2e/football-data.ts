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

createServer((req, res) => {
  // al posto di ESPN: nessuna partita, così i test non dipendono da internet
  if (req.url?.startsWith('/espn/')) { res.setHeader('content-type', 'application/json'); res.end('{"events":[]}'); return; }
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

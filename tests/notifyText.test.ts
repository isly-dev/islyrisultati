import assert from 'node:assert/strict';
import { bonusText, reminderText, resultText, roundText } from '../lib/notifyText';
import { translator } from '../lib/i18n';

const t = translator('it');

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log('✓', name); };

test('risultato singolo con Jolly e controcorrente', () => {
  const m = resultText([{ home: 'Milan', away: 'Lazio', hs: 2, as: 1, pts: 9, joker: true, contrarian: true }], 'Lega del bar', t);
  assert.equal(m.title, 'Finale Milan–Lazio 2–1');
  assert.equal(m.body, '+9 punti col Jolly, controcorrente · Lega del bar');
});

test('risultato senza punti e più partite insieme', () => {
  assert.equal(resultText([{ home: 'A', away: 'B', hs: 0, as: 0, pts: 0, joker: false, contrarian: false }], 'G', t).body, 'Niente punti stavolta · G');
  const m = resultText([
    { home: 'A', away: 'B', hs: 1, as: 0, pts: 4, joker: false, contrarian: false },
    { home: 'C', away: 'D', hs: 1, as: 1, pts: 0, joker: false, contrarian: false },
    { home: 'E', away: 'F', hs: 2, as: 2, pts: 3, joker: false, contrarian: false },
  ], 'G', t);
  assert.equal(m.title, '3 partite finite: +7 punti');
  assert.equal(m.body, '2 pronostici a segno su 3 · G');
});

test('fine turno con salita in classifica e scontro diretto', () => {
  const m = roundText({ label: 'Giornata 15', pts: 12, rank: 2, prevRank: 3, h2h: { opponent: 'Marco', mine: 12, theirs: 9 } }, 'G', t);
  assert.equal(m.title, 'Giornata 15 finita: +12 punti');
  assert.equal(m.body, 'Sei 2° (▲1). Scontro diretto vinto 12–9 con Marco · G');
  assert.equal(roundText({ label: 'Finale', pts: 0, rank: 4, prevRank: 2 }, 'G', t).body, 'Sei 4° (▼2) · G');
});

test('promemoria e bonus', () => {
  assert.equal(reminderText(3, 'Giornata 15', 125, 'G', t).title, 'Ti mancano 3 pronostici');
  assert.equal(reminderText(1, 'Giornata 15', 125, 'G', t).body, 'Giornata 15: la prima partita inizia tra 2 ore · G');
  assert.equal(reminderText(1, 'Ottavi', 40, 'G', t).title, 'Ti manca 1 pronostico');
  assert.equal(reminderText(1, 'Ottavi', 40, 'G', t).body, 'Ottavi: la prima partita inizia tra 40 minuti · G');
  assert.equal(bonusText('Chi vince?', 10, 1.2, 'G', t).body, 'Chi vince? Scade tra 1 ora · G');
});

console.log(`\n${passed} test superati`);

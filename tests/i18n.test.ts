import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { COMPETITIONS, assignRounds } from '../lib/competitions';
import { EN } from '../lib/en';
import { roundName } from '../lib/engine';
import { fmtDay, fmtRange, inline, nearDay } from '../lib/format';
import { langOf, ordinal, translator } from '../lib/i18n';
import { reminderText } from '../lib/notifyText';
import { roundText, weekOf } from '../lib/weeks';

const it = translator('it'), en = translator('en');
const test = (name: string, f: () => void) => { f(); console.log('ok', name); };

test('i segnaposto sono gli stessi nelle due lingue', () => {
  const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const [a, b] of Object.entries(EN)) assert.equal(holes(b), holes(a), a);
});

test('ogni errore scritto nel database ha la traduzione', () => {
  for (const f of readdirSync('supabase/migrations')) {
    for (const [, m] of readFileSync(`supabase/migrations/${f}`, 'utf8').matchAll(/raise exception '((?:[^']|'')*)'/g)) {
      assert.ok(m.replace(/''/g, "'") in EN, `${f}: ${m}`);
    }
  }
});

test('ogni turno ha la traduzione', () => {
  const stages = [...readFileSync('lib/competitions.ts', 'utf8').matchAll(/stages: \['(\w+)'/g)].map((m) => m[1]);
  assert.ok(stages.length > 8);
  for (const stage of [...stages, ...Array.from({ length: 10 }, (_, i) => `ROUND_${i + 1}`)]) {
    const name = assignRounds([{ id: 1, utcDate: '2026-12-01T20:00:00Z', matchday: null, stage, home: 1, away: 2 }]).get(1)!.name!;
    assert.ok(name in EN, name);
  }
  for (const n of [2, 4, 8, 16, 32, 64]) assert.ok(roundName(n) in EN, roundName(n));
  assert.equal(en.any(COMPETITIONS.find((c) => c.code === 'EC')!.name), 'Euros');
});

test('turni e date', () => {
  assert.equal(roundText(null, 15, it), 'Giornata 15');
  assert.equal(roundText(null, 15, en), 'Matchday 15');
  assert.equal(roundText('Semifinali · andata', 40, it), 'Semifinali · andata');
  assert.equal(roundText('Semifinali · andata', 40, en), 'Semi-finals · first leg');
  assert.equal(roundText('Settimana 15–21 dic', weekOf('2026-12-17T20:00:00Z'), en), 'Week 15–21 Dec');
  assert.equal(inline(fmtDay('2026-12-19T19:00:00Z', 'it'), 'it'), 'sabato 19 dicembre');
  assert.equal(inline(fmtDay('2026-12-19T19:00:00Z', 'en'), 'en'), 'Saturday 19 December');
  assert.equal(fmtRange(['2026-12-19T19:00:00Z', '2026-12-21T19:00:00Z'], 'en'), '19 – 21 December');
  assert.deepEqual([1, 2, 3, 4, 11, 22].map((n) => ordinal(n, 'en')), ['1st', '2nd', '3rd', '4th', '11th', '22nd']);
  assert.equal(ordinal(3, 'it'), '3°');
});

test('stasera, oggi, domani: conta il giorno in Italia', () => {
  const near = (iso: string, now: string, t = it) => nearDay(iso, t, now);
  assert.equal(near('2026-12-17T19:30:00Z', '2026-12-17T08:00:00Z'), 'Stasera');
  assert.equal(near('2026-12-17T14:00:00Z', '2026-12-17T08:00:00Z'), 'Oggi');
  assert.equal(near('2026-12-18T19:00:00Z', '2026-12-17T23:30:00Z'), 'Stasera'); // in Italia è già il 18
  assert.equal(near('2026-12-18T19:00:00Z', '2026-12-17T22:30:00Z', en), 'Tomorrow');
  assert.equal(near('2026-12-19T19:00:00Z', '2026-12-17T08:00:00Z'), 'Sabato 19 dicembre');
  assert.equal(near('2027-03-28T18:00:00Z', '2027-03-27T22:30:00Z'), 'Domani'); // cambio dell'ora
});

test('vale la scelta, poi il telefono', () => {
  assert.equal(langOf('en', 'it-IT'), 'en');
  assert.equal(langOf('it', 'en-US'), 'it');
  assert.equal(langOf(undefined, 'it-IT,it;q=0.9,en;q=0.8'), 'it');
  assert.equal(langOf(undefined, 'en-GB,en;q=0.9,it;q=0.8'), 'en');
  assert.equal(langOf(undefined, 'de-DE,de'), 'en');
  assert.equal(langOf('null', null), 'it');
});

test('le notifiche escono nella lingua di chi le riceve', () => {
  assert.deepEqual(reminderText(3, 'Matchday 15', 125, 'G', en), { title: '3 predictions missing', body: 'Matchday 15: the first match starts in 2 hours · G' });
});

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

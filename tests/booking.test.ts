import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, asDay, cleanPhone, telHref } from '../lib/booking';

test('giorni', () => {
  assert.equal(asDay('2026-12-17'), '2026-12-17');
  for (const x of ['2026-02-30', '17/12/2026', '', null, '2026-13-01']) assert.equal(asDay(x), null);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-27', 2), '2027-03-29'); // ora legale in mezzo
});
test('telefono', () => {
  assert.equal(cleanPhone(' 333-123 4567 '), '333 123 4567');
  assert.equal(cleanPhone('+39 0875 12345'), '+39 0875 12345');
  assert.equal(cleanPhone('123'), null);
  assert.equal(telHref('+39 333 1'), 'tel:+393331');
});

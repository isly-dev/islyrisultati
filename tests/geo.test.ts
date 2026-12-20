import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fmtKm, km, nearest } from '../lib/geo';

const termoli = { lat: 42.0, lng: 14.99 }, vasto = { lat: 42.11, lng: 14.71 };

test('distanza e ordine dei campi', () => {
  assert.ok(Math.abs(km(termoli, vasto) - 25.8) < 1);
  const p = [{ id: 'v', ...vasto }, { id: 'x', lat: null, lng: null }, { id: 't', ...termoli }];
  assert.deepEqual(nearest(p, { lat: 42.01, lng: 14.98 }).map((x) => x.id), ['t', 'v']); // senza posizione resta fuori
  assert.equal(nearest(p, termoli, 1).length, 1);
});

test('distanza scritta', () => {
  assert.equal(fmtKm(0.04, 'it'), '100 m');
  assert.equal(fmtKm(0.83, 'it'), '800 m');
  assert.equal(fmtKm(3.42, 'it'), '3,4 km');
  assert.equal(fmtKm(3.42, 'en'), '3.4 km');
  assert.equal(fmtKm(25.8, 'it'), '26 km');
});

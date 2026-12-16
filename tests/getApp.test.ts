import assert from 'node:assert/strict';
import { test } from 'node:test';
import { offerApp } from '../lib/getApp';

const now = Date.UTC(2026, 11, 16), day = 24 * 3600 * 1000;

test("l'app si propone dal browser, non dentro l'app", () => {
  assert.equal(offerApp('/', false, 0, now), true);
  assert.equal(offerApp('/g/1/pronostici', false, 0, now), true);
  assert.equal(offerApp('/', true, 0, now), false);
});
test('mai a chi risponde a un invito, né nella pagina per scaricarla', () => {
  for (const p of ['/p/abc', '/join/abc', '/gestore/entra/abc', '/scarica']) assert.equal(offerApp(p, false, 0, now), false, p);
  assert.equal(offerApp('/partitella', false, 0, now), true);
});
test('chi la chiude la rivede dopo 7 giorni', () => {
  assert.equal(offerApp('/', false, now - 6 * day, now), false);
  assert.equal(offerApp('/', false, now - 7 * day, now), true);
});

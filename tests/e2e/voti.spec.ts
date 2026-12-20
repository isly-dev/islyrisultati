import { expect, test } from '@playwright/test';
import { admin, login, noSideScroll, phone } from './aiuti';

test('dopo la partitella: chi ha giocato si vota, le medie arrivano quando hanno votato tutti', async ({ browser }) => {
  const db = admin();
  await db.from('pitches').insert({ name: 'Campo Voti', city: 'Termoli', address: 'Via Voti 1' });
  const errors: string[] = [];

  const elena = await phone(browser);
  elena.on('pageerror', (e) => errors.push(`${new URL(elena.url()).pathname}: ${e}`));
  await elena.goto('/');
  await login(elena, `voti-${Date.now()}@isly.test`);
  await elena.getByRole('link', { name: /A calcetto/ }).click();
  await elena.getByRole('link', { name: 'Nuova partita' }).click();
  await elena.getByText('Gli amici ti vedono come').click();
  await elena.getByLabel('Il tuo nome').fill('Elena');
  await elena.getByLabel('Campo', { exact: true }).selectOption({ label: 'Campo Voti, Termoli' });
  await elena.getByRole('button', { name: 'Crea e invita' }).click();
  await expect(elena).toHaveURL(/\/p\/[0-9a-f]{16}$/);
  const link = new URL(elena.url()).pathname, code = link.split('/').pop()!;

  // Fabio risponde senza account
  const fabio = await phone(browser);
  fabio.on('pageerror', (e) => errors.push(`${new URL(fabio.url()).pathname}: ${e}`));
  await fabio.goto(link);
  await fabio.getByLabel('Il tuo nome').fill('Fabio');
  await fabio.getByRole('button', { name: 'Ci sono' }).click();
  await expect(fabio.getByRole('heading', { name: 'Ci sei!' })).toBeVisible();
  await expect(fabio.getByText('Pagelle')).toHaveCount(0);

  // la partita è finita da poco
  expect((await db.from('pickups').update({ kickoff: new Date(Date.now() - 2 * 3600_000).toISOString() }).eq('code', code)).error).toBeNull();
  await fabio.reload();
  await expect(fabio.getByText('Le medie si vedono quando votano tutti', { exact: false })).toBeVisible();
  await expect(fabio.getByRole('group', { name: 'Fabio' })).toHaveCount(0); // non ci si vota da soli
  await fabio.getByRole('group', { name: 'Elena' }).getByText('8', { exact: true }).click();
  await fabio.getByRole('button', { name: 'Salva i voti' }).click();
  await expect(fabio.getByText('Voti salvati.')).toBeVisible();
  await noSideScroll(fabio);

  await elena.reload();
  await expect(elena.getByText('1/2')).toBeVisible();
  await expect(elena.getByText('Pagelle')).toHaveCount(0); // finché non votano tutti, niente medie
  await elena.getByRole('group', { name: 'Fabio' }).getByText('7', { exact: true }).click();
  await elena.getByRole('button', { name: 'Salva i voti' }).click();

  // hanno votato tutti: le pagelle le vede anche chi non ha giocato
  const other = await phone(browser);
  await other.goto(link);
  await expect(other.getByText('Pagelle')).toBeVisible();
  const elenaRow = other.getByRole('listitem').filter({ hasText: 'Elena' }).filter({ hasText: '1 voto' });
  await expect(elenaRow).toContainText('8,0');
  await expect(elenaRow).toContainText('Migliore in campo');
  await expect(other.getByRole('listitem').filter({ hasText: 'Fabio' }).filter({ hasText: '1 voto' })).toContainText('7,0');
  await noSideScroll(other);
  expect(errors).toEqual([]);
});

import { expect, test, type Page } from '@playwright/test';
import { admin, login, noSideScroll, phone } from './aiuti';

const noErrors = (p: Page, log: string[]) => p.on('pageerror', (e) => log.push(String(e)));

test('partitella con un ospite, poi campo prenotato e confermato dal gestore', async ({ browser }) => {
  const errors: string[] = [];
  const db = admin();
  await db.from('pitches').insert({ name: 'Campo di prova', city: 'Termoli', address: 'Via Prova 1' });

  // Elena sceglie il calcetto e crea una partita
  const elena = await phone(browser);
  noErrors(elena, errors);
  await elena.goto('/');
  await login(elena, 'elena@example.com');
  await elena.getByRole('link', { name: /A calcetto/ }).click();
  await elena.getByRole('link', { name: 'Nuova partita' }).click();
  await elena.getByLabel('Il tuo nome').fill('Elena');
  await elena.getByLabel('Campo', { exact: true }).selectOption({ label: 'Campo di prova, Termoli' });
  await elena.getByRole('button', { name: 'Crea e invita' }).click();
  await expect(elena).toHaveURL(/\/p\/[0-9a-f]{16}$/);
  await expect(elena.getByText(/^1 su 10/)).toBeVisible();
  await noSideScroll(elena);
  const link = new URL(elena.url()).pathname;

  // Fabio risponde dal link senza account, e la risposta resta dopo il ricaricamento
  const fabio = await phone(browser);
  noErrors(fabio, errors);
  await fabio.goto(link);
  await expect(fabio.getByText('Elena ti invita a calcetto')).toBeVisible();
  await fabio.getByLabel('Il tuo nome').fill('Fabio');
  await fabio.getByRole('button', { name: 'Ci sono' }).click();
  await expect(fabio.getByRole('heading', { name: 'Ci sei!' })).toBeVisible();
  await fabio.reload();
  await expect(fabio.getByText(/^2 su 10/)).toBeVisible();
  await expect(fabio.getByRole('button', { name: 'Annulla la partita' })).toHaveCount(0); // solo chi organizza

  // Gino gestisce il campo: entra dall'invito, aggiunge un campo e lo rende prenotabile
  const invite = (await db.rpc('pitch_invite', { p_city: 'Termoli', p_name: 'Campo di prova' })).data as string;
  const gino = await phone(browser);
  noErrors(gino, errors);
  await gino.goto(invite);
  await login(gino, 'gino@example.com');
  await gino.getByRole('button', { name: 'Gestisco io questo campo' }).click();
  await expect(gino.getByRole('heading', { name: 'Campi e orari' })).toBeVisible();
  await gino.getByLabel('Prezzo, €').fill('50');
  await gino.getByRole('button', { name: 'Aggiungi' }).click();
  await expect(gino.getByRole('button', { name: 'Togli' })).toBeVisible();
  await gino.getByRole('button', { name: 'Salva' }).last().click();
  await expect.poll(async () => (await db.from('pitches').select('managed').eq('name', 'Campo di prova').single()).data?.managed).toBe(true);

  // Elena sposta la sua partita su un orario libero: resta in attesa del gestore
  await elena.goto(link);
  await elena.getByRole('link', { name: 'Vedi gli orari liberi' }).click();
  await elena.getByRole('button', { name: '20:00' }).click();
  await elena.getByLabel('Telefono').fill('3331234567');
  await elena.getByRole('button', { name: 'Prenota', exact: true }).click();
  await expect(elena).toHaveURL(new RegExp(`${link}$`));
  await expect(elena.getByText('In attesa del gestore')).toBeVisible();

  // Gino conferma e la partita di Elena, con Fabio ancora dentro, risulta prenotata
  await gino.goto('/gestore');
  await expect(gino.getByText('3331234567')).toBeVisible();
  await gino.getByRole('button', { name: 'Conferma', exact: true }).click();
  await expect(gino.getByRole('region', { name: 'Richieste' })).toHaveCount(0);
  await noSideScroll(gino);
  await elena.reload();
  await expect(elena.getByText('Prenotato', { exact: true })).toBeVisible();
  await expect(elena.getByText(/^2 su 10/)).toBeVisible();
  // il numero di Elena lo vede solo il gestore
  await fabio.reload();
  expect(await fabio.content()).not.toContain('3331234567');
  expect(errors).toEqual([]);
});

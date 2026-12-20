import { expect, test } from '@playwright/test';
import { admin, login, noSideScroll, phone } from './aiuti';

const rome = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date(Date.now() + days * 86_400_000));

test('il calendario del gestore: mese, giorno, prezzo di un orario, chiusure', async ({ browser }) => {
  const db = admin();
  expect((await db.from('pitches').insert({ name: 'Arena Ortona', city: 'Ortona', phone: '085 123456' })).error).toBeNull();
  const invite = (await db.rpc('pitch_invite', { p_city: 'Ortona', p_name: 'Arena Ortona' })).data as string;
  const g = await phone(browser);
  await g.goto(invite);
  await login(g, `calendario-${Date.now()}@isly.test`);
  await g.getByRole('button', { name: 'Gestisco io questo campo' }).click();
  await g.getByLabel('Prezzo, €').fill('50');
  await g.getByRole('button', { name: 'Aggiungi' }).click();
  await expect(g.getByRole('button', { name: 'Togli' })).toHaveCount(1);
  await g.getByLabel('Prezzo, €').last().fill('70');
  await g.getByRole('button', { name: 'Aggiungi' }).click();
  await expect(g.getByRole('button', { name: 'Togli' })).toHaveCount(2);
  await g.getByRole('button', { name: 'Salva' }).last().click();
  await expect(g.getByText('Salvato')).toBeVisible();
  const pitch = new URL(g.url()).searchParams.get('campo')!;

  // "Oggi", poi il mese, poi domani
  await g.goto('/gestore');
  await expect(g.getByText('partite nei prossimi 7 giorni')).toBeVisible();
  await g.getByRole('link', { name: 'Apri il calendario' }).click();
  await expect(g.getByRole('link', { name: /: 0 su 14 presi/ }).first()).toBeVisible(); // 17-24, due campi
  await noSideScroll(g);
  const tomorrow = rome(1);
  await g.goto(`/gestore/giorno?campo=${pitch}&giorno=${tomorrow}`);

  // un orario a un altro prezzo
  await g.getByRole('button', { name: '20:00, Campo 1, libero' }).click();
  await g.getByRole('button', { name: 'Cambia il prezzo' }).click();
  await g.getByLabel('Prezzo di questo orario, €').fill('75');
  await g.getByRole('button', { name: 'Salva' }).click();
  await expect(g.getByRole('button', { name: '20:00, Campo 1, libero' })).toContainText('75 €');
  // un orario chiuso
  await g.getByRole('button', { name: '21:00, Campo 1, libero' }).click();
  await g.getByRole('button', { name: 'Chiudi questo orario' }).click();
  await expect(g.getByRole('button', { name: /Chiuso/ })).toHaveCount(1);
  // una telefonata
  await g.getByRole('button', { name: '19:00, Campo 2, libero' }).click();
  await g.getByRole('button', { name: 'Segna chi ha chiamato' }).click();
  await g.getByLabel('Chi gioca').fill('Mario');
  await g.getByRole('button', { name: 'Segna' }).click();
  await expect(g.getByRole('button', { name: /Mario/ })).toBeVisible();
  await expect(g.getByText(/1 orario preso su 13\. Incasso previsto 70 €/)).toBeVisible();
  await noSideScroll(g);

  // chi gioca: il prezzo diverso si vede, l'orario chiuso no
  const p = await phone(browser);
  await p.goto(`/campi/${pitch}?giorno=${tomorrow}`);
  await expect(p.getByRole('button', { name: '20:00, 75 €' })).toBeVisible();
  await expect(p.getByRole('button', { name: '21:00' })).toHaveCount(1); // solo sul Campo 2

  // una regola: tra due giorni chiuso tutto
  const after = rome(2);
  await g.goto(`/gestore/regole?campo=${pitch}`);
  await g.getByText('Chiudi', { exact: true }).click();
  await g.getByLabel('Dal', { exact: true }).fill(after);
  await g.getByLabel('Al', { exact: true }).fill(after);
  await g.getByText('Tutto il giorno', { exact: true }).click();
  await g.getByRole('button', { name: 'Chiudi questi orari' }).click();
  await expect(g.getByRole('listitem').filter({ hasText: 'Chiuso · Tutti i campi' })).toContainText('tutto il giorno');
  await p.goto(`/campi/${pitch}?giorno=${after}`);
  await expect(p.getByText('Chiuso in questo giorno. Prova un altro.')).toBeVisible();
  // e si riapre dal giorno
  await g.goto(`/gestore/giorno?campo=${pitch}&giorno=${after}`);
  await expect(g.getByText('Giorno chiuso: chi gioca non lo vede.')).toBeVisible();
  await g.getByRole('button', { name: 'Riapri tutto il giorno' }).click();
  await expect(g.getByText('Giorno chiuso: chi gioca non lo vede.')).toHaveCount(0);
  await p.reload();
  await expect(p.getByRole('button', { name: '20:00' }).first()).toBeVisible();
});

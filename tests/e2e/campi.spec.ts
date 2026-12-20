import { expect, test } from '@playwright/test';
import { deflateSync } from 'node:zlib';
import { login, noSideScroll, phone } from './aiuti';

// una png 8x8 verde, scritta a mano: niente file nel repo
function png() {
  const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (type: string, data: Buffer) => { const t = Buffer.concat([Buffer.from(type), data]); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(t)); return Buffer.concat([len, t, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(8, 0); head.writeUInt32BE(8, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.concat(Array.from({ length: 8 }, () => Buffer.from([0, ...Array.from({ length: 8 }, () => [30, 120, 60]).flat()])));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

test('un proprietario iscrive il campo, noi lo approviamo, organizza un torneo e le squadre si iscrivono', async ({ browser }) => {
  // il proprietario: dal profilo all'iscrizione
  const owner = await phone(browser);
  await owner.goto('/gestore/nuovo');
  await login(owner, `proprietario-${Date.now()}@isly.test`);
  await expect(owner.getByRole('heading', { name: 'Iscrivi il tuo campo' })).toBeVisible();
  await owner.getByLabel('Nome del centro sportivo').fill('Arena Foggia');
  await owner.getByLabel('Città').fill('Foggia');
  await owner.getByLabel('Indirizzo').fill('Via Lunga 3');
  await owner.getByLabel('Telefono per chi gioca').fill('0881 123456');
  await owner.getByRole('region', { name: 'Mappa per scegliere il punto del campo' }).click({ position: { x: 150, y: 120 } });
  await owner.getByText('Docce', { exact: true }).click();
  await owner.getByText('Bar', { exact: true }).click();
  await owner.getByLabel(/^Descrizione/).fill('Erba nuova, due spogliatoi.');
  // due campi: uno a 5 e uno a 7
  await owner.getByLabel('Prezzo, €').fill('60');
  await owner.getByRole('button', { name: '+ Aggiungi un campo' }).click();
  await owner.getByLabel('Prezzo, €').nth(1).fill('80');
  await owner.getByLabel('Giocatori').nth(1).selectOption({ label: '7 contro 7' });
  await noSideScroll(owner);
  await owner.getByRole('button', { name: 'Iscrivi il campo' }).click();
  await expect(owner.getByText('Stiamo controllando il tuo campo.')).toBeVisible();
  const pitch = new URL(owner.url()).searchParams.get('campo')!;

  // le foto sono facoltative: ne aggiunge una
  await owner.getByRole('link', { name: 'Annuncio e foto' }).click();
  await owner.locator('input[type=file]').setInputFiles({ name: 'campo.png', mimeType: 'image/png', buffer: png() });
  await expect(owner.locator('img[src*="/storage/"]')).toHaveCount(1);
  expect((await owner.request.get(await owner.locator('img[src*="/storage/"]').getAttribute('src') as string)).ok()).toBe(true);

  // finché non è approvato non lo vede nessuno
  const player = await phone(browser);
  await player.goto('/campi?citta=Foggia');
  await expect(player.getByText('Arena Foggia')).toHaveCount(0);
  expect((await player.goto(`/campi/${pitch}`))!.status()).toBe(404);

  // l'amministratore lo controlla
  const admin = await phone(browser);
  await admin.goto('/admin');
  await login(admin, 'admin@isly.test');
  await expect(admin.getByRole('heading', { name: 'Arena Foggia' })).toBeVisible();
  await admin.getByRole('button', { name: 'Approva' }).click();
  await expect(admin.getByText('Nessun campo da controllare.')).toBeVisible();
  // chi non è amministratore non entra
  await owner.goto('/admin');
  await expect(owner.getByText('Questa pagina è solo per chi amministra Isly Calcio.')).toBeVisible();
  await expect(owner.getByRole('button', { name: 'Approva' })).toHaveCount(0);

  // ora si vede, con servizi e foto
  await player.goto('/campi?citta=Foggia');
  await expect(player.getByRole('article').first()).toContainText('Docce · Bar');
  await player.goto(`/campi/${pitch}`);
  await expect(player.getByRole('list', { name: "Cosa c'è" })).toContainText('Docce');
  await expect(player.getByText('Erba nuova, due spogliatoi.')).toBeVisible();
  await expect(player.getByText("Questo campo non si prenota ancora dall'app.")).toHaveCount(0); // orari liberi da subito
  await owner.goto(`/gestore/impostazioni?campo=${pitch}`);
  await expect(owner.getByLabel('Nome', { exact: true })).toHaveCount(2);
  await expect(owner.getByLabel('Nome', { exact: true }).nth(1)).toHaveValue('Campo 2');

  // il torneo
  await owner.goto(`/gestore/tornei?campo=${pitch}`);
  await owner.getByLabel('Nome del torneo').fill('Coppa Foggia');
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  await owner.getByLabel('Inizia', { exact: true }).fill(day(10));
  await owner.getByLabel('Finisce').fill(day(11));
  await owner.getByLabel('Iscrizioni fino al').fill(day(8));
  await owner.getByLabel('Quante squadre').fill('2');
  await owner.getByLabel('Quota, €').fill('40');
  await owner.getByRole('button', { name: 'Crea il torneo' }).click();
  await expect(owner).toHaveURL(/\/tornei\/[0-9a-f-]{36}$/);
  const cup = owner.url();

  // una squadra si iscrive; il telefono lo vede solo il campo
  await player.goto(cup);
  await expect(player.getByText('40 € a squadra, al campo')).toBeVisible();
  await player.getByRole('link', { name: 'Entra e iscrivi la squadra' }).click();
  await login(player, `capitano-${Date.now()}@isly.test`);
  await player.getByLabel('Nome della squadra').fill('Leoni');
  await player.getByLabel('Capitano').fill('Pino');
  await player.getByLabel('Telefono').fill('333 1234567');
  await player.getByRole('button', { name: 'Iscrivi la squadra' }).click();
  await expect(player.getByText('La tua squadra è iscritta.', { exact: false })).toBeVisible();
  await expect(player.getByRole('listitem').filter({ hasText: 'Leoni' })).not.toContainText('333');
  await noSideScroll(player);
  await owner.reload();
  await expect(owner.getByRole('listitem').filter({ hasText: 'Leoni' })).toContainText('333 1234567');
  await player.goto('/');
  await expect(player.getByRole('region', { name: 'Tornei' })).toContainText('Coppa Foggia');
});

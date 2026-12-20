import { expect, test, type Page } from '@playwright/test';
import { admin, login, noSideScroll, phone } from './aiuti';

const noErrors = (p: Page, log: string[]) => p.on('pageerror', (e) => log.push(`${new URL(p.url()).pathname}: ${e}`));

test('si sceglie la città e si vedono i campi sulla mappa, anche senza account', async ({ browser }) => {
  await admin().from('pitches').insert([
    { name: 'Campo Nord', city: 'Vasto', address: 'Via Nord 1', phone: '0873 111222', lat: 42.11, lng: 14.7 },
    { name: 'Campo Sud', city: 'Vasto', address: 'Via Sud 2', lat: 42.1, lng: 14.71 },
    { name: 'Campo Altrove', city: 'Larino', address: 'Via Altrove 3' },
  ]);
  const p = await phone(browser);
  await p.route('https://tile.openstreetmap.org/**', (r) => r.abort()); // i test non usano la rete
  await p.goto('/campi');
  await p.getByRole('link', { name: 'Vasto' }).click();
  const map = p.getByRole('region', { name: 'Mappa dei campi di Vasto' });
  await expect(map.getByRole('button', { name: /Campo (Nord|Sud)/ })).toHaveCount(2);
  await expect(p.getByText('Campo Altrove')).toHaveCount(0);
  await expect(p.getByRole('link', { name: 'Chiama' })).toHaveAttribute('href', 'tel:0873111222');
  await map.getByRole('button', { name: 'Campo Nord' }).click();
  await map.getByRole('link', { name: 'Campo Nord ›' }).click();
  await expect(p).toHaveURL(/#campo-/);
  await noSideScroll(p);
});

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
  if (process.env.FOTO) await elena.waitForTimeout(600); // fine dell'animazione
  if (process.env.FOTO) await elena.screenshot({ path: 'foto/nuova.png', fullPage: true });
  await elena.getByText('Gli amici ti vedono come').click();
  await elena.getByLabel('Il tuo nome').fill('Elena');
  await elena.getByLabel('Campo', { exact: true }).selectOption({ label: 'Campo di prova, Termoli' });
  await elena.getByRole('button', { name: 'Crea e invita' }).click();
  await expect(elena).toHaveURL(/\/p\/[0-9a-f]{16}$/);
  await expect(elena.getByText(/^1 su 10/)).toBeVisible();
  await noSideScroll(elena);
  const link = new URL(elena.url()).pathname;

  // il campo c'è anche da soli: Elena tocca una maglia vuota e mette Nico in quel posto, poi invita Olga
  const field = elena.getByRole('list', { name: 'In campo' });
  const shirts = field.getByRole('listitem');
  await expect(field.getByRole('button')).toHaveCount(9);
  await shirts.nth(8).getByRole('button').click();
  await elena.getByLabel('Nome del giocatore').fill('Nico');
  if (process.env.FOTO) { await elena.waitForTimeout(300); await elena.screenshot({ path: 'foto/aggiungi.png' }); }
  await elena.getByRole('button', { name: 'Aggiungi subito' }).click();
  await expect(shirts.nth(8)).toHaveText('Nico');
  await expect(shirts.nth(0)).toHaveText('Elena'); // gli altri non si spostano
  await shirts.nth(5).getByRole('button').click();
  await elena.getByLabel('Nome del giocatore').fill('Olga');
  await elena.getByRole('button', { name: 'Manda un invito' }).click();
  await elena.getByRole('button', { name: 'Olga viene', exact: true }).click();
  await expect(shirts.nth(5)).toHaveText('Olga');
  if (process.env.FOTO) for (const s of ['notte', 'giorno', 'tabellone']) { await elena.evaluate((x) => { document.documentElement.dataset.theme = x; scrollTo(0, 0); }, s); await elena.waitForTimeout(400); await elena.screenshot({ path: `foto/campo-${s}.png` }); }
  await elena.getByText('Togli qualcuno').click();
  for (const n of ['Nico', 'Olga']) { await elena.getByRole('button', { name: `Togli ${n}` }).click(); await expect(elena.getByRole('button', { name: `Togli ${n}` })).toHaveCount(0); }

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
  await expect(fabio.getByRole('list', { name: 'In campo' }).getByRole('button')).toHaveCount(0);
  await expect(fabio.getByRole('button', { name: 'Annulla la partita' })).toHaveCount(0); // solo chi organizza

  // Elena invita Gianmarco per nome: lui si fa chiamare Totti10, ma lei sa chi è
  for (const n of ['Gianmarco', 'Luca']) {
    await elena.getByLabel('Invita un amico per nome').fill(n);
    await elena.getByRole('button', { name: 'Invita', exact: true }).click();
    await expect(elena.getByRole('button', { name: `Manda il link a ${n}` })).toBeVisible();
  }
  if (process.env.FOTO) await elena.screenshot({ path: 'foto/inviti.png', fullPage: true });
  const personal = (await db.from('pickup_invites').select('token').eq('name', 'Gianmarco').single()).data!.token as string;
  const totti = await phone(browser);
  noErrors(totti, errors);
  await totti.goto(`${link}?per=${personal}`);
  await expect(totti.getByLabel('Il tuo nome')).toHaveValue('Gianmarco');
  await expect(totti.getByRole('button', { name: 'Ci sono' })).toBeInViewport(); // si risponde senza scorrere
  if (process.env.FOTO) await totti.screenshot({ path: 'foto/invitato.png' });
  await totti.getByLabel('Il tuo nome').fill('Totti10');
  await totti.getByRole('button', { name: 'Non posso' }).click();
  await expect(totti.getByRole('heading', { name: 'Non ci sei' })).toBeVisible();
  await elena.reload();
  await expect(elena.getByText('Totti10 (Gianmarco)').first()).toBeVisible();
  await expect(elena.getByRole('button', { name: 'Manda il link a Gianmarco' })).toHaveCount(0);
  await elena.getByRole('button', { name: 'Luca viene', exact: true }).click(); // l'ha detto a voce
  await expect(elena.getByText(/^3 su 10/)).toBeVisible();
  await fabio.reload();
  expect(await fabio.content()).not.toContain('Gianmarco');

  // Elena cambia ora e posto: Fabio resta dentro
  await elena.getByRole('link', { name: 'Cambia giorno, ora o campo' }).click();
  await expect(elena.getByRole('button', { name: '20:30' })).toHaveAttribute('aria-pressed', 'true');
  await elena.getByRole('button', { name: '21:30' }).click();
  await elena.getByRole('button', { name: 'Altro giorno' }).click();
  await elena.getByLabel('Altro giorno').last().fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10));
  if (process.env.FOTO) await elena.screenshot({ path: 'foto/modifica.png', fullPage: true });
  await elena.getByRole('button', { name: 'Salva' }).click();
  await expect(elena.getByText(/^Partita cambiata/)).toBeVisible();
  await expect(elena.getByRole('main').getByText(/21:30/)).toBeVisible();
  await expect(elena.getByRole('listitem').filter({ hasText: 'Fabio' }).first()).toBeVisible();
  if (process.env.FOTO) await elena.screenshot({ path: 'foto/partita.png', fullPage: true });
  await fabio.goto(`${link}/modifica`); // solo chi organizza
  await expect(fabio).toHaveURL(new RegExp(`${link}$`));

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
  await expect(elena.getByText(/^3 su 10/)).toBeVisible();
  // prenotato: per cambiare bisogna prima disdire
  await elena.goto(`${link}/modifica`);
  await expect(elena.getByText(/prima disdicilo/)).toBeVisible();
  await expect(elena.getByRole('button', { name: 'Salva' })).toHaveCount(0);
  // il numero di Elena lo vede solo il gestore
  await fabio.reload();
  expect(await fabio.content()).not.toContain('3331234567');
  expect(errors).toEqual([]);
});

test('chi vuole solo prenotare: dal campo alla prenotazione, entrando a metà', async ({ browser }) => {
  const db = admin();
  const { data: pitch } = await db.from('pitches').insert({ name: 'Campo Solo', city: 'Guglionesi', address: 'Via Sola 1', phone: '0875 123456', managed: true, auto_confirm: true }).select('id').single();
  expect((await db.from('courts').insert({ pitch_id: pitch!.id, name: 'Campo 1', size: 10, price: 50 })).error).toBeNull();
  expect((await db.from('pitches').insert({ name: 'Al telefono', city: 'Guglionesi', phone: '0875 654321' })).error).toBeNull();

  const p = await phone(browser);
  await p.goto('/campi?citta=Guglionesi');
  await expect(p.getByRole('heading', { name: 'Prenota un campo' })).toBeVisible();
  await expect(p.getByRole('article').first()).toContainText('Campo Solo'); // prima quello che si prenota da qui
  await expect(p.getByRole('link', { name: 'Chiama per prenotare' })).toHaveAttribute('href', 'tel:0875654321');
  if (process.env.FOTO) await p.screenshot({ path: 'foto/campi.png', fullPage: true });
  await p.getByRole('link', { name: 'Vedi gli orari liberi' }).click();
  await p.locator('a[href*="giorno="]').nth(1).click();
  await expect(p).toHaveURL(/giorno=/);
  await p.getByRole('button', { name: '20:00' }).click();
  await p.getByRole('link', { name: 'Entra e prenota' }).click();
  await login(p, 'solo@example.com');
  await expect(p.getByRole('button', { name: '20:00' })).toHaveAttribute('aria-pressed', 'true');
  await p.getByLabel('Telefono').fill('3339876543');
  await p.getByRole('button', { name: 'Prenota', exact: true }).click();
  await expect(p).toHaveURL(/\/p\/[0-9a-f]{16}$/);
  await expect(p.getByText('Prenotato', { exact: true })).toBeVisible();
  // lo stesso campo dal modulo: il calendario al posto dell'ora, e l'orario preso non si tocca
  await p.goto('/partitella/nuova');
  await p.getByLabel('Campo', { exact: true }).selectOption({ label: 'Campo Solo, Guglionesi (si prenota qui)' });
  await expect(p.getByRole('button', { name: '20:00, occupato' })).toBeDisabled();
  await p.getByRole('button', { name: '21:00' }).click();
  await p.getByLabel('Telefono').fill('3339876543');
  if (process.env.FOTO) await p.screenshot({ path: 'foto/calendario.png' });
  await p.getByRole('button', { name: 'Prenota', exact: true }).click();
  await expect(p).toHaveURL(/\/p\/[0-9a-f]{16}$/);
  await expect(p.getByText('Prenotato', { exact: true })).toBeVisible();
  await p.goto('/');
  await expect(p.getByRole('link', { name: /Campo Solo.*Prenotato/ }).first()).toBeVisible();
  if (process.env.FOTO) await p.screenshot({ path: 'foto/solo.png' });
  await p.getByRole('link', { name: /Prenota un campo/ }).first().click();
  await expect(p).toHaveURL(/\/campi$/);
  await noSideScroll(p);
});

test('rigioca: la partita di prima, una settimana dopo', async ({ browser }) => {
  const db = admin(), p = await phone(browser);
  await p.goto('/partitella/nuova');
  await login(p, 'rigioca@example.com');
  await p.getByLabel('Campo', { exact: true }).selectOption('altro');
  await p.getByLabel('Dove si gioca').fill('Oratorio');
  await p.getByRole('button', { name: '21:30' }).click();
  await p.getByText('7', { exact: true }).click();
  await p.getByRole('button', { name: 'Crea e invita' }).click();
  await expect(p).toHaveURL(/\/p\/[0-9a-f]{16}$/);
  const old = new URL(p.url()).pathname, code = old.slice(3);
  await p.goto('/');
  await expect(p.getByRole('link', { name: 'Rigioca' })).toHaveCount(0); // deve ancora giocarsi
  const { data } = await db.from('pickups').select('kickoff').eq('code', code).single();
  const back = (days: number) => new Date(+new Date(data!.kickoff) - days * 86_400_000).toISOString();
  expect((await db.from('pickups').update({ kickoff: back(4), created_at: back(8) }).eq('code', code)).error).toBeNull();

  await p.goto(old);
  await expect(p.getByRole('link', { name: 'Rigioca la settimana prossima' })).toBeVisible();
  // fischio finale: chi organizza segna il risultato, e lo ritrova in home
  await p.getByLabel('Chiari').fill('4');
  await p.getByLabel('Scuri').fill('2');
  await p.getByRole('button', { name: 'Salva il risultato' }).click();
  await expect(p.getByText('Chiari 4–2 Scuri')).toBeVisible();
  await p.goto('/');
  await expect(p.getByRole('region', { name: 'Ultimi risultati' })).toContainText('4–2');
  if (process.env.FOTO) await p.screenshot({ path: 'foto/rigioca-home.png' });
  await p.getByRole('link', { name: 'Rigioca' }).click();
  await expect(p.getByRole('button', { name: '21:30' })).toHaveAttribute('aria-pressed', 'true');
  await expect(p.getByLabel('Dove si gioca')).toHaveValue('Oratorio');
  if (process.env.FOTO) { await p.waitForTimeout(600); await p.screenshot({ path: 'foto/rigioca.png', fullPage: true }); }
  await p.getByRole('button', { name: 'Crea e invita' }).click();
  await expect(p).toHaveURL(/\/p\/[0-9a-f]{16}$/);
  expect(new URL(p.url()).pathname).not.toBe(old);
  await expect(p.getByText(/^1 su 14/)).toBeVisible();
  const { data: now } = await db.from('pickups').select('kickoff').eq('code', new URL(p.url()).pathname.slice(3)).single();
  expect(+new Date(now!.kickoff) - +new Date(back(4))).toBe(7 * 86_400_000);
  await p.goto('/');
  await expect(p.getByRole('link', { name: 'Rigioca' })).toHaveCount(0); // già rifatta
});

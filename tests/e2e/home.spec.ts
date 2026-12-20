import { expect, test } from '@playwright/test';
import { admin, login, noSideScroll, phone } from './aiuti';

test('dalla pagina iniziale: pronostico, partita in diretta, calcetto e codice', async ({ browser, request }) => {
  expect((await request.get('/api/sync?code=SA', { headers: { Authorization: 'Bearer e2e' } })).ok()).toBe(true);
  const db = admin(), HOUR = 3600_000;
  // le altre prove spostano queste partite: si riparte da orari noti
  const set = async (id: number, v: object) => expect((await db.from('matches').update(v).eq('id', id)).error).toBeNull();
  const clean = { status: 'TIMED', home_score: null, away_score: null, live_home: null, live_away: null, live_status: null, live_minute: null };
  for (const [i, id] of [1000, 1001, 1002].entries()) await set(id, { ...clean, kickoff: new Date(Date.now() + (i + 1) * HOUR).toISOString() });

  const p = await phone(browser);
  await p.goto('/');
  await login(p, 'home@example.com');
  await p.getByLabel('Ho un codice invito').fill('sbagliato');
  await p.getByRole('button', { name: 'Entra' }).click();
  await expect(p.getByText('Codice invito non valido')).toBeVisible();
  await p.goto('/nuovo');
  await p.getByLabel('Nome del gioco').fill('Lega di casa');
  await p.getByRole('button', { name: 'Crea gratis' }).click();
  await expect(p).toHaveURL(/\/g\//);
  const group = new URL(p.url()).pathname.split('/')[2];

  // pronostico senza entrare: salvato, e compare la partita dopo
  await p.goto('/');
  const lega = p.getByRole('region', { name: 'Lega di casa' });
  await expect(lega.getByText('3 pronostici da fare')).toBeVisible();
  const milan = lega.getByRole('group', { name: 'Gol Milan' });
  await milan.getByRole('button', { name: 'Più' }).click();
  await milan.getByRole('button', { name: 'Più' }).click();
  await lega.getByRole('group', { name: 'Gol Lazio' }).getByRole('button', { name: 'Più' }).click();
  await lega.getByRole('button', { name: 'Salva 2–1' }).click();
  await expect(lega.getByText('Salvato: Milan – Lazio 2–1')).toBeVisible();
  await expect(lega.getByText('2 pronostici da fare')).toBeVisible();
  await expect(milan).toHaveCount(0);
  await expect(lega.getByRole('button', { name: 'Salva 0–0' })).toBeEnabled();
  const pred = async () => (await db.from('predictions').select('home, away, matchday, is_joker').eq('group_id', group).eq('match_id', 1000).single()).data;
  expect(await pred()).toEqual({ home: 2, away: 1, matchday: 1, is_joker: false });
  await p.waitForTimeout(2500); // il tempo di collegarsi alla diretta

  // la partita inizia: risultato e minuto compaiono da soli
  await set(1000, { kickoff: new Date(Date.now() - 0.5 * HOUR).toISOString(), live_home: 0, live_away: 0, live_status: 'IN_PLAY', live_minute: "30'" });
  await expect(lega.getByText("In diretta, 30'")).toBeVisible();
  await expect(lega.getByText('Tu hai detto 2–1. Sei ancora in piedi.')).toBeVisible();
  await set(1000, { live_minute: "31'" });
  await expect(lega.getByText("In diretta, 31'")).toBeVisible();
  await set(1000, { live_away: 2, live_minute: "32'" });
  await expect(lega.getByText('Tu hai detto 2–1. Sei fuori.')).toBeVisible();
  if (process.env.FOTO) await p.screenshot({ path: 'foto/live-notte.png' });

  // calcetto: si invita da qui, e chi aveva detto no ci ripensa con un tocco
  await p.goto('/partitella/nuova');
  await p.getByText('Gli amici ti vedono come').click();
  await p.getByLabel('Il tuo nome').fill('Casa');
  await p.getByRole('button', { name: 'Crea e invita' }).click();
  await expect(p).toHaveURL(/\/p\//);
  await p.goto('/');
  await expect(p.getByText('1/10')).toBeVisible();
  await expect(p.getByRole('button', { name: 'Invita su WhatsApp' })).toBeVisible();
  await noSideScroll(p);
  if (process.env.FOTO) {
    await p.setViewportSize({ width: 390, height: 1150 });
    for (const s of ['notte', 'giorno', 'tabellone']) { await p.evaluate((x) => { document.documentElement.dataset.theme = x; }, s); await p.waitForTimeout(400); await p.screenshot({ path: `foto/home-${s}.png` }); }
    await set(1000, { ...clean, status: 'FINISHED', home_score: 1, away_score: 2 }); await p.goto('/'); await p.waitForTimeout(500); await p.screenshot({ path: 'foto/todo-notte.png' });
  }
  const user = (await db.from('profiles').select('id').eq('username', 'home').single()).data!.id;
  expect((await db.from('pickup_players').update({ going: false }).eq('user_id', user)).error).toBeNull();
  await p.goto('/');
  await expect(p.getByText(/Hai detto che non vieni/)).toBeVisible();
  await p.getByRole('button', { name: 'Ci sono' }).click();
  await expect(p.getByRole('button', { name: 'Invita su WhatsApp' })).toBeVisible();

  // tanti giochi: calcetto e pronostici separati, sotto il primo gli altri dello stesso tipo
  const when = (d: number) => new Date(Date.now() + d * 24 * HOUR).toISOString();
  for (const d of [3, 4, 5, 6, 7]) expect((await db.rpc('pickup_create', { p_owner: user, p_name: 'Casa', p_kickoff: when(d), p_size: 10, p_pitch: null, p_place: `Campo ${d}`, p_price: null })).error).toBeNull();
  for (const n of ['Lega due', 'Lega tre']) {
    await p.goto('/nuovo');
    await p.getByLabel('Nome del gioco').fill(n);
    await p.getByRole('button', { name: 'Crea gratis' }).click();
    await expect(p).toHaveURL(/\/g\//);
  }
  await p.goto('/');
  await expect(p.getByRole('button', { name: 'Invita su WhatsApp' })).toHaveCount(1);
  const calcetto = p.getByRole('region', { name: 'Le mie partite' }), pronostici = p.getByRole('region', { name: 'Pronostici' });
  // le altre sono chiuse in una riga, e i pronostici che mancano si vedono lo stesso
  await expect(p.getByRole('link', { name: 'Calcetto con gli amici' })).toHaveCount(0);
  await expect(calcetto.getByText('Campo 3')).toBeHidden();
  const others = pronostici.locator('summary');
  await expect(others).toContainText('Altre 2 leghe');
  await expect(others).toContainText(/\d+ pronostici da fare/);
  if (process.env.FOTO) for (const s of ['notte', 'giorno', 'tabellone']) { await p.evaluate((x) => { document.documentElement.dataset.theme = x; }, s); await p.waitForTimeout(500); await p.screenshot({ path: `foto/tanti-${s}.png`, fullPage: true }); }
  await others.click();
  await expect(calcetto.getByText('Lega due')).toHaveCount(0);
  await expect(pronostici.getByRole('link', { name: /^Lega/ })).toHaveCount(3);
  await expect(pronostici.getByText('Campo 3')).toHaveCount(0);
  const more = calcetto.getByText('Altre 5 partite');
  await expect(p.getByText('Campo 7')).toBeHidden();
  await noSideScroll(p);
  await more.click();
  await expect(p.getByText('Campo 7')).toBeVisible();
});

test('campi vicini: con un tocco si usa la posizione, e la volta dopo non si chiede più', async ({ browser }) => {
  const db = admin();
  expect((await db.from('pitches').insert([
    { name: 'Arena Lucera', city: 'Lucera', lat: 41.505, lng: 15.335 },
    { name: 'Sporting Lucera', city: 'Lucera' },
  ])).error).toBeNull();
  const ctx = await browser.newContext({ geolocation: { latitude: 41.5, longitude: 15.33 }, permissions: ['geolocation'] });
  const p = await ctx.newPage();
  await p.goto('/');
  await login(p, `vicini-${Date.now()}@isly.test`);
  const campi = p.getByRole('region', { name: /^Campi a / });
  await expect(campi).toBeVisible(); // senza posizione: la città di partenza
  await campi.getByRole('button', { name: 'Usa la mia posizione' }).click();
  const vicini = p.getByRole('region', { name: 'Campi vicini' });
  await expect(vicini.getByRole('link', { name: /Arena Lucera/ })).toContainText('700 m');
  await expect(vicini).not.toContainText('Sporting Lucera'); // senza posizione: non si sa dove sia
  await noSideScroll(p);
  await p.reload();
  await expect(p.getByRole('region', { name: 'Campi vicini' })).toBeVisible();
  await ctx.close();
});

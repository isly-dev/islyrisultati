import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { admin, login, noSideScroll, phone } from './aiuti';

/** Scrive una giornata intera col tastierino: le caselle avanzano da sole. */
async function typeAll(page: Page, digits: string) {
  await page.getByRole('button', { name: 'Gol Milan' }).click();
  const pad = page.getByRole('dialog', { name: 'Tastierino' });
  for (const d of digits) await pad.getByRole('button', { name: d, exact: true }).click();
  await expect(pad).toBeHidden();
}

test('il giro completo con due giocatori', async ({ browser, request }) => {
  expect((await request.get('/api/sync')).status()).toBe(401);
  const sync = () => request.get('/api/sync?code=SA', { headers: { Authorization: 'Bearer e2e' } });
  expect(await (await sync()).json()).toMatchObject({ ok: true, results: [{ matches: 9, teams: 6 }] });

  // Anna entra e crea il gioco
  const anna = await phone(browser);
  await anna.goto('/');
  await login(anna, 'anna@example.com');
  await expect(anna.getByRole('heading', { name: 'Come vuoi giocare?' })).toBeVisible();
  await noSideScroll(anna);
  await anna.getByRole('link', { name: 'Ai risultati' }).click();
  await anna.getByLabel('Nome del gioco').fill('Lega del bar');
  await anna.getByRole('button', { name: 'Crea gratis' }).click();
  await expect(anna.getByRole('heading', { name: 'Giornata 1' })).toBeVisible();
  const base = new URL(anna.url()).pathname;
  const groupId = base.split('/')[2];

  // Bruno entra dal link d'invito, passando dal login
  await anna.goto(`${base}/gruppo`);
  const { data: group } = await admin().from('groups').select('invite_code').eq('id', groupId).single();
  await expect(anna.getByText(group!.invite_code)).toBeVisible();
  const bruno = await phone(browser);
  await bruno.goto(`/join/${group!.invite_code}`);
  await login(bruno, 'bruno@example.com');
  await expect(bruno).toHaveURL(new RegExp(`${base}$`));

  // scontri diretti e coppa dalla prima giornata. Avvio e annullo più volte: la pagina deve
  // aggiornarsi sempre da sola (con un loading.tsx restava vecchia una volta su due)
  await anna.reload();
  for (let i = 0; i < 6; i++) {
    await anna.getByRole('button', { name: 'Avvia' }).first().click();
    await expect(anna.getByText('Attivi da: Giornata 1')).toBeVisible();
    if (i < 5) await anna.getByRole('button', { name: 'Annulla' }).click();
    if (i < 5) await expect(anna.getByText('Attivi da: Giornata 1')).toBeHidden();
  }
  await anna.getByRole('button', { name: 'Avvia' }).click();
  await expect(anna.getByText('Iniziata da: Giornata 1')).toBeVisible();

  // pronostici col tastierino e Jolly
  await anna.goto(`${base}/pronostici`);
  await typeAll(anna, '211000');
  await anna.getByRole('button', { name: 'Jolly ×2' }).first().click();
  await anna.getByRole('button', { name: 'Salva pronostici' }).click();
  await expect(anna.getByText('Salvati 3 pronostici')).toBeVisible();
  await expect(anna.getByRole('button', { name: 'Tutto salvato' })).toBeVisible();

  // un pronostico si può togliere: resta vuoto anche dopo il ricaricamento
  await anna.getByRole('button', { name: 'Gol Napoli' }).click();
  const pad = anna.getByRole('dialog', { name: 'Tastierino' });
  await pad.getByRole('button', { name: 'Canc' }).click();
  await pad.getByRole('button', { name: 'Canc' }).click();
  await pad.getByRole('button', { name: 'Fatto' }).click();
  await anna.getByRole('button', { name: 'Salva pronostici' }).click();
  await expect(anna.getByRole('button', { name: 'Tutto salvato' })).toBeVisible();
  await anna.reload();
  await expect(anna.getByText('2/3 inseriti')).toBeVisible();
  await anna.getByRole('button', { name: 'Gol Juventus' }).click();
  for (const d of '00') await pad.getByRole('button', { name: d, exact: true }).click();
  await anna.getByRole('button', { name: 'Salva pronostici' }).click();
  await expect(anna.getByRole('button', { name: 'Tutto salvato' })).toBeVisible();

  await bruno.goto(`${base}/pronostici`);
  await typeAll(bruno, '100111');
  await bruno.getByRole('button', { name: 'Salva pronostici' }).click();
  await expect(bruno.getByText('Salvati 3 pronostici')).toBeVisible();

  // prima del fischio d'inizio Bruno non vede i pronostici di Anna
  await bruno.goto(`${base}/panoramica`);
  await bruno.getByRole('button', { name: /anna/ }).click();
  await expect(bruno.getByRole('dialog', { name: 'Schedina' }).getByText('?', { exact: true })).toHaveCount(3);

  // domanda bonus
  await anna.goto(`${base}/bonus`);
  await anna.getByPlaceholder('Chi vince lo scudetto?').fill('Chi vince lo scudetto?');
  await anna.locator('input[name=deadline]').fill('2099-01-01T20:00');
  await anna.getByRole('button', { name: 'Aggiungi domanda' }).click();
  await expect(anna.getByText('+10')).toBeVisible();
  await bruno.goto(`${base}/bonus`);
  await bruno.getByPlaceholder('La tua risposta').fill('inter');
  await bruno.getByRole('button', { name: 'Invia' }).click();
  await expect(bruno.getByRole('button', { name: 'Cambia' })).toBeVisible();

  // la giornata finisce: la pagina già aperta si aggiorna da sola, senza ricaricare
  await anna.goto(`${base}/panoramica?g=1`);
  await expect(anna.getByRole('listitem').filter({ hasText: 'anna' })).not.toContainText('14');
  await anna.waitForTimeout(2000); // il tempo di collegarsi alla diretta
  await request.get('http://127.0.0.1:3199/finisci');
  expect(await (await sync()).json()).toMatchObject({ ok: true, results: [{ changed: 3 }] });
  await anna.getByRole('button', { name: 'Giornata', exact: true }).click();
  await expect(anna.getByRole('listitem').filter({ hasText: 'anna' })).toContainText('14', { timeout: 15_000 });
  expect(await (await sync()).json()).toMatchObject({ results: [{ changed: 0 }] });

  // Anna: esatto col Jolly 8 + differenza 3 + differenza 3 = 14. Bruno: 3 + 0 + 4 = 7.
  await bruno.goto(`${base}/panoramica?g=1`);
  await expect(bruno.getByRole('listitem').filter({ hasText: 'anna' })).toContainText('14');
  await bruno.getByRole('button', { name: /anna/ }).click();
  await expect(bruno.getByRole('dialog', { name: 'Schedina' }).getByText('?', { exact: true })).toHaveCount(0);
  await anna.goto(`${base}/classifica`);
  await expect(anna.getByText('Davanti di 7 su bruno')).toBeVisible();
  await anna.getByRole('link', { name: 'Coppa' }).click();
  await expect(anna.getByText('Vincitore della coppa')).toBeVisible();
  await expect(anna.getByText(/^(14–7|7–14)$/)).toBeVisible();
  await anna.getByRole('link', { name: 'Scontri diretti' }).click();
  await expect(anna.getByRole('row', { name: /anna/ })).toContainText('3');

  // scade la domanda, l'admin dà la soluzione e Bruno passa in testa
  await admin().from('bonus_questions').update({ deadline: new Date(Date.now() - 1000).toISOString() }).eq('group_id', groupId);
  await anna.goto(`${base}/bonus`);
  await anna.getByPlaceholder('Soluzione (alternative con |)').fill('FC Inter|Inter');
  await anna.getByRole('button', { name: 'OK' }).click();
  await expect(anna.getByText('inter · giusta')).toBeVisible();
  await bruno.goto(`${base}/classifica`);
  await expect(bruno.getByText('Davanti di 3 su anna')).toBeVisible();

  await anna.goto(`${base}/statistiche`);
  await expect(anna.getByText('100%')).toBeVisible();

  for (const p of ['', '/pronostici', '/panoramica', '/classifica', '/gruppo', '/bonus', '/statistiche']) {
    await anna.goto(base + p);
    await noSideScroll(anna);
  }

  // il blocco sta nel database: nemmeno chiamando le API si tocca una partita iniziata
  const cookies = (await bruno.context().cookies()).filter((c) => /auth-token(\.\d+)?$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name));
  const session = JSON.parse(Buffer.from(cookies.map((c) => c.value).join('').replace('base64-', ''), 'base64url').toString());
  const api = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${session.access_token}` } },
  });
  const mine = () => api.from('predictions').update({ match_id: 1010 }).eq('match_id', 1000).eq('user_id', session.user.id);
  expect((await mine()).error?.message).toContain('non si può spostare');
  const late = await api.from('predictions').update({ home: 2, away: 1 }).eq('match_id', 1000).eq('user_id', session.user.id);
  expect(late.error?.message).toContain('già iniziata');
});

test('un codice sbagliato dà un errore in italiano', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('La tua email').fill('carla@example.com');
  await page.getByRole('button', { name: 'Entra' }).click();
  await page.getByPlaceholder('000000').fill('000000');
  await page.getByRole('button', { name: 'Conferma codice' }).click();
  await expect(page.getByText('Codice non valido o scaduto')).toBeVisible();
});

test('un link email non valido torna al login e lo spiega', async ({ page }) => {
  await page.goto('/auth/callback?code=sbagliato&next=/%5Cexample.com');
  await expect(page).toHaveURL('/login?errore=link&next=%2F');
  await expect(page.getByText('usa il codice')).toBeVisible();
});

test('lega a settimane: Serie A, Coppa Italia e solo le squadre di Serie A; poi si cambia e si elimina', async ({ browser, request }) => {
  const sync = (code: string) => request.get(`/api/sync?code=${code}`, { headers: { Authorization: 'Bearer e2e' } });
  expect((await (await sync('SA')).json()).ok).toBe(true); // salva anche le squadre di Serie A (football-data + ESPN)
  expect(await (await sync('CI')).json()).toMatchObject({ ok: true, results: [{ matches: 2 }] });

  const dario = await phone(browser);
  await dario.goto('/');
  await login(dario, 'dario@example.com');
  await dario.getByRole('link', { name: 'Ai risultati' }).click();
  await dario.getByLabel('Nome del gioco').fill('Settimana del bar');
  await dario.getByRole('button', { name: 'Italia' }).click();
  await dario.getByText('Scegli tu le competizioni').click();
  await expect(dario.getByRole('checkbox', { name: 'Coppa Italia' })).toBeChecked();
  await expect(dario.getByLabel('Partite di quali squadre')).toHaveValue('SA');
  await expect(dario.getByText('Un turno a settimana')).toBeVisible();
  await dario.getByRole('button', { name: 'Crea gratis' }).click();
  await expect(dario.getByRole('heading', { name: /^Settimana / })).toBeVisible();
  const base = new URL(dario.url()).pathname;

  // Partite della lega: tutte le sue competizioni
  await dario.getByRole('link', { name: /Partite e risultati/ }).click();
  await expect(dario.getByRole('heading', { name: 'Coppa Italia' }).first()).toBeVisible();
  await expect(dario.getByRole('heading', { name: 'Serie A' }).first()).toBeAttached();
  await dario.goto(base);

  // l'elenco in pagina iniziale, già visto prima di creare la lega, la mostra subito
  await dario.getByRole('button', { name: /cambia gioco/ }).click();
  await expect(dario.getByRole('dialog').getByRole('link', { name: /Settimana del bar/ })).toBeVisible();
  await dario.getByRole('button', { name: 'Chiudi' }).click();
  await dario.getByRole('link', { name: 'Isly Calcio' }).click();
  await expect(dario.getByRole('link', { name: /Settimana del bar/ })).toBeVisible();
  await dario.getByRole('link', { name: 'Impostazioni' }).click();
  await dario.getByLabel('Nome', { exact: true }).fill('Dario B');
  await dario.getByRole('button', { name: 'Salva' }).first().click();
  await expect.poll(async () => (await admin().from('profiles').select('id').eq('username', 'Dario B')).data?.length).toBe(1);
  await noSideScroll(dario);
  await dario.goto('/');
  await dario.getByRole('button', { name: 'Codice invito' }).click();
  await dario.getByLabel('Codice invito').fill('sbagliato');
  await dario.getByRole('button', { name: 'Entra' }).click();
  await expect(dario).toHaveURL(/errore=/);
  await expect(dario.getByLabel('Codice invito')).toBeVisible(); // il modulo resta aperto con l'errore

  // la settimana della Coppa Italia: c'è la Juventus, non la partita tra squadre di Serie C
  await dario.goto(`${base}/pronostici`);
  const coppa = dario.locator('.ticket', { hasText: 'Pro Vercelli' });
  for (let i = 0; i < 4 && !(await coppa.count()); i++) await dario.getByRole('link', { name: 'Giornata successiva' }).click();
  await expect(coppa).toBeVisible();
  await expect(coppa).toContainText('Coppa Italia');
  await expect(dario.getByText('Alessandria')).toHaveCount(0);
  await expect(dario.getByText('Roma', { exact: true })).toBeVisible(); // Serie A nella stessa settimana
  await coppa.getByRole('button', { name: 'Gol Juventus' }).click();
  const pad = dario.getByRole('dialog', { name: 'Tastierino' });
  await pad.getByRole('button', { name: '2', exact: true }).click();
  await pad.getByRole('button', { name: '1', exact: true }).click();
  if (await pad.isVisible()) await pad.getByRole('button', { name: 'Fatto' }).click();
  await dario.getByRole('button', { name: 'Salva pronostici' }).click();
  await expect(dario.getByText(/Salvati 1 pronostic/)).toBeVisible();

  // il database salva il pronostico nel turno della settimana, non nella giornata della coppa
  const { data: p } = await admin().from('predictions').select('matchday').eq('match_id', 901).single();
  expect(p!.matchday).toBeGreaterThan(100);

  // l'admin rinomina e riporta la lega alla sola Serie A: si torna alle giornate
  await dario.goto(`${base}/gruppo`);
  await dario.getByLabel('Nome della lega').fill('Settimana italiana');
  await dario.getByRole('button', { name: 'Salva impostazioni' }).click();
  await expect(dario.getByRole('heading', { name: 'Settimana italiana' })).toBeVisible();
  // le schede precaricate non devono mostrare il nome vecchio
  await dario.locator('nav').last().getByRole('link', { name: 'Home' }).click();
  await expect(dario).toHaveURL(base);
  await expect(dario.getByText('Settimana italiana').first()).toBeVisible();
  await expect(dario.getByText('Settimana del bar')).toHaveCount(0);
  await dario.locator('nav').last().getByRole('link', { name: 'Gruppo' }).click();
  await expect(dario).toHaveURL(`${base}/gruppo`);
  await dario.getByText('Scegli tu le competizioni').click();
  for (const c of ['Coppa Italia', 'Champions League', 'Europa League', 'Conference League']) {
    const box = dario.getByRole('checkbox', { name: c });
    if (await box.isChecked()) await box.uncheck();
  }
  await dario.getByLabel('Partite di quali squadre').selectOption('');
  await dario.getByRole('button', { name: 'Salva competizioni' }).click();
  await expect(dario.getByText('Competizioni aggiornate.')).toBeVisible();
  await expect(dario.getByText('A giornate', { exact: true })).toBeVisible();
  await dario.goto(`${base}/pronostici`);
  await expect(dario.getByText(/^Giornata \d/)).toBeVisible();

  // ora la lega ha solo la Serie A: le partite di coppa spariscono anche da Partite
  await dario.goto(`${base}/partite`);
  await expect(dario.getByRole('listitem').first()).toBeAttached();
  await expect(dario.getByText('Coppa Italia')).toHaveCount(0);

  // eliminare: serve scrivere ELIMINA
  await dario.goto(`${base}/gruppo`);
  await dario.getByLabel('Scrivi ELIMINA per confermare').fill('elimina');
  await dario.getByRole('button', { name: 'Elimina per sempre' }).click();
  await expect(dario).toHaveURL('/');
  await expect(dario.getByText('Settimana italiana')).toHaveCount(0);
  expect((await admin().from('groups').select('id').eq('name', 'Settimana italiana')).data).toEqual([]);
});

test('il fischio finale di ESPN è ufficiale, anche se football-data è in ritardo', async ({ request }) => {
  const sync = async (q: string) => (await request.get(`/api/sync?${q}`, { headers: { Authorization: 'Bearer e2e' } })).json();
  const roma = async () => (await admin().from('matches').select('status, home_score, away_score').eq('id', 1011).single()).data;
  await request.get('http://127.0.0.1:3199/fischio');
  expect((await sync('code=SA')).ok).toBe(true);
  expect(await roma()).toEqual({ status: 'TIMED', home_score: null, away_score: null });
  expect((await sync('live=1')).results).toContainEqual({ code: 'SA', live: 1 });
  expect(await roma()).toEqual({ status: 'FINISHED', home_score: 2, away_score: 0 });
  // football-data la dà ancora da giocare: il risultato resta
  expect(await sync('code=SA')).toMatchObject({ ok: true, results: [{ changed: 0 }] });
  expect(await roma()).toEqual({ status: 'FINISHED', home_score: 2, away_score: 0 });
});

test('toccando una partita si vede chi ha segnato, i rigori e i cartellini', async ({ page, request }) => {
  // senza accesso i dettagli non si leggono
  expect((await request.get('/api/partite/1011', { maxRedirects: 0 })).status()).toBe(307);
  await page.goto('/login');
  await login(page, `dettagli-${Date.now()}@isly.test`);
  await expect(page.getByRole('link', { name: /Partite e risultati/ })).toBeVisible();
  await page.goto('/partite?c=SA');
  await page.getByRole('button', { name: /Roma.*2–0.*Juventus/ }).click();
  for (const [who, what, when] of [['Paulo Dybala', 'Gol su rigore', "12'"], ['Dusan Vlahovic', 'Rigore sbagliato', "20'"], ['Weston McKennie', 'Ammonizione', "31'"], ['Kenan Yildiz', 'VAR: gol annullato', "25'"], ['Possesso palla', '58%', '42%'], ['Tiri in porta', '7', '3']]) {
    await expect(page.getByText(who)).toBeVisible();
    await expect(page.getByText(what, { exact: true })).toBeVisible();
    await expect(page.getByText(when, { exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: /Roma.*2–0.*Juventus/ }).click();
  await expect(page.getByText('Paulo Dybala')).toHaveCount(0);
});

test("dal browser si invita a scaricare l'app, e si può chiudere", async ({ page }) => {
  await page.goto('/login');
  const strip = page.getByRole('complementary', { name: "Scarica l'app" });
  await strip.getByRole('link', { name: "Scarica l'app" }).click();
  await expect(page).toHaveURL(/\/scarica$/);
  await expect(strip).toHaveCount(0);
  await page.goto('/login?next=%2Fjoin%2Fabc');
  await page.waitForLoadState('networkidle');
  await expect(strip).toHaveCount(0);
  await page.goto('/campi');
  await strip.getByRole('button', { name: /Nascondi/ }).click();
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(strip).toHaveCount(0);
});

test('le partite di un campionato: risultati, orari e turni, senza una lega', async ({ page }) => {
  await page.goto('/login');
  await login(page, `partite-${Date.now()}@isly.test`);
  await page.getByRole('link', { name: /Partite e risultati/ }).click();
  await expect(page.getByRole('heading', { name: 'Partite' })).toBeVisible();
  await expect(page.getByRole('listitem').first()).toBeVisible();
  await expect(page.locator('#adesso')).toBeInViewport();
  await page.getByRole('link', { name: /^Coppa Italia/ }).click();
  await expect(page).toHaveURL(/c=CI/);
  await page.goto('/partite?c=NIENTE');
  await expect(page.getByRole('listitem').first()).toBeVisible();
});

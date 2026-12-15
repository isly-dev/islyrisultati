import { expect, test, type Browser, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const MAILPIT = 'http://127.0.0.1:54324/api/v1';
const admin = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function codeFor(email: string) {
  let code: string | undefined;
  await expect.poll(async () => {
    const list = await (await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    if (!list.messages?.length) return undefined;
    const mail = await (await fetch(`${MAILPIT}/message/${list.messages[0].ID}`)).json();
    code = mail.Text.match(/\b\d{6}\b/)?.[0];
    return code;
  }, { message: `codice per ${email}` }).toBeTruthy();
  return code!;
}

async function login(page: Page, email: string) {
  // via le email delle esecuzioni precedenti, o si legge un codice vecchio
  await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${email}`)}`, { method: 'DELETE' });
  await page.getByLabel('La tua email').fill(email);
  await page.getByRole('button', { name: 'Entra' }).click();
  await page.getByPlaceholder('000000').fill(await codeFor(email));
  await page.getByRole('button', { name: 'Conferma codice' }).click();
}

const phone = async (browser: Browser) => (await browser.newContext()).newPage();

/** Scrive una giornata intera col tastierino: le caselle avanzano da sole. */
async function typeAll(page: Page, digits: string) {
  await page.getByRole('button', { name: 'Gol Milan' }).click();
  const pad = page.getByRole('dialog', { name: 'Tastierino' });
  for (const d of digits) await pad.getByRole('button', { name: d, exact: true }).click();
  await expect(pad).toBeHidden();
}

async function noSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), page.url()).toBeLessThanOrEqual(0);
}

test('il giro completo con due giocatori', async ({ browser, request }) => {
  expect((await request.get('/api/sync')).status()).toBe(401);
  const sync = () => request.get('/api/sync?code=SA', { headers: { Authorization: 'Bearer e2e' } });
  expect(await (await sync()).json()).toMatchObject({ ok: true, results: [{ matches: 9, teams: 6 }] });

  // Anna entra e crea il gioco
  const anna = await phone(browser);
  await anna.goto('/');
  await login(anna, 'anna@example.com');
  await expect(anna.getByRole('heading', { name: 'I miei giochi' })).toBeVisible();
  await noSideScroll(anna);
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
  await expect(bruno.getByText('chiuso', { exact: true })).toHaveCount(3);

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
  await expect(anna.getByRole('row', { name: /anna/ })).not.toContainText('14');
  await anna.waitForTimeout(2000); // il tempo di collegarsi alla diretta
  await request.get('http://127.0.0.1:3199/finisci');
  expect(await (await sync()).json()).toMatchObject({ ok: true, results: [{ changed: 3 }] });
  await expect(anna.getByRole('row', { name: /anna/ })).toContainText('14', { timeout: 15_000 });
  expect(await (await sync()).json()).toMatchObject({ results: [{ changed: 0 }] });

  // Anna: esatto col Jolly 8 + differenza 3 + differenza 3 = 14. Bruno: 3 + 0 + 4 = 7.
  await bruno.goto(`${base}/panoramica?g=1`);
  await expect(bruno.getByText('chiuso', { exact: true })).toHaveCount(0);
  await expect(bruno.getByRole('row', { name: /anna/ })).toContainText('14');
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

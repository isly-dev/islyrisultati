import { expect, test, type Page } from '@playwright/test';
import { admin, login, noSideScroll } from './aiuti';

// parole che in inglese non devono comparire da nessuna parte
const ITALIAN = /\b(giornata|partit[ae]|pronostic[oi]|classifica|punti|giocator[ei]|esatt[oi]|squadr[ae]|campo|campi|scegli|salva|chiudi|nessun[oa]?|ancora|della|degli|sono|lega|settimana|gennaio|dicembre|sabato|domenica|lunedì|venerdì)\b/i;

async function english(p: Page) {
  const text = await p.evaluate(() => [document.body.innerText, document.title, ...[...document.querySelectorAll('[aria-label],[placeholder]')].map((e) => `${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('placeholder') ?? ''}`)].join('\n'));
  expect(text.match(ITALIAN)?.[0], `italiano in ${p.url()}`).toBeUndefined();
  await expect(p.locator('html')).toHaveAttribute('lang', 'en');
  await noSideScroll(p);
}

test('con il telefono in inglese tutta l\'app è in inglese, e si può cambiare', async ({ browser, request }) => {
  await request.get('/api/sync?code=SA', { headers: { Authorization: 'Bearer e2e' } });
  const p = await (await browser.newContext({ locale: 'en-GB' })).newPage();
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.route('https://tile.openstreetmap.org/**', (r) => r.abort());

  await p.goto('/login');
  await english(p);
  for (const path of ['/scarica', '/campi']) { await p.goto(path); await english(p); }
  await p.goto('/login');
  await login(p, 'emma@example.com');
  await expect(p.getByRole('heading', { name: 'How do you want to play?' })).toBeVisible();
  await english(p);

  await p.getByRole('link', { name: 'Predict scores' }).click();
  await p.getByLabel('Game name').fill('Pub');
  await english(p);
  await p.getByRole('button', { name: 'Create for free' }).click();
  await expect(p.getByRole('heading', { name: /^Matchday \d+$/ })).toBeVisible();
  const base = new URL(p.url()).pathname;
  for (const path of ['', '/pronostici', '/panoramica', '/panoramica/in-piedi', '/classifica', '/classifica?tab=h2h', '/classifica?tab=coppa', '/gruppo', '/statistiche', '/bonus', '/partite']) {
    await p.goto(base + path);
    await english(p);
  }
  const { data: m } = await admin().from('matches').select('id').eq('competition', 'SA').limit(1).single();
  await p.goto(`${base}/panoramica/${m!.id}`);
  await english(p);
  for (const path of ['/', '/partite', '/partitella', '/partitella/nuova', '/impostazioni', '/pagina-che-non-esiste']) { await p.goto(path); await english(p); }

  // una partitella, e l'errore scritto dal database
  await p.goto('/partitella/nuova');
  await p.getByText('Friends see you as').click();
  await p.getByLabel('Your name').fill('Emma');
  await p.getByRole('button', { name: 'Create and invite' }).click();
  await expect(p.getByRole('heading', { name: 'You\'re in!' })).toBeVisible();
  await english(p);
  await p.goto(`/?errore=`);
  await p.getByRole('button', { name: 'Invite code' }).click();
  await p.getByPlaceholder('a1b2c3d4').fill('zzzz');
  await p.getByRole('button', { name: 'Continue' }).click();
  await expect(p.getByText('Invalid invite code')).toBeVisible();

  // la scelta vince sul telefono, vale subito e resta anche per le notifiche
  const lang = async () => (await admin().from('profiles').select('push_prefs').eq('username', 'emma').single()).data?.push_prefs;
  await p.goto('/impostazioni');
  await p.getByRole('button', { name: 'Italiano' }).click();
  await expect(p.getByRole('heading', { name: 'Impostazioni' })).toBeVisible();
  expect(await lang()).toMatchObject({ lang: 'it', results: true });
  await p.reload();
  await expect(p.locator('html')).toHaveAttribute('lang', 'it');
  await p.getByRole('button', { name: 'English' }).click();
  await expect(p.getByRole('heading', { name: 'Settings' })).toBeVisible();
  expect(await lang()).toMatchObject({ lang: 'en' });
  expect(errors).toEqual([]);
});

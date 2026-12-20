import { expect, test } from '@playwright/test';
import { admin, login, phone } from './aiuti';

test('il minuto cambia senza ricaricare; un gol ricarica e riprepara Pronostici e Classifica', async ({ browser, request }) => {
  expect((await request.get('/api/sync?code=SA', { headers: { Authorization: 'Bearer e2e' } })).ok()).toBe(true);
  const set = async (v: object) => expect((await admin().from('matches').update(v).eq('id', 1000)).error).toBeNull();
  await set({ status: 'IN_PLAY', kickoff: new Date(Date.now() - 30 * 60_000).toISOString(), home_score: null, away_score: null, live_home: 0, live_away: 0, live_status: 'IN_PLAY', live_minute: "30'" });

  const page = await phone(browser);
  await page.goto('/');
  await login(page, 'minuto@example.com');
  await page.getByRole('link', { name: 'Ai risultati' }).click();
  await page.getByLabel('Nome del gioco').fill('Lega del minuto');
  await page.getByRole('button', { name: 'Crea gratis' }).click();
  await expect(page).toHaveURL(/\/g\/[^/]+$/);
  const base = new URL(page.url()).pathname;
  await page.goto(`${base}/pronostici?g=1`);
  await expect(page.getByText("In corso · 30' 0–0")).toBeVisible();
  await page.waitForTimeout(3000); // il tempo di collegarsi alla diretta

  const asked: string[] = [];
  page.on('request', (r) => { if (r.headers().rsc) asked.push(new URL(r.url()).pathname); });

  await set({ live_minute: "31'" }); // il primo avviso di una partita ricarica sempre
  await expect(page.getByText("In corso · 31' 0–0")).toBeVisible();
  await page.waitForTimeout(4000);

  asked.length = 0;
  await set({ live_minute: "32'" });
  await expect(page.getByText("In corso · 32' 0–0")).toBeVisible();
  await page.waitForTimeout(3000);
  expect(asked).toEqual([]);

  await set({ live_home: 1, live_minute: "33'" });
  await expect(page.getByText("In corso · 33' 1–0")).toBeVisible();
  const tabs = [`${base}/pronostici`, `${base}/classifica`];
  await expect.poll(() => tabs.filter((t) => !asked.includes(t))).toEqual([]);
  await page.waitForTimeout(4000);
  // solo le due schede più aperte: le altre si caricano al tocco
  expect([...new Set(asked)].sort()).toEqual([...tabs].sort());

  asked.length = 0;
  await page.getByRole('link', { name: 'Classifica', exact: true }).click();
  await expect(page).toHaveURL(`${base}/classifica`);
  expect(asked).not.toContain(`${base}/classifica`);
});

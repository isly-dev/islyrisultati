import { expect, type Browser, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const MAILPIT = 'http://127.0.0.1:54324/api/v1';
export const admin = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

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

export async function login(page: Page, email: string) {
  // via le email delle esecuzioni precedenti, o si legge un codice vecchio
  await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${email}`)}`, { method: 'DELETE' });
  await page.getByLabel(/^(La tua email|Your email)$/).fill(email);
  await page.getByRole('button', { name: /^(Entra|Continue)$/ }).click();
  await page.getByPlaceholder('000000').fill(await codeFor(email));
  await page.getByRole('button', { name: /^(Conferma codice|Confirm code)$/ }).click();
}

export const phone = async (browser: Browser) => {
  const context = await browser.newContext();
  // senza, il pannello di condivisione del Mac si apre davvero e blocca la pagina
  await context.addInitScript(() => { navigator.share = async () => {}; });
  return context.newPage();
};

export async function noSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), page.url()).toBeLessThanOrEqual(0);
}

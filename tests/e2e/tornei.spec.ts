import { expect, test } from '@playwright/test';
import { admin, login, noSideScroll, phone } from './aiuti';

test('torneo a gironi: sorteggio, risultati, fase finale ai rigori', async ({ browser }) => {
  const db = admin();
  expect((await db.from('pitches').insert({ name: 'Arena Vasto', city: 'Vasto', phone: '0873 123456' })).error).toBeNull();
  const invite = (await db.rpc('pitch_invite', { p_city: 'Vasto', p_name: 'Arena Vasto' })).data as string;
  const g = await phone(browser);
  g.on('dialog', (d) => d.accept());
  await g.goto(invite);
  await login(g, `tornei-${Date.now()}@isly.test`);
  await g.getByRole('button', { name: 'Gestisco io questo campo' }).click();
  await expect(g).toHaveURL(/campo=/);
  const pitch = new URL(g.url()).searchParams.get('campo')!;

  await g.goto(`/gestore/tornei?campo=${pitch}`);
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  await g.getByLabel('Nome del torneo').fill('Coppa Vasto');
  await g.getByLabel('Inizia', { exact: true }).fill(day(10));
  await g.getByLabel('Iscrizioni fino al').fill(day(8));
  await g.getByText('Gironi e fase finale').click();
  await g.getByLabel('Quanti gironi').selectOption('2');
  await g.getByLabel('Passano per girone').selectOption('1');
  await noSideScroll(g);
  await g.getByRole('button', { name: 'Crea il torneo' }).click();
  await expect(g).toHaveURL(/\/tornei\/[0-9a-f-]{36}$/);
  const id = g.url().split('/').pop()!;

  // quattro squadre
  for (const n of ['Leoni', 'Tigri', 'Aquile', 'Lupi']) {
    const u = await db.auth.admin.createUser({ email: `${n.toLowerCase()}-${Date.now()}@isly.test`, email_confirm: true });
    expect((await db.rpc('tournament_join', { p_user: u.data.user!.id, p_id: id, p_team: n, p_name: 'Cap', p_phone: '333 1234567' })).error).toBeNull();
  }
  await g.reload();
  await g.getByRole('button', { name: 'Sorteggia e fai il calendario' }).click();
  await expect(g.getByText('Girone A', { exact: true })).toBeVisible();
  await expect(g.getByText('Girone B', { exact: true })).toBeVisible();
  await expect(g.getByRole('button', { name: '1ª girone A – 1ª girone B: modifica' })).toBeVisible();
  await expect(g.getByRole('button', { name: 'Togli' })).toHaveCount(0); // con il calendario le squadre non cambiano

  // il promemoria del giro orario trova la partita che inizia tra un'ora
  const soon = (await db.from('tournament_matches').select('id').eq('tournament_id', id).eq('stage', 'girone').limit(1)).data![0].id;
  await db.from('tournament_matches').update({ starts_at: new Date(Date.now() + 3600_000).toISOString() }).eq('id', soon);
  const job = await (await g.request.get('/api/reminders', { headers: { Authorization: 'Bearer e2e' } })).json();
  expect(job).toMatchObject({ ok: true, tournament: 1 });
  await db.from('tournament_matches').update({ starts_at: null }).eq('id', soon);

  // i gironi: vince chi gioca in casa
  const dialog = g.getByRole('dialog');
  for (let i = 0; i < 2; i++) {
    await g.getByRole('button', { name: /: modifica$/ }).filter({ hasText: 'da fissare' }).first().click();
    await dialog.getByLabel('Giorno e ora').fill(`${day(10)}T18:00`);
    await dialog.locator('input[name=casa]').fill('2');
    await dialog.locator('input[name=fuori]').fill('0');
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(dialog).toBeHidden();
  }
  await g.getByRole('button', { name: 'Manda le prime alla fase finale' }).click();
  await expect(g.getByText('Classifiche cambiate? Rifai la fase finale.')).toBeVisible();
  const final = g.getByRole('button', { name: /^(Leoni|Tigri|Aquile|Lupi) – (Leoni|Tigri|Aquile|Lupi): modifica$/ }).last();
  await expect(final).toBeVisible();

  // la finale finisce pari: servono i rigori
  await final.click();
  await dialog.locator('input[name=casa]').fill('1');
  await dialog.locator('input[name=fuori]').fill('1');
  await dialog.locator('input[name=rigori_casa]').fill('4');
  await dialog.locator('input[name=rigori_fuori]').fill('3');
  await dialog.getByRole('button', { name: 'Salva' }).click();
  await expect(g.getByText('Vince il torneo')).toBeVisible();
  await expect(g.getByText('rig. 4–3')).toBeVisible();
  await noSideScroll(g);

  // chi guarda vede classifiche e tabellone, senza poter cambiare niente
  const p = await phone(browser);
  await p.goto(`/tornei/${id}`);
  await expect(p.getByText('Vince il torneo')).toBeVisible();
  await expect(p.getByRole('table')).toHaveCount(2);
  await expect(p.getByRole('button', { name: /modifica/ })).toHaveCount(0);
  await noSideScroll(p);
});

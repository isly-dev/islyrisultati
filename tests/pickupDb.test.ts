import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Pickup } from '../lib/pickup';
import { localDb } from './localDb';

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

test('partitelle nel database', async (t) => {
  const { db, user } = await localDb();
  const anna = await user('anna@example.com'), bruno = await user('bruno@example.com');
  await db.exec('set role service_role'); // come il server
  const create = async (owner = anna, when = day(2)) =>
    (await db.query<{ c: string }>('select pickup_create($1,$2,$3,10,null,$4,60) c', [owner, 'Anna', when, 'Campetto'])).rows[0].c;
  const get = async (code: string) => (await db.query<{ p: Pickup }>('select pickup_get($1) p', [code])).rows[0].p;
  const say = (code: string, u: string | null, g: string | null, name: string, yes = true) => db.query('select pickup_answer($1,$2,$3,$4,$5)', [code, u, g, name, yes]);

  await t.test('chi crea è il primo in campo, il codice è lungo', async () => {
    const code = await create();
    assert.match(code, /^[0-9a-f]{16}$/);
    const p = await get(code);
    assert.deepEqual(p.players.map((x) => [x.name, x.going]), [['Anna', true]]);
    assert.equal(p.place, 'Campetto');
    await assert.rejects(create(anna, day(-1)), /futuro/);
  });

  await t.test('un ospite risponde, cambia idea e torna in fondo alla fila', async () => {
    const code = await create(), g1 = randomUUID(), g2 = randomUUID();
    await say(code, null, g1, 'Ugo'); await say(code, null, g2, 'Pia');
    await say(code, null, g1, 'Ugo B');
    assert.deepEqual((await get(code)).players.map((x) => x.name), ['Anna', 'Ugo B', 'Pia']); // il nome nuovo non fa perdere il posto
    await say(code, null, g1, 'Ugo', false); await say(code, null, g1, 'Ugo');
    assert.deepEqual((await get(code)).players.map((x) => x.name), ['Anna', 'Pia', 'Ugo']);
    await assert.rejects(say(code, null, null, 'Nessuno'), /riconoscerti/);
  });

  await t.test('l\'ospite che poi entra con l\'account resta una persona sola', async () => {
    const code = await create(), g = randomUUID();
    await say(code, null, g, 'Bruno'); await say(code, bruno, g, 'Bruno');
    const p = await get(code);
    assert.equal(p.players.length, 2);
    assert.equal(p.players[1].user_id, bruno);
    assert.equal(p.players[1].guest_id, null);
    const mine = (await db.query<{ m: Pickup[] }>('select pickup_mine($1) m', [bruno])).rows[0].m;
    assert.deepEqual(mine.map((x) => x.code), [code]);
  });

  await t.test('solo chi organizza toglie, sposta e annulla', async () => {
    const code = await create();
    await db.query('select pickup_add($1,$2,$3)', [code, anna, 'Zio']);
    const zio = (await get(code)).players[1].id;
    for (const [q, args] of [
      ['select pickup_add($1,$2,$3)', [code, bruno, 'X']], ['select pickup_remove($1,$2,$3)', [code, bruno, zio]],
      ['select pickup_set($1,$2,true,null)', [code, bruno]], ['select pickup_sides($1,$2,$3)', [code, bruno, '{}']],
    ] as [string, unknown[]][]) await assert.rejects(db.query(q, args), /Solo chi organizza/);
    await db.query('select pickup_sides($1,$2,$3)', [code, anna, JSON.stringify({ [zio]: 1 })]);
    assert.equal((await get(code)).players[1].side, 1);
    await db.query('select pickup_remove($1,$2,$3)', [code, anna, zio]);
    await db.query('select pickup_set($1,$2,true,true)', [code, anna]);
    const p = await get(code);
    assert.deepEqual([p.players.length, p.booked, p.cancelled], [1, true, true]);
    await assert.rejects(say(code, null, randomUUID(), 'Tardi'), /annullata/);
  });

  await t.test('dal calcio d\'inizio non si risponde più, e le risposte hanno un limite', async () => {
    const code = await create();
    for (let i = 0; i < 59; i++) await say(code, null, randomUUID(), `n${i}`);
    await assert.rejects(say(code, null, randomUUID(), 'uno di troppo'), /Troppe/);
    await db.query('update pickups set kickoff = now() where code = $1', [code]);
    await assert.rejects(say(code, anna, null, 'Anna', false), /già iniziata/);
  });

  await t.test('dalle API pubbliche si vedono i campi, mai le partitelle', async () => {
    const code = await create();
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      assert.equal((await db.query('select * from pitches')).rows.length, 5);
      for (const q of ['select * from pickups', 'select * from pickup_players', `select pickup_get('${code}')`, `select pickup_mine('${anna}')`,
        `select pickup_answer('${code}', '${anna}', null, 'Falso', false)`, `select pickup_set('${code}', '${anna}', null, true)`]) {
        await assert.rejects(db.query(q), /permission denied/, `${role}: ${q}`);
      }
      await assert.rejects(db.query("insert into pitches (name, city) values ('Finto', 'Termoli')"), /permission denied/);
    }
  });
  await db.close();
});

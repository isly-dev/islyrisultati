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

  await t.test('chi organizza cambia la partita e le risposte restano', async () => {
    const code = await create(), then = day(5);
    await say(code, null, randomUUID(), 'Ugo');
    await db.query('select pickup_set($1,$2,true,null)', [code, anna]);
    const edit = async (who: string, when: string, place: string, price: number | null = 70) =>
      (await db.query<{ m: boolean }>('select pickup_edit($1,$2,$3,14,null,$4,$5) m', [code, who, when, place, price])).rows[0].m;
    const before = (await get(code)).kickoff;
    assert.equal(await edit(anna, before, 'Campetto'), false); // solo i giocatori: niente avvisi, resta prenotato
    assert.deepEqual([(await get(code)).booked, (await get(code)).size, (await get(code)).price], [true, 14, 60]); // stesso campo, stesso prezzo
    assert.equal(await edit(anna, then, 'Altrove', null), true);
    const p = await get(code);
    assert.deepEqual([+new Date(p.kickoff), p.place, p.price, p.booked], [+new Date(then), 'Altrove', null, false]);
    assert.deepEqual(p.players.map((x) => [x.name, x.going]), [['Anna', true], ['Ugo', true]]);
    await assert.rejects(edit(bruno, then, 'Altrove'), /Solo chi organizza/);
    await assert.rejects(edit(anna, day(-1), 'Altrove'), /futuro/);
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(edit(anna, then, 'Altrove'), /permission denied/);
    }
    await db.exec('set role service_role');
  });

  await t.test('invito per nome: si sa chi ha risposto, e il link vale per il primo', async () => {
    const code = await create(), totti = randomUUID(), altro = randomUUID();
    const invite = async (name: string, who = anna) => (await db.query<{ k: string }>('select pickup_invite($1,$2,$3) k', [code, who, name])).rows[0].k;
    const invites = async (who = anna) => (await db.query<{ i: { token: string; name: string; player: string | null }[] }>('select pickup_invited($1,$2) i', [code, who])).rows[0].i;
    const by = (k: string, g: string | null, name: string, yes: boolean, u: string | null = null) => db.query('select pickup_answer($1,$2,$3,$4,$5,$6)', [code, u, g, name, yes, k]);
    const nameOf = async (k: string) => (await db.query<{ n: string | null }>('select pickup_invite_name($1,$2) n', [code, k])).rows[0].n;
    const whoIs = async (k: string) => (await invites()).find((i) => i.token === k)!.player; // per codice: creati nello stesso istante, l'ordine può variare
    const gian = await invite('Gianmarco'), zio = await invite('Zio'), via = await invite('Via');
    await assert.rejects(invite('X', bruno), /Solo chi organizza/);
    assert.deepEqual(await invites(bruno), []); // i nomi li vede solo chi organizza
    assert.equal(await nameOf(gian), 'Gianmarco');

    await by(gian, null, 'Anna', true, anna); // chi organizza prova il link: non lo consuma
    assert.equal(await whoIs(gian), null);
    await by(gian, totti, 'Totti10', false);
    const t10 = (await get(code)).players.find((x) => x.name === 'Totti10')!;
    assert.deepEqual([await whoIs(gian), t10.going], [t10.id, false]);
    assert.equal(await nameOf(gian), null);
    await by(gian, altro, 'Altro', true); // link inoltrato: è un'altra persona
    assert.equal(await whoIs(gian), t10.id);
    assert.equal((await get(code)).players.find((x) => x.name === 'Totti10')!.going, false);

    await db.query('select pickup_say($1,$2,$3,true)', [code, anna, zio]);
    await db.query('select pickup_say($1,$2,$3,false)', [code, anna, zio]); // già segnato: non si doppia
    assert.deepEqual((await get(code)).players.filter((x) => x.name === 'Zio').map((x) => x.going), [true]);
    await assert.rejects(db.query('select pickup_uninvite($1,$2,$3)', [code, bruno, via]), /Solo chi organizza/);
    await db.query('select pickup_uninvite($1,$2,$3)', [code, anna, via]);
    await db.query('select pickup_remove($1,$2,$3)', [code, anna, t10.id]); // tolto il giocatore, sparisce anche l'invito
    assert.deepEqual((await invites()).map((i) => i.name), ['Zio']);
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      for (const q of ['select * from pickup_invites', `select pickup_invited('${code}','${anna}')`, `select pickup_say('${code}','${anna}','${zio}',false)`]) await assert.rejects(db.query(q), /permission denied/);
    }
    await db.exec('set role service_role');
  });

  await t.test('il posto toccato sul campo: aggiunto a mano, invitato, e azzerato rifacendo le squadre', async () => {
    const code = await create(), gian = randomUUID();
    const at = async () => (await get(code)).players.map((x) => [x.name, x.side, x.spot]);
    await db.query('select pickup_add($1,$2,$3,1,0)', [code, anna, 'Zio']);
    const inv = async (name: string, spot: number) => (await db.query<{ k: string }>('select pickup_invite($1,$2,$3,0,$4) k', [code, anna, name, spot])).rows[0].k;
    const g = await inv('Gianmarco', 4), no = await inv('Ugo', 3), voce = await inv('Pia', 2);
    await db.query('select pickup_answer($1,null,$2,$3,true,$4)', [code, gian, 'Totti10', g]);
    await db.query('select pickup_answer($1,null,$2,$3,false,$4)', [code, randomUUID(), 'Ugo', no]);
    await db.query('select pickup_say($1,$2,$3,true)', [code, anna, voce]);
    assert.deepEqual(await at(), [['Anna', null, null], ['Zio', 1, 0], ['Totti10', 0, 4], ['Ugo', null, null], ['Pia', 0, 2]]);
    await assert.rejects(db.query('select pickup_add($1,$2,$3,0,11)', [code, anna, 'Fuori']), /check/);
    await assert.rejects(db.query('select pickup_add($1,$2,$3,0,1)', [code, bruno, 'X']), /Solo chi organizza/);
    const id = (await get(code)).players[0].id;
    await db.query('select pickup_sides($1,$2,$3,$4)', [code, anna, JSON.stringify({ [id]: 0 }), JSON.stringify({ [id]: 1 })]);
    assert.deepEqual((await at())[0], ['Anna', 0, 1]);
    await db.query('select pickup_sides($1,$2,$3)', [code, anna, JSON.stringify({ [id]: 1 })]);
    assert.deepEqual((await at()).map((x) => x[2]), [null, null, null, null, null]);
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
  await t.test('fischio finale: solo chi organizza, solo da quando è iniziata, e finisce negli ultimi risultati', async () => {
    await db.exec('reset role'); await db.exec('set role service_role');
    const code = await create(), late = await create(anna, day(1));
    const score = (c: string, owner: string, a: number | null, b: number | null) => db.query('select pickup_score($1,$2,$3,$4)', [c, owner, a, b]);
    await assert.rejects(score(code, anna, 4, 2), /non è ancora iniziata/);
    await db.exec('reset role');
    await db.query("update pickups set kickoff = now() - interval '2 hours' where code = $1", [code]);
    await db.exec('set role service_role');
    await assert.rejects(score(code, bruno, 4, 2), /Solo chi organizza/);
    await score(code, anna, 4, 2);
    assert.deepEqual((await get(code)).score, [4, 2]);
    await assert.rejects(score(code, anna, 4, null), /check/);
    const mine = (await db.query<{ r: Pickup[] }>('select pickup_results($1) r', [anna])).rows[0].r;
    assert.deepEqual(mine.map((x) => x.code), [code]);
    assert.equal((await db.query<{ r: Pickup[] }>('select pickup_results($1) r', [bruno])).rows[0].r.length, 0); // bruno non c'era
    await score(code, anna, null, null);
    assert.equal((await get(code)).score, null);
    assert.equal((await get(late)).score, null);
  });

  await db.close();
});

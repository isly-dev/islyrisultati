import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { localDb } from './localDb';

test('voti dopo la partitella', async (t) => {
  const { db, user } = await localDb();
  const anna = await user('anna@example.com'), bruno = await user('bruno@example.com');
  await db.exec('set role service_role');
  const one = async <T = any>(q: string, a: unknown[] = []) => Object.values((await db.query<any>(q, a)).rows[0])[0] as T;
  const code = await one<string>("select pickup_create($1,'Anna',$2,10,null,'Campetto',60)", [anna, new Date(Date.now() + 86_400_000).toISOString()]);
  const ugo = randomUUID(), pia = randomUUID();
  for (const [u, g, n] of [[bruno, null, 'Bruno'], [null, ugo, 'Ugo'], [null, pia, 'Pia']]) await db.query('select pickup_answer($1,$2,$3,$4,true)', [code, u, g, n]);
  const ids = Object.fromEntries((await one<any>('select pickup_get($1)', [code])).players.map((x: any) => [x.name, x.id]));
  const vote = (u: string | null, g: string | null, votes: Record<string, number | null>) => one('select pickup_vote($1,$2,$3,$4)', [code, u, g, JSON.stringify(votes)]);
  const read = (u: string | null, g: string | null) => one<any>('select pickup_votes($1,$2,$3)', [code, u, g]);
  const kickoff = async (hours: number) => {
    await db.exec('reset role');
    await db.query(`update pickups set kickoff = now() + interval '${hours} hours' where code = $1`, [code]);
    await db.exec('set role service_role');
  };

  await t.test('prima della partita non si vota', async () => {
    await assert.rejects(vote(anna, null, { [ids.Bruno]: 7 }), /dopo la partita/);
    await kickoff(-0.5);
    await assert.rejects(vote(anna, null, { [ids.Bruno]: 7 }), /dopo la partita/);
  });

  await t.test('si vota chi era in campo, non se stessi; i voti dei singoli non si vedono', async () => {
    await kickoff(-2);
    await assert.rejects(vote(anna, null, { [ids.Anna]: 9 }), /votarti/);
    await assert.rejects(vote(anna, null, { [ids.Bruno]: 11 }), /da 4 a 10/);
    await assert.rejects(vote(anna, null, { [ids.Bruno]: 6.5 }), /da 4 a 10/);
    await assert.rejects(vote(null, randomUUID(), { [ids.Bruno]: 7 }), /solo chi ha giocato/);
    await assert.rejects(vote(anna, null, { [randomUUID()]: 7 }), /non trovato/);
    await vote(anna, null, { [ids.Bruno]: 7, [ids.Ugo]: 8 });
    await vote(anna, null, { [ids.Bruno]: 9, [ids.Ugo]: null }); // si cambia e si toglie
    const mine = await read(anna, null);
    assert.deepEqual(mine.mine, { [ids.Bruno]: 9 });
    assert.equal(mine.results, null);
    assert.equal((await read(bruno, null)).mine && Object.keys((await read(bruno, null)).mine).length, 0); // Bruno non vede i voti di Anna
    assert.deepEqual([mine.voters, mine.field, mine.shown], [1, 4, false]);
  });

  await t.test('quando hanno votato tutti si vedono le medie, e non si vota più', async () => {
    await vote(bruno, null, { [ids.Anna]: 8, [ids.Ugo]: 6 });
    await vote(null, ugo, { [ids.Anna]: 6, [ids.Bruno]: 7 });
    assert.equal((await read(null, null)).results, null);
    await vote(null, pia, { [ids.Anna]: 10 });
    const r = await read(null, null); // anche chi non ha giocato
    assert.equal(r.shown, true);
    assert.deepEqual(r.results.map((x: any) => [x.player, Number(x.avg), x.votes]), [[ids.Anna, 8, 3], [ids.Bruno, 8, 2], [ids.Ugo, 6, 1]]);
    await assert.rejects(vote(anna, null, { [ids.Pia]: 5 }), /chiusi/);
  });

  await t.test('chi organizza mostra i voti prima; solo lui', async () => {
    const other = await one<string>("select pickup_create($1,'Anna',$2,10,null,'Campetto',60)", [anna, new Date(Date.now() + 86_400_000).toISOString()]);
    await db.exec('reset role');
    await db.query("update pickups set kickoff = now() - interval '2 hours' where code = $1", [other]);
    await db.exec('set role service_role');
    await assert.rejects(one('select pickup_votes_show($1,$2)', [other, bruno]), /Solo chi organizza/);
    await one('select pickup_votes_show($1,$2)', [other, anna]);
    assert.deepEqual((await one<any>('select pickup_votes($1,null,null)', [other])).results, []);
  });

  await t.test('chiuso alle API pubbliche', async () => {
    await db.exec('reset role; set role authenticated');
    await assert.rejects(db.query('select pickup_votes($1,null,null)', [code]), /permission denied/);
    await assert.rejects(db.query('select * from pickup_votes'), /permission denied/);
    await db.exec('reset role');
  });
});

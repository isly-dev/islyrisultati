import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localDb } from './localDb';

test('gufi: li vede solo la lega, li scrive solo il server, uno a testa', async () => {
  const { db, user } = await localDb();
  const [anna, bruno, fuori] = [await user('anna@x.it'), await user('bruno@x.it'), await user('fuori@x.it')];
  const comp = (await db.query<{ code: string }>('select code from competitions limit 1')).rows[0].code;
  await db.query("insert into teams (id, name) values (1, 'Roma'), (2, 'Torino')");
  await db.query("insert into matches (id, competition, season, matchday, kickoff, status, home_team_id, away_team_id) values (1, $1, 2026, 1, now(), 'IN_PLAY', 1, 2)", [comp]);
  const g = (await db.query<{ id: string }>("insert into groups (name, season, competition, competitions, owner_id) values ('Lega', 2026, $1, array[$1], $2) returning id", [comp, anna])).rows[0].id;
  await db.query('insert into group_members (group_id, user_id) values ($1, $2)', [g, bruno]);
  const add = 'insert into jinxes (group_id, match_id, user_id, target_id) values ($1, 1, $2, $3)';
  await db.exec('set role service_role');
  await db.query(add, [g, anna, bruno]);
  await assert.rejects(db.query(add, [g, anna, fuori]), /duplicate key/);
  await assert.rejects(db.query(add, [g, bruno, bruno]), /check constraint/);
  const seen = async (u: string) => {
    await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub', $1, false)", [u]); await db.exec('set role authenticated');
    return (await db.query('select * from jinxes')).rows.length;
  };
  assert.equal(await seen(bruno), 1);
  await assert.rejects(db.query(add, [g, bruno, anna]), /permission denied/);
  await assert.rejects(db.query('delete from jinxes'), /permission denied/);
  assert.equal(await seen(fuori), 0);
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from jinxes'), /permission denied/);
  await db.close();
});

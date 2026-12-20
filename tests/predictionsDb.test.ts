import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localDb } from './localDb';

/** Una lega con anna (crea), bruno (membro) e fuori; una partita iniziata (1) e una no (2), pronostici di tutti e due su entrambe. */
async function league(until?: string) {
  const { db, user } = await localDb(until);
  const [anna, bruno, fuori] = [await user('anna@x.it'), await user('bruno@x.it'), await user('fuori@x.it')];
  const comp = (await db.query<{ code: string }>("select code from competitions where kind = 'league' limit 1")).rows[0].code;
  await db.query("insert into teams (id, name) values (1, 'Roma'), (2, 'Torino')");
  await db.query(`insert into matches (id, competition, season, matchday, kickoff, status, home_team_id, away_team_id) values
    (1, $1, 2026, 1, now() - interval '1 hour', 'IN_PLAY', 1, 2), (2, $1, 2026, 1, now() + interval '1 day', 'TIMED', 2, 1)`, [comp]);
  const g = (await db.query<{ id: string }>("insert into groups (name, season, competition, competitions, owner_id) values ('Lega', 2026, $1, array[$1], $2) returning id", [comp, anna])).rows[0].id;
  await db.query('insert into group_members (group_id, user_id) values ($1, $2)', [g, bruno]);
  await db.exec('set session_replication_role = replica'); // il trigger blocca i pronostici sulle partite iniziate
  for (const u of [anna, bruno]) await db.query('insert into predictions (group_id, user_id, match_id, matchday, home, away) values ($1, $2, 1, 1, 1, 0), ($1, $2, 2, 1, 2, 2)', [g, u]);
  await db.exec('set session_replication_role = origin');
  const as = async (u: string) => {
    await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub', $1, false)", [u]); await db.exec('set role authenticated');
  };
  const seen = async (u: string) => {
    await as(u);
    const rows = (await db.query<{ who: string; match_id: number }>('select user_id as who, match_id from predictions order by match_id, user_id')).rows;
    return rows.map((r) => `${r.who === anna ? 'anna' : r.who === bruno ? 'bruno' : '?'}:${r.match_id}`).sort();
  };
  return { db, g, anna, bruno, fuori, as, seen };
}

test('pronostici degli altri coperti fino al fischio d\'inizio, prima e dopo 0018', async () => {
  for (const until of ['0017', undefined]) {
    const { db, anna, bruno, fuori, as, seen } = await league(until);
    assert.deepEqual(await seen(bruno), ['anna:1', 'bruno:1', 'bruno:2'], `bruno, migrazioni fino a ${until ?? 'tutte'}`);
    assert.deepEqual(await seen(anna), ['anna:1', 'anna:2', 'bruno:1'], `anna, ${until ?? 'tutte'}`);
    assert.deepEqual(await seen(fuori), [], `fuori, ${until ?? 'tutte'}`);
    // scrivere: solo i propri, solo prima del fischio
    await as(bruno);
    await assert.rejects(db.query("update predictions set home = 5 where match_id = 1 and user_id = $1", [bruno]), /già iniziata/);
    assert.equal((await db.query("update predictions set home = 5 where user_id = $1", [anna])).affectedRows, 0);
    await db.close();
  }
});

test('group_stamp: null per chi è fuori, cambia con partite, membri e domande', async () => {
  const { db, g, bruno, fuori, as } = await league();
  const stamp = async (u: string) => { await as(u); return (await db.query<{ s: string | null }>('select group_stamp($1) as s', [g])).rows[0].s; };
  assert.equal(await stamp(fuori), null);
  const s0 = await stamp(bruno);
  assert.ok(s0);
  assert.equal(await stamp(bruno), s0);
  const change = async (sql: string, args: unknown[] = []) => {
    const before = await stamp(bruno);
    await db.exec('reset role'); await db.query(sql, args);
    assert.notEqual(await stamp(bruno), before, sql);
  };
  await change("update matches set live_home = 1 where id = 1"); // un gol in diretta
  await change("update matches set kickoff = now() - interval '1 minute' where id = 2"); // inizia la seconda
  await change('insert into group_members (group_id, user_id) values ($1, $2)', [g, fuori]);
  await change("update profiles set username = 'Bruno B' where id = $1", [bruno]);
  await change("update groups set rules = '{\"exact\": 5}' where id = $1", [g]);
  await change("insert into bonus_questions (group_id, question, points, deadline) values ($1, 'Chi vince?', 5, now() + interval '1 day')", [g]);
  await db.close();
});

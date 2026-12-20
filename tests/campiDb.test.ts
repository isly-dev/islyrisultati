import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localDb } from './localDb';

test('campi iscritti dai proprietari e tornei', async (t) => {
  const { db, user } = await localDb();
  const [owner, player, other, third] = [await user('owner@x.it'), await user('player@x.it'), await user('other@x.it'), await user('third@x.it')];
  await db.exec('set role service_role');
  const one = async <T = any>(q: string, a: unknown[] = []) => Object.values((await db.query<any>(q, a)).rows[0])[0] as T;
  const day = (n: number) => one<string>("select ((now() at time zone 'Europe/Rome')::date + $1::int)::text", [n]);
  const submit = (u: string, name: string, city = 'Lucera') =>
    one<string>("select pitch_submit($1,$2,$3,'Via Uno 1','0881 1',41.5,15.3,'Bel campo',$4)", [u, name, city, ['docce', 'bar']]);
  const visible = async (id: string) => {
    await db.exec("reset role; set role anon");
    const n = (await db.query('select 1 from pitches where id = $1', [id])).rows.length;
    await db.exec('reset role; set role service_role');
    return n === 1;
  };
  let pitch = '', court = '';

  await t.test('si iscrive, resta nascosto e non si prenota finché non è approvato', async () => {
    pitch = await submit(owner, 'Arena Uno');
    assert.equal(await visible(pitch), false);
    await assert.rejects(submit(other, 'arena uno', 'LUCERA'), /già un campo con questo nome/);
    await assert.rejects(one("select pitch_submit($1,'X1','Y',null,null,null,null,null,array['piscina'])", [owner]), /check/);
    const mine = await one<any[]>('select manager_pitches($1)', [owner]);
    assert.deepEqual([mine[0].review, mine[0].features], ['attesa', ['docce', 'bar']]);
    await one("select manager_court($1,$2,null,'Campo 1',10,50,true)", [owner, pitch]);
    await one("select manager_settings($1,$2,'0881 1','17:00','23:00',60,'{1,2,3,4,5,6,7}',true,true)", [owner, pitch]);
    court = (await one<any>('select booking_day($1,$2)', [pitch, await day(1)])).courts[0].id;
    const start = await one<string>("select (($1 || ' 20:00')::timestamp at time zone 'Europe/Rome')", [await day(1)]);
    await assert.rejects(one("select booking_create($1,'P','333 1',$2,$3)", [player, court, start]), /non c'è più/); // senza orari liberi
    assert.equal((await one<any[]>('select pitch_waiting()')).length, 1);
    // tre in attesa al massimo
    await submit(owner, 'Arena Due'); await submit(owner, 'Arena Tre');
    await assert.rejects(submit(owner, 'Arena Quattro'), /già 3 campi in attesa/);
  });

  await t.test('rifiutato si corregge e torna in attesa; approvato si vede e si prenota', async () => {
    assert.deepEqual(await one<string[]>("select pitch_review($1,false,'Manca la foto')", [pitch]), [owner]);
    await assert.rejects(one("select pitch_review($1,true,null)", [pitch]), /già stato controllato/);
    assert.equal((await one<any[]>('select manager_pitches($1)', [owner])).find((p) => p.id === pitch).review_note, 'Manca la foto');
    await assert.rejects(one("select pitch_listing($1,$2,'Arena Uno','Lucera',null,null,null,null,null)", [other, pitch]), /Solo il gestore/);
    await one("select pitch_listing($1,$2,'Arena Uno Bis','Lucera','Via Due',41.5,15.3,'Ora con foto',array['luci'])", [owner, pitch]);
    await one("select pitch_review($1,true,'ignorata')", [pitch]);
    assert.equal(await visible(pitch), true);
    const p = (await db.query<any>('select name, review, review_note, features from pitches where id = $1', [pitch])).rows[0];
    assert.deepEqual([p.name, p.review, p.review_note, p.features], ['Arena Uno Bis', 'ok', null, ['luci']]);
    // approvato: nome e città non cambiano più da soli
    await one("select pitch_listing($1,$2,'Altro nome','Bari',null,null,null,null,null)", [owner, pitch]);
    assert.equal((await db.query<any>('select name from pitches where id = $1', [pitch])).rows[0].name, 'Arena Uno Bis');
    const start = await one<string>("select (($1 || ' 20:00')::timestamp at time zone 'Europe/Rome')", [await day(1)]);
    assert.equal((await one<any>("select booking_create($1,'P','333 1',$2,$3)", [player, court, start])).status, 'confirmed');
  });

  await t.test('foto: solo del proprio campo, al massimo 5', async () => {
    await assert.rejects(one('select pitch_photo($1,$2,$3,true)', [owner, pitch, 'altro/1.jpg']), /Foto non trovata/);
    for (let i = 0; i < 5; i++) await one('select pitch_photo($1,$2,$3,true)', [owner, pitch, `${pitch}/${i}.jpg`]);
    await assert.rejects(one('select pitch_photo($1,$2,$3,true)', [owner, pitch, `${pitch}/5.jpg`]), /Al massimo 5/);
    assert.equal((await one<string[]>('select pitch_photo($1,$2,$3,false)', [owner, pitch, `${pitch}/0.jpg`])).length, 4);
  });

  await t.test('tornei: iscrizioni, posti, telefoni solo al gestore', async () => {
    const save = async (u: string, id: string | null, max = 2) =>
      one<string>("select tournament_save($1,$2,$3,'Coppa Estate',$4::date,$5::date,$6::date,5,$7,30,'Coppa',null,false)", [u, pitch, id, await day(5), await day(6), await day(3), max]);
    await assert.rejects(one("select tournament_save($1,$2,null,'Coppa',$3::date,$3::date,$3::date,5,8,0,null,null,false)", [other, pitch, await day(5)]), /Solo il gestore/);
    await assert.rejects(one("select tournament_save($1,$2,null,'Coppa',$3::date,$4::date,$3::date,5,8,0,null,null,false)", [owner, pitch, await day(5), await day(4)]), /finisce prima/);
    const tid = await save(owner, null);
    assert.equal((await one<any[]>('select tournament_list(null)')).length, 1);
    assert.deepEqual(await one<string[]>("select tournament_join($1,$2,'Leoni','Pino','333 111')", [player, tid]), [owner]);
    await assert.rejects(one("select tournament_join($1,$2,'Tigri','Pino','333 111')", [player, tid]), /già iscritto/);
    await assert.rejects(one("select tournament_join($1,$2,'leoni','Ugo','333 222')", [other, tid]), /già una squadra con questo nome/);
    await one("select tournament_join($1,$2,'Tigri','Ugo','333 222')", [other, tid]);
    await assert.rejects(one("select tournament_join($1,$2,'Aquile','Ada','333 333')", [third, tid]), /al completo/);
    const seen = await one<any>('select tournament_get($1,$2)', [tid, player]);
    assert.deepEqual([seen.manager, seen.teams.map((x: any) => x.phone)], [false, [null, null]]);
    assert.ok(seen.mine);
    const boss = await one<any>('select tournament_get($1,$2)', [tid, owner]);
    assert.deepEqual(boss.teams.map((x: any) => x.phone), ['333 111', '333 222']);
    await assert.rejects(one("select tournament_save($1,$2,$3,'Coppa',$4::date,$5::date,$6::date,5,1,0,null,null,false)", [owner, pitch, tid, await day(5), await day(6), await day(3)]), /più squadre iscritte/);
    await assert.rejects(one('select tournament_leave($1,$2)', [third, seen.mine]), /Solo il capitano/);
    await one('select tournament_leave($1,$2)', [player, seen.mine]);
    await one('select tournament_leave($1,$2)', [owner, boss.teams[1].id]); // il gestore toglie una squadra
    assert.equal((await one<any>('select tournament_get($1,$2)', [tid, owner])).teams.length, 0);
    // annullato: non si vede più nell'elenco e non ci si iscrive
    await one("select tournament_save($1,$2,$3,'Coppa',$4::date,$5::date,$6::date,5,8,0,null,null,true)", [owner, pitch, tid, await day(5), await day(6), await day(3)]);
    assert.equal((await one<any[]>('select tournament_list(null)')).length, 0);
    await assert.rejects(one("select tournament_join($1,$2,'Aquile','Ada','333 333')", [third, tid]), /non c'è più/);
    assert.equal((await one<any[]>('select tournament_mine($1,$2)', [owner, pitch])).length, 1);
  });

  await t.test('dalle API pubbliche le funzioni non si chiamano', async () => {
    await db.exec('reset role; set role authenticated');
    for (const f of ['pitch_waiting()', "pitch_review(gen_random_uuid(), true, null)", 'tournament_list(null)', 'admin_ids(array[]::text[])']) {
      await assert.rejects(db.query(`select ${f}`), /permission denied/, f);
    }
    await assert.rejects(db.query('select * from tournament_teams'), /permission denied/);
    await db.exec('reset role');
  });
  await db.close();
});

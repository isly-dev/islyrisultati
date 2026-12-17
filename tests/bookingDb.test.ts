import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pickup } from '../lib/pickup';
import { localDb } from './localDb';

test('prenotazioni nel database', async (t) => {
  const { db, user } = await localDb();
  const [anna, bruno, gino, altro] = [await user('anna@x.it'), await user('bruno@x.it'), await user('gino@x.it'), await user('altro@x.it')];
  const link = (await db.query<{ l: string }>("select pitch_invite('Termoli', 'Via Pertini') l")).rows[0].l;
  await db.exec('set role service_role');
  const one = async <T = any>(q: string, a: unknown[] = []) => Object.values((await db.query<any>(q, a)).rows[0])[0] as T;
  const day = async (n: number) => one<string>("select ((now() at time zone 'Europe/Rome')::date + $1::int)::text", [n]);
  const at = async (n: number, hhmm: string) => new Date(await one<string>("select (($1 || ' ' || $2)::timestamp at time zone 'Europe/Rome')", [await day(n), hhmm])).toISOString();
  const get = (code: string) => one<Pickup>('select pickup_get($1)', [code]);
  const settings = (u: string, p: string, auto: boolean, on = true, wd = '{1,2,3,4,5,6,7}') =>
    one("select manager_settings($1,$2,'0875 1','18:30','23:30',60,$5,$3,$4)", [u, p, auto, on, wd]);

  const code = link.split('/').pop()!;
  const pitch = await one<string>('select manager_enter($1,$2)', [code, gino]);
  const book = (u: string, c: string, start: string, k: string | null = null) =>
    one<{ code: string; status: string }>("select booking_create($1,'Nome','333 1',$2,$3,$4)", [u, c, start, k]);
  let court = '', second = '';

  await t.test('l\'invito vale una volta, e senza campi non si apre', async () => {
    await assert.rejects(one('select manager_enter($1,$2)', [code, altro]), /non è più valido/);
    await assert.rejects(settings(gino, pitch, false), /almeno un campo/);
    for (const n of ['Campo 1', 'Campo 2']) await one("select manager_court($1,$2,null,$3,10,60,true)", [gino, pitch, n]);
    await settings(gino, pitch, false);
    const d = await one<any>('select booking_day($1,$2)', [pitch, await day(2)]);
    assert.deepEqual(d.courts.map((c: any) => c.name), ['Campo 1', 'Campo 2']);
    assert.equal(d.slots.length, 10); // 18:30, 19:30, 20:30, 21:30, 22:30 per due campi
    [court, second] = d.courts.map((c: any) => c.id);
    assert.ok(d.slots.every((s: any) => s.free));
  });

  await t.test('la richiesta tiene l\'orario, il sì del gestore segna "prenotato"', async () => {
    const start = await at(2, '20:30');
    const r = await book(anna, court, start);
    assert.equal(r.status, 'requested');
    let p = await get(r.code);
    assert.deepEqual([p.booked, p.booking?.status, p.price, p.size], [false, 'requested', 60, 10]);
    assert.equal(new Date(p.kickoff).toISOString(), start);
    await assert.rejects(book(bruno, court, start), /appena stato preso/);
    const mine = await one<any>('select manager_day($1,$2,$3)', [gino, pitch, await day(0)]);
    assert.equal(mine.bookings[0].phone, '333 1'); // le richieste si vedono da qualunque giorno
    const who = await one<any>('select manager_decide($1,$2,true)', [gino, mine.bookings[0].id]);
    assert.deepEqual([who.user_id, who.code, who.place], [anna, r.code, 'Via Pertini']);
    p = await get(r.code);
    assert.deepEqual([p.booked, p.booking?.status], [true, 'confirmed']);
    // partita annullata: l'orario torna libero
    await one('select pickup_set($1,$2,null,true)', [r.code, anna]);
    assert.equal((await book(bruno, court, start)).status, 'requested');
  });

  await t.test('una partita già creata prende orario e campo della prenotazione; si disdice e si riprova', async () => {
    const k = await one<string>("select pickup_create($1,'Anna',$2,10,null,'Da Ugo',null)", [anna, await at(5, '21:00')]);
    const start = await at(4, '19:30');
    await assert.rejects(book(bruno, court, start, k), /Solo chi organizza/);
    await book(anna, court, start, k);
    await assert.rejects(book(anna, second, start, k), /hai già un campo/);
    const p = await get(k);
    assert.deepEqual([p.place, p.price, new Date(p.kickoff).toISOString()], ['Via Pertini', 60, start]);
    await assert.rejects(one('select booking_cancel($1,$2)', [k, bruno]), /Solo chi organizza/);
    await assert.rejects(one('select pickup_edit($1,$2,$3,10,null,null,null)', [k, anna, new Date(Date.now() + 4 * 86_400_000).toISOString()]), /prenotato per quest/); // il gestore aspetta lì
    await one('select booking_cancel($1,$2)', [k, anna]);
    assert.equal((await book(anna, second, start, k)).status, 'requested');
  });

  await t.test('orari inventati, passati o troppo lontani: no', async () => {
    await assert.rejects(book(anna, court, await at(2, '20:45')), /non c'è più/);
    await assert.rejects(book(anna, court, await at(-1, '20:30')), /passato/);
    await assert.rejects(book(anna, court, await at(40, '20:30')), /30 giorni/);
  });

  await t.test('il telefono: ogni settimana alla stessa ora italiana, saltando le date prese', async () => {
    const start = await at(6, '22:30');
    await book(bruno, court, await at(13, '22:30'));
    assert.equal(await one("select manager_add($1,$2,$3,'Scuola calcio',null,20)", [gino, court, start]), 19);
    const hours = (await db.query<{ h: string }>("select distinct to_char(starts_at at time zone 'Europe/Rome', 'HH24:MI') h from bookings where name = 'Scuola calcio'")).rows;
    assert.deepEqual(hours, [{ h: '22:30' }]);
    const id = await one<string>("select id from bookings where name = 'Scuola calcio' order by starts_at offset 1 limit 1");
    await one('select manager_decide($1,$2,false,true)', [gino, id]);
    assert.equal(Number(await one("select count(*) from bookings where name = 'Scuola calcio' and status = 'confirmed'")), 1);
  });

  await t.test('un altro utente non tocca il calendario', async () => {
    const id = await one<string>("select id from bookings where status = 'requested' limit 1");
    for (const [q, a] of [
      ['select manager_day($1,$2,current_date)', [altro, pitch]], ['select manager_decide($1,$2,true)', [altro, id]],
      ["select manager_add($1,$2,$3,'X',null,1)", [altro, court, await at(3, '18:30')]],
      ["select manager_court($1,$2,$3,'X',10,1,true)", [altro, pitch, court]],
    ] as [string, unknown[]][]) await assert.rejects(one(q, a), /Solo il gestore/);
    await assert.rejects(settings(altro, pitch, true), /Solo il gestore/);
    assert.deepEqual(await one('select manager_pitches($1)', [altro]), []);
    await assert.rejects(one("select manager_court($1,$2,$3,'Campo 1',10,60,false)", [gino, pitch, court]), /ancora prenotazioni/);
  });

  await t.test('conferma automatica, limite a testa, giorno di chiusura', async () => {
    await settings(gino, pitch, true);
    const r = await book(altro, second, await at(7, '18:30'));
    assert.equal(r.status, 'confirmed');
    assert.equal((await get(r.code)).booked, true);
    for (const h of ['19:30', '20:30', '21:30']) await book(altro, second, await at(7, h));
    await assert.rejects(book(altro, second, await at(7, '22:30')), /4 campi/);
    const wd = await one<number>("select extract(isodow from $1::date)::int", [await day(9)]);
    await settings(gino, pitch, true, true, `{${[1, 2, 3, 4, 5, 6, 7].filter((x) => x !== wd).join(',')}}`);
    assert.equal((await one<any>('select booking_day($1,$2)', [pitch, await day(9)])).slots.length, 0);
  });

  await t.test('due gruppi alla stessa ora: lo vieta la tabella stessa', async () => {
    const q = "insert into bookings (court_id, starts_at, ends_at, status, source, name, price) values ($1, now() + interval '20 days', now() + interval '20 days 1 hour', 'confirmed', 'phone', 'a', 1)";
    await db.query(q, [second]);
    await assert.rejects(db.query(q, [second]), /bookings_no_overlap/);
  });

  await t.test('dalle API pubbliche niente nomi né telefoni', async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      for (const q of ['select * from bookings', 'select * from courts', 'select * from pitch_invites', 'select * from pitch_managers',
        `select booking_day('${pitch}', current_date)`, `select manager_day('${gino}', '${pitch}', current_date)`, `select pitch_invite('Termoli', 'Via Asia')`]) {
        await assert.rejects(db.query(q), /permission denied/, `${role}: ${q}`);
      }
      await assert.rejects(db.query('update pitches set managed = false'), /permission denied/);
    }
  });
  await db.close();
});

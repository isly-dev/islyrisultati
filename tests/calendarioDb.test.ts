import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localDb } from './localDb';

test('calendario del gestore: chiusure, prezzi, mese', async (t) => {
  const { db, user } = await localDb();
  const [gino, anna, altro] = [await user('gino@x.it'), await user('anna@x.it'), await user('altro@x.it')];
  const link = (await db.query<{ l: string }>("select pitch_invite('Termoli', 'Via Pertini') l")).rows[0].l;
  await db.exec('set role service_role');
  const one = async <T = any>(q: string, a: unknown[] = []) => Object.values((await db.query<any>(q, a)).rows[0])[0] as T;
  const pitch = await one<string>('select manager_enter($1,$2)', [link.split('/').pop(), gino]);
  for (const n of ['Campo 1', 'Campo 2']) await one("select manager_court($1,$2,null,$3,10,60,true)", [gino, pitch, n]);
  await one("select manager_settings($1,$2,'0875 1','18:00','23:00',60,'{1,2,3,4,5,6,7}',true,true)", [gino, pitch]);
  // un sabato tra 1 e 3 settimane: dentro i 30 giorni di prenotazione
  const sat = await one<string>("select ((now() at time zone 'Europe/Rome')::date + 7 + (6 - extract(isodow from (now() at time zone 'Europe/Rome')::date)::int + 7) % 7)::text");
  const next = await one<string>('select ($1::date + 7)::text', [sat]);
  const at = (day: string, hhmm: string) => one<string>("select (($1 || ' ' || $2)::timestamp at time zone 'Europe/Rome')", [day, hhmm]);
  const day = (d: string) => one<any>('select booking_day($1,$2)', [pitch, d]);
  const mine = (d: string) => one<any>('select manager_day($1,$2,$3)', [gino, pitch, d]);
  const rule = (kind: string, a: unknown[]) => one<string>('select manager_rule($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [gino, pitch, ...[a[0], kind, ...a.slice(1)]]);
  const [c1, c2] = (await day(sat)).courts.map((c: any) => c.id);

  await t.test('prezzo per regola: ogni sabato dalle 18 alle 21, per un mese', async () => {
    await rule('prezzo', [null, 80, sat, next, [6], '18:00', '21:00']);
    const s = (await day(sat)).slots;
    const price = (c: string, h: string) => s.find((x: any) => x.court === c && new Date(x.start).toISOString() === new Date(h).toISOString()).price;
    assert.equal(price(c1, await at(sat, '18:00')), 80);
    assert.equal(price(c2, await at(sat, '20:00')), 80);
    assert.equal(price(c1, await at(sat, '21:00')), 60); // le 21 non sono dentro
    const friday = await one<string>('select ($1::date - 1)::text', [sat]);
    assert.ok((await day(friday)).slots.every((x: any) => x.price === 60));
    // prenotando si paga quel prezzo, anche la partita lo sa
    const r = await one<any>("select booking_create($1,'Anna','333 1',$2,$3)", [anna, c1, await at(sat, '19:00')]);
    assert.equal(await one('select price from pickups where code = $1', [r.code]), 80);
    assert.equal(await one("select price from bookings where status = 'confirmed' and court_id = $1", [c1]), 80);
  });

  await t.test('prezzo di un orario solo, su un campo', async () => {
    await rule('prezzo', [c2, 45, next, next, null, '22:00', '22:01']);
    const s = (await mine(next)).slots, ten = new Date(await at(next, '22:00')).toISOString();
    const x = s.find((x: any) => x.court === c2 && new Date(x.start).toISOString() === ten);
    assert.deepEqual([x.price, x.special], [45, true]);
    assert.equal(s.find((x: any) => x.court === c1 && new Date(x.start).toISOString() === ten).price, 60);
    // chi segna una telefonata paga quel prezzo
    await one("select manager_add($1,$2,$3,'Ugo',null,1)", [gino, c2, await at(next, '22:00')]);
    assert.equal(await one("select price from bookings where name = 'Ugo'"), 45);
  });

  await t.test('chiudere un giorno, riaprire un orario dentro', async () => {
    const closeId = await rule('chiuso', [null, null, next, next, null, null, null]);
    assert.equal((await day(next)).slots.length, 0);
    const m = await mine(next);
    assert.ok(m.slots.length > 0 && m.slots.every((x: any) => x.closed)); // il gestore li vede, chiusi
    await assert.rejects(one("select booking_create($1,'Anna','333 1',$2,$3)", [anna, c1, await at(next, '19:00')]), /non c'è più/);
    await rule('aperto', [c1, null, next, next, null, '19:00', '19:01']);
    const open = (await day(next)).slots;
    assert.equal(open.length, 1);
    assert.equal(new Date(open[0].start).toISOString(), new Date(await at(next, '19:00')).toISOString());
    // la prenotazione di Ugo resta, anche col giorno chiuso
    assert.ok(m.bookings.some((b: any) => b.name === 'Ugo'));
    const rules = await one<any[]>('select manager_rules($1,$2)', [gino, pitch]);
    assert.deepEqual(rules.map((r) => r.kind).sort(), ['aperto', 'chiuso', 'prezzo', 'prezzo']);
    // chiudere e riaprire lo stesso orario non lascia regole: si torna come prima
    const before = rules.length;
    await rule('chiuso', [c2, null, next, next, null, '18:00', '18:01']);
    await rule('aperto', [c2, null, next, next, null, '18:00', '18:01']);
    // un prezzo nuovo sullo stesso orario sostituisce il vecchio
    await rule('prezzo', [c2, 50, next, next, null, '22:00', '22:01']);
    const after = await one<any[]>('select manager_rules($1,$2)', [gino, pitch]);
    assert.equal(after.length, before);
    assert.ok(after.some((r) => r.kind === 'prezzo' && r.price === 50) && !after.some((r) => r.price === 45));
    assert.equal(rules.find((r) => r.kind === 'chiuso').time_from, null);
    await one('select manager_rule_delete($1,$2)', [gino, closeId]);
    assert.ok((await day(next)).slots.length > 1);
  });

  await t.test('il mese e i prossimi giorni', async () => {
    const month = await one<any[]>('select manager_month($1,$2,$3)', [gino, pitch, sat]);
    const d = month.find((x) => x.day === sat);
    assert.deepEqual([d.slots, d.taken, d.booked, d.revenue, d.special > 0], [10, 1, 1, 80, true]);
    assert.equal(month.length, await one<number>("select extract(day from date_trunc('month', $1::date) + interval '1 month' - interval '1 day')::int", [sat]));
    const up = await one<any[]>('select manager_upcoming($1,$2)', [gino, pitch]);
    assert.ok(up.every((b) => +new Date(b.start) < Date.now() + 8 * 86_400_000));
  });

  await t.test('solo il gestore, date sensate', async () => {
    await assert.rejects(one('select manager_month($1,$2,$3)', [altro, pitch, sat]), /Solo il gestore/);
    await assert.rejects(one('select manager_rule($1,$2,null,$3,null,$4,$4,null,null,null)', [altro, pitch, 'chiuso', sat]), /Solo il gestore/);
    await assert.rejects(rule('chiuso', [null, null, next, sat, null, null, null]), /prima di quella di inizio/);
    await assert.rejects(rule('chiuso', [null, null, '2020-01-01', '2020-01-02', null, null, null]), /già passate/);
    await assert.rejects(rule('chiuso', [null, null, sat, sat, null, '21:00', '20:00']), /fine è prima/);
    const rid = (await one<any[]>('select manager_rules($1,$2)', [gino, pitch]))[0].id;
    await assert.rejects(one('select manager_rule_delete($1,$2)', [altro, rid]), /Solo il gestore/);
    await db.exec('reset role; set role authenticated');
    await assert.rejects(db.query('select slot_list($1, current_date)', [pitch]), /permission denied/);
    await db.exec('reset role');
  });
  await db.close();
});

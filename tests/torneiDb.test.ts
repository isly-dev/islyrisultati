import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localDb } from './localDb';
import { groupSeeds, schedule, type TMatch } from '../lib/tournament';

test('tornei: calendario, risultati, chi passa il turno', async (t) => {
  const { db, user } = await localDb();
  const owner = await user('gino@x.it'), other = await user('altro@x.it');
  const caps = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => user(`cap${i}@x.it`)));
  const link = (await db.query<{ l: string }>("select pitch_invite('Termoli', 'Via Pertini') l")).rows[0].l;
  await db.exec('set role service_role');
  const one = async <T = any>(q: string, a: unknown[] = []) => Object.values((await db.query<any>(q, a)).rows[0])[0] as T;
  const pitch = await one<string>('select manager_enter($1,$2)', [link.split('/').pop(), owner]);
  await db.query('update pitches set active = true where id = $1', [pitch]);
  const day = (n: number) => one<string>("select ((now() at time zone 'Europe/Rome')::date + $1::int)::text", [n]);
  const make = async (format: string, teams: number, groups = 2, advance = 2) => {
    const id = await one<string>("select tournament_save($1,$2,null,'Coppa',$3::date,$3::date,$4::date,5,8,0,null,null,false,$5,$6,$7,false)",
      [owner, pitch, await day(5), await day(3), format, groups, advance]);
    for (let i = 0; i < teams; i++) await one("select tournament_join($1,$2,$3,'Cap','333 111')", [caps[i], id, `Squadra ${i + 1}`]);
    return id;
  };
  const get = (id: string) => one<any>('select tournament_get($1,$2)', [id, owner]);
  const draw = async (id: string) => {
    const x = await get(id);
    const r = schedule(x, x.teams.map((s: any) => s.id));
    assert.ok('matches' in r);
    await one('select tournament_draw($1,$2,$3)', [owner, id, JSON.stringify(r.matches)]);
    return get(id);
  };
  const score = (m: string, h: number | null, a: number | null, ph: number | null = null, pa: number | null = null) =>
    one('select tournament_match_save($1,$2,null,$3,$4,$5,$6)', [owner, m, h, a, ph, pa]);

  await t.test('eliminazione diretta con 3 squadre: chi vince passa, anche ai rigori', async () => {
    const id = await make('eliminazione', 3);
    let x = await draw(id);
    const [semi, final] = [x.matches.find((m: TMatch) => m.round === 1), x.matches.find((m: TMatch) => m.round === 2)];
    assert.equal(final.home, x.teams[0].id); // la prima passa senza giocare
    await assert.rejects(score(final.id, 1, 0), /non si sanno ancora/);
    await assert.rejects(score(semi.id, 2, 2), /rigori/);
    await score(semi.id, 2, 2, 3, 5);
    x = await get(id);
    assert.equal(x.matches.find((m: TMatch) => m.id === final.id).away, semi.away);
    // con la finale giocata il risultato della semifinale non può cambiare vincitore
    await score(final.id, 1, 0);
    await assert.rejects(score(semi.id, 3, 0), /turno dopo ha già un risultato/);
    await score(semi.id, 3, 4); // stesso vincitore: va bene
    // calendario fatto: niente nuove squadre né ritiri, e la formula non cambia
    await assert.rejects(one("select tournament_join($1,$2,'Nuova','Cap','333 111')", [caps[5], id]), /chiuse/);
    await assert.rejects(one('select tournament_leave($1,$2)', [caps[0], x.teams[0].id]), /calendario è già fatto/);
    await assert.rejects(one("select tournament_save($1,$2,$3,'Coppa',$4::date,$4::date,$5::date,5,8,0,null,null,false,'campionato',2,2,false)",
      [owner, pitch, id, await day(5), await day(3)]), /cancella prima il calendario/);
    await assert.rejects(one('select tournament_draw($1,$2,$3)', [owner, id, '[]']), /già risultati/);
    await assert.rejects(one('select tournament_clear($1,$2)', [other, id]), /Solo il gestore/);
    await one('select tournament_clear($1,$2)', [owner, id]);
    assert.equal((await get(id)).matches.length, 0);
  });

  await t.test('gironi e fase finale', async () => {
    const id = await make('gironi', 6, 2, 1);
    let x = await draw(id);
    const group = x.matches.filter((m: TMatch) => m.stage === 'girone');
    assert.equal(group.length, 6); // due gironi da 3
    const final = x.matches.find((m: TMatch) => m.stage === 'finale');
    assert.deepEqual([final.home_seed, final.away_seed, final.home], ['A1', 'B1', null]);
    for (const m of group) await score(m.id, 1, 0); // vince sempre chi gioca in casa
    x = await get(id);
    const seeds = groupSeeds(x.teams, x.matches, x.advance)!;
    await one('select tournament_seed($1,$2,$3)', [owner, id, JSON.stringify(seeds)]);
    x = await get(id);
    const f = x.matches.find((m: TMatch) => m.stage === 'finale');
    assert.deepEqual([f.home, f.away], [seeds.A1, seeds.B1]);
    await score(f.id, 0, 1);
    await assert.rejects(one('select tournament_seed($1,$2,$3)', [owner, id, JSON.stringify(seeds)]), /già iniziata/);
  });

  await t.test('squadre di un altro torneo e permessi', async () => {
    const a = await make('campionato', 0), b = await make('campionato', 0);
    await one("select tournament_join($1,$2,'Ospiti','Cap','333 111')", [caps[0], b]);
    const stranger = (await get(b)).teams[0].id;
    await assert.rejects(one('select tournament_draw($1,$2,$3)', [owner, a, JSON.stringify([{ stage: 'girone', grp: 0, round: 1, slot: 0, home: stranger, away: stranger }])]), /Squadra non trovata/);
    await db.exec('reset role; set role authenticated');
    await assert.rejects(db.query('select tournament_match_save($1,$2,null,1,0,null,null)', [owner, a]), /permission denied/);
    await db.exec('reset role');
  });
});

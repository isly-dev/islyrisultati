// Il database vero (Postgres) in memoria, con le migrazioni del progetto: niente Docker, niente internet.
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

/** until: solo le migrazioni fino a questa compresa (per esempio '0017'), per confrontare prima e dopo. */
export async function localDb(until?: string) {
  const db = new PGlite({ extensions: { pgcrypto, btree_gist } });
  // quello che nei progetti Supabase c'è già
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create publication supabase_realtime;
  `);
  const dir = new URL('../supabase/migrations/', import.meta.url);
  for (const f of readdirSync(dir).sort().filter((f) => !until || f.slice(0, 4) <= until)) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
  await db.exec(readFileSync(new URL('../supabase/campi_termoli.sql', import.meta.url), 'utf8'));
  const user = async (email: string) => (await db.query<{ id: string }>('insert into auth.users (email) values ($1) returning id', [email])).rows[0].id;
  return { db, user };
}

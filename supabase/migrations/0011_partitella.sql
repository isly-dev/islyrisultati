-- Isly: calcetto tra amici (partitelle) e campi dove giocare.
-- Chi ha il link risponde anche senza account: per questo tabelle e funzioni delle partitelle
-- sono chiuse a tutti e passano solo dal server (service role), che controlla chi sta chiedendo.

-- ───────────── Campi ─────────────
create table public.pitches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  city text not null,
  address text,
  phone text,
  kind text,                        -- es. "A 5 e a 11"
  price int check (price between 0 and 1000), -- totale in euro, se si conosce
  active boolean not null default true,
  unique (city, name)
);
alter table public.pitches enable row level security;
create policy "campi leggibili" on public.pitches for select using (active);
grant select on public.pitches to anon, authenticated;
grant select, insert, update, delete on public.pitches to service_role;

-- ───────────── Partitelle ─────────────
create table public.pickups (
  id uuid primary key default gen_random_uuid(),
  -- il codice è l'unica chiave per entrare: casuale e impossibile da indovinare
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) || substr(md5(gen_random_uuid()::text), 1, 4),
  owner_id uuid not null references public.profiles on delete cascade,
  kickoff timestamptz not null,
  size int not null check (size in (10, 14, 16, 22)),
  pitch_id uuid references public.pitches on delete set null,
  place text check (char_length(place) between 2 and 60), -- campo scritto a mano
  price int check (price between 0 and 1000),              -- totale in euro
  booked boolean not null default false,
  cancelled boolean not null default false,
  created_at timestamptz not null default now()
);
create index pickups_owner on public.pickups (owner_id);

create table public.pickup_players (
  id uuid primary key default gen_random_uuid(),
  pickup_id uuid not null references public.pickups on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  guest_id uuid,                    -- ospite: numero casuale salvato nel suo browser
  name text not null check (char_length(name) between 1 and 20),
  going boolean not null,
  side int check (side in (0, 1)),  -- squadra, se l'organizzatore le ha rifatte
  answered_at timestamptz not null default clock_timestamp(), -- chi risponde prima gioca, gli altri in lista d'attesa
  check ((user_id is null) <> (guest_id is null)),
  unique (pickup_id, user_id),
  unique (pickup_id, guest_id)
);
create index pickup_players_user on public.pickup_players (user_id);

alter table public.pickups enable row level security;
alter table public.pickup_players enable row level security;
-- nessuna policy: solo il server
grant select, insert, update, delete on public.pickups, public.pickup_players to service_role;

-- ───────────── Funzioni (solo server) ─────────────
create or replace function public.pickup_create(
  p_owner uuid, p_name text, p_kickoff timestamptz, p_size int, p_pitch uuid, p_place text, p_price int
) returns text language plpgsql set search_path = public as $$
declare g pickups;
begin
  if p_kickoff <= now() then raise exception 'Scegli un orario futuro'; end if;
  if p_kickoff > now() + interval '1 year' then raise exception 'Scegli una data entro un anno'; end if;
  if (select count(*) from pickups where owner_id = p_owner and kickoff > now() and not cancelled) >= 20 then
    raise exception 'Hai già 20 partite in programma';
  end if;
  insert into pickups (owner_id, kickoff, size, pitch_id, place, price)
  values (p_owner, p_kickoff, p_size, p_pitch, case when p_pitch is null then p_place end, p_price)
  returning * into g;
  insert into pickup_players (pickup_id, user_id, name, going) values (g.id, p_owner, p_name, true);
  return g.code;
end $$;

create or replace function public.pickup_get(p_code text)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'code', g.code, 'owner_id', g.owner_id, 'kickoff', g.kickoff, 'size', g.size,
    'booked', g.booked, 'cancelled', g.cancelled, 'price', g.price,
    'place', coalesce(c.name, g.place), 'address', c.address, 'city', c.city, 'phone', c.phone,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'user_id', p.user_id, 'guest_id', p.guest_id,
        'name', p.name, 'going', p.going, 'side', p.side) order by p.answered_at)
      from pickup_players p where p.pickup_id = g.id), '[]'::jsonb))
  from pickups g left join pitches c on c.id = g.pitch_id
  where g.code = p_code
$$;

-- le prossime partite di una persona (finite da meno di 3 ore comprese)
create or replace function public.pickup_mine(p_user uuid)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(pickup_get(g.code) order by g.kickoff), '[]'::jsonb)
  from pickups g
  where g.kickoff > now() - interval '3 hours' and not g.cancelled
    and exists (select 1 from pickup_players p where p.pickup_id = g.id and p.user_id = p_user)
$$;

-- la partita, bloccata fino a fine operazione; se p_owner c'è, deve essere l'organizzatore
create or replace function public.pickup_open(p_code text, p_owner uuid default null)
returns public.pickups language plpgsql set search_path = public as $$
declare g pickups;
begin
  select * into g from pickups where code = p_code for update;
  if g.id is null then raise exception 'Partita non trovata'; end if;
  if p_owner is not null and g.owner_id <> p_owner then raise exception 'Solo chi organizza può farlo'; end if;
  if g.cancelled then raise exception 'La partita è stata annullata'; end if;
  if g.kickoff <= now() then raise exception 'La partita è già iniziata'; end if;
  return g;
end $$;

-- "Ci sono" / "Non posso": con account o come ospite. Chi entra dopo con l'account tiene la risposta data da ospite.
create or replace function public.pickup_answer(p_code text, p_user uuid, p_guest uuid, p_name text, p_going boolean)
returns void language plpgsql set search_path = public as $$
declare g pickups; pid uuid;
begin
  if p_user is null and p_guest is null then raise exception 'Non riusciamo a riconoscerti'; end if;
  g := pickup_open(p_code);
  if p_user is not null then
    select id into pid from pickup_players where pickup_id = g.id and user_id = p_user;
  end if;
  if pid is null and p_guest is not null then
    select id into pid from pickup_players where pickup_id = g.id and guest_id = p_guest;
  end if;
  if pid is null then
    if (select count(*) from pickup_players where pickup_id = g.id) >= 60 then raise exception 'Troppe risposte per questa partita'; end if;
    insert into pickup_players (pickup_id, user_id, guest_id, name, going)
    values (g.id, p_user, case when p_user is null then p_guest end, p_name, p_going);
  else
    update pickup_players set
      name = p_name, going = p_going,
      user_id = coalesce(p_user, user_id), guest_id = case when p_user is null then guest_id end,
      side = case when going = p_going then side end,
      answered_at = case when going = p_going then answered_at else clock_timestamp() end
    where id = pid;
  end if;
end $$;

-- un amico che non usa il link
create or replace function public.pickup_add(p_code text, p_owner uuid, p_name text)
returns void language plpgsql set search_path = public as $$
declare g pickups;
begin
  g := pickup_open(p_code, p_owner);
  if (select count(*) from pickup_players where pickup_id = g.id) >= 60 then raise exception 'Troppe risposte per questa partita'; end if;
  insert into pickup_players (pickup_id, guest_id, name, going) values (g.id, gen_random_uuid(), p_name, true);
end $$;

create or replace function public.pickup_remove(p_code text, p_owner uuid, p_player uuid)
returns void language plpgsql set search_path = public as $$
declare g pickups;
begin
  g := pickup_open(p_code, p_owner);
  delete from pickup_players where id = p_player and pickup_id = g.id;
end $$;

create or replace function public.pickup_set(p_code text, p_owner uuid, p_booked boolean, p_cancelled boolean)
returns void language plpgsql set search_path = public as $$
declare g pickups;
begin
  g := pickup_open(p_code, p_owner);
  update pickups set booked = coalesce(p_booked, booked), cancelled = coalesce(p_cancelled, cancelled) where id = g.id;
end $$;

-- p_sides: {"id giocatore": 0 oppure 1}
create or replace function public.pickup_sides(p_code text, p_owner uuid, p_sides jsonb)
returns void language plpgsql set search_path = public as $$
declare g pickups;
begin
  g := pickup_open(p_code, p_owner);
  update pickup_players set side = (p_sides ->> id::text)::int where pickup_id = g.id;
end $$;

-- in Postgres le funzioni nuove sono aperte a tutti: queste no
do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname like 'pickup\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

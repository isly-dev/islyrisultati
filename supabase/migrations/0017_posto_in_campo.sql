-- Il posto toccato sul campo: chi viene aggiunto o invitato da lì resta lì. Vale solo insieme a side.
alter table public.pickup_players add column spot int check (spot between 0 and 10);
alter table public.pickup_invites add column side int check (side in (0, 1)), add column spot int check (spot between 0 and 10);

-- come prima, più il posto
create or replace function public.pickup_get(p_code text)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'code', g.code, 'owner_id', g.owner_id, 'kickoff', g.kickoff, 'size', g.size,
    'booked', g.booked, 'cancelled', g.cancelled, 'price', g.price,
    'place', coalesce(c.name, g.place), 'address', c.address, 'city', c.city, 'phone', c.phone,
    'pitch_id', c.id, 'managed', coalesce(c.managed, false),
    'booking', (select jsonb_build_object('status', b.status, 'court', k.name)
      from bookings b join courts k on k.id = b.court_id where b.pickup_id = g.id order by b.created_at desc limit 1),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'user_id', p.user_id, 'guest_id', p.guest_id,
        'name', p.name, 'going', p.going, 'side', p.side, 'spot', p.spot) order by p.answered_at)
      from pickup_players p where p.pickup_id = g.id), '[]'::jsonb))
  from pickups g left join pitches c on c.id = g.pitch_id
  where g.code = p_code
$$;

-- i parametri nuovi sono facoltativi: la versione dell'app già online continua a funzionare
drop function public.pickup_add(text, uuid, text);
create function public.pickup_add(p_code text, p_owner uuid, p_name text, p_side int default null, p_spot int default null)
returns void language plpgsql set search_path = public as $$
declare g pickups;
begin
  g := pickup_open(p_code, p_owner);
  if (select count(*) from pickup_players where pickup_id = g.id) >= 60 then raise exception 'Troppe risposte per questa partita'; end if;
  insert into pickup_players (pickup_id, guest_id, name, going, side, spot) values (g.id, gen_random_uuid(), p_name, true, p_side, p_spot);
end $$;

drop function public.pickup_invite(text, uuid, text);
create function public.pickup_invite(p_code text, p_owner uuid, p_name text, p_side int default null, p_spot int default null)
returns text language plpgsql set search_path = public as $$
declare g pickups; k text;
begin
  g := pickup_open(p_code, p_owner);
  if (select count(*) from pickup_invites where pickup_id = g.id) >= 60 then raise exception 'Hai già invitato 60 persone'; end if;
  insert into pickup_invites (pickup_id, name, side, spot) values (g.id, p_name, p_side, p_spot) returning token into k;
  return k;
end $$;

-- p_spots: {"id giocatore": posto}. Senza, i posti si azzerano: è il caso di Rifai squadre.
drop function public.pickup_sides(text, uuid, jsonb);
create function public.pickup_sides(p_code text, p_owner uuid, p_sides jsonb, p_spots jsonb default null)
returns void language plpgsql set search_path = public as $$
declare g pickups;
begin
  g := pickup_open(p_code, p_owner);
  update pickup_players set side = (p_sides ->> id::text)::int, spot = (p_spots ->> id::text)::int where pickup_id = g.id;
end $$;

-- chi dice sì da un invito va nel posto scelto, sia dal link sia a voce
create function public.pickup_seat() returns trigger language plpgsql set search_path = public as $$
begin
  update pickup_players set side = new.side, spot = new.spot where id = new.player_id and going;
  return null;
end $$;
create trigger pickup_invites_seat after update of player_id on public.pickup_invites
  for each row when (new.player_id is not null and new.side is not null) execute function public.pickup_seat();

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname like 'pickup\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

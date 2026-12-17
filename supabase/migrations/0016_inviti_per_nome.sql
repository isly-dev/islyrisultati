-- Inviti per nome: ogni amico ha un link suo. Chi organizza sa chi ha risposto, anche se si è messo un altro nome,
-- e chi non ha ancora risposto. Il nome scritto da chi organizza lo vedono solo lui e l'invitato.
create table public.pickup_invites (
  token text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  pickup_id uuid not null references public.pickups on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  player_id uuid unique references public.pickup_players on delete cascade, -- vuoto: non ha ancora risposto
  created_at timestamptz not null default clock_timestamp()
);
create index pickup_invites_pickup on public.pickup_invites (pickup_id);
alter table public.pickup_invites enable row level security;
-- nessuna policy: solo il server
grant select, insert, update, delete on public.pickup_invites to service_role;

create or replace function public.pickup_invite(p_code text, p_owner uuid, p_name text)
returns text language plpgsql set search_path = public as $$
declare g pickups; k text;
begin
  g := pickup_open(p_code, p_owner);
  if (select count(*) from pickup_invites where pickup_id = g.id) >= 60 then raise exception 'Hai già invitato 60 persone'; end if;
  insert into pickup_invites (pickup_id, name) values (g.id, p_name) returning token into k;
  return k;
end $$;

-- gli inviti di una partita, solo per chi organizza
create or replace function public.pickup_invited(p_code text, p_owner uuid)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('token', i.token, 'name', i.name, 'player', i.player_id) order by i.created_at), '[]'::jsonb)
  from pickup_invites i join pickups g on g.id = i.pickup_id
  where g.code = p_code and g.owner_id = p_owner
$$;

create or replace function public.pickup_uninvite(p_code text, p_owner uuid, p_token text)
returns void language plpgsql set search_path = public as $$
declare g pickups;
begin
  g := pickup_open(p_code, p_owner);
  delete from pickup_invites where token = p_token and pickup_id = g.id and player_id is null;
end $$;

-- l'amico ha risposto a voce: segna chi organizza
create or replace function public.pickup_say(p_code text, p_owner uuid, p_token text, p_going boolean)
returns void language plpgsql set search_path = public as $$
declare g pickups; i pickup_invites; pid uuid;
begin
  g := pickup_open(p_code, p_owner);
  select * into i from pickup_invites where token = p_token and pickup_id = g.id;
  if i.token is null or i.player_id is not null then return; end if; -- ha risposto da solo un attimo fa: vale la sua
  if (select count(*) from pickup_players where pickup_id = g.id) >= 60 then raise exception 'Troppe risposte per questa partita'; end if;
  insert into pickup_players (pickup_id, guest_id, name, going) values (g.id, gen_random_uuid(), i.name, p_going) returning id into pid;
  update pickup_invites set player_id = pid where token = p_token;
end $$;

-- come prima, più l'invito personale da cui si risponde
drop function public.pickup_answer(text, uuid, uuid, text, boolean);
create function public.pickup_answer(p_code text, p_user uuid, p_guest uuid, p_name text, p_going boolean, p_invite text default null)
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
    values (g.id, p_user, case when p_user is null then p_guest end, p_name, p_going) returning id into pid;
  else
    update pickup_players set
      name = p_name, going = p_going,
      user_id = coalesce(p_user, user_id), guest_id = case when p_user is null then guest_id end,
      side = case when going = p_going then side end,
      answered_at = case when going = p_going then answered_at else clock_timestamp() end
    where id = pid;
  end if;
  -- vale per il primo che risponde: chi riceve il link inoltrato non può cambiare la risposta di un altro
  if p_invite is not null and p_user is distinct from g.owner_id then
    update pickup_invites set player_id = pid where token = p_invite and pickup_id = g.id and player_id is null
      and not exists (select 1 from pickup_invites x where x.player_id = pid);
  end if;
end $$;

-- il nome da proporre a chi apre un invito ancora senza risposta
create or replace function public.pickup_invite_name(p_code text, p_token text)
returns text language sql stable set search_path = public as $$
  select i.name from pickup_invites i join pickups g on g.id = i.pickup_id where g.code = p_code and i.token = p_token and i.player_id is null
$$;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname like 'pickup\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

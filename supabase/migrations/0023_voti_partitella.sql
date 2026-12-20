-- Voti dopo la partitella: chi era in campo vota gli altri da 4 a 10, da un'ora dopo l'inizio per 2 giorni.
-- I voti dei singoli non escono mai dal database: si vedono solo le medie, quando hanno votato tutti,
-- quando finiscono i 2 giorni o quando chi organizza li mostra. Da lì non si vota più.

alter table public.pickups add column votes_shown boolean not null default false;

create table public.pickup_votes (
  pickup_id uuid not null references public.pickups on delete cascade,
  voter uuid not null references public.pickup_players on delete cascade,
  player uuid not null references public.pickup_players on delete cascade,
  vote int not null check (vote between 4 and 10),
  created_at timestamptz not null default now(),
  primary key (voter, player),
  check (voter <> player)
);
create index pickup_votes_pickup on public.pickup_votes (pickup_id);
alter table public.pickup_votes enable row level security;
-- nessuna policy: solo il server
grant select, insert, update, delete on public.pickup_votes to service_role;

-- in campo: i primi che hanno detto sì, fino ai posti della partita (come lineup in lib/pickup.ts)
create or replace function public.pickup_field(p_pickup uuid)
returns uuid[] language sql stable set search_path = public as $$
  select array(select p.id from pickup_players p where p.pickup_id = p_pickup and p.going order by p.answered_at
    limit (select size from pickups where id = p_pickup))
$$;

-- chi sta guardando, tra quelli in campo; l'account vale più del browser da ospite
create or replace function public.pickup_me(p_pickup uuid, p_user uuid, p_guest uuid)
returns uuid language sql stable set search_path = public as $$
  select p.id from pickup_players p
  where p.pickup_id = p_pickup and p.id = any (pickup_field(p_pickup))
    and ((p_user is not null and p.user_id = p_user) or (p_guest is not null and p.guest_id = p_guest))
  order by (p.user_id is not distinct from p_user) desc limit 1
$$;

create or replace function public.pickup_votes_shown(g pickups)
returns boolean language sql stable set search_path = public as $$
  select g.votes_shown or now() > g.kickoff + interval '2 days'
    or (select count(distinct voter) from pickup_votes where pickup_id = g.id) >= cardinality(pickup_field(g.id))
$$;

-- p_votes: {"id del giocatore": voto, …}; null toglie il voto
create or replace function public.pickup_vote(p_code text, p_user uuid, p_guest uuid, p_votes jsonb)
returns void language plpgsql set search_path = public as $$
declare g pickups; me uuid; k text; v jsonb; field uuid[];
begin
  select * into g from pickups where code = p_code for update;
  if g.id is null then raise exception 'Partita non trovata'; end if;
  if g.cancelled then raise exception 'La partita è stata annullata'; end if;
  if now() < g.kickoff + interval '1 hour' then raise exception 'Si vota dopo la partita'; end if;
  if pickup_votes_shown(g) then raise exception 'I voti sono chiusi'; end if;
  me := pickup_me(g.id, p_user, p_guest);
  if me is null then raise exception 'Vota solo chi ha giocato'; end if;
  field := pickup_field(g.id);
  for k, v in select * from jsonb_each(p_votes) loop
    if k::uuid = me then raise exception 'Non puoi votarti da solo'; end if;
    if not k::uuid = any (field) then raise exception 'Giocatore non trovato'; end if;
    if jsonb_typeof(v) = 'null' then
      delete from pickup_votes where voter = me and player = k::uuid;
    elsif jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not in (4, 5, 6, 7, 8, 9, 10) then
      raise exception 'I voti vanno da 4 a 10';
    else
      insert into pickup_votes (pickup_id, voter, player, vote) values (g.id, me, k::uuid, (v #>> '{}')::int)
      on conflict (voter, player) do update set vote = excluded.vote, created_at = now();
    end if;
  end loop;
end $$;

-- i voti di una partita, per chi guarda: i propri sempre, le medie solo quando si possono vedere
create or replace function public.pickup_votes(p_code text, p_user uuid, p_guest uuid)
returns jsonb language plpgsql stable set search_path = public as $$
declare g pickups; me uuid; shown boolean;
begin
  select * into g from pickups where code = p_code;
  if g.id is null then return null; end if;
  me := pickup_me(g.id, p_user, p_guest);
  shown := pickup_votes_shown(g);
  return jsonb_build_object(
    'opens', g.kickoff + interval '1 hour', 'closes', g.kickoff + interval '2 days', 'shown', shown, 'me', me,
    'voters', (select count(distinct voter) from pickup_votes where pickup_id = g.id),
    'field', cardinality(pickup_field(g.id)),
    'mine', coalesce((select jsonb_object_agg(player, vote) from pickup_votes where voter = me), '{}'::jsonb),
    'results', case when shown then coalesce((select jsonb_agg(jsonb_build_object('player', x.player, 'avg', x.avg, 'votes', x.n) order by x.avg desc, x.n desc)
      from (select player, round(avg(vote), 1) avg, count(*) n from pickup_votes where pickup_id = g.id group by player) x), '[]'::jsonb) end);
end $$;

-- chi organizza mostra i voti prima, per esempio se qualcuno in campo non ha il telefono
create or replace function public.pickup_votes_show(p_code text, p_owner uuid)
returns void language plpgsql set search_path = public as $$
declare g pickups;
begin
  select * into g from pickups where code = p_code for update;
  if g.id is null then raise exception 'Partita non trovata'; end if;
  if g.owner_id <> p_owner then raise exception 'Solo chi organizza può farlo'; end if;
  if now() < g.kickoff + interval '1 hour' then raise exception 'Si vota dopo la partita'; end if;
  update pickups set votes_shown = true where id = g.id;
end $$;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname like 'pickup\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

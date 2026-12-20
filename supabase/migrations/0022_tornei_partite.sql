-- Tornei: la formula la sceglie il gestore (eliminazione diretta, campionato, gironi e poi fase finale),
-- il calendario delle partite, i risultati. Il calendario lo prepara il server (lib/tournament.ts);
-- qui si salva, e il vincente di una partita della fase finale passa da solo al turno dopo.

alter table public.tournaments
  add column format text not null default 'eliminazione' check (format in ('eliminazione', 'campionato', 'gironi')),
  add column groups int not null default 2 check (groups between 2 and 8),
  add column advance int not null default 2 check (advance between 1 and 4),
  add column two_legs boolean not null default false; -- andata e ritorno, per campionato e gironi

create table public.tournament_matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments on delete cascade,
  stage text not null check (stage in ('girone', 'finale')),
  grp int check (grp between 0 and 7),    -- girone A = 0; null nella fase finale
  round int not null check (round between 1 and 99), -- giornata, o turno della fase finale
  slot int not null check (slot between 0 and 63),
  home uuid references public.tournament_teams on delete set null,
  away uuid references public.tournament_teams on delete set null,
  home_seed text check (home_seed ~ '^[A-H][1-4]$'), -- "A1": primo del girone A, finché i gironi non finiscono
  away_seed text check (away_seed ~ '^[A-H][1-4]$'),
  home_goals int check (home_goals between 0 and 99), away_goals int check (away_goals between 0 and 99),
  home_pens int check (home_pens between 0 and 99), away_pens int check (away_pens between 0 and 99),
  starts_at timestamptz,
  check ((home_goals is null) = (away_goals is null)),
  check ((home_pens is null) = (away_pens is null)),
  unique nulls not distinct (tournament_id, stage, grp, round, slot)
);
alter table public.tournament_matches enable row level security;
grant select, insert, update, delete on public.tournament_matches to service_role;

-- salva un torneo; la formula non cambia se il calendario è già fatto
drop function public.tournament_save(uuid, uuid, uuid, text, date, date, date, int, int, int, text, text, boolean);
create or replace function public.tournament_save(p_user uuid, p_pitch uuid, p_id uuid, p_name text, p_starts date, p_ends date,
  p_signup date, p_team_size int, p_max int, p_fee int, p_prize text, p_description text, p_cancelled boolean,
  p_format text default 'eliminazione', p_groups int default 2, p_advance int default 2, p_two_legs boolean default false)
returns uuid language plpgsql set search_path = public as $$
declare tid uuid := p_id; old tournaments;
begin
  perform manager_check(p_user, p_pitch);
  if p_ends < p_starts then raise exception 'Il torneo finisce prima di iniziare'; end if;
  if p_signup > p_starts then raise exception 'Le iscrizioni devono chiudere entro l''inizio'; end if;
  if tid is null then
    if p_starts < (now() at time zone 'Europe/Rome')::date then raise exception 'Il torneo non può iniziare nel passato'; end if;
    insert into tournaments (pitch_id, name, starts_on, ends_on, signup_until, team_size, max_teams, fee, prize, description, format, groups, advance, two_legs)
    values (p_pitch, p_name, p_starts, p_ends, p_signup, p_team_size, p_max, p_fee, p_prize, p_description, p_format, p_groups, p_advance, p_two_legs)
    returning id into tid;
  else
    select * into old from tournaments where id = tid and pitch_id = p_pitch for update;
    if old.id is null then raise exception 'Torneo non trovato'; end if;
    if p_max < (select count(*) from tournament_teams where tournament_id = tid) then raise exception 'Ci sono già più squadre iscritte'; end if;
    if (old.format, old.groups, old.advance, old.two_legs) is distinct from (p_format, p_groups, p_advance, p_two_legs)
      and exists (select 1 from tournament_matches where tournament_id = tid) then
      raise exception 'Per cambiare formula cancella prima il calendario';
    end if;
    update tournaments set name = p_name, starts_on = p_starts, ends_on = p_ends, signup_until = p_signup, team_size = p_team_size,
      max_teams = p_max, fee = p_fee, prize = p_prize, description = p_description, cancelled = p_cancelled,
      format = p_format, groups = p_groups, advance = p_advance, two_legs = p_two_legs
    where id = tid;
  end if;
  return tid;
end $$;

-- un torneo, ora con formula e partite (le partite le vedono tutti)
create or replace function public.tournament_get(p_id uuid, p_user uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'name', t.name, 'starts_on', t.starts_on, 'ends_on', t.ends_on, 'signup_until', t.signup_until,
    'team_size', t.team_size, 'max_teams', t.max_teams, 'fee', t.fee, 'prize', t.prize, 'description', t.description, 'cancelled', t.cancelled,
    'format', t.format, 'groups', t.groups, 'advance', t.advance, 'two_legs', t.two_legs,
    'pitch', jsonb_build_object('id', p.id, 'name', p.name, 'city', p.city, 'address', p.address, 'phone', p.phone),
    'manager', mg.yes,
    'mine', (select id from tournament_teams where tournament_id = t.id and captain = p_user),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'captain', x.captain_name,
      'phone', case when mg.yes then x.phone end) order by x.created_at) from tournament_teams x where x.tournament_id = t.id), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'stage', m.stage, 'grp', m.grp, 'round', m.round, 'slot', m.slot,
      'home', m.home, 'away', m.away, 'home_seed', m.home_seed, 'away_seed', m.away_seed, 'home_goals', m.home_goals, 'away_goals', m.away_goals,
      'home_pens', m.home_pens, 'away_pens', m.away_pens, 'starts_at', m.starts_at) order by m.stage desc, m.grp, m.round, m.slot)
      from tournament_matches m where m.tournament_id = t.id), '[]'::jsonb))
  from tournaments t join pitches p on p.id = t.pitch_id
  cross join lateral (select exists (select 1 from pitch_managers where pitch_id = p.id and user_id = p_user) yes) mg
  where t.id = p_id and (p.active or mg.yes)
$$;

-- il calendario preparato dal server; si rifà solo se non c'è ancora nessun risultato
create or replace function public.tournament_draw(p_user uuid, p_id uuid, p_matches jsonb)
returns void language plpgsql set search_path = public as $$
declare t tournaments;
begin
  select * into t from tournaments where id = p_id for update;
  if t.id is null then raise exception 'Torneo non trovato'; end if;
  perform manager_check(p_user, t.pitch_id);
  if exists (select 1 from tournament_matches where tournament_id = p_id and home_goals is not null) then
    raise exception 'Ci sono già risultati: cancella prima il calendario';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_matches) x(home uuid, away uuid)
    cross join lateral unnest(array[x.home, x.away]) s(team)
    where s.team is not null and not exists (select 1 from tournament_teams where id = s.team and tournament_id = p_id)) then
    raise exception 'Squadra non trovata';
  end if;
  delete from tournament_matches where tournament_id = p_id;
  insert into tournament_matches (tournament_id, stage, grp, round, slot, home, away, home_seed, away_seed)
  select p_id, x.stage, x.grp, x.round, x.slot, x.home, x.away, x.home_seed, x.away_seed
  from jsonb_to_recordset(p_matches) x(stage text, grp int, round int, slot int, home uuid, away uuid, home_seed text, away_seed text);
end $$;

create or replace function public.tournament_clear(p_user uuid, p_id uuid)
returns void language plpgsql set search_path = public as $$
begin
  perform manager_check(p_user, (select pitch_id from tournaments where id = p_id));
  delete from tournament_matches where tournament_id = p_id;
end $$;

-- finiti i gironi: chi passa va al suo posto nella fase finale ({"A1": id, …}, calcolato dal server)
create or replace function public.tournament_seed(p_user uuid, p_id uuid, p_seeds jsonb)
returns void language plpgsql set search_path = public as $$
begin
  perform manager_check(p_user, (select pitch_id from tournaments where id = p_id));
  if exists (select 1 from tournament_matches where tournament_id = p_id and stage = 'finale' and home_goals is not null) then
    raise exception 'La fase finale è già iniziata';
  end if;
  update tournament_matches set home = coalesce((p_seeds->>home_seed)::uuid, home)
    where tournament_id = p_id and stage = 'finale' and home_seed is not null;
  update tournament_matches set away = coalesce((p_seeds->>away_seed)::uuid, away)
    where tournament_id = p_id and stage = 'finale' and away_seed is not null;
end $$;

-- giorno, ora e risultato di una partita. Nella fase finale non si pareggia: servono i rigori,
-- e chi vince passa al turno dopo (finché quella partita non ha un risultato).
create or replace function public.tournament_match_save(p_user uuid, p_match uuid, p_at timestamptz,
  p_home int, p_away int, p_home_pens int, p_away_pens int)
returns void language plpgsql set search_path = public as $$
declare m tournament_matches; nxt tournament_matches; w uuid;
begin
  select * into m from tournament_matches where id = p_match for update;
  if m.id is null then raise exception 'Partita non trovata'; end if;
  perform manager_check(p_user, (select pitch_id from tournaments where id = m.tournament_id));
  if (p_home is null) <> (p_away is null) then raise exception 'Scrivi i gol di tutte e due'; end if;
  if p_home is not null and (m.home is null or m.away is null) then raise exception 'Le squadre di questa partita non si sanno ancora'; end if;
  if m.stage = 'girone' or p_home is distinct from p_away or p_home is null then p_home_pens := null; p_away_pens := null;
  elsif p_home_pens is null or p_away_pens is null or p_home_pens = p_away_pens then raise exception 'Pareggio: scrivi i rigori';
  end if;
  update tournament_matches set starts_at = p_at, home_goals = p_home, away_goals = p_away, home_pens = p_home_pens, away_pens = p_away_pens
    where id = p_match returning * into m;
  if m.stage <> 'finale' then return; end if;
  w := case when m.home_goals is null then null
    when m.home_goals > m.away_goals or (m.home_goals = m.away_goals and m.home_pens > m.away_pens) then m.home else m.away end;
  select * into nxt from tournament_matches where tournament_id = m.tournament_id and stage = 'finale' and round = m.round + 1 and slot = m.slot / 2 for update;
  if nxt.id is null or w is not distinct from (case when m.slot % 2 = 0 then nxt.home else nxt.away end) then return; end if;
  if nxt.home_goals is not null then raise exception 'La partita del turno dopo ha già un risultato'; end if;
  if m.slot % 2 = 0 then update tournament_matches set home = w where id = nxt.id;
  else update tournament_matches set away = w where id = nxt.id; end if;
end $$;

-- con il calendario fatto le squadre non cambiano più
create or replace function public.tournament_join(p_user uuid, p_id uuid, p_team text, p_name text, p_phone text)
returns uuid[] language plpgsql set search_path = public as $$
declare t tournaments;
begin
  if p_user is null then raise exception 'Entra per iscrivere la squadra'; end if;
  select x.* into t from tournaments x join pitches p on p.id = x.pitch_id where x.id = p_id and p.active for update of x;
  if t.id is null or t.cancelled then raise exception 'Questo torneo non c''è più'; end if;
  if t.signup_until < (now() at time zone 'Europe/Rome')::date
    or exists (select 1 from tournament_matches where tournament_id = p_id) then raise exception 'Le iscrizioni sono chiuse'; end if;
  if (select count(*) from tournament_teams where tournament_id = p_id) >= t.max_teams then raise exception 'Il torneo è al completo'; end if;
  if exists (select 1 from tournament_teams where tournament_id = p_id and captain = p_user) then raise exception 'Hai già iscritto una squadra'; end if;
  if exists (select 1 from tournament_teams where tournament_id = p_id and lower(name) = lower(p_team)) then raise exception 'C''è già una squadra con questo nome'; end if;
  insert into tournament_teams (tournament_id, name, captain, captain_name, phone) values (p_id, p_team, p_user, p_name, p_phone);
  return array(select user_id from pitch_managers where pitch_id = t.pitch_id);
end $$;

create or replace function public.tournament_leave(p_user uuid, p_team uuid)
returns void language plpgsql set search_path = public as $$
declare x tournament_teams; t tournaments;
begin
  select * into x from tournament_teams where id = p_team;
  if x.id is null then raise exception 'Squadra non trovata'; end if;
  select * into t from tournaments where id = x.tournament_id;
  if exists (select 1 from tournament_matches where tournament_id = t.id) then
    raise exception 'Il calendario è già fatto: per cambiare le squadre cancellalo';
  end if;
  if not exists (select 1 from pitch_managers where pitch_id = t.pitch_id and user_id = p_user) then
    if x.captain is distinct from p_user then raise exception 'Solo il capitano può ritirare la squadra'; end if;
    if t.signup_until < (now() at time zone 'Europe/Rome')::date then raise exception 'Le iscrizioni sono chiuse: chiama il campo'; end if;
  end if;
  delete from tournament_teams where id = p_team;
end $$;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname like 'tournament\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

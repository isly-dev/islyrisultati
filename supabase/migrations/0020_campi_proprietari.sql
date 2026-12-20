-- Isly: chi ha un campo lo iscrive da solo, come un annuncio. Resta "in attesa" finché un amministratore
-- non lo approva; intanto lo vede solo chi lo gestisce. Annuncio con servizi, descrizione e foto (facoltative).
-- Tornei organizzati dal campo, con le squadre che si iscrivono. Come le prenotazioni: tutto passa dal server.

-- ───────────── Annuncio ─────────────
alter table public.pitches
  add column review text not null default 'ok' check (review in ('attesa', 'ok', 'no')),
  add column review_note text check (char_length(review_note) <= 200),   -- perché non va: lo legge chi lo gestisce
  add column description text check (char_length(description) <= 600),
  add column features text[] not null default '{}'
    check (features <@ array['coperto', 'luci', 'sintetico', 'spogliatoi', 'docce', 'bar', 'parcheggio', 'scarpe']::text[]),
  add column photos text[] not null default '{}' check (cardinality(photos) <= 5), -- percorsi nel bucket "campi"
  add column created_at timestamptz not null default now();

-- foto leggibili da tutti; si caricano solo dal server
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('campi', 'campi', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;

-- un campo in attesa o non approvato non si prenota: booking_slots vuole già pitches.active

-- iscrive un campo nuovo: chi lo iscrive ne diventa gestore
create or replace function public.pitch_submit(p_user uuid, p_name text, p_city text, p_address text, p_phone text,
  p_lat double precision, p_lng double precision, p_description text, p_features text[])
returns uuid language plpgsql set search_path = public as $$
declare id uuid;
begin
  if p_user is null then raise exception 'Entra per iscrivere un campo'; end if;
  if (select count(*) from pitch_managers m join pitches p on p.id = m.pitch_id where m.user_id = p_user and p.review = 'attesa') >= 3 then
    raise exception 'Hai già 3 campi in attesa: aspetta che li controlliamo';
  end if;
  if exists (select 1 from pitches where lower(city) = lower(p_city) and lower(name) = lower(p_name)) then
    raise exception 'C''è già un campo con questo nome in questa città';
  end if;
  insert into pitches (name, city, address, phone, lat, lng, description, features, active, review)
  values (p_name, p_city, p_address, p_phone, p_lat, p_lng, p_description, coalesce(p_features, '{}'), false, 'attesa')
  returning pitches.id into id;
  insert into pitch_managers values (id, p_user);
  return id;
end $$;

-- modifica l'annuncio; nome e città solo finché non è approvato. Un campo rifiutato torna in attesa.
create or replace function public.pitch_listing(p_user uuid, p_pitch uuid, p_name text, p_city text, p_address text,
  p_lat double precision, p_lng double precision, p_description text, p_features text[])
returns void language plpgsql set search_path = public as $$
declare r text;
begin
  perform manager_check(p_user, p_pitch);
  select review into r from pitches where id = p_pitch for update;
  if r <> 'ok' and exists (select 1 from pitches where id <> p_pitch and lower(city) = lower(p_city) and lower(name) = lower(p_name)) then
    raise exception 'C''è già un campo con questo nome in questa città';
  end if;
  update pitches set
    name = case when r = 'ok' then name else p_name end,
    city = case when r = 'ok' then city else p_city end,
    address = p_address, lat = p_lat, lng = p_lng, description = p_description, features = coalesce(p_features, '{}'),
    review = case when r = 'no' then 'attesa' else r end
  where id = p_pitch;
end $$;

create or replace function public.pitch_photo(p_user uuid, p_pitch uuid, p_path text, p_add boolean)
returns text[] language plpgsql set search_path = public as $$
declare ph text[];
begin
  perform manager_check(p_user, p_pitch);
  if p_path not like p_pitch::text || '/%' then raise exception 'Foto non trovata'; end if;
  select photos into ph from pitches where id = p_pitch for update;
  if p_add and cardinality(ph) >= 5 then raise exception 'Al massimo 5 foto'; end if;
  update pitches set photos = case when p_add then array_append(photos, p_path) else array_remove(photos, p_path) end
  where id = p_pitch returning photos into ph;
  return ph;
end $$;

-- ───────────── Amministratore ─────────────
-- chi è amministratore lo decide il server (ADMIN_EMAILS): queste funzioni le chiama solo lui
-- security definer: leggono le email in auth.users; si chiamano solo dal server (service_role)
create or replace function public.pitch_waiting()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.name, 'city', p.city, 'address', p.address, 'phone', p.phone, 'lat', p.lat, 'lng', p.lng,
    'description', p.description, 'features', p.features, 'photos', p.photos, 'created_at', p.created_at,
    'courts', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'size', c.size, 'price', c.price) order by c.created_at) from courts c where c.pitch_id = p.id and c.active), '[]'::jsonb),
    'managers', coalesce((select jsonb_agg(jsonb_build_object('name', pr.username, 'email', u.email)) from pitch_managers m join profiles pr on pr.id = m.user_id left join auth.users u on u.id = m.user_id where m.pitch_id = p.id), '[]'::jsonb)
  ) order by p.created_at), '[]'::jsonb)
  from pitches p where p.review = 'attesa'
$$;

-- approva o rifiuta; restituisce i gestori da avvisare
create or replace function public.pitch_review(p_pitch uuid, p_ok boolean, p_note text)
returns uuid[] language plpgsql set search_path = public as $$
begin
  update pitches set review = case when p_ok then 'ok' else 'no' end, active = p_ok,
    review_note = case when p_ok then null else p_note end
  where id = p_pitch and review = 'attesa';
  if not found then raise exception 'Questo campo è già stato controllato'; end if;
  return array(select user_id from pitch_managers where pitch_id = p_pitch);
end $$;

create or replace function public.admin_ids(p_emails text[])
returns uuid[] language sql stable security definer set search_path = public as $$
  select array(select id from auth.users where lower(email) = any (select lower(e) from unnest(p_emails) e))
$$;

-- i centri che gestisci, ora con l'annuncio e lo stato della revisione
create or replace function public.manager_pitches(p_user uuid)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.name, 'city', p.city, 'address', p.address, 'lat', p.lat, 'lng', p.lng, 'phone', p.phone, 'managed', p.managed,
    'opens', to_char(p.opens, 'HH24:MI'), 'closes', to_char(p.closes, 'HH24:MI'),
    'slot_minutes', p.slot_minutes, 'weekdays', p.weekdays, 'auto_confirm', p.auto_confirm,
    'review', p.review, 'review_note', p.review_note, 'description', p.description, 'features', p.features, 'photos', p.photos,
    'waiting', (select count(*) from bookings b join courts c on c.id = b.court_id where c.pitch_id = p.id and b.status = 'requested' and b.starts_at > now()),
    'courts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'size', c.size, 'price', c.price) order by c.created_at)
      from courts c where c.pitch_id = p.id and c.active), '[]'::jsonb)) order by p.name), '[]'::jsonb)
  from pitch_managers m join pitches p on p.id = m.pitch_id where m.user_id = p_user
$$;

-- ───────────── Tornei ─────────────
create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches on delete cascade,
  name text not null check (char_length(name) between 3 and 60),
  starts_on date not null,
  ends_on date not null,
  signup_until date not null,
  team_size int not null check (team_size in (5, 6, 7, 8, 11)), -- giocatori in campo per squadra
  max_teams int not null check (max_teams between 2 and 64),
  fee int not null default 0 check (fee between 0 and 2000),    -- euro a squadra, si pagano al campo
  prize text check (char_length(prize) <= 120),
  description text check (char_length(description) <= 600),
  cancelled boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on and signup_until <= starts_on)
);
create index tournaments_pitch on public.tournaments (pitch_id, starts_on);

create table public.tournament_teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  captain uuid not null references public.profiles on delete cascade,
  captain_name text not null check (char_length(captain_name) between 1 and 40),
  phone text not null check (char_length(phone) between 6 and 20), -- lo vede solo il gestore
  created_at timestamptz not null default clock_timestamp(),
  unique (tournament_id, captain)
);
create unique index tournament_teams_name on public.tournament_teams (tournament_id, lower(name));

alter table public.tournaments enable row level security;
alter table public.tournament_teams enable row level security;
grant select, insert, update, delete on public.tournaments, public.tournament_teams to service_role;

create or replace function public.tournament_save(p_user uuid, p_pitch uuid, p_id uuid, p_name text, p_starts date, p_ends date,
  p_signup date, p_team_size int, p_max int, p_fee int, p_prize text, p_description text, p_cancelled boolean)
returns uuid language plpgsql set search_path = public as $$
declare tid uuid := p_id;
begin
  perform manager_check(p_user, p_pitch);
  if p_ends < p_starts then raise exception 'Il torneo finisce prima di iniziare'; end if;
  if p_signup > p_starts then raise exception 'Le iscrizioni devono chiudere entro l''inizio'; end if;
  if tid is null then
    if p_starts < (now() at time zone 'Europe/Rome')::date then raise exception 'Il torneo non può iniziare nel passato'; end if;
    insert into tournaments (pitch_id, name, starts_on, ends_on, signup_until, team_size, max_teams, fee, prize, description)
    values (p_pitch, p_name, p_starts, p_ends, p_signup, p_team_size, p_max, p_fee, p_prize, p_description) returning id into tid;
  else
    if p_max < (select count(*) from tournament_teams where tournament_id = tid) then raise exception 'Ci sono già più squadre iscritte'; end if;
    update tournaments set name = p_name, starts_on = p_starts, ends_on = p_ends, signup_until = p_signup, team_size = p_team_size,
      max_teams = p_max, fee = p_fee, prize = p_prize, description = p_description, cancelled = p_cancelled
    where id = tid and pitch_id = p_pitch;
    if not found then raise exception 'Torneo non trovato'; end if;
  end if;
  return tid;
end $$;

-- un torneo: chi lo gestisce vede i telefoni dei capitani, gli altri solo i nomi
create or replace function public.tournament_get(p_id uuid, p_user uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'name', t.name, 'starts_on', t.starts_on, 'ends_on', t.ends_on, 'signup_until', t.signup_until,
    'team_size', t.team_size, 'max_teams', t.max_teams, 'fee', t.fee, 'prize', t.prize, 'description', t.description, 'cancelled', t.cancelled,
    'pitch', jsonb_build_object('id', p.id, 'name', p.name, 'city', p.city, 'address', p.address, 'phone', p.phone),
    'manager', mg.yes,
    'mine', (select id from tournament_teams where tournament_id = t.id and captain = p_user),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'captain', x.captain_name,
      'phone', case when mg.yes then x.phone end) order by x.created_at) from tournament_teams x where x.tournament_id = t.id), '[]'::jsonb))
  from tournaments t join pitches p on p.id = t.pitch_id
  cross join lateral (select exists (select 1 from pitch_managers where pitch_id = p.id and user_id = p_user) yes) mg
  where t.id = p_id and (p.active or mg.yes)
$$;

-- i tornei non ancora finiti dei campi pubblicati (di un campo, o di tutti)
create or replace function public.tournament_list(p_pitch uuid default null)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'name', t.name, 'starts_on', t.starts_on, 'ends_on', t.ends_on, 'signup_until', t.signup_until,
    'team_size', t.team_size, 'max_teams', t.max_teams, 'fee', t.fee, 'prize', t.prize,
    'pitch', jsonb_build_object('id', p.id, 'name', p.name, 'city', p.city),
    'teams', (select count(*) from tournament_teams where tournament_id = t.id)) order by t.starts_on, t.name), '[]'::jsonb)
  from tournaments t join pitches p on p.id = t.pitch_id
  where p.active and not t.cancelled and t.ends_on >= (now() at time zone 'Europe/Rome')::date
    and (p_pitch is null or p.id = p_pitch)
$$;

-- per chi gestisce: anche quelli annullati o finiti
create or replace function public.tournament_mine(p_user uuid, p_pitch uuid)
returns jsonb language plpgsql stable set search_path = public as $$
begin
  perform manager_check(p_user, p_pitch);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'starts_on', t.starts_on, 'ends_on', t.ends_on,
    'cancelled', t.cancelled, 'max_teams', t.max_teams, 'teams', (select count(*) from tournament_teams where tournament_id = t.id)) order by t.starts_on desc), '[]'::jsonb)
    from tournaments t where t.pitch_id = p_pitch);
end $$;

-- iscrive una squadra; restituisce i gestori da avvisare
create or replace function public.tournament_join(p_user uuid, p_id uuid, p_team text, p_name text, p_phone text)
returns uuid[] language plpgsql set search_path = public as $$
declare t tournaments;
begin
  if p_user is null then raise exception 'Entra per iscrivere la squadra'; end if;
  select x.* into t from tournaments x join pitches p on p.id = x.pitch_id where x.id = p_id and p.active for update of x;
  if t.id is null or t.cancelled then raise exception 'Questo torneo non c''è più'; end if;
  if t.signup_until < (now() at time zone 'Europe/Rome')::date then raise exception 'Le iscrizioni sono chiuse'; end if;
  if (select count(*) from tournament_teams where tournament_id = p_id) >= t.max_teams then raise exception 'Il torneo è al completo'; end if;
  if exists (select 1 from tournament_teams where tournament_id = p_id and captain = p_user) then raise exception 'Hai già iscritto una squadra'; end if;
  if exists (select 1 from tournament_teams where tournament_id = p_id and lower(name) = lower(p_team)) then raise exception 'C''è già una squadra con questo nome'; end if;
  insert into tournament_teams (tournament_id, name, captain, captain_name, phone) values (p_id, p_team, p_user, p_name, p_phone);
  return array(select user_id from pitch_managers where pitch_id = t.pitch_id);
end $$;

-- il capitano ritira la sua squadra (fino alla chiusura delle iscrizioni), o il gestore ne toglie una
create or replace function public.tournament_leave(p_user uuid, p_team uuid)
returns void language plpgsql set search_path = public as $$
declare x tournament_teams; t tournaments;
begin
  select * into x from tournament_teams where id = p_team;
  if x.id is null then raise exception 'Squadra non trovata'; end if;
  select * into t from tournaments where id = x.tournament_id;
  if not exists (select 1 from pitch_managers where pitch_id = t.pitch_id and user_id = p_user) then
    if x.captain is distinct from p_user then raise exception 'Solo il capitano può ritirare la squadra'; end if;
    if t.signup_until < (now() at time zone 'Europe/Rome')::date then raise exception 'Le iscrizioni sono chiuse: chiama il campo'; end if;
  end if;
  delete from tournament_teams where id = p_team;
end $$;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
    and (proname like 'pitch\_%' or proname like 'tournament\_%' or proname in ('admin_ids', 'manager_pitches')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

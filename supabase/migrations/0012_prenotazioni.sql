-- Isly: prenotazione dei campi. Chi gioca vede gli orari liberi e prenota, il gestore ha il suo calendario
-- e segna anche chi telefona. Un campo senza gestore iscritto resta com'era: si chiama.
-- Come le partitelle: dalle API pubbliche non si vede nulla, passa tutto dal server.

create extension if not exists btree_gist with schema public;

-- ───────────── Orari del centro ─────────────
alter table public.pitches
  add column managed boolean not null default false,      -- c'è un gestore iscritto: si prenota dall'app
  add column opens time not null default '17:00',
  add column closes time not null default '24:00',
  add column slot_minutes int not null default 60 check (slot_minutes in (60, 75, 90, 120)),
  add column weekdays int[] not null default '{1,2,3,4,5,6,7}' check (weekdays <@ '{1,2,3,4,5,6,7}'), -- 1 = lunedì
  add column auto_confirm boolean not null default false, -- senza, ogni richiesta aspetta il sì del gestore
  add constraint pitches_hours check (closes >= opens + interval '1 hour' and closes > opens);

-- un centro può avere più campi
create table public.courts (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  size int not null default 10 check (size in (10, 14, 16, 22)), -- giocatori in tutto
  price int not null check (price between 0 and 1000),            -- euro a partita
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp()
);
create index courts_pitch on public.courts (pitch_id);

create table public.pitch_managers (
  pitch_id uuid not null references public.pitches on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  primary key (pitch_id, user_id)
);

-- link usa e getta per far entrare un gestore
create table public.pitch_invites (
  code text primary key default replace(gen_random_uuid()::text, '-', ''),
  pitch_id uuid not null references public.pitches on delete cascade,
  used_by uuid references public.profiles on delete set null,
  used_at timestamptz,
  expires_at timestamptz not null default now() + interval '30 days'
);

-- ───────────── Prenotazioni ─────────────
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references public.courts on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  status text not null check (status in ('requested', 'confirmed', 'declined', 'cancelled')),
  source text not null check (source in ('app', 'phone')),
  name text not null check (char_length(name) between 1 and 40),
  phone text check (char_length(phone) <= 20),   -- lo vede solo il gestore
  price int not null,
  user_id uuid references public.profiles on delete cascade,
  pickup_id uuid references public.pickups on delete cascade,
  series uuid,                                   -- stesso gruppo ogni settimana
  created_at timestamptz not null default clock_timestamp(),
  -- mai due gruppi sullo stesso campo alla stessa ora, qualunque cosa faccia il codice
  constraint bookings_no_overlap exclude using gist (court_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('requested', 'confirmed'))
);
create index bookings_pickup on public.bookings (pickup_id);
create index bookings_user on public.bookings (user_id);

alter table public.courts enable row level security;
alter table public.pitch_managers enable row level security;
alter table public.pitch_invites enable row level security;
alter table public.bookings enable row level security;
grant select, insert, update, delete on public.courts, public.pitch_managers, public.pitch_invites, public.bookings to service_role;

-- la partita mostra "Prenotato" solo con il sì del gestore; annullata la partita, l'orario torna libero
create or replace function public.booking_to_pickup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.pickup_id is not null then
    update pickups set booked = (new.status = 'confirmed') where id = new.pickup_id and booked is distinct from (new.status = 'confirmed');
  end if;
  return null;
end $$;
create trigger bookings_to_pickup after insert or update of status on public.bookings
  for each row execute function public.booking_to_pickup();

create or replace function public.pickup_frees_court() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update bookings set status = 'cancelled' where pickup_id = new.id and status in ('requested', 'confirmed');
  return null;
end $$;
create trigger pickups_free_court after update of cancelled on public.pickups
  for each row when (new.cancelled and not old.cancelled) execute function public.pickup_frees_court();

-- ───────────── Orari ─────────────
-- gli orari di un giorno, con l'eventuale prenotazione che li occupa. Ora italiana.
create or replace function public.booking_slots(p_pitch uuid, p_day date)
returns table (court_id uuid, starts_at timestamptz, ends_at timestamptz, taken boolean)
language sql stable set search_path = public as $$
  select c.id, s.a, s.b, exists (
    select 1 from bookings b where b.court_id = c.id and b.status in ('requested', 'confirmed')
      and tstzrange(b.starts_at, b.ends_at) && tstzrange(s.a, s.b))
  from pitches p
  join courts c on c.pitch_id = p.id and c.active
  cross join lateral (
    select t at time zone 'Europe/Rome' as a, (t + make_interval(mins => p.slot_minutes)) at time zone 'Europe/Rome' as b
    from generate_series(p_day + p.opens::interval, p_day + p.closes::interval - make_interval(mins => p.slot_minutes), make_interval(mins => p.slot_minutes)) t
  ) s
  where p.id = p_pitch and p.active and p.managed and extract(isodow from p_day)::int = any (p.weekdays)
  order by s.a, c.created_at
$$;

-- quello che vede chi gioca: nessun nome, solo libero o preso
create or replace function public.booking_day(p_pitch uuid, p_day date)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'courts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'size', c.size, 'price', c.price) order by c.created_at)
      from courts c where c.pitch_id = p_pitch and c.active), '[]'::jsonb),
    'slots', coalesce((select jsonb_agg(jsonb_build_object('court', s.court_id, 'start', s.starts_at, 'free', not s.taken and s.starts_at > now()))
      from booking_slots(p_pitch, p_day) s), '[]'::jsonb))
$$;

-- controlla che l'orario esista e sia libero, e tiene fermo il campo fino a fine operazione
create or replace function public.booking_claim(p_court uuid, p_start timestamptz)
returns timestamptz language plpgsql set search_path = public as $$
declare c courts; s record;
begin
  select * into c from courts where id = p_court and active for update;
  if c.id is null then raise exception 'Questo campo non è più disponibile'; end if;
  if p_start <= now() then raise exception 'Questo orario è già passato'; end if;
  select * into s from booking_slots(c.pitch_id, (p_start at time zone 'Europe/Rome')::date) x where x.court_id = p_court and x.starts_at = p_start;
  if s.court_id is null then raise exception 'Questo orario non c''è più: scegline un altro'; end if;
  if s.taken then raise exception 'Questo orario è appena stato preso: scegline un altro'; end if;
  return s.ends_at;
end $$;

-- prenota: crea la partita, o sposta su quell'orario una partita già creata
create or replace function public.booking_create(p_user uuid, p_name text, p_phone text, p_court uuid, p_start timestamptz, p_code text default null)
returns jsonb language plpgsql set search_path = public as $$
declare e timestamptz; c courts; p pitches; g pickups; k text := p_code; st text;
begin
  if p_start > now() + interval '30 days' then raise exception 'Si prenota fino a 30 giorni prima'; end if;
  if (select count(*) from bookings where user_id = p_user and source = 'app' and status in ('requested', 'confirmed') and starts_at > now()) >= 4 then
    raise exception 'Hai già 4 campi prenotati: disdicine uno prima';
  end if;
  e := booking_claim(p_court, p_start);
  select * into c from courts where id = p_court;
  select * into p from pitches where id = c.pitch_id;
  if k is null then
    k := pickup_create(p_user, p_name, p_start, c.size, p.id, null, c.price);
  else
    g := pickup_open(k, p_user);
    if exists (select 1 from bookings where pickup_id = g.id and status in ('requested', 'confirmed')) then
      raise exception 'Per questa partita hai già un campo: disdicilo prima';
    end if;
    update pickups set kickoff = p_start, pitch_id = p.id, place = null, price = c.price where id = g.id;
  end if;
  select * into g from pickups where code = k;
  st := case when p.auto_confirm then 'confirmed' else 'requested' end;
  insert into bookings (court_id, starts_at, ends_at, status, source, name, phone, price, user_id, pickup_id)
  values (c.id, p_start, e, st, 'app', p_name, p_phone, c.price, p_user, g.id);
  return jsonb_build_object('code', k, 'status', st);
end $$;

-- chi organizza disdice il campo e tiene la partita
create or replace function public.booking_cancel(p_code text, p_user uuid)
returns void language plpgsql set search_path = public as $$
declare g pickups;
begin
  g := pickup_open(p_code, p_user);
  update bookings set status = 'cancelled' where pickup_id = g.id and status in ('requested', 'confirmed');
end $$;

-- la partita ora dice anche a che punto è la prenotazione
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
        'name', p.name, 'going', p.going, 'side', p.side) order by p.answered_at)
      from pickup_players p where p.pickup_id = g.id), '[]'::jsonb))
  from pickups g left join pitches c on c.id = g.pitch_id
  where g.code = p_code
$$;

-- ───────────── Gestore ─────────────
-- Da eseguire a mano nell'SQL Editor: select pitch_invite('Termoli', 'Via Pertini');
create or replace function public.pitch_invite(p_city text, p_name text)
returns text language plpgsql set search_path = public as $$
declare k text;
begin
  insert into pitch_invites (pitch_id) select id from pitches where city = p_city and name = p_name returning code into k;
  if k is null then raise exception 'Campo non trovato'; end if;
  return '/gestore/entra/' || k;
end $$;

create or replace function public.manager_invite(p_code text)
returns text language sql stable set search_path = public as $$
  select p.name from pitch_invites i join pitches p on p.id = i.pitch_id
  where i.code = p_code and i.used_at is null and i.expires_at > now()
$$;

create or replace function public.manager_enter(p_code text, p_user uuid)
returns uuid language plpgsql set search_path = public as $$
declare i pitch_invites;
begin
  select * into i from pitch_invites where code = p_code for update;
  if i.code is null or i.used_at is not null or i.expires_at <= now() then raise exception 'Questo invito non è più valido'; end if;
  insert into pitch_managers values (i.pitch_id, p_user) on conflict do nothing;
  update pitch_invites set used_by = p_user, used_at = now() where code = p_code;
  return i.pitch_id;
end $$;

create or replace function public.manager_check(p_user uuid, p_pitch uuid)
returns void language plpgsql stable set search_path = public as $$
begin
  if p_user is null or not exists (select 1 from pitch_managers where pitch_id = p_pitch and user_id = p_user) then
    raise exception 'Solo il gestore può farlo';
  end if;
end $$;

create or replace function public.manager_pitches(p_user uuid)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.name, 'phone', p.phone, 'managed', p.managed, 'opens', to_char(p.opens, 'HH24:MI'), 'closes', to_char(p.closes, 'HH24:MI'),
    'slot_minutes', p.slot_minutes, 'weekdays', p.weekdays, 'auto_confirm', p.auto_confirm,
    'waiting', (select count(*) from bookings b join courts c on c.id = b.court_id where c.pitch_id = p.id and b.status = 'requested' and b.starts_at > now()),
    'courts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'size', c.size, 'price', c.price) order by c.created_at)
      from courts c where c.pitch_id = p.id and c.active), '[]'::jsonb)) order by p.name), '[]'::jsonb)
  from pitch_managers m join pitches p on p.id = m.pitch_id where m.user_id = p_user
$$;

create or replace function public.manager_day(p_user uuid, p_pitch uuid, p_day date)
returns jsonb language plpgsql stable set search_path = public as $$
declare a timestamptz := p_day::timestamp at time zone 'Europe/Rome'; z timestamptz := (p_day + 1)::timestamp at time zone 'Europe/Rome';
begin
  perform manager_check(p_user, p_pitch);
  return jsonb_build_object(
    'slots', coalesce((select jsonb_agg(jsonb_build_object('court', s.court_id, 'start', s.starts_at, 'free', not s.taken)) from booking_slots(p_pitch, p_day) s), '[]'::jsonb),
    -- le prenotazioni del giorno, anche se nel frattempo gli orari sono cambiati, e le richieste dei prossimi giorni
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'court', b.court_id, 'court_name', c.name, 'start', b.starts_at, 'status', b.status,
        'source', b.source, 'name', b.name, 'phone', b.phone, 'price', b.price, 'series', b.series) order by b.starts_at, c.created_at)
      from bookings b join courts c on c.id = b.court_id
      where c.pitch_id = p_pitch and ((b.starts_at >= a and b.starts_at < z and b.status in ('requested', 'confirmed'))
        or (b.status = 'requested' and b.starts_at > now()))), '[]'::jsonb));
end $$;

-- chi telefona; p_weeks > 1 = ogni settimana, saltando le date già prese. Torna quante ne ha segnate.
create or replace function public.manager_add(p_user uuid, p_court uuid, p_start timestamptz, p_name text, p_phone text, p_weeks int)
returns int language plpgsql set search_path = public as $$
declare c courts; e timestamptz; t timestamptz; n int := 0; sr uuid := case when p_weeks > 1 then gen_random_uuid() end;
begin
  select * into c from courts where id = p_court;
  perform manager_check(p_user, c.pitch_id);
  if p_weeks not between 1 and 30 then raise exception 'Al massimo 30 settimane'; end if;
  for i in 0 .. p_weeks - 1 loop
    -- stessa ora italiana anche quando cambia l'ora legale
    t := ((p_start at time zone 'Europe/Rome') + make_interval(days => 7 * i)) at time zone 'Europe/Rome';
    begin
      e := booking_claim(p_court, t);
    exception when raise_exception then
      if i = 0 then raise; end if;
      continue;
    end;
    insert into bookings (court_id, starts_at, ends_at, status, source, name, phone, price, series)
    values (c.id, t, e, 'confirmed', 'phone', p_name, p_phone, c.price, sr);
    n := n + 1;
  end loop;
  return n;
end $$;

-- sì, no, o libera un orario già dato. p_all: anche le settimane dopo. Torna chi va avvisato.
create or replace function public.manager_decide(p_user uuid, p_booking uuid, p_yes boolean, p_all boolean default false)
returns jsonb language plpgsql set search_path = public as $$
declare b bookings; pid uuid;
begin
  select * into b from bookings where id = p_booking for update;
  select pitch_id into pid from courts where id = b.court_id;
  perform manager_check(p_user, pid);
  if b.status not in ('requested', 'confirmed') then raise exception 'Questa prenotazione è già stata disdetta'; end if;
  if p_yes then
    update bookings set status = 'confirmed' where id = b.id;
  else
    update bookings set status = 'declined'
    where id = b.id or (p_all and b.series is not null and series = b.series and starts_at > b.starts_at and status in ('requested', 'confirmed'));
  end if;
  return (select jsonb_build_object('user_id', b.user_id, 'code', g.code, 'start', b.starts_at, 'place', p.name)
    from pitches p left join pickups g on g.id = b.pickup_id where p.id = pid);
end $$;

create or replace function public.manager_settings(p_user uuid, p_pitch uuid, p_phone text, p_opens time, p_closes time, p_slot int, p_weekdays int[], p_auto boolean, p_managed boolean)
returns void language plpgsql set search_path = public as $$
begin
  perform manager_check(p_user, p_pitch);
  if p_closes::interval < p_opens::interval + make_interval(mins => p_slot) then raise exception 'L''orario di chiusura è troppo presto'; end if;
  if p_managed and not exists (select 1 from courts where pitch_id = p_pitch and active) then raise exception 'Aggiungi prima almeno un campo'; end if;
  update pitches set phone = p_phone, opens = p_opens, closes = p_closes, slot_minutes = p_slot, weekdays = p_weekdays, auto_confirm = p_auto, managed = p_managed where id = p_pitch;
end $$;

create or replace function public.manager_court(p_user uuid, p_pitch uuid, p_court uuid, p_name text, p_size int, p_price int, p_active boolean)
returns void language plpgsql set search_path = public as $$
begin
  perform manager_check(p_user, p_pitch);
  if p_court is null then
    if (select count(*) from courts where pitch_id = p_pitch and active) >= 8 then raise exception 'Al massimo 8 campi'; end if;
    insert into courts (pitch_id, name, size, price) values (p_pitch, p_name, p_size, p_price);
    return;
  end if;
  perform 1 from courts where id = p_court and pitch_id = p_pitch for update;
  if not found then raise exception 'Campo non trovato'; end if;
  if not p_active and exists (select 1 from bookings where court_id = p_court and status in ('requested', 'confirmed') and starts_at > now()) then
    raise exception 'Ci sono ancora prenotazioni su questo campo';
  end if;
  update courts set name = p_name, size = p_size, price = p_price, active = p_active where id = p_court;
  if not exists (select 1 from courts where pitch_id = p_pitch and active) then update pitches set managed = false where id = p_pitch; end if;
end $$;

-- da avvisare quando arriva o salta una prenotazione
create or replace function public.booking_watchers(p_code text)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('booking', b.id, 'name', b.name, 'court', c.name, 'start', b.starts_at, 'pitch', c.pitch_id,
    'users', coalesce((select jsonb_agg(m.user_id) from pitch_managers m where m.pitch_id = c.pitch_id), '[]'::jsonb))
  from pickups g join bookings b on b.pickup_id = g.id join courts c on c.id = b.court_id
  where g.code = p_code order by b.created_at desc limit 1
$$;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
    and (proname like 'pickup\_%' or proname like 'booking\_%' or proname like 'manager\_%' or proname = 'pitch_invite') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

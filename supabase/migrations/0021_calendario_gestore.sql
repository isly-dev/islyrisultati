-- Isly: il calendario del gestore, stile Airbnb. Regole su date, giorni della settimana e orari:
-- chiudere (ferie, manutenzione, un campo rotto), riaprire un orario dentro una chiusura, e prezzi diversi
-- (un orario solo, ogni sabato sera di un mese...). Vale la regola più recente. Le prenotazioni già fatte restano.

create table public.slot_rules (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches on delete cascade,
  court_id uuid references public.courts on delete cascade,   -- null = tutti i campi del centro
  kind text not null check (kind in ('chiuso', 'aperto', 'prezzo')),
  price int check (price between 0 and 1000),
  date_from date not null,
  date_to date not null,
  weekdays int[] check (weekdays <@ '{1,2,3,4,5,6,7}' and cardinality(weekdays) > 0), -- null = tutti i giorni; 1 = lunedì
  time_from time,                                              -- null = tutto il giorno
  time_to time,
  created_at timestamptz not null default clock_timestamp(),
  check (date_to >= date_from and date_to <= date_from + 400),
  check ((time_from is null) = (time_to is null) and (time_to is null or time_to > time_from)),
  check ((kind = 'prezzo') = (price is not null))
);
create index slot_rules_pitch on public.slot_rules (pitch_id, date_to);
alter table public.slot_rules enable row level security;
grant select, insert, update, delete on public.slot_rules to service_role;

-- la regola più recente di quel tipo per un orario (ora italiana: l'orario conta per il suo inizio)
create or replace function public.slot_rule(p_pitch uuid, p_court uuid, p_start timestamptz, p_kinds text[])
returns public.slot_rules language sql stable set search_path = public as $$
  select r.* from slot_rules r, lateral (select p_start at time zone 'Europe/Rome' as l) x
  where r.pitch_id = p_pitch and r.kind = any (p_kinds) and (r.court_id is null or r.court_id = p_court)
    and x.l::date between r.date_from and r.date_to
    and (r.weekdays is null or extract(isodow from x.l)::int = any (r.weekdays))
    and (r.time_from is null or (x.l::time >= r.time_from and x.l::time < r.time_to))
  order by r.created_at desc limit 1
$$;

-- tutti gli orari di un giorno, anche quelli chiusi, con il loro prezzo
create or replace function public.slot_list(p_pitch uuid, p_day date)
returns table (court_id uuid, starts_at timestamptz, ends_at timestamptz, taken boolean, price int, closed boolean, special boolean)
language sql stable set search_path = public as $$
  select c.id, s.a, s.b,
    exists (select 1 from bookings b where b.court_id = c.id and b.status in ('requested', 'confirmed') and tstzrange(b.starts_at, b.ends_at) && tstzrange(s.a, s.b)),
    coalesce(pr.price, c.price), coalesce(cl.kind = 'chiuso', false), pr.id is not null
  from pitches p
  join courts c on c.pitch_id = p.id and c.active
  cross join lateral (
    select t at time zone 'Europe/Rome' as a, (t + make_interval(mins => p.slot_minutes)) at time zone 'Europe/Rome' as b
    from generate_series(p_day + p.opens::interval, p_day + p.closes::interval - make_interval(mins => p.slot_minutes), make_interval(mins => p.slot_minutes)) t
  ) s
  left join lateral (select * from slot_rule(p.id, c.id, s.a, '{chiuso,aperto}')) cl on cl.id is not null
  left join lateral (select * from slot_rule(p.id, c.id, s.a, '{prezzo}')) pr on pr.id is not null
  where p.id = p_pitch and p.active and p.managed and extract(isodow from p_day)::int = any (p.weekdays)
  order by s.a, c.created_at
$$;

-- gli orari prenotabili: quelli chiusi spariscono, per chi gioca e per booking_claim
create or replace function public.booking_slots(p_pitch uuid, p_day date)
returns table (court_id uuid, starts_at timestamptz, ends_at timestamptz, taken boolean)
language sql stable set search_path = public as $$
  select court_id, starts_at, ends_at, taken from slot_list(p_pitch, p_day) where not closed
$$;

-- il prezzo di un orario: la regola, se c'è, se no quello del campo
create or replace function public.slot_price(p_court uuid, p_start timestamptz)
returns int language sql stable set search_path = public as $$
  select coalesce((select r.price from slot_rule(c.pitch_id, c.id, p_start, '{prezzo}') r where r.id is not null), c.price)
  from courts c where c.id = p_court
$$;

-- chi gioca vede anche il prezzo di ogni orario
create or replace function public.booking_day(p_pitch uuid, p_day date)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'courts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'size', c.size, 'price', c.price) order by c.created_at)
      from courts c where c.pitch_id = p_pitch and c.active), '[]'::jsonb),
    'slots', coalesce((select jsonb_agg(jsonb_build_object('court', s.court_id, 'start', s.starts_at, 'free', not s.taken and s.starts_at > now(), 'price', s.price))
      from slot_list(p_pitch, p_day) s where not s.closed), '[]'::jsonb))
$$;

-- come in 0012, ma col prezzo dell'orario
create or replace function public.booking_create(p_user uuid, p_name text, p_phone text, p_court uuid, p_start timestamptz, p_code text default null)
returns jsonb language plpgsql set search_path = public as $$
declare e timestamptz; c courts; p pitches; g pickups; k text := p_code; st text; pr int;
begin
  if p_start > now() + interval '30 days' then raise exception 'Si prenota fino a 30 giorni prima'; end if;
  if (select count(*) from bookings where user_id = p_user and source = 'app' and status in ('requested', 'confirmed') and starts_at > now()) >= 4 then
    raise exception 'Hai già 4 campi prenotati: disdicine uno prima';
  end if;
  e := booking_claim(p_court, p_start);
  select * into c from courts where id = p_court;
  select * into p from pitches where id = c.pitch_id;
  pr := slot_price(p_court, p_start);
  if k is null then
    k := pickup_create(p_user, p_name, p_start, c.size, p.id, null, pr);
  else
    g := pickup_open(k, p_user);
    if exists (select 1 from bookings where pickup_id = g.id and status in ('requested', 'confirmed')) then
      raise exception 'Per questa partita hai già un campo: disdicilo prima';
    end if;
    update pickups set kickoff = p_start, pitch_id = p.id, place = null, price = pr where id = g.id;
  end if;
  select * into g from pickups where code = k;
  st := case when p.auto_confirm then 'confirmed' else 'requested' end;
  insert into bookings (court_id, starts_at, ends_at, status, source, name, phone, price, user_id, pickup_id)
  values (c.id, p_start, e, st, 'app', p_name, p_phone, pr, p_user, g.id);
  return jsonb_build_object('code', k, 'status', st);
end $$;

-- come in 0012, ma col prezzo dell'orario (ogni settimana il suo)
create or replace function public.manager_add(p_user uuid, p_court uuid, p_start timestamptz, p_name text, p_phone text, p_weeks int)
returns int language plpgsql set search_path = public as $$
declare c courts; e timestamptz; t timestamptz; n int := 0; sr uuid := case when p_weeks > 1 then gen_random_uuid() end;
begin
  select * into c from courts where id = p_court;
  perform manager_check(p_user, c.pitch_id);
  if p_weeks not between 1 and 30 then raise exception 'Al massimo 30 settimane'; end if;
  for i in 0 .. p_weeks - 1 loop
    t := ((p_start at time zone 'Europe/Rome') + make_interval(days => 7 * i)) at time zone 'Europe/Rome';
    begin
      e := booking_claim(p_court, t);
    exception when raise_exception then
      if i = 0 then raise; end if;
      continue;
    end;
    insert into bookings (court_id, starts_at, ends_at, status, source, name, phone, price, series)
    values (c.id, t, e, 'confirmed', 'phone', p_name, p_phone, slot_price(c.id, t), sr);
    n := n + 1;
  end loop;
  return n;
end $$;

-- il giorno del gestore: anche gli orari chiusi, col prezzo
create or replace function public.manager_day(p_user uuid, p_pitch uuid, p_day date)
returns jsonb language plpgsql stable set search_path = public as $$
declare a timestamptz := p_day::timestamp at time zone 'Europe/Rome'; z timestamptz := (p_day + 1)::timestamp at time zone 'Europe/Rome';
begin
  perform manager_check(p_user, p_pitch);
  return jsonb_build_object(
    'slots', coalesce((select jsonb_agg(jsonb_build_object('court', s.court_id, 'start', s.starts_at, 'free', not s.taken, 'price', s.price,
      'closed', s.closed, 'special', s.special)) from slot_list(p_pitch, p_day) s), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'court', b.court_id, 'court_name', c.name, 'start', b.starts_at, 'status', b.status,
        'source', b.source, 'name', b.name, 'phone', b.phone, 'price', b.price, 'series', b.series) order by b.starts_at, c.created_at)
      from bookings b join courts c on c.id = b.court_id
      where c.pitch_id = p_pitch and ((b.starts_at >= a and b.starts_at < z and b.status in ('requested', 'confirmed'))
        or (b.status = 'requested' and b.starts_at > now()))), '[]'::jsonb));
end $$;

-- il mese: per ogni giorno orari, presi, chiusi, richieste e incasso previsto
create or replace function public.manager_month(p_user uuid, p_pitch uuid, p_month date)
returns jsonb language plpgsql stable set search_path = public as $$
declare d date := date_trunc('month', p_month)::date; out jsonb := '[]'::jsonb; a timestamptz; z timestamptz;
begin
  perform manager_check(p_user, p_pitch);
  while d < (date_trunc('month', p_month) + interval '1 month')::date loop
    a := d::timestamp at time zone 'Europe/Rome'; z := (d + 1)::timestamp at time zone 'Europe/Rome';
    out := out || (select jsonb_build_object('day', d,
      'slots', count(*) filter (where not s.closed), 'taken', count(*) filter (where s.taken and not s.closed),
      'closed', count(*) filter (where s.closed), 'special', count(*) filter (where s.special and not s.closed),
      'requests', (select count(*) from bookings b join courts c on c.id = b.court_id where c.pitch_id = p_pitch and b.status = 'requested' and b.starts_at >= a and b.starts_at < z),
      'booked', (select count(*) from bookings b join courts c on c.id = b.court_id where c.pitch_id = p_pitch and b.status = 'confirmed' and b.starts_at >= a and b.starts_at < z),
      'revenue', (select coalesce(sum(b.price), 0) from bookings b join courts c on c.id = b.court_id where c.pitch_id = p_pitch and b.status = 'confirmed' and b.starts_at >= a and b.starts_at < z))
      from slot_list(p_pitch, d) s);
    d := d + 1;
  end loop;
  return out;
end $$;

-- "Oggi": le prenotazioni da adesso ai prossimi 7 giorni
create or replace function public.manager_upcoming(p_user uuid, p_pitch uuid)
returns jsonb language plpgsql stable set search_path = public as $$
declare a timestamptz := (now() at time zone 'Europe/Rome')::date::timestamp at time zone 'Europe/Rome';
begin
  perform manager_check(p_user, p_pitch);
  return coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'court', b.court_id, 'court_name', c.name, 'start', b.starts_at, 'status', b.status,
      'source', b.source, 'name', b.name, 'phone', b.phone, 'price', b.price, 'series', b.series) order by b.starts_at, c.created_at)
    from bookings b join courts c on c.id = b.court_id
    where c.pitch_id = p_pitch and b.status in ('requested', 'confirmed') and b.starts_at >= a and b.starts_at < a + interval '7 days'), '[]'::jsonb);
end $$;

-- regole: crea, elenca (quelle non ancora passate), togli
create or replace function public.manager_rule(p_user uuid, p_pitch uuid, p_court uuid, p_kind text, p_price int,
  p_from date, p_to date, p_weekdays int[], p_time_from time, p_time_to time)
returns uuid language plpgsql set search_path = public as $$
declare rid uuid;
begin
  perform manager_check(p_user, p_pitch);
  if p_court is not null and not exists (select 1 from courts where id = p_court and pitch_id = p_pitch) then raise exception 'Campo non trovato'; end if;
  if p_to < p_from then raise exception 'La data di fine è prima di quella di inizio'; end if;
  if p_to > p_from + 400 then raise exception 'Al massimo un anno alla volta'; end if;
  if p_to < (now() at time zone 'Europe/Rome')::date then raise exception 'Queste date sono già passate'; end if;
  if p_time_from is not null and p_time_to <= p_time_from then raise exception 'L''orario di fine è prima di quello di inizio'; end if;
  -- stesse date, giorni, orari e campo: la regola nuova sostituisce quella vecchia; riaprire una chiusura uguale la toglie e basta
  delete from slot_rules r where r.pitch_id = p_pitch and r.court_id is not distinct from p_court
    and r.date_from = p_from and r.date_to = p_to and r.weekdays is not distinct from nullif(p_weekdays, '{}')
    and r.time_from is not distinct from p_time_from and r.time_to is not distinct from p_time_to
    and (r.kind = p_kind or (r.kind in ('chiuso', 'aperto') and p_kind in ('chiuso', 'aperto')));
  if found and p_kind = 'aperto' then return null; end if;
  insert into slot_rules (pitch_id, court_id, kind, price, date_from, date_to, weekdays, time_from, time_to)
  values (p_pitch, p_court, p_kind, case when p_kind = 'prezzo' then p_price end, p_from, p_to, nullif(p_weekdays, '{}'), p_time_from, p_time_to)
  returning slot_rules.id into rid;
  return rid;
end $$;

create or replace function public.manager_rules(p_user uuid, p_pitch uuid)
returns jsonb language plpgsql stable set search_path = public as $$
begin
  perform manager_check(p_user, p_pitch);
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'court', r.court_id, 'court_name', c.name, 'kind', r.kind, 'price', r.price,
      'from', r.date_from, 'to', r.date_to, 'weekdays', r.weekdays, 'time_from', to_char(r.time_from, 'HH24:MI'),
      'time_to', case when r.time_to = '24:00' then '24:00' else to_char(r.time_to, 'HH24:MI') end) order by r.date_from, r.created_at)
    from slot_rules r left join courts c on c.id = r.court_id
    where r.pitch_id = p_pitch and r.date_to >= (now() at time zone 'Europe/Rome')::date), '[]'::jsonb);
end $$;

create or replace function public.manager_rule_delete(p_user uuid, p_rule uuid)
returns void language plpgsql set search_path = public as $$
declare pid uuid;
begin
  select pitch_id into pid from slot_rules where id = p_rule;
  if pid is null then raise exception 'Regola non trovata'; end if;
  perform manager_check(p_user, pid);
  delete from slot_rules where id = p_rule;
end $$;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('slot_rule', 'slot_list', 'slot_price', 'booking_slots', 'booking_day', 'booking_create', 'manager_add', 'manager_day',
                    'manager_month', 'manager_upcoming', 'manager_rule', 'manager_rules', 'manager_rule_delete') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

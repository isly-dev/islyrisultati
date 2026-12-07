-- Isly Risultati: schema iniziale
create extension if not exists pgcrypto;

-- ───────────── Profili ─────────────
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null,
  avatar_url text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── Squadre e partite (scritte solo dal sync, service role) ─────────────
create table public.teams (
  id int primary key,               -- id football-data.org
  name text not null,
  short_name text,
  tla text
);

create table public.matches (
  id int primary key,               -- id football-data.org
  competition text not null default 'SA',
  season int not null,              -- anno di inizio stagione (2026 = 2026/27)
  matchday int not null,
  kickoff timestamptz not null,
  status text not null,             -- SCHEDULED, TIMED, IN_PLAY, PAUSED, FINISHED, POSTPONED...
  home_team_id int references public.teams,
  away_team_id int references public.teams,
  home_score int,
  away_score int,
  updated_at timestamptz not null default now()
);
create index matches_season_md on public.matches (competition, season, matchday);

-- ───────────── Gruppi ─────────────
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  competition text not null default 'SA',
  season int not null,
  invite_code text not null unique default substr(md5(gen_random_uuid()::text), 1, 8),
  owner_id uuid not null references public.profiles,
  rules jsonb not null default
    '{"exact":4,"diff":3,"tendency":2,"joker":true,"contrarian":1,"contrarianThreshold":0.25}',
  h2h_start_matchday int,
  h2h_players uuid[],               -- ordine congelato per il calendario scontri diretti
  cup_start_matchday int,
  cup_players uuid[],               -- giocatori in ordine di testa di serie
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create or replace function public.is_member(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid())
$$;

create or replace function public.is_admin(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid() and role = 'admin')
$$;

-- chi crea il gruppo ne diventa admin
create or replace function public.handle_new_group()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into group_members (group_id, user_id, role) values (new.id, new.owner_id, 'admin');
  return new;
end $$;
create trigger on_group_created after insert on public.groups
  for each row execute function public.handle_new_group();

-- entrare con il codice invito
create or replace function public.join_group(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  select id into g from groups where invite_code = lower(trim(code));
  if g is null then raise exception 'Codice invito non valido'; end if;
  insert into group_members (group_id, user_id) values (g, auth.uid()) on conflict do nothing;
  return g;
end $$;

-- ───────────── Pronostici ─────────────
create table public.predictions (
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  match_id int not null references public.matches,
  matchday int not null,
  home int not null check (home between 0 and 20),
  away int not null check (away between 0 and 20),
  is_joker boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id, match_id)
);
-- un solo Jolly per giornata
create unique index one_joker_per_matchday
  on public.predictions (group_id, user_id, matchday) where is_joker;

-- blocca i pronostici dal calcio d'inizio e copia la giornata
create or replace function public.guard_prediction()
returns trigger language plpgsql set search_path = public as $$
declare k timestamptz; md int;
begin
  select kickoff, matchday into k, md from matches where id = new.match_id;
  if k is null then raise exception 'Partita inesistente'; end if;
  if now() >= k then raise exception 'Partita già iniziata: pronostico bloccato'; end if;
  new.matchday := md;
  new.updated_at := now();
  return new;
end $$;
create trigger predictions_guard before insert or update on public.predictions
  for each row execute function public.guard_prediction();

create or replace function public.guard_prediction_delete()
returns trigger language plpgsql set search_path = public as $$
begin
  if exists (select 1 from matches where id = old.match_id and kickoff <= now()) then
    raise exception 'Partita già iniziata: pronostico bloccato';
  end if;
  return old;
end $$;
create trigger predictions_guard_delete before delete on public.predictions
  for each row execute function public.guard_prediction_delete();

-- ───────────── Domande bonus ─────────────
create table public.bonus_questions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  question text not null,
  points int not null default 5 check (points between 1 and 50),
  deadline timestamptz not null,
  correct_answer text,
  created_at timestamptz not null default now()
);

create table public.bonus_answers (
  question_id uuid not null references public.bonus_questions on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  answer text not null check (char_length(answer) between 1 and 80),
  primary key (question_id, user_id)
);

-- ───────────── Row Level Security ─────────────
alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.matches enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.predictions enable row level security;
alter table public.bonus_questions enable row level security;
alter table public.bonus_answers enable row level security;

create policy "profili leggibili" on public.profiles for select to authenticated using (true);
create policy "modifica il tuo profilo" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "squadre leggibili" on public.teams for select using (true);
create policy "partite leggibili" on public.matches for select using (true);

create policy "vedi i tuoi gruppi" on public.groups for select to authenticated
  using (public.is_member(id) or owner_id = auth.uid());
create policy "crea gruppo" on public.groups for insert to authenticated
  with check (owner_id = auth.uid());
create policy "admin modifica gruppo" on public.groups for update to authenticated
  using (public.is_admin(id));
create policy "admin elimina gruppo" on public.groups for delete to authenticated
  using (owner_id = auth.uid());

create policy "vedi membri" on public.group_members for select to authenticated
  using (public.is_member(group_id));
create policy "esci o rimuovi" on public.group_members for delete to authenticated
  using (user_id = auth.uid() or public.is_admin(group_id));

-- i pronostici altrui diventano visibili solo dal calcio d'inizio
create policy "vedi pronostici" on public.predictions for select to authenticated
  using (
    user_id = auth.uid()
    or (public.is_member(group_id)
        and exists (select 1 from public.matches m where m.id = match_id and m.kickoff <= now()))
  );
create policy "inserisci i tuoi" on public.predictions for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(group_id));
create policy "modifica i tuoi" on public.predictions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member(group_id));
create policy "elimina i tuoi" on public.predictions for delete to authenticated
  using (user_id = auth.uid());

create policy "vedi domande" on public.bonus_questions for select to authenticated
  using (public.is_member(group_id));
create policy "admin gestisce domande" on public.bonus_questions for all to authenticated
  using (public.is_admin(group_id)) with check (public.is_admin(group_id));

create policy "vedi risposte" on public.bonus_answers for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.bonus_questions q
               where q.id = question_id and q.deadline <= now() and public.is_member(q.group_id))
  );
create policy "rispondi" on public.bonus_answers for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.bonus_questions q
                where q.id = question_id and q.deadline > now() and public.is_member(q.group_id))
  );
create policy "cambia risposta" on public.bonus_answers for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.bonus_questions q where q.id = question_id and q.deadline > now())
  );

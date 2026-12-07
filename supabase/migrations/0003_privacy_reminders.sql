-- Isly Risultati: privacy dei profili, limiti all'admin, promemoria email

-- ───────────── Profili visibili solo a chi gioca nello stesso gruppo ─────────────
create or replace function public.shares_group(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from group_members a
    join group_members b on b.group_id = a.group_id
    where a.user_id = auth.uid() and b.user_id = other
  )
$$;

drop policy if exists "profili leggibili" on public.profiles;
create policy "profili del tuo gruppo" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_group(id));

-- ───────────── L'admin non può cambiare competizione, stagione, proprietario o codice ─────────────
create or replace function public.guard_group_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and (
       new.competition is distinct from old.competition
    or new.season is distinct from old.season
    or new.owner_id is distinct from old.owner_id
    or new.invite_code is distinct from old.invite_code
  ) then
    raise exception 'Competizione, stagione, proprietario e codice invito non si possono cambiare';
  end if;
  return new;
end $$;
create trigger groups_guard before update on public.groups
  for each row execute function public.guard_group_update();

-- ───────────── Promemoria email ─────────────
alter table public.profiles add column if not exists email_reminders boolean not null default true;

-- un promemoria per persona, gruppo e turno
create table public.reminder_log (
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  matchday int not null,
  sent_at timestamptz not null default now(),
  primary key (group_id, user_id, matchday)
);
alter table public.reminder_log enable row level security;
-- nessuna policy: lo scrive e legge solo il server (service role)

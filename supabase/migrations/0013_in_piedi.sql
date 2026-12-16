-- In piedi: chi non può più prendere il risultato esatto può gufare uno ancora in gara.
-- Un gufo a testa per partita, e non si cambia. Lo scrive solo il server, che controlla il punteggio.
create table public.jinxes (
  group_id uuid not null references public.groups on delete cascade,
  match_id int not null references public.matches on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  target_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id, match_id),
  check (user_id <> target_id)
);
alter table public.jinxes enable row level security;
create policy "vedi i gufi del tuo gruppo" on public.jinxes for select to authenticated using (public.is_member(group_id));
revoke all on public.jinxes from anon, authenticated;
grant select on public.jinxes to authenticated;
grant select, insert, update, delete on public.jinxes to service_role;

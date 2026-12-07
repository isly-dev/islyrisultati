-- Isly Risultati: notifiche push sul telefono

-- un'iscrizione per dispositivo/browser
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "vedi le tue iscrizioni" on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());
-- inserimento/cancellazione passano dal server (service role), che verifica l'utente

-- quali notifiche ricevere
alter table public.profiles add column if not exists push_prefs jsonb not null
  default '{"reminders": true, "results": true, "round": true, "bonus": true}';

-- evita di mandare due volte la stessa notifica
create table public.notification_log (
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null,
  ref text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);
alter table public.notification_log enable row level security;
-- nessuna policy: solo il server

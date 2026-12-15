-- Isly Risultati: notifiche nell'app nativa (Firebase Cloud Messaging)
-- Per 'android' e 'ios' la colonna endpoint contiene il token FCM e non ci sono chiavi web.
alter table public.push_subscriptions
  add column platform text not null default 'web' check (platform in ('web', 'android', 'ios')),
  alter column p256dh drop not null,
  alter column auth drop not null,
  add constraint push_web_keys check (platform <> 'web' or (p256dh is not null and auth is not null));

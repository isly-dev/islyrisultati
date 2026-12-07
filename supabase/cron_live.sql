-- Risultati "live": Supabase chiama /api/sync ogni 5 minuti (gratis, al posto del cron Vercel).
-- Abilita prima le estensioni pg_cron e pg_net (Database → Extensions), poi sostituisci URL e segreto.
select cron.schedule(
  'islyrisultati-sync',
  '*/5 * * * *',
  $$ select net.http_get(
       url := 'https://TUO-DOMINIO.vercel.app/api/sync',
       headers := jsonb_build_object('Authorization', 'Bearer IL_TUO_CRON_SECRET')
     ) $$
);
-- Per fermarlo: select cron.unschedule('islyrisultati-sync');

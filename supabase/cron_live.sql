-- Risultati: Supabase chiama /api/sync ogni 5 minuti (gratis, al posto del cron Vercel).
-- Abilita prima le estensioni pg_cron e pg_net (Database → Extensions), poi sostituisci URL e segreto.
select cron.schedule(
  'islyrisultati-sync',
  '*/5 * * * *',
  $$ select net.http_get(
       url := 'https://TUO-DOMINIO.vercel.app/api/sync',
       headers := jsonb_build_object('Authorization', 'Bearer IL_TUO_CRON_SECRET')
     ) $$
);
-- Promemoria email ogni ora (manda solo a chi ha pronostici mancanti nel turno che inizia entro 24 ore)
select cron.schedule(
  'islyrisultati-reminders',
  '7 * * * *',
  $$ select net.http_get(
       url := 'https://TUO-DOMINIO.vercel.app/api/reminders',
       headers := jsonb_build_object('Authorization', 'Bearer IL_TUO_CRON_SECRET')
     ) $$
);

-- Per fermarli: select cron.unschedule('islyrisultati-sync'); select cron.unschedule('islyrisultati-reminders');

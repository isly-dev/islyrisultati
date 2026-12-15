-- Risultati: Supabase chiama /api/sync ogni 5 minuti (gratis, al posto del cron Vercel).
-- Sostituisci URL e segreto, poi esegui.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
  'islyrisultati-sync',
  '*/5 * * * *',
  $$ select net.http_get(
       url := 'https://TUO-DOMINIO.vercel.app/api/sync',
       headers := jsonb_build_object('Authorization', 'Bearer IL_TUO_CRON_SECRET'),
       timeout_milliseconds := 60000
     ) $$
);
-- Durante le partite: ogni minuto, ma chiama il sito solo se c'è qualcosa in corso o sta per iniziare
select cron.schedule(
  'islyrisultati-live',
  '* * * * *',
  $$ select net.http_get(
       url := 'https://TUO-DOMINIO.vercel.app/api/sync?live=1',
       headers := jsonb_build_object('Authorization', 'Bearer IL_TUO_CRON_SECRET'),
       timeout_milliseconds := 60000
     )
     where exists (
       select 1 from public.matches
       where status in ('IN_PLAY', 'PAUSED')
          or (status <> 'FINISHED' and kickoff between now() - interval '3 hours' and now() + interval '5 minutes')
     ) $$
);
-- Promemoria email ogni ora (manda solo a chi ha pronostici mancanti nel turno che inizia entro 24 ore)
select cron.schedule(
  'islyrisultati-reminders',
  '7 * * * *',
  $$ select net.http_get(
       url := 'https://TUO-DOMINIO.vercel.app/api/reminders',
       headers := jsonb_build_object('Authorization', 'Bearer IL_TUO_CRON_SECRET'),
       timeout_milliseconds := 60000
     ) $$
);

-- Per fermarli: select cron.unschedule('islyrisultati-sync'); select cron.unschedule('islyrisultati-live'); select cron.unschedule('islyrisultati-reminders');

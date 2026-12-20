-- Velocità. Le schede della lega tengono in cache sul server quello che è uguale per tutti i membri:
-- la chiave dice quando quei dati sono cambiati.

-- updated_at cambia a ogni modifica di una partita, anche gol e minuto della diretta (prima solo col sync completo)
create or replace function public.touch_match()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists matches_touch on public.matches;
create trigger matches_touch before update on public.matches
  for each row when (old is distinct from new) execute function public.touch_match();

-- La chiave della cache: cambia quando cambia una partita della lega, quando ne inizia una (i pronostici degli altri
-- diventano visibili), quando scade una domanda bonus (le risposte diventano visibili), e con la lega, i suoi membri
-- (nome e foto compresi) e le domande. Così nessun salvataggio deve ricordarsi di svuotarla, nemmeno l'ingresso da link.
-- Con la RLS di chi chiama: null se non è della lega.
create or replace function public.group_stamp(g uuid)
returns text language sql stable set search_path = public as $$
  select concat_ws(':',
    (select max(m.updated_at) from matches m where m.competition = any(gr.competitions) and m.season = gr.season),
    (select count(*) from matches m where m.competition = any(gr.competitions) and m.season = gr.season and m.kickoff <= now()),
    (select count(*) from bonus_questions q where q.group_id = gr.id and q.deadline <= now()),
    md5(gr::text),
    (select md5(string_agg(concat_ws(',', gm.user_id, gm.role, p.username, p.avatar_url), ';' order by gm.user_id))
       from group_members gm left join profiles p on p.id = gm.user_id where gm.group_id = gr.id),
    (select md5(string_agg(q::text, ';' order by q.id)) from bonus_questions q where q.group_id = gr.id))
  from groups gr where gr.id = g
$$;
revoke all on function public.group_stamp(uuid) from public, anon;
grant execute on function public.group_stamp(uuid) to authenticated;

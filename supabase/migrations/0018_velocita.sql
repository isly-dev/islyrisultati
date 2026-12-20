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

-- ───────────── Indici ─────────────
create index if not exists group_members_user on public.group_members (user_id);
create index if not exists matches_comp_kickoff on public.matches (competition, kickoff);
create index if not exists matches_comp_season_kickoff on public.matches (competition, season, kickoff);

-- ───────────── RLS: auth.uid() una volta per query, non per riga ─────────────
-- (select auth.uid()) diventa un InitPlan: Postgres lo calcola una volta sola. Stesse regole di prima.
create or replace function public.is_member(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = (select auth.uid()))
$$;
create or replace function public.is_admin(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = (select auth.uid()) and role = 'admin')
$$;
create or replace function public.shares_group(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from group_members a
    join group_members b on b.group_id = a.group_id
    where a.user_id = (select auth.uid()) and b.user_id = other
  )
$$;

-- Le leghe di chi guarda, come insieme: in "vedi pronostici" si calcola una volta, is_member() invece per ogni riga
create or replace function public.my_groups()
returns setof uuid language sql stable security definer set search_path = public as $$
  select group_id from group_members where user_id = (select auth.uid())
$$;
revoke all on function public.my_groups() from public, anon;
grant execute on function public.my_groups() to authenticated;

alter policy "vedi pronostici" on public.predictions using (
  user_id = (select auth.uid())
  or (group_id in (select public.my_groups())
      and exists (select 1 from public.matches m where m.id = predictions.match_id and m.kickoff <= now())));
alter policy "inserisci i tuoi" on public.predictions with check (user_id = (select auth.uid()) and is_member(group_id));
alter policy "modifica i tuoi" on public.predictions using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and is_member(group_id));
alter policy "elimina i tuoi" on public.predictions using (user_id = (select auth.uid()));

alter policy "vedi i tuoi gruppi" on public.groups using (is_member(id) or owner_id = (select auth.uid()));
alter policy "crea gruppo" on public.groups with check (owner_id = (select auth.uid()));
alter policy "admin elimina gruppo" on public.groups using (owner_id = (select auth.uid()));

alter policy "esci o rimuovi" on public.group_members using (user_id = (select auth.uid()) or is_admin(group_id));

alter policy "vedi risposte" on public.bonus_answers using (
  user_id = (select auth.uid())
  or exists (select 1 from public.bonus_questions q where q.id = bonus_answers.question_id and q.deadline <= now() and is_member(q.group_id)));
alter policy "rispondi" on public.bonus_answers with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.bonus_questions q where q.id = bonus_answers.question_id and q.deadline > now() and is_member(q.group_id)));
alter policy "cambia risposta" on public.bonus_answers using (user_id = (select auth.uid())) with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.bonus_questions q where q.id = bonus_answers.question_id and q.deadline > now()));

alter policy "profili del tuo gruppo" on public.profiles using (id = (select auth.uid()) or shares_group(id));
alter policy "modifica il tuo profilo" on public.profiles using (id = (select auth.uid())) with check (id = (select auth.uid()));

alter policy "vedi le tue iscrizioni" on public.push_subscriptions using (user_id = (select auth.uid()));

-- Isly Risultati: permessi espliciti e blocco pronostici senza scappatoie

-- ───────────── Permessi ─────────────
-- Nei progetti Supabase nuovi le tabelle non sono più esposte alle API in automatico.
-- Cosa vede ogni utente resta deciso dalle policy RLS.
grant usage on schema public to authenticated, service_role;
grant select on public.teams, public.matches, public.competitions, public.competitions_open, public.push_subscriptions to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.groups, public.predictions, public.bonus_questions to authenticated;
grant select, delete on public.group_members to authenticated;
grant select, insert, update on public.bonus_answers to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on function public.is_member(uuid), public.is_admin(uuid), public.shares_group(uuid), public.join_group(text) to authenticated;

-- ───────────── Blocco pronostici ─────────────
-- Prima si controllava solo la partita nuova: con un update di match_id si poteva
-- spostare un pronostico (e il Jolly) da una partita già iniziata a una futura.
create or replace function public.guard_prediction()
returns trigger language plpgsql set search_path = public as $$
declare k timestamptz; md int;
begin
  if tg_op = 'UPDATE' and (new.match_id, new.user_id, new.group_id) is distinct from (old.match_id, old.user_id, old.group_id) then
    raise exception 'Un pronostico non si può spostare su un''altra partita';
  end if;
  select kickoff, matchday into k, md from matches where id = new.match_id;
  if k is null then raise exception 'Partita inesistente'; end if;
  if now() >= k then raise exception 'Partita già iniziata: pronostico bloccato'; end if;
  new.matchday := md;
  new.updated_at := now();
  return new;
end $$;

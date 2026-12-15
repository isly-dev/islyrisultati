-- Leghe con più competizioni (es. Serie A + Coppa Italia + le italiane in Europa), a turni settimanali.
-- E l'admin può cambiare le competizioni della lega in qualsiasi momento.

-- ───────────── Competizioni della lega ─────────────
alter table public.groups add column if not exists competitions text[];
update public.groups set competitions = array[competition] where competitions is null;
alter table public.groups alter column competitions set not null;
alter table public.groups add constraint groups_competitions_count check (cardinality(competitions) between 1 and 12);

-- "solo le partite delle squadre di": un campionato di riferimento (le sue squadre in coppa e in Europa)
alter table public.groups add column if not exists only_teams_of text references public.competitions (code);

-- più competizioni o un filtro: il turno è la settimana
alter table public.groups add column if not exists weekly boolean
  generated always as (cardinality(competitions) > 1 or only_teams_of is not null) stored;

-- squadre di ogni campionato: numeri football-data e numeri ESPN (spostati di 10.000.000), aggiornati dal sync
alter table public.competitions add column if not exists team_ids int[] not null default '{}';

-- ───────────── Settimana: da martedì a lunedì, ora italiana. Uguale a lib/weeks.ts ─────────────
create or replace function public.week_of(k timestamptz)
returns int language sql immutable as $$
  select floor(((k at time zone 'Europe/Rome')::date - date '2024-01-02') / 7.0)::int
$$;

-- ───────────── Pronostici: il turno è la giornata, o la settimana nelle leghe settimanali ─────────────
create or replace function public.guard_prediction()
returns trigger language plpgsql set search_path = public as $$
declare k timestamptz; md int; comp text; g record;
begin
  if tg_op = 'UPDATE' and (new.match_id, new.user_id, new.group_id) is distinct from (old.match_id, old.user_id, old.group_id) then
    raise exception 'Un pronostico non si può spostare su un''altra partita';
  end if;
  select kickoff, matchday, competition into k, md, comp from matches where id = new.match_id;
  if k is null then raise exception 'Partita inesistente'; end if;
  if now() >= k then raise exception 'Partita già iniziata: pronostico bloccato'; end if;
  select competitions, weekly into g from groups where id = new.group_id;
  if not comp = any(g.competitions) then raise exception 'Questa partita non fa parte del gioco'; end if;
  new.matchday := case when g.weekly then week_of(k) else md end;
  new.updated_at := now();
  return new;
end $$;

-- ───────────── Lega: controlli su creazione e modifica ─────────────
create or replace function public.guard_group_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.competitions is null then new.competitions := array[new.competition]; end if;
  if tg_op = 'UPDATE' and auth.uid() is not null and (
       new.season is distinct from old.season
    or new.owner_id is distinct from old.owner_id
    or new.invite_code is distinct from old.invite_code
  ) then
    raise exception 'Stagione, proprietario e codice invito non si possono cambiare';
  end if;
  -- solo competizioni esistenti, tornei (Mondiali, Europei) da soli
  if exists (select 1 from unnest(new.competitions) c where not exists (select 1 from competitions where code = c)) then
    raise exception 'Competizione sconosciuta';
  end if;
  if cardinality(new.competitions) > 1 and exists (
    select 1 from competitions where code = any(new.competitions) and kind = 'tournament'
  ) then
    raise exception 'Mondiali ed Europei si giocano da soli, senza altre competizioni';
  end if;
  if new.only_teams_of is not null and not exists (select 1 from competitions where code = new.only_teams_of and kind = 'league') then
    raise exception 'Il filtro squadre vuole un campionato';
  end if;
  -- da giornate a settimane (o viceversa): i turni cambiano numero, scontri diretti e coppa ripartono da capo
  if tg_op = 'UPDATE' and (cardinality(new.competitions) > 1 or new.only_teams_of is not null)
                      <> (cardinality(old.competitions) > 1 or old.only_teams_of is not null) then
    new.h2h_start_matchday := null; new.h2h_players := null;
    new.cup_start_matchday := null; new.cup_players := null;
  end if;
  -- la competizione "principale" resta la prima: nome e stagione mostrati, compatibilità
  if not new.competition = any(new.competitions) then new.competition := new.competitions[1]; end if;
  return new;
end $$;
drop trigger if exists groups_guard on public.groups;
create trigger groups_guard before insert or update on public.groups
  for each row execute function public.guard_group_update();

-- cambiate le competizioni: i pronostici delle partite ancora da giocare prendono il nuovo turno.
-- Il Jolly si toglie (il turno può cambiare); quelli già giocati restano come sono.
create or replace function public.regroup_predictions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update predictions p set is_joker = false
  from matches m
  where p.group_id = new.id and m.id = p.match_id and m.kickoff > now() and m.competition = any(new.competitions);
  return null;
end $$;
drop trigger if exists groups_regroup on public.groups;
create trigger groups_regroup after update of competitions, only_teams_of on public.groups
  for each row when (old.competitions is distinct from new.competitions or old.only_teams_of is distinct from new.only_teams_of)
  execute function public.regroup_predictions();

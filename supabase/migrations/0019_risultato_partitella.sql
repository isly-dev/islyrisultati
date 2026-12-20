-- Fischio finale: chi organizza segna il risultato (chiari - scuri). Voti e squadre pari verranno dopo.
alter table public.pickups
  add column score_light int check (score_light between 0 and 99),
  add column score_dark int check (score_dark between 0 and 99),
  add constraint pickups_score_both check ((score_light is null) = (score_dark is null));

-- solo chi organizza, solo da quando è iniziata; due null tolgono il risultato
create or replace function public.pickup_score(p_code text, p_owner uuid, p_light int, p_dark int)
returns void language plpgsql set search_path = public as $$
declare g pickups;
begin
  select * into g from pickups where code = p_code for update;
  if g.id is null then raise exception 'Partita non trovata'; end if;
  if g.owner_id <> p_owner then raise exception 'Solo chi organizza può farlo'; end if;
  if g.cancelled then raise exception 'La partita è stata annullata'; end if;
  if g.kickoff > now() then raise exception 'La partita non è ancora iniziata'; end if;
  update pickups set score_light = p_light, score_dark = p_dark where id = g.id;
end $$;

-- come in 0017, più il risultato
create or replace function public.pickup_get(p_code text)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'code', g.code, 'owner_id', g.owner_id, 'kickoff', g.kickoff, 'size', g.size,
    'booked', g.booked, 'cancelled', g.cancelled, 'price', g.price,
    'place', coalesce(c.name, g.place), 'address', c.address, 'city', c.city, 'phone', c.phone,
    'pitch_id', c.id, 'managed', coalesce(c.managed, false),
    'score', case when g.score_light is not null then jsonb_build_array(g.score_light, g.score_dark) end,
    'booking', (select jsonb_build_object('status', b.status, 'court', k.name)
      from bookings b join courts k on k.id = b.court_id where b.pickup_id = g.id order by b.created_at desc limit 1),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'user_id', p.user_id, 'guest_id', p.guest_id,
        'name', p.name, 'going', p.going, 'side', p.side, 'spot', p.spot) order by p.answered_at)
      from pickup_players p where p.pickup_id = g.id), '[]'::jsonb))
  from pickups g left join pitches c on c.id = g.pitch_id
  where g.code = p_code
$$;

-- gli ultimi risultati di una persona: partite degli ultimi 30 giorni a cui ha detto sì, col risultato segnato
create or replace function public.pickup_results(p_user uuid)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(pickup_get(x.code) order by x.kickoff desc), '[]'::jsonb)
  from (
    select g.code, g.kickoff from pickups g
    where g.score_light is not null and not g.cancelled and g.kickoff > now() - interval '30 days'
      and exists (select 1 from pickup_players p where p.pickup_id = g.id and p.user_id = p_user and p.going)
    order by g.kickoff desc limit 5
  ) x
$$;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname like 'pickup\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

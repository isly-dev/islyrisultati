-- Chi organizza cambia giorno, ora, giocatori, e campo. Le risposte restano.
create or replace function public.pickup_edit(
  p_code text, p_owner uuid, p_kickoff timestamptz, p_size int, p_pitch uuid, p_place text, p_price int
) returns boolean language plpgsql set search_path = public as $$
declare g pickups; moved boolean;
begin
  g := pickup_open(p_code, p_owner);
  if p_kickoff <= now() then raise exception 'Scegli un orario futuro'; end if;
  if p_kickoff > now() + interval '1 year' then raise exception 'Scegli una data entro un anno'; end if;
  -- il gestore tiene quell'orario per questa partita: prima si disdice, poi si cambia
  if exists (select 1 from bookings where pickup_id = g.id and status in ('requested', 'confirmed')) then
    raise exception 'Il campo è prenotato per quest''orario: disdicilo prima di cambiare';
  end if;
  p_place := case when p_pitch is null then p_place end;
  moved := (p_kickoff, p_pitch, p_place) is distinct from (g.kickoff, g.pitch_id, g.place);
  -- "Ho prenotato il campo" valeva per il giorno, l'ora e il posto di prima
  -- il prezzo è quello del campo: finché il campo è lo stesso non si tocca
  update pickups set kickoff = p_kickoff, size = p_size, pitch_id = p_pitch, place = p_place,
    price = case when (p_pitch, p_place) is distinct from (g.pitch_id, g.place) then p_price else g.price end,
    booked = booked and not moved where id = g.id;
  return moved;
end $$;
revoke all on function public.pickup_edit(text, uuid, timestamptz, int, uuid, text, int) from public, anon, authenticated;
grant execute on function public.pickup_edit(text, uuid, timestamptz, int, uuid, text, int) to service_role;

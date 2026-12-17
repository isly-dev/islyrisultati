-- Campo finto per mostrare il calendario a un gestore. Sta in una "città" a parte, dopo Termoli.
-- Per toglierlo: update public.pitches set active = false where city = 'Zona demo';
with p as (
  insert into public.pitches (name, city, address, kind, managed, auto_confirm)
  values ('Campo demo, non prenotare', 'Zona demo', 'Campo finto, solo per provare', 'Calcetto', true, true)
  on conflict (city, name) do nothing returning id)
insert into public.courts (pitch_id, name, size, price) select id, 'Campo 1', 10, 50 from p;

-- Posizione dei campi, per la mappa. Un campo senza posizione resta nell'elenco.
alter table public.pitches
  add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180),
  add constraint pitches_position check ((lat is null) = (lng is null));

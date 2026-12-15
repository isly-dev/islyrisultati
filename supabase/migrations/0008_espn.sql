-- Coppe nazionali ed europee da ESPN, e punteggio dal vivo sopra i dati di football-data.

insert into public.competitions (code, name, kind, current_season, sort) values
  ('CI',   'Coppa Italia',      'cup', 2026, 2),
  ('FAC',  'FA Cup',            'cup', 2026, 4),
  ('EFL',  'Carabao Cup',       'cup', 2026, 5),
  ('CDR',  'Copa del Rey',      'cup', 2026, 7),
  ('CDF',  'Coupe de France',   'cup', 2026, 10),
  ('KNVB', 'KNVB Beker',        'cup', 2026, 12),
  ('EL',   'Europa League',     'cup', 2026, 16),
  ('ECL',  'Conference League', 'cup', 2026, 17)
on conflict (code) do nothing;

-- un ordine che mette ogni coppa accanto al suo campionato
update public.competitions set sort = s.sort from (values
  ('SA', 1), ('PL', 3), ('PD', 6), ('BL1', 8), ('FL1', 9), ('DED', 11),
  ('PPL', 13), ('ELC', 14), ('CL', 15), ('EC', 18), ('WC', 19)
) as s(code, sort) where competitions.code = s.code;

-- le coppe da ESPN si riscaricano per intero una volta al giorno, il resto del tempo solo i mesi vicini
alter table public.competitions add column if not exists last_full_sync_at timestamptz;

-- punteggio dal vivo (ESPN): l'app lo mostra finché football-data non dà il risultato ufficiale
alter table public.matches
  add column if not exists live_home int,
  add column if not exists live_away int,
  add column if not exists live_status text,
  add column if not exists live_minute text;

-- Coppa di Germania e coppa del Portogallo, da ESPN come le altre coppe nazionali.

insert into public.competitions (code, name, kind, current_season, sort) values
  ('DFB', 'DFB-Pokal',        'cup', 2026, 9),
  ('TDP', 'Taça de Portugal', 'cup', 2026, 15)
on conflict (code) do nothing;

-- ogni coppa accanto al suo campionato
update public.competitions set sort = s.sort from (values
  ('FL1', 10), ('CDF', 11), ('DED', 12), ('KNVB', 13), ('PPL', 14),
  ('ELC', 16), ('CL', 17), ('EL', 18), ('ECL', 19), ('EC', 20), ('WC', 21)
) as s(code, sort) where competitions.code = s.code;

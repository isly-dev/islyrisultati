-- Primi campi di Termoli. Nomi e indirizzi da fubles.com, posizioni da OpenStreetMap (alcune dedotte dalla via).
-- Telefoni pubblici trovati il 16 dicembre 2026, da confermare con una chiamata:
--   Via del Molinello: paginegialle.it. San Pietro: Polisportiva SS. Pietro e Paolo, paginebianche.it.
--   Difesa Grande: segreteria della scuola calcio, primonumero.it (2023).
-- Via Pertini e Via Asia: nessun numero completo pubblico.
insert into public.pitches (name, city, address, phone, kind, lat, lng) values
  ('Via del Molinello', 'Termoli', 'Via del Molinello', '347 7017967', 'Calcetto', 41.99398, 14.99181),
  ('Via Pertini',       'Termoli', 'Viale Sandro Pertini', null, 'Calcetto', 41.99266, 14.97559),
  ('Difesa Grande',     'Termoli', 'Via degli Abeti 17', '348 0375093', 'Calcetto e calcio a 11', 41.97523, 14.99337),
  ('San Pietro',        'Termoli', 'Via Biferno', '0875 707243', 'Calcetto, calcio a 7 e a 11', 41.98822, 14.97619),
  ('Via Asia',          'Termoli', 'Via Asia 50', null, 'Calcetto', 41.99218, 14.98500)
on conflict (city, name) do nothing;

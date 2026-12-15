-- Primi campi di Termoli. Da controllare prima di eseguirlo: nomi e indirizzi vengono da elenchi pubblici
-- (fubles.com), il telefono di Via del Molinello da paginegialle.it. Gli altri telefoni e i prezzi vanno aggiunti.
insert into public.pitches (name, city, address, phone, kind) values
  ('Via del Molinello', 'Termoli', 'Via del Molinello', '347 7017967', 'Calcetto'),
  ('Via Pertini',       'Termoli', 'Viale Sandro Pertini', null, 'Calcetto'),
  ('Difesa Grande',     'Termoli', 'Via degli Abeti 17', null, 'Calcetto e calcio a 11'),
  ('San Pietro',        'Termoli', 'Via Biferno', null, 'Calcetto, calcio a 7 e a 11'),
  ('Via Asia',          'Termoli', 'Via Asia 50', null, 'Calcetto')
on conflict (city, name) do nothing;

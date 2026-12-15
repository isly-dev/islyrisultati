-- Isly Risultati: risultati in diretta sui telefoni aperti (Supabase Realtime).
-- Ognuno riceve solo le righe che può leggere: le partite sono pubbliche.
alter publication supabase_realtime add table public.matches;

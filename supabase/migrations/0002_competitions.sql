-- Isly Risultati: più competizioni (piano gratuito football-data.org, senza Brasileirão)

create table public.competitions (
  code text primary key,
  name text not null,
  kind text not null check (kind in ('league', 'cup', 'tournament')),
  current_season int not null,
  enabled boolean not null default true,
  sort int not null default 0,
  last_synced_at timestamptz
);

insert into public.competitions (code, name, kind, current_season, sort) values
  ('SA',  'Serie A',          'league',     2026, 1),
  ('PL',  'Premier League',   'league',     2026, 2),
  ('PD',  'LaLiga',           'league',     2026, 3),
  ('BL1', 'Bundesliga',       'league',     2026, 4),
  ('FL1', 'Ligue 1',          'league',     2026, 5),
  ('DED', 'Eredivisie',       'league',     2026, 6),
  ('PPL', 'Primeira Liga',    'league',     2026, 7),
  ('ELC', 'Championship',     'league',     2026, 8),
  ('CL',  'Champions League', 'cup',        2026, 9),
  ('EC',  'Europei',          'tournament', 2028, 10),
  ('WC',  'Mondiali',         'tournament', 2026, 11)
on conflict (code) do nothing;

alter table public.competitions enable row level security;
create policy "competizioni leggibili" on public.competitions for select using (true);

-- fasi a eliminazione: nome del turno (es. "Ottavi · andata")
alter table public.matches add column if not exists stage text;
alter table public.matches add column if not exists round_name text;

alter table public.matches
  add constraint matches_competition_fkey foreign key (competition) references public.competitions (code);
alter table public.groups
  add constraint groups_competition_fkey foreign key (competition) references public.competitions (code);

-- competizioni con partite ancora da giocare nella stagione corrente (per il menu "crea gioco")
create or replace view public.competitions_open with (security_invoker = true) as
select c.*,
  exists (
    select 1 from public.matches m
    where m.competition = c.code and m.season = c.current_season and m.kickoff > now()
  ) as has_upcoming
from public.competitions c
where c.enabled;

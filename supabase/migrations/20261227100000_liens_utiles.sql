-- Liens utiles d'une cliente (10/12/2026, demande d'Antonin : « un onglet liens utiles dans lequel l'IA ou moi-même
-- pourrions puiser ») : site, billetterie, règlement d'un jeu, dossier partagé… avec un titre et une note.
-- Rubrique « Liens utiles » de l'espace de la cliente, côté Lili seulement (jamais visible de la cliente).
-- Les agents (légendes, calendrier) les lisent avec la clé de service, comme le brief.
create table public.liens_utiles (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references public.espaces(id) on delete cascade,
  titre text not null check (length(btrim(titre)) between 1 and 200),
  adresse text not null check (adresse ~* '^https?://[^\s]+$' and length(adresse) <= 2000),
  note text check (note is null or length(note) <= 4000),
  ordre integer not null default 0,
  cree_par uuid references public.personnes(id) on delete set null default auth.uid(),
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create index liens_utiles_espace on public.liens_utiles (espace_id, ordre);
alter table public.liens_utiles enable row level security;
create policy proprietaire on public.liens_utiles for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
grant select, insert, update, delete on public.liens_utiles to authenticated;
grant all on public.liens_utiles to service_role;
create trigger liens_utiles_toucher before update on public.liens_utiles for each row execute function public.toucher();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.liens_utiles;
  end if;
end $$;

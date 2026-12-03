-- Statistiques Instagram et Facebook de toutes les clientes (03/12/2026, demande d'Antonin : « les mêmes statistiques
-- poussées que Metricool, en temps réel, pour l'ensemble de ses clients »). La fonction « statistiques » relève toutes
-- les heures, par l'API officielle de Meta (droits instagram_manage_insights et read_insights, déjà demandés à la
-- liaison), les chiffres de chaque compte associé à une cliente (meta_comptes.espace_id) :
--  · stats_jours     : une ligne par compte et par jour (abonnés, portée, vues, interactions, abonnements gagnés…)
--  · stats_medias    : chaque publication, reel, carrousel ou story, avec ses chiffres (les stories ne sont lisibles
--                      chez Meta que 24 heures : le relevé horaire les garde)
--  · stats_audience  : public du compte (âge, genre, villes, pays) et heures où les abonnés sont en ligne
--  · stats_concurrents : comptes Instagram publics suivis par Lili pour une cliente (abonnés, publications, moyenne
--                      des j'aime et commentaires), avec l'historique des abonnés
-- Lili seule (avec son code) lit tout cela. Ce que la cliente voit passe par la table « rapports » (rapport du mois,
-- préparé par la fonction, partagé seulement par le clic de Lili).

alter table public.meta_comptes add column if not exists stats_le timestamptz, add column if not exists stats_erreur text;
grant select (stats_le, stats_erreur) on public.meta_comptes to authenticated;

create table public.stats_jours (
  compte_id uuid not null references public.meta_comptes(id) on delete cascade,
  jour date not null,
  valeurs jsonb not null default '{}',
  maj_le timestamptz not null default now(),
  primary key (compte_id, jour)
);

create table public.stats_medias (
  media_id text primary key,                         -- identifiant Meta de la publication ou de la story
  compte_id uuid not null references public.meta_comptes(id) on delete cascade,
  espace_id uuid references public.espaces(id) on delete cascade,
  reseau text not null check (reseau in ('instagram', 'facebook')),
  genre text not null check (genre in ('post', 'carrousel', 'reel', 'video', 'story')),
  publie_le timestamptz,
  lien text, apercu text, legende text,
  valeurs jsonb not null default '{}',
  maj_le timestamptz not null default now()
);
create index stats_medias_espace on public.stats_medias (espace_id, publie_le desc);

create table public.stats_audience (
  compte_id uuid primary key references public.meta_comptes(id) on delete cascade,
  valeurs jsonb not null default '{}',
  maj_le timestamptz not null default now()
);

create table public.stats_concurrents (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references public.espaces(id) on delete cascade,
  identifiant text not null check (identifiant ~ '^[a-z0-9._]{1,30}$'),   -- nom d'utilisateur Instagram, sans @
  nom text, photo_url text,
  valeurs jsonb not null default '{}',
  historique jsonb not null default '[]',
  erreur text,
  cree_le timestamptz not null default now(), maj_le timestamptz,
  unique (espace_id, identifiant)
);

alter table public.stats_jours enable row level security;
alter table public.stats_medias enable row level security;
alter table public.stats_audience enable row level security;
alter table public.stats_concurrents enable row level security;
create policy proprietaire on public.stats_jours for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy proprietaire on public.stats_medias for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy proprietaire on public.stats_audience for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy proprietaire on public.stats_concurrents for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.stats_jours, public.stats_medias, public.stats_audience, public.stats_concurrents from anon, authenticated;
-- Les chiffres viennent de Meta : Lili les lit, seule la fonction les écrit. Elle choisit ses concurrents.
grant select on public.stats_jours, public.stats_medias, public.stats_audience to authenticated;
grant select, insert, delete on public.stats_concurrents to authenticated;
grant all on public.stats_jours, public.stats_medias, public.stats_audience, public.stats_concurrents to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.stats_jours, public.stats_medias;
  end if;
end $$;

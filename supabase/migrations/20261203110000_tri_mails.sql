-- Tri des mails de Lili (03/12/2026, étape 2 du plan validé par Antonin). La fonction « tri-mails » (pg_cron toutes
-- les 15 minutes) range les nouvelles conversations de la boîte de réception Gmail de Lili avec des libellés :
-- Clientes, Factures, Administratif, Réseaux sociaux, Publicités. Les publicités sortent de la boîte de réception
-- (archivées, jamais effacées). Rien n'est mis à la corbeille sans un clic de Lili.
--  · mails_tries : ce que l'agent a fait (une ligne par conversation), pour l'afficher et pouvoir annuler ;
--  · mails_regles : ce que Lili a corrigé (« pas une pub », « toujours en pub ») : l'agent s'en souvient par expéditeur.
-- Lili seule (avec son code) lit et modifie ; aucune donnée n'est visible d'un client ni d'un invité.

create table public.mails_tries (
  fil_id text primary key,                          -- identifiant de la conversation Gmail
  categorie text not null check (categorie in ('clientes', 'factures', 'administratif', 'reseaux', 'publicites', 'autre')),
  raison text,                                      -- « règle : expéditeur connu », « Gmail : promotions », « assistant »…
  expediteur text, objet text,
  archive boolean not null default false,           -- sorti de la boîte de réception
  corbeille_le timestamptz,                         -- mis à la corbeille par Lili (récupérable 30 jours dans Gmail)
  annule_le timestamptz,                            -- Lili a corrigé ce tri
  trie_le timestamptz not null default now()
);
create index mails_tries_recents on public.mails_tries (trie_le desc);

create table public.mails_regles (
  expediteur text primary key,                      -- adresse en minuscules, ou « @domaine.fr »
  categorie text not null check (categorie in ('clientes', 'factures', 'administratif', 'reseaux', 'publicites', 'autre')),
  cree_le timestamptz not null default now()
);

alter table public.mails_tries enable row level security;
alter table public.mails_regles enable row level security;
create policy proprietaire on public.mails_tries for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy proprietaire on public.mails_regles for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.mails_tries, public.mails_regles from anon;
grant select, insert, update, delete on public.mails_tries, public.mails_regles to authenticated;
grant all on public.mails_tries, public.mails_regles to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.mails_tries;
  end if;
end $$;

-- Synchronisation du Notion de Lili vers le studio (09/12/2026, demande d'Antonin : « Lili utilise encore Notion, lie son
-- Notion », « avec une option dans les réglages pour l'arrêter », « je ne veux pas de doublon de photo »).
-- Sens unique : Notion -> studio. La fonction « notion » lit les bases de Lili avec une clé d'intégration Notion en
-- lecture seule, collée par Lili dans Réglages › Notion ; elle écrit seule dans le studio (clé service).

-- 1. La liaison : une seule ligne. La clé n'est jamais lisible du navigateur ; Lili allume ou coupe la synchronisation.
create table public.notion_liaison (
  id boolean primary key default true check (id),
  cle text,                                   -- clé de l'intégration interne Notion (lecture seule)
  espace_notion text,                         -- nom lisible de l'espace de travail relié
  actif boolean not null default false,       -- synchronisation automatique (toutes les 15 minutes)
  derniere_synchro timestamptz,
  derniere_erreur text,
  resume jsonb,                               -- chiffres du dernier passage (créé, mis à jour, photos ajoutées, ignorées…)
  modifie_le timestamptz not null default now()
);
alter table public.notion_liaison enable row level security;
create policy proprietaire on public.notion_liaison for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.notion_liaison from anon, authenticated;
grant select (id, espace_notion, actif, derniere_synchro, derniere_erreur, resume, modifie_le) on public.notion_liaison to authenticated;
grant update (actif) on public.notion_liaison to authenticated;
grant all on public.notion_liaison to service_role;

-- 2. Les bases de Notion trouvées par la fonction, et ce qu'elles deviennent dans le studio. La fonction propose la
-- cliente d'après le nom de la page ; Lili corrige au besoin (cliente, réseau, base suivie ou non).
create table public.notion_bases (
  id text primary key,                        -- identifiant de la source de données Notion
  titre text,
  chemin text,                                -- pages au-dessus, pour la reconnaître (« Édito & infos / PALOMANO »)
  genre text not null default 'autre' check (genre in ('calendrier', 'factures', 'clients', 'taches', 'absences', 'autre')),
  espace_id uuid references public.espaces(id) on delete set null,
  reseau text check (reseau in ('instagram', 'facebook', 'linkedin', 'tiktok', 'pinterest', 'google')),
  regles jsonb,                               -- calendrier à plusieurs comptes (colonne CLIENT) : posées par Antonin
  suivie boolean not null default true,
  lignes int,
  vue_le timestamptz
);
alter table public.notion_bases enable row level security;
create policy proprietaire on public.notion_bases for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.notion_bases from anon, authenticated;
grant select on public.notion_bases to authenticated;
grant update (espace_id, reseau, suivie) on public.notion_bases to authenticated;
grant all on public.notion_bases to service_role;

-- 3. Correspondance page Notion -> ligne du studio, avec les valeurs Notion déjà reprises : au passage suivant, seul ce
-- qui a changé dans Notion remplace le studio (une correction faite dans le studio n'est pas écrasée sans raison).
create table public.notion_pages (
  page_id text primary key,
  base_id text references public.notion_bases(id) on delete cascade,
  cible text not null check (cible in ('publication', 'tache', 'facture', 'client', 'absence')),
  cible_id uuid,
  edite_le timestamptz,                       -- dernière modification Notion reprise
  valeurs jsonb not null default '{}'
);
create index notion_pages_cible on public.notion_pages (cible, cible_id);
alter table public.notion_pages enable row level security;
create policy proprietaire on public.notion_pages for select to authenticated using (public.est_proprietaire());
revoke all on public.notion_pages from anon, authenticated;
grant select on public.notion_pages to authenticated;
grant all on public.notion_pages to service_role;

-- 4. Photos sans doublon : empreinte SHA-256 du contenu de chaque fichier (calculée par la fonction, y compris pour les
-- fichiers déjà là), et identifiant du fichier Notion d'origine.
alter table public.medias add column empreinte text, add column notion_fichier text;
create index medias_empreinte on public.medias (empreinte) where empreinte is not null;
create index medias_notion_fichier on public.medias (notion_fichier) where notion_fichier is not null;

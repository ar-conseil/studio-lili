-- Studio vidéo Reels (10/12/2026, demande d'Antonin) : un brief, un storyboard écrit par Claude, un clip IA par plan
-- (fal.ai), puis un montage aux couleurs de la cliente (Shotstack). Voir docs/studio-video.md.
--
-- Droits : tout est à Lili seule, avec son code. Le navigateur LIT les projets, plans, rendus et dépenses, mais ne les
-- écrit pas : chaque lancement payant passe par la fonction « video », qui vérifie les plafonds et note le coût. Ainsi
-- un coût, un statut ou une adresse de clip ne peuvent pas être réécrits depuis la page. Seul le modèle de montage de
-- la marque (video_modeles : couleurs, police, logo, carton final) s'écrit depuis la page.

-- Le modèle de montage d'une marque : un par cliente
create table public.video_modeles (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null unique references public.espaces(id) on delete cascade,
  modele jsonb not null default '{}',               -- couleurs, police, logo, sous-titres, carton final (voir _partage/video/timeline.ts)
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);

create table public.video_projets (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references public.espaces(id) on delete cascade,
  titre text not null default '',
  brief jsonb not null default '{}',                -- sujet, ton, durée visée, nombre de plans, son, appel à l'action
  mode text not null default 'brouillon' check (mode in ('brouillon', 'final')),
  statut text not null default 'brief' check (statut in ('brief', 'storyboard', 'generation', 'plans-prets', 'montage', 'livre', 'erreur')),
  erreur text,
  cout_total numeric not null default 0,            -- somme de video_depenses du projet (tenue par la fonction)
  cree_par uuid default auth.uid(),
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create index video_projets_espace on public.video_projets (espace_id, modifie_le desc);

create table public.video_plans (
  id uuid primary key default gen_random_uuid(),
  projet_id uuid not null references public.video_projets(id) on delete cascade,
  ordre smallint not null default 0,
  prompt text not null default '',                  -- consigne vidéo, en anglais
  prompt_image text not null default '',            -- consigne de l'image de départ, si elle est générée
  texte_ecran text not null default '',             -- sous-titre incrusté, en français
  duree numeric not null default 5,
  modele text,                                      -- identifiant du registre (_partage/video/registre.json)
  image_media_id uuid references public.medias(id) on delete set null,   -- image de départ (médiathèque ou générée)
  statut text not null default 'a-faire' check (statut in ('a-faire', 'image', 'en-file', 'en-cours', 'rapatriement', 'fini', 'echec', 'annule')),
  fournisseur text,
  point text,                                       -- point d'accès du fournisseur (ex. minimax/h3/image-to-video)
  requete_id text,                                  -- identifiant de la demande chez le fournisseur
  details jsonb not null default '{}',              -- adresses de suivi, résolution, son, essais précédents
  seed bigint,
  tentatives smallint not null default 0,
  erreur text,
  media_id uuid references public.medias(id) on delete set null,          -- le clip rapatrié dans la médiathèque
  cout numeric not null default 0,
  lance_le timestamptz,
  fini_le timestamptz,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create index video_plans_projet on public.video_plans (projet_id, ordre);
create index video_plans_requete on public.video_plans (requete_id) where requete_id is not null;
create index video_plans_attente on public.video_plans (statut) where statut in ('image', 'en-file', 'en-cours', 'rapatriement');

create table public.video_rendus (
  id uuid primary key default gen_random_uuid(),
  projet_id uuid not null references public.video_projets(id) on delete cascade,
  environnement text not null default 'stage' check (environnement in ('stage', 'v1')),
  statut text not null default 'en-file' check (statut in ('en-file', 'en-cours', 'rapatriement', 'fini', 'echec')),
  rendu_id text,                                    -- identifiant Shotstack
  modele jsonb not null default '{}',               -- le modèle de la marque tel qu'au lancement
  timeline jsonb,                                   -- la demande envoyée (pour comprendre un rendu)
  duree numeric,
  media_id uuid references public.medias(id) on delete set null,          -- le MP4 final dans la médiathèque
  erreur text,
  cout numeric not null default 0,
  lance_le timestamptz,
  fini_le timestamptz,
  cree_le timestamptz not null default now()
);
create index video_rendus_projet on public.video_rendus (projet_id, cree_le desc);

-- Chaque dépense (clip, image, montage), notée au lancement : sert aux plafonds par Reel, par jour et par mois
create table public.video_depenses (
  id uuid primary key default gen_random_uuid(),
  projet_id uuid references public.video_projets(id) on delete set null,
  plan_id uuid references public.video_plans(id) on delete set null,
  rendu_id uuid references public.video_rendus(id) on delete set null,
  fournisseur text not null,
  modele text not null default '',
  quoi text not null check (quoi in ('clip', 'image', 'montage')),
  cout numeric not null default 0,
  cree_le timestamptz not null default now()
);
create index video_depenses_cree on public.video_depenses (cree_le desc);

create or replace function public.video_maj()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.modifie_le := now();
  return new;
end $$;
create trigger video_modeles_maj before update on public.video_modeles for each row execute function public.video_maj();
create trigger video_projets_maj before update on public.video_projets for each row execute function public.video_maj();
create trigger video_plans_maj before update on public.video_plans for each row execute function public.video_maj();

alter table public.video_modeles enable row level security;
alter table public.video_projets enable row level security;
alter table public.video_plans enable row level security;
alter table public.video_rendus enable row level security;
alter table public.video_depenses enable row level security;

create policy proprietaire on public.video_modeles for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy proprietaire_lit on public.video_projets for select to authenticated using (public.est_proprietaire());
create policy proprietaire_lit on public.video_plans for select to authenticated using (public.est_proprietaire());
create policy proprietaire_lit on public.video_rendus for select to authenticated using (public.est_proprietaire());
create policy proprietaire_lit on public.video_depenses for select to authenticated using (public.est_proprietaire());

revoke all on public.video_modeles, public.video_projets, public.video_plans, public.video_rendus, public.video_depenses from anon, authenticated;
grant select, insert, update, delete on public.video_modeles to authenticated;
grant select on public.video_projets, public.video_plans, public.video_rendus, public.video_depenses to authenticated;
grant all on public.video_modeles, public.video_projets, public.video_plans, public.video_rendus, public.video_depenses to service_role;

-- Les passages de la fonction « video » sont notés comme ceux des autres agents
alter table public.agents_passages drop constraint if exists agents_passages_agent_check;
alter table public.agents_passages add constraint agents_passages_agent_check
  check (agent in ('legendes', 'calendrier', 'veille', 'tri-mails', 'statistiques', 'brief-du-jour', 'rappels-compta', 'reponses', 'laboratoire', 'semaine', 'notion', 'retouche', 'video'));

-- Le Laboratoire (04/12/2026, demande d'Antonin) : Lili écrit une consigne, l'agent de montage prépare un réel
-- (vidéo verticale montée à partir des vidéos et photos de la médiathèque d'une cliente) ou retouche des photos.
--  · labo_projets : une ligne par création. « recette » = le montage décrit par l'agent (plans, textes à l'écran,
--    réglages d'image, conseils de son, légende) ; c'est le navigateur de Lili qui le joue et l'exporte. Lili peut
--    le corriger à la main. Table à part, à Lili seule : aucune cliente ne lit un essai du Laboratoire.
--  · Le fichier exporté rejoint la médiathèque seulement quand Lili le demande (« Lili seule » par défaut), et une
--    publication n'est créée (idée, interne) que sur son clic. Rien n'est envoyé, validé ni publié par l'agent.
--  · agents_passages : l'agent « laboratoire » y note chaque demande et son coût (plafond mensuel dans
--    reglages.agents.laboratoire.plafond, vérifié par la fonction).

create table public.labo_projets (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references public.espaces(id) on delete cascade,
  type text not null default 'reel' check (type in ('reel', 'photo')),
  titre text not null default '',
  consigne text not null default '',
  media_ids uuid[] not null default '{}',
  options jsonb not null default '{}',                 -- format (9:16…), durée souhaitée, réseau visé
  recette jsonb,                                       -- le montage ou la retouche (voir assets/vues/laboratoire.js)
  echanges jsonb not null default '[]',                -- la conversation avec l'agent : [{ de, texte, le }]
  resultat_media_id uuid references public.medias(id) on delete set null,
  publication_id uuid references public.publications(id) on delete set null,
  cree_par uuid default auth.uid(),
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create index labo_projets_espace on public.labo_projets (espace_id, modifie_le desc);

create or replace function public.labo_projets_maj()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.modifie_le := now();
  return new;
end $$;
create trigger labo_projets_maj before update on public.labo_projets for each row execute function public.labo_projets_maj();

alter table public.labo_projets enable row level security;
create policy proprietaire on public.labo_projets for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.labo_projets from anon, authenticated;
grant select, insert, update, delete on public.labo_projets to authenticated;
grant all on public.labo_projets to service_role;

alter table public.agents_passages drop constraint if exists agents_passages_agent_check;
alter table public.agents_passages add constraint agents_passages_agent_check
  check (agent in ('legendes', 'calendrier', 'veille', 'tri-mails', 'statistiques', 'brief-du-jour', 'rappels-compta', 'reponses', 'laboratoire'));

-- L'agent des réponses (04/12/2026, demande d'Antonin : « un agent qui lit les commentaires et messages privés
-- Instagram et Facebook des clientes et prépare une réponse dans le ton de chaque marque »).
--  · La fonction « reponses » relève régulièrement, pour chaque compte Meta associé à une cliente, les commentaires
--    récents sous ses publications et les messages privés reçus, puis Claude prépare une réponse.
--  · Tout reste INTERNE : table que seule Lili lit (avec son code). Aucun client ne la voit.
--  · RIEN NE PART SANS LE CLIC DE LILI : c'est la fonction qui envoie, seulement sur son geste, et elle seule pose
--    le statut « envoyee ». Le navigateur peut corriger le texte proposé ou passer un échange en « ignoree ».
--  · Plus tard, peut-être, réponse automatique pour les cas simples (merci, horaires, prix) : pas dans cette version,
--    et seulement avec l'accord écrit de Lili.

create table public.echanges (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references public.espaces(id) on delete cascade,
  compte_id uuid references public.meta_comptes(id) on delete set null,
  reseau text not null check (reseau in ('instagram', 'facebook')),
  type text not null check (type in ('commentaire', 'message')),
  meta_id text not null,                          -- identifiant du commentaire, ou du dernier message reçu
  fil_id text,                                    -- publication commentée, ou conversation
  auteur_id text,                                 -- IGSID / PSID : à qui répondre en message privé
  auteur_nom text,
  texte text not null default '' check (char_length(texte) <= 8000),
  contexte jsonb not null default '{}',           -- légende et lien de la publication, messages d'avant
  recu_le timestamptz not null default now(),
  categorie text check (categorie in ('merci', 'question', 'horaires', 'prix', 'reservation', 'plainte', 'spam', 'autre')),
  reponse text check (char_length(reponse) <= 2200),
  reponse_agent boolean not null default true,    -- vrai tant que le texte est celui de l'agent
  conseil text,                                   -- une phrase de l'agent pour Lili (ex. « mieux vaut ne pas répondre »)
  statut text not null default 'a-traiter'
    check (statut in ('a-traiter', 'proposee', 'envoyee', 'ignoree', 'deja-repondu', 'erreur')),
  erreur text,
  envoyee_le timestamptz,
  envoyee_par uuid references auth.users(id) on delete set null,
  reponse_meta_id text,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  unique (reseau, type, meta_id)
);
create index echanges_a_traiter on public.echanges (statut, recu_le desc);
create index echanges_espace on public.echanges (espace_id, recu_le desc);

alter table public.echanges enable row level security;
create policy proprietaire on public.echanges for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.echanges from anon, authenticated;
grant select, update (reponse, reponse_agent, statut, modifie_le) on public.echanges to authenticated;
grant all on public.echanges to service_role;

-- Depuis le navigateur, un échange ne passe jamais « envoyé » (ni ne quitte cet état) : seule la fonction, qui
-- envoie vraiment, le fait. Lili peut l'ignorer, ou le remettre à traiter.
create function public.echanges_garde() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and new.statut is distinct from old.statut
     and (new.statut not in ('ignoree', 'proposee') or old.statut = 'envoyee') then
    raise exception 'statut réservé à l''envoi par le studio';
  end if;
  new.modifie_le := now();
  return new;
end $$;
create trigger echanges_garde before update on public.echanges for each row execute function public.echanges_garde();

alter table public.agents_passages drop constraint if exists agents_passages_agent_check;
alter table public.agents_passages add constraint agents_passages_agent_check
  check (agent in ('legendes', 'calendrier', 'veille', 'tri-mails', 'statistiques', 'brief-du-jour', 'rappels-compta', 'reponses'));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.echanges;
  end if;
end $$;

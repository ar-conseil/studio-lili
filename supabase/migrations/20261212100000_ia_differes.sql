-- Appels à Claude en différé (07/12/2026, demande d'Antonin : « au maximum » d'économies sur l'IA) : les agents de la
-- nuit (légendes, calendrier, veille) passent par le traitement par lots d'Anthropic (Message Batches), 50 % moins cher,
-- réponse en général en moins d'une heure (24 h au plus). Une ligne par demande envoyée : le lot d'Anthropic, ce qu'il
-- faut pour finir le travail à l'arrivée de la réponse (contexte), puis la réponse elle-même jusqu'à son traitement.
-- Rien ici n'est lisible du navigateur : seules les fonctions serveur (service_role) lisent et écrivent.

create table public.ia_differes (
  id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default now(),
  agent text not null,
  lot text not null,
  statut text not null default 'envoye' check (statut in ('envoye', 'fini', 'traite', 'erreur')),
  contexte jsonb not null default '{}'::jsonb,
  resultat jsonb,
  erreur text,
  fini_le timestamptz
);
create index ia_differes_statut on public.ia_differes (statut, agent);
create index ia_differes_lot on public.ia_differes (lot);

alter table public.ia_differes enable row level security;
revoke all on public.ia_differes from anon, authenticated;
grant all on public.ia_differes to service_role;

-- Dépenses : distinguer ce qui est passé en différé (moitié prix) dans la page Agents
alter table public.ia_depenses add column differe boolean not null default false;

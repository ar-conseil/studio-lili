-- Dépenses d'IA (audit du 07/12/2026) : chaque appel à Claude d'une fonction serveur est noté ici (agent, modèle,
-- jetons, recherches web, coût estimé en dollars). Sert au plafond du mois de tout le studio
-- (reglages.agents.ia.plafond, 20 $ par défaut, vérifié par _partage/ia.ts avant chaque appel) et au bloc
-- « Budget IA du mois » de la page Agents. Lili lit ; seules les fonctions serveur écrivent. Gardé 400 jours.

create table public.ia_depenses (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  agent text not null,
  modele text not null,
  entree integer not null default 0,
  sortie integer not null default 0,
  cache_ecriture integer not null default 0,
  cache_lecture integer not null default 0,
  recherches integer not null default 0,
  cout numeric(10, 5) not null default 0
);
create index ia_depenses_date on public.ia_depenses (cree_le desc);

alter table public.ia_depenses enable row level security;
create policy proprietaire on public.ia_depenses for select to authenticated using (public.est_proprietaire());
revoke all on public.ia_depenses from anon, authenticated;
grant select on public.ia_depenses to authenticated;
grant all on public.ia_depenses to service_role;

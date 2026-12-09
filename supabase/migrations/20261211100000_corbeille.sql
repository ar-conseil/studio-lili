-- Corbeille de 30 jours (audit du 07/12/2026) : la fonction « corbeille » efface chaque nuit ce qui y est depuis plus de
-- 30 jours (publications, médias et leurs fichiers), comme le promet la page de confidentialité. Elle note son passage
-- dans agents_passages : on ajoute son nom à la liste des agents suivis.
alter table public.agents_passages drop constraint if exists agents_passages_agent_check;
alter table public.agents_passages add constraint agents_passages_agent_check
  check (agent in ('legendes', 'calendrier', 'veille', 'tri-mails', 'statistiques', 'brief-du-jour', 'rappels-compta', 'reponses', 'laboratoire', 'semaine', 'corbeille'));
-- Index pour trouver vite ce qui a dépassé les 30 jours
create index if not exists publications_corbeille on public.publications (corbeille_le) where corbeille_le is not null;
create index if not exists medias_corbeille on public.medias (corbeille_le) where corbeille_le is not null;
create index if not exists medias_chemin on public.medias (chemin);

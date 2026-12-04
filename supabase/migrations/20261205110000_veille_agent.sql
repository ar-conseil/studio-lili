-- L'agent de veille (04/12/2026, demande d'Antonin : « une veille en rapport avec les sujets de chaque cliente »).
-- Chaque semaine, la fonction « veille » cherche sur le web, pour chaque cliente active, quelques liens récents en
-- rapport avec ses sujets (son métier, son brief, ses concurrents, sa ville, les tendances des réseaux) et les range
-- dans sa rubrique Veille avec « ce qui est intéressant » et « l'idée à reprendre ». Lili les garde ou les écarte.
--  · Une proposition de l'agent reste INTERNE : la contrainte ci-dessous l'impose (une ligne proposée ou écartée ne
--    peut pas être partagée), donc aucun client ne la lit, même par erreur.
--  · Les liens écartés sont gardés (statut « ecartee ») : l'agent ne les repropose pas, et apprend ce que Lili n'aime pas.
--  · Les repérages faits à la main gardent statut « gardee » et source « lili » (valeurs par défaut) : rien ne change pour eux.
alter table public.veille
  add column if not exists source text not null default 'lili',
  add column if not exists statut text not null default 'gardee',
  add column if not exists categorie text,
  add column if not exists idee text,
  add column if not exists traitee_le timestamptz;
alter table public.veille drop constraint if exists veille_source_check;
alter table public.veille add constraint veille_source_check check (source in ('lili', 'agent'));
alter table public.veille drop constraint if exists veille_statut_check;
alter table public.veille add constraint veille_statut_check check (statut in ('proposee', 'gardee', 'ecartee'));
alter table public.veille drop constraint if exists veille_categorie_check;
alter table public.veille add constraint veille_categorie_check
  check (categorie is null or categorie in ('secteur', 'local', 'tendance', 'concurrent', 'inspiration', 'evenement'));
alter table public.veille drop constraint if exists veille_proposee_interne;
alter table public.veille add constraint veille_proposee_interne check (statut = 'gardee' or visibilite = 'interne');
-- Un même lien n'est proposé qu'une fois par cliente
create unique index if not exists veille_agent_lien on public.veille (espace_id, lien) where source = 'agent';

alter table public.agents_passages drop constraint if exists agents_passages_agent_check;
alter table public.agents_passages add constraint agents_passages_agent_check
  check (agent in ('legendes', 'calendrier', 'veille', 'tri-mails', 'statistiques', 'brief-du-jour', 'rappels-compta'));

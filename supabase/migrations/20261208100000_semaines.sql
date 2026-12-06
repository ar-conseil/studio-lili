-- Semaines programmées par thème (06/12/2026, demande d'Antonin) : dans le Laboratoire, Lili donne un thème et l'agent
-- prépare une semaine complète (stories chaque jour, publications du fil), ou un plan de campagne d'un thème par semaine.
--  · labo_projets accepte le type « campagne » : options = rythme, site d'inspiration ; recette = { semaines: [{ debut,
--    theme, idee, publication_ids, cout, cree_le }] }. Mêmes droits qu'avant : Lili seule, avec son code.
--  · Les étiquettes sont créées par le navigateur de Lili (idée, interne, étiquette « agent-semaine ») : rien de nouveau
--    côté droits des publications ; une cliente ne voit jamais une idée.
--  · agents_passages : l'agent « semaine » note chaque demande et son coût (plafond mensuel dans
--    reglages.agents.semaine.plafond, vérifié par la fonction « semaine »).

alter table public.labo_projets drop constraint if exists labo_projets_type_check;
alter table public.labo_projets add constraint labo_projets_type_check check (type in ('reel', 'photo', 'campagne'));

alter table public.agents_passages drop constraint if exists agents_passages_agent_check;
alter table public.agents_passages add constraint agents_passages_agent_check
  check (agent in ('legendes', 'calendrier', 'veille', 'tri-mails', 'statistiques', 'brief-du-jour', 'rappels-compta', 'reponses', 'laboratoire', 'semaine'));

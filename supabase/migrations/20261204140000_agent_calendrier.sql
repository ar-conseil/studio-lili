-- L'agent du calendrier (04/12/2026, demande d'Antonin : « prévoir les posts à l'avance ») : chaque semaine, la
-- fonction « legendes » {action: planifier} propose dans le calendrier de chaque cliente active les publications qui
-- manquent pour garder son rythme. Elles sont créées en idée interne, marquées « agent-calendrier » ; Lili les garde
-- ou les met à la corbeille. Ce fichier ajoute seulement son nom à la liste des agents suivis.
alter table public.agents_passages drop constraint if exists agents_passages_agent_check;
alter table public.agents_passages add constraint agents_passages_agent_check
  check (agent in ('legendes', 'calendrier', 'tri-mails', 'statistiques', 'brief-du-jour', 'rappels-compta'));

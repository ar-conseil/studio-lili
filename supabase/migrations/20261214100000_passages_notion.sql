-- Les passages de la synchronisation Notion (fonction « notion ») sont notés comme ceux des autres agents
alter table public.agents_passages drop constraint if exists agents_passages_agent_check;
alter table public.agents_passages add constraint agents_passages_agent_check
  check (agent in ('legendes', 'calendrier', 'veille', 'tri-mails', 'statistiques', 'brief-du-jour', 'rappels-compta', 'reponses', 'laboratoire', 'semaine', 'notion'));

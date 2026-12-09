-- Retouche des photos par ChatGPT (fonction « retouche », 09/12/2026) : ses passages sont notés comme ceux des autres agents.
-- Les dépenses vont dans ia_depenses (agent « retouche », colonne libre) : rien d'autre à changer.
alter table public.agents_passages drop constraint if exists agents_passages_agent_check;
alter table public.agents_passages add constraint agents_passages_agent_check
  check (agent in ('legendes', 'calendrier', 'veille', 'tri-mails', 'statistiques', 'brief-du-jour', 'rappels-compta', 'reponses', 'laboratoire', 'semaine', 'notion', 'retouche'));

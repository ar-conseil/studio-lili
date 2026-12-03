-- L'agent des légendes propose aussi les visuels (04/12/2026, demande d'Antonin).
--  Pour une étiquette sans visuel, l'agent choisit dans la médiathèque de la cliente la ou les photos qui
--  conviennent (media_ids, avec une phrase d'explication). Une proposition peut ne porter que sur les visuels
--  (texte vide quand l'étiquette a déjà sa légende). Rien n'est rattaché à la publication sans le clic de Lili.
alter table public.propositions_legende alter column texte drop not null;
alter table public.propositions_legende
  add column if not exists media_ids uuid[] not null default '{}',
  add column if not exists media_raison text;

-- « J'aime » de la Page sur un commentaire Facebook, cœur sur un message privé Instagram (10/12/2026).
-- Posé seulement par la fonction reponses, sur le clic de Lili : le navigateur lit, ne l'écrit pas
-- (les droits de mise à jour du navigateur restent limités à reponse, reponse_agent, statut).
alter table public.echanges add column if not exists aime_le timestamptz;

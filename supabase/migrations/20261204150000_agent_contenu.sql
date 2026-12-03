-- L'agent crée aussi le contenu (04/12/2026, demande d'Antonin : « créer des publications de A à Z à partir du titre
-- de la carte ») : en plus de la légende et des visuels, il propose le contenu de la publication (texte des visuels
-- d'un carrousel, déroulé d'un reel, texte et sticker d'une story). Rangé avec la proposition, repris dans
-- publications.script seulement quand Lili clique « Utiliser ». Lecture : Lili seule (droits de la table inchangés).
alter table public.propositions_legende add column if not exists script text;

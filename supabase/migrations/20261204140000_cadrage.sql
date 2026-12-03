-- Cadrage des visuels selon le réseau (04/12/2026) : pour chaque visuel d'une publication, le centre du sujet
-- (visages ou zone la plus riche, trouvé dans le navigateur de Lili) et les cadres réglés à la main par format.
-- { "point": { "x", "y", "visage" }, "formats": { "0.8": { "x", "y", "l", "h" } } } (fractions de la photo)
-- Écrit par Lili seule (politique « proprietaire » de publication_medias) ; lu par ceux qui voient la publication,
-- pour que l'aperçu du client soit cadré comme celui de Lili.
alter table public.publication_medias add column if not exists cadrage jsonb;

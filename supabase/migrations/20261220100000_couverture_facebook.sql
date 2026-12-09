-- Photo de couverture d'une cliente reprise de sa Page Facebook (09/12/2026, demande d'Antonin : la couverture
-- d'Aushopping Noyelles n'était plus la bonne). La fonction « statistiques » lit la couverture de la Page à chaque
-- relevé horaire et, quand elle a changé, la copie dans le stockage (<espace>/couverture-facebook-<id>.jpg) et la pose
-- en couverture de l'espace. Lili garde la main : une couverture déposée dans la fiche coupe la reprise
-- (couverture_facebook = false), la case de la fiche la remet.
alter table public.espaces add column if not exists couverture_facebook boolean not null default true;
alter table public.espaces add column if not exists couverture_fb_id text;   -- identifiant de la photo Facebook déjà reprise

-- Rattrapage de l'historique des statistiques (04/12/2026, demande d'Antonin : « les statistiques d'avant »).
--  À l'association d'un compte, la fonction « statistiques » remonte le passé que Meta garde encore, un peu à
--  chaque passage horaire : chiffres par jour (jusqu'à 2 ans, arrêt après 3 semaines sans aucun chiffre) et
--  anciennes publications avec leurs chiffres. Les stories passées sont perdues (Meta les efface après 24 h).
--  Lili lit où en est le rattrapage ; seule la fonction l'écrit.
alter table public.meta_comptes
  add column if not exists rattrapage_jour date,          -- plus ancien jour déjà demandé à Meta
  add column if not exists rattrapage_vides int not null default 0,   -- jours de suite sans aucun chiffre
  add column if not exists rattrapage_medias text,        -- curseur de pagination des anciennes publications ('fini' à la fin)
  add column if not exists rattrapage_fini boolean not null default false;
grant select (rattrapage_jour, rattrapage_fini) on public.meta_comptes to authenticated;

-- Instagram sans Page Facebook (10/12/2026) : « connexion Instagram » officielle de Meta (graph.instagram.com).
-- Pour les clientes dont Lili gère seulement le compte Instagram professionnel, sans Page Facebook dont elle serait
-- admin. Lili se connecte une fois avec le compte Instagram de la cliente dans la fenêtre d'Instagram ; le studio
-- garde une autorisation de 60 jours (renouvelée seule), JAMAIS de mot de passe. Meta n'admet qu'un type de connexion
-- par application : ces comptes passent par une seconde application Meta, dont Lili colle l'identifiant et la clé.

-- 1. Seconde application Meta (connexion Instagram) : clé secrète jamais lisible du navigateur
alter table public.meta_application add column if not exists ig_app_id text;
alter table public.meta_application add column if not exists ig_app_secret text;
grant select (ig_app_id) on public.meta_application to authenticated;

-- 2. Comptes : par quelle connexion ils passent, et l'échéance de leur autorisation
alter table public.meta_comptes add column if not exists connexion text not null default 'facebook';
alter table public.meta_comptes drop constraint if exists meta_comptes_connexion_check;
alter table public.meta_comptes add constraint meta_comptes_connexion_check check (connexion in ('facebook', 'instagram'));
alter table public.meta_comptes add column if not exists jeton_expire_le timestamptz;   -- connexion Instagram : 60 jours
alter table public.meta_comptes add column if not exists jeton_renouvele_le timestamptz;
alter table public.meta_comptes add column if not exists jeton_erreur text;              -- dernier refus de Meta pour ce compte
grant select (connexion, jeton_expire_le, jeton_erreur) on public.meta_comptes to authenticated;
-- Retirer un compte relié sans Facebook passe par la fonction meta (jeton effacé, historique des statistiques gardé).

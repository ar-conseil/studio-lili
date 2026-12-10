-- Démarchage de nouvelles clientes (10/12/2026, demande d'Antonin après la perte de deux clientes).
-- La table prospects (Lili seule, politique « proprietaire » de 20261121100000) gagne ce qu'il faut pour suivre une
-- prospection : métier, ville, canal, comptes publics, accroche, priorité, message et diagnostic préparés (relus par
-- Lili), historique des prises de contact et nouvelles étapes. Rien n'est envoyé par le studio : Lili envoie elle-même.
-- RGPD (prospection B2B) : seules des coordonnées professionnelles trouvées publiquement ; l'étape
-- « ne-plus-contacter » sert de liste des refus (le prospect est gardé, sans message préparé, pour ne plus le solliciter).
alter table public.prospects
  add column if not exists metier text check (metier is null or length(metier) <= 120),
  add column if not exists ville text check (ville is null or length(ville) <= 120),
  add column if not exists canal text check (canal is null or canal in ('recommandation', 'terrain', 'instagram', 'facebook', 'linkedin', 'google', 'telephone', 'email', 'partenaire', 'reseau', 'site')),
  add column if not exists instagram text check (instagram is null or length(instagram) <= 200),
  add column if not exists facebook text check (facebook is null or facebook ~* '^https://([a-z]+\.)?(facebook\.com|fb\.com|m\.me)/[^\s]*$'),
  add column if not exists linkedin text check (linkedin is null or linkedin ~* '^https://([a-z]+\.)?linkedin\.com/[^\s]*$'),
  add column if not exists site text check (site is null or (site ~* '^https?://[^\s]+$' and length(site) <= 2000)),
  add column if not exists fiche_google text check (fiche_google is null or (fiche_google ~* '^https?://[^\s]+$' and length(fiche_google) <= 2000)),
  add column if not exists accroche text check (accroche is null or length(accroche) <= 1000),
  add column if not exists priorite text not null default 'B' check (priorite in ('A', 'B', 'C')),
  add column if not exists message text check (message is null or length(message) <= 4000),
  add column if not exists diagnostic text check (diagnostic is null or length(diagnostic) <= 8000),
  add column if not exists historique jsonb not null default '[]'::jsonb check (jsonb_typeof(historique) = 'array'),
  add column if not exists contacts integer not null default 0 check (contacts >= 0),
  add column if not exists dernier_contact_le date,
  add column if not exists modifie_le timestamptz not null default now();

alter table public.prospects drop constraint if exists prospects_etape_check;
alter table public.prospects add constraint prospects_etape_check check (etape in
  ('a-contacter', 'contact', 'premier-echange', 'rendez-vous', 'proposition', 'signe', 'pas-maintenant', 'perdu', 'ne-plus-contacter'));
alter table public.prospects alter column etape set default 'a-contacter';

-- Un refus efface le message préparé : il ne doit plus pouvoir partir
create or replace function public.prospect_refus() returns trigger language plpgsql as $$
begin
  if new.etape = 'ne-plus-contacter' then new.message := null; new.prochaine_action := null; new.prochaine_action_le := null; end if;
  new.modifie_le := now();
  return new;
end $$;
drop trigger if exists prospects_refus on public.prospects;
create trigger prospects_refus before insert or update on public.prospects for each row execute function public.prospect_refus();

create index if not exists prospects_relances on public.prospects (prochaine_action_le) where etape not in ('signe', 'perdu', 'ne-plus-contacter');

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'prospects') then
    alter publication supabase_realtime add table public.prospects;
  end if;
end $$;

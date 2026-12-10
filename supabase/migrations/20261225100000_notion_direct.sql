-- Studio -> Notion presque instantané (09/12/2026, demande d'Antonin : « si on réduit à de l'instantané… », « oui ok »).
-- Quand Lili enregistre une publication (ou y ajoute un visuel) et que le renvoi vers Notion est allumé, la publication
-- est mise en file et la fonction « notion » est appelée tout de suite ({action: "file"}) ; elle attend quelques
-- secondes que la saisie se termine, puis renvoie. Le passage des 15 minutes reste le filet de sécurité. Un verrou
-- empêche deux envois en même temps (pas de photo envoyée deux fois). Aucune IA, aucun coût.
create table public.notion_a_pousser (
  publication_id uuid primary key references public.publications(id) on delete cascade,
  demande_le timestamptz not null default now()
);
alter table public.notion_a_pousser enable row level security;
revoke all on public.notion_a_pousser from anon, authenticated;
grant all on public.notion_a_pousser to service_role;

alter table public.notion_liaison add column verrou timestamptz;   -- un seul envoi vers Notion à la fois (fonction seule)

create or replace function public.notion_pousser() returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_pub uuid := coalesce(to_jsonb(new) ->> 'publication_id', to_jsonb(new) ->> 'id')::uuid;
  v_url text; v_cle text;
begin
  -- Seulement les gestes d'une personne connectée (pas la fonction elle-même), et seulement si le renvoi est allumé
  if coalesce(current_setting('request.jwt.claims', true), '') = '' or (current_setting('request.jwt.claims', true)::jsonb ->> 'role') is distinct from 'authenticated' then return null; end if;
  if not exists (select 1 from public.notion_liaison where vers_notion and actif and cle is not null) then return null; end if;
  insert into public.notion_a_pousser (publication_id) values (v_pub) on conflict (publication_id) do update set demande_le = now();
  begin
    execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'url_notion'$q$ into v_url;
    execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'cle_synchro'$q$ into v_cle;
    if v_url is not null and v_cle is not null then
      execute $q$select net.http_post(url := $1, headers := jsonb_build_object('Content-Type', 'application/json', 'x-cle-synchro', $2), body := '{"action":"file"}'::jsonb, timeout_milliseconds := 60000)$q$ using v_url, v_cle;
    end if;
  exception when others then null;   -- un appel manqué ne bloque jamais l'enregistrement : le passage des 15 minutes rattrape
  end;
  return null;
end $$;
revoke all on function public.notion_pousser() from public, anon, authenticated;
create trigger notion_pousser after insert or update on public.publications for each row execute function public.notion_pousser();
create trigger notion_pousser after insert on public.publication_medias for each row execute function public.notion_pousser();

-- Notion -> studio en une minute environ : Notion prévient la fonction par un webhook quand une page change
-- (abonnement créé dans l'intégration « Studio Lili », onglet Webhooks). Jeton de vérification gardé ici, jamais lisible
-- du navigateur ; « relire » = un changement est arrivé pendant un passage, on repasse aussitôt après.
alter table public.notion_liaison add column webhook_jeton text, add column relire boolean not null default false;

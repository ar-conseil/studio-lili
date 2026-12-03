-- Rapport du mois préparé par un agent (04/12/2026, demande d'Antonin : « que le rapport soit sorti automatiquement
-- par un agent, et que Lili puisse le sortir et l'envoyer à sa cliente ; un PDF avec la charte graphique du client »).
--  · Le 1er du mois, la fonction « statistiques » crée une ligne par cliente (mois écoulé) avec le mot de Lili
--    proposé par Claude à partir des chiffres. La ligne reste INTERNE.
--  · Lili relit le mot, regarde le PDF (dessiné par le navigateur aux couleurs et au logo de la cliente), puis
--    « Envoyer à la cliente » : le navigateur fige les chiffres (donnees) et passe la ligne en « partage ». La cliente
--    est prévenue (journal « rapport.envoye » -> notifier : e-mail groupé depuis la boîte de Lili) et ouvre son PDF
--    dans #rapports. Rien ne part sans ce clic.
--  · La cliente lit seulement les rapports partagés de son espace ; elle ne modifie rien.

create table public.rapports_mois (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references public.espaces(id) on delete cascade,
  mois date not null check (extract(day from mois) = 1),   -- premier jour du mois
  mot text check (char_length(mot) <= 1500),                -- le mot de Lili (proposé par l'agent, modifiable)
  mot_agent boolean not null default false,                 -- vrai tant que le mot est celui de l'agent
  donnees jsonb,                                            -- chiffres figés à l'envoi : c'est ce que la cliente lit
  visibilite text not null default 'interne' check (visibilite in ('interne', 'partage')),
  prepare_le timestamptz not null default now(),
  envoye_le timestamptz,
  unique (espace_id, mois)
);

alter table public.rapports_mois enable row level security;
create policy proprietaire on public.rapports_mois for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy client_lit on public.rapports_mois for select to authenticated using (visibilite = 'partage' and public.peut_lire(espace_id, visibilite));
revoke all on public.rapports_mois from anon, authenticated;
grant select, insert, update, delete on public.rapports_mois to authenticated;
grant all on public.rapports_mois to service_role;

-- Envoi : date posée par la base, une ligne dans le journal (prévient les clientes de l'espace)
create function public.rapport_mois_avant() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.visibilite = 'partage' and (tg_op = 'INSERT' or old.visibilite is distinct from 'partage') then new.envoye_le := now(); end if;
  return new;
end $$;
create trigger rapport_mois_avant before insert or update on public.rapports_mois for each row execute function public.rapport_mois_avant();

create function public.rapport_mois_apres() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.visibilite = 'partage' and (tg_op = 'INSERT' or old.visibilite is distinct from 'partage') then
    insert into public.journal (espace_id, acteur_id, action, objet_type, objet_id, details, visibilite)
    values (new.espace_id, auth.uid(), 'rapport.envoye', 'rapport', new.id, jsonb_build_object('mois', new.mois), 'partage');
  end if;
  return null;
end $$;
create trigger rapport_mois_apres after insert or update on public.rapports_mois for each row execute function public.rapport_mois_apres();

-- La cliente est prévenue d'un rapport envoyé, comme d'un devis ou d'un message
create or replace function public.journal_notifier() returns trigger language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  select p.role into r from public.personnes p where p.id = new.acteur_id;
  if r in ('client', 'invite') then
    insert into public.notifications (personne_id, journal_id)
    select p.id, new.id from public.personnes p where p.role = 'proprietaire';
  elsif r = 'proprietaire' and new.visibilite = 'partage' and new.espace_id is not null and (
        (new.action = 'publication.statut' and new.details ->> 'vers' in ('a-valider', 'publie'))
        or new.action in ('commentaire.ajoute', 'message.envoye', 'devis.envoye', 'rapport.envoye')) then
    insert into public.notifications (personne_id, journal_id)
    select m.personne_id, new.id from public.membres m where m.espace_id = new.espace_id and m.role = 'client';
  end if;
  return null;
end $$;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.rapports_mois;
  end if;
end $$;

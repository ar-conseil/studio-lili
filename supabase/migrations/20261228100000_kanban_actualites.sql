-- Vue Kanban par actualité et demandes « Attendu » de la cliente (10/12/2026, demande d'Antonin : voir par colonne quel
-- post et quelle story se rapporte à quelle actualité ; la cliente rattache ce qu'elle crée à une actualité, et crée
-- elle-même une actualité de la galerie, comme dans Notion).

-- 1. Qui a créé l'actualité (Lili ou la cliente). Rempli par la base, jamais par le navigateur.
alter table public.operations add column if not exists cree_par uuid references public.personnes(id) on delete set null;
alter table public.operations alter column cree_par set default auth.uid();

-- 2. La cliente crée une actualité de SON espace (toujours partagée) et modifie celles qu'elle a créées.
--    Elle ne supprime rien : Lili seule retire une actualité.
create policy client_cree on public.operations for insert to authenticated with check (
  coalesce(public.role_dans(espace_id) = 'client', false) and visibilite = 'partage' and cree_par = auth.uid());
create policy client_modifie on public.operations for update to authenticated
  using (cree_par = auth.uid() and coalesce(public.role_dans(espace_id) = 'client', false))
  with check (cree_par = auth.uid() and coalesce(public.role_dans(espace_id) = 'client', false) and visibilite = 'partage');

-- 3. Une publication ne se rattache qu'à une actualité de son propre espace ; hors Lili, à une actualité partagée.
create or replace function public.publication_actualite() returns trigger language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  if new.operation_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.operation_id is not distinct from old.operation_id and new.espace_id = old.espace_id then return new; end if;
  select espace_id, visibilite into o from public.operations where id = new.operation_id;
  if o.espace_id is distinct from new.espace_id then raise exception 'Actualité d''un autre espace'; end if;
  if auth.uid() is not null and not public.est_proprietaire() and o.visibilite <> 'partage' then raise exception 'Actualité non partagée'; end if;
  return new;
end $$;
drop trigger if exists publications_actualite on public.publications;
create trigger publications_actualite before insert or update on public.publications for each row execute function public.publication_actualite();

-- 4. La cliente modifie SA demande tant qu'elle est une idée : titre, texte, date, format, réseaux, actualité.
--    Elle ne la fait jamais avancer (le statut reste « idee ») et ne la rend jamais interne.
create policy client_modifie_idee on public.publications for update to authenticated
  using (auteur_id = auth.uid() and statut = 'idee' and corbeille_le is null and coalesce(public.role_dans(espace_id) = 'client', false))
  with check (auteur_id = auth.uid() and statut = 'idee' and visibilite = 'partage' and coalesce(public.role_dans(espace_id) = 'client', false));

-- 5. « Attendu » d'une actualité (10/12/2026, précision d'Antonin : dans Notion, la cliente écrit sous chaque actualité
--    ce qu'elle attend, réseau par réseau : dates, relances, commerçants à taguer…). Une discussion par actualité :
--    la cliente et Lili y écrivent ; chacun modifie ou retire seulement ses propres messages.
create table public.actualite_notes (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null references public.operations(id) on delete cascade,
  espace_id uuid not null references public.espaces(id) on delete cascade,
  auteur_id uuid references public.personnes(id) on delete set null default auth.uid(),
  contenu text not null check (length(btrim(contenu)) between 1 and 4000),
  cree_le timestamptz not null default now(),
  modifie_le timestamptz
);
create index actualite_notes_operation on public.actualite_notes (operation_id, cree_le);
alter table public.actualite_notes enable row level security;
create policy proprietaire on public.actualite_notes for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy client_lit on public.actualite_notes for select to authenticated using (
  coalesce(public.role_dans(espace_id) = 'client', false)
  and exists (select 1 from public.operations o where o.id = operation_id and o.visibilite = 'partage'));
create policy client_ecrit on public.actualite_notes for insert to authenticated with check (
  coalesce(public.role_dans(espace_id) = 'client', false) and auteur_id = auth.uid()
  and exists (select 1 from public.operations o where o.id = operation_id and o.espace_id = actualite_notes.espace_id and o.visibilite = 'partage'));
create policy client_modifie on public.actualite_notes for update to authenticated
  using (auteur_id = auth.uid() and coalesce(public.role_dans(espace_id) = 'client', false))
  with check (auteur_id = auth.uid() and coalesce(public.role_dans(espace_id) = 'client', false));
create policy client_retire on public.actualite_notes for delete to authenticated
  using (auteur_id = auth.uid() and coalesce(public.role_dans(espace_id) = 'client', false));
grant select, insert, update, delete on public.actualite_notes to authenticated;
grant all on public.actualite_notes to service_role;

-- L'espace vient toujours de l'actualité ; ni l'actualité, ni l'espace, ni l'auteur ne changent après coup
create or replace function public.actualite_note_avant() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.espace_id := (select espace_id from public.operations where id = new.operation_id);
    if auth.uid() is not null then new.auteur_id := auth.uid(); end if;
    new.cree_le := now(); new.modifie_le := null;
  else
    new.operation_id := old.operation_id; new.espace_id := old.espace_id; new.auteur_id := old.auteur_id; new.cree_le := old.cree_le;
    new.modifie_le := now();
  end if;
  return new;
end $$;
create trigger actualite_notes_avant before insert or update on public.actualite_notes for each row execute function public.actualite_note_avant();

-- Journal : la cliente écrit -> Lili prévenue ; Lili écrit sur une actualité partagée -> la cliente prévenue
create or replace function public.actualite_note_apres() returns trigger language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  if auth.uid() is null then return null; end if;
  select libelle, visibilite into o from public.operations where id = new.operation_id;
  insert into public.journal (espace_id, acteur_id, action, objet_type, objet_id, details, visibilite)
  values (new.espace_id, new.auteur_id, 'actualite.attendu', 'operation', new.operation_id,
          jsonb_build_object('titre', o.libelle, 'extrait', left(new.contenu, 140)), o.visibilite);
  return null;
end $$;
create trigger actualite_notes_apres after insert on public.actualite_notes for each row execute function public.actualite_note_apres();

create or replace function public.journal_notifier() returns trigger language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  select p.role into r from public.personnes p where p.id = new.acteur_id;
  if r in ('client', 'invite') then
    insert into public.notifications (personne_id, journal_id)
    select p.id, new.id from public.personnes p where p.role = 'proprietaire';
  elsif r = 'proprietaire' and new.visibilite = 'partage' and new.espace_id is not null and (
        (new.action = 'publication.statut' and new.details ->> 'vers' in ('a-valider', 'publie'))
        or new.action in ('commentaire.ajoute', 'message.envoye', 'devis.envoye', 'rapport.envoye', 'actualite.attendu')) then
    insert into public.notifications (personne_id, journal_id)
    select m.personne_id, new.id from public.membres m where m.espace_id = new.espace_id and m.role = 'client';
  end if;
  return null;
end $$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.actualite_notes;
  end if;
end $$;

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

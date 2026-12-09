-- Mur des actualités de la cliente (09/12/2026, demande d'Antonin : la cliente dépose ses visuels et chacun va à sa
-- publication ; elle voit clairement chaque actualité de la galerie).
-- 1. Un texte de présentation par actualité (opération), écrit par Lili, lu par la cliente si l'actualité est partagée.
alter table public.operations add column if not exists description text;

-- 2. La cliente rattache SON fichier (déposé par elle, dans son espace) à une publication qu'elle voit déjà,
--    tant qu'elle n'est ni programmée ni publiée. Elle retire seulement ce qu'elle a rattaché elle-même.
create policy client_joint_visuel on public.publication_medias for insert to authenticated with check (
  exists (select 1 from public.publications p
          where p.id = publication_id and p.statut not in ('programme', 'publie')
            and coalesce(public.role_dans(p.espace_id) = 'client', false)
            and public.peut_lire_publication(p.id))
  and exists (select 1 from public.medias m
              where m.id = media_id and m.depose_par = auth.uid()
                and m.espace_id = (select p2.espace_id from public.publications p2 where p2.id = publication_id)));
create policy client_retire_visuel on public.publication_medias for delete to authenticated using (
  exists (select 1 from public.medias m where m.id = media_id and m.depose_par = auth.uid())
  and exists (select 1 from public.publications p
              where p.id = publication_id and p.statut not in ('programme', 'publie')
                and coalesce(public.role_dans(p.espace_id) = 'client', false)));

-- 3. Journal : « Marie a ajouté un visuel à … » (prévient Lili, comme un dépôt). Seulement quand la cliente le fait.
create or replace function public.visuel_apres() returns trigger language plpgsql security definer set search_path = '' as $$
declare p record; m record;
begin
  if auth.uid() is null or public.est_proprietaire() then return null; end if;
  select espace_id, visibilite into p from public.publications where id = new.publication_id;
  select nom_fichier into m from public.medias where id = new.media_id;
  insert into public.journal (espace_id, acteur_id, action, objet_type, objet_id, details, visibilite)
  values (p.espace_id, auth.uid(), 'publication.visuel', 'publication', new.publication_id, jsonb_build_object('nom', m.nom_fichier), p.visibilite);
  return null;
end $$;
drop trigger if exists publication_medias_visuel on public.publication_medias;
create trigger publication_medias_visuel after insert on public.publication_medias for each row execute function public.visuel_apres();

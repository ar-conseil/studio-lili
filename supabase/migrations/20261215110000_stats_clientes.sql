-- Statistiques ouvertes aux clientes (09/12/2026, demande d'Antonin : « donne les mêmes données de rapport
-- (statistiques) aux clients », « en option dans Réglages en fonction des clients »).
--  · espaces.stats_cliente : interrupteur posé par Lili, cliente par cliente (Réglages › Espace des clientes, ou fiche
--    de la cliente). Éteint par défaut : rien ne change tant que Lili ne l'allume pas.
--  · Allumé : les personnes de rôle « client » de cet espace lisent les chiffres de SES comptes Instagram et Facebook
--    (stats_jours, stats_medias, stats_audience), les mêmes que Lili. Jamais ceux d'une autre cliente, jamais les
--    concurrents suivis par Lili (son travail de veille), jamais les jetons ni les erreurs de Meta. Un invité
--    (photographe, partenaire) ne voit rien. Lecture seule : seule la fonction « statistiques » écrit les chiffres.
--  · La cliente ne lit pas meta_comptes : mes_comptes_stats() lui donne seulement le nom, le réseau et la date du
--    dernier relevé de ses comptes.

alter table public.espaces add column if not exists stats_cliente boolean not null default false;

-- Vrai seulement pour une personne de rôle « client » de l'espace, interrupteur allumé (role_dans exige déjà le code
-- à 6 chiffres d'un client qui l'a activé). Toujours vrai ou faux, jamais NULL.
create or replace function public.stats_ouvertes(p_espace uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select e.stats_cliente from public.espaces e where e.id = p_espace), false)
     and coalesce(public.role_dans(p_espace) = 'client', false)
$$;
create or replace function public.stats_compte_ouvert(p_compte uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.stats_ouvertes(c.espace_id) from public.meta_comptes c where c.id = p_compte and c.espace_id is not null), false)
$$;
revoke all on function public.stats_ouvertes(uuid), public.stats_compte_ouvert(uuid) from public, anon;
grant execute on function public.stats_ouvertes(uuid), public.stats_compte_ouvert(uuid) to authenticated;

create policy client_lit on public.stats_jours for select to authenticated using (public.stats_compte_ouvert(compte_id));
create policy client_lit on public.stats_medias for select to authenticated using (public.stats_compte_ouvert(compte_id));
create policy client_lit on public.stats_audience for select to authenticated using (public.stats_compte_ouvert(compte_id));

create or replace function public.mes_comptes_stats() returns table (id uuid, espace_id uuid, reseau text, nom text, identifiant text, photo_url text, stats_le timestamptz, rattrapage_jour date, rattrapage_fini boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.espace_id, c.reseau, c.nom, c.identifiant, c.photo_url, c.stats_le, c.rattrapage_jour, c.rattrapage_fini
  from public.meta_comptes c
  where c.espace_id is not null and public.stats_ouvertes(c.espace_id)
$$;
revoke all on function public.mes_comptes_stats() from public, anon;
grant execute on function public.mes_comptes_stats() to authenticated;

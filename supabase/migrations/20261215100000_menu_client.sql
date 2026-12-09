-- Ordre des onglets du menu de l'espace d'une cliente (09/12/2026, demande d'Antonin : « en fonction de l'envie du
-- client »). Liste d'identifiants d'onglets (« planning », « calendrier »…) ; vide = ordre du studio. La cliente le
-- change en glissant ses onglets, seulement par ranger_menu (elle ne modifie jamais rien d'autre de son espace) ;
-- Lili le change dans la fiche.
alter table public.espaces add column if not exists menu_client text[] not null default '{}';

create or replace function public.ranger_menu(p_espace uuid, p_ordre text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (public.est_proprietaire() or coalesce(public.role_dans(p_espace), '') = 'client') then
    raise exception 'Accès refusé';
  end if;
  if coalesce(array_length(p_ordre, 1), 0) > 30 or exists (select 1 from unnest(p_ordre) x where x !~ '^[a-z-]{1,30}$') then
    raise exception 'Ordre invalide';
  end if;
  update public.espaces set menu_client = coalesce(p_ordre, '{}') where id = p_espace;
end $$;
revoke all on function public.ranger_menu(uuid, text[]) from public, anon;
grant execute on function public.ranger_menu(uuid, text[]) to authenticated;

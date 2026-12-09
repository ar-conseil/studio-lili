-- Studio -> Notion (09/12/2026, demande d'Antonin : « que les modifications faites dans le studio se mettent aussi à
-- jour dans Notion ») : second interrupteur, éteint par défaut. Allumé, la fonction « notion » renvoie dans Notion ce que
-- Lili change dans le studio (titre, date, légende, voix off, statut, photos ajoutées) et y crée les publications
-- nouvelles ; en cas de conflit (même champ changé des deux côtés entre deux passages), le studio fait foi.
alter table public.notion_liaison add column vers_notion boolean not null default false,
  add column vers_notion_depuis timestamptz;   -- seules les publications créées après l'allumage sont créées dans Notion
create or replace function public.notion_vers_depuis() returns trigger language plpgsql as $$
begin
  if new.vers_notion and not coalesce(old.vers_notion, false) then new.vers_notion_depuis := now(); end if;
  return new;
end $$;
create trigger notion_vers_depuis before update on public.notion_liaison for each row execute function public.notion_vers_depuis();
grant select (vers_notion, vers_notion_depuis) on public.notion_liaison to authenticated;
grant update (vers_notion) on public.notion_liaison to authenticated;

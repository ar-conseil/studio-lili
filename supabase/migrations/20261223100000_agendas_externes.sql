-- Agenda personnel de Lili dans le studio (10/12/2026, demande d'Antonin : « un onglet agenda avec l'agenda personnel de
-- Lili, qui est dans Apple Calendar »). Lecture seule : Lili partage chaque agenda iCloud par son lien public
-- (Calendrier › i › Calendrier public › Partager le lien) et le colle dans l'onglet Agenda. La fonction « agenda » lit ces
-- liens et renvoie les rendez-vous de la période demandée ; rien des rendez-vous n'est gardé en base.
-- Le lien donne à qui le connaît la lecture de l'agenda : il n'est jamais lisible du navigateur (comme la clé Notion).

create table public.agendas_externes (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  couleur text not null default '#5B7DB1',
  lien text not null,                         -- adresse https du calendrier public (secrète)
  actif boolean not null default true,        -- affiché dans l'onglet Agenda
  ordre int not null default 0,
  nb_evenements int,                          -- rendez-vous trouvés au dernier passage (toute la période lue)
  lu_le timestamptz,
  derniere_erreur text,
  cree_le timestamptz not null default now()
);
alter table public.agendas_externes enable row level security;
create policy proprietaire on public.agendas_externes for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.agendas_externes from anon, authenticated;
grant select (id, nom, couleur, actif, ordre, nb_evenements, lu_le, derniere_erreur, cree_le) on public.agendas_externes to authenticated;
grant update (nom, couleur, actif, ordre) on public.agendas_externes to authenticated;
grant delete on public.agendas_externes to authenticated;
grant all on public.agendas_externes to service_role;

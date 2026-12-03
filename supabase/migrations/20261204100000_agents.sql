-- Les agents de Lili (04/12/2026, plan des besoins de Lili, étapes 3 et 4).
--  · « étiquette » = toute action à faire sur les réseaux : publication, story, événement Facebook, photo de
--    couverture. Le format « evenement » rejoint les formats d'une publication.
--  · propositions_legende : la nuit, l'agent « legendes » propose une légende pour chaque étiquette des prochains
--    jours qui n'en a pas. Une proposition reste INTERNE (table à part : aucun client ne la lit) ; Lili la reprend
--    d'un clic, la régénère ou l'écarte. Rien n'est envoyé, validé ni publié par un agent.
--  · agents_passages : ce que chaque agent a fait à chaque passage (page « Agents » d'Aujourd'hui). Lili lit ;
--    seules les fonctions serveur écrivent.

alter table public.publications drop constraint if exists publications_format_check;
alter table public.publications add constraint publications_format_check
  check (format in ('post', 'carrousel', 'reel', 'story', 'article', 'couverture', 'video', 'evenement'));

create table public.propositions_legende (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references public.publications(id) on delete cascade,
  espace_id uuid not null references public.espaces(id) on delete cascade,
  texte text not null,
  hashtags text[] not null default '{}',
  idee text,                                          -- pour une étiquette sans titre clair : l'idée proposée en une ligne
  modele text,
  statut text not null default 'proposee' check (statut in ('proposee', 'retenue', 'ecartee')),
  cree_le timestamptz not null default now(),
  traitee_le timestamptz
);
create index propositions_legende_pub on public.propositions_legende (publication_id, cree_le desc);
create unique index propositions_legende_une on public.propositions_legende (publication_id) where statut = 'proposee';

create table public.agents_passages (
  id bigint generated always as identity primary key,
  agent text not null check (agent in ('legendes', 'tri-mails', 'statistiques', 'brief-du-jour', 'rappels-compta')),
  debut timestamptz not null default now(),
  fin timestamptz,
  resume text,                                        -- une phrase lisible : « 6 légendes proposées »
  details jsonb not null default '{}',
  erreur text
);
create index agents_passages_agent on public.agents_passages (agent, debut desc);

alter table public.propositions_legende enable row level security;
alter table public.agents_passages enable row level security;
create policy proprietaire on public.propositions_legende for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
create policy proprietaire on public.agents_passages for select to authenticated using (public.est_proprietaire());
revoke all on public.propositions_legende, public.agents_passages from anon, authenticated;
-- Lili lit les propositions et change leur statut (retenue, écartée) ; seule la fonction les écrit.
grant select, update (statut, traitee_le) on public.propositions_legende to authenticated;
grant select on public.agents_passages to authenticated;
grant all on public.propositions_legende, public.agents_passages to service_role;

-- Les rappels URSSAF et TVA (fonction SQL) laissent aussi une trace de leur passage quotidien
create or replace function public.rappels_compta_passage()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  n := public.rappels_compta();
  insert into public.agents_passages (agent, fin, resume, details)
    values ('rappels-compta', now(), case when n > 0 then n || ' rappel' || case when n > 1 then 's' else '' end || ' envoyé' || case when n > 1 then 's' else '' end else 'Rien à rappeler aujourd''hui' end, jsonb_build_object('rappels', n));
  delete from public.agents_passages where debut < now() - interval '90 days';
  return n;
end $$;
revoke all on function public.rappels_compta_passage() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.propositions_legende, public.agents_passages;
  end if;
end $$;

-- WhatsApp dans le studio (10/12/2026, demande d'Antonin : « un onglet WhatsApp dans le dashboard de Lili »).
--  · Le numéro WhatsApp Business de Lili est relié à l'API officielle de Meta (Cloud API) en « coexistence » :
--    Lili garde l'application WhatsApp Business sur son téléphone, avec le même numéro ; ce qu'elle écrit depuis le
--    téléphone apparaît aussi dans le studio, et l'historique des 6 derniers mois est repris une fois.
--  · La fonction « whatsapp » reçoit les messages (webhook signé par Meta) et n'envoie que sur le clic de Lili.
--  · Tout est à Lili seule, avec son code à 6 chiffres. Aucune cliente ne lit ces tables. Le navigateur ne lit
--    jamais le jeton, n'écrit aucun message (seule la fonction le fait) et ne change que le classement des contacts.

-- Le numéro relié (une seule ligne). Le jeton d'accès reste côté serveur.
create table public.whatsapp_liaison (
  id boolean primary key default true check (id),
  waba_id text,                         -- compte WhatsApp Business (Meta)
  numero_id text,                       -- identifiant du numéro chez Meta
  numero text,                          -- numéro affiché, ex. « +33 6 12 34 56 78 »
  nom text,                             -- nom affiché du profil WhatsApp Business
  jeton text,                           -- jeton d'entreprise (jamais lisible du navigateur)
  etat text not null default 'relie' check (etat in ('relie', 'coupe', 'erreur')),
  synchro_demandee_le timestamptz,      -- reprise des contacts et de l'historique (à demander dans les 24 h)
  historique jsonb not null default '{}',   -- avancement de la reprise de l'historique { progres, phase, refuse }
  derniere_erreur text,
  relie_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
alter table public.whatsapp_liaison enable row level security;
create policy proprietaire on public.whatsapp_liaison for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.whatsapp_liaison from anon, authenticated;
grant select (id, waba_id, numero_id, numero, nom, etat, synchro_demandee_le, historique, derniere_erreur, relie_le, modifie_le) on public.whatsapp_liaison to authenticated;
grant all on public.whatsapp_liaison to service_role;

-- Les personnes avec qui Lili échange sur WhatsApp
create table public.whatsapp_contacts (
  wa_id text primary key check (wa_id ~ '^[0-9]{6,20}$'),   -- numéro international sans « + »
  nom text,                             -- nom du carnet du téléphone de Lili (reprise des contacts)
  profil text,                          -- nom que la personne s'est donné dans WhatsApp
  alias text check (char_length(alias) <= 80),               -- nom choisi par Lili dans le studio
  espace_id uuid references public.espaces(id) on delete set null,   -- cliente à laquelle Lili rattache ce contact
  dernier_le timestamptz,               -- dernier message, dans un sens ou dans l'autre
  dernier_recu_le timestamptz,          -- dernier message de la personne : ouvre 24 h de réponse depuis le studio
  dernier_texte text,
  non_lus integer not null default 0 check (non_lus >= 0),
  archive boolean not null default false,
  epingle boolean not null default false,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create index whatsapp_contacts_dernier on public.whatsapp_contacts (dernier_le desc nulls last);
alter table public.whatsapp_contacts enable row level security;
create policy proprietaire on public.whatsapp_contacts for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.whatsapp_contacts from anon, authenticated;
grant select, update (alias, espace_id, non_lus, archive, epingle, modifie_le) on public.whatsapp_contacts to authenticated;
grant all on public.whatsapp_contacts to service_role;

-- Les messages (reçus, envoyés depuis le studio, envoyés depuis le téléphone, repris de l'historique)
create table public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  wa_message_id text not null unique,   -- identifiant du message chez WhatsApp (« wamid… »)
  wa_id text not null references public.whatsapp_contacts(wa_id) on delete cascade,
  sens text not null check (sens in ('recu', 'envoye')),
  origine text not null check (origine in ('contact', 'studio', 'telephone', 'historique')),
  type text not null default 'text',    -- text, image, video, audio, document, sticker, location, contacts, reaction, autre
  texte text check (char_length(texte) <= 8000),
  media jsonb,                          -- { id, mime, nom, chemin, taille } : fichier rangé dans medias/whatsapp/…
  reponse_a text,                       -- message cité (ou visé par une réaction)
  statut text not null default 'recu' check (statut in ('recu', 'envoye', 'distribue', 'lu', 'echec')),
  erreur text,
  envoye_le timestamptz not null default now(),
  envoye_par uuid references auth.users(id) on delete set null,
  cree_le timestamptz not null default now()
);
create index whatsapp_messages_fil on public.whatsapp_messages (wa_id, envoye_le desc);
alter table public.whatsapp_messages enable row level security;
create policy proprietaire on public.whatsapp_messages for all to authenticated using (public.est_proprietaire()) with check (public.est_proprietaire());
revoke all on public.whatsapp_messages from anon, authenticated;
grant select on public.whatsapp_messages to authenticated;
grant all on public.whatsapp_messages to service_role;

-- Identifiant de la configuration « WhatsApp Embedded Signup » de l'application Meta (lisible : ce n'est pas un secret)
alter table public.meta_application add column if not exists config_whatsapp text;
grant select (config_whatsapp) on public.meta_application to authenticated;

-- Notes vocales et autocollants de WhatsApp : types ajoutés aux fichiers acceptés (le reste ne change pas)
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types') then
    update storage.buckets set allowed_mime_types = (select array_agg(distinct t) from unnest(allowed_mime_types || array['audio/ogg', 'audio/aac', 'audio/amr', 'audio/opus']) t)
      where id = 'medias' and allowed_mime_types is not null;
  end if;
end $$;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.whatsapp_contacts;
    alter publication supabase_realtime add table public.whatsapp_messages;
    alter publication supabase_realtime add table public.whatsapp_liaison;
  end if;
end $$;

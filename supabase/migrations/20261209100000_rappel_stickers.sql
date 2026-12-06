-- Stickers interactifs des stories et des réels (06/12/2026, demande d'Antonin : « tout faire comme sur l'appli
-- Instagram »). Lien, quiz, sondage, question, compte à rebours, mention cliquable, musique : l'API de Meta ne les
-- accepte pas (elle ne prend qu'une image ou une vidéo terminée). Lili les pose quand même dans l'éditeur du studio ;
-- ils sont gardés dans publication_medias.cadrage -> habillage -> calques (t = 'interactif'), jamais collés dans
-- l'image. Un peu avant l'heure prévue, Lili reçoit une notification qui ouvre la page « À publier » (#publier?id=…) :
-- images prêtes, légende et lien à copier, liste des stickers à ajouter dans Instagram depuis son téléphone.
-- Rien n'est publié ni envoyé à la cliente : c'est un rappel, interne. Les mentions (identifications) et, hors
-- stories, le sondage et l'invitation à commenter passent par l'API (fonction meta) : pas de rappel pour eux.

create or replace function public.rappels_publications() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer := 0; r record; jid bigint; cle text; noms text;
begin
  -- Depuis le navigateur : Lili seule, avec son code. Depuis pg_cron (personne de connecté) : autorisé.
  if auth.uid() is not null and not public.est_proprietaire() then raise exception 'non autorisé'; end if;
  for r in
    select p.id, p.espace_id, p.titre, p.format, p.date_prevue,
      (select array_agg(distinct c ->> 'genre') from public.publication_medias pm
         cross join lateral jsonb_array_elements(case when jsonb_typeof(pm.cadrage -> 'habillage' -> 'calques') = 'array' then pm.cadrage -> 'habillage' -> 'calques' else '[]'::jsonb end) c
         where pm.publication_id = p.id and c ->> 't' = 'interactif'
           -- Ceux que Meta accepte partent avec la publication automatique : mention (identification) partout,
           -- sondage et invitation à commenter sous un réel ou un post. Le reste se pose depuis le téléphone.
           and c ->> 'genre' <> 'mention'
           and not (p.format <> 'story' and c ->> 'genre' in ('sondage', 'commenter'))) as genres
    from public.publications p
    where p.corbeille_le is null and p.date_prevue is not null
      and p.date_prevue <= now() + interval '15 minutes' and p.date_prevue > now() - interval '3 hours'
      and p.statut not in ('publie', 'idee')
      -- Déjà confiée à la publication automatique (sans les stickers) : pas de rappel
      and not exists (select 1 from public.diffusions d where d.publication_id = p.id and d.reseau = 'instagram' and d.etat in ('programmee', 'en-cours', 'publiee'))
  loop
    continue when r.genres is null or array_length(r.genres, 1) is null;
    -- Un rappel par publication et par heure prévue (si Lili déplace la date, un nouveau rappel partira)
    cle := r.id::text || '@' || to_char(r.date_prevue at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI');
    continue when exists (select 1 from public.journal j where j.action = 'publication.a_publier' and j.details ->> 'cle' = cle);
    select string_agg(case g when 'lien' then 'lien' when 'quiz' then 'quiz' when 'sondage' then 'sondage' when 'question' then 'questions'
      when 'compte' then 'compte à rebours' when 'mention' then 'mention' when 'lieu' then 'lieu' when 'hashtag' then 'hashtag'
      when 'curseur' then 'curseur' when 'avous' then '« À vous »' when 'musique' then 'musique' else g end, ', ' order by g) into noms
      from unnest(r.genres) g;
    insert into public.journal (espace_id, acteur_id, action, objet_type, objet_id, details, visibilite)
      values (r.espace_id, null, 'publication.a_publier', 'publication', r.id,
        jsonb_build_object('cle', cle, 'titre', r.titre, 'stickers', to_jsonb(r.genres),
          'texte', format('À publier depuis votre téléphone à %s : « %s », avec %s à ajouter dans Instagram',
            to_char(r.date_prevue at time zone 'Europe/Paris', 'HH24"h"MI'), coalesce(nullif(r.titre, ''), case when r.format = 'story' then 'la story' else 'la publication' end), noms)),
        'interne')
      returning id into jid;
    insert into public.notifications (personne_id, journal_id)
      select pe.id, jid from public.personnes pe where pe.role = 'proprietaire';
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.rappels_publications() from public, anon;
grant execute on function public.rappels_publications() to authenticated, service_role;

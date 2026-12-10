-- Tests des droits : à lancer avant chaque déploiement (outils/tester-droits.mjs en local, outils/deployer.sh en ligne).
-- Tout se passe dans une transaction annulée à la fin : rien ne reste dans la base. Au premier écart, une erreur
-- « ÉCHEC : … » arrête tout. Personnes et marques fictives.
begin;

create schema essais;
grant usage on schema essais to anon, authenticated;
create function essais.devenir(u uuid, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', aal)::text, true);
$$;
create function essais.verifier(ok boolean, message text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'ÉCHEC : %', message; end if;
end $$;
create function essais.doit_echouer(requete text, message text) returns void language plpgsql as $$
begin
  begin
    execute requete;
  exception when others then
    return;
  end;
  raise exception 'ÉCHEC (aurait dû être refusé) : %', message;
end $$;
grant execute on all functions in schema essais to anon, authenticated;

-- ---------- Le décor ----------
-- Lili, deux personnes chez le client A, une chez le client B, un photographe invité chez A
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-4000-a000-000000000001', 'lili@essai.invalid', '{"role":"proprietaire"}'),
  ('00000000-0000-4000-a000-0000000000a1', 'a1@essai.invalid', '{"role":"client"}'),
  ('00000000-0000-4000-a000-0000000000a2', 'a2@essai.invalid', '{"role":"client"}'),
  ('00000000-0000-4000-a000-0000000000b1', 'b1@essai.invalid', '{"role":"client"}'),
  ('00000000-0000-4000-a000-0000000000c1', 'photo@essai.invalid', '{"role":"invite"}');
insert into public.espaces (id, slug, nom) values
  ('10000000-0000-4000-a000-00000000000a', 'essai-a', 'Marque A (essai)'),
  ('10000000-0000-4000-a000-00000000000b', 'essai-b', 'Marque B (essai)');
insert into public.espaces_prive (espace_id, raison_sociale, forfait_mensuel_ht, note_interne) values
  ('10000000-0000-4000-a000-00000000000a', 'A SAS', 650, 'Client exigeant sur les délais');
insert into public.membres (espace_id, personne_id, role) values
  ('10000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-0000000000a1', 'client'),
  ('10000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-0000000000a2', 'client'),
  ('10000000-0000-4000-a000-00000000000b', '00000000-0000-4000-a000-0000000000b1', 'client'),
  ('10000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-0000000000c1', 'invite');
insert into public.publications (id, espace_id, titre, statut) values
  ('20000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-00000000000a', 'A à valider', 'a-valider'),
  ('20000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-00000000000a', 'A idée interne', 'idee'),
  ('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-00000000000b', 'B à valider', 'a-valider'),
  ('20000000-0000-4000-a000-000000000004', '10000000-0000-4000-a000-00000000000a', 'A pour le photographe', 'valide');
insert into public.partages (objet_type, objet_id, personne_id) values
  ('publication', '20000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-0000000000c1');
insert into public.notes_internes (espace_id, publication_id, contenu) values
  ('10000000-0000-4000-a000-00000000000a', '20000000-0000-4000-a000-000000000001', 'Note de Lili, jamais vue du client');
insert into public.commentaires (id, publication_id, contenu, visibilite) values
  ('40000000-0000-4000-a000-000000000001', '20000000-0000-4000-a000-000000000001', 'Commentaire partagé', 'partage'),
  ('40000000-0000-4000-a000-000000000002', '20000000-0000-4000-a000-000000000001', 'Commentaire interne', 'interne');
insert into public.medias (id, espace_id, chemin, visibilite) values
  ('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-00000000000a', '10000000-0000-4000-a000-00000000000a/m1.jpg', 'partage'),
  ('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-00000000000a', '10000000-0000-4000-a000-00000000000a/m2.jpg', 'interne'),
  ('30000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-00000000000b', '10000000-0000-4000-a000-00000000000b/m3.jpg', 'partage');
insert into storage.objects (bucket_id, name) values
  ('medias', '10000000-0000-4000-a000-00000000000a/m1.jpg'), ('medias', '10000000-0000-4000-a000-00000000000a/m2.jpg'),
  ('medias', '10000000-0000-4000-a000-00000000000b/m3.jpg'), ('livrables', '10000000-0000-4000-a000-00000000000a/factures/f92.pdf'),
  ('livrables', '10000000-0000-4000-a000-00000000000a/partage/rapport-novembre.pdf');
insert into public.messages (espace_id, auteur_id, contenu) values ('10000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-0000000000a1', 'Message A');
insert into public.taches (titre, espace_id) values ('Tâche de Lili', '10000000-0000-4000-a000-00000000000a');
insert into public.temps (espace_id, minutes) values ('10000000-0000-4000-a000-00000000000a', 90);
insert into public.factures (espace_id, objet, statut, numero) values ('10000000-0000-4000-a000-00000000000a', 'Octobre', 'payee', (select coalesce(max(numero), 90) + 1 from public.factures));
insert into public.briefs (espace_id, ton, visibilite) values ('10000000-0000-4000-a000-00000000000a', 'Chaleureux', 'partage');
insert into public.rapports (espace_id, mois, reseau, abonnes, visibilite) values ('10000000-0000-4000-a000-00000000000a', '2026-10-01', 'instagram', 1200, 'interne');
insert into public.reglages (cle, valeur) values ('entreprise', '{"siret": "000 000 000 00000"}') on conflict (cle) do update set valeur = excluded.valeur;
insert into public.briefs_jour (jour, contenu) values (current_date, 'Brief de Lili') on conflict (jour) do update set contenu = excluded.contenu;
insert into public.assistant_journal (personne_id, demande) values ('00000000-0000-4000-a000-000000000001', 'Idées pour Noël');
insert into public.messages (espace_id, auteur_id, contenu) values ('10000000-0000-4000-a000-00000000000b', '00000000-0000-4000-a000-0000000000b1', 'Message B');
insert into public.comptes_mail (personne_id, email, refresh_token, jeton_acces) values ('00000000-0000-4000-a000-000000000001', 'lili-gmail@essai.invalid', 'jeton-secret', 'acces-secret');
-- La seconde personne de A a activé la double authentification ; un robot s'est fait prendre au piège
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (gen_random_uuid(), '00000000-0000-4000-a000-0000000000a2', 'totp', 'verified', now(), now());
insert into public.securite_evenements (type, compte, ip) values ('piege', 'r•••@robot.invalid', '203.0.113.7');
insert into public.securite_alertes (cle, niveau, titre) values ('essai', 'alerte', 'Alerte d''essai');

-- Mur des actualités : un visuel rattaché par Lili, une actualité partagée avec son texte
insert into public.publication_medias (publication_id, media_id) values ('20000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001');
insert into public.operations (id, espace_id, libelle, description) values ('61000000-0000-4000-a000-00000000000a', '10000000-0000-4000-a000-00000000000a', 'Noël d''essai', 'Texte de Lili');

-- ---------- Personne non connectée : rien ----------
set local role anon;
select essais.doit_echouer('select 1 from public.publications', 'anon lit les publications');
select essais.doit_echouer('select 1 from public.espaces', 'anon lit les espaces');
select essais.doit_echouer('select 1 from public.mails_tries', 'anon lit le tri des mails');
reset role;

-- ---------- Lili sans son code (jeton aal1) : rien ----------
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.publications) = 0, 'Lili sans code ne voit aucune publication');
select essais.verifier((select count(*) from public.factures) = 0, 'Lili sans code ne voit aucune facture');
select essais.doit_echouer($q$insert into public.espaces (slug, nom) values ('essai-sans-code', 'Sans code')$q$, 'Lili sans code crée un client');
select essais.verifier((select count(*) from public.banque_operations) = 0, 'Lili sans code ne voit pas son compte pro');
select essais.verifier((select count(*) from public.meta_comptes) = 0 and (select count(*) from public.diffusions) = 0, 'Lili sans code ne voit ni ses comptes Instagram ni ses diffusions');
select essais.verifier((select count(*) from public.stats_jours) = 0 and (select count(*) from public.stats_medias) = 0, 'Lili sans code ne voit pas les statistiques');
select essais.verifier((select count(*) from public.propositions_legende) = 0 and (select count(*) from public.agents_passages) = 0, 'Lili sans code ne voit ni les légendes proposées ni les passages des agents');
select essais.verifier((select count(*) from public.rapports_mois) = 0, 'Lili sans code ne voit aucun rapport du mois');
select essais.verifier((select count(*) from public.ia_depenses) = 0, 'Lili sans code ne voit pas les dépenses d''IA');
select essais.doit_echouer('select count(*) from public.ia_differes', 'Lili sans code lit les appels d''IA en différé');
select essais.doit_echouer($$insert into public.rapports_mois (espace_id, mois) values ('10000000-0000-4000-a000-00000000000a', '2026-08-01')$$, 'Lili sans code prépare un rapport');
select essais.doit_echouer($$insert into public.diffusions (publication_id, reseau) values ('20000000-0000-4000-a000-000000000001', 'instagram')$$, 'Lili sans code programme une publication');
select essais.doit_echouer('select public.preparer_factures_du_mois()', 'Lili sans code prépare les factures du mois');
select essais.doit_echouer($$insert into public.mails_regles (expediteur, categorie) values ('x@x.invalid', 'publicites')$$, 'Lili sans code change le tri de ses mails');
select essais.doit_echouer($q$insert into public.signature_images (type, contenu) values ('image/png', 'iVBORw0KGgoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')$q$, 'Lili sans code dépose une image de signature');
reset role;

-- ---------- Lili avec son code : tout ----------
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.publications where espace_id::text like '10000000-%') = 4, 'Lili voit les 4 publications d''essai');
select essais.verifier((select count(*) from public.commentaires where publication_id::text like '20000000-%') = 2, 'Lili voit les commentaires internes');
select essais.verifier((select count(*) from public.espaces_prive where espace_id::text like '10000000-%') = 1, 'Lili voit la partie privée des espaces');
select essais.verifier((select count(*) from storage.objects where name like '10000000-%') = 5, 'Lili voit tous les fichiers d''essai');
-- Couverture reprise de Facebook : allumée par défaut, Lili la coupe et la remet
select essais.verifier((select couverture_facebook from public.espaces where id = '10000000-0000-4000-a000-00000000000a'), 'Couverture Facebook reprise par défaut');
update public.espaces set couverture_facebook = false where id = '10000000-0000-4000-a000-00000000000a';
select essais.verifier(not (select couverture_facebook from public.espaces where id = '10000000-0000-4000-a000-00000000000a'), 'Lili coupe la reprise de la couverture Facebook');
update public.espaces set couverture_facebook = true where id = '10000000-0000-4000-a000-00000000000a';
-- Passage « à valider » : version figée ; idée qui avance : journal interne
update public.publications set statut = 'en-creation' where id = '20000000-0000-4000-a000-000000000002';
update public.publications set statut = 'modifs-demandees' where id = '20000000-0000-4000-a000-000000000001';
update public.publications set statut = 'a-valider', legende = 'Légende v2' where id = '20000000-0000-4000-a000-000000000001';
select essais.verifier((select max(numero) from public.versions where publication_id = '20000000-0000-4000-a000-000000000001') = 1, 'une version figée à l''envoi');
select essais.verifier((select visibilite from public.publications where id = '20000000-0000-4000-a000-000000000002') = 'interne', 'une publication en création reste interne');
-- Facture émise : numéro suivant
insert into public.factures (espace_id, objet, statut) values ('10000000-0000-4000-a000-00000000000a', 'Novembre', 'emise');
select essais.verifier((select numero from public.factures where objet = 'Novembre') = (select max(numero) from public.factures where objet <> 'Novembre') + 1, 'la facture émise prend le numéro suivant (92 sur une base vide)');
select essais.verifier(exists (select 1 from public.comptes_mail where email = 'lili-gmail@essai.invalid'), 'Lili voit sa boîte Gmail reliée');
insert into public.signature_images (type, contenu) values ('image/png', 'iVBORw0KGgoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
select essais.verifier((select count(*) from public.signature_images) = 1, 'Lili dépose et relit une image de sa signature');
select essais.doit_echouer($q$insert into public.signature_images (type, contenu) values ('text/html', 'iVBORw0KGgoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')$q$, 'Lili dépose autre chose qu''une image dans la signature');
select essais.verifier(exists (select 1 from public.reglages where cle = 'entreprise') and exists (select 1 from public.briefs_jour where jour = current_date) and exists (select 1 from public.assistant_journal where demande = 'Idées pour Noël'), 'Lili voit ses réglages, son brief et son assistant');
insert into public.devis (espace_id, objet, statut) values ('10000000-0000-4000-a000-00000000000a', 'Forfait 2027', 'envoye');
select essais.verifier((select numero from public.devis where objet = 'Forfait 2027') like 'D' || to_char(current_date, 'YYYY') || '-___', 'le devis envoyé prend un numéro D<année>-<n°>');
insert into public.devis (espace_id, objet, statut) values ('10000000-0000-4000-a000-00000000000a', 'Brouillon A', 'brouillon'), ('10000000-0000-4000-a000-00000000000b', 'Devis B', 'envoye');
insert into public.mails_programmes (personne_id, envoyer_le, contenu) values ('00000000-0000-4000-a000-000000000001', now() + interval '1 day', '{"objet": "Envoi de demain"}');
select essais.verifier(exists (select 1 from public.mails_programmes where contenu ->> 'objet' = 'Envoi de demain'), 'Lili programme un envoi');
-- Tri des mails : ce que l'agent a rangé et ce que Lili a corrigé, à elle seule
insert into public.mails_tries (fil_id, categorie, raison, expediteur, objet, archive) values ('fil-essai-1', 'publicites', 'onglet Promotions de Gmail', 'Boutique <promo@boutique.invalid>', 'Soldes', true);
insert into public.mails_regles (expediteur, categorie) values ('promo@boutique.invalid', 'publicites');
update public.mails_tries set categorie = 'autre', annule_le = now() where fil_id = 'fil-essai-1';
select essais.verifier(exists (select 1 from public.mails_tries where fil_id = 'fil-essai-1' and categorie = 'autre') and exists (select 1 from public.mails_regles where expediteur = 'promo@boutique.invalid'), 'Lili voit et corrige le tri de ses mails');
select essais.doit_echouer($$insert into public.mails_tries (fil_id, categorie) values ('fil-essai-2', 'spam')$$, 'une catégorie de tri inconnue est acceptée');
select essais.doit_echouer('select refresh_token from public.comptes_mail', 'le navigateur de Lili lit le jeton Gmail');
select essais.doit_echouer('select jeton_acces from public.comptes_mail', 'le navigateur de Lili lit le jeton d''accès Gmail');
-- Comptabilité : compte pro relié (lecture seule, jetons illisibles), factures automatiques de fin de mois
reset role;
insert into public.banque_liaisons (id, cle_api, nom) values ('30000000-0000-4000-a000-000000000001', 'r_prod_secret', 'Compte pro');
insert into public.banque_operations (id, liaison_id, date, montant, libelle) values ('op-essai-1', '30000000-0000-4000-a000-000000000001', now(), 1980, 'Virement client');
-- Les vraies clientes au forfait (base en ligne) sont mises de côté le temps du test (transaction annulée)
update public.espaces_prive set facture_auto = false where espace_id::text not like '10000000-%';
update public.espaces_prive set facture_auto = true, forfait_mensuel_ht = 500 where espace_id::text like '10000000-%';
set local role authenticated;
select essais.verifier(exists (select 1 from public.banque_operations where id = 'op-essai-1') and exists (select 1 from public.banque_liaisons where id = '30000000-0000-4000-a000-000000000001' and nom = 'Compte pro'), 'Lili voit son compte pro et ses opérations');
select essais.doit_echouer('select cle_api from public.banque_liaisons', 'le navigateur de Lili lit la clé API Revolut');
select essais.doit_echouer($$update public.banque_operations set montant = 1$$, 'Lili change le montant d''une opération bancaire');
update public.banque_operations set categorie = 'client' where id = 'op-essai-1';
insert into public.banque_operations (id, date, montant, libelle) values ('csv:essai', now(), -50, 'Import du relevé');
select essais.verifier(exists (select 1 from public.banque_operations where id = 'csv:essai'), 'Lili importe une opération de son relevé');
select essais.verifier((select categorie from public.banque_operations where id = 'op-essai-1') = 'client', 'Lili classe une opération');
-- En ligne, de vraies clientes peuvent aussi avoir leur facture automatique : on ne compte que celles des espaces d'essai
select public.preparer_factures_du_mois();
select essais.verifier((select count(*) from public.factures where espace_id::text like '10000000-%' and auto_mois = to_char(current_date, 'YYYY-MM')) = 1, 'Lili prépare la facture du mois du client au forfait');
select essais.verifier(public.preparer_factures_du_mois() = 0, 'une seule facture automatique par client et par mois');
select essais.verifier((select statut from public.factures where espace_id::text like '10000000-%' and auto_mois = to_char(current_date, 'YYYY-MM')) = 'brouillon', 'la facture automatique reste un brouillon (rien n''est émis ni envoyé)');
-- Espace client : factures émises et rendez-vous partagés
insert into public.factures (id, espace_id, objet, statut) values ('40000000-0000-4000-a000-00000000000a', '10000000-0000-4000-a000-00000000000a', 'Facture A', 'emise'),
  ('40000000-0000-4000-a000-0000000000aa', '10000000-0000-4000-a000-00000000000a', 'Brouillon A', 'brouillon'), ('40000000-0000-4000-a000-00000000000b', '10000000-0000-4000-a000-00000000000b', 'Facture B', 'emise');
insert into public.rendez_vous (espace_id, titre, debut, partage) values ('10000000-0000-4000-a000-00000000000a', 'Point A', now() + interval '1 day', true),
  ('10000000-0000-4000-a000-00000000000a', 'Interne A', now() + interval '1 day', false), ('10000000-0000-4000-a000-00000000000b', 'Point B', now() + interval '1 day', true);
select essais.verifier(public.piece_pour_pdf('factures', '40000000-0000-4000-a000-00000000000b') ? 'entreprise', 'Lili obtient l''en-tête du PDF de n''importe quelle facture');
-- Publication directe : comptes Meta (jetons illisibles), diffusions créées par Lili
reset role;
insert into public.meta_liaison (id, jeton, nom) values ('50000000-0000-4000-a000-000000000001', 'jeton-meta-secret', 'Lili');
insert into public.meta_comptes (id, liaison_id, reseau, meta_id, nom, jeton_page) values ('50000000-0000-4000-a000-0000000000a1', '50000000-0000-4000-a000-000000000001', 'instagram', '1789', 'compte_a', 'jeton-page-secret');
set local role authenticated;
select essais.verifier((select nom from public.meta_comptes where meta_id = '1789') = 'compte_a', 'Lili voit ses comptes Instagram');
select essais.doit_echouer('select jeton_page from public.meta_comptes', 'le navigateur de Lili lit un jeton de Page');
select essais.doit_echouer('select jeton from public.meta_liaison', 'le navigateur de Lili lit son jeton Meta');
reset role;
insert into public.meta_application (app_id, app_secret, config_id) values ('123', 'secret-appli', '456')
  on conflict (id) do update set app_id = excluded.app_id, app_secret = excluded.app_secret, config_id = excluded.config_id;  -- la vraie appli existe peut-être déjà (transaction annulée)
set local role authenticated;
select essais.verifier((select app_id from public.meta_application) = '123', 'Lili voit l''App ID de son application Meta');
select essais.doit_echouer('select app_secret from public.meta_application', 'le navigateur de Lili lit la clé secrète Meta');
-- Instagram sans Page Facebook (connexion Instagram, seconde application) : clé et autorisation illisibles du navigateur
reset role;
update public.meta_application set ig_app_id = '789', ig_app_secret = 'secret-appli-instagram';
insert into public.meta_comptes (id, reseau, meta_id, nom, connexion, jeton_page, jeton_expire_le) values ('50000000-0000-4000-a000-0000000000a2', 'instagram', '1795', 'compte_direct', 'instagram', 'IGAA-jeton-secret', now() + interval '60 days');
set local role authenticated;
select essais.verifier((select ig_app_id from public.meta_application) = '789', 'Lili voit l''identifiant de son application Instagram');
select essais.doit_echouer('select ig_app_secret from public.meta_application', 'le navigateur de Lili lit la clé secrète Instagram');
select essais.verifier((select connexion from public.meta_comptes where meta_id = '1795') = 'instagram' and (select jeton_expire_le from public.meta_comptes where meta_id = '1795') > now(), 'Lili voit qu''un compte passe par la connexion Instagram et jusqu''à quand');
select essais.doit_echouer($$update public.meta_comptes set connexion = 'facebook' where meta_id = '1795'$$, 'le navigateur change la connexion d''un compte');
select essais.doit_echouer($$update public.meta_comptes set jeton_expire_le = now() + interval '1 year' where meta_id = '1795'$$, 'le navigateur prolonge une autorisation Instagram');
select essais.doit_echouer($$delete from public.meta_comptes where meta_id = '1795'$$, 'le navigateur efface un compte relié');
update public.meta_comptes set espace_id = '10000000-0000-4000-a000-00000000000a' where meta_id = '1789';
select essais.verifier((select espace_id from public.meta_comptes where meta_id = '1789') = '10000000-0000-4000-a000-00000000000a', 'Lili associe un compte Instagram à un client');
insert into public.diffusions (publication_id, reseau, compte_id) values ('20000000-0000-4000-a000-000000000001', 'instagram', '50000000-0000-4000-a000-0000000000a1');
select essais.verifier(exists (select 1 from public.diffusions where etat = 'programmee'), 'Lili programme une publication');
select essais.doit_echouer($$update public.diffusions set lien = 'https://pirate' $$, 'le navigateur écrit le lien d''une publication en ligne (réservé au serveur)');
-- Statistiques : relevées par la fonction (service), lues par Lili ; concurrents choisis par Lili
reset role;
insert into public.stats_jours (compte_id, jour, valeurs) values ('50000000-0000-4000-a000-0000000000a1', current_date, '{"abonnes": 1200, "reach": 340}');
insert into public.stats_medias (media_id, compte_id, espace_id, reseau, genre, valeurs) values ('m-essai-1', '50000000-0000-4000-a000-0000000000a1', '10000000-0000-4000-a000-00000000000a', 'instagram', 'reel', '{"views": 900}');
insert into public.stats_audience (compte_id, valeurs) values ('50000000-0000-4000-a000-0000000000a1', '{"pays": {"FR": 900}}');
set local role authenticated;
select essais.verifier(exists (select 1 from public.stats_jours where compte_id = '50000000-0000-4000-a000-0000000000a1' and (valeurs ->> 'abonnes')::int = 1200) and exists (select 1 from public.stats_medias where media_id = 'm-essai-1') and exists (select 1 from public.stats_audience where compte_id = '50000000-0000-4000-a000-0000000000a1'), 'Lili lit les statistiques de ses clientes');
select essais.doit_echouer($$update public.stats_jours set valeurs = '{"abonnes": 99999}' where compte_id = '50000000-0000-4000-a000-0000000000a1'$$, 'le navigateur modifie un chiffre relevé chez Meta');
select essais.doit_echouer($$insert into public.stats_medias (media_id, compte_id, reseau, genre) values ('faux', '50000000-0000-4000-a000-0000000000a1', 'instagram', 'post')$$, 'le navigateur invente une publication dans les statistiques');
select essais.verifier((select rattrapage_fini from public.meta_comptes where meta_id = '1789') = false, 'Lili voit où en est le rattrapage de l''historique');
select essais.doit_echouer($$update public.meta_comptes set rattrapage_fini = true where meta_id = '1789'$$, 'le navigateur change le rattrapage de l''historique');
select essais.doit_echouer('select rattrapage_medias from public.meta_comptes', 'le navigateur lit le curseur de rattrapage');
insert into public.stats_concurrents (espace_id, identifiant) values ('10000000-0000-4000-a000-00000000000a', 'concurrent.essai');
select essais.verifier(exists (select 1 from public.stats_concurrents where identifiant = 'concurrent.essai'), 'Lili suit un concurrent pour une cliente');
select essais.doit_echouer($$insert into public.stats_concurrents (espace_id, identifiant) values ('10000000-0000-4000-a000-00000000000a', 'pas un nom@')$$, 'un nom de concurrent invalide est accepté');
select essais.doit_echouer($$update public.stats_concurrents set valeurs = '{"abonnes": 1}' where identifiant = 'concurrent.essai'$$, 'le navigateur modifie les chiffres d''un concurrent');
-- Agents : propositions de légende et passages écrits par les fonctions (service), lus par Lili
reset role;
insert into public.propositions_legende (id, publication_id, espace_id, texte, script) values ('70000000-0000-4000-a000-000000000001', '20000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-00000000000a', 'Légende proposée', 'Visuel 1 : accroche');
insert into public.propositions_legende (id, publication_id, espace_id, texte, media_ids, media_raison) values ('70000000-0000-4000-a000-000000000002', '20000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-00000000000a', null, array['30000000-0000-4000-a000-000000000001'::uuid], 'Photo de la vitrine');
insert into public.agents_passages (agent, resume) values ('legendes', '1 légende proposée');
insert into public.agents_passages (agent, resume) values ('calendrier', '2 publications proposées au calendrier');
insert into public.agents_passages (agent, resume) values ('retouche', 'Photo retouchée par ChatGPT');
insert into public.ia_depenses (agent, modele, entree, sortie, cout) values ('legendes', 'claude-haiku-5-5', 1000, 200, 0.0002);
set local role authenticated;
select essais.verifier(exists (select 1 from public.propositions_legende where id = '70000000-0000-4000-a000-000000000001') and exists (select 1 from public.agents_passages where resume = '1 légende proposée'), 'Lili lit les légendes proposées et les passages des agents');
update public.propositions_legende set statut = 'retenue', traitee_le = now() where id = '70000000-0000-4000-a000-000000000001';
select essais.verifier((select statut from public.propositions_legende where id = '70000000-0000-4000-a000-000000000001') = 'retenue', 'Lili retient une légende proposée');
select essais.doit_echouer($$update public.propositions_legende set texte = 'réécrite par le navigateur' where id = '70000000-0000-4000-a000-000000000001'$$, 'le navigateur réécrit une proposition de l''agent');
select essais.doit_echouer($$insert into public.propositions_legende (publication_id, espace_id, texte) values ('20000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-00000000000a', 'fausse')$$, 'le navigateur invente une proposition');
select essais.verifier((select media_ids from public.propositions_legende where id = '70000000-0000-4000-a000-000000000002') = array['30000000-0000-4000-a000-000000000001'::uuid] and (select texte from public.propositions_legende where id = '70000000-0000-4000-a000-000000000002') is null, 'Lili lit les visuels proposés par l''agent');
select essais.doit_echouer($$update public.propositions_legende set media_ids = '{}' where id = '70000000-0000-4000-a000-000000000002'$$, 'le navigateur change les visuels proposés par l''agent');
select essais.verifier((select script from public.propositions_legende where id = '70000000-0000-4000-a000-000000000001') = 'Visuel 1 : accroche', 'Lili lit le contenu proposé par l''agent');
select essais.doit_echouer($$update public.propositions_legende set script = 'réécrit' where id = '70000000-0000-4000-a000-000000000001'$$, 'le navigateur réécrit le contenu proposé par l''agent');
select essais.doit_echouer($$insert into public.agents_passages (agent, resume) values ('legendes', 'faux passage')$$, 'le navigateur invente un passage d''agent');
select essais.verifier(exists (select 1 from public.ia_depenses where agent = 'legendes' and modele = 'claude-haiku-5-5'), 'Lili lit les dépenses d''IA');
select essais.doit_echouer($$insert into public.ia_depenses (agent, modele, cout) values ('legendes', 'x', 0)$$, 'le navigateur invente une dépense d''IA');
select essais.doit_echouer($$update public.ia_depenses set cout = 0 where agent = 'legendes'$$, 'le navigateur efface une dépense d''IA');
select essais.doit_echouer('select count(*) from public.ia_differes', 'le navigateur lit les appels d''IA en différé');
select essais.doit_echouer($$insert into public.ia_differes (agent, lot) values ('legendes', 'faux')$$, 'le navigateur invente un appel d''IA en différé');
select essais.doit_echouer('select public.rappels_compta_passage()', 'le navigateur lance les rappels à la place de la tâche planifiée');
-- Agent de veille : liens proposés par la fonction (service), toujours internes ; Lili les garde ou les écarte
reset role;
insert into public.veille (espace_id, lien, titre, idee, source, statut, categorie) values
  ('10000000-0000-4000-a000-00000000000a', 'https://exemple.invalid/veille-agent', 'Lien proposé par l''agent', 'Idée à reprendre', 'agent', 'proposee', 'tendance'),
  ('10000000-0000-4000-a000-00000000000a', 'https://exemple.invalid/veille-agent-2', 'Second lien de l''agent', null, 'agent', 'proposee', 'local');
insert into public.agents_passages (agent, resume) values ('veille', '2 liens proposés');
select essais.doit_echouer($$insert into public.veille (espace_id, lien, source, statut, visibilite) values ('10000000-0000-4000-a000-00000000000a', 'https://exemple.invalid/x', 'agent', 'proposee', 'partage')$$, 'une proposition de veille partagée avec le client');
select essais.doit_echouer($$insert into public.veille (espace_id, lien, source, statut) values ('10000000-0000-4000-a000-00000000000a', 'https://exemple.invalid/veille-agent', 'agent', 'proposee')$$, 'le même lien proposé deux fois à la même cliente');
set local role authenticated;
select essais.verifier((select count(*) from public.veille where source = 'agent' and statut = 'proposee' and espace_id = '10000000-0000-4000-a000-00000000000a') = 2 and exists (select 1 from public.agents_passages where agent = 'veille'), 'Lili lit les liens proposés par l''agent de veille et ses passages');
update public.veille set statut = 'gardee', traitee_le = now() where lien = 'https://exemple.invalid/veille-agent';
select essais.verifier((select statut from public.veille where lien = 'https://exemple.invalid/veille-agent') = 'gardee', 'Lili garde un lien proposé');
update public.veille set statut = 'ecartee', traitee_le = now() where lien = 'https://exemple.invalid/veille-agent-2';
select essais.verifier((select statut from public.veille where lien = 'https://exemple.invalid/veille-agent-2') = 'ecartee', 'Lili écarte un lien proposé');
select essais.doit_echouer($$update public.veille set visibilite = 'partage' where lien = 'https://exemple.invalid/veille-agent-2'$$, 'Lili partage un lien écarté');
-- Audit du 22/11 : Lili commente une idée interne sans cocher « Lili seule » : rien ne sort vers le client
insert into public.commentaires (publication_id, contenu, visibilite) values ('20000000-0000-4000-a000-000000000002', 'Idée à creuser, budget serré', 'partage');
select essais.verifier((select visibilite from public.publications where id = '20000000-0000-4000-a000-000000000002') = 'interne', 'l''idée du décor est interne');
select essais.verifier(not exists (select 1 from public.journal where objet_id = '20000000-0000-4000-a000-000000000002' and action = 'commentaire.ajoute' and visibilite = 'partage'), 'un commentaire sur une idée interne reste interne dans le journal');
select essais.verifier(not exists (select 1 from public.notifications n join public.journal j on j.id = n.journal_id where j.objet_id = '20000000-0000-4000-a000-000000000002' and j.action = 'commentaire.ajoute'), 'un commentaire sur une idée interne ne prévient personne');
-- Nouveau client créé depuis l'application (bouton « Nouveau client »)
insert into public.espaces (id, slug, nom, couleur, reseaux) values ('10000000-0000-4000-a000-00000000000c', 'essai-c', 'Marque C (essai)', '#335544', array['instagram','linkedin']);
insert into public.espaces_prive (espace_id, raison_sociale, email_facturation) values ('10000000-0000-4000-a000-00000000000c', 'C SARL', 'compta@essai.invalid');
select essais.verifier(exists (select 1 from public.espaces where slug = 'essai-c') and exists (select 1 from public.espaces_prive where espace_id = '10000000-0000-4000-a000-00000000000c'), 'Lili crée un nouveau client depuis l''application');
-- Fiche client : Lili modifie tout (métier, heures, comptes affichés dans les aperçus)
update public.espaces set metier = 'Fleuriste', heures_defaut = '{"instagram": "11:15"}', ordre = 3 where id = '10000000-0000-4000-a000-00000000000a';
insert into public.comptes (espace_id, reseau, nom_affiche, identifiant) values ('10000000-0000-4000-a000-00000000000a', 'instagram', 'Marque A', 'marque.a');
select essais.verifier((select metier from public.espaces where id = '10000000-0000-4000-a000-00000000000a') = 'Fleuriste' and exists (select 1 from public.comptes where identifiant = 'marque.a'), 'Lili modifie la fiche et les comptes d''un client');
-- Rendez-vous : Lili seule
insert into public.rendez_vous (espace_id, titre, debut, fin, lieu) values ('10000000-0000-4000-a000-00000000000a', 'Point mensuel avec A', now() + interval '2 days', now() + interval '2 days 1 hour', 'Visio');
select essais.verifier(exists (select 1 from public.rendez_vous where titre = 'Point mensuel avec A'), 'Lili note un rendez-vous');
-- Rapport PDF du mois : préparé (interne), puis envoyé à la cliente d'un clic de Lili
insert into public.rapports_mois (id, espace_id, mois, mot, mot_agent) values
  ('71000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-00000000000a', '2026-11-01', 'Mot interne de novembre', true),
  ('71000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-00000000000a', '2026-10-01', 'Mot d''octobre', false),
  ('71000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-00000000000b', '2026-10-01', 'Mot pour B', false);
update public.rapports_mois set visibilite = 'partage', donnees = '{"jours": []}' where id in ('71000000-0000-4000-a000-000000000002', '71000000-0000-4000-a000-000000000003');
select essais.verifier((select envoye_le from public.rapports_mois where id = '71000000-0000-4000-a000-000000000002') is not null and (select envoye_le from public.rapports_mois where id = '71000000-0000-4000-a000-000000000001') is null, 'Lili envoie un rapport : date d''envoi posée par la base, pas sur celui qui reste interne');
update public.rapports_mois set mot = 'Mot relu par Lili', mot_agent = false where id = '71000000-0000-4000-a000-000000000001';
select essais.verifier((select mot from public.rapports_mois where id = '71000000-0000-4000-a000-000000000001') = 'Mot relu par Lili', 'Lili modifie le mot d''un rapport');
select essais.doit_echouer($$insert into public.rapports_mois (espace_id, mois) values ('10000000-0000-4000-a000-00000000000a', '2026-11-15')$$, 'un rapport qui ne commence pas le 1er du mois');
reset role;
select essais.verifier((select count(distinct n.personne_id) from public.notifications n join public.journal j on j.id = n.journal_id
  where j.action = 'rapport.envoye' and j.espace_id = '10000000-0000-4000-a000-00000000000a') = 2, 'le rapport envoyé prévient les 2 personnes du client A');
-- La signature d'un devis n'est écrite que par la fonction serveur (rôle service)
insert into public.devis_signatures (devis_id, personne_id, nom_signataire, signature, empreinte)
  select id, '00000000-0000-4000-a000-0000000000a1', 'A1 Essai', 'data:image/png;base64,AAAA', 'empreinte' from public.devis where objet = 'Forfait 2027';
-- Le devis envoyé à A (geste de Lili) prévient les deux personnes du client A, et pas B
select essais.verifier((select count(distinct n.personne_id) from public.notifications n join public.journal j on j.id = n.journal_id
  where j.action = 'devis.envoye' and j.espace_id = '10000000-0000-4000-a000-00000000000a') = 2, 'le devis envoyé prévient les 2 personnes du client A');
-- L'envoi pour validation (geste de Lili, partagé) prévient les deux personnes du client A, et personne d'autre
select essais.verifier((select count(distinct personne_id) from public.notifications n join public.journal j on j.id = n.journal_id
  where j.objet_id = '20000000-0000-4000-a000-000000000001' and j.details ->> 'vers' = 'a-valider') = 2, 'l''envoi pour validation prévient les 2 personnes du client A');
select essais.verifier(not exists (select 1 from public.notifications n join public.journal j on j.id = n.journal_id join public.personnes pe on pe.id = n.personne_id
  where j.visibilite = 'interne' and pe.role <> 'proprietaire'), 'aucune notification pour une activité interne, sauf aux propriétaires (agents, rappels)');
select essais.verifier(not exists (select 1 from public.notifications n join public.journal j on j.id = n.journal_id where n.personne_id = '00000000-0000-4000-a000-0000000000b1' and j.espace_id = '10000000-0000-4000-a000-00000000000a'), 'le client B n''est prévenu de rien chez A');

-- ---------- Client A ----------
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.espaces) = 1, 'A ne voit que son espace');
select essais.verifier(not exists (select 1 from public.veille where source = 'agent'), 'A ne lit pas la veille préparée par l''agent pour son espace');
select essais.verifier(not exists (select 1 from public.espaces where slug = 'essai-b'), 'A ne voit pas l''espace B');
select essais.verifier(not exists (select 1 from public.espaces where slug = 'essai-c'), 'A ne voit pas le nouveau client C');
select essais.verifier(exists (select 1 from public.comptes where identifiant = 'marque.a'), 'A voit les comptes de sa marque (aperçus)');
update public.espaces set metier = 'Pirate', nom = 'Pirate' where id = '10000000-0000-4000-a000-00000000000a';   -- sans effet : aucune ligne modifiable
select essais.doit_echouer($q$insert into public.comptes (espace_id, reseau, nom_affiche) values ('10000000-0000-4000-a000-00000000000a', 'instagram', 'Faux compte')$q$, 'A ajoute un compte à sa fiche');
select essais.verifier((select count(*) from public.rendez_vous) = 0, 'A ne voit pas les rendez-vous de Lili, même ceux de sa marque');
select essais.doit_echouer($q$insert into public.rendez_vous (espace_id, titre, debut) values ('10000000-0000-4000-a000-00000000000a', 'Rendez-vous imposé', now())$q$, 'A ajoute un rendez-vous dans l''agenda de Lili');
select essais.verifier((select count(*) from public.personnes where email like 'a_@essai.invalid') = 2, 'A voit sa collègue de la même marque');
select essais.doit_echouer($q$select public.devis_prendre_essai('10000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-0000000000a1')$q$, 'A compte lui-même ses essais de code');
select essais.doit_echouer($q$insert into public.espaces (slug, nom) values ('essai-pirate', 'Pirate')$q$, 'un client crée un espace');
select essais.verifier((select count(*) from public.publications where espace_id = '10000000-0000-4000-a000-00000000000b') = 0, 'A ne voit aucun post de B');
select essais.verifier(not exists (select 1 from public.publications where id = '20000000-0000-4000-a000-000000000002'), 'A ne voit pas l''idée en création de son espace');
select essais.verifier(exists (select 1 from public.publications where id = '20000000-0000-4000-a000-000000000001'), 'A voit la publication à valider');
select essais.verifier((select count(*) from public.commentaires) = 1, 'A ne voit pas le commentaire interne');
select essais.verifier((select count(*) from public.notes_internes) = 0, 'A ne voit aucune note interne');
select essais.verifier((select count(*) from public.espaces_prive) = 0, 'A ne voit pas forfait, raison sociale ni note interne de l''espace');
select essais.verifier((select count(*) from public.taches) = 0, 'A ne voit pas les tâches de Lili');
select essais.verifier((select count(*) from public.temps) = 0, 'A ne voit pas le temps passé');
select essais.verifier(not exists (select 1 from public.factures where statut not in ('emise', 'payee') or espace_id is distinct from '10000000-0000-4000-a000-00000000000a'), 'A ne voit que les factures émises de son espace (ni brouillon, ni celles des autres)');
select essais.verifier((select count(*) from public.prospects) = 0, 'A ne voit pas les prospects');
select essais.verifier((select count(*) from public.rapports) = 0, 'A ne voit pas un rapport non publié');
select essais.verifier((select count(*) from public.briefs) = 1, 'A voit le brief partagé');
select essais.verifier((select count(*) from public.medias) = 1, 'A ne voit que le média partagé de son espace');
select essais.verifier((select count(*) from public.journal where visibilite = 'interne') = 0, 'A ne voit rien d''interne dans le journal');
select essais.verifier(not exists (select 1 from public.journal where objet_id = '20000000-0000-4000-a000-000000000002'), 'A ne voit pas l''activité de l''idée interne');
select essais.verifier((select count(*) from storage.objects where bucket_id = 'medias') = 1, 'A ne lit que le fichier du média partagé');
select essais.verifier((select count(*) from storage.objects where bucket_id = 'livrables') = 1, 'A lit le rapport partagé, pas la facture');
select essais.verifier((select count(*) from public.versions) = 1, 'A voit la version envoyée');
select essais.verifier((select count(*) from public.notifications) >= 1 and not exists (select 1 from public.notifications where personne_id <> '00000000-0000-4000-a000-0000000000a1'), 'A ne voit que ses propres notifications');
select essais.verifier((select count(*) from public.comptes_mail) = 0, 'A ne voit pas la boîte Gmail de Lili');
select essais.verifier((select count(*) from public.reglages) = 0, 'A ne voit pas les réglages de Lili (SIRET, IBAN…)');
select essais.verifier((select count(*) from public.signature_images) = 0, 'A ne voit pas les images de signature de Lili');
select essais.verifier((select count(*) from public.banque_operations) = 0 and (select count(*) from public.banque_liaisons) = 0, 'A ne voit pas le compte pro de Lili');
select essais.doit_echouer('select cle_api from public.banque_liaisons', 'A lit la clé API Revolut');
select essais.doit_echouer($$insert into public.banque_operations (id, date, montant) values ('csv:pirate', now(), 1)$$, 'A ajoute une opération au compte de Lili');
select essais.doit_echouer('select public.preparer_factures_du_mois()', 'A prépare des factures');
select essais.verifier((select count(*) from public.meta_comptes) = 0 and (select count(*) from public.diffusions) = 0, 'A ne voit ni les comptes Meta ni les diffusions');
select essais.verifier((select count(*) from public.stats_jours) = 0 and (select count(*) from public.stats_medias) = 0 and (select count(*) from public.stats_audience) = 0 and (select count(*) from public.stats_concurrents) = 0, 'A ne voit pas les statistiques (seulement le rapport que Lili partage)');
select essais.doit_echouer($$insert into public.stats_concurrents (espace_id, identifiant) values ('10000000-0000-4000-a000-00000000000a', 'intrus')$$, 'A ajoute un concurrent');
select essais.verifier((select count(*) from public.propositions_legende) = 0 and (select count(*) from public.agents_passages) = 0, 'A ne voit ni les légendes proposées par l''agent ni les passages des agents');
select essais.verifier((select count(*) from public.ia_depenses) = 0, 'A ne voit pas les dépenses d''IA');
select essais.doit_echouer('select count(*) from public.ia_differes', 'A lit les appels d''IA en différé');
update public.propositions_legende set statut = 'ecartee' where id = '70000000-0000-4000-a000-000000000001';
select essais.verifier((select count(*) from public.meta_application) = 0, 'A ne voit pas l''application Meta de Lili');
select essais.doit_echouer($$insert into public.diffusions (publication_id, reseau) values ('20000000-0000-4000-a000-000000000001', 'instagram')$$, 'A programme une publication');
select essais.verifier((select count(*) from public.rapports_mois) = 1 and exists (select 1 from public.rapports_mois where id = '71000000-0000-4000-a000-000000000002'), 'A voit seulement le rapport envoyé de son espace (ni l''interne, ni celui de B)');
update public.rapports_mois set mot = 'réécrit par la cliente' where id = '71000000-0000-4000-a000-000000000002';
select essais.doit_echouer($$insert into public.rapports_mois (espace_id, mois, visibilite) values ('10000000-0000-4000-a000-00000000000a', '2026-09-01', 'partage')$$, 'A crée un rapport');
delete from public.rapports_mois where id = '71000000-0000-4000-a000-000000000002';
select essais.verifier(exists (select 1 from public.factures where objet = 'Facture A'), 'A voit sa facture émise');
select essais.verifier(not exists (select 1 from public.factures where objet in ('Brouillon A', 'Facture B')), 'A ne voit ni le brouillon de sa facture ni la facture de B');
select essais.verifier(exists (select 1 from public.mes_rendez_vous() where titre = 'Point A') and not exists (select 1 from public.mes_rendez_vous() where titre in ('Interne A', 'Point B')), 'A voit seulement le rendez-vous partagé de son espace (sans les notes)');
select essais.verifier((select count(*) from public.rendez_vous) = 0, 'A ne lit pas la table des rendez-vous (notes de Lili)');
select essais.verifier((public.piece_pour_pdf('factures', '40000000-0000-4000-a000-00000000000a') -> 'destinataire' ->> 'nom') is not null, 'A obtient l''en-tête du PDF de sa facture');
select essais.doit_echouer($$select public.piece_pour_pdf('factures', '40000000-0000-4000-a000-00000000000b')$$, 'A obtient l''en-tête de la facture de B');
select essais.doit_echouer($$select public.piece_pour_pdf('factures', '40000000-0000-4000-a000-0000000000aa')$$, 'A obtient l''en-tête d''un brouillon');
update public.factures set statut = 'payee' where objet = 'Facture A';   -- sans effet : lecture seule
select essais.verifier((select statut from public.factures where objet = 'Facture A') = 'emise', 'A ne modifie pas sa facture');
-- Idée avec pièces jointes : A rattache son fichier à son idée, jamais à une autre publication ni le fichier d'un autre
insert into public.publications (id, espace_id, titre, statut, visibilite, auteur_id) values ('60000000-0000-4000-a000-00000000000a', '10000000-0000-4000-a000-00000000000a', 'Idée de A', 'idee', 'partage', '00000000-0000-4000-a000-0000000000a1');
insert into public.medias (id, espace_id, chemin, type, depose_par, visibilite) values ('60000000-0000-4000-a000-0000000000a2', '10000000-0000-4000-a000-00000000000a', '10000000-0000-4000-a000-00000000000a/60000000-0000-4000-a000-0000000000a2.pdf', 'document', '00000000-0000-4000-a000-0000000000a1', 'partage');
insert into public.publication_medias (publication_id, media_id) values ('60000000-0000-4000-a000-00000000000a', '60000000-0000-4000-a000-0000000000a2');
select essais.verifier(exists (select 1 from public.publication_medias where publication_id = '60000000-0000-4000-a000-00000000000a'), 'A joint son fichier à son idée');
-- Mur des actualités : A rattache SON fichier à une publication partagée de son espace (pas programmée ni publiée),
-- jamais à une publication interne, à celle de B, ni le fichier de Lili ; A retire seulement son propre rattachement
insert into public.publication_medias (publication_id, media_id, rang) values ('20000000-0000-4000-a000-000000000001', '60000000-0000-4000-a000-0000000000a2', 5);
select essais.verifier(exists (select 1 from public.publication_medias where publication_id = '20000000-0000-4000-a000-000000000001' and media_id = '60000000-0000-4000-a000-0000000000a2'), 'A rattache son visuel à une publication partagée de son espace');
select essais.verifier(exists (select 1 from public.journal where action = 'publication.visuel' and objet_id = '20000000-0000-4000-a000-000000000001'), 'le rattachement par A est noté au journal (Lili prévenue)');
select essais.doit_echouer($$insert into public.publication_medias (publication_id, media_id) values ('20000000-0000-4000-a000-000000000002', '60000000-0000-4000-a000-0000000000a2')$$, 'A rattache un visuel à une idée interne de Lili');
select essais.doit_echouer($$insert into public.publication_medias (publication_id, media_id) values ('20000000-0000-4000-a000-000000000003', '60000000-0000-4000-a000-0000000000a2')$$, 'A rattache un visuel à une publication de B');
select essais.doit_echouer($$insert into public.publication_medias (publication_id, media_id) values ('20000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001')$$, 'A rattache un fichier de Lili');
delete from public.publication_medias where publication_id = '20000000-0000-4000-a000-000000000001' and media_id = '30000000-0000-4000-a000-000000000001';
select essais.verifier(exists (select 1 from public.publication_medias where publication_id = '20000000-0000-4000-a000-000000000001' and media_id = '30000000-0000-4000-a000-000000000001'), 'A ne retire pas un visuel rattaché par Lili');
delete from public.publication_medias where publication_id = '20000000-0000-4000-a000-000000000001' and media_id = '60000000-0000-4000-a000-0000000000a2';
select essais.verifier(not exists (select 1 from public.publication_medias where publication_id = '20000000-0000-4000-a000-000000000001' and media_id = '60000000-0000-4000-a000-0000000000a2'), 'A retire son propre visuel');
update public.operations set description = 'Texte changé par A';   -- sans effet : Lili seule écrit les actualités
select essais.verifier(exists (select 1 from public.operations where description = 'Texte de Lili') and not exists (select 1 from public.operations where description = 'Texte changé par A'), 'A lit le texte d''une actualité et ne le modifie pas');
select essais.doit_echouer($q$insert into public.signature_images (type, contenu) values ('image/png', 'iVBORw0KGgoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')$q$, 'A dépose une image de signature');
select essais.verifier((select count(*) from public.briefs_jour) = 0, 'A ne voit pas le brief du jour de Lili');
select essais.verifier((select count(*) from public.assistant_journal) = 0, 'A ne voit pas ce que Lili demande à son assistant');
select essais.verifier((select count(*) from public.devis) = 1 and exists (select 1 from public.devis where objet = 'Forfait 2027'), 'A ne voit que le devis envoyé de son espace (ni brouillon, ni celui de B)');
select essais.verifier((select count(*) from public.devis_signatures) = 1, 'A voit la signature de son devis');
select essais.verifier((select count(*) from public.mails_programmes) = 0, 'A ne voit pas les envois programmés de Lili');
select essais.verifier((select count(*) from public.mails_tries) = 0 and (select count(*) from public.mails_regles) = 0, 'A ne voit pas le tri des mails de Lili');
select essais.doit_echouer($$insert into public.mails_regles (expediteur, categorie) values ('a@a.invalid', 'clientes')$$, 'A écrit une règle de tri des mails de Lili');
select essais.doit_echouer('select 1 from public.devis_codes', 'A lit les codes de signature');
select essais.doit_echouer($$insert into public.devis_signatures (devis_id, nom_signataire, signature, empreinte) select id, 'faux', 'x', 'x' from public.devis where objet = 'Forfait 2027'$$, 'A écrit une signature sans passer par la fonction');
update public.devis set statut = 'accepte', total_ttc = 1 where objet = 'Forfait 2027';   -- sans effet : aucune ligne modifiable
select essais.verifier((select statut from public.devis where objet = 'Forfait 2027') = 'envoye', 'A ne modifie pas son devis');
select essais.verifier(not exists (select 1 from public.messages where contenu = 'Message B'), 'A ne lit pas les messages de B');
select essais.doit_echouer($$insert into public.reglages (cle, valeur) values ('pirate', '{}')$$, 'A écrit dans les réglages de Lili');
select essais.doit_echouer($$update public.notifications set personne_id = '00000000-0000-4000-a000-0000000000b1'$$, 'A détourne une notification');
-- Écritures interdites
select essais.doit_echouer($$insert into public.publications (espace_id, titre, statut, auteur_id, visibilite) values ('10000000-0000-4000-a000-00000000000b', 'intrusion', 'idee', '00000000-0000-4000-a000-0000000000a1', 'partage')$$, 'A crée une publication chez B');
select essais.doit_echouer($$insert into public.publications (espace_id, titre, statut, auteur_id, visibilite) values ('10000000-0000-4000-a000-00000000000a', 'auto-validé', 'valide', '00000000-0000-4000-a000-0000000000a1', 'partage')$$, 'A crée une publication déjà validée');
select essais.doit_echouer($$insert into public.commentaires (publication_id, contenu, visibilite) values ('20000000-0000-4000-a000-000000000001', 'en douce', 'interne')$$, 'A écrit un commentaire interne');
select essais.doit_echouer($$insert into public.commentaires (publication_id, contenu) values ('20000000-0000-4000-a000-000000000003', 'chez B')$$, 'A commente un post de B');
select essais.doit_echouer($$insert into public.medias (espace_id, chemin, depose_par) values ('10000000-0000-4000-a000-00000000000b', '10000000-0000-4000-a000-00000000000b/x.jpg', '00000000-0000-4000-a000-0000000000a1')$$, 'A dépose un média chez B');
select essais.doit_echouer($$insert into storage.objects (bucket_id, name) values ('medias', '10000000-0000-4000-a000-00000000000b/x.jpg')$$, 'A dépose un fichier dans le dossier de B');
select essais.doit_echouer($$insert into storage.objects (bucket_id, name) values ('livrables', '10000000-0000-4000-a000-00000000000a/partage/faux.pdf')$$, 'A dépose un livrable');
select essais.doit_echouer($$update public.personnes set role = 'proprietaire' where id = '00000000-0000-4000-a000-0000000000a1'$$, 'A se donne le rôle de Lili');
select essais.doit_echouer($$insert into public.membres (espace_id, personne_id) values ('10000000-0000-4000-a000-00000000000b', '00000000-0000-4000-a000-0000000000a1')$$, 'A s''ajoute à l''espace B');
select essais.doit_echouer($$select public.repondre_publication('20000000-0000-4000-a000-000000000003', 'valide')$$, 'A valide un post de B');
select essais.doit_echouer($$select public.repondre_publication('20000000-0000-4000-a000-000000000001', 'modifs-demandees', '')$$, 'A demande une modification sans dire laquelle');
update public.publications set statut = 'publie' where id = '20000000-0000-4000-a000-000000000001';   -- sans effet : aucune ligne modifiable
delete from public.publications where id = '20000000-0000-4000-a000-000000000001';                   -- sans effet
-- Écritures permises
insert into public.publications (espace_id, titre, statut, auteur_id, visibilite) values ('10000000-0000-4000-a000-00000000000a', 'Idée de A', 'idee', '00000000-0000-4000-a000-0000000000a1', 'partage');
insert into public.commentaires (publication_id, cible, x, y, contenu) values ('20000000-0000-4000-a000-000000000001', 'visuel', .4, .3, 'Plus de lumière ici');
select essais.doit_echouer($$update public.commentaires set publication_id = '20000000-0000-4000-a000-000000000002' where contenu = 'Plus de lumière ici'$$, 'A déplace son commentaire sur une idée interne');
select essais.doit_echouer($q$insert into storage.objects (bucket_id, name) values ('medias', '10000000-0000-4000-a000-00000000000a/30000000-0000-4000-a000-0000000000f1.svg')$q$, 'A dépose un SVG (qui peut contenir du code)');
select essais.doit_echouer($q$insert into storage.objects (bucket_id, name) values ('medias', '10000000-0000-4000-a000-00000000000a/page.html')$q$, 'A dépose une page web');
select essais.doit_echouer('truncate public.reglages', 'A vide une table');
update public.commentaires set contenu = 'Plus de lumière ici' , resolu = false where contenu = 'Plus de lumière ici';
insert into public.medias (id, espace_id, chemin, apercu_chemin, depose_par, nom_fichier) values ('30000000-0000-4000-a000-00000000000d', '10000000-0000-4000-a000-00000000000a', '10000000-0000-4000-a000-00000000000a/30000000-0000-4000-a000-00000000000d.jpg', '10000000-0000-4000-a000-00000000000a/30000000-0000-4000-a000-00000000000d-apercu.jpg', '00000000-0000-4000-a000-0000000000a1', 'depot.jpg');
insert into storage.objects (bucket_id, name) values ('medias', '10000000-0000-4000-a000-00000000000a/30000000-0000-4000-a000-00000000000d.jpg');
-- Audit du 22/11 : un dépôt ne peut viser que sa propre adresse, et rien ne se déplace après coup
select essais.doit_echouer($$insert into public.medias (espace_id, chemin, apercu_chemin, depose_par) values ('10000000-0000-4000-a000-00000000000a', '10000000-0000-4000-a000-00000000000a/30000000-0000-4000-a000-0000000000e1.jpg', '10000000-0000-4000-a000-00000000000a/m2.jpg', '00000000-0000-4000-a000-0000000000a1')$$, 'A déclare comme vignette le fichier interne m2 (pour en obtenir l''adresse)');
select essais.doit_echouer($$insert into public.medias (id, espace_id, chemin, depose_par) values ('30000000-0000-4000-a000-0000000000e2', '10000000-0000-4000-a000-00000000000a', '10000000-0000-4000-a000-00000000000a/autre-chose.jpg', '00000000-0000-4000-a000-0000000000a1')$$, 'A dépose à une adresse qui n''est pas la sienne');
select essais.doit_echouer($$update public.medias set espace_id = '10000000-0000-4000-a000-00000000000b' where id = '30000000-0000-4000-a000-00000000000d'$$, 'A déplace son média chez B');
select essais.doit_echouer($$update public.medias set apercu_chemin = '10000000-0000-4000-a000-00000000000a/m2.jpg' where id = '30000000-0000-4000-a000-00000000000d'$$, 'A fait pointer son média vers un fichier interne');
update public.medias set dossier = 'Shooting', etiquettes = array['noel'] where id = '30000000-0000-4000-a000-00000000000d';
select essais.verifier((select dossier from public.medias where id = '30000000-0000-4000-a000-00000000000d') = 'Shooting', 'A range son propre média');
insert into public.messages (espace_id, auteur_id, contenu) values ('10000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-0000000000a1', 'Bonjour Lili');
select essais.verifier(public.repondre_publication('20000000-0000-4000-a000-000000000001', 'valide') = 'valide', 'A valide sa publication');
-- Ordre des onglets de son menu : seulement le sien, seulement cela
select public.ranger_menu('10000000-0000-4000-a000-00000000000a', array['planning', 'messages', 'brief']);
select essais.verifier((select menu_client from public.espaces where id = '10000000-0000-4000-a000-00000000000a') = array['planning', 'messages', 'brief'], 'A range les onglets de son menu');
select essais.doit_echouer($$select public.ranger_menu('10000000-0000-4000-a000-00000000000b', array['brief'])$$, 'A range le menu de B');
select essais.doit_echouer($$select public.ranger_menu('10000000-0000-4000-a000-00000000000a', array['<script>'])$$, 'A glisse autre chose qu''un onglet dans son menu');
update public.espaces set nom = 'Piratée' where id = '10000000-0000-4000-a000-00000000000a';   -- sans effet : aucune ligne modifiable
select essais.verifier((select nom from public.espaces where id = '10000000-0000-4000-a000-00000000000a') = 'Marque A (essai)', 'A ne renomme pas son espace');
update public.espaces set couverture_facebook = false, couverture_path = 'x.jpg' where id = '10000000-0000-4000-a000-00000000000a';   -- sans effet non plus
select essais.verifier((select couverture_facebook and couverture_path is distinct from 'x.jpg' from public.espaces where id = '10000000-0000-4000-a000-00000000000a'), 'A ne change pas la couverture de son espace');
reset role;

select essais.verifier((select statut from public.publications where id = '20000000-0000-4000-a000-000000000001') = 'valide', 'la publication est validée (et pas publiée par A)');
select essais.verifier((select statut from public.propositions_legende where id = '70000000-0000-4000-a000-000000000001') = 'retenue', 'A n''a pas pu écarter une légende proposée par l''agent');
select essais.verifier((select mot from public.rapports_mois where id = '71000000-0000-4000-a000-000000000002') = 'Mot d''octobre', 'A n''a pu ni réécrire ni supprimer son rapport');
select essais.verifier((select valide_par from public.publications where id = '20000000-0000-4000-a000-000000000001') = '00000000-0000-4000-a000-0000000000a1', 'la validation est au nom de A');
select essais.verifier((select numero from public.commentaires where contenu = 'Plus de lumière ici') = 1, 'la bulle sur le visuel porte le numéro 1');
select essais.verifier((select auteur_id from public.commentaires where contenu = 'Plus de lumière ici') = '00000000-0000-4000-a000-0000000000a1', 'le commentaire est au nom de A');
select essais.verifier(exists (select 1 from public.notifications n join public.journal j on j.id = n.journal_id
  where n.personne_id = '00000000-0000-4000-a000-000000000001' and j.details ->> 'vers' = 'valide'), 'la validation de A prévient Lili');

select essais.verifier((select nom from public.espaces where id = '10000000-0000-4000-a000-00000000000a') = 'Marque A (essai)' and (select metier from public.espaces where id = '10000000-0000-4000-a000-00000000000a') = 'Fleuriste', 'A ne modifie pas la fiche de sa marque');

-- ---------- Client B : rien de A ----------
select essais.devenir('00000000-0000-4000-a000-0000000000b1', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.publications where espace_id = '10000000-0000-4000-a000-00000000000a') = 0, 'B ne voit aucun post de A, même partagé');
select essais.verifier((select count(*) from public.commentaires) = 0, 'B ne voit aucun commentaire de A');
select essais.verifier((select count(*) from public.medias where espace_id = '10000000-0000-4000-a000-00000000000a') = 0, 'B ne voit aucun média de A');
select essais.verifier((select count(*) from public.messages where espace_id = '10000000-0000-4000-a000-00000000000a') = 0 and (select count(*) from public.messages) = 1, 'B ne voit pas les messages de A, seulement les siens');
select essais.verifier((select count(*) from public.devis) = 1 and exists (select 1 from public.devis where objet = 'Devis B') and (select count(*) from public.devis_signatures) = 0, 'B ne voit que son devis, et aucune signature de A');
select essais.verifier((select count(*) from public.journal where espace_id = '10000000-0000-4000-a000-00000000000a') = 0, 'B ne voit pas le journal de A');
select essais.verifier((select count(*) from public.rapports_mois) = 1 and exists (select 1 from public.rapports_mois where id = '71000000-0000-4000-a000-000000000003'), 'B ne voit que son rapport, aucun de A');
select essais.verifier((select count(*) from public.personnes where email like 'a_@essai.invalid') = 0, 'B ne voit pas les personnes de A');
select essais.verifier((select count(*) from storage.objects where name like '10000000-0000-4000-a000-00000000000a/%') = 0, 'B ne lit aucun fichier de A');
reset role;

-- ---------- Double authentification vérifiée par la base ----------
select essais.devenir('00000000-0000-4000-a000-0000000000a2', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.espaces) = 0 and (select count(*) from public.publications) = 0, 'un client qui a activé son code ne voit rien sans l''avoir saisi');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a2', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.espaces) = 1, 'avec son code, il retrouve son espace');
select essais.verifier((select count(*) from public.securite_evenements) = 0 and (select count(*) from public.securite_alertes) = 0, 'un client ne lit pas le journal de sécurité');
select essais.doit_echouer('select public.vigie_controles()', 'un client lance les contrôles de la vigie');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000c1', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.publications) = 0 and (select count(*) from public.espaces) = 0, 'un invité sans son code ne voit rien');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
select essais.verifier(exists (select 1 from public.securite_evenements where type = 'piege') and exists (select 1 from public.securite_alertes where cle = 'essai'), 'Lili lit son journal de sécurité');
reset role;

-- ---------- Photographe invité chez A : seulement ce qu'on lui a partagé ----------
select essais.devenir('00000000-0000-4000-a000-0000000000c1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.publications) = 1, 'l''invité ne voit que la publication partagée avec lui');
select essais.verifier((select count(*) from public.messages) = 0, 'l''invité ne lit pas les messages du client');
select essais.verifier((select count(*) from public.briefs) = 0, 'l''invité ne lit pas le brief');
select essais.doit_echouer($$select public.ranger_menu('10000000-0000-4000-a000-00000000000a', array['brief'])$$, 'l''invité range le menu de la cliente');
select essais.verifier((select count(*) from public.medias) = 0, 'l''invité ne voit pas la médiathèque');
select essais.verifier((select count(*) from public.rendez_vous) = 0, 'l''invité ne voit pas l''agenda de Lili');
select essais.doit_echouer($q$insert into public.espaces (slug, nom) values ('essai-invite', 'Invité')$q$, 'un invité crée un espace');
select essais.verifier((select count(*) from public.personnes where email like 'a_@essai.invalid') = 0, 'l''invité ne voit ni le nom ni l''adresse des clients');
select essais.verifier(exists (select 1 from public.personnes where role = 'proprietaire'), 'l''invité voit Lili');
reset role;

-- ---------- Code de signature d'un devis : 5 essais au plus, comptés d'un seul geste ----------
insert into public.devis_codes (devis_id, personne_id, code_hash, email, expire_le)
  select id, '00000000-0000-4000-a000-0000000000a1', 'empreinte', 'a1@essai.invalid', now() + interval '10 minutes' from public.devis where objet = 'Devis B';
select essais.verifier((select array_agg(public.devis_prendre_essai((select id from public.devis where objet = 'Devis B'), '00000000-0000-4000-a000-0000000000a1')) from generate_series(1, 7))
  = array[1, 2, 3, 4, 5, null, null]::smallint[], 'le code accepte 5 essais, pas un de plus');

-- ---------- Rappels URSSAF et TVA : pour Lili seule, jamais pour un client ----------
-- Dates en 2030 et taux par défaut : le test ne dépend pas des vraies factures ni des réglages de la base en ligne.
select set_config('request.jwt.claims', '', true);
update public.reglages set valeur = '{}'::jsonb where cle = 'compta';
update public.factures set payee_le = '2030-11-10', total_ht = 1000, total_tva = 200 where objet = 'Octobre';
insert into public.veille (espace_id, lien, note) values (null, 'https://exemple.invalid/tendances', 'Lien général de Lili');
select essais.verifier(public.rappels_compta('2030-12-24') = 1, 'rappel URSSAF 7 jours avant la fin du mois');
select essais.verifier(public.rappels_compta('2030-12-24') = 0, 'le même rappel ne part pas deux fois');
select essais.verifier((select details ->> 'texte' from public.journal where details ->> 'cle' = 'urssaf-2030-12-31-j7') like '%1000,00 € encaissés, environ 258,00 €%', 'montant URSSAF du mois précédent');
-- 2030 : déclaration de TVA par trimestre (régime simplifié supprimé en 2027) ; CFE chaque 15 décembre
select essais.verifier(public.rappels_compta('2030-12-08') = 1, 'rappel de la CFE 7 jours avant');
select essais.verifier((select details ->> 'texte' from public.journal where details ->> 'cle' = 'cfe-2030-12-15-j7') like 'CFE 2030 avant le 15/12 : montant sur votre avis%', 'CFE sans montant noté');
select essais.verifier(public.rappels_compta('2031-01-08') = 1, 'rappel de la TVA du 4e trimestre 7 jours avant');
select essais.verifier((select details ->> 'texte' from public.journal where details ->> 'cle' = 'tva-2031-01-15-j7') like '%4e trimestre 2030 (CA3)%200,00 € à payer%', 'TVA du trimestre encaissée');
-- Régime simplifié (passage reporté pour l'essai) : acompte de décembre = 40 % de la TVA due l'année d'avant
insert into public.reglages (cle, valeur) values ('compta', '{"fiscal": {"passage_trimestriel": 2035, "cfe": 300, "tva_due": {"2029": 5000}}}'::jsonb) on conflict (cle) do update set valeur = excluded.valeur;
select essais.verifier(public.rappels_compta('2030-12-14') = 2, 'rappels de l''acompte et de la CFE la veille');
select essais.verifier((select details ->> 'texte' from public.journal where details ->> 'cle' = 'tva-2030-12-15-j1') like 'TVA : acompte de décembre%2000,00 € à payer', 'acompte de décembre à 40 %');
select essais.verifier((select details ->> 'texte' from public.journal where details ->> 'cle' = 'cfe-2030-12-15-j1') like '%300,00 € à payer', 'montant de la CFE noté');
insert into public.reglages (cle, valeur) values ('compta', '{"fiscal": {"passage_trimestriel": 2035, "tva_due": {"2030": 6000}, "montants": {"2031-12-acompte": 2500}}}'::jsonb) on conflict (cle) do update set valeur = excluded.valeur;
select essais.verifier((select array_agg(montant order by echeance) from public.echeances_fiscales((select valeur from public.reglages where cle = 'compta'), 2031) where cle like '%acompte') = array[3300.00, 2500]::numeric[], 'acompte de juillet à 55 %, montant noté pour décembre');
select essais.verifier((select count(*) from public.notifications n join public.journal j on j.id = n.journal_id where j.action = 'compta.rappel' and j.details ->> 'cle' like '%-2030-%') = 4, 'une notification par rappel, pour Lili seule');
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.journal where action = 'compta.rappel' and details ->> 'cle' like '%-2030-%') = 4, 'Lili lit ses rappels');
select essais.verifier(exists (select 1 from public.veille where espace_id is null), 'Lili lit ses actualités générales');
insert into public.veille (espace_id, lien, titre, resume) values (null, 'https://exemple.invalid/article', 'Titre lu sur la page', 'Résumé lu sur la page');
select essais.verifier((select titre from public.veille where lien = 'https://exemple.invalid/article') = 'Titre lu sur la page', 'Lili garde un lien avec son titre et son résumé');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.journal where action = 'compta.rappel') = 0, 'sans son code, Lili ne lit pas ses rappels');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.journal where action = 'compta.rappel') = 0, 'un client ne lit pas les rappels de Lili');
select essais.doit_echouer($q$select public.rappels_compta('2030-12-24')$q$, 'un client lance les rappels');
select essais.doit_echouer($q$select * from public.echeances_fiscales('{}'::jsonb, 2030)$q$, 'un client lit le calendrier fiscal (et la TVA de Lili)');
select essais.verifier(not exists (select 1 from public.veille where espace_id is null) and not exists (select 1 from public.veille where titre = 'Titre lu sur la page'), 'un client ne lit pas les actualités générales de Lili (ni leur titre)');
select essais.doit_echouer($q$insert into public.veille (espace_id, lien) values (null, 'https://x.invalid')$q$, 'un client ajoute une actualité générale');
reset role;
-- Rappel de fin de mois « factures à faire dans Tiime » : clientes actives au forfait sans facture du mois
select set_config('request.jwt.claims', '', true);
update public.espaces_prive set forfait_mensuel_ht = 500 where espace_id in (select id from public.espaces where statut = 'actif');
select essais.verifier(public.rappels_compta('2030-12-29') = 1, 'rappel « factures à faire dans Tiime » 2 jours avant la fin du mois');
select essais.verifier((select details ->> 'texte' from public.journal where details ->> 'cle' = 'facturer-2030-12-31-j2') like 'Factures de décembre à faire dans Tiime : %500,00 € HT%', 'clientes au forfait et montants');
insert into public.factures (espace_id, statut, periode, date_facture, total_ht) select id, 'emise', 'Décembre 2030', '2030-12-30', 500 from public.espaces where statut = 'actif';
select essais.verifier(public.rappels_compta('2030-12-31') = 0, 'pas de rappel quand toutes les factures du mois sont arrivées');

-- Cadrage des visuels : Lili le règle, le client le lit tel quel sans pouvoir le changer
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
update public.publication_medias set cadrage = '{"point": {"x": 0.3, "y": 0.4, "visage": true}, "formats": {"0.8": {"x": 0.1, "y": 0, "l": 0.6, "h": 1}}}'
  where publication_id = '60000000-0000-4000-a000-00000000000a';
select essais.verifier((select cadrage -> 'point' ->> 'x' from public.publication_medias where publication_id = '60000000-0000-4000-a000-00000000000a') = '0.3', 'Lili règle le cadrage d''un visuel');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select cadrage -> 'formats' -> '0.8' ->> 'l' from public.publication_medias where publication_id = '60000000-0000-4000-a000-00000000000a') = '0.6', 'le client lit le cadrage de son visuel');
update public.publication_medias set cadrage = '{}' where publication_id = '60000000-0000-4000-a000-00000000000a';
reset role;
select essais.verifier((select cadrage -> 'point' ->> 'x' from public.publication_medias where publication_id = '60000000-0000-4000-a000-00000000000a') = '0.3', 'un client ne change pas le cadrage');
select essais.devenir('00000000-0000-4000-a000-0000000000b1', 'aal2');
set local role authenticated;
select essais.verifier(not exists (select 1 from public.publication_medias where publication_id = '60000000-0000-4000-a000-00000000000a'), 'B ne lit pas le cadrage d''un visuel de A');
reset role;

-- Stickers interactifs (quiz, lien…) : rappel « à publier depuis le téléphone » pour Lili seule, jamais pour la cliente
select set_config('request.jwt.claims', '', true);
insert into public.publications (id, espace_id, titre, statut, format, date_prevue) values
  ('20000000-0000-4000-a000-0000000000f1', '10000000-0000-4000-a000-00000000000a', 'Story au quiz (essai)', 'valide', 'story', now() + interval '5 minutes');
insert into public.publication_medias (publication_id, media_id, cadrage) values ('20000000-0000-4000-a000-0000000000f1', '30000000-0000-4000-a000-000000000001',
  '{"habillage": {"calques": [{"t": "texte", "texte": "Bonjour"}, {"t": "interactif", "genre": "quiz", "question": "En quelle année ?"}]}}');
select essais.verifier(public.rappels_publications() >= 1, 'rappel pour une story avec un quiz qui part dans 5 minutes');
select essais.verifier(public.rappels_publications() = 0, 'le même rappel ne part pas deux fois');
insert into public.publications (id, espace_id, titre, statut, format, date_prevue) values
  ('20000000-0000-4000-a000-0000000000f2', '10000000-0000-4000-a000-00000000000a', 'Réel au sondage (essai)', 'valide', 'reel', now() + interval '5 minutes');
insert into public.publication_medias (publication_id, media_id, cadrage) values ('20000000-0000-4000-a000-0000000000f2', '30000000-0000-4000-a000-000000000001',
  '{"habillage": {"calques": [{"t": "interactif", "genre": "mention", "texte": "@partenaire"}, {"t": "interactif", "genre": "sondage", "options": "Oui\nNon"}]}}');
select essais.verifier(public.rappels_publications() = 0, 'pas de rappel pour ce que Meta publie (mention, sondage d''un réel)');
select essais.verifier((select details ->> 'texte' from public.journal where action = 'publication.a_publier' and objet_id = '20000000-0000-4000-a000-0000000000f1') like '%quiz à ajouter dans Instagram%', 'le rappel nomme le sticker à ajouter');
select essais.verifier((select count(*) from public.notifications n join public.journal j on j.id = n.journal_id where j.action = 'publication.a_publier' and j.objet_id = '20000000-0000-4000-a000-0000000000f1')
  = (select count(*) from public.personnes where role = 'proprietaire'), 'une notification par propriétaire, aucune pour la cliente');
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
select essais.verifier(exists (select 1 from public.journal where action = 'publication.a_publier' and objet_id = '20000000-0000-4000-a000-0000000000f1'), 'Lili lit le rappel');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier(not exists (select 1 from public.journal where action = 'publication.a_publier'), 'la cliente ne lit pas le rappel de Lili');
select essais.doit_echouer('select public.rappels_publications()', 'une cliente lance les rappels de publication');
reset role;

-- Agent des réponses : commentaires et messages privés des clientes, à Lili seule ; rien ne part sans la fonction
insert into public.echanges (id, espace_id, compte_id, reseau, type, meta_id, auteur_nom, texte, reponse, statut) values
  ('71000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-00000000000a', '50000000-0000-4000-a000-0000000000a1', 'instagram', 'commentaire', 'c-1', 'une_abonnee', 'Vous ouvrez dimanche ?', 'Bonjour ! [à compléter : horaires]', 'proposee'),
  ('71000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-00000000000a', '50000000-0000-4000-a000-0000000000a1', 'instagram', 'message', 'm-1', 'un_client', 'Message privé', 'Merci pour votre message', 'proposee');
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.echanges) = 0, 'Lili sans code ne lit pas les commentaires et messages relevés');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.echanges where id in ('71000000-0000-4000-a000-000000000001', '71000000-0000-4000-a000-000000000002')) = 2, 'Lili lit les commentaires et messages relevés');
update public.echanges set reponse = 'Bonjour, oui de 10 h à 13 h !', reponse_agent = false where id = '71000000-0000-4000-a000-000000000001';
select essais.verifier((select reponse from public.echanges where id = '71000000-0000-4000-a000-000000000001') = 'Bonjour, oui de 10 h à 13 h !', 'Lili corrige la réponse proposée');
update public.echanges set statut = 'ignoree' where id = '71000000-0000-4000-a000-000000000002';
select essais.verifier((select statut from public.echanges where id = '71000000-0000-4000-a000-000000000002') = 'ignoree', 'Lili ignore un message');
select essais.doit_echouer($q$update public.echanges set statut = 'envoyee' where id = '71000000-0000-4000-a000-000000000001'$q$, 'le navigateur marque une réponse comme envoyée');
select essais.doit_echouer($q$update public.echanges set texte = 'réécrit' where id = '71000000-0000-4000-a000-000000000001'$q$, 'le navigateur réécrit le commentaire reçu');
select essais.doit_echouer($q$insert into public.echanges (espace_id, reseau, type, meta_id) values ('10000000-0000-4000-a000-00000000000a', 'instagram', 'commentaire', 'faux')$q$, 'le navigateur invente un commentaire');
select essais.doit_echouer($q$delete from public.echanges where id = '71000000-0000-4000-a000-000000000001'$q$, 'le navigateur efface un échange');
reset role;
update public.echanges set statut = 'envoyee', envoyee_le = now() where id = '71000000-0000-4000-a000-000000000001';
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
select essais.doit_echouer($q$update public.echanges set statut = 'proposee' where id = '71000000-0000-4000-a000-000000000001'$q$, 'le navigateur fait revenir une réponse envoyée');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.echanges) = 0, 'une cliente ne lit pas les commentaires et messages relevés, même les siens');
update public.echanges set reponse = 'réécrite par la cliente';
reset role;
select essais.verifier(not exists (select 1 from public.echanges where reponse = 'réécrite par la cliente'), 'une cliente touche aux échanges');

-- Laboratoire : les montages et retouches préparés avec l'agent, à Lili seule (avec son code)
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.labo_projets) = 0, 'Lili sans code ne lit aucun projet du Laboratoire');
select essais.doit_echouer($q$insert into public.labo_projets (espace_id, consigne) values ('10000000-0000-4000-a000-00000000000a', 'sans code')$q$, 'Lili sans code crée un projet du Laboratoire');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
insert into public.labo_projets (id, espace_id, type, consigne, media_ids) values ('72000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-00000000000a', 'reel', 'Un réel de 15 secondes', array['30000000-0000-4000-a000-000000000001'::uuid]);
select essais.verifier((select count(*) from public.labo_projets where id = '72000000-0000-4000-a000-000000000001') = 1, 'Lili crée et lit un projet du Laboratoire');
update public.labo_projets set recette = '{"plans": []}', titre = 'Essai' where id = '72000000-0000-4000-a000-000000000001';
select essais.verifier((select titre from public.labo_projets where id = '72000000-0000-4000-a000-000000000001') = 'Essai', 'Lili corrige le montage proposé');
select essais.doit_echouer($q$insert into public.labo_projets (espace_id, type) values ('10000000-0000-4000-a000-00000000000a', 'film')$q$, 'un type de projet inconnu est accepté');
select essais.doit_echouer($q$insert into public.agents_passages (agent, resume) values ('laboratoire', 'faux passage')$q$, 'le navigateur invente un passage du Laboratoire');
insert into public.labo_projets (id, espace_id, type, consigne, options, recette) values ('72000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-00000000000a', 'campagne', 'Faire connaître le camp', '{"stories": 2, "posts": 2}', '{"semaines": [{"debut": "2026-12-07", "theme": "Les coulisses"}]}');
select essais.verifier((select count(*) from public.labo_projets where id = '72000000-0000-4000-a000-000000000002') = 1, 'Lili prépare une campagne de semaines au Laboratoire');
select essais.doit_echouer($q$insert into public.agents_passages (agent, resume, details) values ('semaine', 'faux passage', '{"cout": 0}')$q$, 'le navigateur invente un passage des semaines programmées');
reset role;
insert into public.agents_passages (agent, resume, details) values ('laboratoire', 'Montage préparé', '{"cout": 0.12}');
insert into public.agents_passages (agent, resume, details) values ('semaine', 'Semaine préparée', '{"cout": 0.3}');
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.labo_projets) = 0, 'une cliente ne lit pas les projets du Laboratoire, même ceux de son espace');
select essais.doit_echouer($q$insert into public.labo_projets (espace_id, consigne) values ('10000000-0000-4000-a000-00000000000a', 'par la cliente')$q$, 'une cliente crée un projet du Laboratoire');
update public.labo_projets set titre = 'réécrit par la cliente';
delete from public.labo_projets;
reset role;
select essais.verifier((select titre from public.labo_projets where id = '72000000-0000-4000-a000-000000000001') = 'Essai', 'une cliente modifie ou efface un projet du Laboratoire');
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
delete from public.labo_projets where id in ('72000000-0000-4000-a000-000000000001', '72000000-0000-4000-a000-000000000002');
select essais.verifier((select count(*) from public.labo_projets where id = '72000000-0000-4000-a000-000000000001') = 0, 'Lili efface un projet du Laboratoire');
reset role;

-- Studio vidéo Reels (10/12/2026) : Lili lit ses projets ; seules les fonctions serveur écrivent statuts et coûts
reset role;
insert into public.video_projets (id, espace_id, titre, brief) values ('73000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-00000000000a', 'Reel d''essai', '{"sujet": "Noël"}');
insert into public.video_plans (id, projet_id, ordre, prompt, statut, cout) values ('73000000-0000-4000-a000-000000000002', '73000000-0000-4000-a000-000000000001', 1, 'A cozy shop', 'fini', 0.3);
insert into public.video_depenses (projet_id, plan_id, fournisseur, modele, quoi, cout) values ('73000000-0000-4000-a000-000000000001', '73000000-0000-4000-a000-000000000002', 'fal', 'minimax-h3', 'clip', 0.3);
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.video_projets) = 0 and (select count(*) from public.video_plans) = 0, 'Lili sans code lit un projet du studio vidéo');
select essais.doit_echouer($q$insert into public.video_modeles (espace_id, modele) values ('10000000-0000-4000-a000-00000000000a', '{}')$q$, 'Lili sans code crée un modèle de montage');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.video_projets where id = '73000000-0000-4000-a000-000000000001') = 1 and (select count(*) from public.video_plans where projet_id = '73000000-0000-4000-a000-000000000001') = 1 and (select count(*) from public.video_depenses where projet_id = '73000000-0000-4000-a000-000000000001') = 1, 'Lili lit son projet vidéo, ses plans et ses dépenses');
select essais.doit_echouer($q$insert into public.video_projets (espace_id, titre) values ('10000000-0000-4000-a000-00000000000a', 'par la page')$q$, 'la page crée un projet vidéo sans passer par la fonction');
select essais.doit_echouer($q$update public.video_plans set cout = 0 where id = '73000000-0000-4000-a000-000000000002'$q$, 'la page réécrit le coût d''un plan');
select essais.doit_echouer($q$insert into public.video_depenses (fournisseur, quoi, cout) values ('fal', 'clip', -5)$q$, 'la page invente une dépense vidéo');
select essais.doit_echouer($q$delete from public.video_depenses$q$, 'la page efface les dépenses vidéo');
select essais.doit_echouer($q$insert into public.agents_passages (agent, resume) values ('video', 'faux passage')$q$, 'la page invente un passage du studio vidéo');
insert into public.video_modeles (espace_id, modele) values ('10000000-0000-4000-a000-00000000000a', '{"couleur": "#A9553A"}');
update public.video_modeles set modele = '{"couleur": "#1E1A17"}' where espace_id = '10000000-0000-4000-a000-00000000000a';
select essais.verifier((select modele ->> 'couleur' from public.video_modeles where espace_id = '10000000-0000-4000-a000-00000000000a') = '#1E1A17', 'Lili crée et corrige le modèle de montage de la marque');
reset role;
select essais.verifier((select cout from public.video_plans where id = '73000000-0000-4000-a000-000000000002') = 0.3, 'le coût d''un plan est resté celui noté par la fonction');
insert into public.agents_passages (agent, resume, details) values ('video', 'Reel monté', '{"cout": 0.2}');
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.video_projets) = 0 and (select count(*) from public.video_plans) = 0 and (select count(*) from public.video_rendus) = 0 and (select count(*) from public.video_depenses) = 0 and (select count(*) from public.video_modeles) = 0, 'une cliente voit les Reels IA préparés pour sa marque');
select essais.doit_echouer($q$insert into public.video_modeles (espace_id, modele) values ('10000000-0000-4000-a000-00000000000c', '{}')$q$, 'une cliente crée un modèle de montage');
update public.video_modeles set modele = '{}';
reset role;
select essais.verifier((select modele ->> 'couleur' from public.video_modeles where espace_id = '10000000-0000-4000-a000-00000000000a') = '#1E1A17', 'une cliente modifie le modèle de montage de sa marque');
select essais.devenir('00000000-0000-4000-a000-0000000000c1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.video_projets) = 0 and (select count(*) from public.video_modeles) = 0, 'un invité voit les Reels IA');
reset role;

-- Notion (09/12/2026) : Lili voit l'état et coupe la synchronisation, jamais la clé ; une cliente ne voit rien
reset role;
insert into public.notion_liaison (cle, espace_notion) values ('ntn_secret_essai', 'Espace essai')
  on conflict (id) do update set cle = excluded.cle;
insert into public.notion_bases (id, titre, genre, espace_id) values ('base-essai', 'CALENDRIER', 'calendrier', '10000000-0000-4000-a000-00000000000a');
insert into public.notion_pages (page_id, base_id, cible) values ('page-essai', 'base-essai', 'publication');
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
select essais.verifier((select espace_notion from public.notion_liaison) is not null, 'Lili voit la liaison Notion');
select essais.doit_echouer('select cle from public.notion_liaison', 'le navigateur de Lili lit la clé Notion');
update public.notion_liaison set actif = true;
select essais.verifier((select actif from public.notion_liaison), 'Lili allume la synchronisation Notion');
update public.notion_liaison set actif = false;
select essais.verifier(not (select actif from public.notion_liaison), 'Lili coupe la synchronisation Notion');
update public.notion_liaison set vers_notion = true;
select essais.verifier((select vers_notion and vers_notion_depuis is not null from public.notion_liaison), 'Lili allume le renvoi du studio vers Notion');
update public.notion_liaison set vers_notion = false;
select essais.doit_echouer($q$update public.notion_liaison set vers_notion_depuis = now()$q$, 'le navigateur change la date d''allumage du renvoi vers Notion');
select essais.doit_echouer($q$update public.notion_liaison set cle = 'autre'$q$, 'le navigateur change la clé Notion');
update public.notion_bases set espace_id = '10000000-0000-4000-a000-00000000000b' where id = 'base-essai';
select essais.verifier((select espace_id from public.notion_bases where id = 'base-essai') = '10000000-0000-4000-a000-00000000000b', 'Lili rattache une base Notion à une cliente');
select essais.doit_echouer($q$update public.notion_bases set genre = 'factures' where id = 'base-essai'$q$, 'le navigateur change le genre d''une base Notion');
select essais.verifier((select count(*) from public.notion_pages) >= 1, 'Lili lit la correspondance des pages Notion');
select essais.doit_echouer($q$insert into public.notion_pages (page_id, cible) values ('fausse', 'tache')$q$, 'le navigateur invente une correspondance Notion');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.notion_liaison) = 0 and (select count(*) from public.notion_bases) = 0, 'Lili sans son code ne voit pas la liaison Notion');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.notion_liaison) = 0 and (select count(*) from public.notion_bases) = 0 and (select count(*) from public.notion_pages) = 0, 'une cliente ne voit rien de Notion');
update public.notion_liaison set actif = true;
reset role;
select essais.verifier(not (select actif from public.notion_liaison), 'une cliente allume la synchronisation Notion');
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
update public.notion_liaison set vers_notion = true;
reset role;
select essais.verifier(not (select vers_notion from public.notion_liaison), 'une cliente allume le renvoi vers Notion');
-- Renvoi instantané : une publication enregistrée par Lili part en file si le renvoi est allumé ; la file reste fermée au navigateur
update public.notion_liaison set vers_notion = true, actif = true;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
update public.publications set titre = titre where espace_id = '10000000-0000-4000-a000-00000000000a';
select essais.doit_echouer('select * from public.notion_a_pousser', 'le navigateur lit la file des envois vers Notion');
reset role;
select essais.verifier((select count(*) from public.notion_a_pousser) >= 1, 'une publication modifiée par Lili part en file vers Notion');
update public.notion_liaison set vers_notion = false, actif = false;
delete from public.notion_a_pousser;

-- ---------- Statistiques ouvertes à une cliente (interrupteur de Lili, 09/12/2026) ----------
-- Un compte Instagram pour B, avec ses chiffres ; A et B fermés au départ
reset role;
insert into public.meta_comptes (id, liaison_id, reseau, meta_id, nom, jeton_page, espace_id) values ('50000000-0000-4000-a000-0000000000b1', '50000000-0000-4000-a000-000000000001', 'instagram', '1790', 'compte_b', 'jeton-page-b', '10000000-0000-4000-a000-00000000000b');
insert into public.stats_jours (compte_id, jour, valeurs) values ('50000000-0000-4000-a000-0000000000b1', current_date, '{"abonnes": 50}');
insert into public.stats_medias (media_id, compte_id, espace_id, reseau, genre, valeurs) values ('m-essai-b', '50000000-0000-4000-a000-0000000000b1', '10000000-0000-4000-a000-00000000000b', 'instagram', 'post', '{"reach": 10}');
insert into public.stats_audience (compte_id, valeurs) values ('50000000-0000-4000-a000-0000000000b1', '{"pays": {"FR": 40}}');
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.stats_jours) = 0 and (select count(*) from public.mes_comptes_stats()) = 0, 'interrupteur éteint : A ne voit aucune statistique');
update public.espaces set stats_cliente = true where id = '10000000-0000-4000-a000-00000000000a';   -- sans effet : aucune ligne modifiable
reset role;
select essais.verifier(not (select stats_cliente from public.espaces where id = '10000000-0000-4000-a000-00000000000a'), 'A ouvre elle-même ses statistiques');
-- Lili (avec son code) ouvre les statistiques de A seulement
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
update public.espaces set stats_cliente = true where id = '10000000-0000-4000-a000-00000000000a';
select essais.verifier((select stats_cliente from public.espaces where id = '10000000-0000-4000-a000-00000000000a'), 'Lili ouvre les statistiques de A');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.stats_jours) = 1 and exists (select 1 from public.stats_jours where compte_id = '50000000-0000-4000-a000-0000000000a1'), 'A lit les chiffres par jour de son compte, et seulement les siens');
select essais.verifier((select count(*) from public.stats_medias) = 1 and exists (select 1 from public.stats_medias where media_id = 'm-essai-1'), 'A lit ses publications, aucune de B');
select essais.verifier((select count(*) from public.stats_audience) = 1 and exists (select 1 from public.stats_audience where compte_id = '50000000-0000-4000-a000-0000000000a1'), 'A lit son public, pas celui de B');
select essais.verifier((select count(*) from public.mes_comptes_stats()) = 1 and (select nom from public.mes_comptes_stats()) = 'compte_a', 'A voit le nom de son compte, pas celui de B');
select essais.verifier((select count(*) from public.meta_comptes) = 0, 'A ne lit toujours pas les comptes Meta (ni jetons ni erreurs)');
select essais.verifier((select count(*) from public.stats_concurrents) = 0, 'A ne voit pas les concurrents suivis par Lili');
select essais.doit_echouer($$insert into public.stats_medias (media_id, compte_id, reseau, genre) values ('faux-a', '50000000-0000-4000-a000-0000000000a1', 'instagram', 'post')$$, 'A invente une publication dans ses statistiques');
select essais.doit_echouer($$update public.stats_jours set valeurs = '{"abonnes": 99999}'$$, 'A modifie un chiffre de ses statistiques');
select essais.doit_echouer('delete from public.stats_medias', 'A efface une publication de ses statistiques');
reset role;
select essais.verifier((select (valeurs ->> 'abonnes')::int from public.stats_jours where compte_id = '50000000-0000-4000-a000-0000000000a1' and jour = current_date) = 1200 and exists (select 1 from public.stats_medias where media_id = 'm-essai-1'), 'A n''a modifié ni effacé aucun chiffre');
-- La seconde personne de A (code activé) ne voit rien sans son code ; B (fermée) ne voit rien ; le photographe non plus
select essais.devenir('00000000-0000-4000-a000-0000000000a2', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.stats_jours) = 0 and (select count(*) from public.mes_comptes_stats()) = 0, 'un client qui a activé son code ne voit pas les statistiques sans l''avoir saisi');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000b1', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.stats_jours) = 0 and (select count(*) from public.stats_medias) = 0 and (select count(*) from public.stats_audience) = 0 and (select count(*) from public.mes_comptes_stats()) = 0, 'B (interrupteur éteint) ne voit ni ses statistiques ni celles de A');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000c1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.stats_jours) = 0 and (select count(*) from public.stats_medias) = 0 and (select count(*) from public.mes_comptes_stats()) = 0, 'le photographe invité chez A ne voit pas les statistiques de A');
reset role;
-- Lili referme : A ne voit plus rien
update public.espaces set stats_cliente = false where id = '10000000-0000-4000-a000-00000000000a';
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.stats_jours) = 0 and (select count(*) from public.stats_medias) = 0 and (select count(*) from public.mes_comptes_stats()) = 0, 'interrupteur refermé : A ne voit plus rien');
reset role;

-- WhatsApp de Lili (10/12/2026) : contacts et messages à Lili seule, avec son code ; rien n'est écrit ni envoyé par le navigateur
insert into public.whatsapp_liaison (waba_id, numero_id, numero, jeton) values ('waba-essai', 'num-essai', '+33 6 00 00 00 00', 'jeton-secret');
insert into public.whatsapp_contacts (wa_id, nom, espace_id, non_lus) values ('33600000001', 'Une cliente', '10000000-0000-4000-a000-00000000000a', 2);
insert into public.whatsapp_messages (wa_message_id, wa_id, sens, origine, texte) values ('wamid.essai1', '33600000001', 'recu', 'contact', 'Bonjour Lili');
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.whatsapp_messages) = 0 and (select count(*) from public.whatsapp_contacts) = 0, 'Lili sans code ne lit pas ses messages WhatsApp');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
select essais.verifier((select texte from public.whatsapp_messages where wa_message_id = 'wamid.essai1') = 'Bonjour Lili', 'Lili lit ses messages WhatsApp');
select essais.verifier((select numero from public.whatsapp_liaison) = '+33 6 00 00 00 00', 'Lili voit le numéro relié');
select essais.doit_echouer('select jeton from public.whatsapp_liaison', 'le navigateur lit le jeton WhatsApp');
update public.whatsapp_contacts set non_lus = 0, alias = 'Cliente A' where wa_id = '33600000001';
select essais.verifier((select non_lus from public.whatsapp_contacts where wa_id = '33600000001') = 0, 'Lili marque une conversation comme lue');
select essais.doit_echouer($q$update public.whatsapp_contacts set dernier_texte = 'faux' where wa_id = '33600000001'$q$, 'le navigateur réécrit le dernier message d''un contact');
select essais.doit_echouer($q$insert into public.whatsapp_messages (wa_message_id, wa_id, sens, origine, texte) values ('wamid.faux', '33600000001', 'envoye', 'studio', 'inventé')$q$, 'le navigateur invente un message WhatsApp');
select essais.doit_echouer($q$update public.whatsapp_messages set statut = 'lu'$q$, 'le navigateur change l''état d''un message WhatsApp');
select essais.doit_echouer('delete from public.whatsapp_messages', 'le navigateur efface un message WhatsApp');
select essais.doit_echouer($q$insert into public.whatsapp_contacts (wa_id) values ('33699999999')$q$, 'le navigateur invente un contact WhatsApp');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.whatsapp_messages) = 0 and (select count(*) from public.whatsapp_contacts) = 0 and (select count(*) from public.whatsapp_liaison) = 0, 'une cliente ne lit pas le WhatsApp de Lili, même rattaché à son espace');
update public.whatsapp_contacts set alias = 'réécrit par la cliente';
reset role;
select essais.verifier(not exists (select 1 from public.whatsapp_contacts where alias = 'réécrit par la cliente'), 'une cliente touche aux contacts WhatsApp');
select essais.devenir('00000000-0000-4000-a000-0000000000c1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.whatsapp_messages) = 0, 'le photographe invité ne lit pas le WhatsApp de Lili');
reset role;
-- ---------- Agenda personnel de Lili (10/12/2026) : Lili voit et règle ses agendas, jamais leur lien ----------
reset role;
insert into public.agendas_externes (id, nom, lien) values ('20000000-0000-4000-a000-0000000000e1', 'Perso', 'https://p01-caldav.icloud.com/published/2/secret-essai');
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
select essais.verifier((select nom from public.agendas_externes where id = '20000000-0000-4000-a000-0000000000e1') = 'Perso', 'Lili voit ses agendas reliés');
select essais.doit_echouer('select lien from public.agendas_externes', 'le navigateur de Lili lit le lien secret de son agenda');
select essais.doit_echouer($q$insert into public.agendas_externes (nom, lien) values ('X', 'https://exemple.fr/a.ics')$q$, 'le navigateur relie un agenda sans passer par la fonction');
select essais.doit_echouer($q$update public.agendas_externes set lien = 'https://exemple.fr/a.ics'$q$, 'le navigateur change le lien d''un agenda');
update public.agendas_externes set nom = 'Personnel', couleur = '#A9553A', actif = false where id = '20000000-0000-4000-a000-0000000000e1';
select essais.verifier((select nom = 'Personnel' and not actif from public.agendas_externes where id = '20000000-0000-4000-a000-0000000000e1'), 'Lili renomme et masque un agenda');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.agendas_externes) = 0, 'Lili sans son code ne voit pas ses agendas');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.agendas_externes) = 0, 'une cliente ne voit pas l''agenda personnel de Lili');
delete from public.agendas_externes;
reset role;
select essais.verifier((select count(*) from public.agendas_externes where id = '20000000-0000-4000-a000-0000000000e1') = 1, 'une cliente ne retire pas un agenda de Lili');
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
delete from public.agendas_externes where id = '20000000-0000-4000-a000-0000000000e1';
reset role;
select essais.verifier((select count(*) from public.agendas_externes where id = '20000000-0000-4000-a000-0000000000e1') = 0, 'Lili retire un agenda relié');

-- ---------- Liens utiles d'une cliente (10/12/2026) : Lili seule, jamais la cliente ni l'invité ----------
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
insert into public.liens_utiles (id, espace_id, titre, adresse, note) values ('20000000-0000-4000-a000-0000000000f1', '10000000-0000-4000-a000-00000000000a', 'Billetterie', 'https://exemple.fr/billets', 'Ouverte jusqu''au 20');
select essais.verifier(exists (select 1 from public.liens_utiles where titre = 'Billetterie'), 'Lili range un lien utile chez une cliente');
update public.liens_utiles set note = 'Ouverte jusqu''au 22' where id = '20000000-0000-4000-a000-0000000000f1';
select essais.verifier((select note from public.liens_utiles where id = '20000000-0000-4000-a000-0000000000f1') = 'Ouverte jusqu''au 22', 'Lili modifie un lien utile');
select essais.doit_echouer($q$insert into public.liens_utiles (espace_id, titre, adresse) values ('10000000-0000-4000-a000-00000000000a', 'Script', 'javascript:alert(1)')$q$, 'un lien utile qui n''est pas une adresse web');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.liens_utiles) = 0, 'Lili sans son code ne voit pas les liens utiles');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.liens_utiles) = 0, 'une cliente ne voit pas les liens utiles de son propre espace');
select essais.doit_echouer($q$insert into public.liens_utiles (espace_id, titre, adresse) values ('10000000-0000-4000-a000-00000000000a', 'Imposé', 'https://exemple.fr')$q$, 'une cliente ajoute un lien utile');
delete from public.liens_utiles;
reset role;
select essais.verifier((select count(*) from public.liens_utiles where id = '20000000-0000-4000-a000-0000000000f1') = 1, 'une cliente ne retire pas un lien utile');
select essais.devenir('00000000-0000-4000-a000-0000000000c1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.liens_utiles) = 0, 'l''invité ne voit pas les liens utiles');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
delete from public.liens_utiles where id = '20000000-0000-4000-a000-0000000000f1';
reset role;
select essais.verifier((select count(*) from public.liens_utiles where id = '20000000-0000-4000-a000-0000000000f1') = 0, 'Lili retire un lien utile');

-- ---------- Kanban par actualité et demandes « Attendu » de la cliente (20261228100000) ----------
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
insert into public.operations (id, espace_id, libelle, visibilite) values
  ('61000000-0000-4000-a000-0000000000a1', '10000000-0000-4000-a000-00000000000a', 'Interne A', 'interne'),
  ('61000000-0000-4000-a000-0000000000b1', '10000000-0000-4000-a000-00000000000b', 'Actualité B', 'partage');
select essais.doit_echouer($q$update public.publications set operation_id = '61000000-0000-4000-a000-0000000000b1' where id = '20000000-0000-4000-a000-000000000001'$q$, 'Lili rattache une publication de A à une actualité de B');
update public.publications set operation_id = '61000000-0000-4000-a000-0000000000a1' where id = '20000000-0000-4000-a000-000000000002';
select essais.verifier((select operation_id from public.publications where id = '20000000-0000-4000-a000-000000000002') = '61000000-0000-4000-a000-0000000000a1', 'Lili rattache une publication à une actualité de son espace');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
insert into public.operations (id, espace_id, libelle, visibilite, cree_par) values ('61000000-0000-4000-a000-0000000000a2', '10000000-0000-4000-a000-00000000000a', 'Soirée de la cliente', 'partage', '00000000-0000-4000-a000-0000000000a1');
select essais.verifier(exists (select 1 from public.operations where id = '61000000-0000-4000-a000-0000000000a2'), 'A crée une actualité de son espace');
update public.operations set libelle = 'Soirée de la cliente (modifiée)' where id = '61000000-0000-4000-a000-0000000000a2';
select essais.verifier((select libelle from public.operations where id = '61000000-0000-4000-a000-0000000000a2') = 'Soirée de la cliente (modifiée)', 'A modifie son actualité');
select essais.doit_echouer($q$insert into public.operations (espace_id, libelle, visibilite, cree_par) values ('10000000-0000-4000-a000-00000000000b', 'Chez B', 'partage', '00000000-0000-4000-a000-0000000000a1')$q$, 'A crée une actualité chez B');
select essais.doit_echouer($q$insert into public.operations (espace_id, libelle, visibilite, cree_par) values ('10000000-0000-4000-a000-00000000000a', 'Cachée', 'interne', '00000000-0000-4000-a000-0000000000a1')$q$, 'A crée une actualité interne');
select essais.doit_echouer($q$insert into public.operations (espace_id, libelle, visibilite, cree_par) values ('10000000-0000-4000-a000-00000000000a', 'Au nom de Lili', 'partage', '00000000-0000-4000-a000-000000000001')$q$, 'A crée une actualité au nom de Lili');
update public.operations set libelle = 'Piraté' where id = '61000000-0000-4000-a000-00000000000a';
delete from public.operations where id = '61000000-0000-4000-a000-0000000000a2';
insert into public.publications (id, espace_id, titre, statut, visibilite, auteur_id, format, etiquettes, operation_id) values
  ('20000000-0000-4000-a000-0000000000e1', '10000000-0000-4000-a000-00000000000a', 'Attendu : story soirée', 'idee', 'partage', '00000000-0000-4000-a000-0000000000a1', 'story', array['attendu'], '61000000-0000-4000-a000-0000000000a2');
select essais.verifier(exists (select 1 from public.publications where id = '20000000-0000-4000-a000-0000000000e1' and operation_id = '61000000-0000-4000-a000-0000000000a2'), 'A demande une publication rattachée à son actualité');
select essais.doit_echouer($q$insert into public.publications (espace_id, titre, statut, visibilite, auteur_id, operation_id) values ('10000000-0000-4000-a000-00000000000a', 'Vers interne', 'idee', 'partage', '00000000-0000-4000-a000-0000000000a1', '61000000-0000-4000-a000-0000000000a1')$q$, 'A rattache sa demande à une actualité interne');
select essais.doit_echouer($q$insert into public.publications (espace_id, titre, statut, visibilite, auteur_id, operation_id) values ('10000000-0000-4000-a000-00000000000a', 'Vers B', 'idee', 'partage', '00000000-0000-4000-a000-0000000000a1', '61000000-0000-4000-a000-0000000000b1')$q$, 'A rattache sa demande à une actualité de B');
update public.publications set operation_id = '61000000-0000-4000-a000-00000000000a', format = 'reel' where id = '20000000-0000-4000-a000-0000000000e1';
select essais.verifier((select operation_id from public.publications where id = '20000000-0000-4000-a000-0000000000e1') = '61000000-0000-4000-a000-00000000000a', 'A change l''actualité de sa demande');
select essais.doit_echouer($q$update public.publications set statut = 'programme' where id = '20000000-0000-4000-a000-0000000000e1'$q$, 'A fait avancer sa demande');
update public.publications set operation_id = '61000000-0000-4000-a000-0000000000a2' where id = '20000000-0000-4000-a000-000000000001';
reset role;
select essais.verifier((select libelle from public.operations where id = '61000000-0000-4000-a000-00000000000a') = 'Noël d''essai', 'A ne modifie pas une actualité créée par Lili');
select essais.verifier(exists (select 1 from public.operations where id = '61000000-0000-4000-a000-0000000000a2'), 'A ne supprime pas une actualité');
select essais.verifier((select operation_id from public.publications where id = '20000000-0000-4000-a000-000000000001') is distinct from '61000000-0000-4000-a000-0000000000a2', 'A ne range pas une publication de Lili');
select essais.devenir('00000000-0000-4000-a000-0000000000b1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.operations where espace_id = '10000000-0000-4000-a000-00000000000a') = 0, 'B ne voit pas les actualités de A');
update public.publications set titre = 'Piraté' where id = '20000000-0000-4000-a000-0000000000e1';
reset role;
select essais.verifier((select titre from public.publications where id = '20000000-0000-4000-a000-0000000000e1') = 'Attendu : story soirée', 'B ne modifie pas la demande de A');

-- « Attendu » : consignes de la cliente sur une actualité (actualite_notes)
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
insert into public.actualite_notes (id, operation_id, contenu) values ('62000000-0000-4000-a000-0000000000a1', '61000000-0000-4000-a000-00000000000a', 'FACEBOOK : événement le 28/12');
select essais.verifier(exists (select 1 from public.actualite_notes where id = '62000000-0000-4000-a000-0000000000a1' and espace_id = '10000000-0000-4000-a000-00000000000a'), 'A écrit ce qu''elle attend sur une actualité partagée');
select essais.doit_echouer($q$insert into public.actualite_notes (operation_id, contenu) values ('61000000-0000-4000-a000-0000000000a1', 'Sur interne')$q$, 'A écrit sur une actualité interne');
select essais.doit_echouer($q$insert into public.actualite_notes (operation_id, contenu) values ('61000000-0000-4000-a000-0000000000b1', 'Chez B')$q$, 'A écrit sur une actualité de B');
select essais.doit_echouer($q$insert into public.actualite_notes (operation_id, contenu) values ('61000000-0000-4000-a000-00000000000a', '   ')$q$, 'A écrit une consigne vide');
update public.actualite_notes set contenu = 'FACEBOOK : événement le 28/12, relance le 11/01', operation_id = '61000000-0000-4000-a000-0000000000a2' where id = '62000000-0000-4000-a000-0000000000a1';
select essais.verifier((select contenu = 'FACEBOOK : événement le 28/12, relance le 11/01' and operation_id = '61000000-0000-4000-a000-00000000000a' and modifie_le is not null from public.actualite_notes where id = '62000000-0000-4000-a000-0000000000a1'), 'A corrige sa consigne sans la déplacer');
reset role;
select essais.verifier(exists (select 1 from public.notifications n join public.journal j on j.id = n.journal_id where j.action = 'actualite.attendu' and n.personne_id = '00000000-0000-4000-a000-000000000001'), 'Lili est prévenue d''une consigne de la cliente');
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
insert into public.actualite_notes (id, operation_id, contenu) values ('62000000-0000-4000-a000-000000000001', '61000000-0000-4000-a000-00000000000a', 'Bien noté, je prépare l''événement');
insert into public.actualite_notes (id, operation_id, contenu) values ('62000000-0000-4000-a000-000000000002', '61000000-0000-4000-a000-0000000000a1', 'Note interne de Lili');
select essais.verifier((select count(*) from public.actualite_notes where operation_id in ('61000000-0000-4000-a000-00000000000a', '61000000-0000-4000-a000-0000000000a1')) = 3, 'Lili lit et écrit les consignes');
reset role;
select essais.verifier(exists (select 1 from public.notifications n join public.journal j on j.id = n.journal_id where j.action = 'actualite.attendu' and j.details ->> 'extrait' like 'Bien noté%' and n.personne_id = '00000000-0000-4000-a000-0000000000a1'), 'A est prévenue de la réponse de Lili');
select essais.verifier(not exists (select 1 from public.notifications n join public.journal j on j.id = n.journal_id where j.details ->> 'extrait' = 'Note interne de Lili' and n.personne_id = '00000000-0000-4000-a000-0000000000a1'), 'A n''est pas prévenue d''une note sur une actualité interne');
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.actualite_notes) = 2, 'A lit les consignes de son actualité partagée, pas celles d''une actualité interne');
update public.actualite_notes set contenu = 'Piraté' where id = '62000000-0000-4000-a000-000000000001';
delete from public.actualite_notes where id = '62000000-0000-4000-a000-000000000001';
reset role;
select essais.verifier((select contenu from public.actualite_notes where id = '62000000-0000-4000-a000-000000000001') = 'Bien noté, je prépare l''événement', 'A ne modifie ni ne retire la réponse de Lili');
select essais.devenir('00000000-0000-4000-a000-0000000000b1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.actualite_notes) = 0, 'B ne voit pas les consignes de A');
update public.actualite_notes set contenu = 'Piraté' where id = '62000000-0000-4000-a000-0000000000a1';
delete from public.actualite_notes where id = '62000000-0000-4000-a000-0000000000a1';
reset role;
select essais.verifier((select contenu from public.actualite_notes where id = '62000000-0000-4000-a000-0000000000a1') like 'FACEBOOK%', 'B ne touche pas aux consignes de A');
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
delete from public.actualite_notes where id = '62000000-0000-4000-a000-0000000000a1';
reset role;
select essais.verifier(not exists (select 1 from public.actualite_notes where id = '62000000-0000-4000-a000-0000000000a1'), 'A retire sa consigne');

-- ---------- Démarchage (20261229100000) : Lili seule ; un refus efface le message préparé ----------
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal2');
set local role authenticated;
insert into public.prospects (id, nom, metier, ville, canal, instagram, site, accroche, priorite, message, historique)
  values ('63000000-0000-4000-a000-000000000001', 'Atelier fictif', 'Institut', 'Lille', 'instagram', '@atelier', 'https://exemple.fr', 'Belles photos', 'A', 'Bonjour', '[{"le":"2026-12-10","texte":"Repéré"}]');
select essais.verifier((select etape from public.prospects where id = '63000000-0000-4000-a000-000000000001') = 'a-contacter', 'Lili ajoute un prospect à contacter');
update public.prospects set etape = 'rendez-vous', contacts = 2 where id = '63000000-0000-4000-a000-000000000001';
select essais.verifier((select etape from public.prospects where id = '63000000-0000-4000-a000-000000000001') = 'rendez-vous', 'Lili passe un prospect en rendez-vous');
select essais.doit_echouer($q$insert into public.prospects (nom, canal) values ('Canal inconnu', 'robot')$q$, 'un canal de démarchage inconnu');
insert into public.prospects (nom, canal, facebook) values ('Page Facebook (essai)', 'facebook', 'https://www.facebook.com/commerce.essai');
select essais.doit_echouer($q$insert into public.prospects (nom, facebook) values ('Mauvais Facebook', 'https://exemple.fr/page')$q$, 'un lien Facebook qui ne mène pas à Facebook');
select essais.doit_echouer($q$insert into public.prospects (nom, site) values ('Site piégé', 'javascript:alert(1)')$q$, 'un site de prospect qui n''est pas une adresse web');
select essais.doit_echouer($q$insert into public.prospects (nom, etape) values ('Étape inconnue', 'spam')$q$, 'une étape de prospect inconnue');
update public.prospects set etape = 'ne-plus-contacter' where id = '63000000-0000-4000-a000-000000000001';
select essais.verifier((select message is null and prochaine_action_le is null from public.prospects where id = '63000000-0000-4000-a000-000000000001'), 'un refus efface le message préparé et la relance');
reset role;
select essais.devenir('00000000-0000-4000-a000-000000000001', 'aal1');
set local role authenticated;
select essais.verifier((select count(*) from public.prospects) = 0, 'Lili sans son code ne voit pas les prospects');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000a1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.prospects) = 0, 'une cliente ne voit pas les prospects');
select essais.doit_echouer($q$insert into public.prospects (nom) values ('Ajout client')$q$, 'une cliente ajoute un prospect');
reset role;
select essais.devenir('00000000-0000-4000-a000-0000000000c1', 'aal2');
set local role authenticated;
select essais.verifier((select count(*) from public.prospects) = 0, 'l''invité ne voit pas les prospects');
reset role;

select 'Droits vérifiés : tous les tests passent' as resultat;
rollback;

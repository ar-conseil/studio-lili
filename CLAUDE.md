# Studio Lili — consignes pour Claude

Le cockpit de **Lili Rouzier**, community manager freelance (micro-entreprise) : l'outil dans lequel elle travaille avec
ses clients, en direct, à deux. Nom de travail « studio-lili » ; le nom définitif, le logo et le nom de l'assistant IA
seront choisis par Lili et vivront dans **une seule constante** (`assets/marque.js`, à créer à l'étape 4).
Langue : français, sans émoticônes, ni dans l'interface ni dans les commits.

Modèle assumé : le cockpit d'Antonin (dépôt `ar-conseil/cockpit`, clone local `~/cockpit`). On reprend son architecture
et sa qualité ; **on ne touche jamais à ce dépôt ni à sa base Supabase**.

## Architecture (reprise du cockpit d'Antonin)
- Site statique sans build, GitHub Pages (dépôt PUBLIC `ar-conseil/studio-lili`, branche `main`, racine) :
  `index.html`, `assets/app.js`, `assets/style.css`, `assets/config.js` (URL + clé anon, écrit par `outils/deployer.sh`).
- supabase-js et polices hébergés sur le site (`assets/vendeur/supabase-2.45.4.js`, identique au CDN ; `assets/polices/`,
  sous-ensembles latin de Google Fonts, licence OFL) : aucune requête vers un autre site que Supabase. Aucune autre dépendance lourde.
- Coquille façon Notion : barre latérale fixe, barre fine avec fil d'Ariane, seule la page change (transition de vue),
  pas de flou d'arrière-plan, barre d'onglets en bas sur téléphone. Raccourcis clavier, PWA installable, temps réel.
- Identité : **piste « Papier »** (choisie le 21/11/2026) : papier crème #FBF8F3, barre latérale #F4EFE7, encre chaude
  #1E1A17, filets #E7E0D5, accent terre cuite #A9553A ; titres en Bodoni Moda 500, texte en Geist, heures et
  montants en Geist Mono ; cartes blanches bordées d'un filet (rayon 16 px), images arrondies 10 px ; citations et
  commentaires des clients en Bodoni italique. Référence : `maquettes/maquette.html?piste=papier`. Les pistes Galerie
  et Atelier sont écartées.
- Adresse : **https://studio.lilirouzier.com/** (09/12/2026, demande d'Antonin : le domaine déjà payé ; fichier `CNAME`, ligne CNAME `studio` -> `ar-conseil.github.io.` chez Scaleway). L'ancienne adresse ar-conseil.github.io/studio-lili/ renvoie vers la nouvelle (GitHub) ; elle reste dans la liste des retours de connexion de Supabase (`ANCIEN_SITE`, deployer.sh). Changer de domaine = nouvelle origine : appareil de confiance, réglages de l'appareil et notifications à refaire une fois. Meta, Google et Notion n'utilisent que les adresses de Supabase : rien à changer.
- Cache GitHub Pages (10 min) : à chaque modification de `app.js` ou `style.css`, changer `?v=AAAAMMJJx` dans `index.html`.
  `sw.js` (07/12/2026) sert les fichiers `?v=` (js, css), les polices et supabase-js depuis l'appareil, puis les relit
  en arrière-plan : changer le `?v=` reste obligatoire pour qu'une modification soit vue dès l'ouverture suivante.

## Différence majeure avec le cockpit d'Antonin : plusieurs personnes
| Rôle | Qui | Voit |
|---|---|---|
| `proprietaire` | Lili | tout (clients, notes internes, temps, facturation, prospects) |
| `client` | une ou plusieurs personnes par marque | uniquement son espace, et seulement ce qui est `partage` |
| `invite` | photographe, partenaire, freelance | seulement les éléments partagés avec lui |

- Inscriptions fermées ; Lili invite depuis le cockpit (lien magique Supabase Auth). Connexion par lien ou mot de passe.
- Tables `espaces` (un par client/marque) et `membres` (`espace_id`, `user_id`, `role`) ; RLS sur CHAQUE table.
- Tout élément porte `visibilite` (`interne` | `partage`) ; `interne` ne sort jamais vers un client.
  Un client ne voit jamais : notes internes, temps passé, facturation, autres clients, statuts `idee` et `en-creation`
  (sauf partage explicite par Lili).
- Tests SQL des politiques (`supabase/tests/`) lancés avant chaque déploiement : un client A ne voit jamais un post du
  client B, ni une note interne de son propre espace.
- Storage : buckets `medias` et `livrables`, chemins `espace_id/...`, politiques alignées sur `membres`.
- `grant` explicites et `alter publication supabase_realtime add table` pour ce qui doit bouger en direct.
- Journal d'activité par espace : base des notifications et de l'historique.

## Coûts d'IA (audit du 07/12/2026) : à lire avant de toucher un agent
- Tous les appels à Claude passent par `supabase/functions/_partage/ia.ts` (`claude(db, agent, params, {flux})`) :
  modèle par agent (Haiku 5.5 pour tri des mails, résumé du matin, réponses, légendes, et depuis le 07/12/2026 au soir
  calendrier, mot du rapport du mois et veille ; Sonnet 5.5 pour assistant et semaines ; Opus 5.5 pour le Laboratoire
  depuis le 07/12/2026 ; secret `MODELE_<AGENT>` pour changer sans code),
  dépense notée dans `ia_depenses` (migration `20261210100000_depenses_ia.sql`, testée), plafond du mois de tout le
  studio `reglages.agents.ia.plafond` (**20 $ par défaut** : choix d'Antonin le 09/12/2026, après un essai à 14 $ ; une valeur enregistrée dans la page Agents l'emporte ; erreur `BudgetAtteint` au-delà ; réserve : hors tri des mails, résumé, réponses et assistant, les agents s'arrêtent à 80 % et ceux de la nuit suivent le rythme du mois, `limiteAgent`). Bloc « Budget IA du mois »
  de la page Agents ; bouton « IA · dépense / plafond $ » dans la barre du haut (Lili seule, `St.boutonIa`, agents.js, 07/12/2026) : un clic ouvre les montants 10 à 50 $, un clic enregistre. Les mentions « Claude Opus 5.5 » plus bas sont l'historique : le modèle réel est celui de `ia.ts`.
  Mesure avant l'audit (console Anthropic, espace « Studio Lili ») : 22 $ du 1er au 7 décembre 2026, presque tout en
  Opus 5.5, jusqu'à 8 $ par jour les 4 et 5 décembre.
- Veille : 5 recherches et 3 lectures (au lieu de 8 et 5), effort moyen ; actus des réseaux (09/12/2026) : 4 et 2, chaque semaine, en différé. Légendes : effort bas. Laboratoire : 48 images
  au plus, consigne de monteur en cache. Assistant : cache des consignes d'un tour à l'autre.
- **Traitement différé** (07/12/2026, demande d'Antonin) : lancés par leur tâche planifiée, légendes, calendrier et
  veille passent par les lots d'Anthropic (Message Batches, moitié prix, réponse en général en moins d'une heure) :
  `differer(db, agent, [{params, contexte}])` envoie, table `ia_differes` (service seul, migration
  `20261212100000_ia_differes.sql`, testée) garde le contexte et la réponse, `releverDifferes` note la dépense
  (`ia_depenses.differe`), puis l'action `suite` de `legendes` et de `veille` finit le travail (tâches
  « ia-differe-legendes » et « ia-differe-veille », toutes les 15 min). Une veille interrompue (pause_turn) repart en
  différé, 3 fois au plus. Les demandes faites par Lili (boutons) restent immédiates. Rapport du mois : immédiat
  (quelques centimes par mois).
- Jamais de nouvel appel à Claude hors de `ia.ts`. Avant de monter un modèle ou un effort, mesurer dans `ia_depenses`.

## Où sont les choses
- Le studio (étape 4) : `assets/studio.js` = noyau (état `Studio.S`, lecture et écriture Supabase ou démonstration,
  adresses signées des fichiers, coquille, routeur, raccourcis, temps réel). Pages dans `assets/vues/` :
  `communs.js` (cartes, aperçus fidèles Instagram / Facebook / LinkedIn / TikTok / Pinterest / Google dessinés en
  HTML, bulles épinglées), `lili.js` (Aujourd'hui, page client et rubriques, publications), `calendrier.js` (mois,
  semaine, jour heure par heure (glisser = changer d'heure, minutes gardées), liste, glisser, fériés et temps forts calculés, opérations et absences en bandes), `publication.js` (fiche,
  visuels du carrousel, commentaires épinglés, fil, versions comparées), `client.js` (accueil client, validation en
  deux gestes, médiathèque). Styles : `assets/studio.css` (piste Papier, téléphone compris).
- Adresses : `#`, `#calendrier?vue=mois|semaine|jour|liste&jour=…&client=…`, `#publications?statut=…`, `#mediatheque`,
  `#p/<id>`, `#valider` (client), `#<slug-client>` et `#<slug>/calendrier|publications|mediatheque`.
  Recherche globale (`assets/vues/recherche.js`, `St.rechercher(q)`) : champ « Rechercher » dans la barre du haut,
  ⌘K / Ctrl+K partout, F hors saisie ; index construit à l'ouverture sur `Studio.S` (donc limité par les règles de la
  base : un client ne cherche que dans son espace), sans accents, tous les mots requis, titres devant ; ouvre
  `#p/<id>`, la fiche d'un média (`St.ouvrirMedia`), `#<slug>/mediatheque?dossier=…`, une tâche ou un prospect
  (`St.editerTache`, `St.editerProspect`), `#mails?q=…` (recherche Gmail).
  **Assistant fusionné dans cette fenêtre** (22/11/2026 ; bouton de la barre latérale retiré) : une phrase qui
  ressemble à une demande met « Demander à l'assistant » en tête ; Tab / Maj+Tab basculent, ⌘Entrée envoie, / ouvre
  directement en mode assistant (`St.V.assistant`), micro ; conversation gardée jusqu'à « Nouvelle conversation ».
  Fonction `assistant` : outils `creer_tache`, `creer_rdv` (heure de Paris, `parisVersIso`), `creer_note`,
  `lire_agenda`, en plus de brief, publications, rapports, `creer_brouillon` ; renvoie `crees` (liens). Toujours
  interne : rien n'est envoyé, validé ou publié. **Rendez-vous** : table `rendez_vous` (Lili seule, migration
  `20261122170000_rendez_vous.sql`, testée), `St.editerRdv`, `St.rdvDu`, bloc « Agenda » d'Aujourd'hui, calendrier.
  Clavier : / assistant, N nouvelle publication, 0 accueil, C calendrier, P publications, M médiathèque, 1-9 clients, Échap retour,
  ← → rubriques ou période du calendrier, T aujourd'hui.
- **Espace des clientes, retouches du 09/12/2026** (demandes d'Antonin, PR 84) : l'onglet Calendrier du planning façon
  Notion = le calendrier de Lili (`V.calendrier(r, e, {lien, filtre, commeClient, ouvrir})`, `liliCal()` dans calendrier.js :
  vu par Lili dans « Planning (vue client) », rien d'interne, ni rendez-vous ni glisser). Sans validation, la cliente ne
  voit plus « À valider » ni les boutons Valider (`St.validationCliente()`, studio.js : en ligne elle ne lit pas les
  réglages, donc validation montrée seulement s'il existe une publication « à valider »). Ordre des onglets de son menu :
  `espaces.menu_client` (migration `20261215100000_menu_client.sql`, testée), elle glisse ses onglets (`rangerMenuClient`,
  fonction `ranger_menu`), Lili le règle dans la fiche (flèches). Menu de Lili aussi (même jour) : onglets glissés à la souris (bouton
  gardé appuyé) ou au doigt (appui long), ordre par personne dans `reglages` « menu » {<personne>: [onglets]}
  (`ordonnerMenu`, `rangerMenuLili`, studio.js ; « Plus » et « Mon site » restent en bas). « Faire un brief » (rubrique Brief, titre « Brief ») :
  message « Brief : … » dans sa conversation, fichiers dans le dossier « Briefs », Lili prévenue comme pour un message.
- **Calendrier allégé** (10/12/2026, demande d'Antonin : 3 à 5 stories par jour noyaient les posts) : vues Mois et Semaine, posts en cartes ; stories d'une cliente un même jour en rangée de petites vignettes verticales bordées de vert (programmée ou publiée) ou de rouge, « n stories · n à programmer » au-dessus (`groupeStories`, `vignetteStory`, calendrier.js ; classes `cal-stories`, `cal-story`) ; pas de menu dépliant (refusé : « pas assez visuel »). Filtres Tout / Posts / Stories et Tous / Instagram / Facebook (`cal-filtres`, gardés sur l'appareil : `studio-cal-filtre`, `studio-cal-filtre-cliente`) ; côté cliente, réseaux en onglets (`cal-onglets`), comme ses calendriers Notion (rien changé à Notion). Bandeaux d'opérations plus fins, 3 par case.
- **Vue Kanban par actualité et demandes « Attendu »** (10/12/2026, demande d'Antonin pour les clientes à galerie comme Aushopping) : 5e vue du calendrier `#calendrier?vue=kanban&jour=` (mois, `kanban()` dans calendrier.js, classes `kb-*`) : une colonne par actualité (`operations`) du mois ou qui a des publications du mois, puis « Sans actualité » ; posts en cartes (`puceCal(p, avecClient, avecDate)`), stories en vignettes, vert / rouge comme ailleurs, compte « à programmer » et « attendus » en tête. Lili glisse une carte dans une autre colonne = change `operation_id` (`activerGlisser` accepte `[data-op]`), « + » d'une colonne = nouvelle publication rangée (`nouvelleDans`). La cliente (même vue dans son calendrier et son planning) : « Demander une publication » dans chaque colonne et « Nouvelle actualité » au bout ; `St.proposerIdee({operation_id})` (lili.js) demande actualité, format, réseau, jour souhaité, et pose l'étiquette `attendu`. `St.estAttendu(p)` = idée avec étiquette `attendu` ou écrite par une cliente : pointillés jaunes et pastille « Attendu » (`.cal-attendu`, `.badge-attendu`), dans toutes les vues. Base : migration `20261228100000_kanban_actualites.sql`, testée (`operations.cree_par` ; la cliente crée une actualité partagée de son espace et modifie les siennes, jamais celles de Lili ni ne supprime ; elle modifie sa demande tant qu'elle est une idée ; une publication ne se rattache qu'à une actualité de son espace, et hors Lili à une actualité partagée). **« Attendu » = consignes de la cliente sur l'actualité** (correction d'Antonin le 10/12/2026 : dans Notion, ce sont les commentaires de la page de l'actualité, réseau par réseau, pas une publication) : table `actualite_notes` (même migration, testée : la cliente écrit sur une actualité partagée de son espace et corrige ou retire ses messages ; Lili lit, répond, retire ; journal `actualite.attendu` -> l'autre est prévenue, lien `#calendrier?vue=kanban&attendu=<id>`). Encadré jaune « Attendu » en tête de chaque colonne (`blocAttendu`), fenêtre de discussion `St.ouvrirAttendu(o)` (calendrier.js, classes `att-*`), `S.attendus`. Les publications demandées par la cliente (étiquette `attendu`) s'affichent « Demande ». **Étiquettes tirées des consignes** (10/12/2026, demande d'Antonin : « créer les étiquettes en question sur chaque tableau, ensuite on viendra les remplir ») : bouton « Créer les étiquettes dans la colonne » de la fenêtre Attendu (Lili seule) -> fonction `legendes` {action: attendu, operation_id} (agent `attendu`, Haiku, `CONSIGNES_ATTENDU` : rythmes développés en dates, rien d'inventé, sans doublon avec l'existant ; n'écrit rien) -> liste à cocher et titres modifiables (`St.creerEtiquettesAttendu`, classes `att-etiq-*`) -> publications « en création », internes, rangées dans l'actualité, heure habituelle du réseau, étiquette `attendu-cliente`, consigne en note interne. Démonstration : lecture simple des dates (`etiquettesDemo`). Pas encore : les commentaires des pages Notion ne sont pas repris par la synchro.
- **Onglet « Calendrier éditorial »** (10/12/2026, demande d'Antonin) : nouveau nom de l'onglet Calendrier (menu de Lili et des clientes, titre de la page, fil d'Ariane, rubrique d'une cliente, recherche, ordre du menu client) ; la barre du bas du téléphone garde « Calendrier » (place). Adresse `#calendrier` inchangée.
- **Onglets Publications et Prospects retirés du menu de Lili** (10/12/2026, demande d'Antonin) : Prospects de la barre latérale ; Publications ni dans la barre latérale ni dans la barre du bas du téléphone (Mails à sa place) ; les pages `#publications` et `#prospects` restent ouvertes par leur adresse, la touche P, la recherche et les liens des autres pages. La cliente garde son onglet.
- **Démarchage** (10/12/2026, demande d'Antonin : Lili a perdu deux clientes et n'avait jamais prospecté ; stratégie dans un document privé hors dépôt) : page `#demarchage?vue=aujourdhui|suivi|tous|refus&q=&canal=` (`assets/vues/demarchage.js`, Lili seule, chargée par la meta `studio-lili-seule`, classes `dm-*`, lien « Démarchage » du menu avec le nombre de relances du jour, `St.demarchageAFaire`) ; `#prospects` y renvoie (vue Suivi). Table `prospects` complétée (migration `20261230100000_demarchage.sql`, testée : métier, ville, canal, Instagram, Facebook, LinkedIn, site, fiche Google, accroche, priorité A/B/C, message, diagnostic, historique, contacts, dernier contact ; étapes a-contacter, contact, premier-echange, rendez-vous, proposition, signe, pas-maintenant, perdu, ne-plus-contacter ; déclencheur `prospect_refus` : « ne plus contacter » efface message et relance). Fonction `demarchage` (Lili avec code ; agents `demarchage` en Haiku et `diagnostic` en Sonnet dans `ia.ts`) : {action: message, id, canal, consigne} et {action: diagnostic, id} ; lit le site du prospect en `page_source` ; n'écrit rien, refuse un prospect « ne plus contacter ». Canaux des réseaux : Instagram, Facebook (Messenger de la page, `m.me/<page>`) et LinkedIn ; dans la carte, puces des réseaux où le prospect a un compte (`puceCanaux`) : changer de puce change le canal et prépare le message pour ce réseau. **Rien n'est jamais envoyé** : « Copier et ouvrir » (Instagram, Messenger, LinkedIn, fiche Google, téléphone) ou `St.ecrireMail` (e-mail : Lili clique Envoyer), puis « J'ai envoyé » note le contact et pose la relance (3, 7, 11 jours, puis « pas maintenant » à 90 jours). Pas de robot LinkedIn ni Instagram. Import CSV ou tableau collé (`St.lireCsvProspects`, doublons et refus ignorés). Données des prospects : en base seulement, jamais dans le dépôt (règles RGPD B2B : origine du contact dans le message e-mail, refus simple, liste « ne plus contacter »).
- **Publications à date passée** (09/12/2026, demande d'Antonin : « encore des posts de septembre ») : page Publications
  (`V.publications`, lili.js), une publication non publiée dont le jour est passé sort de « En cours » et des puces de statut,
  et va dans la puce « Date passée » (`?statut=passees`, Lili seule, plus récente d'abord). Affichage seulement : statut
  inchangé, rien n'est envoyé vers Notion. Cause : pages Notion importées le 09/12 sans « Done » ni « POSTÉ ».
- **Cliente archivée = archivée partout** (09/12/2026 au soir, demande d'Antonin : « tout est archivé de partout en même temps ») : `rangerArchives` (studio.js, après chaque chargement et à chaque dessin, Lili seule) range les lignes de ses espaces archivés dans `S.archives` (`ARCHIVABLES` : publications, médias, tâches, rendez-vous, échanges, propositions, veille, actualités, Laboratoire, messages, briefs, rapports, notes, partenaires, journal) ; elles reviennent seules au désarchivage. Restent : factures, devis, fiche, comptes Meta. Page Clients › Archivés : bouton « Idées à la corbeille (n) » (`boutonIdeesArchivees`, rubriques.js, confirmation, corbeille 30 jours).
- **Cliente archivée masquée** (09/12/2026, demande d'Antonin) : `St.archivee(id)` (studio.js) ; ses publications et rendez-vous sortent du calendrier (sauf sa propre rubrique ou le filtre sur elle), ses tâches de la page Tâches (sauf filtre), ses publications de Programmation (Aujourd'hui les excluait déjà). Synchro Notion : `St.arreterNotionArchives` (rubriques.js) décoche « Reprise » de ses bases Notion à l'archivage et une fois par session à l'ouverture du calendrier ; la fonction `notion` ignore les bases non suivies. Rien n'est effacé.
- **Étiquettes du calendrier colorées** (09/12/2026, demande d'Antonin) : dans les quatre vues, toute l'étiquette est
  verte si la publication est programmée ou publiée, rouge sinon (`etatCal`, calendrier.js ; classes `cal-ok` / `cal-ko`) ;
  plus de point de statut ni de légende des statuts (même jour) : titre sans l'heure (heure dans l'infobulle), ligne du bas : réseaux, format en gras (Story, Post, Reel, Événement…) et cliente. À l'ouverture d'une période, la page défile jusqu'au jour J (`allerAujourdhui`, une fois par adresse) ; le jour J est encadré de rouge (#C0392B). Le « + n » d'une case du mois ouvre toutes les publications du jour dans une fenêtre posée sur la case (`ouvrirJour`, classe `.cal-jour-ouvert`), sans quitter le calendrier. La légende d'une proposition de l'agent s'appelle `.agent-legende` (elle écrasait `.cal-legende`).
- Étape 5, en direct et notifications : `assets/vues/direct.js` (présence Realtime sur `#p/<id>` : avatars de qui
  regarde, « … écrit » diffusé sans rien enregistrer ; cloche des notifications et abonnement de l'appareil au Web Push).
  Base : `supabase/migrations/20261121120000_mails_notifications.sql` (table `comptes_mail` : jetons Gmail jamais
  lisibles par le navigateur ; déclencheur `journal_notifier` : un client qui agit prévient Lili ; Lili prévient les
  clients seulement pour ce qui vient de son geste et leur est destiné : envoi pour validation, publication en ligne,
  commentaire ou message partagé. Jamais d'e-mail à un client sans un clic de Lili ; rien d'interne ne part).
  Fonctions : `supabase/functions/notifier` (pg_cron toutes les 5 min : un Web Push par personne et par passage ; un
  e-mail groupé par client quand la plus ancienne nouveauté a 10 min, envoyé depuis le Gmail de Lili ; GET = clé
  publique VAPID ; POST {test} = essai), `connexion-google` (relier le Gmail de Lili, OAuth, état signé),
  `messagerie` (Gmail : dossiers, liste, lecture, pièces, ranger, envoyer, brouillon ; Lili avec code seulement).
  Partagé : `_partage/commun.ts` (appelant, aal2, clé de synchro), `google.ts`, `gmail.ts` (repris du cockpit).
  Clés : `~/.lili/vapid.env` et `~/.lili/cle-synchro` (créées par le déploiement), secrets Supabase.
- Étape 7 : `assets/vues/rubriques.js` = rubriques d'un client (`#<slug>/brief|messages|rapports|veille|partenariats|
  facturation|notes|equipe`), pages `#taches`, `#prospects`, `#reglages` (identité de l'entreprise, en-tête des factures),
  fiche d'un client (bouton « Fiche » : couleur, logo, réseaux, facturation interne), assistant (touche /, micro),
  brief du jour (bloc d'Aujourd'hui). Côté client : `#brief`, `#rapports`, `#messages` (seulement ce qui est partagé).
  Factures : brouillon, puis « Émettre » (numéro donné par la base), PDF = page imprimable ; devis D<année>-<n°>.
  Colonnes des Tâches renommables par Lili (09/12/2026) : `reglages` clé `taches`, `colonnes {statut: nom}` ; `St.etapesTache()`,
  `colonnes(..., renommer)` ; seul le nom affiché change, jamais le statut.
  Fonctions : `inviter` (lien de connexion 24 h, envoyé depuis le Gmail de Lili ou rendu pour qu'elle le copie ;
  rôle posé côté serveur), `assistant` (Claude Opus 5.5, outils sur les données du studio, crée seulement des
  brouillons « idée » internes ; repli automatique de modèle activé, beta `server-side-fallback-2026-07-01`),
  `brief-du-jour` (pg_cron 5 h UTC ; texte sans IA si pas de clé). **Résumé du matin** (04/12/2026, demande d'Antonin) :
  lit aussi les mails non lus des dernières 24 h (Gmail, lecture seule, sans publicités), l'agenda Google du jour (droit
  `calendar.events.readonly`, demandé à la liaison de la boîte ; API Google Calendar à activer dans le projet Google
  Cloud), les rendez-vous du studio, messages des clientes, rappels URSSAF/TVA, factures, propositions des agents et
  veille ; 3 à 5 phrases. `briefs_jour.donnees.sources` = {gmail, agenda_google} (texte des mails non gardé).
  Affiché en tête d'Aujourd'hui en mode simple (« Votre journée en bref »), avec « Le relier » si l'agenda manque ;
  `_partage/envoi.ts` : envoi depuis le Gmail de Lili.
  Migration `20261121130000_etape7.sql` : `reglages`, `briefs_jour`, `assistant_journal`, numérotation des devis.
  Clé `ANTHROPIC_API_KEY` dans `~/.lili/anthropic.env` (posée le 21/11/2026), envoyée en secret Supabase par le déploiement.
- Page Mails (`#mails`, touche E, Lili seule) : `assets/vues/mails.js`, une vraie messagerie : conversations (fils
  Gmail), dossiers et libellés, un raccourci par client, recherche Gmail et filtres, sélection multiple, fiche du client
  de l'expéditeur, rédaction mise en forme (`St.editeurRiche`) avec signature et réponses types, pièces jointes
  glissées, brouillon auto (Gmail), annulation d'envoi (délai réglable), envoi programmé (table `mails_programmes`,
  cron « mails-programmes » chaque minute -> `messagerie` {action: programmes}), « Créer une tâche », raccourcis
  façon Gmail (`V.toucheMails`, prioritaire sur la page Mails ; ? pour la liste ; G puis I/S/T/D/A, [ et ], !, L) ;
  bouton « Actualiser » (flèche qui tourne) au-dessus de la liste. Marge gauche d'une ligne (bord, case et 6 px à sa droite, sur toute la hauteur) = cocher, jamais ouvrir (10/12/2026, retour d'Antonin : trop sensible).
  Destinataires (03/12/2026) : propositions dès la première lettre (`champAdresses`), tirées du carnet `M.carnet`
  (clientes du studio, destinataires des 120 dernières conversations du dossier Envoyés chargées en arrière-plan par
  `chargerCarnet`, expéditeurs de la boîte), classées comme Gmail ; flèches, Entrée ou Tab. Gardé en mémoire seulement.
  Contacts Google (04/12/2026) : droits `contacts.readonly` et `contacts.other.readonly` demandés à la liaison de la
  boîte ; `messagerie` {action: contacts} lit le carnet par la People API (à activer dans le projet Google Cloud),
  rien n'est enregistré. Sans l'accord, un lien « Les ajouter » en bas des propositions relie la boîte à nouveau.
  **Disposition de Gmail** (03/12/2026, demande d'Antonin) : page sans marges (`html.page-mails`), colonne des
  dossiers `.mx-rail` (« Nouveau message », dossiers, clients, libellés, « Plus » pour les libellés techniques
  [Gmail]/[Imap], vacances ; repliable en icônes, `studio-mails-rail`), recherche en pilule (`.mx-haut`, recherche
  avancée), liste d'une ligne par conversation (`.mx-fil` en grille : expéditeur, puce client et libellés, objet,
  extrait, date ; actions au survol), pages de 40 (`M.jetons`, `charger("suivante" | "precedente" | "meme")`),
  onglets de la réception tirés des libellés du tri (`onglets()`, libellé + `in:inbox`), conversation en plein écran
  (`lecteur(false)`) ou volet à droite (`studio-mails-volet`), précédent / suivant. Téléphone : dossiers en tiroir,
  liste sur trois lignes, bouton « Écrire ».
- **Menu du studio repliable en icônes** (03/12/2026, comme Evoalys) : bouton `.replier-menu` en haut de la barre
  latérale ou Cmd+\ (`basculerCote`, studio.js ; classe `html.cote-replie`, `--l-cote: 64px`). Deux réglages de
  l'appareil : `studio-cote-mails` (page Mails) et `studio-cote` (ailleurs), **repliés par défaut partout** (04/12/2026, demande d'Antonin).
  Replié, il se déploie par-dessus la page au passage de la souris (140 ms, noms en fondu, `survolCote`, classe
  `html.cote-survol`) et se replie quand elle sort ; souris et ordinateur seulement.
  Pièces jointes reçues -> médiathèque d'un client (`versMediatheque`, dossier « Reçu par mail », visible du client au
  choix ; `M.ranges` marque ce qui est rangé) ; « Joindre depuis le studio » dans la rédaction (`St.choisirDocuments`).
- **Documents** (22/11/2026) : `assets/vues/documents.js` = rubrique `#<slug>/documents` (fichiers `medias.type =
  'document'`, devis et factures via `St.aides.tablePieces`), `St.choisirDocuments`, `St.fichierBlob` (médias ou PDF
  du bucket livrables), `St.ouvrirFichier`, `St.envoyerParMail`, `St.vignette` (carte pour un document),
  `St.trierFichiers`, `St.pdfDemo` (PDF fabriqué pour la démonstration). Documents déposés : « Lili seule » par défaut.
  Médiathèque : tri (`?tri=recents|anciens|nom|type|taille`, gardé dans `studio.tri-medias`), genre (`?type=`),
  et « Par client » (une carte par client) dans la vue Tous les clients.
  Beaucoup de dossiers (plus de 12, au moins 2 années) : puces des années d'abord (`?annee=`, année tirée du nom du
  dossier, sinon des dates dans les noms de fichiers, sinon « Autres »), puis les dossiers de l'année ; grille par
  paquets de 120 (« Afficher 120 de plus ») (05/12/2026). `St.televerser(f, espace, dossier, {visibilite})`.
  **Recherche par mots-clés** (09/12/2026, demande d'Antonin) : champ `.med-recherche` (`?q=`, adresse mise à jour sans
  redessiner) : nom du fichier, dossier, étiquettes, cliente, genre, mois et année d'ajout, titre, légende et hashtags des
  publications où le fichier sert ; tous les mots requis, sans accents ; porte sur tous les dossiers du genre choisi
  (puces des dossiers et cartes « Par client » masquées pendant la recherche, classe `med-cherche`). Fiche d'une vidéo :
  vrai lecteur avec le son (`lecteurVideo`, client.js). Cartes « Par client » : pistes de grille en `minmax(0, …)` (une
  image très large faisait déborder la carte).
  **Dossiers** (09/12/2026, demande d'Antonin : dossiers par sujet et dossiers faits à la main) : `assets/vues/dossiers.js`
  (`St.medDossiers`, Lili seule ; classes `dos-*`). Un dossier reste le texte `medias.dossier` : ranger ne copie, ne
  déplace dans le stockage ni n'efface rien. Dossier vide créé à la main gardé dans `reglages` « mediatheque ».dossiers
  {espace_id: [noms]} (pas de migration). Barre `.dos-outils` : « Nouveau dossier », « Sélectionner » (tuiles à cocher,
  barre `.dos-barre` : Tout sélectionner, « Ranger dans… »), glisser des tuiles sur la puce d'un dossier, « Renommer »
  (change le dossier de tous ses fichiers), « Retirer ce dossier vide ». « Classer par sujet » (`proposer`) : règles
  dans le navigateur, SANS IA (`SUJETS` : Noël, jeu concours, salon du mariage, Saint-Valentin, soldes… ; mots pondérés
  des étiquettes, du nom du fichier, du dossier, des titres, hashtags et légendes des publications liées ; année tirée de
  la date de la publication ou du nom), puis un mot qui revient dans les titres d'au moins 3 fichiers (décoché, à
  vérifier). Par défaut seulement les fichiers sans dossier ou dans un dossier fourre-tout (`GENERIQUES` : Notion, Reçu
  par mail…) ; jamais Musiques, Bruitages, Laboratoire, Portraits. Aperçu à cocher et renommer avant « Ranger » ;
  « Annuler le classement » remet le dernier rangement (mémoire de la page). Écriture en base par paquets de 200.
  **Façon Finder du Mac** (09/12/2026, retour d'Antonin : « un peu le bordel », « des dossiers beaux, comme un Mac ») :
  `V.mediatheque` (client.js, classes `fx-*`) n'a plus de rangées de puces (années, dossiers) ni de bouton
  « Sélectionner ». Barre collante `.fx-barre` : retour, fil d'Ariane (Médiathèque › cliente › dossier ; on peut y lâcher
  des fichiers), « Nouveau dossier », menu « ••• » (Classer par sujet, Annuler le classement, Renommer, Tout
  sélectionner), recherche ; dessous genre en segments et tri. Racine de Lili : un dossier par cliente puis « Ajoutés
  récemment » (`?vue=tout` = tous les fichiers). Chez une cliente : dossiers en icônes bleues façon macOS (3 photos qui
  dépassent, sections par année au-delà de 12 dossiers), puis « Fichiers sans dossier ». Fichiers : vignette carrée, nom
  dessous ; sélection par le rond au survol, Cmd / Ctrl / Maj + clic, ou clic quand une sélection existe ; barre `.fx-sel`
  fixe seulement s'il y a une sélection ; clic droit (`menuCtx`) sur un dossier ou un fichier. Cocher ne redessine
  jamais la page (la page remontait en haut à chaque clic) ; sélection vidée quand on change de dossier.
  **Glisser à la souris** (09/12/2026, demande d'Antonin : « déplacer comme sur un Mac en gardant le clic ») : glisser HTML5
  remplacé par des événements souris (`prendre`, client.js ; souris seulement) : pile des vignettes et nombre en rouge
  (`.fx-fantome`), cibles `[data-cible]` (icônes de dossier, étapes du chemin) et barre « Lâcher sur un dossier » en bas
  (`.fx-plateau` : dossiers de la cliente, Hors dossier, Nouveau dossier…), défilement près des bords, Échap annule.
  Bouton gardé appuyé sur le vide = rectangle de sélection (`.fx-lasso`, Cmd / Maj pour ajouter). Pas encore au doigt.
  Côté cliente (même jour, demande d'Antonin ; choix « ses propres dépôts » recommandé) : elle glisse seulement les fichiers
  qu'elle a déposés (`bougeable` : `depose_par` = elle, politique existante `les_miens`) vers les dossiers existants ou
  « Hors dossier » ; ni nouveau dossier, ni sélection multiple, ni rectangle. Aucune migration.
  Fenêtre « Choisir dans la médiathèque » d'une publication (`choisirDansMediatheque`, publication.js, 06/12/2026) :
  images et vidéos seulement, puces Tous / Choisis / dossiers, recherche, paquets de 120, vignettes légères
  (`.choix-defile` porte le défilement : une grille qui défile elle-même écrasait les vignettes).
  10/12/2026 (Lili ne trouvait pas le bouton pour valider) : fenêtre `choix-fenetre` en colonne, grille dans la place qui reste, barre du bas toujours visible (nombre choisi, Annuler, « Valider (n) ») ; chaque vignette cochée porte son numéro d'ordre ; Entrée dans la recherche ne valide plus.
- **Vignettes illisibles** (10/12/2026, retour d'Antonin : « c'est moche », 3 vignettes cassées sur 4 dans le bloc Médiathèque d'une cliente) : `St.image` ne montre plus jamais l'icône d'image cassée : aperçu en erreur = fichier d'origine, puis `o.repli` ou une case propre (`.image-illisible` : icône et extension). Mosaïques des sommaires (page d'une cliente et accueil de la cliente) : `St.mosaiqueMedias(medias, vide)` (studio.js) ne prend que des photos lisibles (pas HEIC, TIFF, RAW) et des vidéos avec aperçu, et remplace une image qui échoue par la suivante.
- **Aperçu des documents** (09/12/2026, demande d'Antonin : « pour les PDF, Word, Excel ») : `assets/vues/apercu.js`,
  sans bibliothèque ni site tiers. `St.apercuFichier(m, {liste, details})` = fenêtre en grand (flèches ← → entre les
  fichiers voisins, Ouvrir dans un onglet, Télécharger, Envoyer par mail, Détails) ; `St.ouvrirFichier` y mène
  désormais (Documents, médiathèque, messages). PDF : lecteur du navigateur dans un cadre (`navigator.pdfViewerEnabled`,
  sinon bouton « Ouvrir le PDF ») ; docx, xlsx (feuilles en onglets, dates et nombres à la française, 1 000 lignes et
  60 colonnes au plus), pptx, odt, csv, texte lus dans le navigateur (zip + `DecompressionStream`) ; Pages, Numbers,
  Keynote, ods, odp : image d'aperçu enregistrée dans le fichier ; .doc / .xls / .ppt anciens : pas d'aperçu, télécharger.
  `St.apercuZone(m)` (posée dans la fiche d'un document, `ouvrirMedia`) ; `St.vignetteDocument` : carte colorée par
  genre (`data-famille`) remplie d'un extrait quand elle devient visible (fichiers de moins de 8 Mo, 3 à la fois).
  Rubrique Documents : affichage « Aperçus » (cartes, par défaut) ou « Liste » (`?affichage=liste`). Classes `apf-*`
  (le préfixe `ap-` est pris par les aperçus des réseaux).
- **PDF des devis et factures** (22/11/2026) : `assets/vues/pdf.js`, fabriqués dans le navigateur sans bibliothèque
  (Helvetica et Times des lecteurs PDF, WinAnsi, largeurs mesurées sur Arial et Times New Roman, logo et signature en
  JPEG). `St.pdfPiece(table, f)` -> Blob ; `St.ouvrirPdfPiece`, `St.nomPdfPiece`, `St.envoyerPieceParMail` (documents.js).
  Mise en page tirée de la vraie facture de Lili (mentions de retard, SIREN, NAF, TVA du client, référence / bon de
  commande) à l'identité Papier. Champs : `reglages.entreprise.nom_legal`, `.naf` ; `espaces_prive.tva_intra`,
  `factures.reference`, `devis.reference` (migration `20261122200000_factures_mentions.sql`). Les factures importées
  de Notion gardent leur PDF d'origine (`pdf_path`). Vérifier un rendu : node + `sips` (voir l'historique du 22/11).
- **Comptabilité** (`#compta?mois=AAAA-MM`, Lili seule, 22/11/2026) : `assets/vues/compta.js`. URSSAF à déclarer (déclaration mensuelle : la carte du mois M montre le chiffre
  encaissé HT du mois M-1, à déclarer avant la fin du mois M ; corrigé le 10/12/2026 ; chiffre = factures `payee_le` du mois ; taux 2026 : 25,6 % + CFP 0,2 %, versement libératoire 2,2 % en option,
  plafond 83 600 €), TVA à mettre de côté (collectée sur encaissements − déductible notée), total à mettre de côté,
  chiffre de l'année. Chiffre de l'année (05/12/2026) : `caAnnee()`, mois par mois le chiffre HT noté par Lili
  (`reglages.compta.ca_saisi` {"AAAA-MM": montant}, bouton « Chiffre par mois ») sinon les factures payées ; sert aux mois
  d'avant le studio (factures absentes de l'export Notion). URSSAF et TVA du mois restent sur les factures. Réglages dans `reglages.compta` (taux, plafond). **Calendrier fiscal** (10/12/2026 ; l'ancien calendrier « semestre mai / décembre, validation en février » était faux) : `echeancesAnnee` (compta.js) et la fonction SQL `echeances_fiscales(c, année)` (migration `20261221100000_echeances_fiscales.sql`, testée) : régime simplifié jusqu'en 2026 (acompte de juillet 55 % et de décembre 40 % de la TVA due l'année d'avant, rien sous 1 000 € ; CA12 début mai = TVA de l'année moins les acomptes), supprimé au 1er janvier 2027 (dernière CA12 le 4 mai 2027, puis CA3 par trimestre en janvier, avril, juillet, octobre) ; CFE chaque 15 décembre. `reglages.compta.fiscal` {jour_tva, jour_ca12, passage_trimestriel, jour_cfe, cfe, montants {clé: €}, tva_due {année: €}} : un montant noté (demandé par les impôts) l'emporte sur l'estimation (TVA d'un mois = `ca_saisi` × 20 % sinon factures payées). Montants réels : en base seulement, jamais dans le dépôt. Rappels `rappels_compta` 7 jours puis 1 jour avant (clés `tva-…`, `cfe-…`). Fenêtre « Taux, TVA et CFE ». `echeances_tva` n'est plus lu.
  **Tableau « Factures » façon Notion** (10/12/2026, demande d'Antonin : « strictement similaire » à la base Factures de
  « Mon espace CM › Facturation ») : `assets/vues/factures-notion.js` (`St.tableauFactures`, classes `nf-*`, couleurs des choix
  en variables `--nf-*` avec mode sombre), premier bloc de la Comptabilité. Mêmes 13 colonnes et types (Notes masquée), mêmes
  formules (TVA = HT × 0,2 ; URSSAF = HT × 0,2694 ; À virer sur CJ = (TTC − HT × 0,2) − HT × 0,2694, nombres bruts comme
  Notion), mêmes vues : Default view, Toutes les factures (date décroissante), À encaisser (Statut En attente, date
  croissante ; Notion a deux vues identiques, une seule ici), Par mois (colonnes par Période, mois dans l'ordre et non par
  ordre alphabétique comme Notion), Vue cartes ; vue gardée dans `studio-compta-vue`. Client, Période, Statut exact
  (« En retard »), Notes et nom du PDF : `notion_pages.valeurs` des factures (clés `_client`, `_periode`, `_statut`,
  `_notes`, `_pdf`, jamais comparées), sinon raison sociale ou nom de la cliente. Viré, Statut et Payée le se modifient dans
  le tableau ; fonction `notion` {action: factures} (Lili) : relit les seules factures et renvoie ces trois colonnes vers
  Notion si le renvoi est allumé (photo `valeurs.studio`, le studio gagne). Notion -> studio reprend aussi Date Facture.
  **Lili facture sur Tiime** (10/12/2026) : `facture_auto` décochée pour toutes les clientes. Rappel « Factures de <mois> à
  faire dans Tiime » : `rappels_compta()` 2 jours avant la fin du mois et le dernier jour (migration
  `20261226100000_rappel_facturer.sql`, testée ; clé `facturer-…`), clientes actives au forfait sans facture dont la période
  est le mois ; même liste dans « Rappels importants » d'Aujourd'hui (`aFacturer`, compta.js).
  **Mail de la facture préparé, envoyé d'un clic** (10/12/2026, choix d'Antonin) : une facture numérotée datée du 10/12/2026
  ou après, avec son PDF (Tiime, copié depuis la colonne Facture PDF de Notion par la fonction `notion`, ou joint dans le
  tableau, bouton « Joindre le PDF »), pas encore envoyée = bloc « Factures à envoyer » de la Comptabilité et ligne des
  Rappels d'Aujourd'hui (`St.facturesPretes`) ; « Relire et envoyer » : destinataire, objet, message modifiables, PDF
  d'origine joint, envoi par `messagerie` depuis le Gmail de Lili, puis `envoyee_le`. La fonction `notion` prévient Lili
  (`compta.rappel`, clé `facture-prete-<id>`). Jamais d'envoi sans son clic.
  Factures de fin de mois : `espaces_prive.facture_auto` / `facture_libelle` (fiche client), fonction SQL
  `preparer_factures_du_mois()` (pg_cron « factures-du-mois », dernier jour du mois 6 h UTC ; brouillons seulement,
  `factures.auto_mois` unique par client), puis « Émettre et envoyer » : numéro, PDF, envoi par `messagerie` depuis
  le Gmail de Lili, `envoyee_le`. Suivi : à encaisser, retard, relance (`relancee_le`), payée.
  Compte pro : fonction `banque` (Revolut Business, **clé API en lecture seule** créée par Lili dans la console API de
  Revolut, « Accounts : Read » + « Transactions : Read » ; l'ancien OAuth par certificat est déprécié par Revolut),
  `banque_liaisons.cle_api` jamais accordée au navigateur, `banque_operations` (catégorie et rapprochement modifiables
  par Lili, montant non), pg_cron « banque » toutes les heures. Rapprochement proposé quand un virement égale le TTC
  d'une facture émise. Migration `20261122210000_comptabilite.sql`, testée (droits.sql).
  **Lili a un compte Revolut PERSONNEL** (pas d'API Revolut pour ces comptes) : import du relevé CSV de l'application
  (`importer()` dans compta.js, en-têtes français ou anglais, opérations annulées ignorées, identifiant `csv:<sha1>`
  pour ne rien doubler ; migration `20261122220000_banque_import.sql` : Lili ajoute et retire ses opérations).
- **Espace client enrichi** (22/11/2026, migration `20261122230000_espace_client.sql`, testée) : bloc « Ce mois-ci »
  de l'accueil (`bilanClient` dans client.js : publications en ligne du mois, derniers chiffres partagés comparés sur
  les mêmes réseaux, prochain rendez-vous partagé) ; rubrique `#factures` (`V.facturesClient` : factures émises de
  son espace, politique `client_lit`) ; rendez-vous `partage` lus par la fonction `mes_rendez_vous()` (jamais les
  notes) ; PDF côté client : en-tête et destinataire par `piece_pour_pdf(table, id)` ; validation sur ordinateur :
  légende entière à côté de l'aperçu (`.valider-texte`). `publicationsVisibles()` filtre aussi par espace côté client.
- **Publication directe Instagram et Facebook** (22/11/2026) : fonction `meta` (Graph API v27.0, Facebook Login for
  Business avec jeton utilisateur ; appli Meta de type Entreprise utilisée par Lili seule = accès standard, sans
  validation par Meta ; Lili doit avoir un rôle sur l'appli). Secrets META_APP_ID, META_APP_SECRET, META_CONFIG_ID
  (`~/.lili/meta.env`, posés par le déploiement). Tables `meta_liaison` (jeton 60 jours), `meta_comptes` (Pages et
  comptes Instagram, jeton de Page jamais lisible du navigateur, `espace_id` associé par Lili), `diffusions` (une par
  publication et réseau, créée seulement par le clic de Lili ; pg_cron « meta » toutes les 5 min publie ce qui est
  arrivé à l'heure ; 3 essais puis erreur). Interface : `assets/vues/diffusion.js` (Réglages › Réseaux sociaux ;
  bloc « Publication en ligne » de la fiche : visuels convertis en JPEG au format Instagram, carrousel au format du
  premier visuel, déposés dans `<espace>/diffusion/`). Toutes publiées : statut « publiée » et `lien_en_ligne`.
  Migration `20261122240000_meta.sql`, testée.
  **Story à plusieurs visuels** (10/12/2026, la vidéo de la 2e slide ne partait pas) : une story Instagram par visuel,
  publiées dans l'ordre (`publierStories`) ; avancement dans `diffusions.conteneur` en JSON {i, c, ids} (vidéo en
  préparation reprise au passage suivant, une story déjà en ligne jamais republiée après une erreur) ;
  `meta_media_id` = identifiants séparés par des virgules. Vidéos à l'écran (`St.image`) : affiche = `apercu_chemin`,
  `#t=0.1` (Safari), fond sombre, case « vidéo » si le navigateur ne la décode pas ; aperçu de la fiche joué en boucle ;
  image d'aperçu des vidéos créée au dépôt (`vignetteVideo`).
  Identifiants de l'appli (App ID, clé secrète vérifiée auprès de Meta, identifiant de configuration) collés par Lili
  dans Réglages › Réseaux sociaux : table `meta_application` (clé secrète jamais lisible du navigateur, migration
  `20261122250000_meta_application.sql`, testée) ; à défaut, secrets META_*. **À faire (23/11/2026)** : créer
  l'appli Meta depuis le Chrome de Lili, connecté à SON Facebook (étapes affichées dans l'onglet), puis la relier.
- **Notifications de Lili par e-mail** (23/11/2026, demande d'Antonin) : `notifier` écrit à Lili (propriétaire la plus
  ancienne) un e-mail groupé sur 3 minutes, par client, avec un lien par nouveauté (idée, message, validation,
  commentaire, dépôt…), depuis sa boîte vers sa boîte ; en plus du Web Push. Pause en vacances ; coupure possible
  par `reglages.notifications.mail = false`. Pièces jointes : idée du client (`proposerIdee`, fichiers dans la
  médiathèque, dossier « Idées », rattachés à l'idée : politique `client_joint_idee`, migration
  `20261123100000_idees_pieces.sql`, testée) et messages (photos, PDF, documents). Accueil client sans le sommaire
  « Votre espace » (le menu de gauche suffit).
- **Pleine largeur** (23/11/2026, à la demande d'Antonin) : plus de largeur maximale sur `.page` ni `.rubrique-etroite`
  (seuls les éléments eux-mêmes gardent une taille : aperçus, bulles…). Messages (`V.rub_messages`) : conversation
  sur toute la hauteur (`.conv-*`), jours séparés, bulles groupées, photos jointes (médiathèque, dossier « Messages »).
- **Rappels URSSAF et TVA, Actualités** (03/12/2026, plan des besoins de Lili, étape 1) : fonction SQL
  `rappels_compta(jour)` (pg_cron « rappels-compta » 6 h UTC) : 7 j et 1 j avant la fin du mois (URSSAF du mois
  précédent) et avant chaque date de `reglages.compta.echeances_tva` (défaut 15 mai, 15 décembre, 15 février
  « validation de l'année »), une ligne `journal` sans espace (`compta.rappel`, `details.texte`) + notification à
  Lili ; `notifier` la pousse et l'écrit, même en vacances. `St.echeancesCompta(jours)`, bloc « À payer bientôt »
  d'Aujourd'hui (`St.blocEcheances`). Page `#actualites` (`V.actualites`, rubriques.js) : table `veille`, `espace_id`
  nul = lien général (Lili seule). Migration `20261203100000_rappels_compta.sql`, testée.
  Suite (04/12/2026) : titre et résumé de la page (`veille.titre`, `veille.resume`, migration
  `20261204130000_actualites_apercu.sql`, testée) lus par la fonction `apercu-lien` (Lili avec code ; http(s) vers une
  adresse publique seulement, 3 redirections, 6 s, 600 Ko ; aucune image rapportée). Partage depuis le téléphone :
  `share_target` du manifeste -> `partage.html` -> `#actualites?partage=1&lien&titre&note` (prérempli, rien n'est
  gardé sans « Garder ce lien ») ; Android et Chrome seulement (Safari iPhone n'a pas de cible de partage).
- **Tri des mails** (03/12/2026, plan des besoins de Lili, étape 2) : fonction `tri-mails` (pg_cron « tri-mails »
  toutes les 5 min) : conversations de la boîte de réception de moins de 3 jours, pas déjà triées, ni suivies ni
  répondues ; règles (`regle()` : corrections `mails_regles`, adresses des clientes, domaines connus, objet « facture »,
  onglet Promotions), puis Claude Haiku pour le doute (expéditeur, objet, extrait). Libellés Gmail Clientes, Factures,
  Administratif, Réseaux sociaux, Publicités ; **les mails triés restent dans la boîte de réception, les publicités
  vont à la corbeille Gmail** (30 jours ; demande d'Antonin du 03/12/2026, « pour que Lili ne soit pas perdue »).
  Lili : {action: trier | corriger {fil, categorie} (sort de la corbeille au besoin) | vider_publicites (anciennes
  publicités archivées)}. **Tri visible** (09/12/2026, Lili trouvait le tri invisible) : libellés en couleur dans Gmail
  (`COULEURS` : Clientes rouge, Factures vert, Administratif bleu, Réseaux violet, Publicités gris ; recolorés au besoin à
  chaque passage) ; factures, administratif, réseaux et publicités marqués comme lus (`MARQUES_LUS`), clientes et
  non classés restent non lus. Depuis le 10/12/2026 : passage toutes les 5 minutes (cron `2-59/5`, deployer.sh) et
  rattrapage unique des mails triés avant (14 jours, `reglages.tri_mails.rattrapage_lus`). Quota de Gmail par minute et par boîte (erreur 403 « Units per minute per user » vue le 10/12/2026 sur la page Mails) : `appel` (gmail.ts) et `g` (tri-mails) refont une demande refusée pour cette raison après 2, 5 puis 12 s (`limiteGmail`) ; lectures par paquets de 5 fils et de 10 libellés ; la page Mails le dit en clair (`messageErreur`). Vitesse (10/12/2026, « la boîte mail du studio est très lente ») : conversations et libellés lus en UN lot Gmail (`lotGmail`, gmail.ts : `/batch/gmail/v1`, 50 lectures par requête, lecture refaite seule si le lot ne la rend pas) au lieu de paquets de 5 ; la liste n'attend plus les dossiers (sauf onglet du tri) ; dernière liste de chaque onglet gardée en mémoire de la page (`M.cache`, `cleListe`, `depuisCache`) et affichée tout de suite, puis relue. Non lus regroupés en tête (10/12/2026, demande d'Antonin) : en page 1 des dossiers de réception (pas Envoyés, Brouillons, Corbeille, Indésirables ; pas avec le filtre « Non lus »), seconde lecture `is:unread` du même dossier ou onglet, placée en tête (`avecNonLus`, `M.nonLus`), titres `.mx-groupe` « Non lus · n » et « Déjà lus » ; un mail lu en cours de lecture reste à sa place jusqu'à la relecture suivante. **Quota revenu** (10/12/2026, après les non lus en tête : erreur 403 brute dans un message rouge) : les non lus (25 au plus) sont lus dans la MÊME demande que la liste ({action: fils, non_lus: true}, réponse `non_lus` = identifiants), chaque conversation lue une seule fois ; une conversation inchangée (même `historyId`) est reprise de la mémoire de la fonction (`MEMOIRE`, gmail.ts) sans redemander Gmail ; dans un lot refusé pour le quota, pause de 3 s avant de relire ; refus final = message clair `QUOTA` (code 429), jamais le texte de Google ; le navigateur traduit toute erreur dans `appel` (mails.js), une liste déjà affichée reste en place et la relecture automatique fait une pause de 2 minutes (`M.pauseJusqu`). Tables `mails_tries`,
  `mails_regles` (Lili avec code seule ; migration `20261203110000_tri_mails.sql`, testée). Interface : bandeau
  `bandeauTri()` et `ligneTri()` dans mails.js, `St.basculerTriMails`, Réglages › Mails et vacances
  (`reglages.tri_mails.actif`, `dernier_passage`).
- **Statistiques Instagram et Facebook** (03/12/2026, demande d'Antonin : « les mêmes statistiques poussées que
  Metricool », en temps réel, pour toutes les clientes ; pas d'API Metricool sans l'offre Advanced) : fonction
  `statistiques` (pg_cron « statistiques » à la 12e minute de chaque heure ; Graph API v27.0, droits
  instagram_manage_insights et read_insights) relève chaque compte de `meta_comptes` associé à une cliente :
  `stats_jours` (abonnés, portée, vues, interactions, gagnés / perdus, clics), `stats_medias` (publications, reels,
  carrousels, stories : Meta ne garde les stories que 24 h, d'où le relevé horaire), `stats_audience` (âge, genre,
  villes, pays, heures en ligne moyennées par jour de semaine), `stats_concurrents` (business_discovery, une fois par
  jour, historique des abonnés). Relecture complète à 6 h (Paris) ; le 1er du mois à 7 h, rapport du mois précédent
  dans `rapports` (source « meta », interne ; une ligne saisie à la main n'est jamais écrasée). Lili : {action:
  actualiser | concurrent | rapport}. Migration `20261203120000_statistiques.sql`, testée (Lili lit, seule la fonction
  écrit les chiffres, Lili ajoute / retire ses concurrents, client et Lili sans code : rien).
  Interface : `assets/vues/statistiques.js`, `#statistiques?periode=7|30|90` (toutes les clientes) et rubrique
  `#<slug>/statistiques?periode&reseau&tri` (tuiles comparées à la période d'avant, courbes, meilleures publications,
  formats, stories, public, meilleurs moments en heure de Paris, concurrents, « Rapport du mois »). Temps réel sur
  `stats_jours` et `stats_medias`. La cliente ne voit que le rapport que Lili partage.
  **Rattrapage de l'historique** (04/12/2026, migration `20261204110000_rattrapage_stats.sql`, testée) : à chaque
  passage horaire, chaque compte remonte
  20 jours de plus (jusqu'à 2 ans, arrêt après 21 jours de suite sans chiffre) et une page d'anciennes publications ;
  abonnés d'un jour passé recalculés à rebours (`abonnes_estime`). Colonnes `meta_comptes.rattrapage_*` (Lili lit
  le jour atteint et `rattrapage_fini`). Un refus passager de Meta (limite d'appels, panne) arrête le passage sans compter de jour
  vide (05/12/2026 : ces refus avaient arrêté Facebook fin octobre à tort ; migration `20261207100000_rattrapage_relance.sql`
  relance tous les comptes) ; nombre d'abonnés Facebook d'un jour passé lu par `page_follows`. Depuis le 05/12/2026, la remontée a son propre passage
  (pg_cron « statistiques-historique » à la 40e minute, {action: historique}, 120 s partagées entre les comptes, ordre
  tournant) : le relevé du jour de 7 comptes prenait déjà 77 s et ne laissait plus rien au passé. Périodes affichées : 7, 30, 90 jours, 6 mois, 1 an.
  **Statistiques ouvertes aux clientes** (09/12/2026, demande d'Antonin, migration `20261215110000_stats_clientes.sql`,
  testée) : interrupteur par cliente `espaces.stats_cliente` (éteint par défaut), Réglages › Espace des clientes
  (`ongletClientes`, reglages.js). Allumé : lien « Statistiques » dans le menu de la cliente, page `#statistiques` =
  `V.rub_statistiques` sans Actualiser, Rapport PDF, Rapport du mois ni concurrents. Politiques `client_lit` sur
  `stats_jours`, `stats_medias`, `stats_audience` (`stats_compte_ouvert`, rôle « client » seulement) ; comptes lus par
  `mes_comptes_stats()` (ni jetons ni erreurs de Meta ; `meta_comptes` reste fermé). Invités : rien.
  **Fiche d'une publication** (04/12/2026, demande d'Antonin) : clic sur une carte (meilleures publications, stories)
  -> `ouvrirMedia` (`St.ouvrirStatMedia`) : tous les chiffres de Meta comparés à la moyenne du compte (90 jours, stories
  entre elles), rang, portée / abonnés du jour, répartition des interactions, navigation des stories, légende entière
  (gardée jusqu'à 2 200 signes), « Ouvrir dans le studio » si `publications.lien_en_ligne` correspond.
  **Rapport PDF** (même jour) : `assets/vues/stats-pdf.js`, bouton « Rapport PDF » de la rubrique d'une cliente :
  période, réseau, mot de Lili ; page A4 en HTML aux couleurs (`St.foncee`) et au logo de la cliente (couverture,
  l'essentiel et phrases de bilan, évolution, meilleures publications, formats, public, meilleurs moments), imprimée
  dans un cadre caché (« Enregistrer au format PDF », nom de fichier = titre). `St.rapportStatsHtml(e, n, res, mot)`
  pour vérifier ; outils partagés `St.stats` (statistiques.js). Rien n'est envoyé à la cliente.
- **Agents** (04/12/2026, plan des besoins de Lili, étapes 3 et 4 ; migration `20261204100000_agents.sql`, testée) :
  fonction `legendes` (pg_cron « legendes » 2 h UTC ; Claude Opus 5.5) : pour chaque « étiquette » (publication,
  story, événement Facebook (format `evenement`), photo de couverture) des 10 prochains jours en idée ou en création
  et sans légende, une légende proposée dans le ton de la cliente, rangée dans `propositions_legende` (Lili seule ;
  jamais écrite dans la publication sans son clic). Réglages `reglages.agents.legendes {actif, jours}`.
  `agents_passages` : trace de chaque passage (légendes, tri des mails, statistiques, brief du jour, rappels compta ;
  `noterPassage` dans `_partage/commun.ts`, `rappels_compta_passage()`). Interface : `assets/vues/agents.js`,
  onglet « Agents et dépenses IA » de Réglages (`#reglages?onglet=agents`, `V.agents` appelé par reglages.js ; plus dans le menu depuis le 07/12/2026, demande d'Antonin ; l'ancienne adresse `#agents` y renvoie) (budget, cartes des agents avec interrupteur et « Lancer maintenant », journal). **Ce qui est à relire n'est plus dans les Réglages** (09/12/2026, demande d'Antonin) : page `#idees` « Idées de l'IA » (`V.idees`, agents.js ; plus dans le menu de gauche depuis le 09/12/2026, demande d'Antonin : « ça ne sert à rien » ; page ouverte par son adresse, Réglages › Agents et notifications) = propositions de légendes et visuels, publications proposées pour le calendrier, veille à relire ; priorités, bloc d'Aujourd'hui et notification `agent.legendes` y mènent. Encadré
  « Légende préparée par votre agent » dans la fiche (`St.blocProposition`), ligne dans les priorités, bloc
  d'Aujourd'hui (`St.blocAgents`).
  **Visuels** (04/12/2026, migration `20261204120000_agents_visuels.sql`, testée) : pour une étiquette sans visuel,
  l'agent regarde jusqu'à 20 vignettes de la médiathèque de la cliente (pas encore utilisées d'abord, envoyées en
  base64 à Claude) et propose `media_ids` + `media_raison` ; `texte` vide si l'étiquette a déjà sa légende. Lili
  retire une photo d'un clic sur sa vignette, puis « Utiliser » rattache les visuels (`St.lierMedias`, publication.js).
  **Contenu** (04/12/2026, demande d'Antonin : « créer les publications de A à Z à partir du titre de la carte » ;
  migration `20261204150000_agent_contenu.sql`, testée) : pour un carrousel, reel, vidéo, story ou post sans
  `publications.script`, l'agent propose aussi le contenu (`propositions_legende.script` : texte de chaque visuel,
  déroulé plan par plan, texte et sticker de la story, texte sur le visuel), repris dans `script` par « Utiliser ».
  **Lien d'une page** (10/12/2026, demande d'Antonin) : champ « Coller un lien » dans l'encadré de la fiche et à côté de
  « Préparer avec l'agent » (`champLien`, agents.js) ; {action: proposer, lien} : la fonction lit la page (`texteSite`,
  `_partage/site.ts` : https, adresse publique, 6 s, 9 000 signes), la donne à part entre balises `<page_source>` (balise
  retirée du texte de la page) avec la consigne de n'y voir qu'une donnée, et récrit la légende même si l'étiquette en a
  une (« Utiliser » demande avant de remplacer). Page illisible = erreur 422 dite à Lili. Haiku, quelques millièmes de $.
  Même champ pour un **texte collé** (10/12/2026, PR suivante) : une saisie sans espace qui ressemble à une adresse = lien,
  sinon texte ({action: proposer, texte}, 30 à 9 000 signes, même traitement que la page : `page_source` = « texte collé
  par Lili »). Champ `textarea` qui grandit ; Entrée envoie un lien, Cmd / Ctrl + Entrée un texte. Bouton à côté du champ
  (`blocLien`) et ligne seule quand l'étiquette a déjà légende et visuels.
  **Consigne de Lili** (10/12/2026, demande d'Antonin : « préciser à l'IA là où je veux en venir ») : second champ facultatif
  sous le lien ou texte (`champConsigne`, `ligneConsigne`, agents.js ; gardé par étiquette dans `consignesCartes`), envoyé en
  {consigne} (1 500 signes) et, depuis la carte d'une proposition, {precedente} (texte de la proposition, retouché ou non, `proposition_precedente` : la consigne la rectifie) ; la fonction le passe en `consigne_lili` de l'étiquette, que l'agent suit en priorité (règle dans
  `CONSIGNES`), et récrit la légende comme pour un lien. Une consigne seule suffit pour relancer l'agent.
  **Émojis** (10/12/2026, demande d'Antonin) : consignes `CONSIGNES` et `CONSIGNES_CAL` : 2 à 4 émojis par légende, adaptés
  au sujet, sauf si le brief de la cliente les refuse ; jamais dans le contenu posé sur les visuels.
  Fiche : bouton « Préparer avec l'agent » (`St.blocProposition`, {action: proposer}) dès qu'il manque légende,
  contenu ou visuels ; champ contenu affiché pour ces formats (`St.libelleContenu`). L'agent du calendrier remplit
  aussi `script` de ce qu'il crée.
  **Agent du calendrier** (04/12/2026, demande d'Antonin : « tout automatiser et prévoir les posts à l'avance » ;
  migration `20261204140000_agent_calendrier.sql`) : même fonction `legendes`, {action: planifier} (pg_cron
  « calendrier » le lundi de 1 h à 6 h UTC, chaque cliente active une fois tous les 5 jours, `reglages.agents.calendrier
  {actif, semaines: 3, fait}`). Il lit 8 semaines de publications (au moins 4), ce qui est déjà prévu, temps forts et
  opérations, la médiathèque, puis crée les publications manquantes des 3 semaines à venir : statut `idee`, interne,
  étiquette `agent-calendrier`, légende, visuels, note « Proposé par l'agent du calendrier ». Page Agents : « Proposées
  pour le calendrier » (Garder = `en-creation` sans l'étiquette, Écarter = corbeille), ligne dans les priorités.
- **Agent de veille** (04/12/2026, demande d'Antonin ; migration `20261205110000_veille_agent.sql`, testée) : fonction
  `veille` (pg_cron « veille » à 20 de chaque heure de 1 h à 5 h UTC ; clientes dont la veille a plus de `reglages.agents.veille.jours`
  = 14 jours (7 avant l'audit du 07/12/2026) ; Claude Opus 5.5 avec l'outil de recherche web d'Anthropic `web_search_20260209` (8 recherches) et `web_fetch_20260209` (5 pages lues pour vérifier), effort high, note de 1 à 5 (sous 3 : écarté), date de parution dans le résumé,
  position Lille). Pour chaque cliente : métier, brief, concurrents suivis, ce que Lili a gardé ou écarté ; liens
  récents (secteur, local, tendance, concurrent, inspiration, evenement) rangés dans `veille` avec `source = 'agent'`,
  `statut = 'proposee'`, `resume` (ce qui est intéressant), `idee` (l'idée à reprendre). Seules les adresses vraiment
  renvoyées par la recherche sont gardées ; un lien n'est proposé qu'une fois par cliente (index unique). La base
  refuse qu'une proposition ou un lien écarté soit partagé. Rubrique Veille : bloc « Votre agent de veille »
  (« Chercher maintenant » = {action: cliente}), Garder / En faire une publication / Écarter ; Actualités et résumés
  ne montrent que ce qui est gardé. Page Agents : carte « La veille », bloc « Veille à relire » ; bloc d'Aujourd'hui.
- **Actus des réseaux** (09/12/2026, demande d'Antonin : « Le Super Daily, indispensable à la réussite d'un bon CM », et
  « les trends Insta, TikTok et autres ») : même fonction `veille`, veille MÉTIER pour Lili, une fois par semaine
  (`reglages.agents.actus {actif, jours: 7, liens: 6, fait}`), dans le même lot différé de la nuit ({action: actus} =
  tout de suite, bouton de la carte « Les actus des réseaux »). Le serveur lit le flux RSS des épisodes
  (`https://lesuperdaily.com/feed/?post_type=episode` ; `/feed/` est vide), 10 derniers jours, 8 épisodes, 2 500 signes
  chacun (`superDaily`, regex, sans bibliothèque) ; Claude (Sonnet, `CONSIGNES_ACTUS`) en tire les nouveautés des
  plateformes et fait 4 recherches (2 lectures) sur les tendances (formats, sons, sujets) Instagram, TikTok et autres.
  Liens `veille` SANS cliente (espace_id nul : Lili seule), proposés, internes ; résumé précédé du réseau, idée suivie de
  « Pour : <clientes> ». Les liens du flux comptent comme trouvés (autorisés). Écrans : `St.actusProposees`,
  `St.listeActusProposees` (rubriques.js), bloc « Actus des réseaux » d'Idées de l'IA, en tête d'Actualités, ligne du bloc
  d'Aujourd'hui ; passages notés sous `veille` avec `details.actus` (`estActus`, agents.js). Les épisodes (titre, début
  du résumé) sont aussi donnés à la veille de chaque cliente (`actus_reseaux`), qui doit proposer au moins une tendance
  des réseaux. Pas de migration. Coût estimé (non mesuré) : 0,10 $ la semaine, environ 0,50 $ par mois.
- **Agent des réponses** (04/12/2026, demande d'Antonin ; migration `20261206100000_reponses.sql`, testée) : fonction
  `reponses` (pg_cron « reponses » toutes les 15 min) : pour chaque compte de `meta_comptes` associé à une cliente,
  commentaires des 7 derniers jours sans réponse du compte (Instagram `/{ig}/media` puis `/comments` ; Facebook
  `/{page}/published_posts` puis `/comments`) et messages privés (`/{page}/conversations?platform=instagram|messenger`,
  dernier message écrit par la personne) -> table `echanges` (Lili seule ; le navigateur corrige `reponse` et passe en
  `ignoree`, jamais en `envoyee` : déclencheur `echanges_garde`), puis Claude Opus 5.5 prépare la réponse dans le ton
  de la marque (brief, dernières légendes, réponses déjà envoyées ; `[à compléter : …]` plutôt qu'un fait inventé ;
  catégorie, conseil). Envoi seulement par {action: envoyer, id, texte} depuis la session de Lili (refusé s'il reste un
  `[à compléter`) : commentaire Instagram `/{commentaire}/replies`, Facebook `/{commentaire}/comments`, message
  `/{page}/messages` (`RESPONSE` jusqu'à 24 h après le dernier message de la personne ; `HUMAN_AGENT` jusqu'à 7 jours seulement quand
  Meta aura accordé la fonction Human Agent : constante `HUMAN_AGENT = false` dans la fonction et dans reponses.js,
  à passer à true ensemble (05/12/2026, erreur #100 sinon) ; au-delà, « Copier et ouvrir » l'application, et un
  rappel « Plus que n h » dans les 6 dernières heures). Répondu depuis l'application =
  `deja-repondu`. Échanges effacés après 90 jours (annoncé dans `confidentialite.html#meta`). Validation Meta (accès
  avancé + Human Agent) : dossier `docs/validation-meta.md`.
  **Photos et vidéos reçues** (04/12/2026) : pièces jointes des messages (`attachments`, `sticker`, `shares`, `story` ; repli sans ces
  champs si Meta les refuse) et des commentaires Facebook (`attachment`) dans `echanges.contexte.medias` [{type, url, apercu, nom}],
  rafraîchies à chaque relevé tant que l'échange est à faire (adresses du CDN de Meta qui expirent) ; `blocMedias` dans reponses.js
  (vignettes, vidéo lisible, « Aperçu expiré : voir sur … » sinon). Texte « [2 photos] » au lieu de « [photo, vidéo ou autocollant] ».
  **Envoi groupé** (04/12/2026, demande d'Antonin) : cases à cocher sur les échanges « prêts » (réponse non vide, sans
  `[à compléter`, moins de 7 jours), « Tout sélectionner », bouton « Répondre avec l'IA (n) » : une confirmation, puis
  {action: envoyer} l'un après l'autre (`envoyerGroupe`, reponses.js). Toujours sur le clic de Lili.
  Passage en parallèle (06/12/2026 : tout en file, il dépassait les 150 s de pg_cron) : 4 comptes, 5 publications et
  3 clientes à la fois (`parallele`) ; la tâche planifiée reçoit une réponse aussitôt et le passage continue en
  arrière-plan (`EdgeRuntime.waitUntil`).
  **Réponse automatique de la Page** (10/12/2026) : un message de la Page parti moins d'une minute après celui de la
  personne (réponse instantanée, message d'absence de Meta) ne compte pas comme une réponse (`AUTO_MS`) : la conversation
  reste à faire. Les erreurs des passages nomment le réseau (« messages Facebook », « messages Instagram »).
  **Pièces jointes des messages précédents** (10/12/2026, retour d'Antonin : « on ne voit pas les liens, images ») : chaque
  ligne de `contexte.avant` garde ses `medias` (4 au plus) ; le fil les montre (`blocMedias(x, liste)`), le libellé « [un autocollant…] »
  disparaît quand ils sont là ; adresses écrites dans les messages cliquables (`avecLiens`) ; lien partagé : nom + site.
  **Relances sous une réponse** (10/12/2026, retour d'Antonin : commentaires manquants) : un commentaire déjà répondu par
  le compte n'est plus clos pour de bon ; les réponses de la personne APRÈS la dernière réponse du compte (Facebook :
  `comments.limit(25)` du commentaire ; Instagram : `replies`) deviennent des échanges (`contexte.parent` = commentaire du
  haut, `contexte.avant` = le fil, montré sur la carte) ; envoi Instagram sous le commentaire du haut, Facebook sous la
  relance (repli sur le haut). Limites connues : commentaires des publicités non lus (droit Meta manquant) ; messages
  Instagram d'Aushopping refusés par Meta (« Timeout ») tant que l'accès avancé n'est pas accordé.
  **Pas de réponse automatique** dans cette version (plus tard, cas simples seulement, avec l'accord écrit de Lili).
  Droits Meta ajoutés à `meta` : instagram_manage_comments, pages_manage_engagement, instagram_manage_messages,
  pages_messaging (à cocher aussi dans la configuration Facebook Login for Business). Interface : `assets/vues/reponses.js`,
  page `#reponses?etat=a-faire|envoyees|ignorees&type=commentaire|message&client=<slug>` (lien « Réponses » de la barre
  latérale avec le nombre à faire, `St.reponsesAFaire`), carte « Les réponses » de la page Agents
  (`reglages.agents.reponses.actif`). Démonstration : échanges fictifs créés dans reponses.js.
- **WhatsApp de Lili** (10/12/2026, demande d'Antonin : « un onglet WhatsApp dans le dashboard de Lili » ; migration
  `20261224100000_whatsapp.sql`, testée) : SON numéro WhatsApp Business relié à la Cloud API de Meta en « coexistence »
  (l'appli du téléphone continue de marcher avec le même numéro ; messages écrits du téléphone reçus par le webhook
  `smb_message_echoes` ; historique de 180 jours et carnet repris une fois, à demander dans les 24 h : `smb_app_data`).
  Liaison : page `whatsapp-relier.html` + `assets/whatsapp-relier.js`, SEULE page qui charge un script tiers (SDK de Meta,
  Embedded Signup, `featureType: whatsapp_business_app_onboarding`) ; identifiant de configuration « WhatsApp Embedded
  Signup » collé dans la page WhatsApp (`meta_application.config_whatsapp`). Fonction `whatsapp` : GET = vérification du
  webhook (mot de passe tiré de CLE_SYNCHRO), POST signé `x-hub-signature-256` (clé secrète de l'appli) = webhook
  (messages, statuts, échos, historique, carnet, `account_update` PARTNER_REMOVED) ; Lili avec code : etat, config,
  relier (code -> jeton, `debug_token` si pas de waba_id, abonnement de l'appli `/{app}/subscriptions` et du compte
  `/{waba}/subscribed_apps`, PAS de `/register` en coexistence), synchro, envoyer, fichier, lu (accusé de lecture), media,
  proposer (Claude Haiku, agent « whatsapp » dans `ia.ts`, prioritaire), delier. Tables `whatsapp_liaison` (jeton jamais
  lisible), `whatsapp_contacts` (Lili change alias, cliente, non_lus, archive, epingle), `whatsapp_messages` (lecture
  seule pour le navigateur). Fichiers rapatriés dans le bucket `medias`, chemin `whatsapp/<numéro>/…` (Lili seule par
  `peut_lire_fichier`) ; types audio/ogg, aac, amr ajoutés. Page `#whatsapp?c=<numéro>&voir=toutes|non-lues|clientes|archivees&q=`
  (`assets/vues/whatsapp.js`, Lili seule, chargée par la meta `studio-lili-seule`, classes `wa-*`, `html.page-wa`), lien
  « WhatsApp » du menu avec le nombre de non-lus (`St.whatsappNonLus`). Envoi seulement sur le clic de Lili et dans les 24 h
  après le dernier message de la personne (sinon « Écrire depuis WhatsApp » = wa.me) ; pas de modèle payant. Pas de
  groupes. Coût : réponses gratuites jusqu'à 1 000 par mois et par numéro (puis tarif « utility » depuis le 01/10/2026).
  Démonstration : conversations fictives dans whatsapp.js. À faire par Lili / Antonin : voir REPRISE.md.
- **Laboratoire activable** (09/12/2026, demande d'Antonin : certaines personnes ne s'en serviront pas) : Réglages ›
  Apparence, carte « Laboratoire de montage » (`carteLabo`, reglages.js), et interrupteur des cartes Laboratoire et
  Semaines de l'onglet Agents ; `reglages.agents.laboratoire.actif` (vrai par défaut, pour tout le studio), lu par
  `St.laboActif()` (studio.js). Éteint : ni lien du menu, ni touche L, ni recherche, ni thème des tutoriels, page
  `#laboratoire` = « Le Laboratoire est éteint » ; ses fonctions (`laboratoire`, `semaine`) ne sont appelées que depuis
  ces pages, donc plus aucun appel. Rien n'est effacé. L'éditeur des visuels de la fiche reste (il emprunte du code au Laboratoire).
- **Retouche par ChatGPT** (09/12/2026, demande d'Antonin : « ChatGPT est bien meilleur que Claude » pour les retouches) :
  fonction `retouche` (Lili avec code ; {action: retoucher | etat}) -> API Images d'OpenAI (`POST /v1/images/edits`, JSON,
  `images: [{image_url: data:…}]`, modèle `gpt-image-2.6-sunburst`, secret `MODELE_RETOUCHE` pour changer, `input_fidelity`
  high seulement pour gpt-image-1 (refusé par les modèles 2.x, 09/12/2026 ; un réglage facultatif refusé est retiré puis
  la demande repart, 3 fois au plus), sortie JPEG 1024x1536 / 1536x1024 / 1024x1024 selon la photo). Clé `OPENAI_API_KEY` : `~/.lili/openai.env`, posée en
  secret par deployer.sh, jamais dans le dépôt. Seul appel à une IA hors de `ia.ts`, mais il en reprend `verifierBudget`
  (plafond IA du studio, réserve à 80 %) et `noterDepense` (`ia_depenses`, agent `retouche`, coût calculé sur les jetons :
  5 $ texte, 8 $ image en entrée, 30 $ image en sortie par million) ; plafond propre `reglages.agents.retouche.plafond`
  (4 $ par défaut), interrupteur `reglages.agents.retouche.actif` (carte « La retouche ChatGPT » de Réglages › Agents).
  Atelier photo (labo-photo.js) : outil « ChatGPT » (`retoucherIa`) : la photo d'origine réduite à 1 536 px part, le
  résultat est rangé dans la médiathèque (dossier Laboratoire, interne) et devient la photo de la retouche
  (`ph.original` garde l'ancienne : « Revenir à l'original », Cmd+Z). L'outil « Agent » (Claude : réglages, cadrage,
  textes) reste. Passages `agents_passages` agent `retouche` (migration `20261219100000_retouche_chatgpt.sql`, testée).
  Données : OpenAI n'entraîne pas ses modèles sur l'API par défaut, garde 30 jours pour les abus ; à inscrire au registre.
  **Second modèle : MAI-Image-2.7** (10/12/2026, demande d'Antonin : comparer avec ChatGPT ; 1er du classement de retouche
  d'Artificial Analysis en décembre 2026, environ 0,05 $ la photo contre 0,09 $) : même fonction `retouche`, `moteur: "mai"`
  -> fal.ai (`https://fal.run/microsoft/mai-image-2.7/edit`, en-tête `Key`, `image_urls` en data:, `sync_mode`, taille
  au même nombre de pixels que ChatGPT ; secret `MODELE_RETOUCHE_MAI` pour changer). Clé `FAL_KEY` dans `~/.lili/fal.env`,
  partagée avec la fonction `video` (studio vidéo), posée par deployer.sh. fal ne rend pas les jetons : coût ESTIMÉ (1 024
  jetons par mégapixel, 5 / 8 / 34 $ le million), noté dans `ia_depenses` (modèle `mai-image-2.7`), même plafond des
  retouches. Choix dans le formulaire (`options.moteur`, puces « Modèle de retouche ») et dans l'outil « Retouche IA » de
  l'atelier (puces ChatGPT haute / standard / MAI-Image) ; versions rangées avec `-chatgpt-` ou `-mai-` dans le nom.
  **Laboratoire = retouche des photos seulement** (09/12/2026, demande d'Antonin : « Lili ne se servira pas du reste », retouches
  « aussi bien que dans l'application ChatGPT ») : `photoSeule()` (laboratoire.js) masque les onglets réel, série et semaines
  (code gardé ; `reglages.agents.laboratoire.tout = true` les rend) et ne liste que les projets photo. ChatGPT allumé :
  « Retoucher avec ChatGPT » crée le projet sans passer par Claude (`retoucherProjet` : chaque photo envoyée à la suite,
  recette neutre au format « original », `ph.original` gardé) puis ouvre l'atelier ; plus de champ Format ; les exemples
  d'inspiration partent comme images de style (`exemples`, 3 au plus) ; qualité « high » par défaut (environ 0,09 $ la
  photo) ; budget des retouches affiché et modifiable sous le bouton (`budgetRetouche`). Dans l'atelier, l'outil « Agent »
  (Claude) disparaît pour ces retouches ; on enchaîne les demandes dans l'outil ChatGPT, comme dans l'application.
- **Studio vidéo Reels** (10/12/2026, demande d'Antonin : des Reels « d'une qualité incroyable », moins de 4 $ le Reel) :
  tout est décrit dans `docs/studio-video.md`. Page `#reels` (`assets/vues/labo-video.js`, lien « Reels IA », Lili seule,
  chargée par la meta `studio-lili-seule`, classes `rv-*`) ; fonction `video` (storyboard par Claude, agent « video » en
  Sonnet dans `ia.ts` ; clips par fal.ai derrière `VideoGenerationProvider`, `_partage/video/` ; montage Shotstack ;
  webhook fal signé, retour Shotstack à jeton, tâche « video » chaque minute ; fichiers rapatriés dans la médiathèque,
  dossier « Reels IA », interne). Modèles et prix dans `_partage/video/registre.json` (MiniMax H3 par défaut, 480p en brouillon et 768p pour le
  final ; Boreal retiré le 10/12/2026, absent du catalogue de fal ; existence et paramètres vérifiés par `--verifier`, MiniMax H3 « verifie » (essai réel du 10/12/2026 sur le Mac mini, clip fal + montage Shotstack stage réussis ; Shotstack a deux clés : Sandbox dans SHOTSTACK_STAGE_KEY, Production dans SHOTSTACK_API_KEY), les autres « a-verifier » tant que `outils/essai-video.mjs --oui` n'a pas tourné sur le Mac
  mini : api.fal.ai et shotstack.io sont bloqués depuis la session cloud). Tables `video_*` (migration
  `20261222100000_studio_video.sql`, testée) : la page lit, seule la fonction écrit, sauf `video_modeles` (modèle de
  montage de la marque). Plafonds `reglages.agents.video` {plafond_reel 3, plafond_jour 10, plafond_mois 40, actif},
  dépenses dans `video_depenses` (hors des 20 $ de Claude). Clés : `~/.lili/fal.env` (FAL_KEY, partagée avec la
  retouche par fal) et `~/.lili/shotstack.env` (SHOTSTACK_API_KEY, SHOTSTACK_STAGE_KEY, SHOTSTACK_ENV) ; noms dans
  `.env.example`. Tests sans réseau : `npm run test:video`.
- **Laboratoire** (04/12/2026, demande d'Antonin : « un onglet pour que je prompte Claude et qu'il monte les réels » ;
  migration `20261206110000_laboratoire.sql`, testée) : Claude Design et Claude Motion n'ont pas d'API (réservés à
  claude.ai), le studio fait donc le montage lui-même. `assets/vues/laboratoire.js`, page `#laboratoire` (touche L,
  lien de la barre latérale, Lili seule) et `#laboratoire?projet=<id>`. Table `labo_projets` (Lili avec code seule :
  consigne, `media_ids`, `recette`, `echanges`, `resultat_media_id`, `publication_id`). Fonction `laboratoire`
  ({action: monter | budget}, Claude Opus 5.5, sortie JSON imposée) : le navigateur tire jusqu'à 48 images réduites
  (12 par vidéo, `extraire` / `regarder`), l'agent rend une **recette** (plans {media, debut, fin, vitesse,
  mouvement, cadrage, transition}, textes à l'écran, look, conseil de musique, couverture, légende) ; photo :
  réglages, cadrage et texte par photo. Le navigateur joue la recette (`creerMoteur` : canvas, une vidéo par plan,
  horloge de la vidéo, transitions, textes dans les zones sûres) et l'exporte en temps réel (`captureStream` +
  `MediaRecorder`, MP4 si le navigateur le sait, sinon WebM). Tout se corrige à la main ; « Refaire avec l'agent ».
  Sorties : télécharger, ranger dans la médiathèque (dossier « Laboratoire », interne), « En faire une publication »
  (idée interne, étiquette `laboratoire`). Coût noté dans `agents_passages` (agent `laboratoire`, `details.cout`),
  plafond du mois `reglages.agents.laboratoire.plafond` (6 $ par défaut ; environ 0,40 $ le montage avec relecture, 0,05 $ la
  retouche). Limites dites dans la page : pas de musique du commerce (bibliothèque du studio à la place), l'agent n'entend pas le son, pas d'effacement
  d'objet. Démonstration : recette fabriquée sur place (`recetteDemo`).
  **Table de montage et atelier photo** (04/12/2026, demande d'Antonin : « comme CapCut », « comme Instagram pour
  les photos », « des musiques libres de droits ») : `assets/vues/labo-montage.js` (`St.laboMontage(p)`, plein écran
  sombre `html.labo-plein`, classes `lm-*` : onglets Médias / Texte / Musique / Agent, aperçu avec textes à glisser
  (`px`, `py`), inspecteur, pistes textes / plans / musique, aimant sur la tête de lecture, les coupes et les temps,
  annuler / rétablir, Espace, S, Suppr, Cmd+Z, Cmd+D, « Caler sur le rythme »), `assets/vues/labo-musique.js`
  (`St.laboMusique` : 8 boucles synthétisées dans le navigateur avec tempo connu, donc libres de droits ; import d'un
  fichier audio de Lili = média `document` du dossier « Musiques », identifiant `media:<id>`),
  `recette.musique.piste {id, debut, volume, fondu, bpm}` et `volume_origine` ; le moteur mélange musique et son
  d'origine à la lecture comme à l'export. L'agent choisit `musique.bibliotheque` et cale ses plans sur les temps.
  `assets/vues/labo-photo.js` (`St.laboPhoto(p)`, classes `lp-*`) : `photos[].calques` (texte, pastille, forme, logo,
  trait) dessinés par `St.laboCalques` à l'aperçu comme à l'export ; filtres `Lb.FILTRES`. Les musiques du commerce
  restent à poser dans Instagram ou TikTok.
  **Consigne au micro et relecture** (05/12/2026, demande d'Antonin : déposer dans le logiciel, expliquer par écrit
  ou à l'oral, l'agent monte, Lili corrige) : bouton « Dicter » (`Lb.micro`, reconnaissance vocale du navigateur) sur
  la consigne et dans les panneaux Agent. Pour une vidéo, l'agent travaille en deux passes : il monte (effort high),
  le navigateur tire jusqu'à 8 images du résultat (`apercusMontage`), puis il relit son montage et le corrige
  ({action: monter, relecture: true, apercus}) avant de le montrer. Coupure : `reglages.agents.laboratoire.relecture
  = false`. Coût estimé : environ 0,40 $ le montage (non mesuré avant le déploiement).
  **Montage professionnel** (05/12/2026, retour d'Antonin après le premier vrai montage : « trop simple ») :
  13 styles de texte (`STYLES`) et 16 animations (`ANIMATIONS`), mot entre étoiles = couleur d'accent (`composer`,
  `tracerTexte`), 12 transitions, effets d'entrée de plan (`EFFETS`), variation de vitesse (`RAMPES`, temps non
  linéaire : `dureePlan`, `sourceA`, `localA`, `tauxA`), ambiances de couleur (`AMBIANCES`, `look.ambiance`),
  habillage (`recette.habillage {bandes, progression}`). **Vraies musiques** : 14 morceaux CC0 (HoliznaCC0) dans
  `assets/musiques/` avec `catalogue.json` (tempo et premier temps mesurés : `bpm`, `decalage`) ; les coupes se
  calent seules sur les temps (`calerSurMusique`). **Bruitages** : 8 fabriqués dans le navigateur (`bruit:<id>`,
  labo-musique.js), `plans[].bruit`, pic du son aligné sur la coupe, mélangés à l'export. **Ma bibliothèque** :
  sons déposés par Lili (« Ajouter mes sons », plusieurs fichiers) dans son espace `lili-rouzier`, dossiers
  « Musiques » et « Bruitages » (moins de 16 s), privés, proposés pour toutes les clientes et à l'agent
  (`musiques` et `bruitages` envoyés par le navigateur). **Les sons de Pixabay ne vont jamais dans le dépôt** (sa
  licence interdit de les redistribuer). Agent : consigne de monteur (`METIER`), réflexion adaptative, jusqu'à
  96 images vues et 12 à la relecture ; coût estimé 0,60 à 0,80 $ le montage (non mesuré).
  **Dépôt des sons** (05/12/2026, demande d'Antonin : « dans la médiathèque, plus simple pour Lili ») : un son
  déposé par Lili dans la médiathèque (n'importe quelle vue) ou
  par « Ajouter mes sons » de la table de montage passe par `St.laboMusique.importer(fichiers, repli)` : espace
  `lili-rouzier`, dossier « Musiques » ou « Bruitages » selon la durée, interne.
  Médiathèque : onglet « Sons » (`?type=son`, médias dont `mime` commence par `audio/`, toujours affiché pour Lili ;
  sortis de l'onglet Documents), carte « Musique » ou « Bruitage », lecteur dans la fiche.
  **Musique de ce montage** (06/12/2026, retour d'Antonin : pas de bouton de dépôt général en bas du Laboratoire,
  la médiathèque est là pour ça ; il voulait le son de la publication en cours) : le bloc « Mes sons » est retiré.
  Formulaire du réel : ligne « Musique de ce montage » (`.labo-musique` : au choix de l'agent, sans musique, sons de
  Lili, morceaux du studio ; « Écouter » ; « Déposer un son depuis l'ordinateur » = `importer` puis choix de ce son),
  gardé dans `labo_projets.options.musique` (`aucune`, identifiant ou `media:<id>`). Au premier montage, `demander`
  n'envoie à l'agent que ce morceau (`musiqueVoulue`, tempo mesuré par `tempoVoulu`) et `imposerMusique` le pose
  dans la recette quoi qu'il rende ; « Refaire avec l'agent » garde ensuite la musique de la table de montage.
  Rien de changé dans la fonction `laboratoire`.
  **Séries de stories et exemples d'inspiration** (07/12/2026, retour d'Antonin : Lili avait obtenu mieux en demandant
  directement à Claude, et ses captures d'inspiration avaient été prises pour des médias à monter) : onglet « Série de
  stories » du Laboratoire, `assets/vues/labo-serie.js` (`St.laboSerie` : `lancer`, `vue`, `versReel`, `groupes`).
  Lili dépose ses vidéos ou photos, un **exemple d'inspiration** (zone à part du formulaire, aussi pour le réel et la
  retouche : 3 captures au plus, déposées, glissées ou collées, réduites à 768 px, gardées dans
  `labo_projets.options.inspirations` en base64, **jamais** dans la médiathèque ni dans `media_ids`) et le **lien de
  l'actualité** (`options.lien`, page lue côté serveur par `_partage/site.ts` `texteSite`, partagé avec `semaine`).
  Fonction `laboratoire`, type `serie` : l'agent voit les médias, les exemples (envoyés à part : `inspirations`) et le
  texte de la page ; il rend `{ titre, charte {accent, fond, couleur_titre, taille}, stories [{media, debut, fin, titre,
  texte, place, x, y, zoom}] }`. Le navigateur crée un projet `reel` par story (aucune migration), reliés par
  `options.serie = {id, rang, total, nom, charte, notes}` : table de montage, export et médiathèque marchent tels
  quels. Page `#laboratoire?serie=<id>` : toutes les stories côte à côte, titre et texte modifiés sur place, barre
  « Style de toute la série » (couleur, place, taille), « Exporter les n stories » à la suite, « Tout télécharger »,
  « Tout ranger ». Style de texte `liste` (« Étiquettes de story » : titre sur pastille de couleur, lignes sur bandes
  blanches, Poppins 700 / 800 hébergée dans `assets/polices/`, `tracerListe`). Démonstration : `serieDemo`.
  Le Laboratoire est revenu sur le grand modèle dans `ia.ts` (la PR 63 l'avait descendu ; la qualité du montage en
  dépendait) ; coût estimé non mesuré : 0,25 $ la série, 0,70 $ le montage.
  **Semaines programmées par thème** (06/12/2026, demande d'Antonin : « tu donnes un thème à l'IA et elle crée une
  semaine de programmation complète », pour toutes les clientes ; Metricool abandonné pour la programmation) : onglet
  « Programmer des semaines » du Laboratoire, `assets/vues/labo-semaines.js` (`St.laboSemaines` : `compo`, `vue`).
  Projet `labo_projets` de type `campagne` (migration `20261208100000_semaines.sql`, testée) : options {du, au, site,
  rythme {stories par jour, posts par semaine, formats}}, recette {semaines: [{debut, fin, theme, idee, publication_ids,
  cout}]}. Semaines du lundi au dimanche (la première part du jour choisi, au moins 3 jours). Fonction `semaine`
  (Lili avec code ; Claude Opus 5.5) : {action: themes} = un thème par semaine (plan de campagne, effort bas) ;
  {action: semaine} = stories et publications de la semaine (trois demandes en parallèle), visuels choisis parmi
  24 vignettes de la médiathèque (dossier ou nom proches du thème, pas encore utilisées, pas déjà prises par la
  campagne) ; texte de la page d'accueil du site de la cliente lu si Lili le donne (https, 6 s, 9 000 signes).
  La fonction n'écrit rien : le navigateur crée les étiquettes (idée, interne, étiquette `agent-semaine`, note
  interne), « Tout garder » = en création, « Marquer prêtes » pour une cliente sans validation, « Refaire »,
  « Écarter ». « Modifier la consigne » (06/12/2026, `modifierConsigne`) : nouveau texte, idées pas encore gardées à la
  corbeille (case cochée par défaut), nouveaux thèmes pour les semaines sans étiquette (ou semaine refaite s'il n'y en a
  qu'une) ; ce qui est gardé reste.
  « Reformuler avec l'IA » (07/12/2026, demande d'Antonin) : à côté de « Dicter », sur la consigne d'une nouvelle campagne
  et dans « Modifier la consigne » (`boutonReformuler`) : {action: reformuler, texte, espace_id, du, au} de la fonction
  `semaine`, Claude Haiku (agent `reformuler` dans `ia_depenses`), texte réécrit en rubriques sans rien inventer
  (`[à préciser : …]`), rien d'enregistré ; « Annuler » remet le texte d'avant.
  « Écarter ». Budget : agent `semaine` dans `agents_passages` (`details.cout`), plafond
  `reglages.agents.semaine.plafond` (8 $ par défaut ; environ 0,30 $ la semaine, 0,03 $ le plan, estimations non mesurées).
- **Éditeur des visuels façon Instagram** (06/12/2026, demande d'Antonin : « tout faire pour la publication, comme
  l'appli Instagram ») : `assets/vues/editeur-visuel.js`. `St.editeurVisuel(p, index, {outil, apres})` (crayon des
  Visuels de la fiche, « Éditer comme sur Instagram », « Poser ce texte sur le visuel ») : plein écran sombre (classes
  `lp-*` de l'atelier photo + `ev-*`), Texte (styles `Lb.STYLES`, `Lb.tracerTexte`), Stickers (`St.laboCalques`),
  Interactifs, Dessiner, Filtres, Réglages, Cadrer, Texte prévu (`St.calquesPrevus` lit `publications.script`,
  « Visuel N : … », lignes « Sticker : quiz « … » a / b (bonne réponse : b) »), Télécharger. Rangé dans
  `publication_medias.cadrage.habillage = {calques, reglages, source?, grave?}` (pas de migration ; positions en
  fractions du visuel cadré). `St.imageHabillee` colle texte, stickers et réglages dans l'image publiée (diffusion.js,
  jamais les interactifs) ; `St.habillerApercu` les montre dans les aperçus (communs.js). Vidéo : « Graver dans la
  vidéo » (canvas + MediaRecorder, temps réel) crée un nouveau média qui remplace l'original dans la publication
  (`habillage.source` garde l'original et ses calques, « Modifier les textes » le remet).
  **Stickers interactifs** (`t: "interactif"`, `genre`) : l'API de Meta ne publie aucun sticker de story (vérifié le
  06/12/2026). Publiés par `meta` : mention -> `user_tags` (stories, réels, photos) ; hors stories, sondage ->
  `poll_attachment` {option_a…d} ou invitation à commenter -> `is_comment_prompt_used` (« caption add-ons »,
  septembre 2026) ; si Meta les refuse, la publication part sans eux et `diffusions.erreur` le dit. Le reste :
  `rappels_publications()` (pg_cron « rappels-publications » toutes les 5 min, migration
  `20261209100000_rappel_stickers.sql`, testée) écrit `publication.a_publier` (interne) 15 min avant l'heure ; notifier
  pousse vers `#publier?id=<id>` (`V.publier`, Lili seule) : visuels prêts, « Ouvrir dans Instagram » (Web Share avec
  les fichiers + lien ou texte du sticker copié), stickers à poser avec image guide, « C'est publié ». Pour ces
  publications, Instagram n'est plus programmable par l'API (bloc « Publication en ligne », Programmation :
  « depuis le téléphone »). Pas d'automatisation non officielle de l'appli (règles d'Instagram, comptes des clientes).
  **Édition directe** (06/12/2026, demande d'Antonin) : la barre d'outils de l'éditeur est posée à côté de l'aperçu de la
  fiche (`St.outilsEditeur(p, index, apres)`, classe `.ev-barre` ; Lili seule) et un clic sur le visuel de l'aperçu ouvre
  l'éditeur (hors mode « Commenter le visuel ») ; `St.editeurVisuel(p, i, {lancer})` ouvre directement un outil.
- **Couverture d'un Reel** (10/12/2026, demande d'Antonin : « je ne peux pas mettre de photo de couverture ») : `assets/vues/couverture.js`.
  Bloc « Couverture du Reel » de la fiche (Lili seule, format reel dont le 1er visuel est une vidéo ; `St.blocCouverture`, classes `couv-*`) :
  « Choisir dans la vidéo » (curseur, image par image), « Déposer une image » (dossier « Couvertures »), « Depuis la médiathèque », « Retirer ».
  Gardé dans `publication_medias.cadrage.couverture` de la vidéo : {media_id} ou {temps} (s) ; pas de migration. À la programmation Instagram
  (`St.preparerCouverture`, diffusion.js) : photo -> JPEG 1080 x 1920 dans `<espace>/diffusion/<id>-instagram-couverture.jpg`, entrée
  `{type: "couverture"}` des médias -> `cover_url` ; image de la vidéo -> `offset_ms` sur la vidéo -> `thumb_offset`. Fonction `meta` : couverture
  retirée des médias (Facebook l'ignore), passée en extra du conteneur REELS (Meta refuse : publié sans, `diffusions.erreur` le dit).
  Doc Meta : cover_url l'emporte sur thumb_offset ; JPEG, 8 Mo, 9:16 conseillé (sinon recadré au centre). Changée après programmation = reprogrammer.
- **Cadrage des visuels par réseau** (04/12/2026, demande d'Antonin) : `assets/vues/cadrage.js`. Format attendu par
  réseau et format (`St.formatVisuel(p, reseau)` : Instagram 4:5, story / reel / TikTok 9:16, Facebook 4:5 (carrousel
  1:1, couverture 2,63:1, événement 1,91:1), LinkedIn 4:5 (article 1,91:1), Pinterest 2:3, Google 4:3). Sujet trouvé
  dans le navigateur (`St.sujet` : visages par `St.visages`, FaceDetector ou pico.js, sinon zone la plus nette),
  gardé par Lili dans `publication_medias.cadrage` ({point, formats} ; migration `20261204140000_cadrage.sql`,
  testée : le client lit, ne change pas). Aperçus cadrés (`St.cadrerImage` dans `zoneVisuel`), réglage à la main
  par format (`St.ouvrirCadrage`, bouton sur chaque vignette des Visuels : glisser, zoom, « Recadrer
  automatiquement »), et image publiée identique (`St.imageCadree` : diffusion.js prépare un jeu d'images par réseau
  et appelle `meta` une fois par réseau).
  **Photo entière** (06/12/2026, photos mal centrées en story) : format vertical (r < 0,7) et photo bien plus large
  (rapport > 1,3) = photo entière centrée sur un fond flou, comme Instagram (`cadreEntier`, cadre qui déborde de la
  photo, `entier: true` ; `St.peindreCadre` pour l'image publiée et l'éditeur ; classe `.fond-flou` dans les aperçus) ;
  bouton « Photo entière (fond flou) » / « Remplir le cadre » du cadrage (`formats[k] = {entier: true}`). Sans
  visage, le sujet estimé ne décale le cadre que de moitié. Signature : même détecteur (`St.trouverVisage`).
- **Instagram sans Page Facebook** (10/12/2026, demande d'Antonin : clientes dont Lili ne gère que l'Instagram ; identifiant +
  mot de passe refusé, interdit par Meta) : « connexion unifiée » de Meta, dans l'appli « Studio Lili » (choix d'Antonin : une
  seule appli). La « connexion Instagram » (graph.instagram.com, PR 164) n'est PLUS offerte aux applications créées en 2026
  (vu le 10/12/2026 dans le tableau de bord ; une appli d'essai a été créée pour rien). Configuration Facebook Login for
  Business « API Instagram (connexion unifiée) » : jeton d'utilisateur système sans échéance, comptes Instagram, autorisations
  instagram_basic, content_publish, manage_comments, manage_insights, manage_messages. Son identifiant est gardé dans
  `meta_application.ig_app_id` (colonne de la PR 164 réutilisée ; `ig_app_secret` ne sert plus). Fonction `meta` :
  {action: identifiants_instagram {config_id} | connecter_instagram (fenêtre facebook.com/dialog/oauth avec config_id,
  `prompt=login`, état préfixé `ig.`) | retirer_instagram (jeton effacé, `jeton_erreur` = « Compte déconnecté… », lu par le
  navigateur)} ; au retour, code échangé sur graph.facebook.com, comptes partagés lus par `/me/assigned_instagram_accounts`
  (repli : cibles de instagram_basic dans `debug_token`), une ligne `meta_comptes` par compte, `connexion` = instagram.
  Appels sur graph.facebook.com comme un compte relié par Facebook (`hoteGraph` ne choisit graph.instagram.com que pour un
  jeton « IG… », reste de la PR 164). Accès standard : seules les personnes qui ont un rôle dans l'appli peuvent relier un
  compte ; pour les clientes, l'accès avancé (examen Meta). Pas par cette connexion : concurrents (business_discovery passe
  par un compte relié par Facebook), messages privés (`MESSAGES_SANS_FACEBOOK = false` dans reponses). Interface : carte
  « Instagram sans page Facebook » de Réglages › Réseaux sociaux (`carteInstagramDirect`, diffusion.js), « Déconnecter »
  dans « Comptes et clients ».
- **Synchronisation Notion -> studio** (09/12/2026, demande d'Antonin : Lili travaille encore dans Notion ; « une option
  dans les réglages pour l'arrêter » ; « je ne veux pas de doublon de photo »). Fonction `notion` (API Notion version
  2025-09-03, clé d'intégration interne en LECTURE SEULE créée depuis le compte Notion de Lili, collée dans Réglages ›
  Notion, gardée dans `notion_liaison.cle` jamais lisible du navigateur) ; pg_cron « notion » toutes les 15 min si
  `notion_liaison.actif`. {action: relier | apercu (rien n'est écrit) | synchro | delier}. Bases trouvées par la
  recherche (`notion_bases` : genre calendrier, factures, clients, taches, absences ; cliente devinée par le chemin,
  corrigée par Lili ; `regles` = colonne CLIENT de Voice In, à poser depuis `~/.lili/import-espaces.json`). Chaque page
  reliée à sa ligne (`notion_pages`, valeurs Notion déjà reprises) : seul ce qui CHANGE dans Notion remplace le studio ;
  au premier rapprochement Notion fait foi pour une publication, la facturation d'une cliente n'est que complétée ;
  statut jamais ramené en arrière d'une publication publiée ; réseaux, étiquettes et visuels seulement ajoutés ; page
  supprimée dans Notion = corbeille du studio. Visuels : `medias.empreinte` (SHA-256 du contenu ; « taille:<octets> »
  au-delà de 60 Mo) et `medias.notion_fichier` ; un fichier déjà présent chez la cliente est seulement rattaché.
  `outils/empreintes-medias.mjs --ecrire` calcule toutes les empreintes d'un coup (`--doublons` liste les doublons
  existants). Interface : `assets/vues/notion.js` (`St.ongletNotion`). Migration `20261213100000_notion.sql`, testée.
  Limite : une page partagée depuis l'espace Notion de quelqu'un d'autre (« CAROLINE X LEADERKIFF ») n'est pas lisible
  par l'intégration de Lili.
  **Studio -> Notion** (09/12/2026, demande d'Antonin : « que les modifications du studio se mettent aussi à jour dans
  Notion ») : second interrupteur `notion_liaison.vers_notion` (éteint par défaut ; `vers_notion_depuis` posé par la base
  à l'allumage ; migration `20261218100000_vers_notion.sql`, testée). Chaque lien garde une photo du studio
  (`notion_pages.valeurs.studio` : titre, date, légende, voix off, format, statut, corbeille, médias) ; ce qui a changé
  depuis part dans la page Notion (`versNotionCalendrier` : statut vers l'option de la colonne STATUT trouvée par motif,
  case « Done ! » ; date sans heure si la page Notion n'en a pas ; photos ajoutées par l'envoi de fichiers de Notion,
  20 Mo au plus, celles déjà dans la page renvoyées telles quelles, jamais retirées ; corbeille du studio = corbeille de
  Notion). Publications créées dans le studio après l'allumage (hors idées des agents) : page créée dans le calendrier
  Notion de la cliente (`creerDansNotion`). Conflit (même champ changé des deux côtés entre deux passages) : le studio
  gagne. Éteint, la photo suit le studio sans rien envoyer. L'intégration doit avoir « Modifier le contenu » et
  « Insérer du contenu » ; sinon le passage le dit (`derniere_erreur`) et ne renvoie rien.
  **Presque instantané** (09/12/2026, demande d'Antonin ; migration `20261225100000_notion_direct.sql`, testée) :
  studio -> Notion : déclencheur `notion_pousser` (publications, publication_medias ; gestes d'une personne connectée,
  renvoi allumé) -> file `notion_a_pousser` + appel `net.http_post` de la fonction ({action: file}, adresse dans le
  coffre « url_notion » posé par deployer.sh) ; `traiterFile` attend 4 s que la saisie se calme, prend ce qui n'a pas
  bougé depuis 3 s. Verrou `notion_liaison.verrou` (un seul envoi à la fois : pas de photo envoyée deux fois). Notion ->
  studio : webhook de Notion (onglet Webhooks de l'intégration, événements regroupés par minute) sur la même fonction ;
  jeton de vérification gardé dans `notion_liaison.webhook_jeton` (une seule fois), signature HMAC vérifiée, puis un
  passage en arrière-plan (`relire` si un passage tourne déjà). Le passage des 15 minutes reste le filet. Photos et
  vidéos collées dans le corps d'une page Notion (blocs image / vidéo) reprises comme la colonne VISUEL. Notion arrondit
  `last_edited_time` à la minute : une page lue moins de 70 s après sa modification est relue (`valeurs.lu_le`).
  Tâche supprimée dans Notion (page de Deadlines ou case de NOTES & TO DO) = supprimée du studio (demande d'Antonin du
  09/12/2026) ; cochée ou « Terminé » = faite. Le 09/12/2026, 19 tâches absentes de Notion supprimées (copie privée
  dans `~/.lili/sauvegardes/`).
  **Notion = studio en permanence** (10/12/2026, demande d'Antonin) : page archivée dans Notion (`is_archived`, sortie des
  vues et de l'API des bases) traitée comme supprimée ; publication du premier import (`notion_id` « pub:… ») jamais reliée
  à une page = absente de Notion -> corbeille du studio ; page renommée avant d'être reliée : rapprochée d'une publication
  de l'import du même jour et du même format si elle est seule. Publications déjà en ligne gardées dans le studio
  (`GARDER_PUBLIEES`).
- **Idées de l'IA modifiables avant de les garder** (09/12/2026, demande d'Antonin) : `St.modifierIdee(p, apres)` (agents.js),
  fenêtre « Modifier l'idée » (titre, jour et heure, format, réseaux, visuels de la médiathèque, légende, contenu,
  hashtags ; rien n'est écrit avant « Enregistrer » ; « Enregistrer et garder » = `St.garderIdee`). Ouverte depuis
  les propositions de l'agent du calendrier (bouton « Modifier ») et chaque étiquette d'une semaine programmée (crayon).
  Fiche d'une idée de l'IA (`St.ideeAgent` : statut idée + étiquette agent-calendrier, agent-semaine ou laboratoire) :
  bandeau `St.bandeauIdee` avec Garder / Écarter. Légendes de la nuit : hashtags modifiables et « Choisir d'autres
  photos ». Choix dans la médiathèque partagé : `St.choisirVisuels(espace, ids, valider, titre)` (publication.js).
- **Programmation** (04/12/2026, étape 6) : `assets/vues/programmation.js`, `#programmation?jours=7|14|30&voir=a-faire|tout` :
  tout ce qui doit partir dans les prochains jours, toutes clientes, état par réseau (`St.etatDiffusion`, diffusion.js)
  et « Programmer » (`St.programmerDiffusion`, même confirmation que la fiche). Rien ne part sans le clic de Lili.
  Retirée du menu de gauche le 09/12/2026 (demande d'Antonin : « j'en ai pas besoin ») ; la page reste ouverte par son adresse.
- **Rapport du mois par un agent** (04/12/2026, demande d'Antonin ; migration `20261205100000_rapports_mois.sql`,
  testée) : table `rapports_mois` (une ligne par cliente et par mois : `mot`, `mot_agent`, `donnees` figées à l'envoi,
  `visibilite`, `envoye_le` posé par la base ; journal `rapport.envoye` -> e-mail aux clientes). La fonction
  `statistiques` (1er du mois, 7 h ; ou {action: rapport, espace_id, mois}) crée la ligne avec le mot proposé par
  Claude (`rapportsPdf`, jamais sur un rapport envoyé ni sur un mot écrit par Lili) et prévient Lili
  (`agent.rapports`). Rubrique Rapports (`V.rub_rapports`) : mot modifiable, « Voir le PDF », « Envoyer à la cliente »
  (`St.rapportMois.figer` = `St.stats.instantane`, puis partage des lignes `rapports` du mois) ; côté cliente
  « Télécharger le PDF » à partir des chiffres figés (`St.stats.avec`). Saisie à la main retirée (anciens chiffres
  en bas). PDF : `St.rapportMois.html(e, r)` (stats-pdf.js, mode mois).
- **Envoi groupé en validation et relances** (04/12/2026, « tout automatiser ») : `assets/vues/validation.js`.
  `St.envoiGroupe(espace|null, jours)` : publications en création ou à reprendre des 7, 14 ou 30 prochains jours
  (cochées si visuel ou légende), passées « à valider » d'un clic ; notifier regroupe en un e-mail par cliente.
  `St.relancer(espace)` : message prérempli et modifiable dans la conversation de la cliente (rubrique Messages,
  donc e-mail), pour ce qui attend depuis 3 jours ; plus proposée si Lili a écrit à la cliente depuis 3 jours.
  **Sans validation pour toutes les clientes** (09/12/2026, demande d'Antonin : « Lili sera autonome ») : `St.sansValidation`
  vrai par défaut, nouvelles clientes comprises ; exception par la case de la fiche, `reglages.validation.avec` = liste
  d'espaces qui valident (l'ancienne liste `sans` du 05/12 n'est plus lue). Ni envoi à valider ni relance, bouton
  « Marquer prête (sans validation) » dans la fiche ; « Envoyer à valider » de Programmation caché si aucune exception.
  Commentaires et messages avec les clientes inchangés.
  **Validation retirée partout** (10/12/2026, demande d'Antonin : « je suis autonome, enlève cette option partout ») :
  `St.sansValidation()` toujours vrai, `St.validationCliente()` toujours faux, case de la fiche retirée (la liste
  `reglages.validation.avec` n'est plus lue). Plus d'avertissement « Le client n'a pas validé » en programmant
  (diffusion.js), plus de chiffres ni de puces « À valider » / « À reprendre », statut proposé « Marquer prête » ; les
  anciens statuts `a-valider` et `modifs-demandees` s'affichent « En création » (`STATUTS`, puces, filtres). Brief du jour
  (fonction) : plus de publications « attendent le client » ni « à reprendre ». Base inchangée.
  Entrées : priorités d'Aujourd'hui (`St.pretesAEnvoyer`, `St.aRelancer`), page d'un client et Programmation
  (« Envoyer à valider »). Rien de nouveau côté base. Toutes les fenêtres (`St.fenetre`) ont une croix ;
  `fermerDehors` ferme au clic à côté (fiche d'une publication des statistiques).
- **Tutoriels** (04/12/2026, demande d'Antonin) : `assets/vues/tutoriels.js`, page `#tutoriels?video=<id>` (Lili seule, lien
  « Tutoriels » de la barre latérale, icône `lecture`) : vidéo avec chapitres cliquables, liste des vidéos (`TUTOS`) : publication, mails, factures, compta, statistiques, agents (et réglages), matin, reponses, veille, laboratoire, labo-photo, calendrier, mediatheque, clientes, programmation, espace-cliente, rapports, taches, labo-pro.
  **Menu par thème** (05/12/2026, demande d'Antonin : « un menu propre ») : `THEMES` (Pour commencer, Publier, Le Laboratoire, Échanger, Les agents, Gérer et mesurer ; une vidéo absente d'un thème tombe dans « Autres vidéos »), `#tutoriels?theme=<id>`, recherche, pastilles « Nouveau » (`nouveau: true`) et « Vue » (`studio-tutos-vus`, sur cet appareil) ; lecteur : précédente / suivante et « Dans le même thème ».
  **Vitesse de lecture** (05/12/2026, demande d'Antonin) : boutons x1, x1,25, x1,5, x2 sous la vidéo (`.tuto-vitesse`), choix gardé pour toutes les vidéos (`studio-tutos-vitesse`, sur cet appareil).
  Fichiers `assets/videos/<id>.mp4` et `<id>.jpg`, tournés en mode démonstration seulement (marques fictives : rien de
  privé dans le dépôt public). Voix off ElevenLabs, même voix que les vidéos Evoalys. Outils de tournage hors dépôt.
- **Mode simple retiré** (09/12/2026, demande d'Antonin) : le menu simplifié du 03/12/2026 (avec « Plus ») et le choix
  Simple / Complet de Réglages › Apparence n'existent plus ; un seul menu pour Lili, rangé en glissant les onglets.
  `St.modeSimple()` renvoie toujours faux (gardé pour les anciens appels).
- **Page Aujourd'hui** (refaite le 09/12/2026, demande d'Antonin ; même page en mode simple et complet, lili.js) :
  « Votre journée en bref », « Rappels importants » (`rappelsImportants` : URSSAF/TVA sous 15 jours, factures en retard
  ou du mois à envoyer, rendez-vous d'aujourd'hui et demain), puis « Avancement des publications » (`frise`, lili.js ; 09/12/2026, retour d'Antonin : « la même chose » que la
  chronologie de son Notion « Mon espace CM », « en plus beau » ; remplace la frise par bandes et les points) : un mois,
  une colonne par jour (initiale + numéro, week-ends grisés `.av-we`, jour J dans un rond rouge et trait rouge `.av-auj`),
  « ‹ mois / mois › ». Une ligne par cliente (publications des 60 derniers jours au moins), triée de la plus en retard à la
  plus en avance : une étiquette (`.av-carte`, nom en capitales, phrase « → 14 déc. » sur une ligne, « +n » = trous avant cette date, phrase entière au survol (étiquettes raccourcies le 09/12) ; ancien texte « programmé jusqu'au X » / « à programmer depuis
  le X ») posée au jour du DERNIER contenu programmé ou en ligne (`jusquOu` ; précision d'Antonin du 09/12 : « si Aushopping
  est programmé jusqu'au 10 décembre, l'icône au 10 décembre »), avec « · n à programmer avant » s'il reste des trous
  à venir avant cette date ; sans rien de programmé : « rien de programmé », la veille du jour J. Couleur (`ton-vert` 7 jours d'avance ou plus, `ton-orange` moins, `ton-rouge` en
  retard), pastille rouge = heure passée sans être en ligne ; au survol « n jours d'avance » DANS l'étiquette (09/12 : posé à côté du point il était coupé par les bords). Clic = espace de
  la cliente (`#<slug>`, depuis le 10/12/2026 ; avant : son calendrier du mois). Classes `av-*` (les `fr-*` restent à actualites.js); puis trois colonnes `fr-col` Cette semaine / Semaine prochaine / Dans deux
  semaines (`semaines`, 8 cartes puis lien vers le calendrier). Idées de l'IA non gardées exclues. Mise à jour
  seule par le temps réel (statut « publie » posé par la diffusion Meta ou la synchro Notion). Retirés : À faire en
  priorité, rangée des 7 jours, blocs agents, publications du jour, cartes des clients, agenda, tâches, commentaires.
- Espace « Lili Rouzier » (`#lili-rouzier`, 22/11/2026) : sa propre marque ; ses portraits (dossier Portraits, internes). HTML des mails dans un iframe isolé,
  images distantes bloquées jusqu'au clic ; le HTML envoyé est nettoyé côté serveur (`nettoyerHtml`).
- **Ma signature** (22/11/2026, comme Evoalys) : `assets/vues/signature.js`, en tête de Réglages › Signatures de mail.
  Photo (recadrée au carré dans le navigateur, anneau terre cuite dessiné en canvas ; initiales sans photo),
  **cadrée toute seule sur le visage** (03/12/2026 : `FaceDetector` du navigateur s'il existe, sinon pico.js MIT hébergé
  dans `assets/vendeur/pico/`, chargé à la demande, essayé droit et tête penchée ; visages de profil non trouvés =
  photo centrée), puis panneau « Recadrer » (glisser, zoom, molette, flèches, « Recentrer sur le visage »),
  informations (proposées depuis Entreprise), aperçu, « Copier pour Gmail » (HTML), « version image » (carte + bande
  d'avis en JPEG), « Télécharger en JPEG », « Utiliser pour les mails écrits dans le studio » (signature `s-carte-<id>`).
  Une par propriétaire : `reglages.signature_carte = {<id>: {...}}`. Images dans la table `signature_images` (privée,
  propriétaire avec code ; migration `20261122190000_signature.sql`, testée) servies sans connexion par la fonction
  `signature` (GET ?k=<clé de 64 hex>, une ligne par clé, nouvelle clé à chaque version) : Gmail les affiche, le
  stockage reste privé. Logo : `assets/marque/signature-lr.png` (adresse publique du site).
- Réglages (`#reglages?onglet=…`) : `assets/vues/reglages.js`, en onglets comme Evoalys (Entreprise avec fiche de
  complétude, Signatures de mail, Réponses types, Mails et vacances, Devis et signature, Assistant IA, Sécurité,
  Apparence). Clés de `reglages` : entreprise, signatures {liste, nouveau, reponse}, modeles_mail {liste},
  mails {annulation}, devis {validite}, vacances {actif, debut, fin, objet, message, bandeau, pause, gmail, temps_fort_id}.
- En vacances (`St.vacances`) : réponse automatique Gmail (droit `gmail.settings.basic`, demandé à la liaison de la
  boîte), bandeau chez les clients (temps fort « absence » sans espace, lisible par tous les clients), pause des
  notifications de Lili dans `notifier` (marquées traitées, gardées dans la cloche).
  Case « Ajouter ma signature » : la carte de Ma signature (`St.signatureCarteHtml()`, grisée tant qu'elle n'est pas
  enregistrée) part sous le message de la réponse automatique, nettoyée côté serveur (`messagerie`, champ `signature`).
- Devis signés en ligne, comme Evoalys : `assets/vues/devis.js` (#devis côté client, pavé de signature, puis code à 6
  chiffres reçu par e-mail), fonction `signer-devis` ({action: code} envoie le code depuis le Gmail de Lili, 10 min,
  5 essais, empreinte seule dans `devis_codes` illisible du navigateur ; {action: signer} vérifie) ; preuve : nom,
  signature PNG, adresse vérifiée et heure du code, date, IP, navigateur, empreinte SHA-256 du devis -> table `devis_signatures` ; le
  client voit les devis envoyés de son espace (politique `client_lit`) ; « Envoyer à signer » journalise `devis.envoye`
  (prévient les clients), la signature journalise `devis.signe` (prévient Lili). Migration `20261122100000_mails_devis.sql`.
- **Démonstration** : `?demo` (comme Lili) ou `?demo=<slug>` (comme la cliente de cette marque), données fictives de
  `assets/demo.js` (dates calculées autour d'aujourd'hui), rien n'est enregistré ; un sélecteur « Voir comme » est dans
  la barre latérale. Sert aussi à vérifier chaque écran avant mise en ligne.
- Entrée et coquille : `index.html`, `assets/app.js`, `assets/style.css`. `assets/marque.js` = LA constante du nom de
  l'outil, de la propriétaire, de l'assistant et des fichiers du logo. `MARQUE.site` (04/12/2026) : lien vers le site
  de Lili dans le menu de gauche (`lienSite` dans studio.js, nouvel onglet) : « Mon site » pour Lili, « Le site de Lili »
  pour les clientes ; https://lilirouzier.com/ (domaine branché le 04/12/2026). `assets/config.js` vide = mode aperçu
  (écrans visibles sans base ; `?ecran=code|enrolement|nouveau|app` pour en voir un).
- Entrée comme Evoalys : e-mail + mot de passe (ou lien par e-mail), puis **code à 6 chiffres** (Supabase MFA TOTP,
  QR code à scanner à la première connexion). Code obligatoire pour Lili et les invités, facultatif pour les clients
  (`app_metadata.role = "client"`, posé côté serveur). **Appareil de confiance** (22/11/2026, case
  cochée par défaut sous le code, pour tous les rôles) : plus de code sur cet appareil et ce compte pendant 30 jours
  (`studio.confiance` dans localStorage) ; sinon code redemandé après 30 min d'absence. « Verrouiller », « Changer de
  compte » et « Oublier cet appareil » (Réglages > Sécurité, `#compte`) retirent la confiance. Côté serveur,
  `sessions_inactivity_timeout` = 720 h : une session inutilisée 30 jours expire. 5 codes faux = déconnexion. Les politiques RLS de Lili exigeront `aal2` (étape 3).
- Application installable (`manifest.webmanifest`, `sw.js` sans cache) : bouton « Installer l'application » (Chrome,
  Edge : bureau du Mac ou du PC), astuce affichée sur iPhone (Partager › Sur l'écran d'accueil) et Safari Mac
  (Fichier › Ajouter au Dock).
  Le manifeste garde `"id": "/studio-lili/"` : avec `"./"`, Chrome le résout à la racine du domaine ar-conseil.github.io,
  le même que l'appli AR CONSEIL (/cockpit/), et les deux applis se confondaient (22 novembre 2026).
- Logo (piste « Didone » choisie le 21/11/2026, LR en Bodoni Moda, filet terre cuite) : `assets/marque/` ;
  `outils/logo/dessiner.py <polices>` vectorise les lettres (fonttools + uharfbuzz, dans un environnement Python à
  part), `outils/logo/icones.sh` rend les PNG avec Chrome sans écran. Les deux autres pistes restent dans
  `assets/marque/pistes/` (planche : `pistes/planche.html`).
- Aperçu local : `python3 -m http.server 8772 --bind 127.0.0.1` à la racine (le port 8771 est pris par un autre outil).
- `docs/import-notion.md` : plan de correspondance Notion -> studio et bilan de l'import ; `outils/import-notion.mjs`.
- Nouveau client depuis l'application (22/11/2026) : `St.nouveauClient(o)` dans rubriques.js (bouton « + » de la
  barre latérale à côté de « Clients », carte « Nouveau client » d'Aujourd'hui, et « Signé : créer son espace » des
  Prospects avec `o` prérempli) : nom, couleur, logo, réseaux, facturation interne ; adresse `#slug` libre calculée
  (hors `St.RESERVES`) ; ouvre ensuite `#<slug>/equipe` pour inviter. `St.clientsArchives()` (lien « Archivés (n) »)
  remplacé par la page **Clients** (`#clients?etat=en-cours|actif|pause|archive|tous`, `V.clients` dans rubriques.js :
  recherche, flèches = ordre de la barre latérale, Fiche, Équipe ; lien sur le titre « Clients » de la barre latérale).
  Fiche complète (`St.editerEspace`) : nom, métier (colonne `espaces.metier`, migration `20261122160000_fiche_client.sql`),
  état, couleur, logo et couverture (retirables), réseaux et `heures_defaut` par réseau, comptes des aperçus (table
  `comptes` : ajout, modification, retrait, rang), facturation interne avec contrat et note. Droits testés.
- Planning façon Notion (22/11/2026, pour les clients habitués à Notion comme Nhood / Aushopping Noyelles) :
  `assets/vues/planning.js`, `V.planning` (`#planning?vue=actualites|tableau|calendrier|galerie&act&mois&statut&q&client&ouvrir`,
  rubrique Lili `#<slug>/planning` = vue client exacte, sans rien d'interne), page latérale `St.ouvrirCote(p)`
  (propriétés, valider / demander une modification, visuels, légende, commentaires). `espaces.vue_client`
  (`classique` | `planning`, migration `20261122180000_vue_client.sql`, réglé dans la fiche) : `planning` = l'accueil
  du client est le planning. Aushopping Noyelles réglé sur `planning` le 22/11/2026.
  **Frise des actualités** (09/12/2026, demande d'Antonin : le Kanban de Notion était « le bordel » ; piste B de
  `maquettes/planning-cliente.html`, la piste C codée d'abord par erreur a été remplacée) : vue par défaut à la place du
  Kanban (`vue=kanban` y renvoie), `assets/vues/actualites.js` (`St.murActualites`, `St.editerActualite` ; classes `fr-*`
  et `act-*`). En haut, la frise du mois (même style que l'avancement d'Aujourd'hui depuis le 09/12/2026 : un jour par colonne, week-ends grisés, jour J en rond rouge et trait rouge `av-*` ; chaque actualité = trait du début à la fin, point au dernier jour et étiquette courte « nom → date » avec le nombre de visuels attendus, classe `fr-op` ; dates et texte au survol) (`mois=AAAA-MM`, « ‹ mois / mois › », au mois depuis le 09/12/2026 ; `sem` n'existe plus) : une bande
  par actualité (`operations`, colonne « ACTUALITÉ » de Notion), pastille rouge = visuels attendus ; un clic choisit
  l'actualité (`op`) : son texte (`operations.description`, écrit par Lili) et les colonnes filtrées. Puis trois colonnes
  (cette semaine, la suivante, celle d'après) : cartes bordées de la couleur de l'actualité, visuel ou case « Déposer ».
  À droite, « Vos dépôts » (photos déposées par la cliente, pas encore rattachées ; côté Lili « Déposés par la cliente ») :
  on les glisse sur une carte ou on clique pour choisir. Dépôt = médiathèque (dossier = nom de l'actualité) puis
  rattachement ; plusieurs fichiers = fenêtre « à quoi servent-ils ? ». Base : migration
  `20261216100000_actualites_cliente.sql`, testée (politiques `client_joint_visuel` / `client_retire_visuel` : son fichier,
  une publication qu'elle voit, ni programmée ni publiée ; journal `publication.visuel` -> Lili prévenue). Galerie : à venir d'abord, puis passées, sans visuel =
  carte de la légende ; listes longues par paquets (« Afficher n de plus »). Téléphone : date sous le nom, galerie à 2 colonnes.
- **Agenda** (10/12/2026, demandes d'Antonin : « un onglet agenda avec l'agenda personnel de Lili qui est connecté Apple Calendar », « elle doit pouvoir supprimer, ajouter, tout faire, et tout se synchronise sur ses agendas du téléphone », « inviter tous ses contacts (recherche automatique) pour des visios (lien créé automatiquement) ») :
  page `#agenda?vue=semaine|mois|liste&jour=` (`assets/vues/agenda.js`, chargée par la meta `studio-lili-seule`, lien « Agenda »
  du menu de Lili, classes `ag-*`). Le Calendrier de son iPhone affiche en fait son agenda GOOGLE (compte Gmail) : la fonction
  `agenda` lit et ÉCRIT le calendrier principal avec la boîte Gmail reliée de la propriétaire la plus ancienne (pseudo-agenda
  « google ») : {action: evenements, du, au} ; {action: creer, rdv} ; {action: modifier, id, rdv} ; {action: supprimer, id, prevenir}.
  Google renvoie tout seul les changements à l'iPhone et au Mac. Droit `calendar.events` (lecture et écriture, `_partage/google.ts`,
  depuis le 10/12/2026 ; avant : `calendar.events.readonly`) : Lili doit relier sa boîte une fois de plus, DEPUIS SA SESSION (bandeau
  `.ag-accord`, `autoriser()` -> `St.relierGmail`) ; sans ce droit la fonction répond 403 {relier: true} et la page reste en lecture.
  Fenêtre `editer(e, depart)` : titre, début / fin, toute la journée, lieu, invités (`St.champAdresses` de mails.js : clientes,
  contacts Google, Envoyés), case « lien de visio » = `conferenceData.createRequest` hangoutsMeet (`conferenceDataVersion=1`),
  notes, réponses des invités. Invitations et annulations envoyées PAR GOOGLE depuis le compte de Lili, seulement à son clic
  (`sendUpdates=all` s'il y a des invités, sinon `none`). Un rendez-vous où Lili est invitée (organisateur autre) reste en lecture ;
  un rendez-vous d'une série : seule cette occurrence change. Clic sur un créneau vide de la semaine = nouveau rendez-vous à la demi-heure.
  **Agendas partagés avec Lili** (10/12/2026, demande d'Antonin : « les autres agendas d'Antonin son mari qu'elle voit sur iPhone ») :
  droit `calendar.calendarlist.readonly` ajouté ; la fonction lit la liste des agendas du compte (`listeGoogle`, hors principal, 25 au plus)
  et leurs rendez-vous (`agendaGoogle(…, cal, "g:<id>")`), renvoyés dans `google.agendas` [{id, nom, couleur, affiche}] et
  `google.liste` (droit accordé ou non). Lecture seule (`partage: true` dans `tous()`), masquables par pastille. Même accord unique de Lili.
  En plus, facultatif : agendas iCloud par leur lien public, en lecture seule
  (table `agendas_externes`, migration `20261223100000_agendas_externes.sql`, testée : lien jamais lisible du navigateur,
  ajouté seulement par {action: ajouter}, hôtes iCloud / Google / Outlook seulement), lus par `_partage/ics.ts` (répétitions,
  fuseaux, EXDATE, RECURRENCE-ID ; tests `npm run test:agenda`). Rien des rendez-vous n'est gardé en base
  (5 min en mémoire de la fonction pour l'iCloud). Rendez-vous du studio (`S.rdv`) mêlés, modifiables. Pastilles = masquer un agenda sur
  cet appareil (`studio-agenda-masques`). Démonstration : ajouts et suppressions gardés dans la page (`M.demoAjouts`, `M.demoRetires`). Aucun appel à une IA.
- **Six onglets par cliente et page Brief cohérente** (10/12/2026, demandes d'Antonin : « simple pour mon client et moi », la carte « Brief et infos clés » menait à un brief vide sans les liens) : `groupesClient()` (studio.js, `St.groupesClient`) = Calendrier éditorial (calendrier, publications, vue de la cliente), Médiathèque (médiathèque, documents), Messages, Infos (brief, liens utiles, notes internes, équipe, partenariats), Statistiques (statistiques, rapports, veille), Facturation ; chaque rubrique porte son `groupe`, les adresses ne changent pas ; mini-menu et menu de gauche montrent les groupes, `sousOnglets` (lili.js, classe `.sous-onglets`) les rubriques du groupe. `St.infosCles(e)` (lili.js : comptes, liens utiles, contacts, note interne) sert à la carte de la fiche ET en tête de la page Brief. Brief vide : la carte dit « Brief à remplir » ; exemples des champs préfixés « Exemple : » et en italique gris.
- **Fiche de travail d'une cliente** (10/12/2026, demande d'Antonin : éviter le doublon avec la page Calendrier ; remplace le bloc « À programmer ») : `ficheTravail` (lili.js, classes `ft-*`), sous le sommaire de `V.client`. À gauche « À faire cette semaine » : publications des 7 prochains jours ni programmées ni publiées, hors idées de l'IA (`St.ideeAgent`), avec ce qui manque (sans visuel, sans légende, pas programmée) et le bouton « Voir son calendrier » (`#calendrier?client=<id>`). À droite : « À répondre » (dernier message de la conversation s'il vient de la cliente, commentaires de la cliente sans réponse de Lili, 5 au plus), « Brief et infos clés » (ton, cible, à éviter, objectifs, note interne, contacts de l'équipe, liens des comptes), « Suivi » (chiffres du mois, sans « À valider » ni « À reprendre » pour une cliente sans validation s'ils sont à 0, factures émises non payées). La prochaine date du sommaire exclut aussi les idées de l'IA.
- **Liens utiles d'une cliente** (10/12/2026, demande d'Antonin : « un onglet liens utiles dans lequel l'IA ou moi-même pourrions puiser ») : rubrique `#<slug>/liens` (`V.rub_liens`, `St.liensUtiles(espace)`, rubriques.js ; classes `lu-*`), Lili seule. Table `liens_utiles` (titre, adresse http(s), note, ordre ; migration `20261227100000_liens_utiles.sql`, testée : ni la cliente, ni l'invité, ni Lili sans code). Montrés dans « Brief et infos clés » de la fiche de travail, dans la recherche, et en puces sous le champ « Coller un lien » de la fiche d'une publication (`pucesLiens`, agents.js : un clic colle l'adresse). La fonction `legendes` les donne aux agents des légendes et du calendrier (`contexteEspace` : `liens_utiles` [{titre, adresse, note}], 20 au plus ; pages non lues). Même jour : carte « Planning » (« Ce que voit le client ») retirée du sommaire de la page d'une cliente (3 cartes) ; la rubrique Planning reste.
- Barre latérale : un second clic sur le client ouvert replie ses rubriques (`sousFermes` dans studio.js) ; on glisse un
  client pour changer l'ordre (`glisserClients` : souris dès 6 px, doigt après un appui de 0,35 s ; renumérote `espaces.ordre`).
- Page d'un client (`V.client`, lili.js) : sommaire éditorial (`sommaire()`, classes `som-*`) à la place des tuiles :
  quatre « unes » vivantes (prochaine date en grand, publications avec barre des statuts, prochaines lignes du
  planning, derniers visuels). « Le dossier » (table des matières des rubriques) retiré le 10/12/2026 (demande d'Antonin) : les rubriques restent dans le menu de gauche sous la cliente et dans le mini-menu des rubriques.
  Accueil du client : même sommaire (`sommaireClient()`, client.js) : Calendrier, Vos photos, Une idée ?, puis « Votre espace ».
- **Couverture reprise de Facebook** (09/12/2026, demande d'Antonin : la couverture de Noyelles n'était plus la bonne) :
  à chaque relevé horaire, `statistiques` lit `cover{id,source}` de la Page (`couvertureFacebook`) ; si la photo a changé,
  copie dans `medias` (`<espace>/couverture-facebook-<id>.jpg`, l'ancienne copie retirée) et pose `espaces.couverture_path`.
  `espaces.couverture_facebook` (vrai par défaut) : case de la fiche ; déposer sa propre couverture la décoche ; cochée à
  l'enregistrement = {action: couverture, espace_id} tout de suite. Migration `20261220100000_couverture_facebook.sql`, testée.
- Couleur de marque lisible : `Studio.foncee(couleur)` fonce une couleur trop claire jusqu'au contraste AA sous du texte
  blanc (variable CSS `--cf`, utilisée pour les boutons et pastilles ; `--c` reste la couleur d'origine pour les teintes).
- `outils/notion-analyse.mjs` : lit l'export Notion (`~/.lili/notion-export/`) et décrit sa STRUCTURE (bases, colonnes,
  valeurs des statuts, arborescence) sans recopier de contenu client. Sortie dans `~/.lili/` uniquement.
- `supabase/migrations/20261121100000_studio.sql` : tout le schéma, les fonctions de droits, les automatismes et le
  temps réel ; `20261121110000_stockage.sql` : fichiers (buckets `medias`, `livrables`, chemins `<espace_id>/...`).
  Ce que le client ne voit jamais est dans des tables à part (`espaces_prive`, `notes_internes`, `taches`, `temps`,
  `factures`, `devis`, `prospects`) plutôt que dans des colonnes : une politique ne filtre que des lignes.
  Droits : `est_proprietaire()` (rôle « proprietaire » ET jeton aal2 = code saisi), `role_dans(espace)`,
  `peut_lire(espace, visibilite)`, `peut_lire_publication(id)`, `partage_avec_moi(type, id)` pour les invités.
  Toutes renvoient vrai ou faux, jamais NULL (coalesce) : un NULL a déjà laissé passer un client chez un autre.
  Paramètres des fonctions SQL préfixés `p_` quand une colonne porte le même nom (sinon la colonne l'emporte).
  Un client ne change un statut que par `repondre_publication(id, 'valide' | 'modifs-demandees', message)`.
  Une version est figée à chaque passage « à valider » (c'est ce que le client compare). Facture émise : numéro
  suivant (suite de Notion : 92). Les automatismes qui imposent « partage » ne jouent que pour un client connecté
  (l'import et les fonctions serveur, sans personne connectée, décident eux-mêmes).
- Chargement (05/12/2026) : la base renvoie 1 000 lignes au plus par demande ; `medias`, `publications`,
  `publication_medias`, `commentaires`, `versions` sont lues par pages (`PAGINEES`, `toutLire` dans studio.js).
  Adresses signées par lots de 500.
- Tests des droits : `supabase/tests/droits.sql` (une transaction annulée, « ÉCHEC : … » au premier écart). En local :
  `npm test` (PGlite + `supabase/tests/supabase-local.sql`, imitation d'auth et de storage) ; en ligne : étape 3 du
  déploiement. Tout nouveau droit = un test qui le prouve, et un test qui prouve le refus.
- `outils/deployer.sh [--proprietaire <e-mail>]` : tests locaux, migrations (`~/.lili/migrations-appliquees`), tests en
  ligne, réglages de connexion (inscriptions fermées, TOTP, Google et Microsoft si `~/.lili/oauth.env`), fonctions,
  `assets/config.js` ; `--proprietaire` invite Lili et pose son rôle côté serveur.
- Connexion par Google ou Microsoft : boutons sur l'écran d'entrée ; seuls les comptes déjà invités entrent (même
  adresse e-mail), le code à 6 chiffres est demandé ensuite comme pour le mot de passe.

## Sécurité (21-22/11/2026)
- Double authentification vérifiée par la BASE : `role_dans()` ne renvoie rien à un invité sans code (aal2), ni à un
  client qui a activé son code sans l'avoir saisi ; `partage_avec_moi()` exige aal2. Clients : code facultatif (page
  `#compte`, `V.compte` dans reglages.js) ; Lili et invités : obligatoire. Migration `20261122120000_securite.sql`.
- Porte d'entrée (app.js) : champ piège invisible, refus de `navigator.webdriver` (navigateurs pilotés, agents d'IA),
  refus d'un envoi sans geste humain en moins de 1,5 s, attente croissante après 3 mots de passe faux ; chaque
  tentative suspecte est signalée à la fonction `garde` (table `securite_evenements`, adresse masquée + empreinte).
- La vigie (`vigie`, cron toutes les 10 min) : rafales d'échecs (IP, compte, codes), robots, connexion de Lili depuis
  une IP jamais vue en 60 jours, tables sans RLS / règles ouvertes à anon / stockage public (`vigie_controles()`),
  inscriptions ouvertes, fonctions sensibles qui répondraient sans connexion, suppressions en masse. Alertes dans
  `securite_alertes` (sans doublon 6 h), push + e-mail à Lili (même en vacances) ; état dans `reglages.vigie`.
  Affichage : Réglages > Sécurité (voyant, journal, « Lancer une ronde »), pastille sur le lien Réglages.
- Audit du 22/11/2026 (migration `20261122130000_audit.sql`, tests dans droits.sql) : un commentaire sur une
  publication interne reste interne dans le journal (ni notification ni e-mail au client) ; un client ne dépose qu'à
  `<espace>/<id>.<ext>` (vignette `<espace>/<id>-apercu.jpg`) ; déclencheur `garder_place` : hors Lili, ni commentaire
  ni média ne change de publication, d'espace, d'auteur, de visibilité ou de fichier. Adresses signées des fichiers
  renouvelées 15 min avant leur expiration (toutes les 5 min, images affichées mises à jour sans redessiner).
  Suite (migration `20261122140000_audit2.sql`) : `maj` / `enregistrer` / `supprimer` traitent « 0 ligne » comme un
  refus (état remis, message ; jamais pendant une saisie) ; temps réel : seules les tables qui ont bougé sont
  rechargées (`charger(tables)`, réponses les plus récentes seulement), pas de rendu tant qu'un champ tapé n'est pas
  envoyé (champs enregistrés tout seuls marqués `data-auto`) ; page Mails : Gmail relu à l'arrivée ou après 1 min ;
  verrouillage : fenêtres fermées, rédaction de mail masquée (`html.verrouille`) ; déconnexion = page rechargée ;
  « Verrouiller » masqué sans code ; `signer-devis` : essai pris d'un seul geste (`devis_prendre_essai`), 5 codes par
  heure, code à 6 chiffres exigé du client qui l'a activé ; présence en direct sur canaux privés (politiques
  `studio_presence_*` sur `realtime.messages`, vérifiées par `npm run recette`, 37 vérifications) ; Échap et
  « retour » ne quittent plus le site (`St.revenir`). Vérifié faux : un invité ne voit déjà pas les clients.
  Fin (migration `20261122150000_audit3.sql`) : droits techniques (truncate, references, trigger) retirés à anon et
  authenticated ; buckets limités à 35 types de fichiers ; un client ne dépose ni SVG ni HTML ni script ; `garde`
  plafonné à 600 traces par minute au total et adresse IP lue par `ipAppelant` (Cloudflare d'abord, vérifié : une
  adresse forgée est ignorée) ; clé d'état OAuth sans valeur de secours ; un client n'écoute pas les suppressions en
  temps réel ; mails reçus : règle de sécurité du cadre (img-src, styles et polices externes bloqués jusqu'au clic).
- Supabase : mots de passe fuités refusés (HIBP), `rate_limit_verify` 15, `rate_limit_otp` 10 (dans le déploiement).
- Anti-IA : balises robots (noindex, noarchive, noai, noimageai) sur toutes les pages, `robots.txt` refusant les robots
  d'IA connus ; la vraie barrière reste la connexion avec code (rien de privé n'est lisible sans compte).

## Secrets et données (règles absolues)
- Secrets dans `~/.lili/` (dossier en 700, jamais dans le dépôt) : `supabase.env` (SUPABASE_ACCESS_TOKEN,
  SUPABASE_PROJECT_REF), export Notion, notes. Seule la clé anon va dans `assets/config.js`.
- **Ne jamais lancer `supabase login`** : le CLI du Mac est connecté au compte du club (hvb-app). Le CLI n'est pas
  installé globalement : `npx --yes supabase@<version>` avec `SUPABASE_ACCESS_TOKEN` lu dans `~/.lili/supabase.env`.
- `ANTHROPIC_API_KEY` : secret Supabase uniquement.
- Aucune donnée client dans le dépôt ni dans les journaux en clair. Données de départ dans `.donnees/` (gitignoré).
- Données de démonstration : marques fictives uniquement, présentées comme telles.
- Jamais de publication sur un réseau social ni d'e-mail à un client sans un clic de Lili.
- Aucune suppression définitive sans confirmation ; corbeille de 30 jours pour publications et médias.

## Ordre de travail et état
1. Lecture du modèle + plan d'import Notion + ce fichier -> validation d'Antonin. **En attente de validation**
   (21 novembre 2026) : modèle lu, export analysé, plan rédigé, 9 questions ouvertes pour Lili en fin de plan.
2. Trois pistes visuelles (maquettes HTML statiques) -> choix. **Fait : piste « Papier » choisie le 21/11/2026** : `maquettes/`
   (Papier, Galerie, Atelier ; `maquette.html?piste=…&vue=aujourdhui|validation`, captures dans `maquettes/captures/`,
   marques fictives et photos Unsplash). Logos et couleurs des vrais clients trouvés en ligne : `~/.lili/logos-clients/`
   (hors dépôt), à valider.
3. Schéma Supabase complet + RLS + tests de droits. **Fait le 21/11/2026** (tests locaux au vert ; à rejouer en ligne au
   premier déploiement, dès que le projet Supabase existe).
4. Coquille, Aujourd'hui, Clients, Calendrier, Publication avec aperçus, validation client, commentaires épinglés, médiathèque.
   **Fait le 21/11/2026** (vérifié en démonstration sur ordinateur et téléphone : validation, demande de modification,
   bulle épinglée, glisser du calendrier). Pas encore : présence en direct, notifications (étape 5), grille Instagram,
   tâches en colonnes.
5. Temps réel (présence, commentaires, statuts), notifications e-mail et Web Push. **Fait le 21/11/2026**, plus la page
   Mails (Gmail de Lili). À faire par Lili : relier sa boîte Gmail (page Mails), activer les notifications sur ses
   appareils (cloche). Les e-mails aux clients partent dès que sa boîte est reliée.
6. Import réel des données Notion. **Fait le 21/11/2026** (`outils/import-notion.mjs`, rejouable : identifiants Notion et
   chemins de fichiers stables ; correspondance des clients privée dans `~/.lili/import-espaces.json`). Vérification de
   l'affichage sur les vraies données sans compte : `.donnees/extraire.mjs` puis `.donnees/reel.html?demo` (local, privé).
7. Brief, Veille, Partenariats, Rapports, Temps & facturation, Prospects, assistant IA. **Fait le 21/11/2026**
   (plus invitations des clients, tâches en colonnes, réglages, fiche client ; vérifié en démonstration ordinateur et
   téléphone, comme Lili et comme cliente). Clé Anthropic posée : brief du jour rédigé par Claude (vérifié en ligne).
8. PWA, page de connexion, page de confidentialité (RGPD, hébergement Supabase UE). **Fait le 21/11/2026** :
   page hors connexion gardée par `sw.js` (vérifiée dans Chrome serveur coupé), raccourcis du manifeste, bouton
   Afficher du mot de passe, `confidentialite.html` réécrite (prestataires dont Anthropic, durées, droits) avec les
   mentions légales lues dans `MARQUE.mentions` (`assets/marque.js`) : SIRET, adresse et e-mail de Lili à remplir.
9. Recette : espace « client démo » (marque fictive), parcours complets ordinateur et téléphone, tests RLS, Lighthouse > 90.
   **Fait le 21/11/2026** : `npm run recette` (`outils/recette.mjs`) prépare l'espace « Atelier Exemple
   (démonstration) » (`#client-demo`, archivé donc absent du studio de Lili) et son compte client sans mot de passe
   (`client-demo@studio-lili.invalid`), se connecte comme lui sur la base en ligne par lien magique vérifié par le
   script, fait 34 vérifications (voir, faire, et surtout ne pas pouvoir), puis remet tout dans l'état de départ.
   Parcours client vérifié sur le vrai site (validation, brief, messages ; ordinateur et téléphone) ; côté Lili,
   59 adresses en démonstration sans erreur ni débordement. Lighthouse en ligne (lighthouse@12.2.1) :
   accessibilité et bonnes pratiques 100 partout ; performance ordinateur 99-100, téléphone 87-94 selon l'essai
   (entrée, démo) et 98 (confidentialité). SEO 63 : plafonné exprès par `noindex` (espace privé). GitHub injecte un
   script anti-robot (adresses aléatoires sur ar-conseil.github.io) aux Chrome sans écran : il pèse sur les mesures,
   pas sur les vraies visites.
10. Guides : `docs/guide-lili.md` et « Comment valider vos publications ».
    **Fait le 21/11/2026** : `docs/guide-lili.md` (une semaine de travail, du code d'entrée à l'assistant) et
    `guide.html` (page du site pour les clients, liée dans leur barre « Comment ça marche », dans l'e-mail
    d'invitation et dans Réglages). À tenir à jour à chaque changement d'écran.

Après chaque étape : commit clair, mise à jour de ce fichier, note à Antonin (ce qui est fait, ce qu'il doit faire).

## Décisions
- 22/11/2026 : **Antonin a un compte propriétaire** (son adresse Google personnelle, entrée avec Google, code à 6 chiffres à la
  première connexion), à sa demande, accès complet comme Lili. Les fonctions qui désignent « Lili » prennent le
  propriétaire le plus ancien (Lili) : envois depuis sa boîte, vigie, notifier. Antonin (propriétaire
  secondaire) ne reçoit jamais d'e-mail de notification (cloche et appareil seulement) ; **Lili, oui depuis le 23/11/2026** ; la page Mails montre la boîte reliée
  par la personne connectée. Même jour : adresse de connexion de Lili alignée sur son compte Google
  (adresse avec le point, comme dans son compte Google : Gmail ignore le point, Supabase non).
- 21/11/2026 : **ce qui reste hors du compte de Lili, validé par Antonin** : la base Supabase (organisation « Lili Rouzier »
  du compte Supabase du club) et l'assistant (espace « Studio Lili » du compte Anthropic « Palomano Lille »). Seul le
  projet Google Cloud est à son nom.
- 21/11/2026 : **assistant dans son propre espace de travail Anthropic** « Studio Lili » (organisation « Palomano Lille »),
  limite de dépenses 15 $/mois (constatée à 40 $/mois le 07/12/2026) : la clé de l'assistant est seule dans cet espace, la limite ne touche donc ni le
  cockpit d'Antonin ni les autres outils de l'espace « Default ». Clé « studio-lili assistant » (expire le 01/12/2027)
  dans `~/.lili/anthropic.env` et en secret Supabase ; l'ancienne clé (espace Default) est désactivée. Invitation de
  Lili envoyée le 21/11/2026 depuis la boîte d'Antonin ; ses infos légales (SIRET, adresse, e-mail) sont demandées.
- 21/11/2026 : **e-mails de connexion par la boîte Gmail de Lili** : le service intégré de Supabase n'écrit qu'aux
  membres de l'organisation. Crochet Supabase « Send Email Hook » -> fonction `envoi-auth` (signature Standard
  Webhooks, secret `~/.lili/crochet-email`), qui envoie « mot de passe oublié », « lien de connexion » et changement
  d'adresse depuis la boîte Gmail reliée de Lili, à ses couleurs. Tant que la boîte n'est pas reliée, ces envois
  échouent proprement (« demandez un lien à Lili ») ; « Renvoyer un lien » (Équipe) reste la solution de secours.
  **Boîte reliée le 21/11/2026** (boîte Gmail de Lili, à la demande d'Antonin, par la même autorisation Google
  que le bouton de la page Mails) ; l'API Gmail a été activée dans le projet Google Cloud `studio-lili-515417` (désormais au compte de Lili)
  (elle ne l'était pas : erreur SERVICE_DISABLED). L'application Google n'est pas validée par Google : écran
  « application non validée » à chaque nouvelle autorisation, à passer par « Paramètres avancés ».
  Mentions légales et Réglages remplis le 21/11/2026 (SIRET, adresse de Hem, e-mail ; TVA FR16519399273 calculée
  depuis le SIREN, à vérifier par Lili).
- 21/11/2026 : **connexion Google** : projet Google Cloud « Studio Lili » (`studio-lili-515417`) ; **transféré le
  21/11/2026 au compte Google de Lili** (seule propriétaire, contact d'assistance et développeur ;
  Antonin retiré). Créé à l'origine avec le compte d'Antonin,
  client OAuth web (retours : `…supabase.co/auth/v1/callback` et `…/functions/v1/connexion-google` pour Gmail), clés
  dans `~/.lili/oauth.env`, activée dans Supabase. Passage « en production » à confirmer par Antonin (bouton refusé
  par la sécurité de l'agent) ; sinon seuls les utilisateurs test peuvent entrer avec Google. Microsoft : reporté
  (le bouton reste masqué tant que le fournisseur n'est pas actif, lu dans les réglages publics de Supabase).
- 21/11/2026 : **projet Supabase `studio-lili`** (ref `jilxunfapbtqtrgkxdha`, Paris eu-west-3, instance Micro) dans
  l'organisation « Lili Rouzier » du compte Supabase du club (adresse du club, voir les notes privées), passée au **plan Pro**
  (25 $/mois, plafond de dépenses actif) : le compte avait déjà ses 2 projets gratuits. Clé d'accès « studio-lili
  deploiement » limitée à ce seul projet (vérifié : elle ne voit que lui), sans expiration, dans `~/.lili/supabase.env`.
  Schéma déployé et tests des droits passés en ligne le 21/11/2026. Même jour, à la demande d'Antonin, les projets
  `hvb-app` (club) et `palomano-equipe` ont été transférés dans cette organisation Pro (environ 45 $/mois au total) ;
  le cockpit d'Antonin est sur un autre compte Supabase et n'a pas bougé ; Evoalys est chez Scaleway.
  Compte propriétaire de Lili créé (rôle « proprietaire » côté serveur et dans `personnes` ; son adresse e-mail est
  publiée dans les mentions légales à sa demande, `assets/marque.js`) ; lien d'invitation (24 h) dans `~/.lili/invitation.txt`. L'envoi d'e-mails intégré de
  Supabase ne sert que les membres de l'organisation : invitations et notifications aux clients demanderont un
  service d'envoi (étape 5). Mot de passe de la base généré par Supabase, non
  conservé (inutile : tout passe par l'API d'administration ; le régénérer dans le tableau de bord au besoin).
- 21/11/2026 : **les mails de Lili (Gmail) dans son cockpit**, comme la page Mails du cockpit d'Antonin (fonction
  `messagerie`, Gmail par OAuth). À faire à l'étape 5, avec le client OAuth Google qui sert aussi à « Continuer avec Google ».
- 21/11/2026 : dépôt local `~/studio-lili` (à côté de `~/cockpit`), branche `main` ; dépôt GitHub public créé.
- 21/11/2026 : **Lili est redevable de la TVA depuis octobre 2024** (factures à 20 %). Pas de mention « art. 293 B »
  (le brief de départ se trompait). Taux de TVA stocké par ligne de devis / facture.
- 21/11/2026 : export Notion reçu (`~/.lili/notion-export/`, 373 publications, 47 factures n° 42 à 91, 138 visuels).
  Plan de correspondance dans `docs/import-notion.md` ; correspondance client par client dans
  `~/.lili/import-notion-clients.md` (hors dépôt). Constats retenus pour le modèle : comptes multiples par espace
  (profils LinkedIn des dirigeants), opérations commerciales datées, étapes de création séparées du statut,
  clients qui proposent des idées, état de programmation calculé et non saisi.
- 21/11/2026 (réponses d'Antonin) : tout l'historique importé ; numéros de facture manquants sans importance (suite à 92) ;
  heure par défaut par réseau ; tâches perso non séparées ; seuils d'avance validés ; logos et couleurs des clients
  cherchés en ligne puis validés (`~/.lili/logos-clients/`) ; **brief du jour = agent automatique en continu 7 j / 7**
  (fonction serveur + pg_cron, comme Victor et Evoalys).
- 21/11/2026 : **entrée par code, comme Evoalys** (« mot de passe et code à 6 chiffres ») : connexion e-mail + mot de
  passe (ou lien magique), puis code à 6 chiffres d'une application d'authentification (Supabase MFA, TOTP). L'app
  s'installe sur le bureau et l'écran d'accueil (PWA). Logo de Lili : sobre et classe (`assets/marque/`).

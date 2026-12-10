# Studio vidéo Reels

Module demandé par Antonin le 10/12/2026 : produire des Reels verticaux (9:16) de bout en bout, du brief au MP4 prêt à
publier, aux couleurs de chaque cliente. Page `#reels` du studio (lien « Reels IA » du menu, Lili seule).

## Le parcours

1. **Brief** : cliente, sujet, ton, durée visée (15 à 60 s), nombre de plans, son d'ambiance, appel à l'action.
2. **Storyboard** : Claude (agent « video », Sonnet 5.5, dans le plafond IA de 20 $ du studio) écrit chaque plan :
   consigne vidéo en anglais, description de l'image de départ, texte à l'écran en français, durée. Tout se modifie
   à la main ; sans clé Anthropic, Lili écrit les plans elle-même.
3. **Images de départ** (facultatif, conseillé) : une image fixe par plan (Seedream 5.5, 0,03 $), ou une photo de la
   médiathèque de la cliente. On ne paie l'animation que pour les plans dont l'image plaît.
4. **Clips** : un clip IA par plan (fal.ai, file d'attente). « Régénérer ce plan » avec une autre consigne, un autre
   modèle ou une autre durée.
5. **Montage** : Shotstack assemble les clips en 1080 x 1920 (720 x 1280 en brouillon) avec sous-titres dans les zones
   sûres (14 % en haut, 35 % en bas, 6 % sur les côtés), logo de la fiche, musique de la médiathèque, fondus et carton
   final aux couleurs de la marque.
6. **Livraison** : le MP4 et sa miniature sont rangés dans la médiathèque de la cliente (dossier « Reels IA », Lili
   seule), lisibles et téléchargeables depuis la page.

Brouillon par défaut : modèle le moins cher, petite résolution, montage « stage » (gratuit, avec filigrane). La
« Version finale » utilise le modèle final en 768p (ou 2K en qualité « très haute ») et, si `SHOTSTACK_ENV=v1`, un
montage sans filigrane.

## Où est le code

| Quoi | Fichier |
|---|---|
| Tables, droits | `supabase/migrations/20261222100000_studio_video.sql`, tests dans `supabase/tests/droits.sql` |
| Interface des fournisseurs | `supabase/functions/_partage/video/fournisseur.ts` (`VideoGenerationProvider` : submit, submitImage, getStatus, getResult, cancel, estimateCost) |
| Registre des modèles et des prix | `supabase/functions/_partage/video/registre.json`, lu par `modeles.ts` |
| Coûts et plafonds | `supabase/functions/_partage/video/couts.ts` |
| Adaptateur fal.ai | `supabase/functions/_partage/video/fal.ts` (file d'attente, webhook signé Ed25519) |
| Shotstack | `supabase/functions/_partage/video/shotstack.ts`, montage : `timeline.ts` |
| Fonction serveur | `supabase/functions/video/index.ts` |
| Page | `assets/vues/labo-video.js` (classes `rv-*` dans `assets/studio.css`) |
| Tests (fournisseurs simulés, aucun appel réseau) | `outils/tests-video/video.test.mjs` : `npm run test:video` |
| Essai réel | `outils/essai-video.mjs` : `npm run essai-video` |

Tables (Lili seule, avec son code) : `video_projets`, `video_plans`, `video_rendus`, `video_depenses` en lecture seule
pour la page (seule la fonction `video` écrit : un coût, un statut ou une adresse de clip ne se réécrivent pas depuis le
navigateur) ; `video_modeles` (modèle de montage d'une marque) en lecture et écriture.

## Installation

1. Créer un compte sur fal.ai et sur shotstack.io (au nom de la règle des comptes racines), puis une clé API chacun.
2. Sur le Mac mini, dans `~/.lili/` (jamais dans le dépôt) :
   - `fal.env` : `FAL_KEY=...` (clé partagée avec la retouche photo par fal, s'il y a lieu) ;
   - `shotstack.env` : `SHOTSTACK_STAGE_KEY=...` (clé « Sandbox / stage » : essais gratuits avec filigrane),
     `SHOTSTACK_API_KEY=...` (clé « Production / v1 », ou la clé stage tant qu'il n'y a pas d'offre) et
     `SHOTSTACK_ENV=stage`, à passer à `v1` pour des versions finales sans filigrane. Shotstack donne une clé par
     environnement : les brouillons utilisent `SHOTSTACK_STAGE_KEY` si elle existe, sinon `SHOTSTACK_API_KEY`.
3. Essai réel, lancé par Antonin : `node outils/essai-video.mjs` (montre le coût, n'envoie rien), puis
   `node outils/essai-video.mjs --oui` (environ 0,05 $). Fichiers dans `~/.lili/essais-video/`.
4. Mise en ligne (accord écrit d'Antonin) : `zsh outils/deployer.sh` applique la migration, pose les secrets, déploie
   la fonction et la tâche planifiée « video » (relève chaque minute).

Le webhook de fal arrive sur `…/functions/v1/video?retour=fal` (signature vérifiée avec les clés publiques de fal) ;
le retour de Shotstack sur `?retour=shotstack&rendu=<id>&j=<jeton>` (jeton HMAC propre à chaque rendu). La relève de
chaque minute sert de filet : si un retour se perd, le résultat est quand même rapatrié.

## Coûts (tarifs publics relevés le 10/12/2026, à confirmer par l'essai réel)

| Modèle | Usage | Prix |
|---|---|---|
| MiniMax H3, `minimax/h3/*` | brouillon (480p) et final (768p) par défaut | 0,05 $/s en 480p, 0,06 $/s en 768p, 0,13 $/s en 2K, son compris |
| Kling 3.0 standard, `fal-ai/kling-video/v3/standard/*` | au choix | 0,084 $/s sans son, 0,126 $/s avec |
| Veo 3.1 Fast, `fal-ai/veo3.1/fast*` | au choix (disponibilité incertaine) | 0,10 $/s sans son, 0,15 $/s avec |
| Seedance 2.0 Fast, `bytedance/seedance-2.0/fast/*` | au choix | environ 0,24 $/s |
| LTX 2.3 Fast, `fal-ai/ltx-2.3/*/fast` | au choix | 0,06 $/s |
| Seedream 5.5 (image de départ) | images | 0,03 $ l'image |
| Shotstack | montage | « stage » gratuit avec filigrane ; « v1 » 0,20 $ la minute entamée |

Exemple : un Reel de 30 s en version finale (MiniMax 768p) coûte environ 1,80 $ de clips + 0,15 $ d'images + 0,20 $ de
montage, soit un peu plus de 2 $ ; en brouillon (480p, montage gratuit) environ 1,50 $. Le plus économique reste de
valider d'abord les images de départ (0,15 $ pour 5 plans), puis de n'animer que les plans retenus, directement en final.
Boreal (Creatify, 0,01 $/s) était prévu pour les brouillons mais n'est pas dans le catalogue de fal (vérifié le 10/12/2026).

**Plafonds** (`reglages.agents.video` : `plafond_reel`, `plafond_jour`, `plafond_mois`, `actif`) : 5 $ par Reel (brouillon, corrections et version finale compris ; 3 $ avant le 10/12/2026),
10 $ par jour, 40 $ par mois par défaut, en plus des 20 $ de Claude. Ils sont vérifiés par la fonction AVANT chaque
envoi payant (un lot entier doit passer). Chaque dépense est notée au lancement dans `video_depenses`, d'après le tarif
du registre : un essai qui échoue reste compté (par prudence, fal peut le facturer). Les relevés réels sont sur les
consoles de fal et de Shotstack.

**Garde-fous** : 3 essais au plus par plan (dont 2 automatiques après une erreur passagère), 15 min au plus par clip,
5 min par image, 15 min par montage ; au-delà, la demande est annulée chez le fournisseur.

## Ajouter un modèle

1. Lire sa fiche sur fal.ai (lien `llms.txt` de la page du modèle) : identifiants exacts (texte vers vidéo, image vers
   vidéo), noms des paramètres, durées permises, résolutions, prix. Ne jamais deviner un identifiant.
2. Ajouter une entrée dans `registre.json` (copier une entrée proche) : `points`, `duree` (`min`/`max` et `type`
   entier, decimal ou texte, ou `valeurs`), `champs` (noms des paramètres ; `ratio_avec_image: false` si le modèle
   refuse le format en image vers vidéo), `resolutions` {brouillon, final, haute}, `son` (toujours | option | jamais),
   `prix` par résolution {sans_son, avec_son}, `statut: "a-verifier"`, `doc`.
3. `npm run test:video`, puis `node outils/essai-video.mjs --oui --modele <id>` ; si l'essai passe, `statut: "verifie"`.

## Ajouter un fournisseur (autre que fal)

Écrire une classe qui respecte `VideoGenerationProvider` (fournisseur.ts), lui donner son nom dans le champ
`fournisseur` des modèles du registre, et la brancher dans la fonction `fournisseur()` de `video/index.ts`. Le reste
(plafonds, relève, rapatriement, montage) ne change pas.

## Modèle de montage d'une marque

Dans un Reel, bouton « Couleurs, logo et carton final » : couleur principale, couleur du texte, police (Roboto par
défaut ; pour une autre, déposer son fichier .ttf ou .otf dans la médiathèque de la cliente), sous-titres (place,
taille, fond, majuscules, animation), logo de la fiche (coin, taille), carton final (titre, sous-titre, durée,
couleurs), fondus, volumes. Gardé dans `video_modeles` pour tous les Reels de la cliente ; le titre de carton proposé
par Claude pour un Reel l'emporte.

## Limites connues

- Les identifiants et paramètres des modèles sont tirés de la documentation de fal (10/12/2026) mais n'ont pas encore
  été essayés : `api.fal.ai` et `shotstack.io` sont bloqués depuis la session cloud qui a écrit le module. D'où le
  statut « a-verifier » et le script d'essai.
- Veo 3.1 : arrêt annoncé puis démenti par Google à l'automne 2026 ; pas de version « Lite » sur fal.
- Pas de sous-titres tirés de la voix, pas de doublage, pas de musique du commerce (bibliothèque de Lili seulement).
- Les fichiers rendus par fal et Shotstack expirent : ils sont rapatriés aussitôt dans la médiathèque.
- Données envoyées : consignes en texte et, si choisie, une photo de la médiathèque (adresse signée valable 6 h). À
  inscrire au registre des traitements (fal.ai et Shotstack, sous-traitants hors UE).

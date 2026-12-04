# Validation Meta : répondre aux commentaires et messages depuis le studio

Mis à jour le 4 décembre 2026.

## Pourquoi ce dossier
Le studio sait déjà envoyer les réponses aux commentaires et aux messages privés Instagram et Facebook (page « Réponses »).
Deux limites viennent de Meta, pas du studio :

- **Messages privés Instagram** : tant que l'application « Studio Lili » n'a que l'accès standard, Meta peut refuser l'envoi à une
  personne qui n'a pas de rôle sur l'application, c'est-à-dire à presque tous les abonnés.
- **Délai de réponse** : 24 heures après le dernier message de la personne. Avec la fonction « Human Agent », ce délai passe à 7 jours.

Une fois l'accès avancé et la fonction Human Agent accordés par Meta, tout part du studio d'un clic de Lili, jusqu'à 7 jours.
Rien n'est à changer dans le studio : il essaie déjà ces envois et explique le refus de Meta quand il y en a un.

## Ce qu'on demande à Meta
Dans le tableau de bord de l'application, « Examen de l'application » › « Autorisations et fonctionnalités », demander
l'**accès avancé** pour :

| Autorisation | À quoi elle sert dans le studio |
|---|---|
| `instagram_manage_messages` | Lire et envoyer les messages privés Instagram des marques |
| `instagram_manage_comments` | Lire les commentaires Instagram et y répondre |
| `pages_messaging` | Lire et envoyer les messages Messenger des Pages |
| `pages_manage_engagement` | Répondre aux commentaires sur les Pages |
| `pages_read_user_content` | Lire les commentaires laissés sur les Pages |
| `instagram_basic`, `pages_show_list`, `pages_read_engagement` | Prérequis demandés par Meta avec les précédentes |

Et la **fonctionnalité « Human Agent »** (même page, rubrique « Fonctionnalités »).

Les autorisations de publication et de statistiques déjà utilisées restent en accès standard : Lili gère elle-même ces comptes.

## Avant de déposer (dans l'ordre)
1. **Mettre l'agent des réponses en ligne** (studio-lili PR #23, déploiement depuis le Mac mini) : la vidéo doit montrer le vrai fonctionnement.
2. **Vérification de l'entreprise** dans le portefeuille Meta Business de Lili (« Paramètres » › « Centre de sécurité » › « Vérification
   de l'entreprise ») : nom légal, adresse, téléphone, numéro SIRET, un justificatif (avis de situation au répertoire Sirene de l'INSEE,
   téléchargeable gratuitement) et une adresse e-mail ou un site au nom de l'entreprise. Compter quelques jours.
3. **Fiche de l'application** (« Paramètres de l'application » › « Général ») :
   - URL de la politique de confidentialité : `https://ar-conseil.github.io/studio-lili/confidentialite.html`
   - URL des instructions de suppression des données : `https://ar-conseil.github.io/studio-lili/confidentialite.html#suppression-donnees`
   - Icône 1024 × 1024 : logo LR (`assets/marque/icone.svg`, exporté en PNG 1024 dans les fichiers du projet : `studio-lili/reponses/icone-1024.png`)
   - Catégorie : « Entreprise et pages » ; adresse de contact : celle de Lili.
4. **Instagram** : sur chaque compte de marque, dans l'application Instagram, « Paramètres » › « Messages et réponses aux stories »
   › « Outils connectés » › activer « Autoriser l'accès aux messages ».
5. **Tourner la vidéo** (voir plus bas) avec un compte de test : par exemple le compte Instagram de Lili, et un second compte
   personnel qui commente et écrit.

Tout se fait depuis le Chrome de Lili, connecté à SON Facebook.

## Textes à coller (en anglais : les examinateurs de Meta lisent l'anglais)

**Présentation de l'application (« App verification details »)**
> Studio Lili is a private workspace used by one freelance community manager (the app owner) to manage the Instagram accounts and
> Facebook Pages of the small businesses she works for, with their consent. She is an admin of every Page and account connected.
> The app is not public: access requires her password and a 6-digit authenticator code. No data is sold, shared with third parties
> for advertising, or used for profiling.

**instagram_manage_comments** et **pages_read_user_content**
> The app lists the comments left under the recent posts of the Instagram accounts and Facebook Pages the community manager
> manages, so she can see in one place which comments still need an answer. Comments are shown only to her, and deleted from the
> app after 90 days.

**pages_manage_engagement** et **instagram_manage_comments** (réponse)
> The community manager writes or edits a reply to a comment in the app, then clicks "Envoyer" (Send). Only then does the app post
> the reply under the comment, as the business. Nothing is ever posted automatically.

**instagram_manage_messages** et **pages_messaging**
> The app shows the private messages received by the Instagram accounts and Facebook Pages she manages. For each message she reads
> the conversation, writes or edits a reply, and clicks "Envoyer" to send it as the business, within the 24-hour messaging window.
> No message is sent automatically, no promotional or unsolicited message is ever sent: the app only answers people who wrote first.

**Human Agent**
> Small businesses often ask questions that need a human check (availability, delivery, an issue with an order). The community
> manager answers them personally from the app; some answers need more than 24 hours because she has to check with the business
> owner. The HUMAN_AGENT tag is only used for these manual replies written and sent by her, within 7 days of the person's message.
> No automated message is sent with this tag.

**Instructions pour l'examinateur (« Test instructions »)**
> Access to the app is restricted to its owner (password and 6-digit authenticator code), and the connected accounts belong to real
> small businesses, so we cannot share credentials without exposing their customers' messages. The screencast shows the complete
> flow, from Facebook Login to a reply appearing on Instagram and Facebook.

Si Meta exige malgré tout un accès, ne jamais donner celui de Lili : prévoir alors un compte de démonstration à part (à préparer
ensemble), relié seulement à un compte Instagram de test.

## La vidéo (2 minutes environ, une par autorisation ou une seule montée en plusieurs parties)
Enregistrer l'écran du Mac (QuickTime ou Cmd + Maj + 5), en anglais ou avec des sous-titres anglais courts.

1. Ouvrir le studio, aller dans Réglages › Réseaux sociaux, cliquer « Relier Facebook et Instagram » : montrer la fenêtre de Facebook
   qui liste les autorisations, et l'accepter.
2. Montrer le compte de test associé à une marque.
3. Avec le second compte, sur le téléphone : laisser un commentaire sous une publication, puis envoyer un message privé.
4. Dans le studio, page « Réponses », cliquer « Relever maintenant » : le commentaire et le message apparaissent.
5. Modifier la réponse proposée, cliquer « Envoyer », confirmer.
6. Montrer sur le téléphone la réponse arrivée sous le commentaire, puis dans la conversation.
7. Refaire 3 à 6 sur une Page Facebook (commentaire et Messenger).

## Après la réponse de Meta
- Accordé : rien à changer. Lili clique une fois sur « Relier Facebook et Instagram » pour être sûre que les droits sont pris en compte.
- Refusé : Meta donne la raison ; on corrige (souvent la vidéo ou les textes) et on redépose. En attendant, le bouton « Copier » reste
  disponible dans le studio.

Délais habituels : quelques jours pour la vérification de l'entreprise, puis de quelques jours à deux semaines pour l'examen.
Sources : [commentaires Instagram](https://developers.facebook.com/docs/instagram-platform/comment-moderation),
[commentaires des Pages](https://developers.facebook.com/documentation/pages-api/comments-mentions),
[messages Instagram](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/features/send-message),
[règle des 24 h et Human Agent](https://developers.facebook.com/docs/messenger-platform/reference/send-api).

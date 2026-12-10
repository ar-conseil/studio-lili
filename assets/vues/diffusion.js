/* Publication directe sur Instagram et Facebook (22/11/2026), Lili seule.
   - Réglages › Réseaux sociaux : relier son compte Facebook (une fois), associer chaque Page et compte Instagram à
     un client ; étapes pour déclarer l'application Meta tant que ce n'est pas fait.
   - Fiche d'une publication : bloc « Publication en ligne » : publier maintenant, ou programmer à la date prévue ;
     état par réseau (programmée, en ligne avec le lien, erreur et « Réessayer »). Rien ne part sans ce clic.
   Les visuels sont préparés dans le navigateur pour Instagram (JPEG, format entre 4:5 et 1,91:1, 1440 px au plus),
   déposés dans le stockage privé (<espace>/diffusion/…) ; le serveur donne à Meta une adresse signée d'une heure. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S;
  var RESEAUX = [["instagram", "Instagram"], ["facebook", "Facebook"]];

  function liaison() { return (S.metaLiaison || [])[0] || null; }
  function compteDe(espaceId, reseau) { return (S.metaComptes || []).filter(function (c) { return c.espace_id === espaceId && c.reseau === reseau; })[0] || null; }
  function diffusionsDe(pubId) { return (S.diffusions || []).filter(function (d) { return d.publication_id === pubId; }); }
  function recharger() { return St.charger(["meta_liaison", "meta_comptes", "diffusions", "publications"]).then(function () { St.dessiner(false); }); }

  // ======================================================================
  // Réglages › Réseaux sociaux
  // ======================================================================
  St.ongletReseaux = function (q) {
    q = q || {};
    if (q.meta) {
      var okIg = /^ok-instagram/.test(q.meta), dejaFb = /déjà relié par Facebook$/.test(q.meta);
      St.signaler(q.meta === "ok" ? "Facebook et Instagram reliés : associez chaque compte à son client"
        : okIg ? "Instagram relié" + (q.meta.split(":")[1] ? " (@" + q.meta.split(":")[1] + ")" : "") + " : associez-le à sa cliente ci-dessous"
        : dejaFb ? q.meta + " : rien à faire" : "Liaison impossible : " + q.meta, !(q.meta === "ok" || okIg || dejaFb));
      history.replaceState(null, "", "#reglages?onglet=reseaux");
    }
    var li = liaison(), comptes = (S.metaComptes || []).slice().sort(function (a, b) { return (a.reseau + (a.nom || "")).localeCompare(b.reseau + (b.nom || "")); });
    var icones = { "Instagram et Facebook": "publications", "Comptes et clients": "personnes", "Instagram sans page Facebook": "publications" };
    var carte = function (titre, phrase, corps) {
      return el("section", { class: "bloc carte-reglage" }, [el("header", { class: "carte-reglage-tete" }, [el("span", { class: "pastille-ic" }, [St.icone(icones[titre] || "etincelle")]),
        el("div", {}, [el("h2", { text: titre }), phrase ? el("p", { class: "phrase", text: phrase }) : null])]), el("div", { class: "carte-reglage-corps" }, corps || [])]);
    };
    var relier = function () {
      if (St.X.demo) return St.signaler("Démonstration : la liaison se fait sur le vrai studio", true);
      St.appel("meta", { action: "connecter" }).then(function (r) { location.href = r.url; }, function (e) { St.signaler(e.message, true); });
    };
    var actualiser = function () {
      if (St.X.demo) return St.signaler("Démonstration : rien à actualiser");
      St.appel("meta", { action: "actualiser" }).then(function (r) { St.signaler(r.comptes + " comptes trouvés"); return recharger(); }, function (e) { St.signaler(e.message, true); });
    };
    var expire = li && li.expire_le ? Math.round((new Date(li.expire_le) - new Date()) / 86400000) : null;
    var blocs = [carte("Instagram et Facebook", li ? "Relié avec le compte Facebook de " + (li.nom || "Lili") + ". Le studio publie seulement quand vous cliquez « Publier maintenant » ou « Programmer »."
      : "Reliez une fois le compte Facebook qui gère les Pages et les comptes Instagram de vos clients : vous publierez ensuite directement depuis la fiche d'une publication.", [
      li && li.derniere_erreur ? el("p", { class: "alerte-texte", text: "Dernière erreur : " + li.derniere_erreur }) : null,
      li && expire != null && expire < 15 ? el("p", { class: "alerte-texte", text: expire > 0 ? "L'accord de Facebook expire dans " + expire + " jours : reliez à nouveau." : "L'accord de Facebook a expiré : reliez à nouveau." }) : null,
      el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [
        el("button", { type: "button", class: li ? "btn-texte" : "btn-plein", onclick: relier }, [St.icone("lien"), li ? "Relier à nouveau" : "Relier Facebook et Instagram"]),
        li ? el("button", { type: "button", class: "btn-texte", onclick: actualiser }, [St.icone("rafraichir"), "Actualiser la liste des comptes"]) : null])])];
    if (comptes.length) blocs.push(carte("Comptes et clients", "Associez chaque compte au client pour lequel vous publiez.", [
      el("ul", { class: "liste-comptes-meta" }, comptes.map(function (c) {
        var choix = el("select", { "aria-label": "Client de " + (c.nom || ""), onchange: function () {
          St.maj("meta_comptes", c.id, { espace_id: choix.value || null }).then(function () { St.signaler(choix.value ? "Associé à " + St.espace(choix.value).nom : "Association retirée"); St.dessiner(false); });
        } }, [el("option", { value: "", text: "Aucun client" })].concat(St.espacesActifs().concat(St.S.espaces.filter(function (e) { return e.slug === "lili-rouzier" && e.statut === "archive"; })).map(function (e) { return el("option", { value: e.id, selected: e.id === c.espace_id, text: e.nom }); })));
        var direct = c.connexion === "instagram", jours = direct && c.jeton_expire_le ? Math.round((new Date(c.jeton_expire_le) - new Date()) / 86400000) : null;
        var etatDirect = !direct ? "" : !c.jeton_expire_le ? " · déconnecté" : " · sans page Facebook";
        return el("li", {}, [c.photo_url ? el("img", { src: c.photo_url, alt: "", class: "meta-avatar" }) : el("span", { class: "meta-avatar vide" }),
          el("span", { class: "meta-nom" }, [el("b", { text: c.nom || c.identifiant || c.meta_id }), el("small", { text: (c.reseau === "instagram" ? "Instagram" : "Page Facebook") + (c.identifiant ? " · @" + c.identifiant : "") + etatDirect }),
            direct && c.jeton_erreur ? el("small", { class: "alerte-texte", text: c.jeton_erreur }) : null,
            direct && jours != null && jours < 7 ? el("small", { class: "alerte-texte", text: jours > 0 ? "Autorisation d'Instagram : encore " + jours + " jours. Reliez ce compte à nouveau." : "Autorisation d'Instagram expirée : reliez ce compte à nouveau." }) : null]),
          choix, direct && c.jeton_expire_le ? el("button", { type: "button", class: "btn-texte petit", text: "Déconnecter", title: "Le studio ne pourra plus publier ni relever ce compte. Les statistiques déjà relevées restent.", onclick: function () { retirerInstagram(c); } }) : null]);
      }))]));
    var ap = (S.metaApplication || [])[0] || null;
    blocs.push(carteInstagramDirect(ap, carte));
    // Les identifiants de l'application, collés par Lili (la clé secrète part au serveur et n'en revient jamais)
    var retour = (window.STUDIO_CONFIG || {}).url ? (window.STUDIO_CONFIG || {}).url + "/functions/v1/meta" : "https://<projet>.supabase.co/functions/v1/meta";
    var champId = el("input", { type: "text", inputmode: "numeric", value: ap ? ap.app_id || "" : "", placeholder: "App ID (que des chiffres)", "aria-label": "App ID" });
    var champSecret = el("input", { type: "password", autocomplete: "off", placeholder: ap ? "Clé secrète déjà enregistrée (laisser vide pour la garder)" : "Clé secrète de l'application", "aria-label": "Clé secrète" });
    var champConfig = el("input", { type: "text", inputmode: "numeric", value: ap ? ap.config_id || "" : "", placeholder: "Identifiant de la configuration", "aria-label": "Identifiant de configuration" });
    var enregistrer = function () {
      if (St.X.demo) return St.signaler("Démonstration : rien n'est enregistré", true);
      St.signaler("Vérification auprès de Meta…");
      St.appel("meta", { action: "identifiants", app_id: champId.value.trim(), app_secret: champSecret.value.trim(), config_id: champConfig.value.trim() })
        .then(function () { St.signaler("Application Meta enregistrée : vous pouvez relier Facebook et Instagram"); return St.charger(["meta_application"]); })
        .then(function () { St.dessiner(false); }, function (e) { St.signaler(e.message, true); });
    };
    var copier = function (t) { return el("button", { type: "button", class: "btn-texte petit", onclick: function () { navigator.clipboard.writeText(t).then(function () { St.signaler("Copié"); }); } }, [St.icone("copier"), "Copier"]); };
    var b = function (t) { return el("b", { text: t }); };
    blocs.push(carte(ap ? "Application Meta" : "La première fois : créer l'application Meta", ap ? "Enregistrée (App ID " + ap.app_id + "). Vous pouvez la modifier ici." : "Une seule fois, sur ordinateur, connectée à votre compte Facebook (environ 15 minutes). Elle n'a pas besoin d'être validée par Meta : vous êtes la seule à l'utiliser.", [
      ap ? null : el("ol", { class: "etapes-liaison" }, [
        el("li", {}, ["Ouvrez ", el("a", { href: "https://developers.facebook.com/apps/", target: "_blank", rel: "noopener", text: "developers.facebook.com/apps" }), " avec votre compte Facebook. La première fois, Meta vous inscrit comme développeuse : acceptez."]),
        el("li", {}, ["« Créer une app ». Nom : ", b("Studio Lili"), ", votre e-mail. Cas d'utilisation : cochez ", b("Gérer tout sur votre Page"), " et ", b("Gérer les messages et le contenu sur Instagram"), ". Portefeuille business : le vôtre, ou « pas maintenant ». Puis « Créer l'app »."]),
        el("li", {}, ["Dans le cas d'utilisation Instagram, choisissez la configuration ", b("avec Facebook Login"), " (pas « Instagram Login »)."]),
        el("li", {}, ["Menu ", b("Facebook Login for Business › Paramètres"), " : dans « URI de redirection OAuth valides », collez :", el("code", { text: retour }), copier(retour), " puis Enregistrer."]),
        el("li", {}, ["Menu ", b("Facebook Login for Business › Configurations › Créer"), " : nom « Studio Lili », type de jeton ", b("Jeton d'accès utilisateur"), ", et cochez les autorisations : ",
          el("code", { text: "pages_show_list, pages_read_engagement, pages_read_user_content, pages_manage_posts, business_management, instagram_basic, instagram_content_publish, instagram_manage_insights, read_insights, publish_video, ads_read" }),
          ". Notez l'", b("identifiant de configuration"), " affiché."]),
        el("li", {}, ["Menu ", b("Paramètres de l'app › Général"), " : copiez l'", b("ID de l'app"), " et la ", b("Clé secrète"), " (« Afficher »)."]),
        el("li", {}, ["Collez les trois ci-dessous, « Enregistrer », puis « Relier Facebook et Instagram » plus haut."])]),
      el("div", { class: "pile-serree" }, [champId, champSecret, champConfig]),
      el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [el("button", { type: "button", class: ap ? "btn-texte" : "btn-plein", onclick: enregistrer }, [St.icone("valider"), "Enregistrer"])]),
      el("p", { class: "aide", text: "La clé secrète est vérifiée auprès de Meta puis gardée sur le serveur : elle ne s'affiche plus jamais ici." })]));
    return el("div", { class: "pile" }, blocs);
  };

  // ======================================================================
  // Instagram sans page Facebook (10/12/2026) : « connexion Instagram » officielle de Meta, par une seconde application
  // (Meta n'admet qu'un type de connexion par application). Lili se connecte chez Instagram avec le compte de la
  // cliente ; le studio ne reçoit qu'une autorisation de 60 jours, renouvelée seule. Jamais de mot de passe ici.
  // ======================================================================
  function retirerInstagram(c) {
    St.fenetre({ titre: "Déconnecter @" + (c.identifiant || c.nom || "ce compte") + " ?", sous: "Le studio ne pourra plus publier sur ce compte ni relever ses statistiques et ses commentaires. Les chiffres déjà relevés restent. Vous pourrez le relier à nouveau.",
      actions: [{ texte: "Annuler" }, { texte: "Déconnecter", principal: true, action: function (fermer) {
        fermer();
        if (St.X.demo) { c.jeton_expire_le = null; St.dessiner(false); return; }
        St.appel("meta", { action: "retirer_instagram", compte_id: c.id }).then(function () { St.signaler("Compte déconnecté"); return recharger(); }, function (e) { St.signaler(e.message, true); });
      } }] });
  }
  function carteInstagramDirect(ap, carte) {
    var relie = ap && ap.ig_app_id, retour = (window.STUDIO_CONFIG || {}).url ? (window.STUDIO_CONFIG || {}).url + "/functions/v1/meta" : "https://<projet>.supabase.co/functions/v1/meta";
    var relier = function () {
      if (St.X.demo) return St.signaler("Démonstration : la liaison se fait sur le vrai studio", true);
      St.appel("meta", { action: "connecter_instagram" }).then(function (r) { location.href = r.url; }, function (e) { St.signaler(e.message, true); });
    };
    var champId = el("input", { type: "text", inputmode: "numeric", value: relie ? ap.ig_app_id : "", placeholder: "ID de l'app Instagram (que des chiffres)", "aria-label": "ID de l'app Instagram" });
    var champSecret = el("input", { type: "password", autocomplete: "off", placeholder: relie ? "Clé secrète déjà enregistrée (laisser vide pour la garder)" : "Clé secrète de l'app Instagram", "aria-label": "Clé secrète de l'app Instagram" });
    var enregistrer = function () {
      if (St.X.demo) return St.signaler("Démonstration : rien n'est enregistré", true);
      St.appel("meta", { action: "identifiants_instagram", app_id: champId.value.trim(), app_secret: champSecret.value.trim() })
        .then(function () { St.signaler("Application Instagram enregistrée : vous pouvez relier un compte"); return St.charger(["meta_application"]); })
        .then(function () { St.dessiner(false); }, function (e) { St.signaler(e.message, true); });
    };
    var copier = function (t) { return el("button", { type: "button", class: "btn-texte petit", onclick: function () { navigator.clipboard.writeText(t).then(function () { St.signaler("Copié"); }); } }, [St.icone("copier"), "Copier"]); };
    var b = function (t) { return el("b", { text: t }); };
    var confid = location.origin + location.pathname.replace(/[^/]*$/, "") + "confidentialite.html";
    return carte("Instagram sans page Facebook", relie
      ? "Pour une cliente qui n'a qu'un compte Instagram professionnel. Vous vous connectez une fois avec son compte, dans la fenêtre d'Instagram : le studio garde une autorisation, jamais le mot de passe. Publication, statistiques et commentaires ; pas encore les messages privés."
      : "Pour les clientes qui n'ont pas de page Facebook. Il faut une seconde application Meta, à créer une seule fois (environ 15 minutes, sur ordinateur, avec votre compte Facebook).", [
      relie ? el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [el("button", { type: "button", class: "btn-plein", onclick: relier }, [St.icone("lien"), "Relier un compte Instagram"])]) : null,
      relie ? el("p", { class: "aide", text: "Avant : le compte doit être « professionnel » ou « créateur » (appli Instagram › Paramètres › Type de compte), et ajouté à l'application (étape 6 ci-dessous). Prévenez la cliente : Instagram peut lui envoyer un code de sécurité." }) : null,
      el("details", { class: "etapes-details", open: !relie }, [el("summary", { text: relie ? "Créer l'application, ajouter un compte" : "Les étapes" }),
        el("ol", { class: "etapes-liaison" }, [
          el("li", {}, [el("span", {}, ["Ouvrez ", el("a", { href: "https://developers.facebook.com/apps/", target: "_blank", rel: "noopener", text: "developers.facebook.com/apps" }), " et « Créer une app ». Nom : ", b("Studio Lili Instagram"), ". Cas d'utilisation : ", b("Gérer les messages et le contenu sur Instagram"), ". Portefeuille business : ", b("Lili Rouzier"), "."])]),
          el("li", {}, [el("span", {}, ["Dans ce cas d'utilisation, choisissez la configuration ", b("avec la connexion Instagram"), " (« API setup with Instagram login »), pas « avec Facebook Login » : la première application reste telle quelle."])]),
          el("li", {}, [el("span", {}, ["Rubrique ", b("Autorisations"), " : ajoutez ", el("code", { text: "instagram_business_basic, instagram_business_content_publish, instagram_business_manage_comments, instagram_business_manage_insights" }), "."])]),
          el("li", {}, [el("span", {}, [b("Configurer la connexion professionnelle Instagram"), " : URL de redirection :", el("code", { text: retour }), copier(retour), " Rappel de désautorisation et demande de suppression des données : ", el("code", { text: confid }), copier(confid), "."])]),
          el("li", {}, [el("span", {}, ["Copiez l'", b("ID de l'app Instagram"), " et la ", b("Clé secrète de l'app Instagram"), " (dans le même cas d'utilisation : ce ne sont pas l'ID et la clé de l'application Facebook), collez-les ci-dessous, « Enregistrer »."])]),
          el("li", {}, [el("span", {}, ["Pour chaque cliente : rubrique ", b("Générer des jetons d'accès › Ajouter un compte"), ", connexion avec son compte Instagram. Puis ici « Relier un compte Instagram », même compte, et associez-le à la cliente dans « Comptes et clients »."])])])]),
      el("div", { class: "pile-serree" }, [champId, champSecret]),
      el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [el("button", { type: "button", class: relie ? "btn-texte" : "btn-plein", onclick: enregistrer }, [St.icone("valider"), "Enregistrer"])]),
      el("p", { class: "aide", text: "Aucun examen de Meta n'est nécessaire pour les comptes ajoutés à l'application. La clé secrète part au serveur et ne s'affiche plus jamais ici." })]);
  }

  // ======================================================================
  // Fiche d'une publication : « Publication en ligne »
  // ======================================================================
  St.blocDiffusion = function (p) {
    var cibles = RESEAUX.filter(function (r) { return (p.reseaux || []).indexOf(r[0]) >= 0; });
    if (!cibles.length) return el("p", { class: "aide", text: "Choisissez Instagram ou Facebook dans « Réseaux » pour publier directement depuis le studio." });
    var tel = St.aPublierTelephone && St.aPublierTelephone(p);   // stickers qu'Instagram refuse aux logiciels (editeur-visuel.js)
    var ds = diffusionsDe(p.id), lignes = cibles.map(function (r) {
      var c = compteDe(p.espace_id, r[0]), d = ds.filter(function (x) { return x.reseau === r[0]; })[0];
      var etat = tel && r[0] === "instagram" && !(d && ["programmee", "en-cours", "publiee"].indexOf(d.etat) >= 0) ? el("small", {}, ["depuis votre téléphone, pour poser les stickers · ", el("a", { href: "#publier?id=" + p.id, text: "ouvrir la page À publier" })])
        : !c ? el("small", { class: "alerte-texte", text: "aucun compte associé (Réglages › Réseaux sociaux)" })
        : !d || d.etat === "annulee" ? el("small", { text: (c.identifiant ? "@" + c.identifiant : c.nom || "") + " · pas encore programmée" })
        : d.etat === "publiee" ? el("small", { class: "ok-texte" }, ["En ligne " + (d.publiee_le ? St.ilya(d.publiee_le) : "") + " · ", d.lien ? el("a", { href: d.lien, target: "_blank", rel: "noopener", text: "voir" }) : null])
        : d.etat === "erreur" ? el("small", { class: "alerte-texte", text: "Erreur : " + (d.erreur || "inconnue") })
        : d.etat === "en-cours" ? el("small", { text: "Publication en cours…" })
        : el("small", { text: "Programmée le " + St.fmt(d.prevue_le, { weekday: "short", day: "numeric", month: "short" }) + " à " + St.hm(d.prevue_le) + (d.erreur ? " · nouvel essai (" + d.erreur + ")" : "") });
      var annuler = d && (d.etat === "programmee" || d.etat === "erreur") ? el("button", { type: "button", class: "btn-texte petit", text: "Annuler", onclick: function () { annulerDiffusion(p, r[0]); } }) : null;
      return el("li", {}, [el("span", { class: "diff-reseau" }, [St.pastillesReseaux ? St.pastillesReseaux([r[0]]) : null, el("b", { text: r[1] })]), etat, annuler]);
    });
    var possibles = cibles.filter(function (r) { var c = compteDe(p.espace_id, r[0]), d = ds.filter(function (x) { return x.reseau === r[0]; })[0]; return c && !(tel && r[0] === "instagram") && (!d || ["annulee", "erreur", "programmee"].indexOf(d.etat) >= 0); });
    var noteTel = tel ? el("p", { class: "aide bloc-telephone" }, ["Cette " + (p.format === "story" ? "story" : "publication") + " a des stickers qu'Instagram refuse aux logiciels (" + St.interactifsDe(p).filter(function (x) { return !x.api; }).map(function (x) { return St.nomInteractif(x.c.genre).toLowerCase(); }).join(", ") + "). " +
      (p.date_prevue ? "Vous recevrez une notification sur votre téléphone 15 minutes avant l'heure prévue : un bouton ouvre Instagram avec le visuel prêt et le texte du sticker copié." : "Choisissez une date : vous recevrez une notification sur votre téléphone un peu avant."), " ",
      el("a", { href: "#publier?id=" + p.id, text: "Voir la page À publier" })]) : null;
    var futur = p.date_prevue && new Date(p.date_prevue) > new Date();
    return el("div", { class: "bloc-diffusion" }, [lienStory(p, cibles, ds), noteTel, el("ul", { class: "liste-diffusion" }, lignes),
      possibles.length ? el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [
        futur && possibles.some(function (r) { var d = ds.filter(function (x) { return x.reseau === r[0]; })[0]; return !d || d.etat !== "programmee"; }) ? el("button", { type: "button", class: "btn-plein", onclick: function () { lancer(p, possibles, "prevu"); } }, [St.icone("horloge"), "Programmer le " + St.fmt(p.date_prevue, { day: "numeric", month: "short" }) + " à " + St.hm(p.date_prevue)]) : null,
        el("button", { type: "button", class: futur ? "btn-texte" : "btn-plein", onclick: function () { lancer(p, possibles, "maintenant"); } }, [St.icone("envoyer"), "Publier maintenant"])]) : null]);
  };
  // Lien d'une story (10/12/2026, Lili ne trouvait pas comment mettre un lien, ce que faisait Meta Business Suite).
  // L'API de Meta refuse tout sticker de story, lien compris (« Publishing stickers (i.e., link, poll, location) is not
  // supported », doc IG User Media, vérifié le 10/12/2026) : Business Suite est l'outil de Meta lui-même. Le champ pose
  // un sticker « Lien » sur le premier visuel (même rangement que l'éditeur, editeur-visuel.js) : la story passe alors
  // par le téléphone (notification 15 min avant, page « À publier » qui copie le lien). Une programmation Instagram
  // déjà faite par le studio (qui partirait sans le lien) est annulée.
  function lienStory(p, cibles, ds) {
    if (p.format !== "story" || !cibles.some(function (r) { return r[0] === "instagram"; }) || !St.habillageDe || !St.ecrireCadrage) return null;
    var ms = St.mediasDe(p.id), m = ms[0];
    var trouve = null;
    ms.forEach(function (x) { if (trouve) return; St.habillageDe(p.id, x.id).calques.forEach(function (c, i) { if (!trouve && c && c.t === "interactif" && c.genre === "lien") trouve = { m: x, i: i, c: c }; }); });
    var dIg = ds.filter(function (x) { return x.reseau === "instagram"; })[0];
    if (dIg && ["en-cours", "publiee"].indexOf(dIg.etat) >= 0) return trouve ? el("p", { class: "aide", text: "Lien de la story : " + (trouve.c.url || "") }) : null;
    if (!m) return el("p", { class: "aide bloc-lien-story", text: "Pour mettre un lien dans cette story, ajoutez d'abord son visuel (plus bas, « Visuels »)." });
    var url = el("input", { type: "url", class: "champ", placeholder: "https://… (le lien de la story)", value: trouve ? trouve.c.url || "" : "" });
    var texte = el("input", { type: "text", class: "champ", placeholder: "Texte du sticker (facultatif, ex. Réserver)", maxlength: "40", value: trouve ? trouve.c.texte || "" : "" });
    function ecrire(c) {
      var cible = trouve ? trouve.m : m, h = St.habillageDe(p.id, cible.id), cad = Object.assign({}, St.cadrageDe(p.id, cible.id));
      var calques = h.calques.slice();
      if (trouve) { if (c) calques[trouve.i] = Object.assign({}, calques[trouve.i], c); else calques.splice(trouve.i, 1); }
      else if (c) calques.push(Object.assign({ t: "interactif", genre: "lien", x: .5, y: .78, taille: 1 }, c));
      var hab = { calques: calques, reglages: h.reglages || {} }; if (h.source) hab.source = h.source; if (h.grave) hab.grave = true;
      if (!calques.length && !Object.keys(hab.reglages).length && !hab.source) delete cad.habillage; else cad.habillage = hab;
      return St.ecrireCadrage(p.id, cible.id, cad);
    }
    function enregistrer() {
      var u = url.value.trim();
      if (!u) { St.signaler("Collez d'abord le lien de la story.", true); url.focus(); return; }
      if (!/^https?:\/\//i.test(u)) u = "https://" + u;
      ecrire({ url: u, texte: texte.value.trim() }).then(function () {
        var annuler = dIg && (dIg.etat === "programmee" || dIg.etat === "erreur");
        if (annuler) annulerDiffusion(p, "instagram");
        St.signaler(p.date_prevue ? "Lien gardé. Vous serez prévenue sur votre téléphone 15 minutes avant l'heure, avec le lien prêt à coller." : "Lien gardé. Choisissez une date : vous serez prévenue sur votre téléphone un peu avant.");
        St.dessiner(false);
      });
    }
    function retirer() { ecrire(null).then(function () { St.signaler("Lien retiré : la story peut de nouveau être programmée par le studio."); St.dessiner(false); }); }
    return el("div", { class: "bloc-lien-story" }, [
      el("b", { text: trouve ? "Lien de la story" : "Ajouter un lien à la story" }),
      el("div", { class: "rangee" }, [url, texte]),
      el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [
        el("button", { type: "button", class: trouve ? "btn-texte" : "btn-plein", onclick: enregistrer }, [St.icone("valider"), trouve ? "Enregistrer le lien" : "Ajouter le lien"]),
        trouve ? el("button", { type: "button", class: "btn-texte", text: "Retirer le lien", onclick: retirer }) : null,
        trouve ? el("a", { class: "btn-texte", href: "#publier?id=" + p.id, text: "Voir la page À publier" }) : null]),
      trouve ? null : el("p", { class: "aide", text: "Instagram n'autorise aucun logiciel à poser le sticker « Lien » (seul Meta Business Suite, l'outil de Meta, le peut). Avec un lien, la story se publie donc depuis votre téléphone : une notification arrive 15 minutes avant l'heure, un bouton ouvre Instagram avec le visuel prêt et le lien déjà copié ; il reste à toucher l'icône des stickers, « Lien », et à coller." })]);
  }
  function annulerDiffusion(p, reseau) {
    if (St.X.demo) { S.diffusions = S.diffusions.filter(function (d) { return !(d.publication_id === p.id && d.reseau === reseau); }); St.dessiner(false); return; }
    St.appel("meta", { action: "annuler", publication_id: p.id, reseau: reseau }).then(recharger, function (e) { St.signaler(e.message, true); });
  }

  // Visuels préparés pour chaque réseau : le cadre de l'aperçu (cadrage.js : sujet trouvé tout seul ou réglé à la
  // main), en JPEG, 1440 px de large au plus. Instagram : format du fil entre 4:5 et 1,91:1, story et reel en 9:16 ;
  // tout le carrousel au même format (Instagram recadre les suivants comme le premier).
  function ratioPour(p, reseau) {
    var r = St.formatVisuel(p, reseau).r;
    if (reseau === "instagram" && p.format !== "story" && p.format !== "reel") r = Math.max(0.8, Math.min(1.91, r));
    return r;
  }
  function preparerImage(p, m, chemin, r) {
    return St.sujetPret(p.id, m).then(function () { return St.polices ? St.polices() : null; }).then(function () { return St.fichierBlob({ media: m }); }).then(function (b) {
      return new Promise(function (ok, ko) {
        var u = URL.createObjectURL(b), i = new Image();
        i.onload = function () {
          var c = St.imageHabillee ? St.imageHabillee(i, p, m, r, 1440) : St.imageCadree(i, p.id, m, r, 1440);   // textes et stickers collés (editeur-visuel.js)
          URL.revokeObjectURL(u);
          c.toBlob(function (jpg) { jpg ? ok(jpg) : ko(new Error("image illisible")); }, "image/jpeg", 0.92);
        };
        i.onerror = function () { URL.revokeObjectURL(u); ko(new Error("image illisible : " + (m.nom_fichier || ""))); };
        i.src = u;
      });
    }).then(function (jpg) {
      return St.X.db.storage.from("medias").upload(chemin, jpg, { contentType: "image/jpeg", upsert: true }).then(function (r) { if (r.error) throw r.error; return { chemin: chemin, type: "image" }; });
    });
  }
  function lancer(p, cibles, quand) {
    var ms = St.mediasDe(p.id), noms = cibles.map(function (r) { return r[1]; }).join(" et ");
    var sansVisuel = !ms.length && cibles.some(function (r) { return r[0] === "instagram"; }) ? el("p", { class: "alerte-texte", text: "Instagram demande au moins un visuel." }) : null;
    var nonGraves = ms.filter(function (m) { return m.type === "video" && St.aColler && St.aColler(p.id, m.id) && !St.habillageDe(p.id, m.id).grave; });
    if (nonGraves.length) return St.fenetre({ titre: "Textes à graver d'abord", sous: "Des textes sont posés sur une vidéo mais pas encore gravés dedans. Ouvrez l'éditeur (crayon sur la vidéo) et touchez « Graver dans la vidéo » : la vidéo publiée les portera.", actions: [{ texte: "Ouvrir l'éditeur", principal: true, action: function (f) { f(); St.editeurVisuel(p, ms.indexOf(nonGraves[0])); } }, { texte: "Fermer" }] });
    var parStudio = St.interactifsDe ? St.interactifsDe(p).filter(function (x) { return x.api; }) : [];
    var noteApi = parStudio.length && cibles.some(function (r) { return r[0] === "instagram"; }) ? el("p", { class: "aide", text: "Publié avec : " + parStudio.map(function (x) { return x.c.genre === "mention" ? "identification de @" + String(x.c.texte || "").replace(/^@/, "") : St.nomInteractif(x.c.genre).toLowerCase() + " sous la légende"; }).join(", ") + "." }) : null;
    St.fenetre({ titre: quand === "maintenant" ? "Publier maintenant sur " + noms + " ?" : "Programmer sur " + noms + " ?",
      sous: quand === "maintenant" ? "La publication part tout de suite, avec ses " + ms.length + " visuel" + (ms.length > 1 ? "s" : "") + " et sa légende." : "Elle partira toute seule le " + St.fmt(p.date_prevue, { weekday: "long", day: "numeric", month: "long" }) + " à " + St.hm(p.date_prevue) + ". Vous pouvez annuler jusque-là.",
      corps: [sansVisuel, noteApi, el("p", { class: "aide", text: "Chaque visuel part cadré comme dans l\u2019aperçu de son réseau (" + cibles.map(function (r) { return r[1] + " " + St.formatVisuel(p, r[0]).nom; }).join(", ") + ")." })],
      actions: [{ texte: "Annuler" }, { texte: quand === "maintenant" ? "Publier" : "Programmer", principal: true, action: function (fermer) {
        if (sansVisuel) return;
        fermer();
        if (St.X.demo) {
          cibles.forEach(function (r) {
            S.diffusions = S.diffusions.filter(function (d) { return !(d.publication_id === p.id && d.reseau === r[0]); });
            S.diffusions.push(quand === "maintenant" ? { id: St.uuid(), publication_id: p.id, reseau: r[0], etat: "publiee", publiee_le: new Date().toISOString(), lien: "https://www.instagram.com/" }
              : { id: St.uuid(), publication_id: p.id, reseau: r[0], etat: "programmee", prevue_le: p.date_prevue });
          });
          St.maj("publications", p.id, { statut: quand === "maintenant" ? "publie" : "programme" });
          St.signaler(quand === "maintenant" ? "Démonstration : publiée (rien n'est parti)" : "Démonstration : programmée"); St.dessiner(false); return;
        }
        St.signaler("Préparation des visuels…");
        // Un jeu d'images par réseau, chacun à son format, puis un envoi par réseau (diffusions séparées)
        var liste = ms.slice(0, 20), toutes = [];
        cibles.reduce(function (suite, rs) {
          return suite.then(function () {
            var r = ratioPour(p, rs[0]);
            return Promise.all(liste.map(function (m, i) {
              return m.type === "video" ? { chemin: m.chemin, type: "video" } : preparerImage(p, m, p.espace_id + "/diffusion/" + p.id + "-" + rs[0] + "-" + (i + 1) + ".jpg", r);
            })).then(function (medias) {
              St.signaler((quand === "maintenant" ? "Publication en cours sur " : "Programmation sur ") + rs[1] + "…");
              return St.appel("meta", { action: "programmer", publication_id: p.id, reseaux: [rs[0]], quand: quand, medias: medias });
            }).then(function (rep) { toutes = rep.diffusions || toutes; });
          });
        }, Promise.resolve()).then(function () { return { diffusions: toutes }; }).then(function (r) {
          var erreurs = (r.diffusions || []).filter(function (d) { return d.etat === "erreur"; });
          St.signaler(erreurs.length ? "Erreur : " + erreurs.map(function (d) { return d.reseau + " : " + d.erreur; }).join(" ; ") : quand === "maintenant" ? "C'est en ligne" : "Programmée", !!erreurs.length);
          return recharger();
        }).catch(function (e) { St.signaler(e.message, true); recharger(); });
      } }] });
  }

  // ======================================================================
  // Pour la page Programmation : état de chaque réseau d'une étiquette, et programmer d'un clic (même confirmation)
  // ======================================================================
  St.etatDiffusion = function (p) {
    var ds = diffusionsDe(p.id);
    return (p.reseaux || []).map(function (x) {
      var nom = (St.RESEAUX[x] || {}).nom || x, auto = RESEAUX.some(function (r) { return r[0] === x; });
      if (!auto) return { reseau: x, nom: nom, etat: "main", texte: "à publier à la main" };
      var c = compteDe(p.espace_id, x), d = ds.filter(function (y) { return y.reseau === x; })[0];
      if (x === "instagram" && St.aPublierTelephone && St.aPublierTelephone(p) && !(d && ["programmee", "en-cours", "publiee"].indexOf(d.etat) >= 0)) return { reseau: x, nom: nom, etat: "telephone", texte: "depuis le téléphone (stickers)", lien: "#publier?id=" + p.id };
      if (!c) return { reseau: x, nom: nom, etat: "sans-compte", texte: "compte à associer" };
      if (!d || d.etat === "annulee") return { reseau: x, nom: nom, etat: "a-programmer", texte: "à programmer", possible: true };
      if (d.etat === "publiee") return { reseau: x, nom: nom, etat: "publiee", texte: "en ligne", lien: d.lien };
      if (d.etat === "erreur") return { reseau: x, nom: nom, etat: "erreur", texte: "erreur : " + (d.erreur || "inconnue"), possible: true };
      if (d.etat === "en-cours") return { reseau: x, nom: nom, etat: "en-cours", texte: "en cours" };
      return { reseau: x, nom: nom, etat: "programmee", texte: "programmée " + St.hm(d.prevue_le) };
    });
  };
  St.programmerDiffusion = function (p) {
    var cibles = RESEAUX.filter(function (r) { return St.etatDiffusion(p).some(function (e) { return e.reseau === r[0] && e.possible; }); });
    if (!cibles.length) return St.signaler("Rien à programmer pour cette étiquette", true);
    lancer(p, cibles, p.date_prevue && new Date(p.date_prevue) > new Date() ? "prevu" : "maintenant");
  };
})(window.Studio);

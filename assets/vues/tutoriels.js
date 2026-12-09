/* Tutoriels : vidéos d'explication du studio (voix off, sous-titres, données de démonstration). Lili seule. #tutoriels?video=<id>
   Les vidéos sont dans assets/videos/<id>.mp4 (et <id>.jpg pour l'image d'attente). Chapitres en secondes. */
(function (St) {
  "use strict";
  var el = St.el, V = St.V;
  var TUTOS = [
    { id: "publication", titre: "La publication pas à pas", duree: "5 min 20",
      resume: "Créer une publication, la préparer avec l'agent, la faire valider par la cliente, la programmer sur Instagram et Facebook, puis suivre ses chiffres.",
      chapitres: [[0, "Introduction"], [11, "Créer une publication"], [27, "Titre et statut"], [45, "Jour et heure"], [52, "Réseaux"], [60, "Format"],
        [70, "L'agent prépare légende et photos"], [101, "Les visuels"], [128, "L'aperçu fidèle"], [140, "Légende, hashtags et mentions"],
        [151, "Lien, opération et note interne"], [160, "Commentaires épinglés"], [173, "Échanges avec la cliente"], [185, "Envoyer à la cliente"],
        [200, "Ce que voit la cliente"], [222, "La modification demandée"], [244, "La cliente valide"], [251, "Programmer"],
        [281, "Page Programmation"], [286, "Calendrier"], [292, "Statistiques"]] },
    { id: "mails", titre: "La page Mails", duree: "1 min 20",
      resume: "Votre Gmail dans le studio : dossiers, tri automatique, répondre, programmer un envoi, écrire, rechercher.",
      chapitres: [[0, "Les mails"], [6, "Les dossiers"], [12, "Le tri automatique"], [26, "Lire un mail"], [38, "Répondre"], [51, "Programmer l'envoi"], [59, "Écrire un nouveau mail"], [67, "Rechercher"], [71, "Raccourcis"]] },
    { id: "factures", titre: "Devis et factures", duree: "1 min 05",
      resume: "Le temps passé, créer un devis et le faire signer en ligne, les factures, les factures automatiques de fin de mois et leur suivi.",
      chapitres: [[0, "Devis et factures"], [6, "Le temps passé"], [13, "Créer un devis"], [26, "Envoyer à signer"], [35, "Les factures"], [49, "Factures automatiques"], [57, "Le suivi"]] },
    { id: "compta", titre: "La comptabilité", duree: "1 min",
      resume: "L'URSSAF du mois, la TVA, ce qu'il faut mettre de côté, les rappels, les réglages et le relevé bancaire.",
      chapitres: [[0, "La comptabilité"], [6, "L'URSSAF du mois"], [15, "La TVA"], [23, "À mettre de côté"], [28, "Les rappels"], [37, "Taux et régime"], [46, "Le relevé bancaire"]] },
    { id: "statistiques", titre: "Les statistiques", duree: "1 min 05",
      resume: "Instagram et Facebook de toutes les clientes : période, fiche d'une cliente, meilleures publications, public, concurrents, rapport.",
      chapitres: [[0, "Les statistiques"], [7, "La période"], [17, "Par cliente"], [23, "La fiche d'une cliente"], [30, "Les meilleures publications"], [37, "Formats et stories"], [44, "Le public"], [50, "Les concurrents"], [54, "Le rapport"]] },
    { id: "agents", titre: "Les agents et les réglages", duree: "1 min 30",
      resume: "Ce que préparent les agents pendant que vous n'êtes pas là, puis les réglages : entreprise, signature, vacances, sécurité, apparence.",
      chapitres: [[0, "Les agents"], [6, "Les propositions"], [22, "Les autres agents"], [34, "Le journal"], [37, "Les réglages"], [42, "L'entreprise"], [49, "Ma signature"], [57, "Les vacances"], [73, "La sécurité"], [81, "Apparence"]] },
    { id: "matin", titre: "Le résumé du matin", duree: "1 min",
      resume: "La page Aujourd'hui : votre journée en bref, les trois priorités, la semaine et ce que les agents ont préparé.",
      chapitres: [[0, "Le résumé du matin"], [8, "Ce qu'il lit"], [19, "Actualiser"], [24, "Les priorités"], [33, "Afficher le reste"], [40, "La semaine"], [45, "Vos agents"], [55, "Publications du jour"]] },
    { id: "reponses", titre: "Répondre aux commentaires et messages", duree: "1 min 15",
      resume: "Les commentaires et messages privés Instagram et Facebook de vos clientes, la réponse préparée par l'agent, l'envoi un par un ou groupé.",
      chapitres: [[0, "Les réponses"], [8, "Les filtres"], [17, "Une carte"], [26, "La réponse préparée"], [32, "Envoyer"], [41, "À compléter"], [48, "Refaire, copier, ignorer"], [57, "Répondre avec l'IA"], [65, "Relever maintenant"], [71, "Répondus"]] },
    { id: "veille", titre: "La veille automatique", duree: "55 s",
      resume: "Chaque semaine, l'agent propose des liens récents pour chaque cliente, avec l'idée à reprendre : garder, écarter ou en faire une publication.",
      chapitres: [[0, "La veille"], [8, "Ce qu'il cherche"], [16, "Une proposition"], [24, "Garder"], [28, "Écarter"], [33, "En faire une publication"], [39, "Chercher maintenant"], [44, "Ajouter un lien"], [49, "La page Agents"]] },
    { id: "laboratoire", titre: "Le Laboratoire : monter un réel", duree: "1 min 45",
      resume: "Choisir les vidéos et les photos, écrire la consigne, laisser l'agent monter, puis corriger dans la table de montage : plans, textes, musique, export.",
      chapitres: [[0, "Le Laboratoire"], [10, "La cliente et les médias"], [19, "La consigne"], [24, "Monter la vidéo"], [32, "La table de montage"], [40, "Les plans"], [49, "Les réglages"], [60, "Les textes"], [68, "La musique"], [77, "Redemander à l'agent"], [87, "Exporter"], [96, "À savoir"]] },
    { id: "labo-photo", titre: "Le Laboratoire : retoucher des photos", duree: "1 min 05",
      resume: "L'atelier photo, comme l'écran des stories : texte, stickers, filtres, réglages, cadrage, puis téléchargement, carrousel ou publication.",
      chapitres: [[0, "Retoucher des photos"], [6, "Photos et consigne"], [19, "L'atelier"], [25, "Texte et stickers"], [35, "Filtres et réglages"], [43, "Cadrer"], [48, "L'agent"], [54, "La suite"]] },
    { id: "calendrier", titre: "Le calendrier", duree: "1 min 05",
      resume: "Toutes les publications de toutes les clientes : couleurs et états, temps forts, déplacer une publication, vues mois, semaine, jour et liste, rendez-vous.",
      chapitres: [[0, "Le calendrier"], [5, "Les couleurs"], [17, "Temps forts"], [26, "Changer de jour"], [30, "Une seule cliente"], [33, "La semaine"], [36, "Le jour"], [45, "La liste"], [50, "Rendez-vous"], [57, "Raccourcis"]] },
    { id: "mediatheque", titre: "La médiathèque", duree: "55 s",
      resume: "Photos, vidéos et documents de toutes les clientes : dossiers, tri, dépôt, fiche d'un fichier, médiathèque et documents d'une cliente.",
      chapitres: [[0, "La médiathèque"], [6, "Par cliente"], [11, "Les dossiers"], [16, "Trier"], [21, "Déposer"], [28, "La fiche d'un fichier"], [36, "Chez une cliente"], [43, "Les documents"]] },
    { id: "clientes", titre: "Les clientes et leur espace", duree: "1 min 10",
      resume: "Créer l'espace d'une cliente, régler sa fiche, parcourir sa page et ses rubriques, l'inviter, voir ce qu'elle voit, l'archiver.",
      chapitres: [[0, "Vos clientes"], [7, "La liste"], [13, "Nouveau client"], [20, "La fiche"], [30, "La page d'une cliente"], [39, "Les rubriques"], [48, "Inviter"], [56, "Ce qu'elle voit"], [64, "Archiver"]] },
    { id: "programmation", titre: "Programmer et envoyer à valider", duree: "55 s", nouveau: true,
      resume: "Tout ce qui doit partir dans les prochains jours, pour toutes les clientes : l'état par réseau, programmer, envoyer à valider en une fois, relancer.",
      chapitres: [[0, "La programmation"], [10, "La période"], [17, "L'état par réseau"], [26, "Programmer"], [36, "Envoyer à valider"], [47, "Relancer"]] },
    { id: "espace-cliente", titre: "Ce que voit la cliente", duree: "1 min 05", nouveau: true,
      resume: "L'espace de la cliente, vu de son côté : son accueil, valider ou demander une modification, son planning, ses photos, les messages, ses devis et factures.",
      chapitres: [[0, "L'espace de la cliente"], [8, "Son accueil"], [15, "Valider"], [25, "Demander une modification"], [32, "Planning et calendrier"], [39, "Ses photos"], [46, "Les messages"], [53, "Devis, factures, rapports"]] },
    { id: "rapports", titre: "Le rapport du mois", duree: "50 s", nouveau: true,
      resume: "Le rapport préparé par l'agent chaque début de mois : relire son mot, voir le PDF, l'envoyer à la cliente, retrouver les rapports envoyés.",
      chapitres: [[0, "Le rapport du mois"], [7, "Le mot de Lili"], [13, "Voir le PDF"], [21, "Envoyer"], [29, "Les rapports envoyés"], [35, "Un mois précis"], [39, "Une autre période"]] },
    { id: "taches", titre: "Tâches et prospects", duree: "1 min", nouveau: true,
      resume: "Les tâches en colonnes, en créer une à la main ou par l'assistant, puis les prospects : leur fiche, et l'espace créé d'un clic quand c'est signé.",
      chapitres: [[0, "Tâches et prospects"], [8, "Les colonnes"], [17, "Nouvelle tâche"], [27, "Par cliente"], [30, "L'assistant"], [39, "Les prospects"], [47, "La fiche d'un prospect"], [56, "Signé"]] },
    { id: "labo-pro", titre: "Le Laboratoire : styles, transitions et sons", duree: "1 min 50", nouveau: true,
      resume: "Les outils de monteur : styles et animations de texte, transitions, effets, bruitages, ambiances, vraies musiques, vos propres sons et l'onglet Sons de la médiathèque.",
      chapitres: [[0, "Aller plus loin"], [16, "Les styles de texte"], [22, "Animer un texte"], [37, "Transitions et effets"], [54, "Les bruitages"], [65, "L'ambiance"], [85, "Les musiques"], [93, "Vos propres sons"], [100, "L'onglet Sons"]] }
  ];
  St.TUTORIELS = TUTOS;
  // Le menu : les vidéos rangées par thème, dans l'ordre où on les découvre
  var THEMES = [
    { id: "demarrer", titre: "Pour commencer", texte: "Le tour du studio : la journée, les clientes, le calendrier, les fichiers.", videos: ["matin", "clientes", "calendrier", "mediatheque", "taches"] },
    { id: "publier", titre: "Publier", texte: "De l'idée à la mise en ligne, validation de la cliente comprise.", videos: ["publication", "programmation", "espace-cliente"] },
    { id: "laboratoire", titre: "Le Laboratoire", texte: "Monter les réels et retoucher les photos.", videos: ["laboratoire", "labo-pro", "labo-photo"] },
    { id: "echanger", titre: "Échanger", texte: "Les mails, les commentaires et les messages privés.", videos: ["mails", "reponses"] },
    { id: "agents", titre: "Les agents", texte: "Ce qui se prépare tout seul, et où le relire.", videos: ["agents", "veille"] },
    { id: "gerer", titre: "Gérer et mesurer", texte: "Les chiffres des réseaux, les rapports, les factures, la comptabilité.", videos: ["statistiques", "rapports", "factures", "compta"] }
  ];
  var parId = {}; TUTOS.forEach(function (t) { parId[t.id] = t; });
  THEMES.forEach(function (th) { th.videos = th.videos.map(function (id) { return parId[id]; }).filter(Boolean); th.videos.forEach(function (t) { t.theme = th; }); });
  var reste = TUTOS.filter(function (t) { return !t.theme; });
  if (reste.length) { var autres = { id: "autres", titre: "Autres vidéos", texte: "", videos: reste }; reste.forEach(function (t) { t.theme = autres; }); THEMES.push(autres); }
  var THEMES_TOUS = THEMES;
  var ORDRE = []; THEMES.forEach(function (th) { ORDRE = ORDRE.concat(th.videos); });
  St.TUTORIELS_THEMES = THEMES;

  function hms(s) { return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function sansAccent(x) { return String(x || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  // Vidéos déjà regardées : gardé sur cet appareil seulement (la page marche sans)
  function vues() { try { return JSON.parse(localStorage.getItem("studio-tutos-vus") || "[]") || []; } catch (e) { return []; } }
  function noterVue(id) { try { var l = vues(); if (l.indexOf(id) < 0) { l.push(id); localStorage.setItem("studio-tutos-vus", JSON.stringify(l)); } } catch (e) { /* stockage refusé */ } }

  function carte(x, vus, actif) {
    var vu = vus.indexOf(x.id) >= 0;
    return el("a", { class: "tuto-carte" + (actif ? " actif" : ""), href: "#tutoriels?video=" + x.id, "data-mots": sansAccent(x.titre + " " + x.resume + " " + x.chapitres.map(function (c) { return c[1]; }).join(" ")) }, [
      el("span", { class: "tuto-image" }, [el("img", { src: "assets/videos/" + x.id + ".jpg", alt: "", loading: "lazy" }), el("span", { class: "tuto-duree", text: x.duree }),
        x.nouveau && !vu ? el("span", { class: "tuto-nouveau", text: "Nouveau" }) : null]),
      el("b", { text: x.titre }), el("small", { text: x.resume }),
      vu ? el("span", { class: "tuto-vu" }, [St.icone("valider"), el("span", { text: "Vue" })]) : null]);
  }

  function menu(q) {
    // Laboratoire éteint dans les Réglages : ses vidéos ne sont pas proposées
    var THEMES = THEMES_TOUS.filter(function (th) { return th.id !== "laboratoire" || !St.laboActif || St.laboActif(); });
    var total = THEMES.reduce(function (n, th) { return n + th.videos.length; }, 0);
    var vus = vues(), choix = q.theme || "", page = el("div", { class: "vue-tutoriels pile" });
    page.appendChild(St.entete(null, "Tutoriels", total + " vidéos courtes, avec la voix et les sous-titres, pour retrouver comment tout marche. Elles utilisent des marques fictives."));
    var champ = el("input", { type: "search", class: "tuto-recherche", placeholder: "Chercher une vidéo : facture, story, musique…", "aria-label": "Chercher une vidéo" });
    var puces = el("nav", { class: "puces-filtre", "aria-label": "Thèmes" }, [el("a", { class: "puce" + (!choix ? " active" : ""), href: "#tutoriels", text: "Tout" })].concat(THEMES.map(function (th) {
      return el("a", { class: "puce" + (th.id === choix ? " active" : ""), href: "#tutoriels?theme=" + th.id }, [th.titre, el("span", { text: String(th.videos.length) })]);
    })));
    page.appendChild(el("div", { class: "tuto-barre" }, [puces, champ]));
    var vide = el("p", { class: "aside tuto-vide", hidden: true, text: "Aucune vidéo ne correspond. Essayez un autre mot." });
    var sections = THEMES.filter(function (th) { return !choix || th.id === choix; }).map(function (th) {
      var faites = th.videos.filter(function (x) { return vus.indexOf(x.id) >= 0; }).length;
      return el("section", { class: "tuto-theme" }, [
        el("header", {}, [el("h2", { text: th.titre }), el("span", { class: "tuto-compte", text: faites ? faites + " sur " + th.videos.length + " vues" : th.videos.length + (th.videos.length > 1 ? " vidéos" : " vidéo") })]),
        th.texte ? el("p", { class: "aside", text: th.texte }) : null,
        el("div", { class: "tuto-grille" }, th.videos.map(function (x) { return carte(x, vus, false); }))]);
    });
    sections.forEach(function (s) { page.appendChild(s); }); page.appendChild(vide);
    champ.addEventListener("input", function () {
      var mots = sansAccent(champ.value).split(/\s+/).filter(Boolean), total = 0;
      sections.forEach(function (s) {
        var n = 0; Array.prototype.forEach.call(s.querySelectorAll(".tuto-carte"), function (c) {
          var ok = mots.every(function (m) { return c.getAttribute("data-mots").indexOf(m) >= 0; }); c.hidden = !ok; if (ok) n++;
        }); s.hidden = !n; total += n;
      }); vide.hidden = total > 0;
    });
    return page;
  }

  function lecteur(t) {
    var vus = vues(), page = el("div", { class: "vue-tutoriels pile" }), th = t.theme, i = ORDRE.indexOf(t), avant = ORDRE[i - 1], apres = ORDRE[i + 1];
    page.appendChild(el("nav", { class: "tuto-fil" }, [el("a", { href: "#tutoriels" }, [St.icone("gauche"), el("span", { text: "Toutes les vidéos" })]), el("span", { text: "·" }), el("a", { href: "#tutoriels?theme=" + th.id, text: th.titre })]));
    var video = el("video", { class: "tuto-video", controls: true, preload: "metadata", playsinline: true, poster: "assets/videos/" + t.id + ".jpg", src: "assets/videos/" + t.id + ".mp4" });
    var chapitres = el("ol", { class: "tuto-chapitres" }, t.chapitres.map(function (c) {
      return el("li", {}, [el("button", { type: "button", onclick: function () { video.currentTime = c[0]; video.play(); } }, [el("span", { class: "tuto-temps", text: hms(c[0]) }), el("span", { text: c[1] })])]);
    }));
    video.addEventListener("timeupdate", function () {
      var k = -1; t.chapitres.forEach(function (c, j) { if (video.currentTime >= c[0]) k = j; });
      Array.prototype.forEach.call(chapitres.children, function (li, j) { li.classList.toggle("actif", j === k); });
      if (video.duration && video.currentTime > video.duration * 0.8) noterVue(t.id);
    });
    // Vitesse de lecture : gardée sur cet appareil, la même pour toutes les vidéos
    var VITESSES = [[1, "x1"], [1.25, "x1,25"], [1.5, "x1,5"], [2, "x2"]], vitesse = 1;
    try { vitesse = parseFloat(localStorage.getItem("studio-tutos-vitesse")) || 1; } catch (e) {}
    if (!VITESSES.some(function (v) { return v[0] === vitesse; })) vitesse = 1;
    var boutons = VITESSES.map(function (v) {
      return el("button", { type: "button", class: "puce", "aria-pressed": "false", text: v[1], onclick: function () { regler(v[0]); } });
    });
    function regler(v) {
      vitesse = v; video.defaultPlaybackRate = v; video.playbackRate = v;
      boutons.forEach(function (b, j) { var oui = VITESSES[j][0] === v; b.classList.toggle("active", oui); b.setAttribute("aria-pressed", oui ? "true" : "false"); });
      try { localStorage.setItem("studio-tutos-vitesse", String(v)); } catch (e) {}
    }
    regler(vitesse);
    video.addEventListener("loadedmetadata", function () { video.playbackRate = vitesse; });
    video.addEventListener("play", function () { if (video.playbackRate !== vitesse) video.playbackRate = vitesse; });
    page.appendChild(el("section", { class: "tuto-lecteur" }, [
      el("div", { class: "tuto-ecran" }, [video, el("div", { class: "tuto-vitesse", role: "group", "aria-label": "Vitesse de lecture" }, [el("span", { text: "Vitesse" })].concat(boutons)), el("h1", { class: "tuto-titre", text: t.titre }), el("p", { class: "aside", text: t.duree + " · " + t.resume }),
        el("div", { class: "tuto-suite" }, [
          avant ? el("a", { class: "btn-texte", href: "#tutoriels?video=" + avant.id }, [St.icone("gauche"), el("span", { text: avant.titre })]) : el("span"),
          apres ? el("a", { class: "btn-texte", href: "#tutoriels?video=" + apres.id }, [el("span", { text: "Suivante : " + apres.titre }), St.icone("droite")]) : el("span")])]),
      el("aside", { class: "tuto-cote" }, [el("h3", { text: "Chapitres" }), chapitres])]));
    var voisines = th.videos.filter(function (x) { return x !== t; });
    if (voisines.length) page.appendChild(el("section", { class: "tuto-theme" }, [el("header", {}, [el("h2", { text: "Dans le même thème" }), el("a", { class: "tuto-compte", href: "#tutoriels", text: "Voir toutes les vidéos" })]),
      el("div", { class: "tuto-grille" }, voisines.map(function (x) { return carte(x, vus, false); }))]));
    return page;
  }

  V.tutoriels = function (r) {
    var q = (r && r.query) || {}, t = q.video && parId[q.video];
    return t ? lecteur(t) : menu(q);
  };
})(window.Studio);

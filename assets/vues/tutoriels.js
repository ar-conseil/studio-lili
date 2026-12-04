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
      chapitres: [[0, "La veille"], [8, "Ce qu'il cherche"], [16, "Une proposition"], [24, "Garder"], [28, "Écarter"], [33, "En faire une publication"], [39, "Chercher maintenant"], [44, "Ajouter un lien"], [49, "La page Agents"]] }
  ];
  St.TUTORIELS = TUTOS;
  function hms(s) { return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }

  V.tutoriels = function (r) {
    var q = (r && r.query) || {}, t = TUTOS.filter(function (x) { return x.id === q.video; })[0] || TUTOS[0];
    var page = el("div", { class: "vue-tutoriels pile" });
    page.appendChild(St.entete(null, "Tutoriels", "Des vidéos courtes, avec la voix et les sous-titres, pour retrouver comment tout marche. Elles utilisent des marques fictives."));
    var video = el("video", { class: "tuto-video", controls: true, preload: "metadata", playsinline: true, poster: "assets/videos/" + t.id + ".jpg", src: "assets/videos/" + t.id + ".mp4" });
    var chapitres = el("ol", { class: "tuto-chapitres" }, t.chapitres.map(function (c) {
      return el("li", {}, [el("button", { type: "button", onclick: function () { video.currentTime = c[0]; video.play(); } }, [el("span", { class: "tuto-temps", text: hms(c[0]) }), el("span", { text: c[1] })])]);
    }));
    video.addEventListener("timeupdate", function () {
      var k = -1; t.chapitres.forEach(function (c, i) { if (video.currentTime >= c[0]) k = i; });
      Array.prototype.forEach.call(chapitres.children, function (li, i) { li.classList.toggle("actif", i === k); });
    });
    page.appendChild(el("section", { class: "tuto-lecteur" }, [
      el("div", { class: "tuto-ecran" }, [video, el("h2", { text: t.titre }), el("p", { class: "aside", text: t.duree + " · " + t.resume })]),
      el("aside", { class: "tuto-cote" }, [el("h3", { text: "Chapitres" }), chapitres])]));
    if (TUTOS.length > 1) page.appendChild(el("section", { class: "tuto-liste" }, [el("h2", { text: "Toutes les vidéos" }), el("div", { class: "tuto-grille" }, TUTOS.map(function (x) {
      return el("a", { class: "tuto-carte" + (x.id === t.id ? " actif" : ""), href: "#tutoriels?video=" + x.id }, [
        el("img", { src: "assets/videos/" + x.id + ".jpg", alt: "", loading: "lazy" }), el("b", { text: x.titre }), el("small", { text: x.duree })]);
    }))]));
    return page;
  };
})(window.Studio);

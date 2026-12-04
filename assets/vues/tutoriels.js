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
        [281, "Page Programmation"], [286, "Calendrier"], [292, "Statistiques"]] }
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

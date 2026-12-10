/* Aide des Reels IA (10/12/2026, demande d'Antonin : « un texte explicatif et interactif avec GIF, une fenêtre dans la
   fenêtre et un bouton aide »). Bouton « Aide » de la page Reels -> fenêtre par-dessus la page, une étape à la fois :
   petite scène animée en boucle (comme un GIF, mais dessinée en HTML : légère, nette, toujours à jour), texte court,
   « Me montrer » ferme la fenêtre et fait clignoter le vrai bouton de la page (attributs data-aide dans labo-video.js).
   Ouverte toute seule une fois par appareil (studio-reels-aide-vue). Classes ra-*. */
(function (St) {
  "use strict";
  var el = St.el;
  var ETAPES = [
    { id: "ecrire", titre: "1. Écrivez ce que vous voulez", scene: "ecrire",
      texte: "Décrivez le Reel comme à une collègue : le sujet, l'ambiance, le texte de la fin. Vous pouvez aussi le dicter au micro. Choisissez la durée : un Reel de 10 secondes coûte environ trois fois moins cher qu'un Reel de 30 secondes.",
      ou: "Sur la page d'accueil des Reels." },
    { id: "brouillon", titre: "2. Le brouillon arrive tout seul", scene: "brouillon",
      texte: "En une à deux minutes, le studio écrit les plans, fabrique une image par plan, l'anime d'un léger mouvement et monte le tout avec les textes et la musique. Ce sont des images fixes : cela suffit pour juger l'histoire, et le brouillon ne coûte que quelques centimes.",
      ou: "Une fois le brouillon demandé, il apparaît à gauche." },
    { id: "corriger", titre: "3. Corrigez en écrivant", scene: "corriger",
      texte: "Écrivez ce qui ne va pas, par exemple « le texte de la fin doit dire Ouvert dimanche » ou « refais le 2e plan avec des enfants qui rient ». Seul ce qui change est refait : un texte ou une musique coûtent quelques centimes, une image environ 0,03 $.",
      ou: "Dans la page d'un Reel, à droite." },
    { id: "musique", titre: "4. Changez la musique d'un clic", scene: "musique",
      texte: "L'IA choisit une musique libre de droits. Le menu permet d'en prendre une autre, ou un son déposé dans la médiathèque, sans rien écrire et sans rien payer. « Sans musique » sert quand Lili veut poser un son à la mode directement dans Instagram.",
      ou: "Dans la page d'un Reel, sous la correction." },
    { id: "finale", titre: "5. Passez en version finale", scene: "finale",
      texte: "Quand le brouillon vous plaît, « Version finale » transforme chaque image en vraie vidéo de qualité. Deux boutons : « 2K », très net (environ 0,13 $ la seconde, 1,30 $ pour 10 secondes), ou « Standard 768p », moins cher (environ 0,06 $ la seconde, 0,60 $ pour 10 secondes). Le prix est affiché sur chaque bouton avant de cliquer.",
      ou: "Dans la page d'un Reel, une fois le brouillon prêt." },
    { id: "table", titre: "6. Retouchez si besoin, puis téléchargez", scene: "table",
      texte: "« Ouvrir dans la table de montage » met le Reel dans le Laboratoire : vous y déplacez un texte, coupez un plan ou changez le son à la main. Sinon, « Télécharger le MP4 » donne le fichier prêt pour Instagram. Rien n'est publié sans vous.",
      ou: "Dans la page d'un Reel, en bas à droite." },
    { id: "jauges", titre: "7. Surveillez la dépense", scene: "jauges",
      texte: "Deux jauges suivent la dépense en direct : celle du Reel (plafond de 5 $) et celle du mois (budget Reels, réglable avec le bouton « Budget Reels » en haut à droite). Elles passent à l'orange à 80 % et au rouge au plafond : au-delà, plus rien ne part.",
      ou: "Dans la page d'un Reel, au-dessus de la correction." }
  ];

  // ---------- Les petites scènes animées ----------
  function telephone(enfants, cls) { return el("div", { class: "ra-tel" + (cls ? " " + cls : "") }, enfants); }
  function scene(nom) {
    var s;
    if (nom === "ecrire") s = [
      el("div", { class: "ra-champ" }, [el("span", { class: "ra-tape", text: "Un Reel de Noël : des enfants devant les vitrines illuminées, à la fin « Rendez-vous samedi »" })]),
      el("div", { class: "ra-ligne" }, [el("span", { class: "ra-puce", text: "10 s" }), el("span", { class: "ra-puce", text: "15 s" }), el("span", { class: "ra-puce", text: "30 s" })]),
      el("span", { class: "ra-btn ra-clic", text: "Créer le brouillon (environ 0,07 $)" }),
      el("span", { class: "ra-curseur" })
    ];
    else if (nom === "brouillon") s = [telephone([
      el("span", { class: "ra-roue" }),
      el("span", { class: "ra-img ra-i1" }), el("span", { class: "ra-img ra-i2" }), el("span", { class: "ra-img ra-i3" }),
      el("span", { class: "ra-txt ra-apparait", text: "Rendez-vous samedi" }),
      el("span", { class: "ra-filigrane", text: "brouillon" })
    ])];
    else if (nom === "corriger") s = [
      telephone([el("span", { class: "ra-img ra-i3 ra-fixe" }), el("span", { class: "ra-txt ra-avant", text: "Ouvert samedi" }), el("span", { class: "ra-txt ra-apres", text: "Ouvert dimanche" })]),
      el("div", { class: "ra-cote" }, [
        el("div", { class: "ra-champ petit" }, [el("span", { class: "ra-tape ra-tape2", text: "Le texte de la fin doit dire « Ouvert dimanche »" })]),
        el("span", { class: "ra-btn ra-clic2", text: "Corriger" }),
        el("span", { class: "ra-cout", text: "+ 0,01 $" })
      ])
    ];
    else if (nom === "musique") s = [
      telephone([el("span", { class: "ra-img ra-i2 ra-fixe" }), el("div", { class: "ra-ondes" }, [1, 2, 3, 4, 5, 6, 7].map(function (i) { return el("span", { style: "animation-delay:" + (i * 0.11) + "s" }); }))]),
      el("div", { class: "ra-cote" }, [
        el("div", { class: "ra-menu" }, [el("span", { class: "ra-opt", text: "Sans musique" }), el("span", { class: "ra-opt ra-choisie", text: "Douce, piano" }), el("span", { class: "ra-opt", text: "Rythmée, pop" }), el("span", { class: "ra-opt", text: "Mes sons" })]),
        el("span", { class: "ra-cout", text: "Gratuit" })
      ])
    ];
    else if (nom === "finale") s = [
      telephone([el("span", { class: "ra-img ra-i1 ra-fixe" }), el("span", { class: "ra-filigrane", text: "image fixe" })], "ra-avant-tel"),
      el("span", { class: "ra-fleche", text: "→" }),
      telephone([el("span", { class: "ra-img ra-i1 ra-vivant" }), el("span", { class: "ra-lecture" }), el("span", { class: "ra-hd", text: "vraie vidéo" })]),
      el("span", { class: "ra-btn ra-bas", text: "Version finale 2K (environ 1,30 $)" })
    ];
    else if (nom === "table") s = [
      el("div", { class: "ra-table" }, [
        el("div", { class: "ra-piste" }, [el("span", { class: "ra-bloc t", style: "left:6%;width:30%" }), el("span", { class: "ra-bloc t ra-glisse", style: "left:58%;width:28%" })]),
        el("div", { class: "ra-piste" }, [el("span", { class: "ra-bloc v", style: "left:2%;width:32%" }), el("span", { class: "ra-bloc v", style: "left:35%;width:30%" }), el("span", { class: "ra-bloc v", style: "left:66%;width:32%" })]),
        el("div", { class: "ra-piste" }, [el("span", { class: "ra-bloc m", style: "left:2%;width:96%" })]),
        el("span", { class: "ra-tete" })
      ]),
      el("span", { class: "ra-btn ra-telecharger", text: "Télécharger le MP4" })
    ];
    else if (nom === "jauges") s = [
      el("div", { class: "ra-jauges" }, [
        el("div", {}, [el("span", { class: "ra-j-lib", text: "Ce Reel" }), el("span", { class: "ra-j" }, [el("i", { class: "ra-j1" })])]),
        el("div", {}, [el("span", { class: "ra-j-lib", text: "Ce mois-ci" }), el("span", { class: "ra-j" }, [el("i", { class: "ra-j2" })])])
      ])
    ];
    return el("div", { class: "ra-scene ra-s-" + nom, "aria-hidden": "true" }, s);
  }

  // ---------- Montrer le vrai bouton dans la page ----------
  function cible(id) { return document.querySelector('[data-aide="' + id + '"]'); }
  function montrer(id) {
    var c = cible(id); if (!c) return;
    c.scrollIntoView({ behavior: "smooth", block: "center" });
    c.classList.remove("ra-repere"); void c.offsetWidth; c.classList.add("ra-repere");
    setTimeout(function () { c.classList.remove("ra-repere"); }, 3200);
    if (c.matches("textarea, select, input")) setTimeout(function () { c.focus({ preventScroll: true }); }, 400);
  }

  // ---------- La fenêtre ----------
  function ouvrir(depart) {
    try { localStorage.setItem("studio-reels-aide-vue", "1"); } catch (e) {}
    var i = Math.max(0, ETAPES.findIndex(function (x) { return x.id === depart; }));
    var zone = el("div", { class: "ra-zone" });
    var points = el("div", { class: "ra-points", role: "tablist", "aria-label": "Étapes" });
    var prec = el("button", { type: "button", class: "btn-texte", text: "Précédent" });
    var suiv = el("button", { type: "button", class: "btn-plein", text: "Suivant" });
    var d;
    function peindre() {
      var e = ETAPES[i], existe = !!cible(e.id);
      zone.textContent = "";
      zone.appendChild(scene(e.scene));
      zone.appendChild(el("div", { class: "ra-texte" }, [
        el("h3", { text: e.titre }),
        el("p", { text: e.texte }),
        existe ? el("button", { type: "button", class: "btn-texte ra-montrer", text: "Me montrer dans la page", onclick: function () { d.close(); setTimeout(function () { montrer(e.id); }, 60); } })
          : el("p", { class: "rv-note", text: e.ou })
      ]));
      points.textContent = "";
      ETAPES.forEach(function (x, k) {
        points.appendChild(el("button", { type: "button", role: "tab", class: "ra-point" + (k === i ? " actif" : ""), "aria-selected": k === i ? "true" : "false", "aria-label": x.titre, title: x.titre, onclick: function () { i = k; peindre(); } }));
      });
      prec.disabled = i === 0;
      suiv.textContent = i === ETAPES.length - 1 ? "Terminer" : "Suivant";
    }
    prec.onclick = function () { if (i > 0) { i--; peindre(); } };
    suiv.onclick = function () { if (i < ETAPES.length - 1) { i++; peindre(); } else d.close(); };
    d = St.fenetre({ titre: "Comment marchent les Reels IA", sous: "Sept étapes, une minute de lecture. Flèches du clavier pour avancer.", classe: "ra-fenetre", fermerDehors: true,
      corps: [zone, el("div", { class: "ra-nav" }, [prec, points, suiv])] });
    d.addEventListener("keydown", function (ev) {
      if (ev.target.matches && ev.target.matches("textarea, input")) return;
      if (ev.key === "ArrowRight" && i < ETAPES.length - 1) { ev.preventDefault(); i++; peindre(); }
      else if (ev.key === "ArrowLeft" && i > 0) { ev.preventDefault(); i--; peindre(); }
    });
    peindre();
    setTimeout(function () { suiv.focus(); }, 40);
  }

  function bouton() {
    return el("button", { type: "button", class: "btn-texte ra-aide", title: "Comment marchent les Reels IA", onclick: function () { ouvrir(); } }, [el("span", { class: "ra-rond", text: "?" }), el("span", { text: "Aide" })]);
  }
  function premiereFois() {
    var vu = false; try { vu = localStorage.getItem("studio-reels-aide-vue") === "1"; } catch (e) { vu = true; }
    if (!vu) setTimeout(function () { if (location.hash.indexOf("#reels") === 0 && !document.querySelector(".ra-fenetre")) ouvrir(); }, 700);
  }
  St.reelsAide = { ouvrir: ouvrir, bouton: bouton, premiereFois: premiereFois, montrer: montrer, ETAPES: ETAPES };
})(window.Studio);

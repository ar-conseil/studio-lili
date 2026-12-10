/* Couverture d'un Reel (10/12/2026, demande d'Antonin : « je ne peux pas mettre de photo de couverture »).
   Dans la fiche d'une publication au format Reel dont le premier visuel est une vidéo, Lili choisit la couverture :
   une image déposée depuis l'ordinateur, une image de la médiathèque, ou une image prise dans la vidéo.
   Gardée dans publication_medias.cadrage.couverture de la vidéo (pas de migration) :
     { media_id }  image de la médiathèque  -> préparée en JPEG 9:16 à la programmation, envoyée à Instagram en cover_url
     { temps }     secondes dans la vidéo   -> envoyée à Instagram en thumb_offset (millisecondes)
   Sans choix, Instagram prend la première image de la vidéo (comme avant). Facebook n'est pas concerné. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S;

  function videoDuReel(p) {
    if (!p || p.format !== "reel") return null;
    var ms = St.mediasDe(p.id);
    return ms.length && ms[0].type === "video" ? ms[0] : null;
  }
  St.couvertureDe = function (p) {
    var v = videoDuReel(p); if (!v) return null;
    var c = St.cadrageDe(p.id, v.id).couverture;
    if (!c) return null;
    if (c.media_id) { var m = S.medias.filter(function (x) { return x.id === c.media_id && !x.corbeille_le; })[0]; return m ? { media: m } : null; }
    if (typeof c.temps === "number" && c.temps >= 0) return { temps: c.temps };
    return null;
  };
  function ecrire(p, couverture) {
    var v = videoDuReel(p); if (!v) return Promise.resolve();
    var cad = Object.assign({}, St.cadrageDe(p.id, v.id));
    if (couverture) cad.couverture = couverture; else delete cad.couverture;
    return St.ecrireCadrage(p.id, v.id, cad).then(function () {
      var d = (S.diffusions || []).filter(function (x) { return x.publication_id === p.id && x.reseau === "instagram" && x.etat === "programmee"; })[0];
      St.signaler(d ? "Couverture enregistrée. Déjà programmée : reprogrammez-la pour qu'Instagram prenne la nouvelle couverture." : couverture ? "Couverture enregistrée" : "Couverture retirée : Instagram prendra la première image de la vidéo", !!d);
    });
  }
  function fmtTemps(s) { var m = Math.floor(s / 60), r = s - m * 60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1).replace(".", ","); }

  // Image tirée de la vidéo : lecteur, curseur au dixième de seconde, flèches pour avancer image par image
  function choisirDansVideo(p, v, apres) {
    var c = St.couvertureDe(p), depart = c && typeof c.temps === "number" ? c.temps : 0;
    var video = el("video", { class: "couv-video", src: St.urlMedia(v, false) || "", muted: true, playsinline: true, preload: "auto" });
    var curseur = el("input", { type: "range", min: "0", max: "1", step: "0.04", value: "0", "aria-label": "Moment de la vidéo" });
    var temps = el("span", { class: "couv-temps", text: fmtTemps(depart) });
    var aller = function (t) { video.currentTime = Math.max(0, Math.min(t, video.duration || t)); curseur.value = String(video.currentTime); temps.textContent = fmtTemps(video.currentTime); };
    video.addEventListener("loadedmetadata", function () { curseur.max = String(video.duration || 1); aller(depart); });
    curseur.addEventListener("input", function () { aller(Number(curseur.value)); });
    var pas = function (d) { return el("button", { type: "button", class: "btn-texte", "aria-label": d < 0 ? "Image précédente" : "Image suivante", onclick: function () { aller(video.currentTime + d); } }, [d < 0 ? "‹" : "›"]); };
    var f = St.fenetre({ titre: "Couverture prise dans la vidéo", sous: "Faites glisser jusqu'à la bonne image. Instagram la montrera dans la grille du profil et l'onglet Reels.", classe: "couv-fenetre",
      corps: [el("div", { class: "couv-cadre" }, [video]), el("div", { class: "couv-reglage" }, [pas(-0.04), curseur, pas(0.04), temps])],
      actions: [{ texte: "Annuler" }, { texte: "Utiliser cette image", principal: true, action: function (fermer) {
        var t = Math.round(video.currentTime * 100) / 100; fermer(); ecrire(p, { temps: t }).then(apres);
      } }] });
    f.addEventListener("keydown", function (ev) {
      if (ev.target === curseur) return;
      if (ev.key === "ArrowLeft") { ev.preventDefault(); aller(video.currentTime - 0.04); }
      if (ev.key === "ArrowRight") { ev.preventDefault(); aller(video.currentTime + 0.04); }
    });
  }

  // Bloc de la fiche (Lili seule)
  St.blocCouverture = function (p, apres) {
    var v = videoDuReel(p); if (!v || !St.estLili()) return null;
    var c = St.couvertureDe(p);
    var vignette = c && c.media ? St.image(c.media)
      : el("video", { src: (St.urlMedia(v, false) || "") + "#t=" + (c ? Math.max(0.1, c.temps) : 0.1), muted: true, playsinline: true, preload: "metadata", "aria-hidden": "true" });
    var fichier = el("input", { type: "file", accept: "image/*", hidden: true, onchange: function (ev) {
      var f = ev.target.files && ev.target.files[0]; if (!f) return;
      St.signaler("Envoi de la couverture…");
      St.televerser(f, p.espace_id, "Couvertures", { visibilite: p.visibilite === "partage" ? "partage" : "interne" }).then(function (m) { return ecrire(p, { media_id: m.id }); }).then(apres)
        .catch(function (e) { St.signaler("Envoi impossible : " + e.message, true); });
    } });
    var depuisMediatheque = function () {
      St.choisirVisuels(p.espace_id, c && c.media ? [c.media.id] : [], function (ids) {
        var img = ids.map(function (id) { return S.medias.filter(function (m) { return m.id === id; })[0]; }).filter(function (m) { return m && m.type === "image"; })[0];
        if (!img) return St.signaler("Choisissez une photo (pas une vidéo) pour la couverture.", true);
        ecrire(p, { media_id: img.id }).then(apres);
      }, "Choisir la couverture");
    };
    var texte = c && c.media ? "Photo choisie : " + (c.media.nom_fichier || "image de la médiathèque") + "."
      : c ? "Image de la vidéo à " + fmtTemps(c.temps) + "."
      : "Pas encore choisie : Instagram prendra la première image de la vidéo.";
    return el("div", { class: "couv-reel" }, [
      el("div", { class: "couv-apercu" }, [vignette]),
      el("div", { class: "couv-corps" }, [
        el("p", { class: "aide", text: texte }),
        el("div", { class: "couv-boutons" }, [
          el("button", { type: "button", class: "btn-texte", onclick: function () { choisirDansVideo(p, v, apres); } }, [St.icone("lecture"), "Choisir dans la vidéo"]),
          el("button", { type: "button", class: "btn-texte", onclick: function () { fichier.click(); } }, [St.icone("deposer"), "Déposer une image"]),
          el("button", { type: "button", class: "btn-texte", onclick: depuisMediatheque }, [St.icone("mediatheque"), "Depuis la médiathèque"]),
          c ? el("button", { type: "button", class: "btn-texte", onclick: function () { ecrire(p, null).then(apres); } }, [St.icone("fermer"), "Retirer"]) : null,
          fichier
        ]),
        el("p", { class: "aide couv-note", text: "Format conseillé : vertical 9:16. Une photo d'un autre format est recadrée au centre." })
      ])
    ]);
  };

  // À la programmation (diffusion.js) : ce qu'il faut ajouter aux médias envoyés à Instagram.
  // Photo : JPEG 1080 x 1920 (9:16, moins de 8 Mo) déposé dans <espace>/diffusion/ -> { chemin, type: "couverture" }.
  // Image de la vidéo : { offset_ms } posé sur la vidéo.
  St.preparerCouverture = function (p, medias) {
    var c = St.couvertureDe(p);
    if (!c || !medias.length || medias[0].type !== "video" || medias.length !== 1) return Promise.resolve(medias);
    if (typeof c.temps === "number") { medias[0] = Object.assign({}, medias[0], { offset_ms: Math.round(c.temps * 1000) }); return Promise.resolve(medias); }
    return St.fichierBlob({ media: c.media }).then(function (b) {
      return new Promise(function (ok, ko) {
        var u = URL.createObjectURL(b), i = new Image();
        i.onload = function () {
          var W = 1080, H = 1920, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
          var k = Math.max(W / i.naturalWidth, H / i.naturalHeight), w = i.naturalWidth * k, h = i.naturalHeight * k;
          var x = cv.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, W, H); x.drawImage(i, (W - w) / 2, (H - h) / 2, w, h);
          URL.revokeObjectURL(u);
          cv.toBlob(function (jpg) { jpg ? ok(jpg) : ko(new Error("couverture illisible")); }, "image/jpeg", 0.9);
        };
        i.onerror = function () { URL.revokeObjectURL(u); ko(new Error("couverture illisible : " + (c.media.nom_fichier || ""))); };
        i.src = u;
      });
    }).then(function (jpg) {
      var chemin = p.espace_id + "/diffusion/" + p.id + "-instagram-couverture.jpg";
      return St.X.db.storage.from("medias").upload(chemin, jpg, { contentType: "image/jpeg", upsert: true }).then(function (r) {
        if (r.error) throw r.error;
        return medias.concat([{ chemin: chemin, type: "couverture" }]);
      });
    });
  };
})(window.Studio);

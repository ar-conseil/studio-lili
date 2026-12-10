/* L'atelier photo du Laboratoire (04/12/2026, demande d'Antonin : « pour les photos, comme si on était sur Instagram »).
   La photo en grand sur fond sombre, une colonne d'outils ronds à droite (Texte, Stickers, Filtres, Réglages, Cadrer,
   Dessiner, Agent, Télécharger, Plus), « Ajoutez une légende… » en bas. On pose un texte, une pastille ou un dessin
   directement sur la photo, on l'attrape pour le déplacer. Ce qui est posé est un « calque » de la recette
   (labo_projets.recette.photos[].calques), dessiné par St.laboCalques à l'aperçu comme à l'export : l'original de la
   médiathèque n'est jamais modifié. Pas d'émoticônes : les stickers sont des pastilles et des formes dessinées. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, Lb = St.laboratoire, L = Lb.etat, borne = Lb.borne;
  var GENRES = { classique: "Classique", gras: "Gras", elegant: "Élégant", fond: "Sur fond" };
  var COULEURS = ["#ffffff", "#1E1A17", "#F4D35E", "#F28482", "#E76F51", "#84A59D", "#5B8DEF", "#B388EB"];
  var PASTILLES = { lieu: "Lieu", mention: "Mention", hashtag: "Hashtag", date: "Date du jour", nouveau: "Nouveau", lien: "Lien en bio", promo: "Offre" };
  var FORMES = { fleche: "Flèche", coeur: "Cœur", etoile: "Étoile", cercle: "Entourer", trait: "Souligner" };
  var OUTILS = [["texte", "Texte", "aa"], ["stickers", "Stickers", "sticker"], ["filtres", "Filtres", "filtres"], ["reglages", "Réglages", "reglage"], ["cadrer", "Cadrer", "cadrage"], ["dessiner", "Dessiner", "crayon"], ["chatgpt", "Retouche IA", "mediatheque"], ["agent", "Agent", "etincelle"], ["telecharger", "Télécharger", "telecharger"], ["plus", "Plus", "points"]];
  var P = { id: null, i: 0, outil: "", sel: -1, pile: [], avenir: [], trait: { couleur: "#ffffff", ep: 8 }, ia: { consigne: "", qualite: "", enCours: false } }, A = null, logos = {};
  // Retouche par ChatGPT (09/12/2026, fonction « retouche ») : Réglages › Agents, carte « La retouche ChatGPT »
  // L'outil « Agent » (Claude) ne reste que pour une retouche préparée par Claude, quand ChatGPT est allumé
  function A_recetteClaude(r) { return (r.photos || []).some(function (ph) { return ph.format !== "original" || ph.note; }) && r.titre !== "Retouche ChatGPT"; }
  function reglageRetouche() { return ((((S.reglages || []).filter(function (r) { return r.cle === "agents"; })[0] || {}).valeur || {}).retouche) || {}; }
  // Choix du modèle (10/12/2026, demande d'Antonin : comparer ChatGPT à MAI-Image-2.7 de Microsoft, par fal.ai) :
  // [identifiant, nom, prix] ; « high » et « medium » = ChatGPT à cette qualité, « mai » = MAI-Image.
  var QUALITES = [["high", "ChatGPT, haute qualité", "environ 0,09 $"], ["medium", "ChatGPT standard", "environ 0,06 $"], ["mai", "MAI-Image (Microsoft)", "environ 0,05 $"]];
  function nomMoteur(q) { return q === "mai" ? "MAI-Image" : "ChatGPT"; }
  // Choix par défaut : celui du projet (formulaire du Laboratoire), sinon celui des réglages, sinon ChatGPT haute qualité
  function choixDefaut(p) { var o = (p && p.options) || {}; return o.moteur === "mai" ? "mai" : reglageRetouche().qualite || "high"; }

  // ---------- Dessin des calques (aperçu et export) ----------
  function tourner(ctx, cx, cy, rot, dessin) { ctx.save(); ctx.translate(cx, cy); if (rot) ctx.rotate(rot * Math.PI / 180); dessin(); ctx.restore(); }
  function sombre(c) { var n = parseInt(String(c || "#ffffff").slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 150; }
  St.laboCalques = function (ctx, W, H, calques, marque) {
    var boites = [];
    (calques || []).forEach(function (c, i) {
      var cx = borne(c.x, 0, 1, .5) * W, cy = borne(c.y, 0, 1, .5) * H, k = borne(c.taille, .2, 5, 1), couleur = c.couleur || "#ffffff", b = null;
      ctx.save(); ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineCap = "round";
      if (c.t === "trait") {
        var pts = c.pts || []; if (pts.length) {
          ctx.strokeStyle = couleur; ctx.lineWidth = Math.max(1, (c.ep || 8) * W / 1000); ctx.beginPath(); ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
          for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0] * W, pts[j][1] * H);
          if (pts.length === 1) ctx.lineTo(pts[0][0] * W + .1, pts[0][1] * H); ctx.stroke();
        }
      } else if (c.t === "texte") {
        var genre = GENRES[c.genre] ? c.genre : "classique", taille = W * .07 * k;
        ctx.font = genre === "elegant" ? "italic 500 " + (taille * 1.15) + "px 'Bodoni Moda', Georgia, serif" : (genre === "gras" ? "800 " : "600 ") + taille + "px Geist, system-ui, sans-serif";
        var lignes = Lb.couper(ctx, c.texte || (i === P.sel && A ? "Votre texte" : ""), W * .88), inter = taille * (genre === "fond" ? 1.5 : 1.2), haut = lignes.length * inter;
        var large = lignes.reduce(function (m, l) { return Math.max(m, ctx.measureText(l).width); }, 0);
        if (lignes.length) {
          tourner(ctx, cx, cy, c.rot, function () {
            if (!c.texte) ctx.globalAlpha = .5;
            lignes.forEach(function (l, n) {
              var y = -haut / 2 + inter * n + inter / 2, lg = ctx.measureText(l).width;
              if (genre === "fond") { ctx.fillStyle = couleur; Lb.arrondi(ctx, -lg / 2 - taille * .4, y - inter * .47, lg + taille * .8, inter * .94, taille * .22); ctx.fill(); ctx.fillStyle = sombre(couleur) ? "#fff" : "#1E1A17"; ctx.fillText(l, 0, y); }
              else {
                ctx.shadowColor = sombre(couleur) ? "rgba(255,255,255,.5)" : "rgba(0,0,0,.5)"; ctx.shadowBlur = taille * .25; ctx.shadowOffsetY = taille * .03;
                if (genre === "gras") { ctx.lineWidth = taille * .1; ctx.strokeStyle = sombre(couleur) ? "rgba(255,255,255,.55)" : "rgba(0,0,0,.4)"; ctx.strokeText(l, 0, y); }
                ctx.fillStyle = couleur; ctx.fillText(l, 0, y);
              }
            });
          });
          b = [(cx - large / 2 - taille * .5) / W, (cy - haut / 2 - taille * .15) / H, (large + taille) / W, (haut + taille * .3) / H];
        }
      } else if (c.t === "pastille") {
        var tp = W * .04 * k, plein = c.genre === "nouveau" || c.genre === "promo", texte = String(c.texte || PASTILLES[c.genre] || "");
        if (c.genre === "mention" && texte[0] !== "@") texte = "@" + texte; if (c.genre === "hashtag" && texte[0] !== "#") texte = "#" + texte;
        if (plein || c.genre === "lieu" || c.genre === "date" || c.genre === "lien") texte = texte.toUpperCase();
        ctx.font = "700 " + tp + "px Geist, system-ui, sans-serif"; if (ctx.letterSpacing !== undefined) ctx.letterSpacing = plein || c.genre === "date" ? (tp * .08) + "px" : "0px";
        var lt = ctx.measureText(texte).width, picto = c.genre === "lieu" || c.genre === "lien" ? tp * 1.1 : 0, lp = lt + picto + tp * 1.5, hp = tp * 2.1;
        tourner(ctx, cx, cy, c.rot, function () {
          ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = tp * .5; ctx.shadowOffsetY = tp * .1;
          ctx.fillStyle = plein ? (c.couleur || marque || "#A9553A") : "#ffffff"; Lb.arrondi(ctx, -lp / 2, -hp / 2, lp, hp, c.genre === "date" ? tp * .35 : hp / 2); ctx.fill(); ctx.shadowColor = "transparent";
          var accent = marque || "#A9553A", gx = -lp / 2 + tp * .75 + picto / 2 - tp * .1;
          if (c.genre === "lieu") { ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(gx, -tp * .12, tp * .42, Math.PI, 0); ctx.lineTo(gx, tp * .62); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(gx, -tp * .12, tp * .16, 0, 7); ctx.fill(); }
          if (c.genre === "lien") { ctx.strokeStyle = accent; ctx.lineWidth = tp * .16; ctx.beginPath(); ctx.arc(gx - tp * .16, tp * .1, tp * .26, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(gx + tp * .16, -tp * .1, tp * .26, 0, 7); ctx.stroke(); }
          ctx.fillStyle = plein ? "#fff" : c.genre === "mention" || c.genre === "hashtag" ? accent : "#1E1A17"; ctx.fillText(texte, picto / 2, tp * .04);
        });
        if (ctx.letterSpacing !== undefined) ctx.letterSpacing = "0px";
        b = [(cx - lp / 2) / W, (cy - hp / 2) / H, lp / W, hp / H];
      } else if (c.t === "forme") {
        var r = W * .09 * k;
        tourner(ctx, cx, cy, c.rot, function () {
          ctx.strokeStyle = ctx.fillStyle = couleur; ctx.lineWidth = r * .16; ctx.shadowColor = "rgba(0,0,0,.3)"; ctx.shadowBlur = r * .15;
          if (c.genre === "fleche") { ctx.beginPath(); ctx.moveTo(-r, r * .25); ctx.quadraticCurveTo(-r * .1, -r * .7, r * .8, -r * .1); ctx.stroke(); ctx.beginPath(); ctx.moveTo(r * .35, -r * .5); ctx.lineTo(r * .85, -r * .08); ctx.lineTo(r * .3, r * .3); ctx.stroke(); }
          else if (c.genre === "coeur") { ctx.beginPath(); ctx.moveTo(0, r * .8); ctx.bezierCurveTo(-r * 1.4, -r * .1, -r * .6, -r * 1.1, 0, -r * .35); ctx.bezierCurveTo(r * .6, -r * 1.1, r * 1.4, -r * .1, 0, r * .8); ctx.fill(); }
          else if (c.genre === "etoile") { ctx.beginPath(); for (var s = 0; s < 10; s++) { var a = -Math.PI / 2 + s * Math.PI / 5, rr = s % 2 ? r * .42 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
          else if (c.genre === "cercle") { ctx.beginPath(); ctx.ellipse(0, 0, r * 1.5, r, 0, .25, Math.PI * 2 + .55); ctx.stroke(); }
          else { ctx.beginPath(); ctx.moveTo(-r * 1.5, 0); ctx.quadraticCurveTo(0, r * .22, r * 1.5, -r * .05); ctx.stroke(); }
        });
        var lx = c.genre === "cercle" || c.genre === "trait" ? r * 1.6 : r * 1.1, ly = c.genre === "trait" ? r * .4 : r * 1.1;
        b = [(cx - lx) / W, (cy - ly) / H, lx * 2 / W, ly * 2 / H];
      } else if (c.t === "logo") {
        var im = logos[c.espace]; if (im && im.naturalWidth) {
          var ll = W * .22 * k, hl = ll * im.naturalHeight / im.naturalWidth;
          tourner(ctx, cx, cy, c.rot, function () { ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = ll * .05; ctx.drawImage(im, -ll / 2, -hl / 2, ll, hl); });
          b = [(cx - ll / 2) / W, (cy - hl / 2) / H, ll / W, hl / H];
        }
      }
      ctx.restore();
      if (b) boites.push({ i: i, b: b });
    });
    return boites;
  };
  St.laboCalques.logos = logos;   // partagé avec l'éditeur des visuels d'une publication (editeur-visuel.js)

  // ---------- Historique, enregistrement ----------
  function memoriser() { P.pile.push(JSON.stringify(A.r.photos)); if (P.pile.length > 60) P.pile.shift(); P.avenir = []; }
  function revenir(vers, depuis) {
    if (!vers.length) return;
    depuis.push(JSON.stringify(A.r.photos)); A.r.photos = JSON.parse(vers.pop()); P.sel = -1; P.i = Math.min(P.i, A.r.photos.length - 1);
    A.baseCle = ""; peindre(); tiroir(); Lb.garder(A.p);
  }
  function photo() { return A.r.photos[P.i]; }
  function calque() { return P.sel >= 0 ? (photo().calques || [])[P.sel] : null; }
  function garder() { Lb.garder(A.p); }

  // ---------- L'image ----------
  function peindre() {
    if (!A || !A.img) return;
    var ph = photo(), cle = JSON.stringify([P.i, ph.format, ph.x, ph.y, ph.zoom, ph.reglages, ph.noir_blanc, A.avant]);
    if (cle !== A.baseCle) {
      A.base = Lb.rendrePhoto(ph, A.img, A.couleur, A.avant, true); A.baseCle = cle;
      if (A.toile.width !== A.base.width || A.toile.height !== A.base.height) { A.toile.width = A.base.width; A.toile.height = A.base.height; A.cadrePhoto.style.aspectRatio = A.base.width + " / " + A.base.height; }
    }
    var ctx = A.toile.getContext("2d"); ctx.drawImage(A.base, 0, 0);
    A.boites = A.avant ? [] : St.laboCalques(ctx, A.toile.width, A.toile.height, ph.calques, A.couleur);
    var b = A.boites.filter(function (x) { return x.i === P.sel; })[0];
    A.cadre.style.display = b ? "block" : "none";
    if (b) { A.cadre.style.left = (b.b[0] * 100) + "%"; A.cadre.style.top = (b.b[1] * 100) + "%"; A.cadre.style.width = (b.b[2] * 100) + "%"; A.cadre.style.height = (b.b[3] * 100) + "%"; }
  }
  function charger() {
    var m = St.media(photo().media), i = P.i; A.img = null; A.baseCle = "";
    Lb.chargerImage(Lb.urlPleine(m)).catch(function () { return Lb.chargerImage(Lb.urlLegere(m)); }).then(function (img) { if (A && P.i === i) { A.img = img; A.miniatures = null; peindre(); if (P.outil === "filtres" || P.outil === "chatgpt") tiroir(); } }, function () { St.signaler("Photo illisible.", true); });
  }
  function ajouter(c) {
    memoriser(); var ph = photo(); ph.calques = ph.calques || [];
    ph.calques.push(Object.assign({ x: .5, y: .5, taille: 1, couleur: "#ffffff" }, c)); P.sel = ph.calques.length - 1; peindre(); garder();
  }
  function retirerCalque() { if (P.sel < 0) return; memoriser(); photo().calques.splice(P.sel, 1); P.sel = -1; if (P.outil === "calque") P.outil = ""; peindre(); tiroir(); garder(); }

  // ---------- Le tiroir d'un outil ----------
  function puce(texte, actif, action) { return el("button", { type: "button", class: "lp-puce" + (actif ? " actif" : ""), text: texte, onclick: action }); }
  function pastilles(couleurs, courante, sur) {
    return el("div", { class: "lp-couleurs" }, couleurs.map(function (c) { return el("button", { type: "button", class: "lp-couleur" + (courante === c ? " actif" : ""), style: { background: c }, "aria-label": "Couleur " + c, onclick: function () { sur(c); } }); }));
  }
  function glissiere(nom, v, min, max, pas, sur) {
    var c = el("input", { type: "range", min: String(min), max: String(max), step: String(pas), "aria-label": nom, "data-auto": "1", onpointerdown: memoriser, oninput: function () { sur(+c.value); peindre(); }, onchange: garder });
    c.value = String(v); return el("label", { class: "lp-glissiere" }, [el("span", { text: nom }), c]);
  }
  function miniatures() {
    if (A.miniatures || !A.img) return A.miniatures || {};
    var ph = photo(), petit = document.createElement("canvas"), k = 132 / Math.max(A.img.naturalWidth, A.img.naturalHeight); petit.width = Math.round(A.img.naturalWidth * k); petit.height = Math.round(A.img.naturalHeight * k);
    petit.getContext("2d").drawImage(A.img, 0, 0, petit.width, petit.height);
    var fausse = { naturalWidth: petit.width, naturalHeight: petit.height }, r = {};
    Lb.FILTRES.forEach(function (f) {
      var t = document.createElement("canvas"); t.width = t.height = 88; var ctx = t.getContext("2d"), c = Lb.cadre(fausse.naturalWidth, fausse.naturalHeight, 88, 88, ph.x, ph.y, 1);
      ctx.filter = Lb.filtre(f[2], f[2].noir_blanc); ctx.drawImage(petit, c[0], c[1], c[2], c[3], 0, 0, 88, 88); ctx.filter = "none"; Lb.finitions(ctx, 88, 88, f[2]); r[f[0]] = t.toDataURL("image/jpeg", .7);
    });
    return (A.miniatures = r);
  }
  function tiroir() {
    if (!A) return;
    var z = A.tiroir, ph = photo(), c = calque(), o = P.outil; z.textContent = "";
    A.racine.querySelectorAll(".lp-outil").forEach(function (b) { b.classList.toggle("actif", b.dataset.outil === o); });
    A.cadrePhoto.classList.toggle("dessine", o === "dessiner"); A.cadrePhoto.classList.toggle("cadre", o === "cadrer");
    if (c && (o === "" || o === "texte" || o === "stickers" || o === "calque")) {
      // Réglages du calque sélectionné
      var corps = [];
      if (c.t === "texte" || c.t === "pastille") {
        var champ = el("input", { type: "text", class: "lp-saisie", placeholder: c.t === "texte" ? "Écrivez votre texte" : PASTILLES[c.genre], "aria-label": "Texte", "data-auto": "1", maxlength: "160", onfocus: memoriser, oninput: function () { c.texte = champ.value; peindre(); }, onchange: garder });
        champ.value = c.texte || ""; corps.push(champ); A.aSaisir = champ;
      }
      if (c.t === "texte") corps.push(el("div", { class: "lp-rangee" }, Object.keys(GENRES).map(function (g) { return puce(GENRES[g], (c.genre || "classique") === g, function () { memoriser(); c.genre = g; peindre(); tiroir(); garder(); }); })));
      if (c.t !== "logo" && !(c.t === "pastille" && c.genre !== "nouveau" && c.genre !== "promo")) corps.push(pastilles(c.t === "pastille" ? [A.couleur].concat(COULEURS.slice(1)) : COULEURS, c.couleur || "#ffffff", function (v) { memoriser(); c.couleur = v; peindre(); tiroir(); garder(); }));
      corps.push(el("div", { class: "lp-rangee" }, [glissiere("Taille", c.taille || 1, .3, 3.5, .02, function (v) { c.taille = v; }), glissiere("Rotation", c.rot || 0, -180, 180, 1, function (v) { c.rot = Math.abs(v) < 3 ? 0 : v; })]));
      corps.push(el("div", { class: "lp-rangee" }, [puce("Dupliquer", false, function () { ajouter(Object.assign({}, c, { x: Math.min(.9, c.x + .06), y: Math.min(.9, c.y + .06) })); tiroir(); }), puce("Supprimer", false, retirerCalque), puce("Terminé", false, function () { P.sel = -1; P.outil = ""; peindre(); tiroir(); })]));
      z.appendChild(el("div", { class: "lp-feuille" }, corps));
    } else if (o === "stickers") {
      var e = A.e, compte = (S.comptes || []).filter(function (x) { return x.espace_id === e.id && x.reseau === "instagram"; })[0], jour = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
      var defauts = { lieu: "Lille", mention: compte ? compte.identifiant : (e.slug || "compte"), hashtag: (e.slug || "nouveaute").replace(/-/g, ""), date: jour, nouveau: "Nouveau", lien: "Lien en bio", promo: "-20 %" };
      z.appendChild(el("div", { class: "lp-feuille" }, [
        el("div", { class: "lp-stickers" }, Object.keys(PASTILLES).map(function (g) { return el("button", { type: "button", class: "lp-sticker p-" + g, text: g === "mention" ? "@" + defauts.mention : g === "hashtag" ? "#" + defauts.hashtag : defauts[g], title: PASTILLES[g], onclick: function () { ajouter({ t: "pastille", genre: g, texte: defauts[g], y: .3, couleur: A.couleur }); P.outil = "calque"; tiroir(); } }); })),
        el("div", { class: "lp-stickers" }, Object.keys(FORMES).map(function (g) { return el("button", { type: "button", class: "lp-sticker forme", text: FORMES[g], onclick: function () { ajouter({ t: "forme", genre: g, y: .4 }); P.outil = "calque"; tiroir(); } }); })
          .concat(logos[e.id] ? [el("button", { type: "button", class: "lp-sticker forme", text: "Logo de " + e.nom, onclick: function () { ajouter({ t: "logo", espace: e.id, x: .82, y: .1, taille: .8 }); P.outil = "calque"; tiroir(); } })] : []))]));
    } else if (o === "filtres") {
      var mini = miniatures();
      z.appendChild(el("div", { class: "lp-feuille large" }, [el("div", { class: "lp-filtres" }, Lb.FILTRES.map(function (f) {
        return el("button", { type: "button", class: "lp-filtre" + ((ph.reglages.filtre || (Lb.REGLAGES.every(function (k) { return !ph.reglages[k[0]]; }) && !ph.noir_blanc ? "naturel" : "")) === f[0] ? " actif" : ""), onclick: function () { memoriser(); Lb.appliquerFiltre(ph.reglages, f[0]); ph.noir_blanc = !!f[2].noir_blanc; peindre(); tiroir(); garder(); } },
          [mini[f[0]] ? el("img", { src: mini[f[0]], alt: "" }) : el("i"), el("span", { text: f[1] })]);
      }))]));
    } else if (o === "reglages") {
      var cu = Lb.curseurs(ph.reglages, function (fin) { delete ph.reglages.filtre; peindre(); if (fin) garder(); }); cu.addEventListener("pointerdown", memoriser);
      z.appendChild(el("div", { class: "lp-feuille" }, [cu, el("div", { class: "lp-rangee" }, [puce("Noir et blanc", ph.noir_blanc, function () { memoriser(); ph.noir_blanc = !ph.noir_blanc; delete ph.reglages.noir_blanc; peindre(); tiroir(); garder(); }),
        puce("Tout remettre à zéro", false, function () { memoriser(); Lb.appliquerFiltre(ph.reglages, "naturel"); ph.noir_blanc = false; peindre(); tiroir(); garder(); })])]));
    } else if (o === "cadrer") {
      var formats = [["original", "Original"], ["4:5", "Portrait 4:5"], ["1:1", "Carré"], ["9:16", "Story 9:16"], ["16:9", "Paysage 16:9"]];
      z.appendChild(el("div", { class: "lp-feuille" }, [el("div", { class: "lp-rangee" }, formats.map(function (f) { return puce(f[1], ph.format === f[0], function () { memoriser(); ph.format = f[0]; peindre(); tiroir(); garder(); }); })),
        glissiere("Zoom", ph.zoom, 1, 3, .01, function (v) { ph.zoom = v; }), el("p", { class: "lp-aide", text: "Glissez la photo pour choisir ce qui reste dans le cadre." })]));
    } else if (o === "dessiner") {
      z.appendChild(el("div", { class: "lp-feuille" }, [pastilles(COULEURS, P.trait.couleur, function (v) { P.trait.couleur = v; tiroir(); }),
        el("div", { class: "lp-rangee" }, [[4, "Fin"], [8, "Moyen"], [16, "Épais"], [30, "Feutre"]].map(function (t) { return puce(t[1], P.trait.ep === t[0], function () { P.trait.ep = t[0]; tiroir(); }); })
          .concat([puce("Effacer le dernier", false, function () { var cs = ph.calques || [], k = -1; cs.forEach(function (x, i) { if (x.t === "trait") k = i; }); if (k < 0) return; memoriser(); cs.splice(k, 1); peindre(); garder(); }), puce("Terminé", false, function () { P.outil = ""; tiroir(); })]))]));
    } else if (o === "chatgpt") {
      var q = P.ia.qualite || choixDefaut(A.p);
      var consigne = el("textarea", { rows: 3, class: "lp-saisie", "aria-label": "Ce que l'IA doit changer sur la photo", "data-auto": "1", placeholder: "Une nouvelle demande, comme dans ChatGPT : retirer le carton à gauche, fond plus clair, éclairer le visage…", oninput: function () { P.ia.consigne = consigne.value; } });
      consigne.value = P.ia.consigne;
      var lancer = el("button", { type: "button", class: "lp-puce actif", disabled: P.ia.enCours || !A.img, onclick: function () { retoucherIa(consigne.value.trim(), q); } }, [St.icone("mediatheque"), P.ia.enCours ? "Retouche en cours… (20 à 60 s)" : "Retoucher avec " + nomMoteur(q)]);
      z.appendChild(el("div", { class: "lp-feuille" }, [
        el("p", { text: "L'IA repart de la photo affichée : vous pouvez enchaîner les demandes, comme dans l'application ChatGPT. Pour comparer, refaites la même demande avec l'autre modèle (Cmd+Z revient à la version d'avant). Chaque version est rangée dans la médiathèque (dossier Laboratoire, vous seule, nom terminé par -chatgpt ou -mai) ; l'original ne bouge pas." }),
        consigne,
        el("div", { class: "lp-rangee" }, QUALITES.map(function (x) { return puce(x[1] + " · " + x[2], q === x[0], function () { P.ia.qualite = x[0]; tiroir(); }); })),
        el("div", { class: "lp-rangee" }, [lancer, Lb.micro(consigne),
          ph.original ? puce("Revenir à l'original", false, function () { memoriser(); ph.media = ph.original; delete ph.original; charger(); garder(); tiroir(); }) : null]),
        el("p", { class: "lp-aide", text: q === "mai" ? "La photo part chez fal.ai (modèle de Microsoft) le temps de la retouche. Textes, stickers et réglages posés ici restent par-dessus." : "La photo part chez OpenAI le temps de la retouche. Textes, stickers et réglages posés ici restent par-dessus." })]));
      if (!P.ia.enCours) A.aSaisir = consigne;
    } else if (o === "agent") {
      var demande = el("textarea", { rows: 2, class: "lp-saisie", "aria-label": "Demander un changement", "data-auto": "1", placeholder: "Demandez un changement : plus lumineux, plus chaud, cadré pour une story…" });
      z.appendChild(el("div", { class: "lp-feuille" }, [el("p", { text: A.r.explication || "Voici la retouche." }), ph.note ? el("p", { class: "lp-aide", text: "Cette photo : " + ph.note }) : null, demande,
        el("div", { class: "lp-rangee" }, [el("button", { type: "button", class: "lp-puce actif", onclick: function () { var t = demande.value.trim(); if (!t) return St.signaler("Écrivez ce qu'il faut changer.", true); Lb.demander(A.p, t); } }, [St.icone("etincelle"), "Refaire avec l'agent"]), Lb.micro(demande)]),
        A.r.conseils.length ? el("p", { class: "lp-aide", text: "Conseil : " + A.r.conseils.join(" ") }) : null]));
    } else if (o === "plus") {
      var comparer = el("button", { type: "button", class: "lp-puce", text: "Maintenir pour voir l'avant", onpointerdown: function () { A.avant = true; peindre(); }, onpointerup: function () { A.avant = false; peindre(); }, onpointerleave: function () { if (A.avant) { A.avant = false; peindre(); } } });
      z.appendChild(el("div", { class: "lp-feuille" }, [el("div", { class: "lp-rangee" }, [comparer,
        puce("Ranger dans la médiathèque", false, function (ev) { var b0 = ev.currentTarget; b0.disabled = true; rendu(function (b) { Lb.ranger(A.p, b, nom()).then(function () { St.signaler("Rangée dans la médiathèque, dossier Laboratoire (Lili seule)"); }, function (x) { b0.disabled = false; St.signaler("Non rangée : " + x.message, true); }); }); }),
        puce("Annuler", false, function () { revenir(P.pile, P.avenir); }), puce("Rétablir", false, function () { revenir(P.avenir, P.pile); }),
        puce("Supprimer cette création", false, function () { Lb.supprimerProjet(A.p); })]), el("p", { class: "lp-aide", text: "L'original reste intact dans la médiathèque. Rien n'est envoyé ni publié." })]));
    }
    if (A.aSaisir && A.focus) { A.focus = false; A.aSaisir.focus(); }
    A.aSaisir = null;
  }
  // La photo d'origine (sans cadrage ni réglages), réduite à 1 536 px, part chez ChatGPT avec la consigne (et les exemples
  // de style du projet) ; le résultat est rangé dans la médiathèque (dossier Laboratoire, Lili seule).
  // St.retoucheChatGPT(p, img, consigne, qualite) -> Promise { m (nouveau média), cout } ; sert aussi au lancement du Laboratoire.
  St.retoucheChatGPT = function (p, img, consigne, qualite) {
    qualite = qualite || choixDefaut(p);
    var mai = qualite === "mai", qui = nomMoteur(qualite);
    var k = Math.min(1, 1536 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    var exemples = (((p.options || {}).inspirations) || []).slice(0, 3).map(function (d) { return "data:image/jpeg;base64," + d; });
    var appel = St.X.demo ? new Promise(function (r) { setTimeout(r, 1500); }).then(function () {
      var d = document.createElement("canvas"); d.width = c.width; d.height = c.height; var x = d.getContext("2d"); x.filter = "brightness(1.08) saturate(1.2) contrast(1.05)"; x.drawImage(c, 0, 0);
      return { image: d.toDataURL("image/jpeg", .9), cout: 0 };
    }) : St.appel("retouche", { action: "retoucher", espace_id: p.espace_id, image: c.toDataURL("image/jpeg", .9), consigne: consigne, moteur: mai ? "mai" : "chatgpt", qualite: mai ? "high" : qualite, largeur: c.width, hauteur: c.height, exemples: exemples });
    return appel.then(function (rep) {
      if (!rep || !rep.image) throw new Error((rep && rep.erreur) || qui + " n'a pas rendu d'image.");
      var b = atob(rep.image.split(",")[1]), o = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
      var nomIa = Lb.nomFichier(p, "jpg").replace(/\.jpg$/, (mai ? "-mai-" : "-chatgpt-") + Date.now().toString(36) + ".jpg");
      return Lb.ranger(p, new Blob([o], { type: "image/jpeg" }), nomIa).then(function (m) { return { m: m, cout: rep.cout || 0, qui: qui }; });
    }, function (e) {
      throw new Error(/not found|failed to send|404|non-2xx/i.test(e.message) ? "La retouche par " + qui + " n'est pas encore en ligne côté serveur." : e.message);
    });
  };
  St.retoucheChatGPT.active = function () { return reglageRetouche().actif !== false; };
  function retoucherIa(consigne, qualite) {
    if (!consigne) return St.signaler("Écrivez ce qu'il faut changer sur la photo.", true);
    if (!A.img || P.ia.enCours) return;
    var a = A, ph = photo();
    P.ia.enCours = true; tiroir();
    St.retoucheChatGPT(a.p, a.img, consigne, qualite).then(function (r) {
      P.ia.enCours = false;
      if (A !== a) return;
      memoriser(); if (!ph.original) ph.original = ph.media; ph.media = r.m.id; P.ia.consigne = "";
      charger(); garder(); tiroir();
      St.signaler(St.X.demo ? "Démonstration : retouche imitée, rien n'est parti chez " + (r.qui === "MAI-Image" ? "fal.ai." : "OpenAI.") : "Photo retouchée par " + r.qui + (r.cout ? " (" + String(r.cout.toFixed(2)).replace(".", ",") + " $)" : "") + ", rangée dans la médiathèque.");
    }, function (e) { P.ia.enCours = false; if (A === a) tiroir(); St.signaler(e.message, true); });
  }
  function nom() { return Lb.nomFichier(A.p, "jpg").replace(/\.jpg$/, "-" + (P.i + 1) + ".jpg"); }
  function rendu(suite) { if (!A.img) return; P.sel = -1; Lb.rendrePhoto(photo(), A.img, A.couleur).toBlob(suite, "image/jpeg", .92); peindre(); }
  function outil(id) {
    if (id === "telecharger") return rendu(function (b) { Lb.telecharger(b, nom()); });
    if (id === "texte") { ajouter({ t: "texte", texte: "", genre: "classique", y: .42 }); P.outil = "texte"; A.focus = true; return tiroir(); }
    P.outil = P.outil === id ? "" : id; P.sel = -1; peindre(); tiroir();
  }

  // ---------- L'atelier ----------
  St.laboPhoto = function (p) {
    var r = p.recette, e = St.espace(p.espace_id) || {};
    if (P.id !== p.id) { P.id = p.id; P.i = 0; P.outil = ""; P.sel = -1; P.pile = []; P.avenir = []; }
    P.i = Math.min(P.i, r.photos.length - 1);
    if (L.moteur) { L.moteur.detruire(); L.moteur = null; }
    var toile = el("canvas", { class: "lp-toile", "aria-label": "La photo retouchée" }), cadre = el("i", { class: "lp-cadre" }), tiroirEl = el("div", { class: "lp-tiroir" });
    var legende = el("input", { type: "text", class: "lp-legende", placeholder: "Ajoutez une légende…", "aria-label": "Légende", "data-auto": "1", onchange: function () { r.legende = legende.value; garder(); } }); legende.value = (r.legende || "").split("\n")[0];
    if ((r.legende || "").indexOf("\n") >= 0) { legende.readOnly = true; legende.title = "Légende longue : modifiez-la dans la publication."; }
    var cadrePhoto = el("div", { class: "lp-photo" }, [toile, cadre]);
    cadrePhoto.onpointerdown = function (ev) {
      if (!A.img) return;
      var bo = toile.getBoundingClientRect(), fx = (ev.clientX - bo.left) / bo.width, fy = (ev.clientY - bo.top) / bo.height, ph = photo(), x0 = ev.clientX, y0 = ev.clientY, bouge = false;
      try { cadrePhoto.setPointerCapture(ev.pointerId); } catch (x) { /* pointeur relâché */ }
      var mouv, fin = function () { cadrePhoto.removeEventListener("pointermove", mouv); cadrePhoto.removeEventListener("pointerup", fin); cadrePhoto.removeEventListener("pointercancel", fin); apres(); }, apres = function () {};
      if (P.outil === "dessiner") {
        memoriser(); var tr = { t: "trait", pts: [[+fx.toFixed(4), +fy.toFixed(4)]], couleur: P.trait.couleur, ep: P.trait.ep }; ph.calques = ph.calques || []; ph.calques.push(tr); peindre();
        mouv = function (e2) { var nx = (e2.clientX - bo.left) / bo.width, ny = (e2.clientY - bo.top) / bo.height, d = tr.pts[tr.pts.length - 1]; if (Math.hypot(nx - d[0], ny - d[1]) > .004 && tr.pts.length < 1500) { tr.pts.push([+nx.toFixed(4), +ny.toFixed(4)]); peindre(); } };
        apres = garder;
      } else if (P.outil === "cadrer") {
        var px0 = ph.x, py0 = ph.y, pris = false;
        mouv = function (e2) { if (!pris) { memoriser(); pris = true; } ph.x = borne(px0 - (e2.clientX - x0) / bo.width / ph.zoom, 0, 1, .5); ph.y = borne(py0 - (e2.clientY - y0) / bo.height / ph.zoom, 0, 1, .5); peindre(); };
        apres = function () { if (pris) { A.miniatures = null; garder(); } };
      } else {
        var touche = (A.boites || []).slice().reverse().filter(function (x) { return fx >= x.b[0] && fx <= x.b[0] + x.b[2] && fy >= x.b[1] && fy <= x.b[1] + x.b[3]; })[0];
        if (!touche) { if (P.sel >= 0) { P.sel = -1; if (P.outil === "calque" || P.outil === "texte") P.outil = ""; peindre(); tiroir(); } cadrePhoto.releasePointerCapture(ev.pointerId); return; }
        var c = ph.calques[touche.i], cx0 = c.x, cy0 = c.y, change = P.sel !== touche.i; P.sel = touche.i; if (["texte", "stickers", "calque", ""].indexOf(P.outil) < 0) P.outil = "calque"; peindre(); if (change) tiroir();
        mouv = function (e2) {
          if (!bouge && Math.hypot(e2.clientX - x0, e2.clientY - y0) < 4) return; if (!bouge) { memoriser(); bouge = true; }
          var nx = borne(cx0 + (e2.clientX - x0) / bo.width, .02, .98, .5), ny = borne(cy0 + (e2.clientY - y0) / bo.height, .02, .98, .5); if (Math.abs(nx - .5) < .012) nx = .5;
          c.x = +nx.toFixed(4); c.y = +ny.toFixed(4); cadrePhoto.classList.toggle("centre", nx === .5); peindre();
        };
        apres = function () { cadrePhoto.classList.remove("centre"); if (bouge) garder(); };
      }
      cadrePhoto.addEventListener("pointermove", mouv); cadrePhoto.addEventListener("pointerup", fin); cadrePhoto.addEventListener("pointercancel", fin);
    };
    var bande = r.photos.length > 1 ? el("div", { class: "lp-bande" }, r.photos.map(function (ph, i) {
      return el("button", { type: "button", class: "lp-vignette" + (i === P.i ? " actif" : ""), "aria-label": "Photo " + (i + 1), onclick: function () { P.i = i; P.sel = -1; A.racine.querySelectorAll(".lp-vignette").forEach(function (b, j) { b.classList.toggle("actif", j === i); }); charger(); tiroir(); } }, [el("img", { src: Lb.urlLegere(St.media(ph.media)), alt: "" }), el("b", { text: String(i + 1) })]);
    })) : el("span", { class: "lp-client", text: e.nom || "" });
    var racine = el("div", { class: "lp", style: { "--c": e.couleur || "#A9553A" } }, [
      el("div", { class: "lp-scene" }, [
        el("a", { class: "lp-rond lp-fermer", href: "#laboratoire", "aria-label": "Fermer", title: "Revenir au Laboratoire" }, [St.icone("fermer")]),
        el("div", { class: "lp-centre" }, [cadrePhoto, legende]),
        el("nav", { class: "lp-outils", "aria-label": "Outils" }, OUTILS.filter(function (o) { return reglageRetouche().actif !== false ? o[0] !== "agent" || !!A_recetteClaude(r) : o[0] !== "chatgpt"; }).map(function (o) {
          return el("button", { type: "button", class: "lp-outil", "data-outil": o[0], onclick: function () { outil(o[0]); } }, [el("span", { text: o[1] }), el("i", { class: "lp-rond" }, [o[2] === "aa" ? el("b", { text: "Aa" }) : St.icone(o[2])])]);
        })),
        tiroirEl]),
      el("footer", { class: "lp-bas" }, [bande, el("span", { class: "lp-espace" }),
        el("button", { type: "button", class: "lp-pilule", onclick: function () { rendu(function (b) { Lb.telecharger(b, nom()); }); } }, [St.icone("telecharger"), "Télécharger"]),
        el("button", { type: "button", class: "lp-pilule", onclick: function () { P.sel = -1; peindre(); Lb.versPublication(p); } }, [St.icone("publications"), r.photos.length > 1 ? "En faire un carrousel" : "En faire une publication"]),
        el("button", { type: "button", class: "lp-envoi", "aria-label": "En faire une publication", title: "En faire une publication (une idée, invisible pour la cliente)", onclick: function () { P.sel = -1; peindre(); Lb.versPublication(p); } }, [St.icone("droite")])])]);
    A = { p: p, r: r, e: e, racine: racine, toile: toile, cadre: cadre, cadrePhoto: cadrePhoto, tiroir: tiroirEl, couleur: St.foncee(e.couleur || "#A9553A"), img: null, base: null, baseCle: "", boites: [], avant: false };
    // Le logo de la cliente, pour le sticker
    var ul = St.urlEspace ? St.urlEspace(e, "logo_path") : ""; if (ul && !logos[e.id]) Lb.chargerImage(ul).then(function (im) { logos[e.id] = im; if (A && A.e === e) { peindre(); if (P.outil === "stickers") tiroir(); } }, function () {});
    charger(); tiroir();
    return racine;
  };
  document.addEventListener("keydown", function (ev) {
    if (!A || !A.racine.isConnected || document.querySelector("dialog[open]")) return;
    var c = document.activeElement, saisie = c && (/^(INPUT|TEXTAREA|SELECT)$/.test(c.tagName)) && c.type !== "range", k = ev.key, cmd = ev.metaKey || ev.ctrlKey, fait = true;
    if (saisie) { if (k === "Enter" && c.classList.contains("lp-saisie") && c.tagName === "INPUT") { c.blur(); P.sel = -1; P.outil = ""; peindre(); tiroir(); ev.preventDefault(); ev.stopPropagation(); } return; }
    if (cmd && (k === "z" || k === "Z")) { if (ev.shiftKey) revenir(P.avenir, P.pile); else revenir(P.pile, P.avenir); }
    else if (cmd || ev.altKey) return;
    else if ((k === "Delete" || k === "Backspace") && P.sel >= 0) retirerCalque();
    else if (k === "Escape" && (P.sel >= 0 || P.outil)) { P.sel = -1; P.outil = ""; peindre(); tiroir(); }
    else fait = false;
    if (fait) { ev.preventDefault(); ev.stopPropagation(); }
  }, true);
  window.addEventListener("hashchange", function () { if (!/^#laboratoire\?projet=/.test(location.hash)) A = null; });
})(window.Studio);

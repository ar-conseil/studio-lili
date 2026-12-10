/* Cadrage des visuels selon le réseau et le format (03/12/2026, demande d'Antonin).
   Chaque visuel d'une publication est cadré tout seul sur son sujet : les visages (détecteur du navigateur, sinon
   pico.js hébergé sur le site), sinon la zone la plus « vivante » de la photo (contrastes et couleurs). Le même
   cadre sert à l'aperçu et à l'image réellement publiée (diffusion.js). Lili peut l'ajuster à la main, réseau par
   réseau (St.ouvrirCadrage) ; tout est gardé dans publication_medias.cadrage :
     { point: { x, y, visage }   centre du sujet, en fractions de la photo (calculé une fois)
       formats: { "0.8": { x, y, l, h } } }   cadres réglés à la main, en fractions de la photo, par format
   La photo ne quitte pas le navigateur pour être analysée. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S;
  var SITE_LOCAL = new URL(".", location.href).href;

  // ---------- Formats attendus par chaque réseau ----------
  var V916 = { r: 9 / 16, nom: "9:16" };
  var F = { "45": { r: 4 / 5, nom: "4:5" }, "11": { r: 1, nom: "1:1" }, "191": { r: 1.91, nom: "1,91:1" }, "23": { r: 2 / 3, nom: "2:3" }, "43": { r: 4 / 3, nom: "4:3" } };
  St.formatVisuel = function (p, reseau) {
    var f = p.format || "post";
    if (f === "story" || f === "reel" || reseau === "tiktok" || (f === "video" && reseau === "instagram")) return V916;
    if (reseau === "pinterest") return F["23"];
    if (reseau === "google") return F["43"];
    if (reseau === "facebook") {
      if (f === "couverture") return { r: 820 / 312, nom: "couverture 2,63:1" };
      if (f === "evenement" || f === "article") return F["191"];
      return f === "carrousel" ? F["11"] : F["45"];
    }
    if (reseau === "linkedin") {
      if (f === "couverture") return { r: 1128 / 191, nom: "bannière 5,9:1" };
      if (f === "article") return F["191"];
      return f === "carrousel" ? F["11"] : F["45"];
    }
    return F["45"];   // Instagram : publication et carrousel en 4:5 (le plus grand dans le fil)
  };
  // Taille en pixels du design vierge ouvert dans Canva (bouton « Créer un visuel » de la fiche).
  St.tailleCanva = function (p) {
    var f = St.formatVisuel(p, (p.reseaux || [])[0] || "instagram"), r = f.r;
    var T = [[9 / 16, 1080, 1920], [4 / 5, 1080, 1350], [1, 1080, 1080], [1.91, 1200, 628], [2 / 3, 1000, 1500], [4 / 3, 1200, 900], [820 / 312, 1640, 624], [1128 / 191, 1128, 191]];
    for (var i = 0; i < T.length; i++) if (Math.abs(T[i][0] - r) < 0.01) return { l: T[i][1], h: T[i][2], nom: f.nom };
    return r < 1 ? { l: 1080, h: Math.round(1080 / r), nom: f.nom } : { l: Math.round(1080 * r), h: 1080, nom: f.nom };
  };
  function cle(r) { return String(Math.round(r * 1000) / 1000); }

  // ---------- Lecture et écriture du cadrage (lien publication ↔ visuel) ----------
  function lien(pubId, mediaId) { return S.pubMedias.filter(function (x) { return x.publication_id === pubId && x.media_id === mediaId; })[0] || null; }
  St.cadrageDe = function (pubId, mediaId) { var l = lien(pubId, mediaId); return (l && l.cadrage) || {}; };
  function ecrire(pubId, mediaId, cadrage, silencieux) {
    var l = lien(pubId, mediaId); if (!l) return Promise.resolve();
    l.cadrage = cadrage;
    if (St.X.demo || !St.estLili()) return Promise.resolve();
    return St.X.db.from("publication_medias").update({ cadrage: cadrage }).eq("publication_id", pubId).eq("media_id", mediaId).then(function (r) {
      if (r.error && !silencieux) St.signaler("Cadrage non enregistré : " + r.error.message, true);
    });
  }

  St.ecrireCadrage = ecrire;

  // ---------- Le cadre d'un visuel pour un format ----------
  // d = { l, h } dimensions de la photo. Renvoie { x, y, l, h } en fractions de la photo.
  function borner(c) {
    if (c.entier) return c;   // photo entière : le cadre déborde de la photo, centré
    c.l = Math.min(1, c.l); c.h = Math.min(1, c.h);
    c.x = Math.max(0, Math.min(1 - c.l, c.x)); c.y = Math.max(0, Math.min(1 - c.h, c.y));
    return c;
  }
  function cadreAuto(d, r, point) {
    var a = d.l / d.h, l = 1, h = 1;
    if (a > r) l = r / a; else h = a / r;
    var pt = point || { x: 0.5, y: 0.5 };
    // sans visage, le « sujet » trouvé n'est qu'une estimation : on reste près du centre
    if (!pt.visage) pt = { x: 0.5 + (pt.x - 0.5) * 0.5, y: 0.5 + (pt.y - 0.5) * 0.5 };
    // un visage se place au tiers haut du cadre (tête et épaules), le reste au centre
    return borner({ l: l, h: h, x: pt.x - l / 2, y: pt.y - h * (pt.visage ? 0.4 : 0.5) });
  }
  // Photo entière, centrée, sur un fond flou (comme Instagram quand on partage une photo en story)
  function cadreEntier(d, r) {
    var a = d.l / d.h, h, l;
    if (a > r) { h = a / r; return { l: 1, h: h, x: 0, y: -(h - 1) / 2, entier: true }; }
    l = r / a; return { l: l, h: 1, x: -(l - 1) / 2, y: 0, entier: true };
  }
  St.cadreEntier = cadreEntier;
  // Format vertical (story, reel, TikTok, Pinterest) et photo bien plus large : on la montre entière plutôt que de la couper
  function entierParDefaut(d, r) { return r < 0.7 && d.l && d.h && (d.l / d.h) / r > 1.3; }
  St.cadre = function (pubId, m, r, d) {
    var c = St.cadrageDe(pubId, m.id), main = c.formats && c.formats[cle(r)];
    if (main) return main.entier ? cadreEntier(d, r) : borner(Object.assign({}, main));
    if (entierParDefaut(d, r)) return cadreEntier(d, r);
    return cadreAuto(d, r, c.point || memoire[m.id]);
  };
  // Peindre une source cadrée dans un canvas W x H (fond flou si la photo est entière)
  St.peindreCadre = function (ctx, W, H, source, d, cad, filtre) {
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.imageSmoothingQuality = "high";
    if (cad.entier) {
      var a = d.l / d.h, fw = W, fh = W / a; if (fh < H) { fh = H; fw = H * a; }
      ctx.filter = "blur(" + Math.round(W / 22) + "px) brightness(0.8)" + (filtre && filtre !== "none" ? " " + filtre : "");
      ctx.drawImage(source, (W - fw * 1.15) / 2, (H - fh * 1.15) / 2, fw * 1.15, fh * 1.15);
      ctx.filter = filtre || "none";
      var iw = W / cad.l, ih = H / cad.h;
      ctx.drawImage(source, 0, 0, d.l, d.h, (W - iw) / 2, (H - ih) / 2, iw, ih);
    } else {
      ctx.filter = filtre || "none";
      ctx.drawImage(source, cad.x * d.l, cad.y * d.h, cad.l * d.l, cad.h * d.h, 0, 0, W, H);
    }
    ctx.filter = "none";
  };
  function dimsImg(img) { return { l: img.naturalWidth || img.width, h: img.naturalHeight || img.height }; }

  // ---------- Afficher une image cadrée dans son conteneur (même proportion que le format) ----------
  var suivis = {};   // media id -> images affichées, recadrées dès que le sujet est trouvé
  function poser(img) {
    var o = img._cadrage, d = dimsImg(img); if (!o || !d.l) return;
    var c = St.cadre(o.pub, o.m, o.r, d);
    img.classList.add("cadree");
    var z = img.parentNode;
    if (z && z.style) { z.classList.toggle("fond-flou", !!c.entier); if (c.entier) z.style.setProperty("--fond", "url(\"" + img.currentSrc.replace(/"/g, "%22") + "\")"); }
    img.style.width = (100 / c.l) + "%"; img.style.height = (100 / c.h) + "%";
    img.style.left = (-c.x / c.l * 100) + "%"; img.style.top = (-c.y / c.h * 100) + "%";
  }
  St.cadrerImage = function (img, pubId, m, r) {
    if (!img || img.tagName !== "IMG" || !m) return img;
    img._cadrage = { pub: pubId, m: m, r: r };
    (suivis[m.id] = (suivis[m.id] || []).filter(function (x) { return x.isConnected; })).push(img);
    if (img.complete && img.naturalWidth) poser(img); else img.addEventListener("load", function () { poser(img); });
    if (!St.cadrageDe(pubId, m.id).point && !memoire[m.id]) chercherSujet(pubId, m);
    return img;
  };
  function reposer(mediaId) { (suivis[mediaId] || []).forEach(function (i) { if (i.isConnected) poser(i); }); }

  // ---------- Trouver le sujet d'une photo ----------
  var memoire = {}, enCours = {};
  function chargerImage(src) {
    return new Promise(function (ok, ko) { var i = new Image(); i.crossOrigin = "anonymous"; i.onload = function () { ok(i); }; i.onerror = function () { ko(new Error("Image illisible")); }; i.src = src; });
  }
  function urlAnalyse(m) { if (St.X.demo && m.url) return m.url; return (m.apercu_chemin && S.urls[m.apercu_chemin]) || S.urls[m.chemin + "#apercu"] || m.apercu_url || S.urls[m.chemin] || m.url || ""; }
  function chercherSujet(pubId, m) {
    if (m.type !== "image" || enCours[m.id]) return enCours[m.id];
    var u = urlAnalyse(m); if (!u) return null;
    enCours[m.id] = chargerImage(u).then(St.sujet).then(function (pt) {
      memoire[m.id] = pt; reposer(m.id);
      // Lili garde le résultat (une seule analyse par visuel) ; pour un client, il reste en mémoire
      if (St.estLili()) S.pubMedias.filter(function (x) { return x.media_id === m.id && !(x.cadrage && x.cadrage.point); }).forEach(function (x) {
        ecrire(x.publication_id, m.id, Object.assign({}, x.cadrage || {}, { point: pt }), true);
      });
      return pt;
    }).catch(function () { return null; });
    return enCours[m.id];
  }
  // Centre du sujet { x, y, visage } en fractions de la photo
  St.sujet = function (img) {
    return St.visages(img).then(function (vs) {
      var d = dimsImg(img);
      if (vs.length) {
        var grand = Math.max.apply(null, vs.map(function (v) { return v.l * v.h; }));
        vs = vs.filter(function (v) { return v.l * v.h >= grand * 0.2; });   // les visages d'arrière-plan ne comptent pas
        var x0 = Math.min.apply(null, vs.map(function (v) { return v.x; })), x1 = Math.max.apply(null, vs.map(function (v) { return v.x + v.l; }));
        var y0 = Math.min.apply(null, vs.map(function (v) { return v.y; })), y1 = Math.max.apply(null, vs.map(function (v) { return v.y + v.h; }));
        return { x: arrondi((x0 + x1) / 2 / d.l), y: arrondi((y0 + y1) / 2 / d.h), visage: true };
      }
      return zoneVivante(img);
    });
  };
  function arrondi(v) { return Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000; }
  // Sans visage : centre de gravité des contrastes et des couleurs vives, un peu attiré vers le centre
  function zoneVivante(img) {
    var d = dimsImg(img), k = 64 / Math.max(d.l, d.h), L = Math.max(8, Math.round(d.l * k)), H = Math.max(8, Math.round(d.h * k));
    var c = document.createElement("canvas"); c.width = L; c.height = H;
    var x = c.getContext("2d"); x.drawImage(img, 0, 0, L, H);
    var px = x.getImageData(0, 0, L, H).data, lum = new Float32Array(L * H), sat = new Float32Array(L * H);
    for (var i = 0; i < L * H; i++) {
      var r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      lum[i] = 0.3 * r + 0.59 * g + 0.11 * b; sat[i] = mx ? (mx - mn) / mx : 0;
    }
    var poids = [], total = 0;
    for (var yy = 1; yy < H - 1; yy++) for (var xx = 1; xx < L - 1; xx++) {
      var j = yy * L + xx, gx = lum[j + 1] - lum[j - 1], gy = lum[j + L] - lum[j - L];
      poids.push([xx, yy, Math.sqrt(gx * gx + gy * gy) / 255 + sat[j] * 0.12]);
    }
    // seulement les zones les plus nettes (le cinquième du haut du classement) : un fond flou ne compte pas
    poids.sort(function (a, b) { return b[2] - a[2]; });
    var sx = 0, sy = 0; poids.slice(0, Math.ceil(poids.length / 5)).forEach(function (p) { sx += p[0] * p[2]; sy += p[1] * p[2]; total += p[2]; });
    if (!total) return { x: 0.5, y: 0.5, visage: false };
    var cx = (sx / total + 0.5) / L, cy = (sy / total + 0.5) / H;
    return { x: arrondi(0.5 + (cx - 0.5) * 0.92), y: arrondi(0.5 + (cy - 0.5) * 0.92), visage: false };
  }

  // ---------- Visages : détecteur du navigateur (FaceDetector) ou pico.js (licence MIT, assets/vendeur/pico/) ----------
  var pico = null;
  function chargerPico() {
    if (pico) return pico;
    var base = SITE_LOCAL + "assets/vendeur/pico/";
    pico = new Promise(function (ok, ko) {
      if (window.pico) return ok();
      var sc = document.createElement("script"); sc.src = base + "pico.js?v=1"; sc.onload = ok; sc.onerror = function () { ko(new Error("pico")); }; document.head.appendChild(sc);
    }).then(function () { return fetch(base + "facefinder?v=1"); }).then(function (rep) { if (!rep.ok) throw new Error("cascade"); return rep.arrayBuffer(); })
      .then(function (buf) { return window.pico.unpack_cascade(new Int8Array(buf)); });
    pico.catch(function () { pico = null; });
    return pico;
  }
  // Tous les visages francs { x, y, l, h } en pixels de la photo ; essayé droit et la tête un peu penchée
  function visagesPico(img) {
    return chargerPico().then(function (classer) {
      var d = dimsImg(img), k = Math.min(1, 640 / Math.max(d.l, d.h)), L = Math.round(d.l * k), H = Math.round(d.h * k), trouves = [];
      [0, -0.35, 0.35].forEach(function (angle) {
        var c = document.createElement("canvas"); c.width = L; c.height = H; var x = c.getContext("2d");
        x.fillStyle = "#808080"; x.fillRect(0, 0, L, H);
        x.translate(L / 2, H / 2); x.rotate(angle); x.drawImage(img, -L / 2, -H / 2, L, H);
        var rgba = x.getImageData(0, 0, L, H).data, gris = new Uint8Array(L * H);
        for (var i = 0; i < L * H; i++) gris[i] = (2 * rgba[i * 4] + 7 * rgba[i * 4 + 1] + rgba[i * 4 + 2]) / 10;
        var dets = window.pico.run_cascade({ pixels: gris, nrows: H, ncols: L, ldim: L }, classer,
          { shiftfactor: 0.08, minsize: Math.max(24, Math.min(L, H) * 0.06), maxsize: Math.min(L, H), scalefactor: 1.1 });
        window.pico.cluster_detections(dets, 0.2).forEach(function (v) {
          if (v[3] < 8) return;
          var dx = v[1] - L / 2, dy = v[0] - H / 2, co = Math.cos(-angle), si = Math.sin(-angle);
          var cx = (L / 2 + dx * co - dy * si) / k, cy = (H / 2 + dx * si + dy * co) / k, s = v[2] / k;
          // le même visage vu sous deux angles ne compte qu'une fois (le plus sûr est gardé)
          var deja = trouves.filter(function (t) { return Math.abs(t.cx - cx) < s / 2 && Math.abs(t.cy - cy) < s / 2; })[0];
          if (deja) { if (v[3] > deja.q * (angle ? 1.15 : 1)) Object.assign(deja, { q: v[3], cx: cx, cy: cy, s: s }); return; }
          trouves.push({ q: v[3], cx: cx, cy: cy, s: s });
        });
      });
      return trouves.map(function (t) { return { x: t.cx - t.s / 2, y: t.cy - t.s / 2, l: t.s, h: t.s, q: t.q }; });
    });
  }
  St.visages = function (img) {
    var secours = function () { return visagesPico(img).catch(function () { return []; }); };
    if (typeof window.FaceDetector === "function") {
      try {
        return new window.FaceDetector({ fastMode: false, maxDetectedFaces: 10 }).detect(img).then(function (v) {
          if (!v || !v.length) return secours();
          return v.map(function (f) { var b = f.boundingBox; return { x: b.x, y: b.y, l: b.width, h: b.height }; });
        }).catch(secours);
      } catch (err) { /* détecteur présent mais indisponible */ }
    }
    return secours();
  };
  // Le plus grand visage (photo de signature)
  St.trouverVisage = function (img) {
    return St.visages(img).then(function (vs) {
      vs.sort(function (a, b) { return b.l * b.h - a.l * a.h; });
      return vs[0] ? { x: vs[0].x, y: vs[0].y, l: vs[0].l, h: vs[0].h } : null;
    });
  };

  // ---------- L'image publiée : le même cadre, en JPEG (diffusion.js) ----------
  St.imageCadree = function (img, pubId, m, r, largeurMax) {
    var d = dimsImg(img), c = St.cadre(pubId, m, r, d);
    var sx = c.x * d.l, sy = c.y * d.h, sw = c.l * d.l, sh = c.h * d.h, k = Math.min(1, (largeurMax || 1440) / sw);
    var t = document.createElement("canvas"); t.width = Math.round(sw * k); t.height = Math.round(sh * k);
    St.peindreCadre(t.getContext("2d"), t.width, t.height, img, d, c);
    return t;
  };
  // Le sujet d'un visuel, cherché au besoin (avant la préparation des images à publier)
  St.sujetPret = function (pubId, m) {
    if (St.cadrageDe(pubId, m.id).point || memoire[m.id] || m.type !== "image") return Promise.resolve();
    return Promise.resolve(chercherSujet(pubId, m));
  };

  // ======================================================================
  // Réglage à la main : un onglet par format demandé par les réseaux de la publication
  // ======================================================================
  St.formatsDe = function (p) {
    var vus = {}, liste = [];
    (p.reseaux && p.reseaux.length ? p.reseaux : ["instagram"]).forEach(function (rs) {
      var f = St.formatVisuel(p, rs), k = cle(f.r), nom = (St.RESEAUX[rs] || {}).nom || rs;
      if (vus[k]) { vus[k].reseaux.push(nom); return; }
      vus[k] = { r: f.r, nom: f.nom, reseaux: [nom] }; liste.push(vus[k]);
    });
    return liste;
  };
  St.ouvrirCadrage = function (p, m, rapres) {
    var formats = St.formatsDe(p), choix = formats[0], img = null, c = null;
    var cadreVue = el("div", { class: "cad-vue", tabindex: "0", role: "img", "aria-label": "Cadrage : glissez la photo pour la déplacer, flèches du clavier aussi" });
    var zoom = el("input", { type: "range", min: "1", max: "4", step: "0.01", value: "1", "aria-label": "Zoom" });
    var note = el("p", { class: "aide cad-note" });
    var onglets = el("nav", { class: "onglets-reseaux cad-onglets", "aria-label": "Format" });
    var entier = el("div", { class: "cad-entier" });
    function d() { return dimsImg(img); }
    function base() { return cadreAuto(d(), choix.r, null); }   // le plus grand cadre possible à ce format
    function dessinerOnglets() {
      onglets.textContent = "";
      formats.forEach(function (f) {
        var regle = !!(St.cadrageDe(p.id, m.id).formats || {})[cle(f.r)];
        onglets.appendChild(el("button", { type: "button", "aria-pressed": f === choix ? "true" : "false", onclick: function () { choix = f; ouvrirFormat(); } },
          [f.reseaux.join(" et ") + " · " + f.nom + (regle ? " (à la main)" : "")]));
      });
    }
    function peindre() {
      var im = cadreVue.querySelector("img"); if (!im) return;
      im.style.width = (100 / c.l) + "%"; im.style.height = (100 / c.h) + "%";
      im.style.left = (-c.x / c.l * 100) + "%"; im.style.top = (-c.y / c.h * 100) + "%";
      zoom.value = String(Math.max(1, Math.min(4, base().l / c.l)));
      // la photo entière, avec le cadre retenu en clair
      var r = entier.querySelector(".cad-entier-cadre");
      if (r) { r.style.left = c.x * 100 + "%"; r.style.top = c.y * 100 + "%"; r.style.width = c.l * 100 + "%"; r.style.height = c.h * 100 + "%"; }
    }
    function photoEntiere() { c = cadreEntier(d(), choix.r); peindre(); garder(); majEntier(); }
    var btnEntier = el("button", { type: "button", class: "btn-ligne", onclick: function () { if (c && c.entier) { c = base(); peindre(); garder(); majEntier(); } else photoEntiere(); } });
    function majEntier() {
      btnEntier.textContent = c && c.entier ? "Remplir le cadre" : "Photo entière (fond flou)";
      cadreVue.classList.toggle("fond-flou", !!(c && c.entier));
      if (c && c.entier) note.textContent = "Photo entière, centrée sur un fond flou.";
    }
    function ouvrirFormat() {
      c = St.cadre(p.id, m, choix.r, d());
      cadreVue.style.aspectRatio = String(choix.r);
      cadreVue.classList.toggle("large", choix.r > 1.2);
      dessinerOnglets(); peindre();
      var pt = St.cadrageDe(p.id, m.id).point || memoire[m.id];
      note.textContent = (St.cadrageDe(p.id, m.id).formats || {})[cle(choix.r)] ? "Cadré à la main pour " + choix.reseaux.join(" et ") + "." :
        pt && pt.visage ? "Cadré tout seul sur le visage ; glissez pour ajuster." : "Cadré tout seul sur le sujet de la photo ; glissez pour ajuster.";
      majEntier();
    }
    var minut = null;
    function garder() {
      clearTimeout(minut);
      minut = setTimeout(function () {
        var cad = Object.assign({}, St.cadrageDe(p.id, m.id)); cad.formats = Object.assign({}, cad.formats || {});
        cad.formats[cle(choix.r)] = c.entier ? { entier: true } : { x: arrondi(c.x), y: arrondi(c.y), l: arrondi(c.l), h: arrondi(c.h) };
        ecrire(p.id, m.id, cad).then(function () { reposer(m.id); dessinerOnglets(); note.textContent = "Cadré à la main pour " + choix.reseaux.join(" et ") + "."; });
      }, 250);
    }
    function deplacer(dx, dy) { if (c.entier) c = base(); c = borner({ l: c.l, h: c.h, x: c.x + dx, y: c.y + dy }); peindre(); garder(); }
    function zoomer(z) {
      if (c.entier) c = base();
      var b = base(), l = b.l / z, h = b.h / z, cx = c.x + c.l / 2, cy = c.y + c.h / 2;
      c = borner({ l: l, h: h, x: cx - l / 2, y: cy - h / 2 }); peindre(); garder();
    }
    var tire = null;
    cadreVue.addEventListener("pointerdown", function (ev) { if (!img) return; tire = { x: ev.clientX, y: ev.clientY }; cadreVue.setPointerCapture(ev.pointerId); cadreVue.classList.add("tire"); ev.preventDefault(); });
    cadreVue.addEventListener("pointermove", function (ev) {
      if (!tire) return; var b = cadreVue.getBoundingClientRect();
      deplacer(-(ev.clientX - tire.x) / b.width * c.l, -(ev.clientY - tire.y) / b.height * c.h); tire = { x: ev.clientX, y: ev.clientY };
    });
    ["pointerup", "pointercancel"].forEach(function (t) { cadreVue.addEventListener(t, function () { tire = null; cadreVue.classList.remove("tire"); }); });
    cadreVue.addEventListener("keydown", function (ev) {
      var f = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
      if (f) { ev.preventDefault(); ev.stopPropagation(); deplacer(f[0] * c.l / 24, f[1] * c.h / 24); }
    });
    cadreVue.addEventListener("wheel", function (ev) { if (!img) return; ev.preventDefault(); zoomer(Math.max(1, Math.min(4, Number(zoom.value) * (ev.deltaY < 0 ? 1.06 : 1 / 1.06)))); }, { passive: false });
    zoom.addEventListener("input", function () { zoomer(Number(zoom.value)); });
    function recentrer() {
      var cad = Object.assign({}, St.cadrageDe(p.id, m.id)); cad.formats = Object.assign({}, cad.formats || {}); delete cad.formats[cle(choix.r)];
      var fini = function () { ecrire(p.id, m.id, cad).then(function () { reposer(m.id); ouvrirFormat(); St.signaler("Cadrage automatique rétabli"); }); };
      if (cad.point || memoire[m.id] || !img) return fini();
      St.sujet(img).then(function (pt) { memoire[m.id] = pt; cad.point = pt; fini(); });
    }
    var src = S.urls[m.chemin] || m.url || urlAnalyse(m);
    St.fenetre({ titre: "Cadrage du visuel", classe: "fenetre-cadrage", sous: "Chaque réseau a son format : le visuel est cadré tout seul sur son sujet. Glissez la photo, zoomez avec le curseur ou la molette.",
      corps: [onglets, el("div", { class: "cad-zone" }, [cadreVue, el("div", { class: "cad-cote" }, [entier,
        el("label", { class: "cad-zoom" }, [el("span", { text: "Zoom" }), zoom]), note, btnEntier,
        el("button", { type: "button", class: "btn-ligne", onclick: recentrer }, ["Recadrer automatiquement"])])])],
      actions: [{ texte: "Terminé", principal: true, action: function (fermer) { fermer(); if (rapres) rapres(); } }] });
    chargerImage(src).catch(function () { return chargerImage(urlAnalyse(m)); }).then(function (i) {
      img = i;
      cadreVue.appendChild(el("img", { src: i.src, alt: "", class: "cadree", draggable: "false" }));
      cadreVue.style.setProperty("--fond", "url(\"" + i.src.replace(/"/g, "%22") + "\")");
      entier.appendChild(el("img", { src: i.src, alt: "" })); entier.appendChild(el("span", { class: "cad-entier-cadre" }));
      entier.style.aspectRatio = d().l + " / " + d().h;
      var pret = St.cadrageDe(p.id, m.id).point || memoire[m.id] ? Promise.resolve() : St.sujet(i).then(function (pt) { memoire[m.id] = pt; });
      return pret.then(ouvrirFormat);
    }, function () { note.textContent = "Cette image ne se lit pas."; });
  };
})(window.Studio);

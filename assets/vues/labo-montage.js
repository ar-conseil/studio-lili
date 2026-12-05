/* La table de montage du Laboratoire (04/12/2026, demande d'Antonin : « que ça ressemble à CapCut, en plus performant »).
   Un atelier sombre en plein écran : à gauche les médias, les textes, la musique et l'agent ; au centre l'aperçu (on
   attrape un texte pour le déplacer) ; à droite les réglages de ce qui est sélectionné ; en bas les pistes (textes,
   vidéo, musique) avec une tête de lecture. On glisse un plan pour changer l'ordre, on tire ses bords pour le rogner,
   on le divise à la tête de lecture, on cale les coupes sur le rythme de la musique. Annuler / rétablir.
   Clavier : Espace lire, S diviser, Suppr retirer, flèches reculer / avancer, Cmd+Z annuler, Maj+Cmd+Z rétablir,
   Cmd+D dupliquer, Échap désélectionner.
   Tout passe par la recette (labo_projets.recette) et le moteur de laboratoire.js ; rien n'est publié d'ici. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, Lb = St.laboratoire, L = Lb.etat, Mu = St.laboMusique;
  var borne = Lb.borne, arr = Lb.arr, sec = Lb.sec, chrono = Lb.chrono, dureePlan = Lb.dureePlan;
  Lb.FILTRES = [
    ["naturel", "Naturel", { exposition: 0, contraste: 0, saturation: 0, chaleur: 0, vignette: 0, grain: 0 }],
    ["lumineux", "Lumineux", { exposition: 14, contraste: 6, saturation: 6, chaleur: 4, vignette: 0, grain: 0 }],
    ["chaleureux", "Chaleureux", { exposition: 6, contraste: 8, saturation: 10, chaleur: 26, vignette: 8, grain: 0 }],
    ["frais", "Frais", { exposition: 6, contraste: 8, saturation: 4, chaleur: -22, vignette: 0, grain: 0 }],
    ["net", "Net", { exposition: 0, contraste: 28, saturation: 12, chaleur: 0, vignette: 12, grain: 0 }],
    ["doux", "Doux", { exposition: 10, contraste: -14, saturation: -10, chaleur: 8, vignette: 0, grain: 0 }],
    ["eclatant", "Éclatant", { exposition: 4, contraste: 14, saturation: 34, chaleur: 4, vignette: 0, grain: 0 }],
    ["film", "Film", { exposition: -4, contraste: 14, saturation: -14, chaleur: 14, vignette: 22, grain: 28 }],
    ["ancien", "Ancien", { exposition: 2, contraste: 6, saturation: -40, chaleur: 40, vignette: 20, grain: 18 }],
    ["nb", "Noir et blanc", { exposition: 4, contraste: 20, saturation: 0, chaleur: 0, vignette: 14, grain: 10, noir_blanc: true }]
  ];
  Lb.appliquerFiltre = function (look, id) {
    var f = Lb.FILTRES.filter(function (x) { return x[0] === id; })[0]; if (!f) return;
    Lb.REGLAGES.forEach(function (k) { look[k[0]] = f[2][k[0]] || 0; }); if (f[2].noir_blanc) look.noir_blanc = true; else delete look.noir_blanc; look.filtre = id;
  };
  var COULEURS = ["#ffffff", "#1E1A17", "#F4D35E", "#F28482", "#84A59D", "#5B8DEF"], ACCENTS = ["#FFD84A", "#FF5C5C", "#FF8A3D", "#6EE7B7", "#7CC4FF", "#F5A8FF", "#ffffff"];
  var EXEMPLES = { accroche: "Accroche", impact: "IMPACT", "sous-titre": "Sous-titre", bulle: "Bulle", surligne: "Surligné", titre: "Titre", neon: "Néon", contour: "CONTOUR", retro: "RÉTRO", minimal: "M I N I M A L", etiquette: "Nouveau", appel: "Enregistrez", carton: "Carton" };
  // État de l'atelier, gardé d'un dessin à l'autre pour un même projet
  var E = { id: null, sel: null, ech: 90, onglet: "medias", droite: "reglages", pile: [], avenir: [] };
  var A = null;   // l'atelier affiché : { p, r, m, racine, ... }

  function icone(n, t) { var b = St.icone(n); if (t) b.setAttribute("title", t); return b; }
  function bouton(ic, texte, action, o) {
    o = o || {};
    return el("button", { type: "button", class: "lm-btn" + (o.classe ? " " + o.classe : ""), title: o.titre || null, "aria-label": texte ? null : o.titre, disabled: o.inactif ? true : null, onclick: action }, [ic ? St.icone(ic) : null, texte ? el("span", { text: texte }) : null]);
  }
  function durees() { return (A.p.options || {}).durees || {}; }
  function piste() { return A.r.musique && A.r.musique.piste; }
  function bpm() { var pi = piste(); return pi ? (pi.bpm || Mu.bpm(pi.id) || 0) : 0; }
  function selection(type) { return E.sel && (!type || E.sel.type === type) ? E.sel : null; }

  // ---------- Historique, enregistrement ----------
  function memoriser() { E.pile.push(JSON.stringify(A.r)); if (E.pile.length > 60) E.pile.shift(); E.avenir = []; majHistorique(); }
  // Après une retouche. « structure » : les plans ont changé (ordre, durée, nombre) ; sinon on redessine seulement l'image.
  function valider(structure, sansPanneau) {
    if (structure) { Lb.normaliser(A.r, durees()); A.m.batir(); peindrePistes(); } else if (!A.m.etat.joue) A.m.dessiner();
    if (!sansPanneau) peindreDroite();
    Lb.garder(A.p); majSortieBarre();
  }
  function revenir(vers, depuis) {
    if (!vers.length) return;
    depuis.push(JSON.stringify(A.r));
    var etat = JSON.parse(vers.pop()), format = A.r.format, mus = JSON.stringify(A.r.musique.piste || null);
    Object.keys(A.r).forEach(function (k) { delete A.r[k]; }); Object.assign(A.r, etat);
    E.sel = null; Lb.normaliser(A.r, durees());
    if (A.r.format !== format) { Lb.garder(A.p, true); return; }
    A.m.batir(); if (JSON.stringify(A.r.musique.piste || null) !== mus) A.m.musique();
    peindrePistes(); peindreDroite(); peindreGauche(); Lb.garder(A.p); majHistorique();
  }
  function majHistorique() { if (!A || !A.btnAnnuler) return; A.btnAnnuler.disabled = !E.pile.length; A.btnRefaire.disabled = !E.avenir.length; }
  function majSortieBarre() { if (A && A.btnExport) A.btnExport.classList.toggle("fait", !!L.resultats[A.p.id]); }

  // ---------- Gestes sur les plans, les textes, la musique ----------
  function selectionner(sel, garderPanneau) {
    E.sel = sel; if (sel && !garderPanneau) E.droite = "reglages";
    marquerSelection(); peindreDroite(); majOutils(); majCadreTexte();
  }
  function ajouterPlan(med) {
    var faire = function (d) {
      memoriser();
      if (d) A.p.options = Object.assign({}, A.p.options, { durees: Object.assign({}, durees(), (function () { var o = {}; o[med.id] = d; return o; })()) });
      var i = selection("plan") ? E.sel.i + 1 : A.r.plans.length, video = med.type === "video";
      A.r.plans.splice(i, 0, { media: med.id, debut: 0, fin: video ? Math.min(d || 3, 3) : 2, vitesse: 1, mouvement: video ? "fixe" : "zoom-avant", x: .5, y: .5, zoom: 1, transition: "coupe", son: video, note: "" });
      if ((A.p.media_ids || []).indexOf(med.id) < 0) { A.p.media_ids = (A.p.media_ids || []).concat([med.id]); St.maj("labo_projets", A.p.id, { media_ids: A.p.media_ids, options: A.p.options }).catch(function () {}); }
      E.sel = { type: "plan", i: i }; valider(true); A.m.aller(A.m.plans[i] ? A.m.plans[i].debut + .01 : 0);
    };
    if (med.type !== "video" || durees()[med.id]) return faire(durees()[med.id]);
    var v = document.createElement("video"); v.preload = "metadata"; v.muted = true;
    v.onloadedmetadata = function () { var d = isFinite(v.duration) ? arr(v.duration) : 0; v.removeAttribute("src"); v.load(); faire(d); };
    v.onerror = function () { St.signaler("Vidéo illisible dans ce navigateur.", true); };
    v.src = Lb.urlPleine(med);
  }
  function ajouterTexte(style) {
    memoriser();
    var t = Math.min(Math.max(0, A.m.total - 1), A.m.etat.t), a = Math.min(A.m.total, t + 2.5);
    A.r.textes.push({ de: arr(t), a: arr(a), texte: style === "appel" ? "Enregistrez pour plus tard" : style === "carton" ? "À très vite" : style === "sous-titre" || style === "etiquette" || style === "minimal" ? "Votre texte" : "Votre *texte*", style: style,
      position: /^(accroche|titre|impact|neon|contour|retro|carton)$/.test(style) ? "centre" : "bas", animation: ({ accroche: "mot-a-mot", impact: "zoom", bulle: "pop", surligne: "balayage", neon: "flou", contour: "lettres", retro: "tombe", minimal: "lettres", "sous-titre": "karaoke", appel: "pop", etiquette: "glisse-gauche", carton: "apparait" })[style] || "apparait" });
    E.sel = { type: "texte", i: A.r.textes.length - 1 }; valider(true);
    A.m.aller((t + a) / 2);
    var z = A.droite.querySelector("textarea"); if (z) { z.focus(); z.select(); }
  }
  function diviser() {
    var t = A.m.etat.t, s = selection("texte");
    if (s) {
      var tx = A.r.textes[s.i];
      if (tx && t > tx.de + .3 && t < tx.a - .3) { memoriser(); var suite = Object.assign({}, tx, { de: arr(t) }); tx.a = arr(t); A.r.textes.splice(s.i + 1, 0, suite); return valider(true); }
    }
    var i = -1; A.m.plans.forEach(function (x, j) { if (t >= x.debut && t < x.debut + x.duree) i = j; });
    var x = A.m.plans[i]; if (!x) return;
    var local = t - x.debut;
    if (local < .25 || x.duree - local < .25) return St.signaler("Placez la tête de lecture au milieu d'un plan pour le diviser.", true);
    memoriser();
    var pl = A.r.plans[i], b = Object.assign({}, pl, { transition: "coupe", note: "" });
    if (x.video) { var c = arr(pl.debut + Lb.sourceA(pl, local)); b.debut = c; pl.fin = c; } else { b.fin = arr(x.duree - local); pl.fin = arr(local); }
    A.r.plans.splice(i + 1, 0, b); E.sel = { type: "plan", i: i + 1 }; valider(true);
  }
  function dupliquer() {
    var s = selection(); if (!s || s.type === "musique") return;
    memoriser();
    if (s.type === "plan") { A.r.plans.splice(s.i + 1, 0, Object.assign({}, A.r.plans[s.i], { transition: "coupe" })); E.sel = { type: "plan", i: s.i + 1 }; }
    else { var tx = A.r.textes[s.i], d = tx.a - tx.de, de = Math.min(Math.max(0, A.m.total - d), tx.a); A.r.textes.push(Object.assign({}, tx, { de: arr(de), a: arr(de + d) })); E.sel = { type: "texte", i: A.r.textes.length - 1 }; }
    valider(true);
  }
  function retirer() {
    var s = selection(); if (!s) return;
    if (s.type === "plan" && A.r.plans.length < 2) return St.signaler("Il faut garder au moins un plan.", true);
    memoriser();
    if (s.type === "plan") A.r.plans.splice(s.i, 1); else if (s.type === "texte") A.r.textes.splice(s.i, 1); else { delete A.r.musique.piste; A.m.musique(); }
    E.sel = null; valider(true); peindreGauche();
  }
  function poserMusique(id) {
    memoriser(); Mu.taire();
    if (!id) delete A.r.musique.piste;
    else A.r.musique.piste = { id: id, debut: Mu.decalage(id), volume: 70, fondu: true, bpm: Mu.bpm(id) || 0 };
    E.sel = id ? { type: "musique" } : null;
    A.m.musique().then(function () {
      // Tempo d'un fichier importé : estimé une fois, modifiable ensuite
      var pi = piste(); if (pi && pi.id === id && !pi.bpm && /^media:/.test(id)) Mu.tampon(id, A.m.contexte()).then(function (b) { var v = Mu.bpmDe(b); if (v) Mu.noterBpm(id, v); if (v && piste() && piste().id === id) { piste().bpm = v; Lb.garder(A.p); peindrePistes(); peindreDroite(); } }, function () {});
      peindrePistes();
    });
    valider(true); peindreGauche();
  }
  // Chaque coupe tombe sur un temps de la musique (le plan garde au moins un temps)
  function calerSurRythme() {
    var b = bpm(); if (!b) return St.signaler("Posez d'abord une musique : ses temps servent de repères.", true);
    memoriser();
    var temps = 60 / b, decal = (piste().debut || 0) % temps, cumul = 0, n = 0, grille = function (t) { return Math.round((t + decal) / temps) * temps - decal; };
    A.r.plans.forEach(function (pl) {
      var m = St.media(pl.media), video = m.type === "video", d = dureePlan(pl), v = (pl.vitesse || 1) * (pl.fin - pl.debut) / (pl.vitesse || 1) / Math.max(.2, d), cible = grille(cumul + d);
      if (cible - cumul < temps * .6) cible += temps;
      var nd = cible - cumul;
      if (video) { var max = durees()[m.id] || 3600; while (pl.debut + nd * v > max + .01 && nd > temps * 1.5) nd -= temps; pl.fin = Math.round(Math.min(max, pl.debut + nd * v) * 100) / 100; }
      else pl.fin = Math.round(Math.min(10, nd) * 100) / 100;
      if (Math.abs(dureePlan(pl) - d) > .02) n++;
      cumul += dureePlan(pl);
    });
    valider(true); St.signaler(n ? n + (n > 1 ? " coupes calées" : " coupe calée") + " sur le rythme" : "Les coupes tombaient déjà sur le rythme");
  }

  // ---------- Les pistes ----------
  function px(t) { return Math.round(t * E.ech * 10) / 10; }
  function aimanter(t, sauf) {   // colle un instant aux repères voisins : tête de lecture, coupes, temps de la musique
    var reperes = [A.m.etat.t], b = bpm(), seuil = 7 / E.ech, mieux = t, ecart = seuil;
    A.m.plans.forEach(function (x) { reperes.push(x.debut, x.debut + x.duree); });
    if (b) { var temps = 60 / b, decal = (piste().debut || 0) % temps, k = Math.round((t + decal) / temps); reperes.push(k * temps - decal); }
    reperes.forEach(function (r) { if (r !== sauf && Math.abs(r - t) < ecart) { ecart = Math.abs(r - t); mieux = r; } });
    return mieux;
  }
  function glisser(ev, sur, fin) {
    var x0 = ev.clientX, bouge = false, cible = ev.currentTarget;
    try { cible.setPointerCapture(ev.pointerId); } catch (e) { /* pointeur déjà relâché */ }
    var mouv = function (e2) { var dx = e2.clientX - x0; if (!bouge && Math.abs(dx) < 4) return; bouge = true; sur(dx, e2); };
    var haut = function (e2) { cible.removeEventListener("pointermove", mouv); cible.removeEventListener("pointerup", haut); cible.removeEventListener("pointercancel", haut); fin(bouge, e2); };
    cible.addEventListener("pointermove", mouv); cible.addEventListener("pointerup", haut); cible.addEventListener("pointercancel", haut);
  }
  function rangsTextes() {   // les textes qui se chevauchent passent sur une autre ligne
    var fins = [], rangs = [];
    A.r.textes.map(function (t, i) { return i; }).sort(function (a, b) { return A.r.textes[a].de - A.r.textes[b].de; }).forEach(function (i) {
      var t = A.r.textes[i], k = 0; while (k < fins.length && fins[k] > t.de + .01) k++; fins[k] = t.a; rangs[i] = k;
    });
    return { rangs: rangs, n: Math.max(1, fins.length) };
  }
  function peindrePistes() {
    if (!A) return;
    var r = A.r, m = A.m, total = m.total, large = Math.max(px(total) + 240, 600), zone = A.pistes; zone.textContent = "";
    var fond = el("div", { class: "lm-fond", style: { width: large + "px" } });
    // La règle : secondes, et temps de la musique s'il y en a une
    var regle = el("div", { class: "lm-regle", onpointerdown: function (ev) { viser(ev); glisser(ev, function (dx, e2) { viser(e2); }, function () {}); } });
    var pas = E.ech >= 140 ? .5 : E.ech >= 60 ? 1 : E.ech >= 30 ? 2 : 5;
    for (var t = 0; t <= total + 240 / E.ech; t += pas) regle.appendChild(el("span", { class: "lm-grad", style: { left: px(t) + "px" }, text: t % 1 ? "" : chrono(t) }));
    var b = bpm();
    if (b && E.ech >= 40) { var temps = 60 / b, decal = (piste().debut || 0) % temps; for (var tb = temps - decal; tb < total; tb += temps) regle.appendChild(el("i", { class: "lm-temps", style: { left: px(tb) + "px" } })); }
    fond.appendChild(regle);
    function viser(ev) { var bo = fond.getBoundingClientRect(); m.arreter(); m.aller(Math.max(0, Math.min(total - .01, (ev.clientX - bo.left) / E.ech))); }

    // Piste des textes
    var rg = rangsTextes(), pt = el("div", { class: "lm-piste lm-piste-textes", "data-nom": "Textes", style: { height: (rg.n * 30 + 6) + "px" }, onpointerdown: function (ev) { if (ev.target === pt) { selectionner(null); viser(ev); } } });
    A.elsTextes = r.textes.map(function (tx, i) {
      var c = el("div", { class: "lm-clip lm-texte" + (selection("texte") && E.sel.i === i ? " choisi" : ""), style: { left: px(tx.de) + "px", width: Math.max(14, px(tx.a - tx.de)) + "px", top: (3 + rg.rangs[i] * 30) + "px" }, title: tx.texte },
        [el("i", { class: "lm-poignee g" }), el("span", { text: tx.texte }), el("i", { class: "lm-poignee d" })]);
      c.onpointerdown = function (ev) {
        ev.stopPropagation(); selectionner({ type: "texte", i: i });
        var cote = ev.target.classList.contains("lm-poignee") ? (ev.target.classList.contains("g") ? "g" : "d") : "", de0 = tx.de, a0 = tx.a, pris = false;
        glisser(ev, function (dx) {
          if (!pris) { memoriser(); pris = true; }
          var dt = dx / E.ech;
          if (cote === "g") tx.de = arr(borne(aimanter(de0 + dt), 0, a0 - .3, de0));
          else if (cote === "d") tx.a = arr(borne(aimanter(a0 + dt), de0 + .3, total, a0));
          else { var d = a0 - de0, de = borne(aimanter(de0 + dt), 0, total - d, de0); tx.de = arr(de); tx.a = arr(de + d); }
          c.style.left = px(tx.de) + "px"; c.style.width = Math.max(14, px(tx.a - tx.de)) + "px"; if (!m.etat.joue) m.dessiner();
        }, function (bouge) { if (bouge) { valider(false); peindrePistes(); } else { m.arreter(); if (m.etat.t < tx.de || m.etat.t >= tx.a) m.aller((tx.de + tx.a) / 2); } });
      };
      pt.appendChild(c); return c;
    });
    if (!r.textes.length) pt.appendChild(el("button", { type: "button", class: "lm-vide", onclick: function () { E.onglet = "texte"; peindreGauche(); } }, [St.icone("plus"), "Ajouter un texte"]));
    fond.appendChild(pt);

    // Piste vidéo : les plans bout à bout
    var pv = el("div", { class: "lm-piste lm-piste-video", "data-nom": "Vidéo", onpointerdown: function (ev) { if (ev.target === pv) { selectionner(null); viser(ev); } } });
    var repere = el("i", { class: "lm-insertion" });
    A.elsPlans = m.plans.map(function (x, i) {
      var pl = x.p, c = el("div", { class: "lm-clip lm-plan" + (x.video ? " video" : "") + (selection("plan") && E.sel.i === i ? " choisi" : ""), style: { left: px(x.debut) + "px", width: Math.max(10, px(x.duree) - 2) + "px" }, title: Lb.nomMedia(x.m) + " · " + sec(x.duree) },
        [el("i", { class: "lm-poignee g" }), el("span", { class: "lm-plan-nom" }, [el("b", { text: String(i + 1) }), sec(x.duree) + (pl.vitesse && pl.vitesse !== 1 ? " · x" + String(pl.vitesse).replace(".", ",") : "")]),
          x.video && pl.son ? St.icone("micro", "lm-plan-son") : null, i && pl.transition !== "coupe" ? el("i", { class: "lm-transition", title: "Transition : " + Lb.TRANSITIONS[pl.transition] }) : null, el("i", { class: "lm-poignee d" })]);
      var img = m.apercu(i, 72) || (!x.video ? Lb.urlLegere(x.m) : ""); if (img) c.style.backgroundImage = "url(\"" + img + "\")";
      c.onpointerdown = function (ev) {
        ev.stopPropagation(); selectionner({ type: "plan", i: i });
        var cote = ev.target.classList.contains("lm-poignee") ? (ev.target.classList.contains("g") ? "g" : "d") : "", deb0 = pl.debut, fin0 = pl.fin, v = pl.vitesse || 1, max = durees()[x.m.id] || 3600, pris = false, vers = i;
        glisser(ev, function (dx, e2) {
          if (!pris) { memoriser(); pris = true; m.arreter(); }
          var dt = dx / E.ech;
          if (cote) {
            // Rogner : le bord suit la souris, les plans suivants se décalent (piste aimantée)
            if (cote === "d") { var finT = aimanter(x.debut + (fin0 - (x.video ? deb0 : 0)) / v + dt, null) - x.debut; if (x.video) pl.fin = Math.round(borne(deb0 + finT * v, deb0 + .3, max, fin0) * 100) / 100; else pl.fin = Math.round(borne(finT, .4, 10, fin0) * 100) / 100; }
            else if (x.video) pl.debut = Math.round(borne(deb0 + dt * v, 0, fin0 - .3, deb0) * 100) / 100; else pl.fin = Math.round(borne(fin0 - dt, .4, 10, fin0) * 100) / 100;
            var cumul = 0; A.elsPlans.forEach(function (ce, j) { var d = dureePlan(A.r.plans[j]); ce.style.left = px(cumul) + "px"; ce.style.width = Math.max(10, px(d) - 2) + "px"; cumul += d; });
            c.querySelector(".lm-plan-nom").lastChild.textContent = sec(dureePlan(pl));
          } else {
            // Déplacer : le plan suit la souris, un trait montre où il se posera
            c.classList.add("porte"); c.style.transform = "translateX(" + dx + "px)";
            var bo = fond.getBoundingClientRect(), tp = (e2.clientX - bo.left) / E.ech; vers = m.plans.length;
            for (var j = 0; j < m.plans.length; j++) if (tp < m.plans[j].debut + m.plans[j].duree / 2) { vers = j; break; }
            repere.style.left = px(vers < m.plans.length ? m.plans[vers].debut : total) + "px"; repere.style.display = vers === i || vers === i + 1 ? "none" : "block";
          }
        }, function (bouge) {
          repere.style.display = "none"; c.classList.remove("porte"); c.style.transform = "";
          if (!bouge) { if (m.etat.t < x.debut || m.etat.t >= x.debut + x.duree) { m.arreter(); m.aller(x.debut + .01); } return; }
          if (!cote) { if (vers === i || vers === i + 1) { E.pile.pop(); majHistorique(); return; } var o = A.r.plans.splice(i, 1)[0], nv = vers > i ? vers - 1 : vers; A.r.plans.splice(nv, 0, o); E.sel = { type: "plan", i: nv }; }
          valider(true);
        });
      };
      pv.appendChild(c); return c;
    });
    pv.appendChild(repere);
    pv.appendChild(el("button", { type: "button", class: "lm-plus", style: { left: (px(total) + 8) + "px" }, title: "Ajouter un média", "aria-label": "Ajouter un média", onclick: function () { E.onglet = "medias"; peindreGauche(); } }, [St.icone("plus")]));
    fond.appendChild(pv);

    // Piste de la musique
    var pm = el("div", { class: "lm-piste lm-piste-musique", "data-nom": "Musique" }), pi = piste();
    if (pi) {
      var onde = el("canvas", { class: "lm-onde", height: "40" }), cm = el("div", { class: "lm-clip lm-musique" + (selection("musique") ? " choisi" : ""), style: { left: "0px", width: Math.max(20, px(total) - 2) + "px" }, onpointerdown: function (ev) { ev.stopPropagation(); selectionner({ type: "musique" }); } },
        [onde, el("span", {}, [St.icone("musique"), Mu.nom(pi.id) + (bpm() ? " · " + bpm() + " par minute" : "")])]);
      pm.appendChild(cm); A.elMusique = cm;
      Mu.tampon(pi.id, m.contexte()).then(function (tamp) {
        if (!onde.isConnected) return;
        var l = onde.width = Math.max(20, Math.round(px(total))), c2 = onde.getContext("2d"), n = Math.floor(l / 3), parSec = 40, cr = Mu.cretes(tamp, Math.max(8, Math.round(tamp.duration * parSec)));
        c2.fillStyle = "rgba(255,255,255,.55)";
        for (var k = 0; k < n; k++) { var ts = (k * 3 / E.ech + (pi.debut || 0)) % tamp.duration, v = cr[Math.floor(ts * parSec) % cr.length] || 0, h = Math.max(2, v * 34); c2.fillRect(k * 3, 20 - h / 2, 2, h); }
      }, function () {});
    } else pm.appendChild(el("button", { type: "button", class: "lm-vide", onclick: function () { E.onglet = "musique"; peindreGauche(); } }, [St.icone("musique"), "Ajouter une musique"]));
    fond.appendChild(pm);
    A.tete = el("i", { class: "lm-tete" }); fond.appendChild(A.tete); A.fond = fond;
    zone.appendChild(fond);
    A.tete.style.transform = "translateX(" + px(m.etat.t) + "px)";
    majOutils();
    // Les images des plans arrivent quand les vidéos sont chargées
    m.prets.then(function () { if (!A || A.m !== m) return; (A.elsPlans || []).forEach(function (c, i) { if (!c.style.backgroundImage) { var u = m.apercu(i, 72); if (u) c.style.backgroundImage = "url(\"" + u + "\")"; } }); });
  }
  function marquerSelection() {
    (A.elsPlans || []).forEach(function (c, i) { c.classList.toggle("choisi", !!selection("plan") && E.sel.i === i); });
    (A.elsTextes || []).forEach(function (c, i) { c.classList.toggle("choisi", !!selection("texte") && E.sel.i === i); });
    if (A.elMusique) A.elMusique.classList.toggle("choisi", !!selection("musique"));
  }
  function majOutils() {
    if (!A || !A.outils) return;
    var s = selection();
    A.outils.dupliquer.disabled = !s || s.type === "musique"; A.outils.retirer.disabled = !s || (s.type === "plan" && A.r.plans.length < 2);
    A.outils.rythme.disabled = !bpm();
  }
  // Le cadre autour du texte sélectionné, sur l'aperçu
  function majCadreTexte() {
    if (!A || !A.cadre) return;
    var s = selection("texte"), b = s && A.m.etat.boites.filter(function (x) { return x.i === s.i; })[0];
    A.cadre.style.display = b ? "block" : "none";
    if (b) { A.cadre.style.left = (b.b[0] * 100) + "%"; A.cadre.style.top = (b.b[1] * 100) + "%"; A.cadre.style.width = (b.b[2] * 100) + "%"; A.cadre.style.height = (b.b[3] * 100) + "%"; }
  }

  // ---------- Panneau de gauche : médias, texte, musique, agent ----------
  function peindreGauche() {
    if (!A) return;
    var p = A.p, r = A.r, z = A.gauche; z.textContent = "";
    var onglets = [["medias", "Médias", "mediatheque"], ["texte", "Texte", "plume"], ["musique", "Musique", "musique"], ["agent", "Agent", "etincelle"]];
    z.appendChild(el("div", { class: "lm-onglets", role: "tablist" }, onglets.map(function (o) {
      return el("button", { type: "button", role: "tab", "aria-selected": E.onglet === o[0] ? "true" : "false", class: E.onglet === o[0] ? "actif" : "", onclick: function () { E.onglet = o[0]; Mu.taire(); peindreGauche(); } }, [St.icone(o[2]), el("span", { text: o[1] })]);
    })));
    var corps = el("div", { class: "lm-corps" }); z.appendChild(corps);
    if (E.onglet === "medias") {
      var medias = (p.media_ids || []).map(St.media).filter(Boolean);
      var fichier = el("input", { type: "file", accept: "image/*,video/*", multiple: true, hidden: true, onchange: function () {
        var fs = [].slice.call(fichier.files); if (!fs.length) return; St.signaler("Import en cours…");
        fs.reduce(function (pr, f) { return pr.then(function () { return St.televerser(f, p.espace_id, "Laboratoire", { visibilite: "interne" }).then(function (m) { p.media_ids = (p.media_ids || []).concat([m.id]); }); }); }, Promise.resolve())
          .then(function () { return St.maj("labo_projets", p.id, { media_ids: p.media_ids }); }).then(function () { St.signaler("Importé : cliquez sur un média pour l'ajouter au montage"); peindreGauche(); }, function (x) { St.signaler("Import impossible : " + x.message, true); });
      } });
      corps.appendChild(el("div", { class: "lm-rangee" }, [
        bouton("mediatheque", "Médiathèque", function () { Lb.choisirMedias(p.espace_id, "reel", p.media_ids).then(function (ids) { p.media_ids = ids.concat((p.media_ids || []).filter(function (id) { return ids.indexOf(id) < 0 && r.plans.some(function (pl) { return pl.media === id; }); })); St.maj("labo_projets", p.id, { media_ids: p.media_ids }).catch(function () {}); peindreGauche(); }); }),
        bouton("deposer", "Importer", function () { fichier.click(); }), fichier]));
      corps.appendChild(el("p", { class: "lm-aide", text: "Cliquez sur un média pour l'ajouter au montage" + (selection("plan") ? ", après le plan sélectionné." : ", à la fin.") }));
      corps.appendChild(el("div", { class: "lm-medias" }, medias.map(function (m) {
        var n = r.plans.filter(function (pl) { return pl.media === m.id; }).length;
        return el("button", { type: "button", class: "lm-media", title: Lb.nomMedia(m), onclick: function () { ajouterPlan(m); } }, [Lb.vignette(m), n ? el("b", { text: String(n), title: "Utilisé " + n + " fois" }) : null, el("i", {}, [St.icone("plus")])]);
      })));
    } else if (E.onglet === "texte") {
      corps.appendChild(el("p", { class: "lm-aide", text: "Le texte se pose à la tête de lecture. Ensuite, attrapez-le sur l'image pour le déplacer." }));
      corps.appendChild(el("div", { class: "lm-styles" }, Object.keys(Lb.STYLES).map(function (k) {
        return el("button", { type: "button", class: "lm-style s-" + k, onclick: function () { ajouterTexte(k); } }, [el("span", { text: EXEMPLES[k] || "Texte" }), el("small", { text: Lb.STYLES[k] })]);
      })));
    } else if (E.onglet === "musique") {
      var pi = piste(), ligne = function (id, nom, sous) {
        var ecoute = el("button", { type: "button", class: "lm-ecoute", "aria-label": "Écouter " + nom, title: "Écouter", onclick: function () {
          var joue = Mu.enEcoute() === id; A.m.arreter(); corps.querySelectorAll(".lm-ecoute.joue").forEach(function (b) { b.classList.remove("joue"); b.textContent = ""; b.appendChild(St.icone("lecture")); });
          Mu.ecouter(id, function () { ecoute.classList.remove("joue"); ecoute.textContent = ""; ecoute.appendChild(St.icone("lecture")); }).then(function (ok) { if (ok) { ecoute.classList.add("joue"); ecoute.textContent = ""; ecoute.appendChild(St.icone("pause")); } }, function (x) { St.signaler(x.message, true); });
          if (joue) Mu.taire();
        } }, [St.icone("lecture")]);
        return el("div", { class: "lm-morceau" + (pi && pi.id === id ? " choisi" : "") }, [ecoute, el("div", {}, [el("b", { text: nom }), el("small", { text: sous })]),
          pi && pi.id === id ? el("span", { class: "lm-pose", text: "Posée" }) : bouton(null, "Utiliser", function () { poserMusique(id); }, { classe: "plein" })]);
      };
      var audio = el("input", { type: "file", accept: "audio/*,.mp3,.m4a,.wav", hidden: true, onchange: function () {
        var f = audio.files[0]; if (!f) return; St.signaler("Import de la musique…");
        St.televerser(f, p.espace_id, "Musiques", { visibilite: "interne" }).then(function (m) { poserMusique("media:" + m.id); St.signaler("Musique importée"); }, function (x) { St.signaler("Import impossible : " + x.message, true); });
      } });
      var eb = Mu.espaceBiblio(), importees = Mu.biblio(p.espace_id), vrais = Mu.liste.filter(function (d) { return d.vrai; }), boucles = Mu.liste.filter(function (d) { return !d.vrai; });
      // Un son court (16 s au plus) est rangé comme bruitage, un son long comme musique
      var dureeDe = function (f) { return new Promise(function (ok) { var a = new Audio(), u = URL.createObjectURL(f), fin = function (d) { URL.revokeObjectURL(u); ok(d); }; a.preload = "metadata"; a.onloadedmetadata = function () { fin(isFinite(a.duration) ? a.duration : 60); }; a.onerror = function () { fin(60); }; setTimeout(function () { fin(60); }, 5000); a.src = u; }); };
      audio.onchange = function () {
        var fs = [].slice.call(audio.files), nb = 0, dernier = null; if (!fs.length) return; St.signaler("Import en cours…");
        fs.reduce(function (pr, f) { return pr.then(function () { return dureeDe(f); }).then(function (d) { var bruit = d <= 16; if (bruit) nb++; return St.televerser(f, (eb || {}).id || p.espace_id, bruit ? "Bruitages" : "Musiques", { visibilite: "interne" }).then(function (m) { if (!bruit) dernier = m; }); }); }, Promise.resolve())
          .then(function () { var mus = fs.length - nb; St.signaler([mus ? mus + (mus > 1 ? " musiques" : " musique") : "", nb ? nb + (nb > 1 ? " bruitages" : " bruitage") : ""].filter(Boolean).join(" et ") + " dans votre bibliothèque"); if (fs.length === 1 && dernier) poserMusique("media:" + dernier.id); else peindreGauche(); }, function (x) { St.signaler("Import impossible : " + x.message, true); });
      };
      audio.multiple = true;
      corps.appendChild(el("h4", { text: "Ma bibliothèque" }));
      importees.forEach(function (m) { corps.appendChild(ligne("media:" + m.id, Mu.nom("media:" + m.id), "Votre fichier" + (Mu.bpm("media:" + m.id) ? " · " + Mu.bpm("media:" + m.id) + " par minute" : ""))); });
      if (!importees.length) corps.appendChild(el("p", { class: "lm-aide", text: "Déposez ici les musiques et les bruitages que vous téléchargez (Pixabay, par exemple), plusieurs à la fois si vous voulez : ils restent privés et sont proposés pour toutes vos clientes, et à l'agent." }));
      var nbBruits = Mu.bruitsBiblio(p.espace_id).length;
      if (nbBruits) corps.appendChild(el("p", { class: "lm-aide", text: nbBruits + (nbBruits > 1 ? " bruitages déposés : ils" : " bruitage déposé : il") + " se choisi" + (nbBruits > 1 ? "ssent" : "t") + " dans les réglages d'un plan, ligne « Bruitage »." }));
      corps.appendChild(el("div", { class: "lm-rangee" }, [bouton("deposer", "Ajouter mes sons", function () { audio.click(); }), pi ? bouton("corbeille", "Sans musique", function () { poserMusique(""); }) : null, audio]));
      corps.appendChild(el("h4", { text: "Musiques libres de droits" }));
      corps.appendChild(el("p", { class: "lm-aide", text: "De vrais morceaux du domaine public (licence CC0) : utilisables partout, pour toutes vos clientes, sans rien citer." }));
      vrais.forEach(function (d) { corps.appendChild(ligne(d.id, d.nom, d.ambiance + (d.bpm ? " · " + Math.round(d.bpm) + " par minute" : ""))); });
      if (!vrais.length) Mu.pret.then(function () { if (Mu.liste.some(function (d) { return d.vrai; }) && E.onglet === "musique") peindreGauche(); });
      corps.appendChild(el("h4", { text: "Boucles du studio" }));
      boucles.forEach(function (d) { corps.appendChild(ligne(d.id, d.nom, d.ambiance + " · " + d.bpm + " par minute")); });
      corps.appendChild(el("p", { class: "lm-aide", text: "N'ajoutez que des musiques dont vous avez les droits. Pour un audio tendance d'Instagram ou de TikTok, exportez sans musique et posez le son dans l'application." }));
      if (r.musique.ambiance) corps.appendChild(el("p", { class: "lm-aide", text: "Conseil de l'agent : " + [r.musique.ambiance, r.musique.tempo].filter(Boolean).join(", ") + "." }));
    } else {
      corps.appendChild(el("section", { class: "lm-agent" }, [el("h4", {}, [St.icone("etincelle"), "Ce que l'agent a fait"]), el("p", { text: r.explication || "Voici le montage." }),
        r.manque.length ? el("ul", {}, r.manque.map(function (t) { return el("li", { text: "Il manque : " + t }); })) : null]));
      var demande = el("textarea", { rows: 3, "aria-label": "Demander un changement", "data-auto": "1", placeholder: "Demandez un changement : plus court, une autre accroche, commencer par le gros plan, plus de rythme…" });
      corps.appendChild(demande); var mic = Lb.micro(demande); if (mic) corps.appendChild(mic);
      corps.appendChild(bouton("etincelle", "Refaire avec l'agent", function () { var t = demande.value.trim(); if (!t) return St.signaler("Écrivez ce qu'il faut changer.", true); A.m.arreter(); Lb.demander(p, t); }, { classe: "plein large" }));
      if (r.legende) {
        var zl = el("textarea", { rows: 5, "aria-label": "Légende proposée", "data-auto": "1", onchange: function () { r.legende = zl.value; Lb.garder(p); } }); zl.value = r.legende;
        corps.appendChild(el("h4", { text: "Légende proposée" })); corps.appendChild(zl);
        if (r.hashtags.length) corps.appendChild(el("p", { class: "lm-hashtags", text: r.hashtags.map(function (h) { return "#" + h; }).join(" ") }));
        corps.appendChild(bouton("copier", "Copier", function () { var t = zl.value + (r.hashtags.length ? "\n\n" + r.hashtags.map(function (h) { return "#" + h; }).join(" ") : ""); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { St.signaler("Légende copiée"); }, function () { St.signaler("Copie impossible", true); }); }));
      }
      corps.appendChild(el("h4", { text: "Image de couverture" }));
      corps.appendChild(el("p", { class: "lm-aide", text: "À " + sec(r.couverture.temps) + (r.couverture.texte ? ", avec le titre « " + r.couverture.texte + " »." : ".") }));
      corps.appendChild(el("div", { class: "lm-rangee" }, [bouton(null, "Voir", function () { A.m.arreter(); A.m.aller(r.couverture.temps); }),
        bouton(null, "Prendre l'image affichée", function () { r.couverture.temps = arr(A.m.etat.t); Lb.garder(p); peindreGauche(); }),
        bouton("telecharger", "Télécharger", function () { A.m.image(r.couverture.temps).then(function (b) { if (b) Lb.telecharger(b, Lb.nomFichier(p, "jpg").replace(/\.jpg$/, "-couverture.jpg")); }); })]));
      if (r.conseils.length) { corps.appendChild(el("h4", { text: "Conseils" })); corps.appendChild(el("ul", { class: "lm-liste" }, r.conseils.map(function (t) { return el("li", { text: t }); }))); }
      corps.appendChild(el("p", { class: "lm-aide", text: "Rien n'est envoyé ni publié : l'agent prépare, vous décidez." }));
    }
  }

  // ---------- Panneau de droite : réglages de la sélection, ou export ----------
  function champ(nom, controle) { return el("label", { class: "lm-champ" }, [el("span", { text: nom }), controle]); }
  function glissiere(nom, v, min, max, pas, sur, fin, unite) {
    var val = el("output", { text: String(v).replace(".", ",") + (unite || "") }), c = el("input", { type: "range", min: String(min), max: String(max), step: String(pas), "aria-label": nom, "data-auto": "1",
      onpointerdown: function () { memoriser(); }, oninput: function () { val.textContent = String(c.value).replace(".", ",") + (unite || ""); sur(+c.value); }, onchange: function () { (fin || function () { valider(false, true); })(+c.value); } });
    c.value = String(v); return el("label", { class: "lm-glissiere" }, [el("span", { text: nom }), c, val]);
  }
  function nombre(v, min, max, sur) { return Lb.champNombre(v, .1, min, max, function (x) { memoriser(); sur(x); }); }
  function liste(obj, v, sur, nom) { return Lb.choix(obj, v, function (x) { memoriser(); sur(x); }, nom); }
  function peindreDroite() {
    if (!A) return;
    var p = A.p, r = A.r, m = A.m, z = A.droite, e = St.espace(p.espace_id) || {}; z.textContent = "";
    z.appendChild(el("div", { class: "lm-onglets", role: "tablist" }, [["reglages", "Réglages", "reglage"], ["export", "Exporter", "telecharger"]].map(function (o) {
      return el("button", { type: "button", role: "tab", "aria-selected": E.droite === o[0] ? "true" : "false", class: E.droite === o[0] ? "actif" : "", onclick: function () { E.droite = o[0]; peindreDroite(); } }, [St.icone(o[2]), el("span", { text: o[1] })]);
    })));
    var corps = el("div", { class: "lm-corps" }); z.appendChild(corps);
    if (E.droite === "export") {
      corps.appendChild(el("p", { class: "lm-aide", text: Lb.FORMATS[r.format][2] + " · " + Lb.dims(r.format)[0] + " × " + Lb.dims(r.format)[1] + " · " + sec(m.total) + (piste() ? " · avec la musique" : "") }));
      corps.appendChild(L.zoneSortie = el("div", { class: "lm-sortie" }, [Lb.sortie(p)]));
      return;
    }
    var s = selection();
    if (s && s.type === "plan" && r.plans[s.i]) {
      var pl = r.plans[s.i], med = St.media(pl.media), video = med.type === "video", dmax = durees()[med.id];
      corps.appendChild(el("h4", { text: "Plan " + (s.i + 1) + " · " + (video ? "vidéo" : "photo") }));
      if (video) corps.appendChild(el("div", { class: "lm-ligne" }, [el("span", { text: "De" }), nombre(pl.debut, 0, dmax || 3600, function (v) { pl.debut = arr(Math.min(v, pl.fin - .3)); valider(true); }), el("span", { text: "à" }),
        nombre(pl.fin, .3, dmax || 3600, function (v) { pl.fin = arr(Math.max(v, pl.debut + .3)); valider(true); }), el("span", { class: "lm-aide", text: "s" + (dmax ? " sur " + sec(dmax) : "") })]));
      else corps.appendChild(el("div", { class: "lm-ligne" }, [el("span", { text: "Durée" }), nombre(pl.fin, .4, 10, function (v) { pl.fin = arr(v); valider(true); }), el("span", { class: "lm-aide", text: "s" })]));
      if (video) corps.appendChild(champ("Vitesse", liste({ "0.5": "Ralenti x0,5", "0.75": "x0,75", "1": "Normale", "1.5": "x1,5", "2": "Accéléré x2" }, String(pl.vitesse || 1), function (v) { pl.vitesse = +v; valider(true); }, "Vitesse")));
      if (video) corps.appendChild(champ("Variation", liste(Lb.RAMPES, pl.rampe || "aucune", function (v) { pl.rampe = v; valider(true); }, "Variation de vitesse")));
      corps.appendChild(champ("Mouvement", liste(Lb.MOUVEMENTS, pl.mouvement, function (v) { pl.mouvement = v; valider(false); }, "Mouvement")));
      var bruits = { "": "Aucun" }; Mu.bruits.forEach(function (b) { bruits[b.id] = b.nom; }); Mu.bruitsBiblio(p.espace_id).forEach(function (b) { bruits["media:" + b.id] = "Le vôtre : " + Mu.nom("media:" + b.id); });
      corps.appendChild(champ("Bruitage", liste(bruits, pl.bruit || "", function (v) { pl.bruit = v; valider(false); peindrePistes(); Mu.taire(); m.arreter(); m.musique().then(function () { m.aller(Math.max(0, m.plans[s.i].debut - 1)); m.jouer(); }); peindreDroite(); }, "Bruitage à l'entrée du plan")));
      if (pl.bruit) corps.appendChild(glissiere("Volume des bruitages", r.musique.volume_bruits == null ? 80 : r.musique.volume_bruits, 0, 100, 1, function (v) { r.musique.volume_bruits = v; }, function () { valider(false, true); }, " %"));
      corps.appendChild(champ("Effet", liste(Lb.EFFETS, pl.effet || "aucun", function (v) { pl.effet = v; valider(false); m.arreter(); m.aller(Math.max(0, m.plans[s.i].debut - (s.i ? .5 : 0))); m.jouer(); }, "Effet à l'entrée du plan")));
      if (s.i) corps.appendChild(champ("Transition d'entrée", liste(Lb.TRANSITIONS, pl.transition, function (v) { pl.transition = v; valider(false); peindrePistes(); m.arreter(); m.aller(Math.max(0, m.plans[s.i].debut - .6)); m.jouer(); }, "Transition avec le plan d'avant")));
      corps.appendChild(el("h4", { text: "Cadrage" }));
      corps.appendChild(glissiere("Zoom", pl.zoom, 1, 3, .01, function (v) { pl.zoom = v; if (!m.etat.joue) m.dessiner(); }));
      corps.appendChild(glissiere("Gauche / droite", pl.x, 0, 1, .01, function (v) { pl.x = v; if (!m.etat.joue) m.dessiner(); }));
      corps.appendChild(glissiere("Haut / bas", pl.y, 0, 1, .01, function (v) { pl.y = v; if (!m.etat.joue) m.dessiner(); }));
      if (video) corps.appendChild(el("label", { class: "lm-coche" }, [el("input", { type: "checkbox", checked: pl.son ? true : null, onchange: function (ev) { memoriser(); pl.son = ev.currentTarget.checked; valider(false); peindrePistes(); } }), "Garder le son d'origine"]));
      if (pl.note) corps.appendChild(el("p", { class: "lm-aide", text: "Agent : " + pl.note }));
    } else if (s && s.type === "texte" && r.textes[s.i]) {
      var tx = r.textes[s.i], zone = el("textarea", { rows: 3, "aria-label": "Texte à l'écran", "data-auto": "1", maxlength: "160", onfocus: function () { memoriser(); }, oninput: function () { tx.texte = zone.value; if (!m.etat.joue) m.dessiner(); var c = (A.elsTextes || [])[s.i]; if (c) c.querySelector("span").textContent = tx.texte; majCadreTexte(); }, onchange: function () { valider(false, true); } }); zone.value = tx.texte;
      corps.appendChild(el("h4", { text: "Texte" })); corps.appendChild(zone);
      corps.appendChild(champ("Style", liste(Lb.STYLES, tx.style, function (v) { tx.style = v; valider(false); }, "Style")));
      corps.appendChild(champ("Animation", liste(Lb.ANIMATIONS, tx.animation, function (v) { tx.animation = v; valider(false); m.arreter(); m.aller(tx.de); m.jouer(); }, "Animation")));
      corps.appendChild(glissiere("Taille", tx.taille || 1, .5, 2.5, .05, function (v) { tx.taille = v; if (!m.etat.joue) m.dessiner(); majCadreTexte(); }));
      corps.appendChild(el("div", { class: "lm-ligne" }, [el("span", { text: "Place" })].concat(Object.keys(Lb.POSITIONS).map(function (k) {
        return el("button", { type: "button", class: "lm-puce" + (tx.px == null && tx.position === k ? " actif" : ""), text: Lb.POSITIONS[k], onclick: function () { memoriser(); delete tx.px; delete tx.py; tx.position = k; valider(false); } });
      }))));
      var sansFond = !/^(sous-titre|bulle|surligne|etiquette|appel)$/.test(tx.style);
      if (sansFond) corps.appendChild(el("div", { class: "lm-ligne" }, [el("span", { text: "Couleur" })].concat(COULEURS.map(function (c) {
        return el("button", { type: "button", class: "lm-couleur" + ((tx.couleur || "#ffffff") === c ? " actif" : ""), style: { background: c }, "aria-label": "Couleur " + c, onclick: function () { memoriser(); if (c === "#ffffff") delete tx.couleur; else tx.couleur = c; valider(false); } });
      }))));
      corps.appendChild(el("div", { class: "lm-ligne" }, [el("span", { text: "Accent" })].concat(ACCENTS.concat([St.foncee(e.couleur || "#A9553A")]).map(function (c) {
        return el("button", { type: "button", class: "lm-couleur" + ((tx.accent || "#FFD84A").toLowerCase() === c.toLowerCase() ? " actif" : ""), style: { background: c }, "aria-label": "Couleur d'accent " + c, onclick: function () { memoriser(); tx.accent = c; valider(false); } });
      }))));
      if (tx.style === "carton") corps.appendChild(el("div", { class: "lm-ligne" }, [el("span", { text: "Fond" })].concat([St.foncee(e.couleur || "#A9553A"), "#1E1A17", "#FBF8F3", "#000000"].map(function (c) {
        return el("button", { type: "button", class: "lm-couleur" + ((tx.fond || St.foncee(e.couleur || "#A9553A")).toLowerCase() === c.toLowerCase() ? " actif" : ""), style: { background: c }, "aria-label": "Fond " + c, onclick: function () { memoriser(); tx.fond = c; if (c === "#FBF8F3") tx.couleur = "#1E1A17"; valider(false); } });
      }))));
      corps.appendChild(el("p", { class: "lm-aide", text: "Astuce : entourez un mot d'étoiles, comme *ceci*, pour le mettre en couleur d'accent." }));
      corps.appendChild(el("div", { class: "lm-ligne" }, [el("span", { text: "De" }), nombre(tx.de, 0, m.total, function (v) { tx.de = arr(Math.min(v, tx.a - .3)); valider(true); }), el("span", { text: "à" }),
        nombre(tx.a, .3, arr(m.total), function (v) { tx.a = arr(Math.max(v, tx.de + .3)); valider(true); }), el("span", { class: "lm-aide", text: "s" })]));
      corps.appendChild(el("p", { class: "lm-aide", text: "Haut, centre et bas restent hors des zones cachées par Instagram et TikTok." }));
    } else if (s && s.type === "musique" && piste()) {
      var pi = piste();
      corps.appendChild(el("h4", { text: "Musique · " + Mu.nom(pi.id) }));
      corps.appendChild(glissiere("Volume", pi.volume, 0, 100, 1, function (v) { pi.volume = v; }, function () { valider(false, true); m.musique(); }, " %"));
      corps.appendChild(glissiere("Son d'origine", r.musique.volume_origine, 0, 100, 1, function (v) { r.musique.volume_origine = v; }, function () { valider(false, true); if (m.etat.joue) { var t = m.etat.t; m.aller(t); } }, " %"));
      corps.appendChild(el("div", { class: "lm-ligne" }, [el("span", { text: "Commencer à" }), nombre(pi.debut, 0, 600, function (v) { pi.debut = arr(v); valider(false); m.musique(); peindrePistes(); }), el("span", { class: "lm-aide", text: "s du morceau" })]));
      corps.appendChild(el("label", { class: "lm-coche" }, [el("input", { type: "checkbox", checked: pi.fondu ? true : null, onchange: function (ev) { memoriser(); pi.fondu = ev.currentTarget.checked; valider(false); m.musique(); } }), "Fondu au début et à la fin"]));
      corps.appendChild(el("div", { class: "lm-ligne" }, [el("span", { text: "Tempo" }), Lb.champNombre(pi.bpm || 0, 1, 0, 220, function (v) { memoriser(); pi.bpm = Math.round(v); valider(false); peindrePistes(); }), el("span", { class: "lm-aide", text: "temps par minute" + (/^media:/.test(pi.id) ? " (estimé)" : "") })]));
      corps.appendChild(bouton("horloge", "Caler les coupes sur le rythme", calerSurRythme, { classe: "plein large", inactif: !bpm() }));
      corps.appendChild(bouton("corbeille", "Retirer la musique", function () { poserMusique(""); }, { classe: "large" }));
      corps.appendChild(el("p", { class: "lm-aide", text: /^media:/.test(pi.id) ? "Fichier importé : vérifiez que vous avez le droit de l'utiliser pour cette cliente." : "Musique fabriquée par le studio : libre de droits." }));
    } else {
      corps.appendChild(el("h4", { text: "La vidéo" }));
      corps.appendChild(champ("Format", liste(Object.keys(Lb.FORMATS).reduce(function (o, k) { o[k] = k + " · " + Lb.FORMATS[k][2]; return o; }, {}), r.format, function (v) { r.format = v; Lb.garder(p, true); }, "Format")));
      corps.appendChild(el("h4", { text: "Filtres" }));
      corps.appendChild(el("div", { class: "lm-filtres" }, Lb.FILTRES.map(function (f) {
        return el("button", { type: "button", class: "lm-puce" + (r.look.filtre === f[0] ? " actif" : ""), text: f[1], onclick: function () { memoriser(); Lb.appliquerFiltre(r.look, f[0]); valider(false); } });
      })));
      corps.appendChild(champ("Ambiance", liste(Lb.AMBIANCES, r.look.ambiance || "", function (v) { if (v) r.look.ambiance = v; else delete r.look.ambiance; valider(false); }, "Ambiance de couleur")));
      corps.appendChild(el("h4", { text: "Habillage" }));
      corps.appendChild(el("label", { class: "lm-coche" }, [el("input", { type: "checkbox", checked: r.habillage.bandes ? true : null, onchange: function (ev) { memoriser(); r.habillage.bandes = ev.currentTarget.checked; valider(false); } }), "Bandes de cinéma"]));
      corps.appendChild(el("label", { class: "lm-coche" }, [el("input", { type: "checkbox", checked: r.habillage.progression ? true : null, onchange: function (ev) { memoriser(); r.habillage.progression = ev.currentTarget.checked; valider(false); } }), "Barre de progression"]));
      corps.appendChild(el("h4", { text: "Lumière et couleurs" }));
      var cu = Lb.curseurs(r.look, function (fin) { delete r.look.filtre; if (!m.etat.joue) m.dessiner(); if (fin) Lb.garder(p); }); cu.addEventListener("pointerdown", memoriser);
      corps.appendChild(cu);
      corps.appendChild(el("p", { class: "lm-aide", text: "Cliquez sur un plan, un texte ou la musique pour le régler. Glissez un plan pour changer l'ordre, tirez ses bords pour le rogner." }));
    }
  }

  // ---------- L'atelier ----------
  St.laboMontage = function (p) {
    var r = p.recette, e = St.espace(p.espace_id) || {};
    if (!r.habillage) r.habillage = { bandes: false, progression: false };
    if (E.id !== p.id) { E.id = p.id; E.sel = null; E.pile = []; E.avenir = []; E.onglet = "medias"; E.droite = "reglages"; }
    if (L.moteur) L.moteur.detruire();
    Mu.taire();
    var toile = el("canvas", { class: "lm-toile", "aria-label": "Aperçu du montage" }), cadre = el("i", { class: "lm-cadre" }), temps = el("span", { class: "lm-chrono", text: "0:00 / 0:00" });
    var lecture = el("button", { type: "button", class: "lm-lecture", "aria-label": "Lire", title: "Lire ou mettre en pause (Espace)", onclick: function () { if (m.etat.joue) m.arreter(); else { Mu.taire(); m.jouer(); } } }, [St.icone("lecture")]);
    var son = bouton("son", "", function () { m.muet(!m.etat.muet); }, { titre: "Couper ou remettre le son" });
    var pistes = el("div", { class: "lm-pistes" });
    var m = L.moteur = Lb.creerMoteur(r, toile, { couleur: St.foncee(e.couleur || "#A9553A"), musique: function (id, ctx) { return Mu.tampon(id, ctx); },
      surTemps: function (t, tot, i) {
        temps.textContent = chrono(t) + " / " + chrono(tot);
        if (A && A.m === m && A.tete) {
          A.tete.style.transform = "translateX(" + px(t) + "px)";
          if (m.etat.joue) { var x = px(t), g = pistes.scrollLeft, l = pistes.clientWidth; if (x > g + l - 80 || x < g) pistes.scrollLeft = Math.max(0, x - 120); }
          majCadreTexte();
        }
        if (m && m.etat.export) { var b = L.racine && L.racine.querySelector(".labo-export-barre i"); if (b) b.style.width = Math.round(t / tot * 100) + "%"; }
      },
      surEtat: function (et) { lecture.setAttribute("aria-label", et.joue ? "Pause" : "Lire"); lecture.textContent = ""; lecture.appendChild(St.icone(et.joue ? "pause" : "lecture")); son.classList.toggle("coupe", et.muet); } });
    m.etat.boucle = false;
    var d = Lb.dims(r.format), ecran = el("div", { class: "lm-ecran", style: { "aspect-ratio": d[0] + " / " + d[1] } }, [toile, cadre]);
    // Attraper un texte sur l'image pour le déplacer
    ecran.onpointerdown = function (ev) {
      var bo = toile.getBoundingClientRect(), fx = (ev.clientX - bo.left) / bo.width, fy = (ev.clientY - bo.top) / bo.height;
      var touche = m.etat.boites.slice().reverse().filter(function (x) { return fx >= x.b[0] && fx <= x.b[0] + x.b[2] && fy >= x.b[1] && fy <= x.b[1] + x.b[3]; })[0];
      if (!touche) { if (selection("texte")) selectionner(null); return; }
      var tx = r.textes[touche.i], cx0 = touche.b[0] + touche.b[2] / 2, cy0 = touche.b[1] + touche.b[3] / 2, y0 = ev.clientY, pris = false;
      m.arreter(); selectionner({ type: "texte", i: touche.i });
      glisser(ev, function (dx, e2) {
        if (!pris) { memoriser(); pris = true; }
        var nx = borne(cx0 + dx / bo.width, .05, .95, .5), ny = borne(cy0 + (e2.clientY - y0) / bo.height, .04, .96, .5);
        if (Math.abs(nx - .5) < .015) nx = .5;   // aimant au centre
        tx.px = Math.round(nx * 1000) / 1000; tx.py = Math.round(ny * 1000) / 1000; ecran.classList.toggle("centre", nx === .5); m.dessiner();
      }, function (bouge) { ecran.classList.remove("centre"); if (bouge) valider(false); });
    };
    var titre = el("input", { type: "text", class: "lm-titre", "aria-label": "Titre du montage", "data-auto": "1", maxlength: "120", onchange: function () { r.titre = titre.value.trim(); St.maj("labo_projets", p.id, { titre: r.titre, recette: r }).catch(function () {}); } }); titre.value = r.titre || p.titre || "";
    var btnAnnuler = bouton("gauche", "", function () { revenir(E.pile, E.avenir); }, { titre: "Annuler (Cmd+Z)", classe: "rond" }), btnRefaire = bouton("droite", "", function () { revenir(E.avenir, E.pile); }, { titre: "Rétablir (Maj+Cmd+Z)", classe: "rond" });
    var btnExport = bouton("telecharger", "Exporter", function () { E.droite = "export"; peindreDroite(); }, { classe: "accent" });
    var outils = { diviser: bouton("ciseaux", "Diviser", diviser, { titre: "Diviser à la tête de lecture (S)" }), dupliquer: bouton("copier", "Dupliquer", dupliquer, { titre: "Dupliquer (Cmd+D)" }),
      retirer: bouton("corbeille", "Supprimer", retirer, { titre: "Supprimer (Suppr)" }), rythme: bouton("horloge", "Caler sur le rythme", calerSurRythme, { titre: "Chaque coupe tombe sur un temps de la musique" }) };
    var zoom = el("input", { type: "range", class: "lm-zoom", min: "20", max: "260", step: "5", "aria-label": "Zoom des pistes", oninput: function () { E.ech = +zoom.value; peindrePistes(); } }); zoom.value = String(E.ech);
    var gauche = el("aside", { class: "lm-gauche" }), droite = el("aside", { class: "lm-droite" });
    var racine = el("div", { class: "lm", style: { "--c": e.couleur || "#A9553A" } }, [
      el("header", { class: "lm-barre" }, [
        el("a", { class: "lm-btn", href: "#laboratoire", title: "Revenir au Laboratoire" }, [St.icone("gauche"), el("span", { text: "Laboratoire" })]),
        el("span", { class: "lm-client", text: e.nom || "" }), titre, el("span", { class: "lm-espace" }), btnAnnuler, btnRefaire,
        bouton("corbeille", "", function () { Lb.supprimerProjet(p); }, { titre: "Supprimer cette création", classe: "rond" }), btnExport]),
      el("div", { class: "lm-milieu" }, [gauche, el("div", { class: "lm-scene" }, [ecran]), droite]),
      el("div", { class: "lm-outils" }, [outils.diviser, outils.dupliquer, outils.retirer, el("span", { class: "lm-espace" }), lecture, temps, son, el("span", { class: "lm-espace" }), outils.rythme,
        bouton(null, "Ajuster", function () { E.ech = Math.max(20, Math.min(260, Math.floor((pistes.clientWidth - 120) / Math.max(1, m.total)))); zoom.value = String(E.ech); peindrePistes(); }, { titre: "Voir tout le montage" }), zoom]),
      pistes]);
    A = { p: p, r: r, m: m, racine: racine, pistes: pistes, gauche: gauche, droite: droite, cadre: cadre, outils: outils, btnAnnuler: btnAnnuler, btnRefaire: btnRefaire, btnExport: btnExport };
    peindreGauche(); peindreDroite(); peindrePistes(); majHistorique(); majSortieBarre();
    m.prets.then(function () { if (A && A.m === m) peindrePistes(); });
    if (piste()) m.musique().then(function () { if (A && A.m === m) peindrePistes(); });
    // À la première ouverture, tout le montage tient dans la largeur
    if (!E.ajuste || E.ajuste !== p.id) requestAnimationFrame(function () { if (!A || A.m !== m || !pistes.clientWidth) return; E.ajuste = p.id; E.ech = Math.max(20, Math.min(260, Math.floor((pistes.clientWidth - 140) / Math.max(1, m.total)))); zoom.value = String(E.ech); peindrePistes(); });
    return racine;
  };

  // ---------- Clavier ----------
  document.addEventListener("keydown", function (ev) {
    if (!A || !A.racine.isConnected || document.querySelector("dialog[open]")) return;
    var c = document.activeElement, saisie = c && (/^(INPUT|TEXTAREA|SELECT)$/.test(c.tagName) || c.isContentEditable) && !(c.tagName === "INPUT" && c.type === "range");
    var k = ev.key, cmd = ev.metaKey || ev.ctrlKey, fait = true;
    if (saisie) return;
    if (cmd && (k === "z" || k === "Z")) { if (ev.shiftKey) revenir(E.avenir, E.pile); else revenir(E.pile, E.avenir); }
    else if (cmd && (k === "d" || k === "D")) dupliquer();
    else if (cmd || ev.altKey) return;
    else if (k === " ") { if (A.m.etat.joue) A.m.arreter(); else { Mu.taire(); A.m.jouer(); } }
    else if (k === "s" || k === "S") diviser();
    else if (k === "Delete" || k === "Backspace") retirer();
    else if (k === "ArrowLeft" || k === "ArrowRight") { A.m.arreter(); A.m.aller(A.m.etat.t + (k === "ArrowRight" ? 1 : -1) * (ev.shiftKey ? 1 : .1)); }
    else if (k === "Escape" && selection()) selectionner(null);
    else fait = false;
    if (fait) { ev.preventDefault(); ev.stopPropagation(); }
  }, true);
  window.addEventListener("hashchange", function () { if (!/^#laboratoire\?projet=/.test(location.hash)) { Mu.taire(); A = null; } });
})(window.Studio);

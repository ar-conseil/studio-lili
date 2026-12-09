/* Mur des actualités (09/12/2026, demande d'Antonin, piste C de maquettes/planning-cliente.html) : la vue par défaut du
   planning de la cliente, à la place du Kanban. Une rangée par actualité (table `operations`, reprise de la colonne
   « ACTUALITÉ » de Notion) : son texte, ses dates, puis ses publications dans l'ordre de sortie, chacune avec son visuel
   ou une case « Déposer le visuel ». La cliente dépose ses fichiers (médiathèque, dossier de l'actualité) et choisit à
   quelle publication chacun sert ; Lili est prévenue (journal « publication.visuel »). Lili écrit le texte des actualités.
   Filtres : #planning?vue=actualites&act=en-cours|a-venir|terminees|manque */
(function (St) {
  "use strict";
  var el = St.el, S = St.S;
  var JOUR = 864e5;
  var jourDe = function (d) { return d ? String(d).slice(0, 10) : ""; };
  var aujourdhui = function () { return St.iso(new Date()).slice(0, 10); };
  var fmtJour = function (d) { return d ? St.fmt(d + "T12:00:00", { day: "numeric", month: "short" }) : ""; };
  var dateTuile = function (p) { return p.date_prevue ? St.fmt(p.date_prevue, { weekday: "short", day: "numeric", month: "short" }) : "Sans date"; };
  var fini = function (p) { return p.statut === "programme" || p.statut === "publie"; };
  // Visuel attendu : pas de visuel, pas encore programmée ni publiée, pas dans le passé
  var manque = function (p) { return !St.mediasDe(p.id).length && !fini(p) && (!p.date_prevue || new Date(p.date_prevue).getTime() > Date.now() - JOUR); };
  var ETATS = { publie: ["Publié", "pub"], programme: ["Programmé", "ok"], valide: ["Prêt", "ok"] };
  var etat = function (p) { return ETATS[p.statut] || ["En préparation", "prep"]; };

  // Période d'une actualité : ses dates, sinon celles de ses publications
  function periode(o, ps) {
    var ds = ps.map(function (p) { return jourDe(p.date_prevue); }).filter(Boolean).sort();
    return { du: o && o.debut || ds[0] || "", au: o && (o.fin || o.debut) || ds[ds.length - 1] || "" };
  }
  // « En ce moment » : en cours, ou qui commence dans les 14 jours (on prépare ses visuels avant le jour J)
  function moment(per) {
    var a = aujourdhui(), bientot = St.iso(new Date(Date.now() + 14 * JOUR)).slice(0, 10);
    if (per.au && per.au < a) return "terminees";
    if (per.du && per.du > bientot) return "a-venir";
    return "en-cours";
  }
  var dansNJours = function (d) {
    var n = Math.round((new Date(d + "T12:00:00") - new Date(aujourdhui() + "T12:00:00")) / JOUR);
    return n <= 0 ? "" : n === 1 ? "demain" : "dans " + n + " jours";
  };

  // ---------- Dépôt : fichiers -> médiathèque -> publication choisie ----------
  function choisirFichiers(multiple, suite) {
    var i = el("input", { type: "file", multiple: multiple, accept: "image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip", style: "display:none" });
    i.addEventListener("change", function () { var l = Array.prototype.slice.call(i.files || []); i.remove(); if (l.length) suite(l); });
    document.body.appendChild(i); i.click();
  }
  function rattacher(p, m) {
    var rang = St.mediasDe(p.id).length;
    return St.creer("publication_medias", { publication_id: p.id, media_id: m.id, rang: rang });
  }
  function televerserTout(fichiers, espaceId, dossier) {
    St.signaler(fichiers.length > 1 ? "Envoi de " + fichiers.length + " fichiers…" : "Envoi du fichier…");
    return fichiers.reduce(function (pr, f) { return pr.then(function (res) { return St.televerser(f, espaceId, dossier).then(function (m) { res.push(m); return res; }); }); }, Promise.resolve([]));
  }
  // Un fichier déposé sur la case d'une publication : il va droit à elle
  function deposerSur(p, fichiers, op) {
    var images = fichiers.filter(function (f) { return /^(image|video)\//.test(f.type); });
    if (!images.length) { St.signaler("Pour un visuel, choisissez une photo ou une vidéo.", true); return; }
    televerserTout(images, p.espace_id, (op && op.libelle) || "Déposé par le client").then(function (ms) {
      return ms.reduce(function (pr, m) { return pr.then(function () { return rattacher(p, m); }); }, Promise.resolve()).then(function () {
        St.signaler(ms.length > 1 ? ms.length + " visuels ajoutés à « " + (p.titre || "la publication") + " »" : "Visuel ajouté à « " + (p.titre || "la publication") + " »");
        St.dessiner(false);
      });
    }).catch(function (e) { St.signaler("Envoi impossible : " + (e && e.message || e), true); });
  }
  // Plusieurs fichiers déposés en vrac : rangés, puis une fenêtre propose la publication de chacun
  function deposerEnVrac(fichiers, espaceId, ctx, op) {
    televerserTout(fichiers, espaceId, (op && op.libelle) || "Déposé par le client").then(function (ms) {
      St.dessiner(false);
      fenetreRattacher(ms, espaceId, ctx, op);
    }).catch(function (e) { St.signaler("Envoi impossible : " + (e && e.message || e), true); });
  }
  function fenetreRattacher(ms, espaceId, ctx, op) {
    var cand = ctx.pubs.filter(function (p) { return p.espace_id === espaceId && !fini(p); })
      .sort(function (a, b) { return String(a.date_prevue || "9999").localeCompare(String(b.date_prevue || "9999")); });
    var ops = {}; S.operations.forEach(function (o) { ops[o.id] = o; });
    // Proposition : les publications sans visuel de l'actualité (ou de toutes), dans l'ordre, une par fichier
    var libres = cand.filter(manque).filter(function (p) { return !op || p.operation_id === op.id; });
    if (!libres.length && op) libres = cand.filter(manque);
    var choix = {}, k = 0;
    ms.forEach(function (m) { choix[m.id] = m.type !== "document" && libres[k] ? libres[k++].id : ""; });
    var groupes = {};
    cand.forEach(function (p) { var g = p.operation_id && ops[p.operation_id] ? ops[p.operation_id].libelle : "Autres publications"; (groupes[g] = groupes[g] || []).push(p); });
    var lignes = ms.map(function (m) {
      var sel = el("select", { class: "act-choix", "aria-label": "Publication pour " + (m.nom_fichier || "ce fichier"), onchange: function (ev) { choix[m.id] = ev.target.value; } },
        [el("option", { value: "", text: "Seulement dans la médiathèque" })].concat(Object.keys(groupes).map(function (g) {
          return el("optgroup", { label: g }, groupes[g].map(function (p) {
            return el("option", { value: p.id, selected: choix[m.id] === p.id, text: (manque(p) ? "À fournir : " : "") + (p.titre || "Sans titre") + " (" + (St.FORMATS[p.format] || p.format || "") + ", " + (p.date_prevue ? St.fmt(p.date_prevue, { day: "numeric", month: "short" }) : "sans date") + ")" });
          }));
        })));
      return el("div", { class: "act-rat" }, [m.type === "document" ? el("span", { class: "act-rat-doc", text: (m.nom_fichier || "").split(".").pop().toUpperCase().slice(0, 4) }) : St.image(m, { classe: "act-rat-img" }),
        el("div", { class: "act-rat-nom" }, [el("b", { text: m.nom_fichier || "Fichier" }), el("small", { text: (m.type === "video" ? "Vidéo" : m.type === "image" ? "Photo" : "Document") + (m.taille ? " · " + (m.taille > 1048576 ? (m.taille / 1048576).toFixed(1).replace(".", ",") + " Mo" : Math.max(1, Math.round(m.taille / 1024)) + " Ko") : "") })]), sel]);
    });
    St.fenetre({
      titre: ms.length > 1 ? ms.length + " fichiers déposés : à quoi servent-ils ?" : "Fichier déposé : à quoi sert-il ?",
      sous: "Rangés dans la médiathèque" + (op ? ", dossier « " + op.libelle + " »" : "") + ". Le studio propose la publication la plus proche ; changez-la si besoin.",
      classe: "act-fenetre",
      corps: lignes.length ? lignes : [],
      actions: [{ texte: "Plus tard" }, { texte: "Rattacher", principal: true, action: function (fermer) {
        var paires = ms.filter(function (m) { return choix[m.id]; });
        paires.reduce(function (pr, m) { return pr.then(function () { var p = St.publication(choix[m.id]); return p ? rattacher(p, m) : null; }); }, Promise.resolve())
          .then(function () { fermer(); if (paires.length) St.signaler(paires.length > 1 ? paires.length + " visuels rattachés" : "Visuel rattaché"); St.dessiner(false); })
          .catch(function () { /* message déjà affiché par St.creer */ });
      } }]
    });
  }
  // Glisser des fichiers de l'ordinateur sur une zone
  function zoneDepot(noeud, recevoir) {
    var n = 0;
    noeud.addEventListener("dragenter", function (ev) { if (!aDesFichiers(ev)) return; ev.preventDefault(); n++; noeud.classList.add("act-survol"); });
    noeud.addEventListener("dragover", function (ev) { if (!aDesFichiers(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; });
    noeud.addEventListener("dragleave", function () { n = Math.max(0, n - 1); if (!n) noeud.classList.remove("act-survol"); });
    noeud.addEventListener("drop", function (ev) {
      if (!aDesFichiers(ev)) return; ev.preventDefault(); ev.stopPropagation(); n = 0; noeud.classList.remove("act-survol");
      var l = Array.prototype.slice.call(ev.dataTransfer.files || []); if (l.length) recevoir(l);
    });
    return noeud;
  }
  var aDesFichiers = function (ev) { return ev.dataTransfer && Array.prototype.indexOf.call(ev.dataTransfer.types || [], "Files") >= 0; };

  // ---------- Lili : écrire une actualité ----------
  St.editerActualite = function (o, espaceId) {
    var neuf = !o; o = o || { espace_id: espaceId, libelle: "", debut: aujourdhui(), fin: "", couleur: "#A9553A", visibilite: "partage", description: "" };
    var nom = el("input", { type: "text", value: o.libelle || "", placeholder: "Un Noël enchanté", required: true });
    var du = el("input", { type: "date", value: o.debut || "" }), au = el("input", { type: "date", value: o.fin || "" });
    var couleur = el("input", { type: "color", value: o.couleur || "#A9553A" });
    var texte = el("textarea", { rows: 5, placeholder: "Ce qui se passe en galerie : animations, horaires, lieux, ce que la cliente doit savoir." }, []); texte.value = o.description || "";
    var partage = el("input", { type: "checkbox", checked: o.visibilite !== "interne" });
    St.fenetre({
      titre: neuf ? "Nouvelle actualité" : "Modifier l'actualité",
      corps: [el("label", { class: "champ" }, ["Nom", nom]), el("div", { class: "act-dates" }, [el("label", { class: "champ" }, ["Du", du]), el("label", { class: "champ" }, ["Au", au]), el("label", { class: "champ" }, ["Couleur", couleur])]),
        el("label", { class: "champ" }, ["Ce qui se passe", texte]), el("label", { class: "case" }, [partage, " Visible par la cliente"])],
      actions: [{ texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
        if (!nom.value.trim()) { nom.focus(); return; }
        var champs = { libelle: nom.value.trim(), debut: du.value || null, fin: au.value || du.value || null, couleur: couleur.value, description: texte.value.trim() || null, visibilite: partage.checked ? "partage" : "interne" };
        var fait = neuf ? St.creer("operations", Object.assign({ espace_id: espaceId }, champs)) : St.maj("operations", o.id, champs);
        Promise.resolve(fait).then(function () { fermer(); St.dessiner(false); });
      } }]
    });
  };

  // ---------- Le mur ----------
  St.murActualites = function (ctx) {
    var e = ctx.e, lili = ctx.lili, q = ctx.q || {}, filtre = q.act || "en-cours";
    var ouvrir = function (p) { return function (ev) { if (ev && (ev.metaKey || ev.ctrlKey)) return; if (ev) ev.preventDefault(); St.ouvrirCote(p); }; };
    var ops = S.operations.filter(function (o) { return (!e || o.espace_id === e.id) && (!lili || !ctx.commeClient || o.visibilite !== "interne"); });
    // Rangées : une par actualité, plus « Autres publications » (sans actualité)
    var rangs = ops.map(function (o) { return { op: o, ps: ctx.pubs.filter(function (p) { return p.operation_id === o.id; }) }; });
    var connues = {}; ops.forEach(function (o) { connues[o.id] = true; });
    var orphelines = ctx.pubs.filter(function (p) { return !p.operation_id || !connues[p.operation_id]; });
    if (orphelines.length) rangs.push({ op: null, ps: orphelines });
    rangs.forEach(function (r) {
      r.ps.sort(function (a, b) { return String(a.date_prevue || "9999").localeCompare(String(b.date_prevue || "9999")); });
      r.per = periode(r.op, r.ps); r.moment = moment(r.per); r.manque = r.ps.filter(manque).length;
    });
    // « Autres publications » : seulement les à venir dans « En ce moment », les passées dans « Terminées »
    var aVenir = function (p) { return !p.date_prevue || new Date(p.date_prevue).getTime() >= Date.now() - JOUR; };
    var visibles = rangs.map(function (r) {
      if (filtre === "manque") return Object.assign({}, r, { ps: r.ps.filter(manque) });
      if (!r.op) return Object.assign({}, r, { ps: r.ps.filter(function (p) { return filtre === "terminees" ? !aVenir(p) : filtre === "en-cours" ? aVenir(p) : false; }) });
      return r.moment === filtre || (filtre === "en-cours" && !r.op) ? r : null;
    }).filter(function (r) { return r && (r.op ? (filtre !== "manque" || r.ps.length) : r.ps.length); });
    visibles.sort(function (a, b) {
      if (!a.op !== !b.op) return a.op ? -1 : 1;
      var k = filtre === "terminees" ? String(b.per.au).localeCompare(String(a.per.au)) : String(a.per.du || "9999").localeCompare(String(b.per.du || "9999"));
      return k;
    });
    var nb = { "en-cours": 0, "a-venir": 0, terminees: 0 }, totalManque = 0;
    rangs.forEach(function (r) { if (r.op) nb[r.moment]++; totalManque += r.manque; });
    var espaceDepot = e ? e.id : null;

    var puce = function (id, texte, n, classe) {
      return el("a", { href: ctx.lien({ act: id === "en-cours" ? "" : id }), class: "act-puce" + (filtre === id ? " actif" : "") + (classe ? " " + classe : ""), "aria-current": filtre === id ? "true" : null },
        [classe ? el("i") : null, texte, n != null ? el("small", { text: String(n) }) : null].filter(Boolean));
    };
    var outils = el("div", { class: "act-outils" }, [
      el("nav", { class: "act-puces", "aria-label": "Quelles actualités" }, [puce("en-cours", "En ce moment", nb["en-cours"]), puce("a-venir", "À venir", nb["a-venir"]), puce("terminees", "Terminées", nb.terminees),
        totalManque ? puce("manque", "Visuels attendus", totalManque, "act-puce-manque") : null].filter(Boolean)),
      el("div", { class: "act-actions" }, [
        lili && e ? el("button", { type: "button", class: "btn-texte petit", onclick: function () { St.editerActualite(null, e.id); } }, [St.icone("plus"), "Nouvelle actualité"]) : null,
        espaceDepot ? el("button", { type: "button", class: "btn-plein petit", onclick: function () { choisirFichiers(true, function (l) { deposerEnVrac(l, espaceDepot, ctx, null); }); } }, [St.icone("deposer"), "Déposer des fichiers"]) : null
      ].filter(Boolean))]);

    var tuile = function (p, op) {
      var ms = St.mediasDe(p.id), m = ms[0], et = etat(p), fmt = St.FORMATS[p.format] || p.format || "";
      var haut;
      if (m) {
        haut = el("a", { href: "#p/" + p.id, class: "act-vis", onclick: ouvrir(p), title: "Ouvrir « " + (p.titre || "la publication") + " »" }, [St.image(m, { classe: "act-img" }),
          el("span", { class: "act-etat act-" + et[1], text: et[0] }), fmt ? el("span", { class: "act-fmt", text: fmt }) : null,
          ms.length > 1 ? el("span", { class: "act-nb", text: "+" + (ms.length - 1) }) : null].filter(Boolean));
      } else if (!fini(p)) {
        haut = el("button", { type: "button", class: "act-vide" + (manque(p) ? " attendu" : ""), title: "Déposer le visuel de « " + (p.titre || "cette publication") + " »",
          onclick: function () { choisirFichiers(p.format === "carrousel", function (l) { deposerSur(p, l, op); }); } },
          [el("span", { class: "act-plus" }, [St.icone("plus")]), el("b", { text: p.format === "carrousel" ? "Déposer les visuels" : "Déposer le visuel" }), el("small", { text: fmt })]);
      } else {
        haut = el("a", { href: "#p/" + p.id, class: "act-vide act-texte", onclick: ouvrir(p) }, [el("p", { text: String(p.legende || p.titre || "").slice(0, 160) || "Sans visuel" }), el("span", { class: "act-etat act-" + et[1], text: et[0] })]);
      }
      var t = el("div", { class: "act-tuile" + (p.date_prevue && !aVenir(p) ? " passee" : "") }, [haut,
        el("a", { href: "#p/" + p.id, class: "act-legende", onclick: ouvrir(p) }, [el("b", { text: p.titre || "Sans titre" }), el("small", { text: dateTuile(p) + (p.date_prevue ? " · " + St.hm(p.date_prevue) : "") })])]);
      if (!fini(p)) zoneDepot(t, function (l) { deposerSur(p, l, op); });
      t.dataset.avenir = aVenir(p) ? "1" : "";
      return t;
    };

    var deplie = {};
    try { deplie = JSON.parse(sessionStorage.getItem("studio-act-deplie") || "{}"); } catch (x) { deplie = {}; }
    var rangee = function (r) {
      var o = r.op, cle = o ? o.id : "autres", ouvert = !!deplie[cle];
      var couleur = o && o.couleur || (e && e.couleur) || "#A9553A";
      var esp = !e && o ? St.espace(o.espace_id) : null;
      var defile = el("div", { class: "act-defile" + (ouvert ? " deplie" : "") }, r.ps.length ? r.ps.map(function (p) { return tuile(p, o); })
        : [el("p", { class: "act-rien", text: "Pas encore de publication prévue pour cette actualité." })]);
      var basculer = el("button", { type: "button", class: "act-tout", onclick: function () {
        deplie[cle] = !deplie[cle]; try { sessionStorage.setItem("studio-act-deplie", JSON.stringify(deplie)); } catch (x) { /* rien */ }
        defile.classList.toggle("deplie", !!deplie[cle]); basculer.textContent = deplie[cle] ? "Sur une ligne" : "Tout voir";
      }, text: ouvert ? "Sur une ligne" : "Tout voir" });
      var dates = o && r.per.du ? fmtJour(r.per.du) + (r.per.au && r.per.au !== r.per.du ? " – " + fmtJour(r.per.au) : "") : "";
      var compte = r.ps.length + " publication" + (r.ps.length > 1 ? "s" : "");
      var sec = el("section", { class: "act-rang", style: "--act:" + couleur }, [
        el("header", { class: "act-tete" }, [
          el("span", { class: "act-pastille", "aria-hidden": "true" }),
          el("h2", { text: o ? o.libelle : "Autres publications" }),
          dates ? el("span", { class: "act-dates-txt", text: dates }) : null,
          o && r.per.du && dansNJours(r.per.du) ? el("span", { class: "act-bientot", text: "Commence " + dansNJours(r.per.du) }) : null,
          el("span", { class: "act-compte" }, [compte, r.manque ? el("span", { class: "act-manque", text: " · " + r.manque + " visuel" + (r.manque > 1 ? "s" : "") + " attendu" + (r.manque > 1 ? "s" : "") }) : null].filter(Boolean)),
          esp ? el("span", { class: "act-espace", text: esp.nom }) : null,
          el("span", { class: "act-tete-fin" }, [
            lili && o ? el("button", { type: "button", class: "btn-texte petit", title: "Modifier l'actualité", onclick: function () { St.editerActualite(o); } }, [St.icone("crayon"), "Modifier"]) : null,
            r.ps.length > 3 ? basculer : null].filter(Boolean))].filter(Boolean)),
        o && o.description ? el("p", { class: "act-desc", text: o.description }) : (lili && o && !ctx.commeClient ? el("button", { type: "button", class: "act-desc-vide", onclick: function () { St.editerActualite(o); }, text: "Ajouter ce qui se passe en galerie (lu par la cliente)" }) : null),
        defile].filter(Boolean));
      // Glisser des fichiers sur la rangée : rangés dans le dossier de l'actualité, puis choix des publications
      var cible = o ? o.espace_id : espaceDepot;
      if (cible) zoneDepot(sec, function (l) { deposerEnVrac(l, cible, ctx, o); });
      // La rangée s'ouvre sur la prochaine publication (les passées restent à gauche)
      setTimeout(function () {
        if (r.ps.length > 3 && defile.scrollWidth <= defile.clientWidth + 4 && !defile.classList.contains("deplie")) basculer.hidden = true;   // tout tient déjà sur la ligne
        if (defile.classList.contains("deplie")) return;
        var prochaine = defile.querySelector('.act-tuile[data-avenir="1"]');
        if (prochaine && prochaine.previousElementSibling) defile.scrollLeft = prochaine.offsetLeft - defile.offsetLeft - 8;
      }, 0);
      return sec;
    };

    var vide = {
      "en-cours": "Aucune actualité en ce moment.", "a-venir": "Aucune actualité prévue pour l'instant.",
      terminees: "Aucune actualité terminée.", manque: "Tous les visuels sont là. Merci !"
    }[filtre];
    return el("div", { class: "act-mur" }, [outils].concat(visibles.length ? visibles.map(rangee) : [el("p", { class: "act-rien grand", text: vide })]));
  };
})(window.Studio);

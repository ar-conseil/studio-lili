/* Planning de la cliente, vue « Actualités » (09/12/2026, demande d'Antonin, piste B de maquettes/planning-cliente.html) :
   à la place du Kanban. Une frise des actualités de la galerie (table `operations`, colonne « ACTUALITÉ » de Notion) sur
   9 semaines, puis trois semaines en colonnes, chaque publication avec son visuel ou une case « Déposer », et « Vos
   dépôts » (photos de la cliente pas encore rattachées) à glisser sur une publication. Les fichiers vont dans la
   médiathèque (dossier de l'actualité) ; Lili est prévenue (journal « publication.visuel ») et écrit le texte des
   actualités. Adresse : #planning?vue=actualites&mois=AAAA-MM&op=<actualité choisie> (frise au mois depuis le 09/12/2026) */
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
    var texte = el("textarea", { rows: 5, placeholder: St.estLili() ? "Ce qui se passe en galerie : animations, horaires, lieux, ce que la cliente doit savoir." : "Ce qui se passe : animations, horaires, lieux, ce que Lili doit savoir." }, []); texte.value = o.description || "";
    var partage = el("input", { type: "checkbox", checked: o.visibilite !== "interne" });
    St.fenetre({
      titre: neuf ? "Nouvelle actualité" : "Modifier l'actualité",
      corps: [el("label", { class: "champ" }, ["Nom", nom]), el("div", { class: "act-dates" }, [el("label", { class: "champ" }, ["Du", du]), el("label", { class: "champ" }, ["Au", au]), el("label", { class: "champ" }, ["Couleur", couleur])]),
        el("label", { class: "champ" }, ["Ce qui se passe", texte]), St.estLili() ? el("label", { class: "case" }, [partage, " Visible par la cliente"]) : null],
      actions: [{ texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
        if (!nom.value.trim()) { nom.focus(); return; }
        var champs = { libelle: nom.value.trim(), debut: du.value || null, fin: au.value || du.value || null, couleur: couleur.value, description: texte.value.trim() || null, visibilite: !St.estLili() || partage.checked ? "partage" : "interne" };
        // Créée par la cliente (10/12/2026) : la base note qui l'a créée (cree_par) ; elle pourra la modifier, pas la supprimer
        var fait = neuf ? St.creer("operations", Object.assign({ espace_id: espaceId }, St.estLili() ? {} : { cree_par: St.S.moi && St.S.moi.id }, champs)) : St.maj("operations", o.id, champs);
        Promise.resolve(fait).then(function () { fermer(); St.dessiner(false); });
      } }]
    });
  };

  // ---------- La frise et les semaines (piste B, choisie par Antonin le 09/12/2026) ----------
  // Paramètres d'adresse : mois = AAAA-MM (mois de la frise, ce mois-ci par défaut), op = une actualité choisie sur la frise
  var ajoute = function (d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; };
  var cleJour = function (d) { return St.iso(d).slice(0, 10); };
  // Graduations d'une frise au mois : le 1er et chaque lundi (partagé avec la frise d'Aujourd'hui, lili.js)
  St.graduationsMois = function (debut, fin) {
    var duree = fin - debut, L = [], d = new Date(debut);
    while (d < fin) {
      if (d.getDate() === 1 || d.getDay() === 1) {
        var x = (d - debut) / duree;
        if (d.getDate() === 1 || x > .05) L.push(el("span", { style: "left:" + (x * 100) + "%", text: d.getDate() === 1 ? St.fmt(d, { day: "numeric", month: "short" }) : "lun. " + d.getDate() }));
      }
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    }
    return el("div", { class: "fr-mois" }, L);
  };
  St.murActualites = function (ctx) {
    var e = ctx.e, lili = ctx.lili, q = ctx.q || {};
    var auj0 = new Date(), moisAuj = St.iso(auj0).slice(0, 7), opChoisie = q.op || "";
    var mois = /^\d{4}-\d{2}$/.test(q.mois || "") ? q.mois : moisAuj, moisParam = mois === moisAuj ? "" : mois;
    var ouvrir = function (p) { return function (ev) { if (ev && (ev.metaKey || ev.ctrlKey)) return; if (ev) ev.preventDefault(); St.ouvrirCote(p); }; };
    var ops = S.operations.filter(function (o) { return (!e || o.espace_id === e.id) && (!ctx.commeClient || o.visibilite !== "interne"); });
    var parId = {}; ops.forEach(function (o) { parId[o.id] = o; });
    var couleurOp = function (o) { return o && o.couleur || "#8C8276"; };
    var espaceDepot = e ? e.id : null;

    // Fenêtre de la frise : le mois choisi (demande d'Antonin du 09/12/2026 : « au mois et pas à la semaine »)
    var debutF = new Date(+mois.slice(0, 4), +mois.slice(5, 7) - 1, 1), finF = new Date(debutF.getFullYear(), debutF.getMonth() + 1, 1);
    // Colonnes : à partir de cette semaine pour le mois en cours, sinon de la première semaine du mois
    var lun0 = St.lundi(mois === moisAuj ? auj0 : debutF);
    var moisVoisin = function (n) { var d = new Date(debutF.getFullYear(), debutF.getMonth() + n, 1); return St.iso(d).slice(0, 7); };
    var jours = Math.round((finF - debutF) / JOUR);
    var pos = function (d) { return Math.max(0, Math.min(1, (new Date(d + "T12:00:00") - debutF) / JOUR / jours)); };
    var bandes = ops.map(function (o) {
      var ps = ctx.pubs.filter(function (p) { return p.operation_id === o.id; });
      var per = periode(o, ps); if (!per.du) return null;
      if (per.au < cleJour(debutF) || per.du >= cleJour(finF)) return null;
      return { o: o, per: per, ps: ps, manque: ps.filter(manque).length };
    }).filter(Boolean).sort(function (a, b) { return a.per.du.localeCompare(b.per.du) || b.per.au.localeCompare(a.per.au); });

    var lienMois = function (m) { return ctx.lien({ mois: m === moisAuj ? "" : m, op: opChoisie }); };
    var nomMois = function (m) { return St.fmt(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1), { month: "long" }); };
    var nav = el("div", { class: "fr-nav" }, [
      el("a", { class: "btn-texte petit", href: lienMois(moisVoisin(-1)), "aria-label": "Mois précédent" }, ["‹ " + nomMois(moisVoisin(-1))]),
      el("b", { class: "fr-mois-nom", text: St.fmt(debutF, { month: "long", year: "numeric" }) }),
      mois !== moisAuj ? el("a", { class: "btn-texte petit", href: lienMois(moisAuj) }, ["Ce mois-ci"]) : null,
      el("a", { class: "btn-texte petit", href: lienMois(moisVoisin(1)), "aria-label": "Mois suivant" }, [nomMois(moisVoisin(1)) + " ›"])].filter(Boolean));
    var outils = el("div", { class: "act-outils" }, [nav,
      el("div", { class: "act-actions" }, [
        lili && e ? el("button", { type: "button", class: "btn-texte petit", onclick: function () { St.editerActualite(null, e.id); } }, [St.icone("plus"), "Nouvelle actualité"]) : null,
        espaceDepot ? el("button", { type: "button", class: "btn-plein petit", onclick: function () { choisirFichiers(true, function (l) { deposerEnVrac(l, espaceDepot, ctx, parId[opChoisie] || null); }); } }, [St.icone("deposer"), "Déposer des fichiers"]) : null
      ].filter(Boolean))]);

    // ---- La frise ----
    // Même style que l'avancement d'Aujourd'hui (09/12/2026, demande d'Antonin : « pareil pour les clients ») :
    // un jour par colonne (initiale et numéro), week-ends grisés, jour J dans un rond rouge et trait rouge.
    var aujPos = pos(aujourdhui()), joursEnt = [], fonds = [];
    for (var i = 0; i < jours; i++) {
      var dj = ajoute(debutF, i), we = dj.getDay() === 0 || dj.getDay() === 6, cJ = cleJour(dj) === cleJour(auj0);
      joursEnt.push(el("span", { class: "av-jour" + (we ? " we" : "") + (cJ ? " auj" : ""), style: "left:" + ((i + .5) / jours * 100) + "%" },
        [el("small", { text: "dlmmjvs"[dj.getDay()].toUpperCase() }), el("b", { text: String(dj.getDate()) })]));
      if (we) fonds.push(el("i", { class: "av-we", style: "left:" + (i / jours * 100) + "%;width:" + (100 / jours) + "%" }));
    }
    var graduations = el("div", { class: "av-jours fr-jours" }, joursEnt);
    var rangs = el("div", { class: "fr-rangs" }, bandes.map(function (b) {
      // Une étiquette à point par actualité (09/12/2026, demande d'Antonin : « je veux ce style », celui de l'avancement
      // d'Aujourd'hui) : trait du début à la fin de l'actualité, point au dernier jour, étiquette courte à côté.
      var g = pos(b.per.du), x = pos(b.per.au);
      var esp = !e ? St.espace(b.o.espace_id) : null, aDroite = x > .66;
      var dates = fmtJour(b.per.du) + (b.per.au !== b.per.du ? " – " + fmtJour(b.per.au) : "");
      var choisie = opChoisie === b.o.id;
      var carte = el("span", { class: "av-carte" }, [
        el("span", { class: "av-nom" }, [el("i", { class: "av-pastille" }), el("b", { text: b.o.libelle }),
          el("small", { text: "→ " + fmtJour(b.per.au) + (b.per.au >= cleJour(finF) ? " ›" : "") }),
          b.manque ? el("span", { class: "av-retard", title: b.manque + " visuel(s) attendu(s)", text: String(b.manque) }) : null,
          esp ? el("span", { class: "fr-esp", text: esp.nom }) : null].filter(Boolean))]);
      return el("a", { href: ctx.lien({ mois: moisParam, op: choisie ? "" : b.o.id }),
        class: "av-ligne fr-op" + (aDroite ? " a-droite" : "") + (b.per.au >= cleJour(finF) ? " dehors" : "") + (choisie ? " choisie" : "") + (opChoisie && !choisie ? " estompee" : ""),
        style: "--c:" + couleurOp(b.o) + ";--g:" + (g * 100) + "%;--x:" + (x * 100) + "%",
        title: b.o.libelle + " (" + dates + ")" + (b.o.description ? "\n" + b.o.description : "") + (b.manque ? "\n" + b.manque + " visuel(s) attendu(s)" : "") },
        [el("i", { class: "av-fil" }), el("i", { class: "av-point" }), carte]);
    }).concat(bandes.length ? [] : [el("p", { class: "act-rien", text: "Aucune actualité ce mois-ci." + (lili && e ? " « Nouvelle actualité » pour en ajouter une." : "") })]));
    var frise = el("div", { class: "fr-frise" }, [graduations, el("div", { class: "fr-corps" }, fonds.concat([
      aujPos > 0 && aujPos < 1 ? el("i", { class: "av-auj", style: "left:" + (aujPos * 100) + "%" }) : null, rangs].filter(Boolean)))]);
    // Actualité choisie : ce qui se passe, en clair
    var oc = parId[opChoisie];
    var detail = oc ? el("div", { class: "fr-detail", style: "--c:" + couleurOp(oc) }, [
      el("div", {}, [el("h2", { text: oc.libelle }), el("p", { class: "act-desc", text: oc.description || (lili ? "" : "") })]
        .concat(!oc.description && lili && !ctx.commeClient ? [el("button", { type: "button", class: "act-desc-vide", onclick: function () { St.editerActualite(oc); }, text: "Ajouter ce qui se passe en galerie (lu par la cliente)" })] : [])),
      el("div", { class: "fr-detail-fin" }, [lili ? el("button", { type: "button", class: "btn-texte petit", onclick: function () { St.editerActualite(oc); } }, [St.icone("crayon"), "Modifier"]) : null,
        el("a", { class: "btn-texte petit", href: ctx.lien({ mois: moisParam, op: "" }) }, [St.icone("fermer"), "Toutes les actualités"])].filter(Boolean))]) : null;

    // ---- Les trois semaines ----
    var carte = function (p) {
      var o = parId[p.operation_id], ms = St.mediasDe(p.id), m = ms[0], et = etat(p), fmt = St.FORMATS[p.format] || p.format || "";
      var vis = m ? el("a", { href: "#p/" + p.id, class: "fr-vis", onclick: ouvrir(p) }, [St.image(m, { classe: "act-img" }), ms.length > 1 ? el("span", { class: "act-nb", text: "+" + (ms.length - 1) }) : null].filter(Boolean))
        : !fini(p) ? el("button", { type: "button", class: "fr-vis fr-vide" + (manque(p) ? " attendu" : ""), title: "Déposer le visuel", onclick: function () { choisirFichiers(p.format === "carrousel", function (l) { deposerSur(p, l, o); }); } },
            [St.icone("plus"), el("small", { text: p.format === "carrousel" ? "Visuels" : "Déposer" })])
        : el("span", { class: "fr-vis fr-vide" }, [St.icone("publications")]);
      var c = el("div", { class: "fr-carte" + (p.date_prevue && new Date(p.date_prevue).getTime() < Date.now() - 3600e3 ? " passee" : ""), style: "--c:" + couleurOp(o) }, [vis,
        el("a", { href: "#p/" + p.id, class: "fr-texte", onclick: ouvrir(p) }, [el("b", { text: p.titre || "Sans titre" }),
          el("small", { text: St.fmt(p.date_prevue, { weekday: "short", day: "numeric" }) + " · " + St.hm(p.date_prevue) + (o ? " · " + o.libelle : "") }),
          el("span", { class: "fr-puces" }, [fmt ? el("span", { class: "fr-fmt", text: fmt }) : null, el("span", { class: "fr-etat act-" + et[1] }, [el("i"), et[0]]),
            !m && manque(p) ? el("span", { class: "fr-etat act-manque" }, [el("i"), "Visuel attendu"]) : null].filter(Boolean))])]);
      if (!fini(p)) {
        zoneDepot(c, function (l) { deposerSur(p, l, o); });
        // Une photo glissée depuis « Vos dépôts »
        c.addEventListener("dragover", function (ev) { if (Array.prototype.indexOf.call(ev.dataTransfer.types || [], "text/x-studio-media") >= 0) { ev.preventDefault(); c.classList.add("act-survol"); } });
        c.addEventListener("dragleave", function () { c.classList.remove("act-survol"); });
        c.addEventListener("drop", function (ev) {
          var id = ev.dataTransfer.getData("text/x-studio-media"); c.classList.remove("act-survol"); if (!id) return; ev.preventDefault();
          var md = St.media(id); if (!md) return;
          rattacher(p, md).then(function () { St.signaler("Visuel ajouté à « " + (p.titre || "la publication") + " »"); St.dessiner(false); });
        });
      }
      return c;
    };
    var titreSemaine = function (n, l) { return n === 0 ? "Cette semaine" : n === 1 ? "Semaine prochaine" : n === 2 ? "Dans deux semaines" : n === -1 ? "Semaine dernière" : "Semaine du " + St.fmt(l, { day: "numeric", month: "long" }); };
    var colonnes = el("div", { class: "fr-colonnes" }, [0, 1, 2].map(function (k) {
      var l = ajoute(lun0, k * 7), d = cleJour(l), f = cleJour(ajoute(l, 7));
      var ps = ctx.pubs.filter(function (p) { var j = jourDe(p.date_prevue && St.iso(p.date_prevue)); return j && j >= d && j < f && (!opChoisie || p.operation_id === opChoisie); })
        .sort(function (a, b) { return String(a.date_prevue).localeCompare(String(b.date_prevue)); });
      var nm = ps.filter(manque).length;
      return el("section", { class: "fr-col" }, [el("header", {}, [el("b", { text: titreSemaine(Math.round((l - St.lundi(auj0)) / (7 * JOUR)), l) }),
        el("small", { text: St.fmt(l, { day: "numeric" }) + " – " + St.fmt(ajoute(l, 6), { day: "numeric", month: "short" }) })]),
        nm ? el("p", { class: "fr-col-manque", text: nm + " visuel" + (nm > 1 ? "s" : "") + " attendu" + (nm > 1 ? "s" : "") }) : null]
        .concat(ps.length ? ps.map(carte) : [el("p", { class: "act-rien", text: "Rien de prévu." })]).filter(Boolean));
    }));

    // ---- Vos dépôts : fichiers déposés, pas encore rattachés à une publication ----
    var lies = {}; S.pubMedias.forEach(function (x) { lies[x.media_id] = true; });
    var deposes = espaceDepot ? S.medias.filter(function (m) {
      if (m.espace_id !== espaceDepot || m.corbeille_le || lies[m.id] || (m.type !== "image" && m.type !== "video")) return false;
      if (!lili) return m.depose_par === S.moi.id;
      var pers = St.personne(m.depose_par); return pers && pers.role === "client";
    }).sort(function (a, b) { return String(b.cree_le || "").localeCompare(String(a.cree_le || "")); }).slice(0, 12) : [];
    var plateau = espaceDepot ? el("aside", { class: "fr-plateau" }, [el("h2", { text: lili ? "Déposés par la cliente" : "Vos dépôts" }),
      el("p", { class: "aide", text: deposes.length ? "Glissez une photo sur une publication pour la lui donner, ou cliquez-la pour choisir." : "Les photos déposées sans publication attendent ici." }),
      el("div", { class: "fr-depots" }, deposes.map(function (m) {
        var b = el("button", { type: "button", class: "fr-depot", draggable: "true", title: (m.nom_fichier || "Photo") + " : choisir sa publication", onclick: function () { fenetreRattacher([m], espaceDepot, ctx, parId[opChoisie] || null); } }, [St.image(m, { classe: "act-img" })]);
        b.addEventListener("dragstart", function (ev) { ev.dataTransfer.setData("text/x-studio-media", m.id); ev.dataTransfer.effectAllowed = "copy"; b.classList.add("glisse"); });
        b.addEventListener("dragend", function () { b.classList.remove("glisse"); });
        return b;
      })),
      zoneDepot(el("button", { type: "button", class: "fr-zone", onclick: function () { choisirFichiers(true, function (l) { deposerEnVrac(l, espaceDepot, ctx, parId[opChoisie] || null); }); } }, [St.icone("deposer"), el("span", { text: "Déposer des fichiers" })]),
        function (l) { deposerEnVrac(l, espaceDepot, ctx, parId[opChoisie] || null); })]) : null;

    return el("div", { class: "act-mur fr" }, [outils, frise, detail, el("div", { class: "fr-bas" + (plateau ? "" : " sans-plateau") }, [colonnes, plateau].filter(Boolean))].filter(Boolean));
  };
})(window.Studio);

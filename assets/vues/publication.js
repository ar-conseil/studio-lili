/* La publication : aperçu fidèle par réseau à gauche (avec les commentaires épinglés sur le visuel), fiche à droite
   (Lili : tout se modifie et s'enregistre au fil de la saisie ; client : valider, demander une modification, commenter),
   fil de discussion et versions comparées en bas. Adresse : #p/<id>. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;
  var LIMITES = { instagram: 2200, facebook: 63206, linkedin: 3000, tiktok: 2200, pinterest: 500, google: 1500 };
  var etat = { id: null, reseau: null, index: 0, commenter: false, bulle: null };
  St.dateEnregistree = {};   // publication id -> enregistrement de la date en cours (attendu par « Programmer », diffusion.js)

  // Liens publication ↔ visuels (clé double : écriture directe)
  function lierMedias(p, ids) {
    var avant = S.pubMedias.filter(function (x) { return x.publication_id === p.id; });
    S.pubMedias = S.pubMedias.filter(function (x) { return x.publication_id !== p.id; });
    var lignes = ids.map(function (id, i) {
      var l = { publication_id: p.id, media_id: id, rang: i }, ancien = avant.filter(function (x) { return x.media_id === id; })[0];
      if (ancien && ancien.cadrage) l.cadrage = ancien.cadrage;   // le cadrage suit le visuel quand l'ordre change
      return l;
    });
    S.pubMedias = S.pubMedias.concat(lignes);
    if (St.X.demo) return Promise.resolve();
    var db = St.X.db;
    return db.from("publication_medias").delete().eq("publication_id", p.id).then(function (r) {
      if (r.error) throw r.error;
      return lignes.length ? db.from("publication_medias").insert(lignes) : { error: null };
    }).then(function (r) { if (r.error) throw r.error; }).catch(function (e) {
      S.pubMedias = S.pubMedias.filter(function (x) { return x.publication_id !== p.id; }).concat(avant); St.signaler("Visuels non enregistrés : " + e.message, true);
    });
  }

  St.lierMedias = lierMedias;

  // Choix des visuels dans la médiathèque d'une cliente : fiche d'une publication et idées de l'agent à modifier
  // (06/12/2026 : des milliers de médias pour certaines clientes) : puces des dossiers, recherche, vignettes
  // légères chargées par paquets de 120. valider(ids) reçoit les visuels choisis, dans l'ordre du clic.
  St.choisirVisuels = function (espaceId, depart, valider, titre) {
    var choisis = (depart || []).slice(), dossier = "", q = "", montre = 120;
    var dispo = S.medias.filter(function (m) { return m.espace_id === espaceId && !m.corbeille_le && (m.type === "image" || m.type === "video"); })
      .sort(function (a, b) { return String(b.cree_le || "").localeCompare(String(a.cree_le || "")); });
    var parDossier = {}; dispo.forEach(function (m) { var d = m.dossier || ""; parDossier[d] = (parDossier[d] || 0) + 1; });
    var dossiers = Object.keys(parDossier).filter(Boolean).sort(function (a, b) { return a.localeCompare(b, "fr", { numeric: true }); });
    var puces = el("div", { class: "puces-filtre choix-dossiers" }), grille = el("div", { class: "choix-medias" }), plus = el("div", { class: "choix-plus" }), compte = el("p", { class: "aide choix-compte" });
    var recherche = el("input", { type: "search", placeholder: "Rechercher un nom de fichier ou de dossier", "aria-label": "Rechercher dans la médiathèque", oninput: function () { q = recherche.value.trim().toLowerCase(); montre = 120; peindre(); } });
    var sansAccent = function (t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
    var vignette = function (m) {
      var u = St.urlMedia(m, true);
      if (m.type === "video" && (!m.apercu_chemin || !u)) return el("video", { src: (St.urlMedia(m, false) || "") + "#t=0.1", muted: true, playsinline: true, preload: "metadata" });
      return u ? el("img", { src: u, alt: "", loading: "lazy", decoding: "async", draggable: "false" }) : el("div", { class: "image-vide", "aria-hidden": "true" }, [St.icone("publications")]);
    };
    var puce = function (val, lib, n) { return el("button", { type: "button", class: "puce" + (dossier === val ? " active" : ""), onclick: function () { dossier = val; montre = 120; peindre(); } }, [lib, n != null ? el("span", { text: String(n) }) : null]); };
    function peindre() {
      puces.textContent = ""; grille.textContent = ""; plus.textContent = "";
      puces.appendChild(puce("", "Tous", dispo.length));
      if (choisis.length) puces.appendChild(puce("*choisis", "Choisis", choisis.length));
      dossiers.forEach(function (d) { puces.appendChild(puce(d, d, parDossier[d])); });
      if (parDossier[""] && dossiers.length) puces.appendChild(puce("*sans", "Sans dossier", parDossier[""]));
      var qq = sansAccent(q);
      var l = dispo.filter(function (m) {
        if (dossier === "*choisis") return choisis.indexOf(m.id) >= 0;
        if (dossier === "*sans") { if (m.dossier) return false; } else if (dossier && m.dossier !== dossier) return false;
        return !qq || sansAccent((m.nom_fichier || "") + " " + (m.dossier || "")).indexOf(qq) >= 0;
      });
      l.slice(0, montre).forEach(function (m) {
        var b = el("button", { type: "button", class: "choix-media" + (m.type === "video" ? " video" : ""), title: (m.dossier ? m.dossier + " · " : "") + (m.nom_fichier || ""), "aria-pressed": choisis.indexOf(m.id) >= 0 ? "true" : "false", onclick: function () {
          var k = choisis.indexOf(m.id); if (k >= 0) choisis.splice(k, 1); else choisis.push(m.id); majCompte();
        } }, [vignette(m), m.type === "video" ? el("span", { class: "choix-media-video" }, [St.icone("lecture")]) : null, el("span", { class: "choix-media-coche", "aria-hidden": "true" })]);
        b.dataset.id = m.id;
        grille.appendChild(b);
      });
      if (!l.length) grille.appendChild(el("p", { class: "aide", text: "Aucun média ici." }));
      if (l.length > montre) plus.appendChild(el("button", { type: "button", class: "btn-texte", text: "Afficher " + Math.min(120, l.length - montre) + " de plus (" + (l.length - montre) + " restants)", onclick: function () { montre += 120; peindre(); } }));
      majCompte();
    }
    // 10/12/2026 (Lili ne trouvait pas le bouton pour valider) : la barre du bas reste toujours visible, avec le nombre
    // choisi et le bouton « Valider » ; chaque vignette cochée porte son numéro d'ordre (ordre du carrousel).
    var bouton = null;
    function majCompte() {
      var n = choisis.length;
      compte.textContent = n ? n + (n > 1 ? " visuels choisis, dans l'ordre des numéros" : " visuel choisi") + (n < 2 ? ". Vous pouvez en cocher plusieurs." : "") : "Cochez une ou plusieurs photos ou vidéos.";
      Array.prototype.forEach.call(grille.querySelectorAll(".choix-media"), function (b) {
        var k = choisis.indexOf(b.dataset.id);
        b.setAttribute("aria-pressed", k >= 0 ? "true" : "false");
        b.querySelector(".choix-media-coche").textContent = k >= 0 ? String(k + 1) : "";
      });
      if (bouton) bouton.textContent = n ? "Valider (" + n + ")" : "Valider";
    }
    recherche.addEventListener("keydown", function (ev) { if (ev.key === "Enter") ev.preventDefault(); });   // Entrée dans la recherche ne ferme pas la fenêtre
    peindre();
    var d = St.fenetre({ titre: titre || "Choisir dans la médiathèque", classe: "large choix-fenetre", corps: dispo.length ? [recherche, dossiers.length ? puces : null, el("div", { class: "choix-defile" }, [grille, plus])] : [St.vide("La médiathèque de ce client est vide.")],
      actions: [{ texte: "Annuler" }, { texte: "Valider", principal: true, action: function (f) { f(); valider(choisis); } }] });
    var barre = d.querySelector(".fenetre-actions");
    bouton = barre.querySelector(".btn-plein");
    if (dispo.length) barre.insertBefore(compte, barre.firstChild);
    majCompte();
  };


  V.publication = function (r) {
    var p = St.publication(r.param), e = St.espace(p.espace_id) || {}, lili = St.estLili();
    if (etat.id !== p.id) { etat = { id: p.id, reseau: (p.reseaux || [])[0] || "instagram", index: 0, commenter: false, bulle: null }; }
    if ((p.reseaux || []).indexOf(etat.reseau) < 0) etat.reseau = (p.reseaux || [])[0] || "instagram";
    var page = el("div", { class: "vue-publication", style: { "--c": e.couleur } });
    var colApercu = el("div", { class: "pub-apercu" }), colFiche = el("div", { class: "pub-fiche" }), fil = el("section", { class: "pub-fil" });

    // ---------- Aperçu ----------
    function dessinerApercu() {
      colApercu.textContent = "";
      var bulles = St.commentairesDe(p.id).filter(function (c) { return !c.parent_id && (lili || c.visibilite === "partage"); });
      colApercu.appendChild(el("div", { class: "pub-apercu-outils" }, [
        (p.reseaux || []).length > 1 ? el("nav", { class: "onglets-reseaux", "aria-label": "Aperçu pour" }, p.reseaux.map(function (x) {
          return el("button", { type: "button", "aria-pressed": x === etat.reseau ? "true" : "false", onclick: function () { etat.reseau = x; dessinerApercu(); } }, [(St.RESEAUX[x] || {}).nom || x]);
        })) : el("span", { class: "aside", text: "Aperçu " + ((St.RESEAUX[etat.reseau] || {}).nom || "") }),
        St.mediasDe(p.id).length ? el("button", { type: "button", class: "btn-commenter" + (etat.commenter ? " actif" : ""), "aria-pressed": etat.commenter ? "true" : "false",
          onclick: function () { etat.commenter = !etat.commenter; dessinerApercu(); } }, [St.icone("commentaire"), etat.commenter ? "Cliquez sur l'image" : "Commenter le visuel"]) : null
      ]));
      var ap = St.apercu(p, etat.reseau, {
        index: etat.index, bulles: bulles, active: etat.bulle, plein: true,
        changer: function (i) { etat.index = i; dessinerApercu(); if (St.presence) St.presence(p.id, i + 1); },
        choisirBulle: function (c) { etat.bulle = c.id; dessinerApercu(); var t = document.getElementById("com-" + c.id); if (t) t.scrollIntoView({ behavior: "smooth", block: "center" }); },
        surClic: etat.commenter ? function (x, y, mediaId, zone) { epingler(x, y, mediaId, zone); } : null
      });
      // Lili : la barre d'outils de l'éditeur à côté de l'aperçu, et un clic sur le visuel ouvre l'éditeur
      var editable = lili && St.outilsEditeur && St.mediasDe(p.id).length, apres = function () { dessinerFiche(); dessinerApercu(); };
      if (editable && !etat.commenter) {
        var zv = ap.querySelector(".ap-visuel");
        if (zv) { zv.classList.add("editable"); zv.title = "Éditer le visuel"; zv.addEventListener("click", function (ev) { if (ev.target.closest("button")) return; St.editeurVisuel(p, etat.index || 0, { apres: apres }); }); }
      }
      colApercu.appendChild(el("div", { class: "pub-apercu-cadre" + (etat.commenter ? " en-commentaire" : "") + (editable ? " avec-outils" : "") }, [ap, editable ? St.outilsEditeur(p, etat.index || 0, apres) : null]));
      var vs = S.versions.filter(function (v) { return v.publication_id === p.id; });
      if (vs.length > 1) colApercu.appendChild(el("button", { type: "button", class: "btn-texte", onclick: function () { comparer(vs); } }, ["Comparer les versions (v" + (vs.length - 1) + " / v" + vs.length + ")"]));
    }
    // Bulle posée à l'endroit cliqué : un champ s'ouvre sur place
    function epingler(x, y, mediaId, zone) {
      var vieux = zone.querySelector(".bulle-saisie"); if (vieux) vieux.remove();
      var champ = el("textarea", { rows: 3, placeholder: "Votre remarque à cet endroit…", "aria-label": "Commentaire épinglé", oninput: function () { if (St.signalerFrappe) St.signalerFrappe(); } });
      var interne = lili ? el("label", { class: "case-interne" }, [el("input", { type: "checkbox" }), "Lili seule"]) : null;
      var boite = el("form", { class: "bulle-saisie", style: { left: Math.min(x * 100, 62) + "%", top: (y * 100) + "%" }, onclick: function (ev) { ev.stopPropagation(); }, onsubmit: function (ev) {
        ev.preventDefault(); var t = champ.value.trim(); if (!t) return;
        St.creer("commentaires", { publication_id: p.id, cible: "visuel", media_id: mediaId, x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, contenu: t,
          visibilite: interne && interne.querySelector("input").checked ? "interne" : "partage", resolu: false, version: p.version_courante })
          .then(function (c) { etat.commenter = false; etat.bulle = c.id; dessinerApercu(); dessinerFil(); });
      } }, [el("span", { class: "bulle-saisie-pointe", text: "+" }), champ, el("div", { class: "rangee" }, [interne, el("button", { type: "button", class: "btn-texte", text: "Annuler", onclick: function () { boite.remove(); } }), el("button", { type: "submit", class: "btn-plein", text: "Épingler" })])]);
      zone.appendChild(boite); champ.focus();
      champ.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) boite.requestSubmit(); if (ev.key === "Escape") boite.remove(); });
    }

    // ---------- Fiche (Lili) ----------
    function enregistrer(champs, silencieux) {
      return St.maj("publications", p.id, champs).then(function () { if (!silencieux) dessinerApercu(); });
    }
    function champTexte(cle, o) {
      var c = el(o.multi ? "textarea" : "input", { type: o.multi ? null : "text", class: o.classe || "", rows: o.rows || null, placeholder: o.placeholder || "", value: o.multi ? null : (p[cle] || ""), "aria-label": o.label, maxlength: o.max || null });
      if (o.multi) c.value = p[cle] || "";
      var minut = null;
      c.dataset.auto = "1";   // enregistré tout seul : ne retient pas le temps réel
      c.addEventListener("input", function () { p[cle] = c.value; if (o.compteur) o.compteur(); clearTimeout(minut); minut = setTimeout(function () { enregistrer(o.vers ? o.vers(c.value) : (function () { var x = {}; x[cle] = c.value; return x; })(), false); }, 600); dessinerApercuLeger(); });
      return c;
    }
    var leger = null;
    function dessinerApercuLeger() { clearTimeout(leger); leger = setTimeout(dessinerApercu, 120); }
    function dessinerFiche() {
      colFiche.textContent = "";
      if (!lili) return dessinerFicheClient();
      var date = el("input", { type: "date", value: p.date_prevue ? St.iso(p.date_prevue) : "", "aria-label": "Jour" });
      var heure = el("input", { type: "time", step: 300, value: p.date_prevue ? St.hm(p.date_prevue) : "", "aria-label": "Heure" });
      // Dès la saisie : jour affiché et bouton « Programmer le … » changent tout de suite ; l'enregistrement suit
      // (300 ms), et « Programmer » attend qu'il soit fait (St.dateEnregistree) : la base lit la date au moment d'envoyer.
      var minutDate = null;
      function majDate(ev) {
        var nv = null;
        if (!date.value && ev && ev.type === "input") return;   // jour en cours de frappe : on attend qu'il soit complet
        if (date.value) {
          var h = heure.value || ((e.heures_defaut || {})[(p.reseaux || [])[0]] || St.HEURES[p.format === "story" ? "story" : (p.reseaux || [])[0]] || "12:30");
          if (!heure.value) heure.value = h;
          var d = new Date(date.value + "T" + h + ":00");
          if (isNaN(d.getTime())) return;
          nv = d.toISOString();
        }
        if (nv === (p.date_prevue ? new Date(p.date_prevue).toISOString() : null)) return;
        p.date_prevue = nv;
        quandTexte.textContent = nv ? St.quand(nv) : "";
        diffusion.textContent = ""; if (St.blocDiffusion) diffusion.appendChild(St.blocDiffusion(p));
        clearTimeout(minutDate);
        if (!finDate) St.dateEnregistree[p.id] = new Promise(function (ok) { finDate = ok; });
        var envoyer = function () {
          var fin = finDate; finDate = null;
          enregistrer({ date_prevue: nv }).catch(function () {}).then(function () { fin(); });
        };
        if (ev && ev.type === "change") envoyer(); else minutDate = setTimeout(envoyer, 300);
      }
      var finDate = null;
      date.addEventListener("input", majDate); heure.addEventListener("input", majDate);
      date.addEventListener("change", majDate); heure.addEventListener("change", majDate);
      date.dataset.auto = "1"; heure.dataset.auto = "1";
      var quandTexte = el("span", { class: "aside", text: p.date_prevue ? St.quand(p.date_prevue) : "" });
      var diffusion = el("div", {}, St.blocDiffusion ? [St.blocDiffusion(p)] : []);
      var compteur = el("span", { class: "compteur" });
      function majCompteur() {
        var n = (p.legende || "").length + (p.hashtags || []).reduce(function (t, h) { return t + h.length + 2; }, 0);
        var lim = Math.min.apply(null, (p.reseaux || ["instagram"]).map(function (x) { return LIMITES[x] || 2200; }));
        compteur.textContent = n + " / " + lim; compteur.classList.toggle("depasse", n > lim);
      }
      var legende = champTexte("legende", { multi: true, rows: 7, label: "Légende", placeholder: "La légende, telle qu'elle sera publiée…", compteur: majCompteur });
      var tags = champTexte("hashtags_texte", { label: "Hashtags", placeholder: "#fleuriste #lille", vers: function (v) { var l = v.split(/[\s,]+/).map(function (x) { return x.replace(/^#/, ""); }).filter(Boolean); p.hashtags = l; majCompteur(); return { hashtags: l }; } });
      tags.value = (p.hashtags || []).map(function (h) { return "#" + h; }).join(" ");
      var mentions = champTexte("mentions_texte", { label: "Mentions", placeholder: "@partenaire", vers: function (v) { var l = v.split(/[\s,]+/).map(function (x) { return x.replace(/^@/, ""); }).filter(Boolean); p.mentions = l; return { mentions: l }; } });
      mentions.value = (p.mentions || []).map(function (h) { return "@" + h; }).join(" ");
      majCompteur();
      var titre = champTexte("titre", { label: "Titre interne", placeholder: "Titre (pour vous retrouver)", classe: "pub-titre", max: 140 });
      var reseaux = el("div", { class: "choix-multiples", role: "group", "aria-label": "Réseaux" }, Object.keys(St.RESEAUX).map(function (x) {
        var on = (p.reseaux || []).indexOf(x) >= 0;
        return el("button", { type: "button", class: "choix r-" + x, "aria-pressed": on ? "true" : "false", onclick: function () {
          var l = (p.reseaux || []).slice(); if (on) l = l.filter(function (y) { return y !== x; }); else l.push(x);
          if (!l.length) return; p.reseaux = l; enregistrer({ reseaux: l }).then(dessinerFiche);
        } }, [(St.RESEAUX[x] || {}).nom]);
      }));
      var formats = el("div", { class: "choix-multiples", role: "radiogroup", "aria-label": "Format" }, Object.keys(St.FORMATS).map(function (x) {
        return el("button", { type: "button", class: "choix", role: "radio", "aria-checked": p.format === x ? "true" : "false", onclick: function () { p.format = x; enregistrer({ format: x }).then(dessinerFiche); } }, [St.FORMATS[x]]);
      }));
      var etapes = p.statut === "en-creation" || (p.etapes || []).length ? el("div", { class: "etapes" }, Object.keys(St.ETAPES).map(function (x) {
        var on = (p.etapes || []).indexOf(x) >= 0;
        return el("label", { class: "case" }, [el("input", { type: "checkbox", checked: on, onchange: function (ev) {
          var l = (p.etapes || []).filter(function (y) { return y !== x; }); if (ev.target.checked) l.push(x); p.etapes = l; enregistrer({ etapes: l }, true);
        } }), "À faire : " + St.ETAPES[x].toLowerCase()]);
      })) : null;
      var ops = S.operations.filter(function (o) { return o.espace_id === p.espace_id; });
      var operation = ops.length ? el("select", { "aria-label": "Opération", onchange: function (ev) { enregistrer({ operation_id: ev.target.value || null }, true); } },
        [el("option", { value: "", text: "Aucune opération" })].concat(ops.map(function (o) { return el("option", { value: o.id, selected: o.id === p.operation_id, text: o.libelle }); }))) : null;
      var note = (S.notes || []).filter(function (n) { return n.publication_id === p.id; })[0];
      var noteChamp = el("textarea", { rows: 3, placeholder: "Note pour vous seule (jamais visible du client)", "aria-label": "Note interne" }); noteChamp.value = note ? note.contenu : "";
      var mn = null;
      noteChamp.dataset.auto = "1";
      noteChamp.addEventListener("input", function () { clearTimeout(mn); mn = setTimeout(function () {
        var t = noteChamp.value.trim();
        if (note) { if (t) St.maj("notes_internes", note.id, { contenu: t }); else St.supprimer("notes_internes", { id: note.id }).then(function () { note = null; }); }
        else if (t) St.creer("notes_internes", { espace_id: p.espace_id, publication_id: p.id, contenu: t }).then(function (n) { note = n; });
      }, 700); });

      colFiche.appendChild(el("div", { class: "pub-fiche-corps" }, [
        St.bandeauIdee ? St.bandeauIdee(p, function () { St.dessiner(false); }) : null,
        titre,
        actionsStatut(),
        groupe("Quand", el("div", { class: "rangee" }, [date, heure, quandTexte])),
        groupe("Réseaux", reseaux), groupe("Format", formats),
        St.blocDiffusion ? groupe("Publication en ligne", diffusion) : null,
        groupe("Visuels", editeurVisuels()),
        St.blocProposition ? St.blocProposition(p, function () { dessinerFiche(); dessinerApercu(); }) : null,
        groupe("Légende", el("div", {}, [legende, el("div", { class: "sous-champ" }, [compteur])])),
        groupe("Hashtags et mentions", el("div", { class: "pile-serree" }, [tags, mentions])),
        ["reel", "video", "carrousel", "story", "post"].indexOf(p.format) >= 0 ? groupe(St.libelleContenu ? St.libelleContenu(p.format) : "Contenu", el("div", { class: "pile-serree" }, [champTexte("script", { multi: true, rows: 3, label: "Contenu",
          placeholder: p.format === "carrousel" ? "Visuel 1 : …, Visuel 2 : …" : p.format === "story" ? "Texte sur l'image, sticker" : p.format === "post" ? "Texte à poser sur le visuel (facultatif)" : "Ce qui est dit ou montré, plan par plan" }),
          p.script && St.mediasDe(p.id).length && St.editeurVisuel ? el("div", { class: "rangee" }, [el("button", { type: "button", class: "btn-texte", onclick: function () { St.editeurVisuel(p, 0, { outil: "prevu", apres: function () { dessinerFiche(); dessinerApercu(); } }); } }, [St.icone("etincelle"), "Poser ce texte sur le visuel"])]) : null])) : null,
        groupe("Lien", champTexte("lien", { label: "Lien", placeholder: "https://…" })),
        etapes ? groupe("Étapes de création", etapes) : null,
        operation ? groupe("Opération", operation) : null,
        groupe("Note interne", noteChamp, "interne"),
        el("div", { class: "pub-bas" }, [
          el("span", { class: "aside", text: p.visibilite === "partage" ? "Visible par le client" : "Invisible pour le client (" + St.STATUTS[p.statut].toLowerCase() + ")" }),
          el("button", { type: "button", class: "btn-texte danger", onclick: function () { mettreCorbeille(); } }, [St.icone("corbeille"), "Corbeille"])
        ])
      ]));
    }
    function groupe(titre, contenu, classe) { return el("section", { class: "groupe" + (classe ? " " + classe : "") }, [el("h3", { text: titre }), contenu]); }
    function changerStatut(s, message) {
      var avant = p.statut;
      return St.maj("publications", p.id, { statut: s }).then(function () { St.signaler(message || "Statut : " + St.STATUTS[s]); St.dessiner(false); })
        .catch(function () { p.statut = avant; });
    }
    function actionsStatut() {
      var suivant = { "idee": ["en-creation", "Commencer la création"], "en-creation": ["a-valider", "Envoyer au client"], "modifs-demandees": ["a-valider", "Renvoyer au client"],
        "valide": ["programme", "Marquer programmée"], "programme": ["publie", "Marquer publiée"] }[p.statut];
      // Cliente sans validation : Lili valide elle-même, rien n'est envoyé au client
      if (St.sansValidation && St.sansValidation(p.espace_id) && (p.statut === "en-creation" || p.statut === "modifs-demandees" || p.statut === "a-valider")) suivant = ["valide", "Marquer prête (sans validation)"];
      var choix = el("select", { class: "choix-statut s-" + p.statut, "aria-label": "Statut", onchange: function (ev) { changerStatut(ev.target.value); } },
        St.ORDRE_STATUTS.map(function (s) { return el("option", { value: s, selected: s === p.statut, text: St.STATUTS[s] }); }));
      return el("div", { class: "pub-statut" }, [choix,
        suivant ? el("button", { type: "button", class: "btn-plein", onclick: function () {
          if (suivant[0] === "a-valider" && !St.mediasDe(p.id).length && !p.legende) { St.signaler("Ajoutez un visuel ou une légende avant d'envoyer.", true); return; }
          changerStatut(suivant[0], suivant[0] === "a-valider" ? "Envoyée au client pour validation" : null);
        } }, [suivant[1]]) : null,
        p.statut === "a-valider" ? el("span", { class: "aside", text: "Envoyée " + (p.envoye_le ? St.ilya(p.envoye_le) : "") + " · v" + p.version_courante }) : null]);
    }
    function mettreCorbeille() {
      St.fenetre({ titre: "Mettre à la corbeille ?", sous: "« " + (p.titre || "Sans titre") + " » disparaît du calendrier et du client. Elle reste 30 jours dans la corbeille.",
        actions: [{ texte: "Annuler" }, { texte: "Mettre à la corbeille", principal: true, action: function (f) {
          St.maj("publications", p.id, { corbeille_le: new Date().toISOString() }).then(function () { f(); St.signaler("Publication à la corbeille (30 jours)"); St.aller(e.slug ? e.slug + "/publications" : "publications"); });
        } }] });
    }

    // Visuels : ordre du carrousel (glisser ou flèches), ajout depuis la médiathèque ou depuis l'ordinateur / le téléphone
    function editeurVisuels() {
      var ms = St.mediasDe(p.id), zone = el("div", { class: "visuels" });
      var liste = el("ol", { class: "visuels-liste" }, ms.map(function (m, i) {
        var li = el("li", { draggable: "true", "data-id": m.id }, [St.image(m), el("span", { class: "visuels-rang", text: String(i + 1) }),
          St.habillageVisible && St.habillageVisible(St.habillageDe(p.id, m.id)) ? el("span", { class: "visuels-habille", title: "Textes ou stickers posés", text: "Aa" }) : null,
          el("span", { class: "visuels-outils" }, [
            St.editeurVisuel ? el("button", { type: "button", "aria-label": "Éditer : texte, stickers, filtres", title: "Éditer : texte, stickers, filtres", onclick: function () { St.editeurVisuel(p, i, { apres: maj }); } }, [St.icone("crayon")]) : null,
            m.type === "image" ? el("button", { type: "button", "aria-label": "Cadrage selon les réseaux", title: "Cadrage selon les réseaux", onclick: function () { St.ouvrirCadrage(p, m, function () { etat.index = i; dessinerApercu(); }); } }, [St.icone("cadrage")]) : null,
            i > 0 ? el("button", { type: "button", "aria-label": "Avancer", onclick: function () { deplacer(i, i - 1); } }, [St.icone("retour")]) : null,
            i < ms.length - 1 ? el("button", { type: "button", "aria-label": "Reculer", onclick: function () { deplacer(i, i + 1); } }, [St.icone("fleche")]) : null,
            el("button", { type: "button", "aria-label": "Retirer de la publication", onclick: function () { var ids = ms.map(function (x) { return x.id; }); ids.splice(i, 1); lierMedias(p, ids).then(maj); } }, [St.icone("fermer")])
          ])]);
        li.addEventListener("dragstart", function (ev) { ev.dataTransfer.setData("text/plain", String(i)); li.classList.add("glissee"); });
        li.addEventListener("dragend", function () { li.classList.remove("glissee"); });
        li.addEventListener("dragover", function (ev) { ev.preventDefault(); li.classList.add("survol"); });
        li.addEventListener("dragleave", function () { li.classList.remove("survol"); });
        li.addEventListener("drop", function (ev) { ev.preventDefault(); li.classList.remove("survol"); var de = +ev.dataTransfer.getData("text/plain"); if (!isNaN(de) && ev.dataTransfer.files.length === 0) deplacer(de, i); });
        return li;
      }));
      function deplacer(de, vers) { var ids = ms.map(function (x) { return x.id; }), x = ids.splice(de, 1)[0]; ids.splice(vers, 0, x); etat.index = vers; lierMedias(p, ids).then(maj); }
      function maj() { dessinerFiche(); dessinerApercu(); }
      var fichier = el("input", { type: "file", accept: "image/*,video/*", multiple: true, hidden: true, onchange: function (ev) { ajouterFichiers(ev.target.files); } });
      function ajouterFichiers(fichiers) {
        var l = Array.prototype.slice.call(fichiers || []); if (!l.length) return;
        zone.classList.add("envoi"); St.signaler("Envoi de " + l.length + " fichier" + (l.length > 1 ? "s" : "") + "…");
        Promise.all(l.map(function (f) { return St.televerser(f, p.espace_id, "Publications"); })).then(function (nouveaux) {
          return lierMedias(p, ms.map(function (x) { return x.id; }).concat(nouveaux.map(function (m) { return m.id; })));
        }).then(maj).catch(function (e) { zone.classList.remove("envoi"); St.signaler("Envoi impossible : " + e.message, true); });
      }
      zone.addEventListener("dragover", function (ev) { if (ev.dataTransfer.types.indexOf("Files") >= 0) { ev.preventDefault(); zone.classList.add("depot"); } });
      zone.addEventListener("dragleave", function () { zone.classList.remove("depot"); });
      zone.addEventListener("drop", function (ev) { if (ev.dataTransfer.files.length) { ev.preventDefault(); zone.classList.remove("depot"); ajouterFichiers(ev.dataTransfer.files); } });
      zone.appendChild(ms.length ? liste : el("p", { class: "visuels-vide", text: "Glissez ici photos et vidéos, ou choisissez-les." }));
      zone.appendChild(el("div", { class: "rangee" }, [
        el("button", { type: "button", class: "btn-texte", onclick: function () { fichier.click(); } }, [St.icone("deposer"), "Déposer des fichiers"]),
        el("button", { type: "button", class: "btn-texte", onclick: function () { choisirDansMediatheque(); } }, [St.icone("mediatheque"), "Depuis la médiathèque"]),
        ms.length && St.editeurVisuel ? el("button", { type: "button", class: "btn-texte", onclick: function () { St.editeurVisuel(p, 0, { apres: maj }); } }, [St.icone("crayon"), "Éditer comme sur Instagram"]) : null, fichier
      ]));
      // Choix des visuels dans la médiathèque de la cliente (06/12/2026 : des milliers de médias pour certaines
      // clientes) : puces des dossiers, recherche, vignettes légères chargées par paquets de 120.
      function choisirDansMediatheque() {
        St.choisirVisuels(p.espace_id, ms.map(function (x) { return x.id; }), function (choisis) { lierMedias(p, choisis).then(maj); });
      }
      return zone;
    }

    // ---------- Côté client ----------
    function dessinerFicheClient() {
      var attente = p.statut === "a-valider" && St.validationCliente();
      colFiche.appendChild(el("div", { class: "pub-fiche-corps client" }, [
        el("p", { class: "surtitre", text: (St.FORMATS[p.format] || "") + " · " + (p.reseaux || []).map(function (x) { return (St.RESEAUX[x] || {}).nom; }).join(", ") }),
        el("h1", { class: "titre-pub", text: p.titre || "Sans titre" }),
        el("p", { class: "pub-quand", text: p.date_prevue ? "Prévue " + St.fmt(p.date_prevue, { weekday: "long", day: "numeric", month: "long" }) + " à " + St.hm(p.date_prevue) : "Pas encore datée" }),
        St.pastilleStatut(p.statut),
        attente ? el("div", { class: "pub-decision" }, [
          el("button", { type: "button", class: "btn-texte grand", onclick: function () { St.demanderModif(p); } }, ["Demander une modification"]),
          el("button", { type: "button", class: "btn-plein grand", onclick: function () { St.valider(p); } }, [St.icone("valider"), "Valider"])
        ]) : null,
        p.statut === "valide" ? el("p", { class: "aside", text: "Validée " + (p.valide_le ? St.ilya(p.valide_le) : "") + ". Lili s'occupe de la programmer." }) : null,
        p.legende ? el("div", { class: "legende-lecture" }, [el("h3", { text: "Légende" }), el("p", { text: p.legende }), (p.hashtags || []).length ? el("p", { class: "tags", text: p.hashtags.map(function (h) { return "#" + h; }).join(" ") }) : null]) : null
      ]));
    }

    // ---------- Fil de discussion ----------
    function dessinerFil() {
      fil.textContent = "";
      var tous = St.commentairesDe(p.id).filter(function (c) { return lili || c.visibilite === "partage"; });
      var racines = tous.filter(function (c) { return !c.parent_id; });
      fil.appendChild(el("h2", { text: "Échanges" }));
      fil.appendChild(el("p", { class: "frappe", id: "frappe-pub", hidden: true }));
      if (!racines.length) fil.appendChild(el("p", { class: "vide", text: lili ? "Pas encore d'échange. Épinglez une remarque sur le visuel ou écrivez ci-dessous." : "Une question, une remarque ? Écrivez-la ici ou cliquez sur « Commenter le visuel »." }));
      racines.forEach(function (c) {
        var reponses = tous.filter(function (x) { return x.parent_id === c.id; });
        fil.appendChild(el("article", { class: "com" + (c.resolu ? " resolu" : "") + (c.visibilite === "interne" ? " interne" : "") + (etat.bulle === c.id ? " actif" : ""), id: "com-" + c.id }, [
          message(c, true),
          el("div", { class: "com-reponses" }, reponses.map(function (x) { return message(x, false); })),
          el("div", { class: "com-actions" }, [
            el("button", { type: "button", class: "btn-texte", text: "Répondre", onclick: function (ev) { repondre(c, ev.target.closest(".com")); } }),
            // « Résolu » : Lili sur tout le fil, un client sur ses propres commentaires (la base refuse le reste)
            lili || (S.moi && c.auteur_id === S.moi.id) ? el("button", { type: "button", class: "btn-texte", text: c.resolu ? "Rouvrir" : "Résolu", onclick: function () {
              St.maj("commentaires", c.id, { resolu: !c.resolu }).then(function () { dessinerFil(); dessinerApercu(); }, function () { /* message déjà affiché */ });
            } }) : null
          ])
        ]));
      });
      var champ = el("textarea", { rows: 2, placeholder: lili ? "Écrire au client…" : "Écrire à Lili…", "aria-label": "Nouveau message" });
      var cible = el("select", { "aria-label": "Sujet" }, [el("option", { value: "general", text: "Sur la publication" }), el("option", { value: "legende", text: "Sur la légende" })]);
      var interne = lili ? el("label", { class: "case-interne" }, [el("input", { type: "checkbox" }), "Note pour moi seule"]) : null;
      fil.appendChild(el("form", { class: "com-saisie", onsubmit: function (ev) {
        ev.preventDefault(); var t = champ.value.trim(); if (!t) return;
        St.creer("commentaires", { publication_id: p.id, cible: cible.value, contenu: t, visibilite: interne && interne.querySelector("input").checked ? "interne" : "partage", resolu: false, version: p.version_courante })
          .then(function () { dessinerFil(); });
      } }, [champ, el("div", { class: "rangee" }, [cible, interne, el("span", { class: "espace" }), el("button", { type: "submit", class: "btn-plein", text: "Envoyer" })])]));
      champ.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) champ.form.requestSubmit(); });
      champ.addEventListener("input", function () { if (St.signalerFrappe) St.signalerFrappe(); });
    }
    function message(c, racine) {
      var a = St.personne(c.auteur_id) || {}, moi = a.role === "proprietaire";
      return el("div", { class: "com-msg" }, [
        el("span", { class: "com-avatar" + (moi ? " lili" : ""), text: St.initiales(a.nom) }),
        el("div", {}, [el("p", { class: "com-tete" }, [
          racine && c.numero ? el("button", { type: "button", class: "com-num", text: String(c.numero), "aria-label": "Voir la bulle " + c.numero, onclick: function () { etat.bulle = c.id; var m = St.mediasDe(p.id).map(function (x) { return x.id; }).indexOf(c.media_id); if (m >= 0) etat.index = m; dessinerApercu(); window.scrollTo({ top: 0, behavior: "smooth" }); } }) : null,
          el("b", { text: a.nom || "" }), el("small", { text: " · " + St.ilya(c.cree_le) + (c.version ? " · v" + c.version : "") + (c.cible === "legende" ? " · légende" : "") }),
          c.visibilite === "interne" ? el("span", { class: "etiquette-interne", text: "Lili seule" }) : null]),
          el("p", { class: "com-texte", text: c.contenu })])
      ]);
    }
    function repondre(c, bloc) {
      if (bloc.querySelector(".com-reponse")) return;
      var champ = el("textarea", { rows: 2, placeholder: "Votre réponse…", "aria-label": "Réponse", oninput: function () { if (St.signalerFrappe) St.signalerFrappe(); } });
      var f = el("form", { class: "com-reponse", onsubmit: function (ev) {
        ev.preventDefault(); var t = champ.value.trim(); if (!t) return;
        St.creer("commentaires", { publication_id: p.id, parent_id: c.id, cible: c.cible, contenu: t, visibilite: c.visibilite, resolu: false, version: p.version_courante }).then(dessinerFil);
      } }, [champ, el("div", { class: "rangee fin" }, [el("button", { type: "button", class: "btn-texte", text: "Annuler", onclick: function () { f.remove(); } }), el("button", { type: "submit", class: "btn-plein", text: "Répondre" })])]);
      bloc.appendChild(f); champ.focus();
    }

    // Versions côte à côte : ce que le client a vu avant et après
    function comparer(vs) {
      vs = vs.slice().sort(function (a, b) { return a.numero - b.numero; });
      var a = vs[vs.length - 2], b = vs[vs.length - 1];
      function colonne(v) {
        var m = St.media((v.medias || [])[0]);
        return el("div", { class: "version" }, [el("h3", { text: "Version " + v.numero }), el("small", { text: St.fmt(v.cree_le, { day: "numeric", month: "long" }) + " à " + St.hm(v.cree_le) }),
          m ? St.image(m, { apercu: false }) : el("div", { class: "image-vide" }), el("p", { text: v.legende || "" })]);
      }
      St.fenetre({ titre: "Comparer les versions", classe: "large", corps: [el("div", { class: "versions-cote" }, [colonne(a), colonne(b)])], actions: [{ texte: "Fermer" }] });
    }

    var e2 = St.espace(p.espace_id) || {};
    page.appendChild(el("header", { class: "pub-tete" }, [
      el("a", { class: "retour-client", href: lili ? "#" + e2.slug : "#", onclick: function (ev) { ev.preventDefault(); St.revenir(lili ? "#" + e2.slug : "#"); } }, [St.icone("retour"), St.logoEspace(e2, "petit"), el("span", { text: e2.nom })]),
      el("div", { class: "presence", id: "presence-pub", "aria-live": "polite" }),
      St.pastilleStatut(p.statut)
    ]));
    page.appendChild(el("div", { class: "pub-colonnes" }, [colApercu, colFiche]));
    page.appendChild(fil);
    dessinerApercu(); dessinerFiche(); dessinerFil();
    if (St.presence) St.presence(p.id, etat.index + 1);
    return page;
  };
})(window.Studio);

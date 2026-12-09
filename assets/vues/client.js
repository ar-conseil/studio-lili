/* Côté client : l'accueil de son espace (ce qui attend sa réponse d'abord) et la validation en deux gestes,
   publication après publication, en plein écran sur le téléphone (glisser ou flèches pour passer à la suivante). */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;

  function aValider() { return !St.validationCliente() ? [] : St.publicationsVisibles().filter(function (p) { return p.statut === "a-valider"; }).sort(function (a, b) { return String(a.date_prevue || "9").localeCompare(String(b.date_prevue || "9")); }); }

  // Valider : petite animation nette, puis la suivante
  var enCours = {};   // un double appui n'envoie qu'une validation
  St.valider = function (p, apres) {
    if (enCours[p.id]) return Promise.resolve();
    enCours[p.id] = true;
    return St.repondre(p.id, "valide").finally(function () { delete enCours[p.id]; }).then(function () {
      var ok = el("div", { class: "validation-ok", "aria-hidden": "true" }, [el("span", {}, [St.icone("valider")])]);
      document.body.appendChild(ok); if (navigator.vibrate) navigator.vibrate(12);
      setTimeout(function () { ok.remove(); }, 900);
      St.signaler("« " + (p.titre || "Publication") + " » validée. Merci !");
      if (apres) apres(); else St.dessiner(false);
    });
  };
  St.demanderModif = function (p, apres) {
    var champ = el("textarea", { rows: 4, placeholder: "Ce qu'il faut changer : le visuel, une phrase de la légende, la date…", "aria-label": "Modification demandée" });
    St.fenetre({ titre: "Demander une modification", sous: "Lili reçoit votre message tout de suite. Vous pouvez aussi épingler une remarque sur le visuel.", classe: "feuille", corps: [champ],
      actions: [{ texte: "Annuler" }, { texte: "Envoyer à Lili", principal: true, action: function (f) {
        var t = champ.value.trim(); if (!t) { champ.focus(); return; }
        St.repondre(p.id, "modifs-demandees", t).then(function () { f(); St.signaler("Demande envoyée à Lili"); if (apres) apres(); else St.dessiner(false); });
      } }] });
  };

  // ---------- Sommaire du client : trois unes (calendrier, photos, idée), puis « Votre espace » en table des matières ----------
  function sommaireClient(e, pubs) {
    var une = function (classe, titre, corps, pied, o) {
      var enfants = [el("span", { class: "som-sur" }, [el("span", { text: titre }), St.icone("fleche", "som-fleche")]), corps, pied ? el("small", { class: "som-pied", text: pied }) : null];
      return o.href ? el("a", { class: "som-une " + classe, href: o.href }, enfants) : el("button", { type: "button", class: "som-une " + classe, onclick: o.action }, enfants);
    };
    var p0 = pubs.filter(function (p) { return p.date_prevue && new Date(p.date_prevue) >= St.debutJour(new Date()); }).sort(function (x, y) { return x.date_prevue.localeCompare(y.date_prevue); })[0];
    var d0 = p0 && new Date(p0.date_prevue);
    var calendrier = une("som-calendrier", "Calendrier", p0 ? el("div", { class: "som-date" }, [el("b", { text: String(d0.getDate()) }),
      el("span", {}, [el("i", { text: St.fmt(d0, { weekday: "long" }) }), el("em", { text: St.fmt(d0, { month: "long" }) + " · " + St.hm(p0.date_prevue) })])])
      : el("div", { class: "som-date vide" }, [el("b", { text: "—" })]), p0 ? (p0.titre || "Sans titre") : "Rien de prévu pour l'instant", { href: "#calendrier" });
    var medias = S.medias.filter(function (m) { return (!e.id || m.espace_id === e.id) && !m.corbeille_le; });
    var derniers = medias.filter(function (m) { return m.type !== "video" || m.apercu_chemin; }).sort(function (x, y) { return String(y.cree_le).localeCompare(String(x.cree_le)); }).slice(0, 4);
    var photos = une("som-mediatheque", "Vos photos", el("div", { class: "som-mosaique n" + derniers.length }, derniers.length ? derniers.map(function (m) { return St.image(m, { classe: "som-img" }); })
      : [el("p", { class: "som-rien", text: "Vos photos arrivent ici" })]), "Déposer des photos, directement depuis votre téléphone", { href: "#mediatheque" });
    var idee = une("som-idee", "Une idée ?", el("p", { class: "som-invite" }, ["Une actualité, un produit, une envie", el("i", { text: "…" })]),
      "Proposez-la à " + (((window.MARQUE || {}).proprietaire || "Lili").split(" ")[0]) + " en deux lignes", { action: function () { St.proposerIdee(); } });
    idee.appendChild(el("span", { class: "som-plus", "aria-hidden": "true" }, [St.icone("plus")]));
    // Votre espace
    var R = St.resumes || {}, brief = R.brief ? R.brief(e) : "", devis = (S.devis || []).filter(function (d) { return d.espace_id === e.id && d.statut !== "brouillon"; });
    var aSigner = devis.filter(function (d) { return d.statut === "envoye"; }).length;
    var lignes = [
      ["#planning", "Planning", pubs.length + " publication" + (pubs.length > 1 ? "s" : "")],
      ["#brief", "Brief", /^Partagé · /.test(brief) ? brief.replace("Partagé · ", "") : "Bientôt disponible"],
      ["#rapports", "Rapports", R.rapports ? R.rapports(e).replace("Aucun chiffre", "Bientôt disponibles") : ""],
      ["#messages", "Messages", R.messages ? R.messages(e) : ""],
      devis.length ? ["#devis", "Devis", aSigner ? aSigner + " à signer" : devis.length + " devis", aSigner] : null,
      facturesClient(e).length ? ["#factures", "Factures", (function () { var n = facturesClient(e).filter(function (f) { return f.statut === "emise"; }).length; return n ? n + " à régler" : "Toutes réglées"; })()] : null,
      ["guide.html", "Comment ça marche", "Le guide en 2 minutes"]
    ].filter(Boolean);
    // Le menu de gauche mène déjà à chaque rubrique : l'accueil garde seulement les trois « unes »
    return el("nav", { class: "sommaire", "aria-label": "Votre espace" }, [el("div", { class: "som-unes trois" }, [calendrier, photos, idee])    ]);
  }

  // ---------- Ce mois-ci : le travail de Lili, les derniers chiffres, le prochain rendez-vous ----------
  function bilanClient(e, pubs) {
    var m = St.iso(new Date()).slice(0, 7), nomMois = St.fmt(new Date(), { month: "long" });
    var duMois = pubs.filter(function (p) { return p.date_prevue && String(p.date_prevue).slice(0, 7) === m; });
    var enLigne = duMois.filter(function (p) { return p.statut === "publie" || (p.statut === "programme" && new Date(p.date_prevue) < new Date()); }).length;
    var prevues = duMois.length - enLigne;
    // Derniers chiffres partagés : le mois le plus récent, tous réseaux confondus, comparé au mois d'avant
    var rs = (S.rapports || []).filter(function (r) { return r.espace_id === e.id && r.visibilite === "partage"; });
    var moisR = Array.from(new Set(rs.map(function (r) { return String(r.mois).slice(0, 7); }))).sort();
    var dernier = moisR[moisR.length - 1], avant = moisR[moisR.length - 2];
    // Comparaison honnête : seulement les réseaux présents les deux mois
    var reseauxDe = function (mm) { return rs.filter(function (r) { return String(r.mois).slice(0, 7) === mm; }).map(function (r) { return r.reseau; }); };
    var communs = avant ? reseauxDe(dernier).filter(function (x) { return reseauxDe(avant).indexOf(x) >= 0; }) : [];
    var somme = function (mm, k, seuls) { return rs.filter(function (r) { return String(r.mois).slice(0, 7) === mm && (!seuls || seuls.indexOf(r.reseau) >= 0); }).reduce(function (t, r) { return t + (+r[k] || 0); }, 0); };
    var chiffre = function (k, nom) {
      var v = somme(dernier, k); if (!v) return null;
      var a = communs.length ? somme(avant, k, communs) : 0, b = communs.length ? somme(dernier, k, communs) : 0, ev = a ? Math.round((b - a) / a * 100) : null;
      return el("div", { class: "bilan-chiffre" }, [el("b", { text: v.toLocaleString("fr-FR") }), el("span", { text: nom }),
        k === "abonnes" && a ? el("small", { class: b - a >= 0 ? "hausse" : "baisse", text: (b - a >= 0 ? "+" : "") + (b - a).toLocaleString("fr-FR") + " en un mois" })
          : ev != null ? el("small", { class: ev >= 0 ? "hausse" : "baisse", text: (ev >= 0 ? "+" : "") + ev + " %" }) : null]);
    };
    var rdv = (S.rdv || []).filter(function (r) { return r.partage && r.espace_id === e.id && new Date(r.fin || r.debut) >= new Date(); }).sort(function (a, b) { return String(a.debut).localeCompare(String(b.debut)); })[0];
    var cases = [
      el("div", { class: "bilan-chiffre" }, [el("b", { text: String(enLigne) }), el("span", { text: "publication" + (enLigne > 1 ? "s" : "") + " en ligne en " + nomMois }), prevues > 0 ? el("small", { text: prevues + " encore prévue" + (prevues > 1 ? "s" : "") }) : null])
    ];
    if (dernier) [["abonnes", "abonnés"], ["portee", "personnes touchées"], ["interactions", "interactions"]].forEach(function (x) { var c = chiffre(x[0], x[1]); if (c) cases.push(c); });
    return el("section", { class: "bilan-client" }, [
      el("div", { class: "bilan-tete" }, [el("h2", { text: "Ce mois-ci" }), dernier ? el("a", { href: "#rapports", class: "btn-texte petit" }, ["Chiffres de " + St.fmt(dernier + "-15", { month: "long" }), St.icone("fleche")]) : null]),
      el("div", { class: "bilan-chiffres" }, cases),
      rdv ? el("div", { class: "bilan-rdv" }, [St.icone("calendrier"), el("div", {}, [el("small", { text: "Prochain rendez-vous avec " + (((window.MARQUE || {}).proprietaire || "Lili").split(" ")[0]) }),
        el("b", { text: rdv.titre }), el("span", { text: St.fmt(rdv.debut, { weekday: "long", day: "numeric", month: "long" }) + " · " + St.hm(rdv.debut) + (rdv.lieu ? " · " + rdv.lieu : "") })])]) : null
    ]);
  }

  // ---------- Accueil du client ----------
  V.accueilClient = function () {
    var e = St.espacesClient()[0] || {}, attente = aValider(), h = new Date().getHours();
    var pubs = St.publicationsVisibles(), prenom = ((S.moi && S.moi.nom) || "").split(" ")[0];
    var aVenir = pubs.filter(function (p) { return p.date_prevue && new Date(p.date_prevue) >= St.debutJour(new Date()) && ["valide", "programme"].indexOf(p.statut) >= 0; })
      .sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); }).slice(0, 6);
    var recentes = pubs.filter(function (p) { return p.statut === "publie"; }).sort(function (a, b) { return String(b.date_prevue).localeCompare(String(a.date_prevue)); }).slice(0, 3);
    var couv = St.urlEspace(e, "couverture_path");
    return el("div", { class: "vue-accueil-client", style: { "--c": e.couleur } }, [
      el("div", { class: "couverture basse" }, [couv ? el("img", { src: couv, alt: "" }) : null]),
      el("header", { class: "entete-client" }, [St.logoEspace(e, "grand"), el("div", {}, [el("p", { class: "surtitre", text: e.nom + " · par " + ((window.MARQUE || {}).proprietaire || "") }),
        el("h1", { class: "titre-page", text: (h < 5 || h >= 18 ? "Bonsoir" : "Bonjour") + (prenom ? " " + prenom : "") })])]),
      attente.length ? el("a", { class: "appel-valider", href: "#valider" }, [
        el("div", { class: "appel-visuels" }, attente.slice(0, 3).map(function (p) { var m = St.mediasDe(p.id)[0]; return m ? St.image(m) : el("span", { class: "image-vide" }); })),
        el("div", {}, [el("b", { text: attente.length + (attente.length > 1 ? " publications attendent" : " publication attend") + " votre réponse" }),
          el("small", { text: "Quelques secondes chacune : valider, ou dire ce qu'il faut changer." })]),
        el("span", { class: "btn-plein" }, ["Commencer", St.icone("fleche")])
      ]) : el("div", { class: "appel-valider calme" }, [el("div", {}, [el("b", { text: "Tout est à jour" }), el("small", { text: "Rien n'attend votre réponse. Lili vous préviendra pour la suite." })])]),
      bilanClient(e, pubs),
      aVenir.length ? el("section", { class: "a-venir" }, [el("h2", { text: "Bientôt en ligne" }), el("div", { class: "grille-cartes" }, aVenir.map(function (p) { return St.cartePublication(p, { sansClient: true }); }))]) : null,
      sommaireClient(e, pubs),
      recentes.length ? el("section", { class: "a-venir" }, [el("h2", { text: "Récemment publiées" }), el("div", { class: "grille-cartes" }, recentes.map(function (p) { return St.cartePublication(p, { sansClient: true }); }))]) : null
    ]);
  };

  // ---------- Factures du client : émises par Lili, PDF, réglées ou à régler ----------
  function facturesClient(e) { return (S.factures || []).filter(function (f) { return f.espace_id === e.id && (f.statut === "emise" || f.statut === "payee"); }); }
  St.facturesClient = function () { var e = St.espacesClient()[0]; return e ? facturesClient(e) : []; };
  V.facturesClient = function (r, e) {
    var fs = facturesClient(e).sort(function (a, b) { return (b.numero || 0) - (a.numero || 0); }), A = St.aides;
    var du = fs.filter(function (f) { return f.statut === "emise"; }).reduce(function (t, f) { return t + (+f.total_ttc || 0); }, 0);
    var ent = A.entreprise ? A.entreprise() : {};
    return el("div", { class: "pile rubrique-etroite" }, [
      St.entete(null, "Factures", du ? "À régler : " + A.euros(du) + "." : "Tout est réglé, merci !"),
      fs.length ? el("section", { class: "bloc" }, [el("ul", { class: "liste-factures-client" }, fs.map(function (f) {
        var retard = f.statut === "emise" && f.echeance && f.echeance < St.iso(new Date());
        return el("li", {}, [el("span", { class: "mono", text: "N° " + (f.numero || "") }),
          el("span", { class: "fc-libelle" }, [el("b", { text: (f.objet || "Facture") + (f.periode ? " · " + f.periode : "") }), el("small", { text: f.date_facture ? "Facture du " + St.fmt(f.date_facture + "T12:00:00", { day: "numeric", month: "long", year: "numeric" }) : "" })]),
          el("b", { class: "mono", text: A.euros(f.total_ttc) }),
          el("span", { class: "etat-piece " + (f.statut === "payee" ? "e-payee" : retard ? "e-retard" : "e-emise"), text: f.statut === "payee" ? "Réglée" : retard ? "Échue" : "À régler" + (f.echeance ? " avant le " + St.fmt(f.echeance + "T12:00:00", { day: "numeric", month: "short" }) : "") }),
          el("button", { type: "button", class: "btn-texte", onclick: function () { St.ouvrirPdfPiece("factures", f); } }, [St.icone("imprimer"), "PDF"])]);
      }))]) : St.vide("Aucune facture pour l'instant."),
      fs.some(function (f) { return f.statut === "emise"; }) ? el("p", { class: "aide", text: "Règlement par virement" + (ent.iban_affiche ? " : l'IBAN figure sur chaque facture" : "") + ". Une question ? Rubrique Messages." }) : null
    ]);
  };

  // ---------- Valider, une publication après l'autre ----------
  var pos = 0;
  V.valider = function () {
    var liste = aValider(), page = el("div", { class: "vue-valider" });
    if (!liste.length) {
      page.appendChild(el("div", { class: "valider-fini" }, [el("span", { class: "valider-fini-ic" }, [St.icone("valider")]), el("h1", { class: "titre-page", text: "C'est tout pour l'instant" }),
        el("p", { class: "phrase", text: "Merci ! Lili a vos réponses et s'occupe de la suite." }), el("a", { class: "btn-plein", href: "#", text: "Revenir à l'accueil" })]));
      return page;
    }
    pos = Math.min(pos, liste.length - 1);
    var p = liste[pos], idx = 0;
    var cadre = el("div", { class: "valider-cadre" });
    function dessinerCarte() {
      cadre.textContent = "";
      var bulles = St.commentairesDe(p.id).filter(function (c) { return !c.parent_id && c.visibilite === "partage"; });
      cadre.appendChild(St.apercu(p, null, { index: idx, bulles: bulles, changer: function (i) { idx = i; dessinerCarte(); } }));
    }
    dessinerCarte();
    // Glisser horizontalement : publication suivante ou précédente (les flèches du clavier aussi)
    var x0 = null;
    cadre.addEventListener("touchstart", function (ev) { x0 = ev.touches[0].clientX; }, { passive: true });
    cadre.addEventListener("touchend", function (ev) {
      if (x0 == null) return; var dx = ev.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 70 && St.mediasDe(p.id).length <= 1) { pos = (pos + (dx < 0 ? 1 : -1) + liste.length) % liste.length; St.dessiner(false); }
    });
    var com = St.commentairesDe(p.id).filter(function (c) { return c.visibilite === "partage" && !c.resolu; }).length;
    page.appendChild(el("header", { class: "valider-tete" }, [
      el("a", { class: "btn-icone", href: "#", "aria-label": "Fermer" }, [St.icone("fermer")]),
      el("span", { class: "valider-pos", text: (pos + 1) + " sur " + liste.length }),
      el("span", { class: "valider-points" }, liste.map(function (x, i) { return el("i", { class: i === pos ? "on" : "" }); }))
    ]));
    page.appendChild(el("div", { class: "valider-info" }, [el("b", { text: p.titre || "Sans titre" }),
      el("small", { text: (p.date_prevue ? St.fmt(p.date_prevue, { weekday: "long", day: "numeric", month: "long" }) + " · " + St.hm(p.date_prevue) + " · " : "") + (p.reseaux || []).map(function (r) { return (St.RESEAUX[r] || {}).nom; }).join(", ") })]));
    page.appendChild(cadre);
    // Sur ordinateur : la légende entière à côté de l'image (c'est souvent elle qu'on veut corriger)
    var tags = (p.hashtags || []).map(function (x) { return "#" + x; }).join(" ");
    page.appendChild(el("aside", { class: "valider-texte" }, [el("small", { class: "compta-etiquette", text: "La légende" }),
      p.legende || tags ? el("p", { class: "valider-legende", text: (p.legende || "").trim() }) : el("p", { class: "aide", text: "Pas de légende pour cette publication." }),
      tags ? el("p", { class: "valider-tags", text: tags }) : null,
      el("p", { class: "aide", text: "Un mot à changer ? « Demander une modification » et dites-le simplement : Lili s'en occupe." })]));
    page.appendChild(el("a", { class: "valider-detail", href: "#p/" + p.id }, [St.icone("commentaire"), com ? com + " remarque" + (com > 1 ? "s" : "") + " · commenter" : "Commenter ou voir le détail"]));
    var suivante = function () { if (pos >= aValider().length) pos = 0; St.dessiner(false); };
    page.appendChild(el("footer", { class: "valider-boutons" }, [
      el("button", { type: "button", class: "btn-texte grand", onclick: function () { St.demanderModif(p, suivante); } }, ["Demander une modification"]),
      el("button", { type: "button", class: "btn-plein grand", onclick: function () { St.valider(p, suivante); } }, [St.icone("valider"), "Valider"])
    ]));
    return page;
  };
  var avant = V.touche;
  V.touche = function (ev) {
    if (S.route.nom === "valider") {
      var n = aValider().length; if (!n) return false;
      if (ev.key === "ArrowRight") { pos = (pos + 1) % n; St.dessiner(false); return true; }
      if (ev.key === "ArrowLeft") { pos = (pos - 1 + n) % n; St.dessiner(false); return true; }
    }
    return avant ? avant(ev) : false;
  };

  // ======================================================================
  // Médiathèque : dossiers, étiquettes, dépôt par glisser-déposer ou depuis la pellicule du téléphone
  // ======================================================================
  // Médiathèque façon Finder du Mac (09/12/2026, retour d'Antonin : « un peu le bordel », « des dossiers beaux et design,
  // un peu comme un Mac ») : plus de rangées de puces. Un fil d'Ariane (Médiathèque › cliente › dossier), de vrais
  // dossiers en icônes (rangés par année quand il y en a beaucoup), les fichiers sans dossier dessous. Sélection comme sur
  // Mac : rond au survol, Cmd / Maj + clic, la barre n'apparaît que s'il y a une sélection ; clic droit sur un dossier ou
  // un fichier. Rien ne redessine la page pendant qu'on coche (la page ne remonte plus en haut).
  var GL = { fin: 0, actif: false };
  var SEL = { ids: {} }, AFF = { cle: "", montres: 0 };
  var DOSSIER_SVG = '<svg class="fx-icone" viewBox="0 0 100 80" aria-hidden="true">'
    + '<path class="fx-dos-fond" d="M4 12a6 6 0 0 1 6-6h22.5a6 6 0 0 1 4.3 1.8l4.6 4.7h48.6a6 6 0 0 1 6 6V70a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z"/></svg>';
  var DOSSIER_FACE = '<svg class="fx-face" viewBox="0 0 100 56" preserveAspectRatio="none" aria-hidden="true">'
    + '<path d="M4 6a6 6 0 0 1 6-6h80a6 6 0 0 1 6 6v44a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z"/><path class="fx-reflet" d="M10 1.2h80"/></svg>';
  V.mediatheque = function (r, eForce) {
    var q = r.query || {}, lili = St.estLili();
    var eId = eForce ? eForce.id : !lili ? (St.espacesClient()[0] || {}).id : q.client || "";
    var triGarde = ""; try { triGarde = localStorage.getItem("studio.tri-medias") || ""; } catch (x) {}
    var tri = q.tri || triGarde || "recents", genre = q.type || "";
    var tousGenres = St.trierFichiers(S.medias.filter(function (m) { return !m.corbeille_le && (!eId || m.espace_id === eId) && (lili || m.visibilite === "partage"); }), tri);
    var estSon = function (m) { return (m.mime || "").indexOf("audio/") === 0; };
    var tous = tousGenres.filter(function (m) { return !genre || (genre === "son" ? estSon(m) : m.type === genre && !estSon(m)); });
    var D = lili && St.medDossiers;
    // La cliente range seulement ce qu'elle a déposé elle-même, dans les dossiers qui existent (la base refuse le reste)
    var C = !lili && St.medDossiers && S.moi ? St.medDossiers : null;
    var bougeable = function (m) { return D ? true : !!C && m.depose_par === S.moi.id; };
    var dossier = q.dossier || "", racine = lili && !eId && !eForce, toutVoir = q.vue === "tout";
    var base = eForce ? "#" + eForce.slug + "/mediatheque" : "#mediatheque";
    var lien = function (o) {
      var x = Object.assign({ dossier: dossier, client: eForce ? "" : eId, tri: q.tri || "", type: genre, q: q.q || "", vue: toutVoir ? "tout" : "" }, o), s = [];
      if (x.dossier) s.push("dossier=" + encodeURIComponent(x.dossier)); if (x.client && lili && !eForce) s.push("client=" + x.client);
      if (x.vue) s.push("vue=" + x.vue); if (x.type) s.push("type=" + x.type); if (x.tri) s.push("tri=" + x.tri); if (x.q) s.push("q=" + encodeURIComponent(x.q));
      return base + (s.length ? "?" + s.join("&") : "");
    };
    var aller = function (o) { St.aller(lien(o).slice(1)); };
    // Dossiers de la vue : nombre de fichiers, aperçus (3 photos récentes), année
    var infos = {};
    tous.forEach(function (m) {
      if (!m.dossier) return;
      var i = infos[m.dossier] = infos[m.dossier] || { n: 0, imgs: [], noms: [] };
      i.n++; if (i.imgs.length < 3 && (m.type === "image" || m.type === "video") && !estSon(m)) i.imgs.push(m);
      if (i.noms.length < 40) i.noms.push(m.nom_fichier || "");
    });
    if (D && genre !== "son") D.vides(eId).forEach(function (d) { if (!infos[d]) infos[d] = { n: 0, imgs: [], noms: [], vide: true }; });
    var noms = Object.keys(infos).sort(function (a, b) { return a.localeCompare(b, "fr", { numeric: true }); });
    // Année d'un dossier : dans son nom (« Été 2024 »), sinon la plus fréquente des dates des noms de fichiers ; sinon « Autres »
    var anneeDe = {};
    noms.forEach(function (d) {
      var x = d.match(/(?:^|\D)((?:19|20)\d\d)(?!\d)/); if (x) { anneeDe[d] = x[1]; return; }
      var c = {}; infos[d].noms.forEach(function (n) { var y = String(n).match(/((?:19|20)\d\d)[-_.]?[01]\d[-_.]?[0-3]\d/); if (y) c[y[1]] = (c[y[1]] || 0) + 1; });
      anneeDe[d] = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0] || "Autres";
    });
    var annees = Array.from(new Set(noms.map(function (d) { return anneeDe[d]; }))).sort(function (a, b) { return a === "Autres" ? 1 : b === "Autres" ? -1 : b.localeCompare(a); });
    var parAnnee = noms.length > 12 && annees.length > 1;
    var sansDossier = tous.filter(function (m) { return !m.dossier; });
    var liste = dossier === "Sans dossier" ? sansDossier : dossier ? tous.filter(function (m) { return m.dossier === dossier; }) : (racine && !toutVoir) ? tous.slice(0, 14) : (toutVoir && !eId) ? tous : noms.length ? sansDossier : tous;

    var page = el("div", { class: "vue-mediatheque fx" });
    var fichier = el("input", { type: "file", accept: lili ? null : "image/*,video/*", multiple: true, hidden: true, onchange: function (ev) { deposer(ev.target.files); } });
    var cibleDepot = eId || (lili ? null : (St.espacesClient()[0] || {}).id);
    function deposer(fichiers) {
      var l = Array.prototype.slice.call(fichiers || []); if (!l.length) return;
      // Les sons que Lili dépose vont dans sa bibliothèque privée (espace Lili Rouzier, dossiers Musiques et Bruitages)
      var sons = lili && St.laboMusique ? l.filter(function (f) { return /^audio\//.test(f.type) || /\.(mp3|m4a|wav|aac|ogg)$/i.test(f.name); }) : [];
      if (sons.length) {
        l = l.filter(function (f) { return sons.indexOf(f) < 0; });
        if (St.X.demo) St.signaler("Démonstration : les sons ne sont pas enregistrés.");
        else { St.signaler("Import de " + sons.length + (sons.length > 1 ? " sons…" : " son…")); St.laboMusique.importer(sons, cibleDepot).then(function (x) { St.signaler(x.texte + " (Lili Rouzier, dossiers Musiques et Bruitages)"); St.dessiner(false); }, function (e) { St.signaler("Import des sons impossible : " + e.message, true); }); }
        if (!l.length) return;
      }
      if (!cibleDepot) { St.signaler("Ouvrez d'abord le dossier d'une cliente.", true); return; }
      page.classList.add("envoi"); St.signaler("Envoi de " + l.length + " fichier" + (l.length > 1 ? "s" : "") + "…");
      Promise.all(l.map(function (f) { return St.televerser(f, cibleDepot, dossier && dossier !== "Sans dossier" ? dossier : (lili ? null : "Déposé par le client")); }))
        .then(function () { St.signaler(l.length > 1 ? l.length + " fichiers déposés" : "Fichier déposé"); St.dessiner(false); })
        .catch(function (e) { page.classList.remove("envoi"); St.signaler("Envoi impossible : " + e.message, true); });
    }
    page.addEventListener("dragover", function (ev) { if (ev.dataTransfer.types.indexOf("Files") >= 0) { ev.preventDefault(); page.classList.add("depot"); } });
    page.addEventListener("dragleave", function (ev) { if (!page.contains(ev.relatedTarget)) page.classList.remove("depot"); });
    page.addEventListener("drop", function (ev) { if (ev.dataTransfer.files.length) { ev.preventDefault(); page.classList.remove("depot"); deposer(ev.dataTransfer.files); } });

    var deposerBtn = el("button", { type: "button", class: "btn-plein", onclick: function () { fichier.click(); } }, [St.icone("deposer"), lili ? "Déposer" : "Déposer des photos"]);
    if (!eForce) page.appendChild(St.entete(null, "Médiathèque", lili ? "Glissez des fichiers n'importe où sur la page." : "Vos photos et vidéos, et celles que prépare Lili. Glissez-en ici ou choisissez-les sur votre téléphone.", [deposerBtn, fichier]));
    else page.appendChild(el("div", { class: "barre-outils" }, [deposerBtn, fichier]));

    // ------------------------------------------------ barre façon Finder : retour, fil d'Ariane, actions
    var e0 = St.espace(eId);
    var chemin = [];
    if (lili && !eForce) chemin.push(["Médiathèque", { client: "", dossier: "", vue: "", q: "" }, ""]);
    if (e0) chemin.push([e0.nom, { dossier: "", vue: "", q: "" }, "Sans dossier", e0.couleur]);
    if (toutVoir && !eId) chemin.push(["Tous les fichiers", { vue: "tout" }]);
    if (dossier) chemin.push([dossier, {}, dossier]);
    var retour = chemin.length > 1 ? chemin[chemin.length - 2][1] : null;
    var fil = el("nav", { class: "fx-chemin", "aria-label": "Emplacement" }, chemin.map(function (c, i) {
      var dernier = i === chemin.length - 1;
      var n = el(dernier ? "span" : "a", { class: "fx-etape" + (dernier ? " ici" : ""), href: dernier ? null : lien(c[1]), "aria-current": dernier ? "page" : null },
        [i === 0 && lili && !eForce ? St.icone("mediatheque") : c[3] ? el("i", { class: "pastille-client", style: { "--c": c[3] } }) : el("span", { class: "fx-mini", html: DOSSIER_SVG }), el("span", { text: c[0] })]);
      if (!dernier && i > 0 && c[2] !== undefined && (D || C) && e0) cible(n, c[2] === "Sans dossier" ? "" : c[2]);
      return dernier ? n : el("span", { class: "fx-etape-l" }, [n, el("span", { class: "fx-sep", "aria-hidden": "true", text: "›" })]);
    }));
    var norm = function (t) { return String(t == null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
    var minuterie = null;
    var recherche = el("label", { class: "fx-recherche" }, [St.icone("recherche"), el("input", { type: "search", value: q.q || "", placeholder: "Rechercher", "aria-label": "Rechercher dans la médiathèque : nom, dossier, mot-clé, légende",
      oninput: function (ev) { var v = ev.target.value; clearTimeout(minuterie); minuterie = setTimeout(function () { q.q = v.trim(); try { history.replaceState(null, "", lien({ q: q.q })); } catch (x) {} montrer(); }, 160); } })]);
    var genres = [["", "Tout"], ["image", "Photos"], ["video", "Vidéos"], ["son", "Sons"], ["document", "Documents"]].filter(function (g) { return !g[0] || (g[0] === "son" ? lili || tousGenres.some(estSon) : tousGenres.some(function (m) { return m.type === g[0] && !estSon(m); })); });
    var plusMenu = D ? el("button", { type: "button", class: "fx-bouton", title: "Plus d'actions", "aria-label": "Plus d'actions", onclick: function (ev) {
      var r0 = ev.currentTarget.getBoundingClientRect();
      menuCtx(r0.left, r0.bottom + 6, [
        ["Nouveau dossier", function () { D.nouveau(eId, function (n, e) { aller({ dossier: n, client: eForce ? "" : (e || eId), vue: "" }); }); }],
        ["Classer par sujet…", function () { D.fenetreProposer(tous, function () { St.dessiner(false); }); }],
        D.peutAnnuler() ? ["Annuler le dernier classement", function () { D.annuler().then(function (n) { St.signaler(n + " fichier" + (n > 1 ? "s remis" : " remis") + " comme avant"); St.dessiner(false); }, function () {}); }] : null,
        dossier && dossier !== "Sans dossier" ? ["Renommer « " + dossier + " »…", function () { D.renommer(dossier, eId, function (n) { aller({ dossier: n }); }); }] : null,
        ["Tout sélectionner", function () { liste.forEach(function (m) { SEL.ids[m.id] = true; }); majSel(); }]
      ]);
    } }, [el("span", { class: "fx-points", text: "•••" })]) : null;
    page.appendChild(el("div", { class: "fx-barre" }, [
      el("div", { class: "fx-gauche" }, [
        retour ? el("a", { class: "fx-bouton", href: lien(retour), title: "Revenir", "aria-label": "Revenir" }, [St.icone("retour")]) : null, fil]),
      el("div", { class: "fx-droite" }, [
        D ? el("button", { type: "button", class: "fx-bouton", title: "Nouveau dossier", "aria-label": "Nouveau dossier", onclick: function () { D.nouveau(eId, function (n, e) { aller({ dossier: n, client: eForce ? "" : (e || eId), vue: "" }); }); } }, [St.icone("dossier"), el("b", { class: "fx-plus", text: "+" })]) : null,
        plusMenu, recherche])]));
    page.appendChild(el("div", { class: "fx-filtres" }, [
      genres.length > 2 ? el("div", { class: "fx-segments", role: "group", "aria-label": "Genre" }, genres.map(function (g) { return el("a", { href: lien({ type: g[0] }), class: genre === g[0] ? "actif" : "", "aria-current": genre === g[0] ? "true" : null, text: g[1] }); })) : el("span"),
      el("label", { class: "fx-tri" }, [el("span", { text: "Trier par" }), el("select", { "aria-label": "Trier les fichiers", onchange: function (ev) { try { localStorage.setItem("studio.tri-medias", ev.target.value); } catch (x) {} aller({ tri: ev.target.value }); } },
        [["recents", "Date d'ajout"], ["anciens", "Plus anciens"], ["nom", "Nom"], ["type", "Type"], ["taille", "Taille"]].map(function (t) { return el("option", { value: t[0], selected: t[0] === tri, text: t[1] }); }))])]));

    // ------------------------------------------------ recherche (tous les dossiers du genre choisi)
    var textes = {}, GENRES = { image: "photo image", video: "video", document: "document fichier" };
    function texte(m) {
      if (textes[m.id] !== undefined) return textes[m.id];
      var e = St.espace(m.espace_id) || {}, d = m.cree_le ? new Date(m.cree_le) : null;
      var pubs = S.pubMedias.filter(function (x) { return x.media_id === m.id; }).map(function (x) { return St.publication(x.publication_id); }).filter(Boolean);
      return (textes[m.id] = norm([m.nom_fichier, m.dossier || "sans dossier", (m.etiquettes || []).join(" "), e.nom, estSon(m) ? "son musique bruitage" : GENRES[m.type],
        d ? d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) : "", (m.mime || "").split("/").pop()].concat(pubs.map(function (p) { return [p.titre, p.legende, p.hashtags].join(" "); })).join(" ")));
    }
    function chercher(mots) { var l = norm(mots).split(/\s+/).filter(Boolean); return !l.length ? null : tous.filter(function (m) { var t = texte(m); return l.every(function (x) { return t.indexOf(x) >= 0; }); }); }

    // ------------------------------------------------ contenu
    var zone = el("div", { class: "fx-zone" }), barreSel = el("div", { class: "fx-sel", role: "toolbar", "aria-label": "Fichiers sélectionnés", hidden: true });
    var cleAff = r.nom + "|" + JSON.stringify(q); var cleLieu = cleAff.replace(/"q":"[^"]*",?/, ""); if (AFF.cle !== cleAff) { if (AFF.lieu !== cleLieu) SEL.ids = {}; AFF.cle = cleAff; AFF.lieu = cleLieu; AFF.montres = 0; }
    var PAQUET = 120;
    function montrer() {
      zone.textContent = "";
      var trouves = chercher(q.q || "");
      if (trouves) {
        zone.appendChild(el("p", { class: "fx-resultats", "aria-live": "polite", text: trouves.length ? trouves.length + " fichier" + (trouves.length > 1 ? "s trouvés" : " trouvé") + " pour « " + q.q + " »" + (eId ? "" : ", toutes clientes") + "." : "Rien ne correspond à « " + q.q + " ». Essayez un autre mot." }));
        liste = trouves; if (trouves.length) zone.appendChild(grilleFichiers(trouves));
        return;
      }
      if (racine && !toutVoir) {
        // Un dossier par cliente, puis les derniers fichiers ajoutés
        zone.appendChild(section("Clientes", el("div", { class: "fx-dossiers" }, St.espacesActifs().map(function (e) {
          var ms = S.medias.filter(function (m) { return m.espace_id === e.id && !m.corbeille_le && (!genre || (genre === "son" ? estSon(m) : m.type === genre && !estSon(m))); });
          var imgs = ms.filter(function (m) { return m.type === "image"; }).slice(0, 3);
          return iconeDossier(e.nom, ms.length, imgs, lien({ client: e.id, dossier: "", vue: "" }), e.couleur);
        }))));
        if (liste.length) zone.appendChild(section("Ajoutés récemment", grilleFichiers(liste, true), el("a", { class: "fx-lien", href: lien({ vue: "tout" }), text: "Tous les fichiers (" + tous.length + ")" })));
        return;
      }
      if (!dossier && noms.length && !(toutVoir && !eId)) {
        if (parAnnee) annees.forEach(function (a) { zone.appendChild(section(a === "Autres" ? "Sans année" : a, el("div", { class: "fx-dossiers" }, noms.filter(function (d) { return anneeDe[d] === a; }).map(dossierDe)))); });
        else zone.appendChild(section("Dossiers", el("div", { class: "fx-dossiers" }, noms.map(dossierDe))));
        if (liste.length) zone.appendChild(section("Fichiers sans dossier", grilleFichiers(liste)));
        return;
      }
      if (liste.length) zone.appendChild(grilleFichiers(liste)); else zone.appendChild(vide());
    }
    function section(titre, contenu, apres) { return el("section", { class: "fx-section" }, [el("div", { class: "fx-section-titre" }, [el("h2", { text: titre }), apres || null]), contenu]); }
    function dossierDe(d) { var i = infos[d]; return iconeDossier(d, i.n, i.imgs, lien({ dossier: d }), null, d); }
    function iconeDossier(nom, n, imgs, href, couleur, d) {
      var a = el("a", { class: "fx-dossier" + (n ? "" : " vide"), href: href, title: nom, draggable: "false" }, [
        el("span", { class: "fx-dos" }, [el("span", { class: "fx-dos-dos", html: DOSSIER_SVG }),
          el("span", { class: "fx-feuilles n" + imgs.length }, imgs.map(function (m) { return St.image(m, { classe: "fx-feuille" }); })),
          el("span", { class: "fx-dos-face", html: DOSSIER_FACE })]),
        el("span", { class: "fx-nom" }, [couleur ? el("i", { class: "pastille-client", style: { "--c": couleur } }) : null, el("span", { text: nom })]),
        el("small", { class: "fx-compte", text: n ? n + " élément" + (n > 1 ? "s" : "") : "Vide" })]);
      if (C && d) cible(a, d);
      if (D && d) {
        cible(a, d);
        a.addEventListener("contextmenu", function (ev) {
          ev.preventDefault(); var ch = choisis();
          menuCtx(ev.clientX, ev.clientY, [["Ouvrir", function () { St.aller(href.slice(1)); }],
            ch.length ? ["Ranger les " + ch.length + " fichiers sélectionnés ici", function () { rangerDans(ch, d); }] : null,
            ["Renommer…", function () { D.renommer(d, eId, function () { St.dessiner(false); }); }],
            !n && infos[d] && infos[d].vide ? ["Retirer ce dossier vide", function () { D.oublier(eId, d).then(function () { St.signaler("Dossier retiré"); St.dessiner(false); }); }] : null]);
        });
      }
      return a;
    }
    // Glisser des fichiers sur un dossier (icône ou étape du fil d'Ariane) = les y ranger
    function cible(n, d) {
      n.setAttribute("data-cible", d);
      n.addEventListener("dragover", function (ev) { if (ev.dataTransfer.types.indexOf("text/x-medias") >= 0) { ev.preventDefault(); n.classList.add("fx-survol"); } });
      n.addEventListener("dragleave", function () { n.classList.remove("fx-survol"); });
      n.addEventListener("drop", function (ev) {
        var ids = (ev.dataTransfer.getData("text/x-medias") || "").split(",").filter(Boolean); n.classList.remove("fx-survol"); if (!ids.length) return;
        ev.preventDefault(); ev.stopPropagation(); rangerDans(ids, d);
      });
      return n;
    }
    function rangerDans(ids, d) {
      St.medDossiers.ranger(ids, d).then(function (k) { SEL.ids = {}; St.signaler(k ? k + " fichier" + (k > 1 ? "s rangés" : " rangé") + (d ? " dans « " + d + " »" : " hors dossier") : "Déjà dans ce dossier"); St.dessiner(false); }, function () {});
    }
    function grilleFichiers(l, court) {
      var g = el("div", { class: "fx-fichiers" }), plus = el("button", { type: "button", class: "btn-texte fx-encore" }), montres = 0;
      var but = court ? l.length : Math.max(PAQUET, AFF.montres);
      function suite(k) {
        l.slice(montres, montres + k).forEach(function (m) { g.appendChild(tuile(m)); });
        montres = Math.min(l.length, montres + k); if (!court) AFF.montres = montres;
        plus.hidden = montres >= l.length; plus.textContent = "Afficher " + Math.min(PAQUET, l.length - montres) + " de plus (" + (l.length - montres) + " restants)";
      }
      plus.addEventListener("click", function () { suite(PAQUET); });
      suite(but);
      return el("div", {}, [g, plus]);
    }
    function vide() { return el("div", { class: "depot-vide", onclick: function () { fichier.click(); } }, [el("span", { class: "fx-mini grand", html: DOSSIER_SVG }), el("p", { text: genre === "son" ? "Aucun son pour l'instant." : "Ce dossier est vide." }), el("small", { text: genre === "son" ? "Glissez ici vos musiques et bruitages (mp3, wav, m4a). Ils restent privés et servent dans le Laboratoire." : D ? "Glissez des fichiers ici depuis l'ordinateur, ou glissez des vignettes de la médiathèque sur ce dossier dans le chemin en haut." : "Glissez vos photos et vidéos, ou touchez pour les choisir." })]); }

    // ------------------------------------------------ fichiers et sélection
    function choisis() { return Object.keys(SEL.ids).filter(function (id) { return SEL.ids[id] && St.media(id); }); }
    function majSel() {
      var ch = choisis(), n = ch.length;
      page.classList.toggle("fx-en-selection", n > 0);
      Array.prototype.forEach.call(page.querySelectorAll(".fx-fichier"), function (t) { var on = !!SEL.ids[t.dataset.id]; t.classList.toggle("choisi", on); t.setAttribute("aria-selected", on ? "true" : "false"); });
      barreSel.hidden = !n; barreSel.textContent = "";
      if (!n) return;
      barreSel.appendChild(el("b", {}, [String(n), el("span", { class: "fx-long", text: " sélectionné" + (n > 1 ? "s" : "") })]));
      var tousPris = liste.every(function (m) { return SEL.ids[m.id]; });
      barreSel.appendChild(el("button", { type: "button", class: "btn-texte" }, tousPris ? ["Aucun"] : ["Tout", el("span", { class: "fx-long", text: " sélectionner (" + liste.length + ")" })]));
      barreSel.lastChild.addEventListener("click", function () { var t = liste.every(function (m) { return SEL.ids[m.id]; }); liste.forEach(function (m) { SEL.ids[m.id] = !t; }); majSel(); });
      barreSel.appendChild(el("button", { type: "button", class: "btn-plein" }, [St.icone("dossier"), "Ranger dans…"])).addEventListener("click", function () { D.fenetreRanger(choisis(), eId, function () { SEL.ids = {}; St.dessiner(false); }); });
      barreSel.appendChild(el("button", { type: "button", class: "btn-icone", "aria-label": "Désélectionner", title: "Désélectionner (Échap)", onclick: function () { SEL.ids = {}; majSel(); } }, [St.icone("fermer")]));
    }
    function basculer(m) { SEL.ids[m.id] = !SEL.ids[m.id]; majSel(); }
    function tuile(m) {
      var e = St.espace(m.espace_id) || {}, utilise = S.pubMedias.filter(function (x) { return x.media_id === m.id; }).length, doc = m.type === "document" && !estSon(m);
      var nom = String(m.nom_fichier || "Fichier");
      var t = el("div", { class: "fx-fichier" + (SEL.ids[m.id] ? " choisi" : ""), "data-id": m.id, role: "button", tabindex: "0", "aria-label": nom, "aria-selected": D ? (SEL.ids[m.id] ? "true" : "false") : null, draggable: "false" }, [
        el("div", { class: "fx-vignette" + (doc ? " doc" : ""), style: { "--c": e.couleur } }, [
          estSon(m) ? el("div", { class: "doc-vignette son-vignette" }, [St.icone("musique"), el("b", { text: m.dossier === "Bruitages" ? "BRUITAGE" : "MUSIQUE" })]) : St.vignette(m, { sansNom: true }),
          m.type === "video" ? el("span", { class: "fx-lecture", "aria-hidden": "true" }, [St.icone("lecture")]) : null,
          m.visibilite === "interne" && lili ? el("span", { class: "fx-prive", title: "Lili seule : la cliente ne le voit pas" }, [St.icone("cadenas")]) : null,
          D ? el("button", { type: "button", class: "fx-coche", "aria-label": "Sélectionner " + nom, onclick: function (ev) { ev.stopPropagation(); basculer(m); } }, [St.icone("valider")]) : null]),
        el("span", { class: "fx-nom-fichier", text: nom }),
        el("small", { class: "fx-detail" }, [!eId ? el("i", { class: "pastille-client", style: { "--c": e.couleur } }) : null, el("span", { text: (!eId ? e.nom : "") || (utilise ? utilise + " publication" + (utilise > 1 ? "s" : "") : m.cree_le ? new Date(m.cree_le).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "") })])]);
      var ouvrir = function () { if (doc && St.apercuFichier) return St.apercuFichier(m, { liste: liste.filter(function (x) { return x.type === "document" && !estSon(x); }) }); ouvrirMedia(m); };
      t.addEventListener("click", function (ev) {
        if (Date.now() - GL.fin < 350) { ev.preventDefault(); return; }
        if (D && (ev.metaKey || ev.ctrlKey || ev.shiftKey || choisis().length)) { ev.preventDefault(); basculer(m); return; }
        ouvrir();
      });
      if (bougeable(m)) { prendre(t, m); t.classList.add("fx-bouge"); }
      t.addEventListener("keydown", function (ev) { if (ev.key === "Enter") ouvrir(); else if (ev.key === " " && D) { ev.preventDefault(); basculer(m); } });
      if (D) {
        t.addEventListener("contextmenu", function (ev) {
          ev.preventDefault();
          var ids = SEL.ids[m.id] ? choisis() : [m.id];
          menuCtx(ev.clientX, ev.clientY, [["Ouvrir", ouvrir], [SEL.ids[m.id] ? "Désélectionner" : "Sélectionner", function () { basculer(m); }],
            ["Ranger " + (ids.length > 1 ? "les " + ids.length + " fichiers" : "ce fichier") + " dans…", function () { D.fenetreRanger(ids, eId, function () { SEL.ids = {}; St.dessiner(false); }); }],
            m.dossier ? ["Sortir du dossier", function () { rangerDans(ids, ""); }] : null]);
        });
      }
      return t;
    }
    // Menu du clic droit (comme sur Mac)
    function menuCtx(x, y, items) {
      var vieux = document.querySelector(".fx-menu"); if (vieux) vieux.remove();
      var m = el("div", { class: "fx-menu", role: "menu" }, items.filter(Boolean).map(function (it) { return el("button", { type: "button", role: "menuitem", text: it[0], onclick: function () { fermer(); it[1](); } }); }));
      document.body.appendChild(m);
      var w = m.offsetWidth, h = m.offsetHeight;
      m.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + "px"; m.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + "px";
      function fermer() { m.remove(); document.removeEventListener("pointerdown", dehors, true); document.removeEventListener("keydown", echap, true); }
      function dehors(ev) { if (!m.contains(ev.target)) fermer(); }
      function echap(ev) { if (ev.key === "Escape") { ev.stopPropagation(); fermer(); } }
      setTimeout(function () { document.addEventListener("pointerdown", dehors, true); document.addEventListener("keydown", echap, true); }, 0);
      var b = m.querySelector("button"); if (b) b.focus();
    }

    // ------------------------------------------------ glisser à la souris, comme dans le Finder du Mac
    // Bouton gardé appuyé sur un fichier : les fichiers suivent la souris (pile + nombre), on les lâche sur un dossier,
    // une étape du chemin ou la barre « Ranger dans » qui apparaît en bas. Sur le vide : rectangle de sélection.
    function defileur() {
      for (var n = page.parentElement; n && n !== document.body; n = n.parentElement) {
        var o = getComputedStyle(n).overflowY; if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight) return n;
      }
      return document.scrollingElement || document.documentElement;
    }
    function bordDefile(sc, y) {
      var h = sc === document.scrollingElement || sc === document.documentElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
      var marge = 60, v = 0;
      if (y < h.top + marge) v = -Math.ceil((h.top + marge - y) / 4); else if (y > h.bottom - marge) v = Math.ceil((y - h.bottom + marge) / 4);
      if (v) sc.scrollTop += Math.max(-24, Math.min(24, v));
      return v;
    }
    function plateau(ids) {
      var p = el("div", { class: "fx-plateau", role: "group", "aria-label": "Ranger dans" }, [el("span", { class: "fx-plateau-titre", text: "Lâcher sur un dossier :" })]);
      var dest = noms.filter(function (d) { return d !== dossier; });
      if (dossier && dossier !== "Sans dossier") dest.unshift("");
      dest.forEach(function (d) {
        var b = el("span", { class: "fx-plateau-dos" + (d ? "" : " hors"), "data-cible": d }, [el("span", { class: "fx-mini", html: DOSSIER_SVG }), el("span", { text: d || "Hors dossier" })]);
        p.appendChild(b);
      });
      if (D) p.appendChild(el("span", { class: "fx-plateau-dos nouveau", "data-nouveau": "1" }, [St.icone("plus"), el("span", { text: "Nouveau dossier…" })]));
      return p;
    }
    function prendre(t, m) {
      if (!e0) return;
      t.addEventListener("dragstart", function (ev) { ev.preventDefault(); });
      t.addEventListener("pointerdown", function (ev) {
        if (ev.pointerType !== "mouse" || ev.button !== 0 || ev.target.closest(".fx-coche")) return;
        var x0 = ev.clientX, y0 = ev.clientY, g = null, ids, fantome, pl, survol = null, sc = defileur(), raf = 0, px = x0, py = y0;
        function viser() {
          fantome.style.transform = "translate(" + (px + 14) + "px," + (py + 10) + "px)";
          fantome.style.display = "none"; pl.style.pointerEvents = "auto";
          var sous = document.elementFromPoint(px, py); fantome.style.display = "";
          var c = sous && sous.closest("[data-cible], [data-nouveau]");
          if (c && c.hasAttribute("data-cible") && c.getAttribute("data-cible") === (dossier === "Sans dossier" ? "" : dossier)) c = null;
          if (c !== survol) { if (survol) survol.classList.remove("fx-survol"); survol = c; if (c) c.classList.add("fx-survol"); }
          fantome.classList.toggle("vise", !!c);
        }
        function boucle() { raf = 0; if (!g) return; if (bordDefile(sc, py)) { viser(); raf = requestAnimationFrame(boucle); } }
        function bouge(e) {
          px = e.clientX; py = e.clientY;
          if (!g) {
            if (Math.abs(px - x0) + Math.abs(py - y0) < 6) return;
            g = true; GL.actif = true;
            if (!D) ids = [m.id];
            else { if (!SEL.ids[m.id]) { if (!(e.metaKey || e.ctrlKey || e.shiftKey)) SEL.ids = {}; SEL.ids[m.id] = true; majSel(); } ids = choisis(); }
            var vues = ids.slice(0, 3).map(function (id) { var n = page.querySelector('.fx-fichier[data-id="' + id + '"] .fx-vignette'); return n ? n.cloneNode(true) : null; });
            fantome = el("div", { class: "fx-fantome", "aria-hidden": "true" }, vues.map(function (v, i) { var c = el("span", { class: "fx-fantome-carte c" + i }); if (v) { Array.prototype.forEach.call(v.querySelectorAll(".fx-coche, .fx-prive"), function (x) { x.remove(); }); c.appendChild(v); } return c; }).reverse());
            fantome.appendChild(el("b", { class: "fx-fantome-n", text: String(ids.length) }));
            pl = plateau(ids);
            document.body.appendChild(fantome); document.body.appendChild(pl);
            document.documentElement.classList.add("fx-glisse");
          }
          e.preventDefault(); viser();
          if (!raf) raf = requestAnimationFrame(boucle);
        }
        function fin(e) {
          document.removeEventListener("pointermove", bouge, true); document.removeEventListener("pointerup", fin, true); document.removeEventListener("keydown", echap, true);
          if (!g) return;
          GL.fin = Date.now(); GL.actif = false; cancelAnimationFrame(raf);
          document.documentElement.classList.remove("fx-glisse"); fantome.remove(); pl.remove();
          var c = survol; if (c) c.classList.remove("fx-survol"); g = null;
          if (!e || !c) return;
          if (c.hasAttribute("data-nouveau")) D.fenetreRanger(ids, eId, function () { SEL.ids = {}; St.dessiner(false); });
          else rangerDans(ids, c.getAttribute("data-cible"));
        }
        function echap(e) { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); fin(null); } }
        document.addEventListener("pointermove", bouge, true); document.addEventListener("pointerup", fin, true); document.addEventListener("keydown", echap, true);
      });
    }
    // Rectangle de sélection : bouton gardé appuyé sur le vide de la zone
    if (D) zone.addEventListener("pointerdown", function (ev) {
      if (ev.pointerType !== "mouse" || ev.button !== 0 || ev.target.closest(".fx-fichier, .fx-dossier, a, button, input, select, label, .fx-encore")) return;
      var sc = defileur(), s0 = sc.scrollTop, x0 = ev.clientX, y0 = ev.clientY, px = x0, py = y0, cadre = null, avant = Object.assign({}, SEL.ids), ajout = ev.metaKey || ev.ctrlKey || ev.shiftKey, raf = 0, tuiles = null;
      function tracer() {
        var ya = y0 - (sc.scrollTop - s0), l = Math.min(x0, px), h = Math.min(ya, py), w = Math.abs(px - x0), ht = Math.abs(py - ya);
        cadre.style.left = l + "px"; cadre.style.top = h + "px"; cadre.style.width = w + "px"; cadre.style.height = ht + "px";
        var nv = ajout ? Object.assign({}, avant) : {};
        tuiles.forEach(function (t) { var b = t.getBoundingClientRect(); if (b.right > l && b.left < l + w && b.bottom > h && b.top < h + ht) nv[t.dataset.id] = ajout ? !avant[t.dataset.id] : true; });
        SEL.ids = nv; majSel();
      }
      function boucle() { raf = 0; if (!cadre) return; if (bordDefile(sc, py)) { tracer(); raf = requestAnimationFrame(boucle); } }
      function bouge(e) {
        px = e.clientX; py = e.clientY;
        if (!cadre) { if (Math.abs(px - x0) + Math.abs(py - y0) < 5) return; cadre = el("div", { class: "fx-lasso", "aria-hidden": "true" }); document.body.appendChild(cadre); document.documentElement.classList.add("fx-glisse"); tuiles = Array.prototype.slice.call(page.querySelectorAll(".fx-fichier")); }
        e.preventDefault(); tracer(); if (!raf) raf = requestAnimationFrame(boucle);
      }
      function fin() {
        document.removeEventListener("pointermove", bouge, true); document.removeEventListener("pointerup", fin, true);
        if (cadre) { cadre.remove(); cadre = null; cancelAnimationFrame(raf); document.documentElement.classList.remove("fx-glisse"); GL.fin = Date.now(); }
        else if (!ajout && choisis().length) { SEL.ids = {}; majSel(); }
      }
      document.addEventListener("pointermove", bouge, true); document.addEventListener("pointerup", fin, true);
    });
    page.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && choisis().length && !ev.target.closest("dialog")) { ev.stopPropagation(); SEL.ids = {}; majSel(); } });
    page.appendChild(zone); page.appendChild(barreSel); montrer(); majSel();
    return page;
  };
  St.ouvrirMedia = function (m, o) { return ouvrirMedia(m, o); };
  // Vidéo de la fiche : un vrai lecteur (lecture, pause, son, plein écran), pas la vignette muette de la grille
  function lecteurVideo(n) {
    if (!n || n.tagName !== "VIDEO") return n;
    n.removeAttribute("muted"); n.removeAttribute("loop"); n.muted = false; n.loop = false; n.controls = true;
    n.setAttribute("controls", ""); n.setAttribute("preload", "metadata");
    n.addEventListener("error", function () { if (n.parentNode) n.parentNode.appendChild(el("p", { class: "aide", text: "Ce navigateur ne sait pas lire cette vidéo (format de l'iPhone par exemple). Ouvrez-la dans Safari ou téléchargez-la." })); }, { once: true });
    return n;
  }
  function ouvrirMedia(m, o) {
    o = o || {};
    var lili = St.estLili(), e = St.espace(m.espace_id) || {}, auteur = St.personne(m.depose_par) || {};
    var dossier = el("input", { type: "text", value: m.dossier || "", placeholder: "Dossier", "aria-label": "Dossier", list: "liste-dossiers" });
    var etiquettes = el("input", { type: "text", value: (m.etiquettes || []).join(", "), placeholder: "Étiquettes, séparées par des virgules", "aria-label": "Étiquettes" });
    var peutModifier = lili || m.depose_par === S.moi.id;
    var pubs = S.pubMedias.filter(function (x) { return x.media_id === m.id; }).map(function (x) { return St.publication(x.publication_id); }).filter(Boolean);
    // Ce qui parle à tout le monde : le vrai nom du fichier (pas un identifiant), qui l'a déposé si on le sait, et quand
    var nomLisible = m.nom_fichier && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(m.nom_fichier) && !/^[0-9a-f]{20,}\./i.test(m.nom_fichier) ? m.nom_fichier : "";
    var datePub = pubs.map(function (p) { return p.date_prevue; }).filter(Boolean).sort().pop();
    var quand = m.notion_id && datePub ? "publication du " + St.fmt(datePub, { day: "numeric", month: "long", year: "numeric" }) : "ajouté " + St.ilya(m.cree_le);
    var infos = [nomLisible, auteur.nom ? "déposé par " + auteur.nom : null, quand, lili ? e.nom : null].filter(Boolean).join(" · ");
    var son = (m.mime || "").indexOf("audio/") === 0, lecteur = son ? el("audio", { controls: true, preload: "none", style: { width: "100%" } }) : null;
    if (son) (St.X.demo ? Promise.resolve(m.url || S.urls[m.chemin]) : St.fichierBlob ? St.fichierBlob(m).then(function (b) { return URL.createObjectURL(b); }) : Promise.reject()).then(function (u) { if (u) lecteur.src = u; }, function () {});
    var doc = m.type === "document" && !son, zone = doc && !o.sansApercu && St.apercuZone ? St.apercuZone(m) : null;
    var corps = [son ? el("div", { class: "pile-serree" }, [el("b", { text: m.nom_fichier || "Son" }), lecteur]) : zone ? el("div", { class: "media-grand media-apercu" }, [zone]) : el("div", { class: "media-grand" }, [lecteurVideo(St.vignette(m, { apercu: false }))]), el("p", { class: "aside", text: infos })];
    var liens = [doc ? el("button", { type: "button", class: "btn-texte", onclick: function () { var d = document.querySelector("dialog[open]"); if (d) d.close(); St.ouvrirFichier(m, { details: false }); } }, [St.icone("agrandir"), "Voir en grand"]) : null,
      doc && St.telechargerFichier ? el("button", { type: "button", class: "btn-texte", onclick: function () { St.telechargerFichier(m); } }, [St.icone("telecharger"), "Télécharger"]) : null,
      lili && St.envoyerParMail ? el("button", { type: "button", class: "btn-texte", onclick: function () { var d = document.querySelector("dialog[open]"); if (d) d.close(); St.envoyerParMail(m); } }, [St.icone("mail"), "Envoyer par mail"]) : null].filter(Boolean);
    if (liens.length) corps.push(el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, liens));
    if (peutModifier) corps.push(el("div", { class: "pile-serree" }, [dossier, etiquettes, St.medDossiers ? St.medDossiers.liste("liste-dossiers", m.espace_id) : null]));
    if (pubs.length) corps.push(el("p", { class: "aside" }, ["Utilisé dans : "].concat(pubs.map(function (p, i) { return el("a", { href: "#p/" + p.id, text: (i ? ", " : "") + (p.titre || "Sans titre") }); }))));
    var actions = [{ texte: "Fermer" }];
    if (peutModifier) {
      actions.unshift({ texte: "Corbeille", danger: true, action: function (f) {
        St.maj("medias", m.id, { corbeille_le: new Date().toISOString() }).then(function () { f(); St.signaler("Fichier à la corbeille (30 jours)"); St.dessiner(false); });
      } });
      actions.push({ texte: "Enregistrer", principal: true, action: function (f) {
        St.maj("medias", m.id, { dossier: dossier.value.trim() || null, etiquettes: etiquettes.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean) }).then(function () { f(); St.dessiner(false); });
      } });
    }
    if (lili) actions.splice(1, 0, { texte: m.visibilite === "interne" ? "Partager avec le client" : "Réserver à Lili", action: function (f) {
      St.maj("medias", m.id, { visibilite: m.visibilite === "interne" ? "partage" : "interne" }).then(function () { f(); St.dessiner(false); });
    } });
    var fen = St.fenetre({ titre: (pubs[0] && pubs[0].titre) || nomLisible.replace(/\.[a-z0-9]+$/i, "") || m.dossier || "Fichier", sous: m.dossier ? "Dossier " + m.dossier : null, classe: "large media-fenetre", corps: corps, actions: actions });
    if (zone) fen.addEventListener("close", function () { zone.liberer(); });
  }
})(window.Studio);

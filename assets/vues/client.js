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
  // Sélection de plusieurs fichiers pour les ranger d'un coup (gardée d'un affichage à l'autre de la page)
  var SEL = { actif: false, ids: {} };
  V.mediatheque = function (r, eForce) {
    var q = r.query || {}, lili = St.estLili();
    var eId = eForce ? eForce.id : !lili ? (St.espacesClient()[0] || {}).id : q.client || "";
    // Tri (gardé sur cet appareil) et genre : photos, vidéos, documents
    var triGarde = ""; try { triGarde = localStorage.getItem("studio.tri-medias") || ""; } catch (x) {}
    var tri = q.tri || triGarde || "recents", genre = q.type || "";
    var tousGenres = St.trierFichiers(S.medias.filter(function (m) { return !m.corbeille_le && (!eId || m.espace_id === eId) && (lili || m.visibilite === "partage"); }), tri);
    var estSon = function (m) { return (m.mime || "").indexOf("audio/") === 0; };
    var tous = tousGenres.filter(function (m) { return !genre || (genre === "son" ? estSon(m) : m.type === genre && !estSon(m)); });
    var D = lili && St.medDossiers;
    var dossiers = Array.from(new Set(tous.map(function (m) { return m.dossier || "Sans dossier"; }).concat(D && genre !== "son" ? D.vides(eId) : []))).sort(function (a, b) { return a.localeCompare(b, "fr"); });
    var dossier = q.dossier || "";
    // Années (05/12/2026, demande d'Antonin après l'import d'un Drive de 184 dossiers) : l'année d'un dossier vient de
    // son nom (« Été 2024 ») ou, à défaut, des dates dans les noms de ses fichiers (IMG_20240712…) ; sinon « Autres ».
    // Beaucoup de dossiers : on choisit d'abord l'année, puis le dossier.
    var anneeDe = {};
    dossiers.forEach(function (d) {
      var x = d.match(/(?:^|\D)((?:19|20)\d\d)(?!\d)/);
      if (x) { anneeDe[d] = x[1]; return; }
      var compte = {};
      tous.forEach(function (m) { if ((m.dossier || "Sans dossier") !== d) return; var y = String(m.nom_fichier || "").match(/((?:19|20)\d\d)[-_.]?[01]\d[-_.]?[0-3]\d/); if (y) compte[y[1]] = (compte[y[1]] || 0) + 1; });
      var meilleure = Object.keys(compte).sort(function (a, b) { return compte[b] - compte[a]; })[0];
      anneeDe[d] = meilleure || "Autres";
    });
    var annees = Array.from(new Set(dossiers.map(function (d) { return anneeDe[d]; }))).sort(function (a, b) { return a === "Autres" ? 1 : b === "Autres" ? -1 : b.localeCompare(a); });
    var parAnnee = dossiers.length > 12 && annees.length > 1;
    var annee = parAnnee ? (q.annee || (dossier ? anneeDe[dossier] || "" : "")) : "";
    var liste = tous.filter(function (m) { var d = m.dossier || "Sans dossier"; return (!dossier || d === dossier) && (!annee || anneeDe[d] === annee); });
    var base = eForce ? "#" + eForce.slug + "/mediatheque" : "#mediatheque";
    var lien = function (o) {
      var x = Object.assign({ dossier: dossier, annee: annee, client: eForce ? "" : eId, tri: q.tri || "", type: genre, q: q.q || "" }, o), s = [];
      if (x.annee && !x.dossier) s.push("annee=" + encodeURIComponent(x.annee));
      if (x.dossier) s.push("dossier=" + encodeURIComponent(x.dossier)); if (x.client && lili && !eForce) s.push("client=" + x.client);
      if (x.type) s.push("type=" + x.type); if (x.tri) s.push("tri=" + x.tri); if (x.q) s.push("q=" + encodeURIComponent(x.q));
      return base + (s.length ? "?" + s.join("&") : "");
    };

    var page = el("div", { class: "vue-mediatheque" });
    var fichier = el("input", { type: "file", accept: lili ? null : "image/*,video/*", multiple: true, hidden: true, onchange: function (ev) { deposer(ev.target.files); } });
    var cibleDepot = eId || (lili ? null : (St.espacesClient()[0] || {}).id);
    function deposer(fichiers) {
      var l = Array.prototype.slice.call(fichiers || []); if (!l.length) return;
      // Les sons que Lili dépose vont dans sa bibliothèque privée (espace Lili Rouzier, dossiers Musiques et Bruitages) : le Laboratoire et son agent les proposent pour toutes les clientes
      var sons = lili && St.laboMusique ? l.filter(function (f) { return /^audio\//.test(f.type) || /\.(mp3|m4a|wav|aac|ogg)$/i.test(f.name); }) : [];
      if (sons.length) {
        l = l.filter(function (f) { return sons.indexOf(f) < 0; });
        if (St.X.demo) St.signaler("Démonstration : les sons ne sont pas enregistrés.");
        else { St.signaler("Import de " + sons.length + (sons.length > 1 ? " sons…" : " son…")); St.laboMusique.importer(sons, cibleDepot).then(function (x) { St.signaler(x.texte + " (Lili Rouzier, dossiers Musiques et Bruitages)"); St.dessiner(false); }, function (e) { St.signaler("Import des sons impossible : " + e.message, true); }); }
        if (!l.length) return;
      }
      if (!cibleDepot) { St.signaler("Choisissez d'abord un client.", true); return; }
      page.classList.add("envoi"); St.signaler("Envoi de " + l.length + " fichier" + (l.length > 1 ? "s" : "") + "…");
      Promise.all(l.map(function (f) { return St.televerser(f, cibleDepot, dossier && dossier !== "Sans dossier" ? dossier : (lili ? null : "Déposé par le client")); }))
        .then(function () { St.signaler(l.length > 1 ? l.length + " fichiers déposés" : "Fichier déposé"); St.dessiner(false); })
        .catch(function (e) { page.classList.remove("envoi"); St.signaler("Envoi impossible : " + e.message, true); });
    }
    page.addEventListener("dragover", function (ev) { if (ev.dataTransfer.types.indexOf("Files") >= 0) { ev.preventDefault(); page.classList.add("depot"); } });
    page.addEventListener("dragleave", function (ev) { if (!page.contains(ev.relatedTarget)) page.classList.remove("depot"); });
    page.addEventListener("drop", function (ev) { if (ev.dataTransfer.files.length) { ev.preventDefault(); page.classList.remove("depot"); deposer(ev.dataTransfer.files); } });

    var actions = [lili && !eForce ? el("select", { class: "choix-client", "aria-label": "Client", onchange: function (ev) { St.aller(lien({ client: ev.target.value, dossier: "" }).slice(1)); } },
      [el("option", { value: "", text: "Tous les clients" })].concat(St.espacesActifs().map(function (e) { return el("option", { value: e.id, selected: e.id === eId, text: e.nom }); }))) : null,
      el("button", { type: "button", class: "btn-plein", onclick: function () { fichier.click(); } }, [St.icone("deposer"), lili ? "Déposer" : "Déposer des photos"]), fichier];
    if (!eForce) page.appendChild(St.entete(null, "Médiathèque", lili ? "Glissez des fichiers n'importe où sur la page." : "Vos photos et vidéos, et celles que prépare Lili. Glissez-en ici ou choisissez-les sur votre téléphone.", actions));
    else page.appendChild(el("div", { class: "barre-outils" }, actions));
    // Une médiathèque par client : dans la vue « Tous les clients », une carte par client (photos récentes, nombre)
    if (lili && !eId && !eForce) {
      var cartes = St.espacesActifs().map(function (e) {
        var ms = S.medias.filter(function (m) { return m.espace_id === e.id && !m.corbeille_le; });
        var imgs = ms.filter(function (m) { return m.type === "image"; }).sort(function (a, b) { return String(b.cree_le).localeCompare(String(a.cree_le)); }).slice(0, 3);
        return el("a", { class: "med-client", href: "#" + e.slug + "/mediatheque", style: { "--c": e.couleur } }, [
          el("span", { class: "med-client-mos n" + imgs.length }, imgs.length ? imgs.map(function (m) { return St.image(m); }) : [St.icone("mediatheque")]),
          el("span", { class: "med-client-nom" }, [el("i", { class: "pastille-client" }), el("b", { text: e.nom })]),
          el("small", { text: ms.length ? ms.length + " fichier" + (ms.length > 1 ? "s" : "") : "Vide" })]);
      });
      page.appendChild(el("section", { class: "med-clients-bloc" }, [el("h2", { class: "med-titre", text: "Par client" }), el("div", { class: "med-clients" }, cartes)]));
      page.appendChild(el("h2", { class: "med-titre", text: "Tous les fichiers" }));
    }
    // Recherche par mots-clés (09/12/2026, demande d'Antonin) : nom du fichier, dossier, étiquettes, cliente, genre, mois
    // et année d'ajout, titre et légende des publications où le fichier sert. Tous les mots sont requis, sans accents ;
    // elle porte sur tous les dossiers du genre choisi. La grille se refait sur place (le champ garde la main).
    var norm = function (t) { return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
    var GENRES = { image: "photo image", video: "video", document: "document fichier" }, textes = {};
    function texte(m) {
      if (textes[m.id] !== undefined) return textes[m.id];
      var e = St.espace(m.espace_id) || {}, d = m.cree_le ? new Date(m.cree_le) : null;
      var pubs = S.pubMedias.filter(function (x) { return x.media_id === m.id; }).map(function (x) { return St.publication(x.publication_id); }).filter(Boolean);
      return (textes[m.id] = norm([m.nom_fichier, m.dossier || "sans dossier", (m.etiquettes || []).join(" "), e.nom, estSon(m) ? "son musique bruitage" : GENRES[m.type],
        d ? d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) : "", (m.mime || "").split("/").pop()]
        .concat(pubs.map(function (p) { return [p.titre, p.legende, p.hashtags].join(" "); })).join(" ")));
    }
    function chercher(mots) {
      var l = norm(mots).split(/\s+/).filter(Boolean);
      return !l.length ? null : tous.filter(function (m) { var t = texte(m); return l.every(function (x) { return t.indexOf(x) >= 0; }); });
    }
    var minuterie = null;
    var champ = el("label", { class: "med-recherche" }, [St.icone("recherche"), el("input", { type: "search", value: q.q || "", placeholder: "Rechercher : nom, dossier, mot-clé, légende…", "aria-label": "Rechercher dans la médiathèque",
      oninput: function (ev) {
        var v = ev.target.value; clearTimeout(minuterie);
        minuterie = setTimeout(function () { q.q = v.trim(); try { history.replaceState(null, "", lien({ q: q.q })); } catch (x) {} montrer(); }, 160);
      } })]);
    // Genre et tri
    var genres = [["", "Tout"], ["image", "Photos"], ["video", "Vidéos"], ["son", "Sons"], ["document", "Documents"]].filter(function (g) { return !g[0] || (g[0] === "son" ? lili || tousGenres.some(estSon) : tousGenres.some(function (m) { return m.type === g[0] && !estSon(m); })); });
    page.appendChild(el("div", { class: "med-outils" }, [
      genres.length > 2 ? el("nav", { class: "vues", "aria-label": "Genre" }, genres.map(function (g) { return el("a", { href: lien({ type: g[0], dossier: "" }), class: genre === g[0] ? "actif" : "", "aria-current": genre === g[0] ? "true" : null, text: g[1] }); })) : el("span"),
      champ,
      el("label", { class: "tri" }, [el("span", { text: "Trier" }), el("select", { "aria-label": "Trier les fichiers", onchange: function (ev) { try { localStorage.setItem("studio.tri-medias", ev.target.value); } catch (x) {} St.aller(lien({ tri: ev.target.value }).slice(1)); } },
        [["recents", "Plus récents"], ["anciens", "Plus anciens"], ["nom", "Nom (A à Z)"], ["type", "Type"], ["taille", "Plus lourds"]].map(function (t) { return el("option", { value: t[0], selected: t[0] === tri, text: t[1] }); }))])]));
    var nb = function (f) { return String(tous.filter(f).length); };
    if (parAnnee) {
      page.appendChild(el("nav", { class: "puces-filtre med-annees", "aria-label": "Années" }, [el("a", { href: lien({ dossier: "", annee: "" }), class: "puce" + (!annee ? " active" : "") }, ["Tout", el("span", { text: String(tous.length) })])]
        .concat(annees.map(function (a) { return el("a", { href: lien({ dossier: "", annee: a }), class: "puce" + (a === annee ? " active" : "") }, [a, el("span", { text: nb(function (m) { return anneeDe[m.dossier || "Sans dossier"] === a; }) })]); }))));
    }
    // Dossiers (09/12/2026, demande d'Antonin) : créer, ranger plusieurs fichiers, classer par sujet, renommer
    if (D) {
      var vers = function (n, e) { St.aller(lien({ dossier: n, annee: "", client: eForce ? "" : (e || eId) }).slice(1)); };
      page.appendChild(el("div", { class: "dos-outils" }, [
        el("button", { type: "button", class: "btn-texte", onclick: function () { D.nouveau(eId, vers); } }, [St.icone("dossier"), "Nouveau dossier"]),
        el("button", { type: "button", class: "btn-texte" + (SEL.actif ? " actif" : ""), "aria-pressed": SEL.actif ? "true" : "false", onclick: function () { SEL.actif = !SEL.actif; SEL.ids = {}; St.dessiner(false); } }, [St.icone("valider"), SEL.actif ? "Sélection en cours" : "Sélectionner"]),
        el("button", { type: "button", class: "btn-texte", title: "Propose des dossiers (Noël, jeu concours, salon du mariage…) d'après les noms, mots-clés et publications ; rien ne bouge avant votre accord", onclick: function () { D.fenetreProposer(tous, function () { St.dessiner(false); }); } }, [St.icone("etincelle"), "Classer par sujet"]),
        dossier && dossier !== "Sans dossier" ? el("button", { type: "button", class: "btn-texte", onclick: function () { D.renommer(dossier, eId, function (n) { vers(n); }); } }, [St.icone("crayon"), "Renommer « " + dossier + " »"]) : null,
        dossier && dossier !== "Sans dossier" && !liste.length && D.vides(eId).indexOf(dossier) >= 0 ? el("button", { type: "button", class: "btn-texte", onclick: function () { D.oublier(eId, dossier).then(function () { St.signaler("Dossier vide retiré"); vers(""); }); } }, [St.icone("corbeille"), "Retirer ce dossier vide"]) : null,
        D.peutAnnuler() ? el("button", { type: "button", class: "btn-texte", onclick: function () { D.annuler().then(function (n) { St.signaler(n + " fichier" + (n > 1 ? "s remis" : " remis") + " dans leur dossier d'avant"); St.dessiner(false); }, function () {}); } }, [St.icone("retour"), "Annuler le classement"]) : null
      ]));
    }
    var visibles = parAnnee ? (annee ? dossiers.filter(function (d) { return anneeDe[d] === annee; }) : []) : dossiers;
    if (visibles.length) page.appendChild(el("nav", { class: "puces-filtre" + (parAnnee ? " med-dossiers" : ""), "aria-label": "Dossiers" }, [el("a", { href: lien({ dossier: "" }), class: "puce" + (!dossier ? " active" : "") }, [parAnnee ? "Tout " + annee : "Tout", el("span", { text: String(parAnnee ? nb(function (m) { return anneeDe[m.dossier || "Sans dossier"] === annee; }) : tous.length) })])]
      .concat(visibles.map(function (d) { return cible(el("a", { href: lien({ dossier: d }), class: "puce" + (d === dossier ? " active" : "") }, [d, el("span", { text: nb(function (m) { return (m.dossier || "Sans dossier") === d; }) })]), d); }))));
    // Glisser des fichiers de la grille sur la puce d'un dossier = les y ranger
    function cible(a, d) {
      if (!D) return a;
      a.addEventListener("dragover", function (ev) { if (ev.dataTransfer.types.indexOf("text/x-medias") >= 0) { ev.preventDefault(); a.classList.add("dos-survol"); } });
      a.addEventListener("dragleave", function () { a.classList.remove("dos-survol"); });
      a.addEventListener("drop", function (ev) {
        var ids = (ev.dataTransfer.getData("text/x-medias") || "").split(",").filter(Boolean); a.classList.remove("dos-survol"); if (!ids.length) return;
        ev.preventDefault(); ev.stopPropagation();
        D.ranger(ids, d === "Sans dossier" ? "" : d).then(function (n) { SEL.ids = {}; St.signaler(n ? n + " fichier" + (n > 1 ? "s rangés" : " rangé") + " dans « " + d + " »" : "Déjà dans ce dossier"); St.dessiner(false); }, function () {});
      });
      return a;
    }
    // Grille par paquets de 120 : des milliers de vignettes d'un coup rendaient la page lourde
    var PAQUET = 120, montres = 0, grille = el("div", { class: "grille-medias" }), plus = el("button", { type: "button", class: "btn-texte med-plus", onclick: function () { suite(); } });
    var parDossier = liste, resume = el("p", { class: "med-resultats", "aria-live": "polite" }), zone = el("div", { class: "med-zone" });
    function suite() {
      liste.slice(montres, montres + PAQUET).forEach(function (m) { grille.appendChild(tuile(m)); });
      montres = Math.min(liste.length, montres + PAQUET);
      plus.hidden = montres >= liste.length;
      plus.textContent = "Afficher " + Math.min(PAQUET, liste.length - montres) + " de plus (" + (liste.length - montres) + " restants)";
    }
    function montrer() {
      var trouves = chercher(q.q || "");
      liste = trouves || parDossier; montres = 0; grille.textContent = ""; zone.textContent = "";
      page.classList.toggle("med-cherche", !!trouves);
      resume.hidden = !trouves;
      if (trouves) resume.textContent = trouves.length ? trouves.length + " fichier" + (trouves.length > 1 ? "s trouvés" : " trouvé") + " pour « " + q.q + " », dans tous les dossiers" + (genre ? "" : " et tous les genres") + "."
        : "Rien ne correspond à « " + q.q + " ». Essayez un autre mot, ou moins de mots.";
      if (liste.length) { zone.appendChild(grille); zone.appendChild(plus); suite(); }
      else if (!trouves) zone.appendChild(vide());
    }
    page.appendChild(resume); page.appendChild(zone); montrer();
    if (D && SEL.actif) page.appendChild(barreSel());
    return page;
    function choisis() { return Object.keys(SEL.ids).filter(function (id) { return SEL.ids[id] && St.media(id); }); }
    function barreSel() {
      var n = choisis().length, b = el("div", { class: "dos-barre", role: "toolbar", "aria-label": "Fichiers sélectionnés" }, [
        el("b", { class: "dos-compte", text: n ? n + " sélectionné" + (n > 1 ? "s" : "") : "Touchez les fichiers à ranger" }),
        el("button", { type: "button", class: "btn-texte", onclick: function () { var tousCoches = liste.every(function (m) { return SEL.ids[m.id]; }); liste.forEach(function (m) { SEL.ids[m.id] = !tousCoches; }); St.dessiner(false); } }, [liste.length && liste.every(function (m) { return SEL.ids[m.id]; }) ? "Tout désélectionner" : "Tout sélectionner (" + liste.length + ")"]),
        el("button", { type: "button", class: "btn-plein", disabled: !n, onclick: function () { D.fenetreRanger(choisis(), eId, function () { SEL.ids = {}; SEL.actif = false; St.dessiner(false); }); } }, [St.icone("dossier"), "Ranger dans…"]),
        el("button", { type: "button", class: "btn-icone", "aria-label": "Terminer la sélection", title: "Terminer la sélection", onclick: function () { SEL.actif = false; SEL.ids = {}; St.dessiner(false); } }, [St.icone("fermer")])]);
      return b;
    }
    function vide() { return el("div", { class: "depot-vide", onclick: function () { fichier.click(); } }, [St.icone("deposer"), el("p", { text: genre === "son" ? "Aucun son pour l'instant." : "Aucun fichier ici pour l'instant." }), el("small", { text: genre === "son" ? "Glissez ici vos musiques et bruitages (mp3, wav, m4a), plusieurs à la fois. Ils restent privés et servent dans le Laboratoire." : "Glissez vos photos et vidéos, ou touchez pour les choisir." })]); }
    function tuile(m) {
      var e = St.espace(m.espace_id) || {}, utilise = S.pubMedias.filter(function (x) { return x.media_id === m.id; }).length;
      var t = el("button", { type: "button", class: "media-tuile" + (m.type === "document" && !estSon(m) ? " media-tuile-doc" : "") + (D && SEL.actif ? " dos-choix" + (SEL.ids[m.id] ? " choisie" : "") : ""), style: { "--c": e.couleur },
        "aria-pressed": D && SEL.actif ? (SEL.ids[m.id] ? "true" : "false") : null, draggable: D ? "true" : null, onclick: function () {
        if (D && SEL.actif) { SEL.ids[m.id] = !SEL.ids[m.id]; t.classList.toggle("choisie", !!SEL.ids[m.id]); t.setAttribute("aria-pressed", SEL.ids[m.id] ? "true" : "false"); var c = page.querySelector(".dos-barre"); if (c) c.replaceWith(barreSel()); return; }
        // Un document s'ouvre en aperçu (flèches : documents voisins) ; « Détails » y mène à la fiche
        if (m.type === "document" && !estSon(m) && St.apercuFichier) return St.apercuFichier(m, { liste: liste.filter(function (x) { return x.type === "document" && !estSon(x); }) });
        ouvrirMedia(m); } }, [
        estSon(m) ? el("div", { class: "doc-vignette son-vignette" }, [St.icone("musique"), el("b", { text: m.dossier === "Bruitages" ? "BRUITAGE" : "MUSIQUE" }), el("small", { text: m.nom_fichier || "Son" })]) : St.vignette(m), m.type === "video" ? el("span", { class: "media-type", text: "Vidéo" }) : null,
        m.visibilite === "interne" ? el("span", { class: "etiquette-interne", text: "Lili seule" }) : null,
        el("span", { class: "media-legende" }, [!eId ? el("i", { class: "pastille-client", style: { "--c": e.couleur } }) : null, el("span", { text: m.dossier || "Sans dossier" }), utilise ? el("small", { text: " · " + utilise + " publi." }) : null]),
        D && SEL.actif ? el("span", { class: "dos-coche", "aria-hidden": "true" }, [St.icone("valider")]) : null
      ]);
      if (D) t.addEventListener("dragstart", function (ev) {
        var ids = SEL.actif && SEL.ids[m.id] ? choisis() : [m.id];
        ev.dataTransfer.setData("text/x-medias", ids.join(",")); ev.dataTransfer.effectAllowed = "move";
      });
      return t;
    }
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

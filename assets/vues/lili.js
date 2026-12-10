/* Pages de Lili : Aujourd'hui, page d'un client (présentation et rubriques), liste des publications. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;

  // ---------- Aujourd'hui (09/12/2026, demande d'Antonin) : le résumé du matin, les rappels importants, puis la frise
  // des clientes et les trois prochaines semaines. Tout se
  // redessine seul à chaque changement de publication (temps réel) : une story ou un post passé « Publié » s'y voit
  // aussitôt, et une cliente dont tout est en ligne est marquée « Tout est en ligne ».
  var COURT = { "idee": "Idée", "en-creation": "En création", "a-valider": "En création", "modifs-demandees": "En création", "valide": "Prête", "programme": "Programmée", "publie": "En ligne" };

  function etatFrise(p, maintenant) {
    if (p.statut === "publie") return "ok";
    if (new Date(p.date_prevue) < maintenant) return "manque";   // l'heure est passée et rien n'est en ligne
    if (p.statut === "programme") return "prog";
    if (p.statut === "valide") return "prete";
    return "afaire";
  }

  function rappelsImportants(maintenant) {
    var auj = St.debutJour(maintenant), isoAuj = St.iso(maintenant), L = [];
    var jours = function (d) { var j = Math.round((St.debutJour(d) - auj) / 86400000); return j <= 0 ? "Aujourd'hui" : j === 1 ? "Demain" : "Dans " + j + " jours"; };
    (St.echeancesCompta ? St.echeancesCompta(15) : []).forEach(function (x) {
      L.push({ date: x.date, quand: jours(x.date), sous: St.fmt(x.date, { day: "numeric", month: "long" }), titre: x.titre, detail: x.detail + (x.montant != null ? " · environ " + String(Math.round(x.montant)) + " €" : ""), lien: x.lien, proche: (x.date - auj) / 86400000 <= 3 });
    });
    var retard = S.factures.filter(function (f) { return f.statut === "emise" && f.echeance && f.echeance < isoAuj; });
    if (retard.length) L.push({ date: auj, quand: "En retard", sous: "", titre: retard.length + " facture" + (retard.length > 1 ? "s" : "") + " non payée" + (retard.length > 1 ? "s" : ""), detail: "Échéance dépassée : une relance est possible depuis la Comptabilité", lien: "#compta", proche: true });
    var pretes = St.facturesPretes ? St.facturesPretes() : [];
    if (pretes.length) L.push({ date: auj, quand: "À envoyer", sous: "", titre: pretes.length + " facture" + (pretes.length > 1 ? "s" : "") + " prête" + (pretes.length > 1 ? "s" : "") + " à envoyer", detail: "Le mail est prêt dans la Comptabilité : relisez, puis envoyez", lien: "#compta", proche: true });
    var aEnvoyer = S.factures.filter(function (f) { return f.auto_mois && f.statut === "brouillon"; });
    if (aEnvoyer.length) L.push({ date: auj, quand: "À envoyer", sous: "", titre: aEnvoyer.length + " facture" + (aEnvoyer.length > 1 ? "s" : "") + " du mois prête" + (aEnvoyer.length > 1 ? "s" : ""), detail: "À relire, émettre et envoyer", lien: "#compta", proche: true });
    var demain = St.ajouterJours(auj, 2);
    (S.rdv || []).filter(function (r) { return new Date(r.fin || r.debut) >= maintenant && new Date(r.debut) < demain; }).forEach(function (r) {
      var e = r.espace_id && St.espace(r.espace_id);
      L.push({ date: new Date(r.debut), quand: jours(r.debut), sous: St.libelleRdv(r), titre: r.titre, detail: ["Rendez-vous", e && e.nom, r.lieu].filter(Boolean).join(" · "), action: function () { St.editerRdv(r); }, proche: St.memeJour(r.debut, maintenant) });
    });
    L.sort(function (a, b) { return a.date - b.date; });
    return St.bloc("Rappels importants", L.length || null, L.length ? el("ul", { class: "echeances rappels" }, L.map(function (x) {
      var corps = [el("span", { class: "echeance-quand" }, [el("b", { text: x.quand }), x.sous ? el("small", { text: x.sous }) : null]),
        el("span", { class: "echeance-quoi" }, [el("b", { text: x.titre }), el("small", { text: x.detail })])];
      return el("li", { class: x.proche ? "proche" : "" }, [x.lien ? el("a", { href: x.lien }, corps) : el("button", { type: "button", onclick: x.action }, corps)]);
    })) : St.vide("Rien à signaler pour les quinze prochains jours."), { classe: "bloc-rappels" });
  }

  // La frise (09/12/2026, retours d'Antonin : même présentation que la frise des actualités de l'espace des clientes,
  // classes fr-* d'actualites.js ; puis « au mois et pas à la semaine », pour savoir où Lili en est de la
  // programmation de chaque cliente). Un mois, une bande par cliente, de sa première à sa dernière publication du mois.
  // Partie foncée = déjà programmé ou en ligne, jusqu'à la première publication à venir qui ne l'est pas encore ;
  // partie claire = reste à programmer. Pastille rouge = publications dont l'heure est passée sans être en ligne.
  var decalageMois = 0;   // décalage en mois, gardé le temps de la visite
  var ACT = { ok: "act-ok", prog: "act-ok", prete: "act-prep", afaire: "act-pub", manque: "act-manque" };
  function etiquetteEtat(p, et) { return et === "manque" ? "Pas en ligne" : COURT[p.statut] || p.statut; }
  function jourCourt(d) { return St.fmt(d, { day: "numeric", month: "short" }); }
  var calee = function (p) { return p.statut === "programme" || p.statut === "publie"; };

  // « Avancement des publications » (09/12/2026, retour d'Antonin : « la même chose » que la chronologie de son Notion,
  // « en plus beau ») : un jour par colonne, le jour J entouré de rouge et un trait rouge, week-ends grisés ; une
  // étiquette par cliente posée au jour jusqu'où sa programmation va. À gauche du trait = en retard, à droite = d'avance.
  function jusquOu(ps, maintenant) {
    // ps : publications de la cliente, dans l'ordre. Jour du DERNIER contenu programmé (ou en ligne) : demande d'Antonin
    // du 09/12/2026 (« si Aushopping est programmé jusqu'au 10 décembre, l'icône au 10 décembre »).
    var auj = St.debutJour(maintenant), cal = ps.filter(calee), der = cal[cal.length - 1];
    if (!der) return { jour: null, avant: 0 };
    var jour = St.debutJour(new Date(der.date_prevue));
    // Publications pas encore programmées avant cette date (à venir) : un trou à combler
    var avant = ps.filter(function (p) { var d = new Date(p.date_prevue); return !calee(p) && d >= auj && d < St.ajouterJours(jour, 1); }).length;
    return { jour: jour, avant: avant };
  }

  function frise(pubs, maintenant) {
    var debut = new Date(maintenant.getFullYear(), maintenant.getMonth() + decalageMois, 1), fin = new Date(debut.getFullYear(), debut.getMonth() + 1, 1);
    var nbJours = Math.round((fin - debut) / 864e5), auj = St.debutJour(maintenant);
    var colonne = function (d) { return Math.round((St.debutJour(d) - debut) / 864e5); };   // 0 = 1er du mois
    var gauche = function (i) { return ((i + .5) / nbJours * 100) + "%"; };
    var depuis = St.ajouterJours(auj, -60);
    var lignes = St.espacesActifs().map(function (e) {
      var ps = pubs.filter(function (p) { return p.espace_id === e.id && p.date_prevue && new Date(p.date_prevue) >= depuis && !(St.ideeAgent && St.ideeAgent(p)); })
        .sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); });
      if (!ps.length) return null;
      var j = jusquOu(ps, maintenant);
      if (!j.jour) j = { jour: St.ajouterJours(auj, -1), avant: 0, rien: true };
      var ecart = Math.round((j.jour - auj) / 864e5);
      var retard = ps.filter(function (p) { return etatFrise(p, maintenant) === "manque"; }).length;
      return { e: e, j: j, ecart: ecart, retard: retard, ton: ecart < 0 ? "rouge" : ecart < 7 ? "orange" : "vert" };
    }).filter(Boolean).sort(function (a, b) { return a.j.jour - b.j.jour; });

    // Les jours : numéros, initiale du jour, week-ends grisés, jour J entouré
    var jours = [], fonds = [];
    for (var i = 0; i < nbJours; i++) {
      var d = St.ajouterJours(debut, i), we = d.getDay() === 0 || d.getDay() === 6, cJ = St.memeJour(d, auj);
      jours.push(el("span", { class: "av-jour" + (we ? " we" : "") + (cJ ? " auj" : ""), style: "left:" + gauche(i) },
        [el("small", { text: "dlmmjvs"[d.getDay()].toUpperCase() }), el("b", { text: String(d.getDate()) })]));
      if (we) fonds.push(el("i", { class: "av-we", style: "left:" + (i / nbJours * 100) + "%;width:" + (100 / nbJours) + "%" }));
    }
    var cAuj = colonne(auj), aujDedans = cAuj >= 0 && cAuj < nbJours;

    var rangs = lignes.map(function (x) {
      var c = colonne(x.j.jour), dehors = c < 0 ? "avant" : c >= nbJours ? "apres" : "";
      var cc = Math.max(0, Math.min(nbJours - 1, c)), aDroite = cc / nbJours > .66;
      // Étiquettes courtes (09/12/2026, demande d'Antonin) : la phrase entière reste dans l'infobulle.
      var quand = x.j.rien ? "rien de programmé" : x.ecart === 0 ? "programmé jusqu'à aujourd'hui" : "programmé jusqu'au " + jourCourt(x.j.jour);
      if (x.j.avant) quand += " · " + x.j.avant + " à programmer avant";
      var court = x.j.rien ? "rien" : x.ecart === 0 ? "auj." : "→ " + jourCourt(x.j.jour);
      var sous = x.ecart < 0 ? "en retard" : x.ecart === 0 ? "à faire aujourd'hui" : x.ecart + " jour" + (x.ecart > 1 ? "s" : "") + " d'avance";
      var carte = el("span", { class: "av-carte" }, [
        el("span", { class: "av-nom" }, [el("i", { class: "av-pastille" }), el("b", { text: x.e.nom }),
          el("small", { text: (dehors === "avant" ? "‹ " : "") + court + (dehors === "apres" ? " ›" : "") }),
          x.j.avant ? el("span", { class: "av-trous", title: x.j.avant + " à programmer avant", text: "+" + x.j.avant }) : null,
          x.retard ? el("span", { class: "av-retard", title: x.retard + " publication(s) dont l'heure est passée sans être en ligne", text: String(x.retard) }) : null].filter(Boolean)),
        // L'avance s'affiche DANS l'étiquette au survol (09/12/2026 : posée à côté du point, elle était coupée par les bords)
        el("em", { class: "av-ecart", text: sous })]);
      // Clic = espace de la cliente (10/12/2026, demande d'Antonin ; avant : son calendrier du mois)
      return el("a", { href: "#" + x.e.slug,
        class: "av-ligne ton-" + x.ton + (aDroite ? " a-droite" : "") + (dehors ? " dehors" : ""),
        style: "--c:" + St.foncee(x.e.couleur || "#8C8276") + ";--x:" + gauche(cc),
        title: x.e.nom + " : " + quand + " (" + sous + ")" + (x.retard ? ", " + x.retard + " en retard" : "") + ". Ouvrir son espace" },
        [el("i", { class: "av-fil" }), el("i", { class: "av-point" }), carte]);
    });

    var enRetard = lignes.filter(function (x) { return x.ecart < 0; }).length, bientot = lignes.filter(function (x) { return x.ecart >= 0 && x.ecart < 7; }).length;
    var aller = function (n) { decalageMois = n; St.dessiner(false); };
    var nomMois = function (n) { return St.fmt(new Date(debut.getFullYear(), debut.getMonth() + n, 1), { month: "long" }); };
    return el("div", { class: "fr-frise-auj av" }, [
      el("header", {}, [el("h2", { text: "Avancement des publications" }),
        el("small", { text: lignes.length ? (enRetard ? enRetard + " en retard" : "aucune en retard") + (bientot ? " · " + bientot + " à compléter cette semaine" : "") : "" }),
        el("div", { class: "fr-nav" }, [
          el("button", { type: "button", class: "btn-texte petit", onclick: function () { aller(decalageMois - 1); } }, ["‹ " + nomMois(-1)]),
          el("b", { class: "fr-mois-nom", text: St.fmt(debut, { month: "long", year: "numeric" }) }),
          decalageMois ? el("button", { type: "button", class: "btn-texte petit", onclick: function () { aller(0); } }, ["Aujourd'hui"]) : null,
          el("button", { type: "button", class: "btn-texte petit", onclick: function () { aller(decalageMois + 1); } }, [nomMois(1) + " ›"])].filter(Boolean))]),
      el("div", { class: "av-cadre" }, [el("div", { class: "av-piste" }, [
        el("div", { class: "av-jours" }, jours),
        el("div", { class: "av-corps" }, fonds.concat(aujDedans ? [el("i", { class: "av-auj", style: "left:" + gauche(cAuj) })] : [])
          .concat(rangs.length ? rangs : [el("p", { class: "act-rien", text: "Aucune publication prévue." })]))])]),
      el("p", { class: "fr-legende" }, [el("i", { class: "av-l vert" }), "7 jours d'avance ou plus", el("i", { class: "av-l orange" }), "moins de 7 jours", el("i", { class: "av-l rouge" }), "en retard : à programmer"])
    ]);
  }

  // Les trois semaines (cartes de la frise des actualités : fr-col, fr-carte), toutes clientes
  function semaines(pubs, maintenant) {
    var lundi = St.lundi(maintenant), noms = ["Cette semaine", "Semaine prochaine", "Dans deux semaines"];
    return el("div", { class: "fr-colonnes" }, noms.map(function (nom, i) {
      var d = St.ajouterJours(lundi, 7 * i), f = St.ajouterJours(d, 7), MAX = 8;
      var ps = pubs.filter(function (p) { var x = p.date_prevue && new Date(p.date_prevue); return x && x >= d && x < f && !(St.ideeAgent && St.ideeAgent(p)); })
        .sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); });
      return el("section", { class: "fr-col" }, [
        el("header", {}, [el("b", { text: nom }), el("small", { text: d.getDate() + " – " + jourCourt(St.ajouterJours(f, -1)) })])
      ].concat(ps.slice(0, MAX).map(function (p) {
        var e = St.espace(p.espace_id) || {}, ms = St.mediasDe(p.id), et = etatFrise(p, maintenant), fmt = St.FORMATS[p.format] || p.format || "";
        return el("a", { class: "fr-carte" + (new Date(p.date_prevue) < maintenant ? " passee" : ""), href: "#p/" + p.id, style: "--c:" + (e.couleur || "#8C8276"), "data-id": p.id }, [
          ms[0] ? el("span", { class: "fr-vis" }, [St.image(ms[0], { classe: "act-img" })]) : el("span", { class: "fr-vis fr-vide" }, [St.icone("publications")]),
          el("span", { class: "fr-texte" }, [el("b", { text: p.titre || "Sans titre" }),
            el("small", { text: St.fmt(p.date_prevue, { weekday: "short", day: "numeric" }) + " · " + St.hm(p.date_prevue) + " · " + (e.nom || "") }),
            el("span", { class: "fr-puces" }, [fmt ? el("span", { class: "fr-fmt", text: fmt }) : null, el("span", { class: "fr-etat " + ACT[et] }, [el("i"), etiquetteEtat(p, et)])].filter(Boolean))])]);
      })).concat(ps.length > MAX ? [el("a", { class: "btn-texte petit fr-plus", href: "#calendrier?vue=semaine&jour=" + St.iso(d), text: (ps.length - MAX) + " de plus dans le calendrier" })] : [])
        .concat(ps.length ? [] : [el("p", { class: "act-rien", text: "Rien de prévu." })]));
    }));
  }

  V.aujourdhui = function () {
    var archives = S.espaces.filter(function (e) { return e.statut === "archive"; }).map(function (e) { return e.id; });
    var pubs = St.publicationsVisibles().filter(function (p) { return archives.indexOf(p.espace_id) < 0 && !p.corbeille_le; }), maintenant = new Date(), h = maintenant.getHours();
    var prenom = ((S.moi && S.moi.nom) || "").split(" ")[0];
    var duJour = pubs.filter(function (p) { return p.date_prevue && St.memeJour(p.date_prevue, maintenant) && !(St.ideeAgent && St.ideeAgent(p)); });
    var enLigne = duJour.filter(function (p) { return p.statut === "publie"; }).length;
    var phrase = duJour.length ? (enLigne === duJour.length ? "Tout ce qui était prévu aujourd'hui est en ligne." : enLigne + " sur " + duJour.length + " publication" + (duJour.length > 1 ? "s" : "") + " d'aujourd'hui en ligne.") : "Aucune publication prévue aujourd'hui.";
    var page = el("div", { class: "vue-aujourdhui simple" }, [
      St.entete(St.fmt(maintenant, { weekday: "long", day: "numeric", month: "long" }), (h < 5 || h >= 18 ? "Bonsoir" : "Bonjour") + (prenom ? " " + prenom : ""), phrase),
      el("div", { class: "auj-haut" }, [St.blocBriefDuJour ? St.blocBriefDuJour({ enTete: true }) : null, rappelsImportants(maintenant)]),
      el("section", { class: "auj-frise", "aria-label": "Frise des publications par cliente" }, [frise(pubs, maintenant), semaines(pubs, maintenant)])
    ]);
    return page;
  };

  // ---------- Sommaire d'un client : quatre « unes » vivantes (« Le dossier » retiré le 10/12/2026, demande d'Antonin : rubriques par le menu) ----------
  var COULEURS_STATUT = { "idee": "#8A78B5", "en-creation": "#B98A52", "a-valider": "#A9553A", "modifs-demandees": "#C4513F", "valide": "#3F8A66", "programme": "#3F78AE", "publie": "#A8A29A" };
  function sommaire(e, pubs, prochaines) {
    var base = "#" + e.slug + "/";
    var une = function (id, titre, corps, pied) {
      return el("a", { class: "som-une som-" + id, href: base + id }, [
        el("span", { class: "som-sur" }, [el("span", { text: titre }), St.icone("fleche", "som-fleche")]), corps, pied ? el("small", { class: "som-pied", text: pied }) : null]);
    };
    // Calendrier : la prochaine date, en grand
    var p0 = prochaines[0], d0 = p0 && new Date(p0.date_prevue);
    var calendrier = une("calendrier", "Calendrier", p0 ? el("div", { class: "som-date" }, [
      el("b", { text: String(d0.getDate()) }),
      el("span", {}, [el("i", { text: St.fmt(d0, { weekday: "long" }) }), el("em", { text: St.fmt(d0, { month: "long" }) + " · " + St.hm(p0.date_prevue) })])
    ]) : el("div", { class: "som-date vide" }, [el("b", { text: "—" })]), p0 ? (p0.titre || "Sans titre") : "Rien de prévu pour l'instant");
    // Publications : le total et la répartition par statut
    var actives = pubs.filter(function (p) { return !p.corbeille_le; });
    // Anciens statuts de validation (« à valider », « modifs demandées ») comptés « en création » (10/12/2026)
    var plie = function (s) { return s === "a-valider" || s === "modifs-demandees" ? "en-creation" : s; };
    var parts = St.ORDRE_STATUTS.map(function (st) { return [st, actives.filter(function (p) { return plie(p.statut) === st; }).length]; }).filter(function (x) { return x[1]; });
    var enCours = parts.filter(function (x) { return x[0] !== "publie"; });
    var publications = une("publications", "Publications", el("div", { class: "som-pubs" }, [
      el("b", { class: "som-nombre", text: String(actives.length) }),
      el("div", { class: "som-barre", role: "img", "aria-label": parts.map(function (x) { return x[1] + " " + St.STATUTS[x[0]]; }).join(", ") }, parts.map(function (x) { return el("i", { style: { "flex-grow": String(x[1]), background: COULEURS_STATUT[x[0]] } }); })),
      el("ul", { class: "som-legende" }, (enCours.length ? enCours : parts).slice(0, 4).map(function (x) { return el("li", {}, [el("i", { style: { background: COULEURS_STATUT[x[0]] } }), el("b", { text: String(x[1]) }), " " + St.STATUTS[x[0]].toLowerCase()]); }))
    ]));
    // Carte « Planning » (« Ce que voit le client ») retirée le 10/12/2026, demande d'Antonin ; la rubrique reste dans le menu.
    // Médiathèque : les derniers visuels
    var medias = S.medias.filter(function (m) { return m.espace_id === e.id && !m.corbeille_le; });
    var mediatheque = une("mediatheque", "Médiathèque", St.mosaiqueMedias(medias, medias.length ? "Aucun aperçu disponible" : "Aucun fichier"), medias.length + " fichier" + (medias.length > 1 ? "s" : ""));
    return el("nav", { class: "sommaire", "aria-label": "Rubriques de " + e.nom }, [
      el("div", { class: "som-unes trois" }, [calendrier, publications, mediatheque].filter(Boolean))
    ]);
  }

  // Sous-onglets du groupe de la rubrique ouverte (Infos : Brief, Liens utiles, Notes internes, Équipe…)
  function sousOnglets(e, rub) {
    var g = St.groupesClient().filter(function (x) { return x.id === rub.groupe; })[0];
    if (!g || g.rubriques.length < 2) return null;
    return el("nav", { class: "sous-onglets", "aria-label": g.nom }, g.rubriques.map(function (x) {
      return el("a", { href: "#" + e.slug + "/" + x.id, "aria-current": x.id === rub.id ? "page" : null, text: x.nom });
    }));
  }

  // ---------- Page d'un client : présentation (#slug) et rubriques (#slug/calendrier …) ----------
  V.client = function (r, e) {
    if (r.rubrique) {
      var rub = St.rubriquesClient().filter(function (x) { return x.id === r.rubrique; })[0];
      if (!rub) { St.aller(e.slug); return el("div"); }
      var corps = rub.id === "calendrier" ? V.calendrier(r, e) : rub.id === "publications" ? V.publications(r, e) : rub.id === "mediatheque" ? V.mediatheque(r, e) : V["rub_" + rub.id](r, e);
      return el("div", { class: "vue-rubrique", style: { "--c": e.couleur } }, [
        el("header", { class: "entete-rubrique" }, [
          el("a", { class: "retour-client", href: "#" + e.slug, title: "Retour à la présentation (Échap)" }, [St.icone("retour"), St.logoEspace(e, "petit"), el("span", { text: e.nom })]),
          el("nav", { class: "mini-menu", "aria-label": "Rubriques" }, St.groupesClient().map(function (g) {
            return el("a", { href: "#" + e.slug + "/" + g.id, "aria-current": g.id === rub.groupe ? "page" : null }, [St.icone(g.icone), g.nom]);
          }))
        ]),
        sousOnglets(e, rub),
        corps
      ]);
    }
    var pubs = St.publicationsVisibles().filter(function (p) { return p.espace_id === e.id; }), av = St.avance(e.id), pr = St.prive(e.id);
    var debutMois = new Date(); debutMois.setDate(1); debutMois.setHours(0, 0, 0, 0);
    var finMois = new Date(debutMois); finMois.setMonth(finMois.getMonth() + 1);
    var duMois = pubs.filter(function (p) { return p.date_prevue && new Date(p.date_prevue) >= debutMois && new Date(p.date_prevue) < finMois; });
    var couv = St.urlEspace(e, "couverture_path"), membres = S.membres.filter(function (m) { return m.espace_id === e.id; });
    var chiffres = [
      ["Ce mois", duMois.length, "publication" + (duMois.length > 1 ? "s" : "") + " prévues"],
      ["Avance", av.jours == null ? "—" : av.jours + " j", av.jusque ? "jusqu'au " + St.fmt(av.jusque, { day: "numeric", month: "long" }) : "rien de programmé", "a-" + av.niveau]
    ];
    // Plus de validation par les clientes (10/12/2026) : ni « À valider » ni « À reprendre ».
    if (pr.forfait_mensuel_ht) chiffres.push(["Forfait", new Intl.NumberFormat("fr-FR").format(pr.forfait_mensuel_ht) + " €", "HT par mois"]);
    // Les idées proposées par l'IA (agent du calendrier, semaines, Laboratoire) restent dans « Idées de l'IA » :
    // ni dans la prochaine date du sommaire ni dans « À programmer » (10/12/2026, demande d'Antonin).
    var aVenir = pubs.filter(function (p) { return p.date_prevue && new Date(p.date_prevue) >= St.debutJour(new Date()) && !(St.ideeAgent && St.ideeAgent(p)); }).sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); });
    var prochaines = aVenir.slice(0, 4);
    return el("div", { class: "vue-client", style: { "--c": e.couleur } }, [
      el("div", { class: "couverture" }, [couv ? el("img", { src: couv, alt: "" }) : null]),
      el("header", { class: "entete-client" }, [St.logoEspace(e, "grand"), el("div", {}, [el("p", { class: "surtitre", text: [e.metier, (e.reseaux || []).map(function (x) { return (St.RESEAUX[x] || {}).nom; }).join(" · ")].filter(Boolean).join(" · ") }), el("h1", { class: "titre-page", text: e.nom }),
        el("p", { class: "phrase", text: membres.length ? "Avec " + membres.map(function (m) { var p = St.personne(m.personne_id) || {}; return p.nom + (m.fonction ? " (" + m.fonction.toLowerCase() + ")" : ""); }).join(", ") : "Aucun membre invité pour l'instant." }, membres.length ? [] : [" ", el("a", { href: "#" + e.slug + "/equipe", text: "Inviter le client" })])]),
        el("div", { class: "entete-actions" }, [el("button", { type: "button", class: "btn-texte", onclick: function () { St.editerEspace(e); } }, [St.icone("reglages"), "Fiche"]),
          el("button", { type: "button", class: "btn-plein", onclick: function () { St.nouvellePublication(e.id); } }, [St.icone("plus"), "Nouvelle publication"])])]),
      sommaire(e, pubs, prochaines),
      ficheTravail(e, pubs, membres, chiffres)
    ]);
  };

  // Bas de la page d'une cliente (10/12/2026, avis demandé par Antonin pour ne pas doubler la page Calendrier) :
  // à gauche ce qu'il reste à faire cette semaine (et un lien vers son calendrier), à droite ce qui attend une réponse,
  // le brief en bref et le suivi (chiffres du mois, factures en attente). Les idées de l'IA non gardées n'y sont pas.
  // Infos clés d'une cliente (10/12/2026) : comptes, liens utiles, contacts, note interne. Montrées dans la fiche de
  // travail de sa page ET en tête de la page Brief, pour que les deux disent la même chose.
  St.infosCles = function (e, membres) {
    membres = membres || S.membres.filter(function (m) { return m.espace_id === e.id; });
    var base = "#" + e.slug + "/", pr = St.estLili() ? St.prive(e.id) : {}, lignes = [];
    var URLS = { instagram: "https://www.instagram.com/", facebook: "https://www.facebook.com/", tiktok: "https://www.tiktok.com/@", pinterest: "https://www.pinterest.com/" };
    var liens = S.comptes.filter(function (c) { return c.espace_id === e.id && c.identifiant; }).map(function (c) {
      var id = String(c.identifiant).replace(/^@/, ""), url = /^https?:\/\//.test(id) ? id : URLS[c.reseau] ? URLS[c.reseau] + id : null;
      var nom = (St.RESEAUX[c.reseau] || {}).nom || c.reseau;
      return url ? el("a", { href: url, target: "_blank", rel: "noopener", text: nom + " : " + (c.nom_affiche || id) }) : el("span", { text: nom + " : " + (c.nom_affiche || id) });
    });
    if (liens.length) lignes.push(["Comptes", el("dd", { class: "ft-liens" }, liens)]);
    // Liens utiles rangés par Lili (rubrique « Liens utiles », 10/12/2026)
    var utiles = St.liensUtiles ? St.liensUtiles(e.id).map(function (l) { return el("a", { href: l.adresse, target: "_blank", rel: "noopener noreferrer", title: l.note || l.adresse, text: l.titre }); }) : [];
    if (St.estLili()) utiles.push(el("a", { class: "ft-lu-tous", href: base + "liens", text: utiles.length ? "Tous les liens utiles" : "Ajouter des liens utiles" }));
    if (utiles.length) lignes.push(["Liens utiles", el("dd", { class: "ft-liens" }, utiles)]);
    var contacts = membres.map(function (m) { var p = St.personne(m.personne_id) || {}; return [p.nom, m.fonction, p.email].filter(Boolean).join(" · "); }).filter(Boolean);
    if (contacts.length) lignes.push(["Contacts", el("dd", { text: contacts.join("\n") })]);
    if (pr.note_interne) lignes.push(["Note interne", el("dd", { text: pr.note_interne })]);
    if (!lignes.length) return null;
    return el("dl", { class: "ft-brief ft-infos" }, lignes.map(function (x) { return [el("dt", { text: x[0] }), x[1]]; }).reduce(function (a, x) { return a.concat(x); }, []));
  };

  function ficheTravail(e, pubs, membres, chiffres) {
    var base = "#" + e.slug + "/", auj = St.debutJour(new Date()), fin = St.ajouterJours(auj, 7);
    var deLili = function (id) { var p = St.personne(id); return !!p && p.role === "proprietaire"; };
    var carte = function (titre, lien, corps, classe) {
      return el("section", { class: "ft-carte " + (classe || "") }, [el("header", {}, [el("h2", { text: titre }), lien]), corps]);
    };
    // À faire : les 7 prochains jours, ce qui n'est pas prêt
    var aFaire = pubs.filter(function (p) {
      if (!p.date_prevue || p.statut === "programme" || p.statut === "publie" || (St.ideeAgent && St.ideeAgent(p))) return false;
      var d = new Date(p.date_prevue); return d >= auj && d < fin;
    }).sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); });
    var manques = function (p) {
      var m = [];
      if (!St.mediasDe(p.id).length) m.push("sans visuel");
      if (!String(p.legende || "").trim()) m.push("sans légende");
      m.push("pas programmée");
      return m;
    };
    var lignesAFaire = aFaire.length ? el("ul", { class: "ft-liste" }, aFaire.map(function (p) {
      var d = new Date(p.date_prevue);
      return el("li", {}, [el("a", { href: "#p/" + p.id, class: "ft-ligne" }, [
        el("span", { class: "ft-date" }, [el("b", { text: String(d.getDate()) }), el("small", { text: St.fmt(d, { weekday: "short" }) })]),
        el("span", { class: "ft-texte" }, [el("b", { text: p.titre || "Sans titre" }),
          el("small", {}, [St.pastillesReseaux(p.reseaux), " " + [St.FORMATS[p.format] || p.format, St.hm(p.date_prevue)].filter(Boolean).join(" · ")])]),
        el("span", { class: "ft-manques" }, manques(p).map(function (x) { return el("span", { class: "ft-manque", text: x }); }))])]);
    })) : el("p", { class: "vide", text: "Tout est prêt pour les 7 prochains jours." });
    var voirCal = el("a", { class: "btn-plein petit ft-voir-cal", href: "#calendrier?client=" + e.id }, [St.icone("calendrier"), "Voir son calendrier"]);
    var gauche = carte("À faire cette semaine" + (aFaire.length ? " (" + aFaire.length + ")" : ""), voirCal, lignesAFaire, "ft-afaire");

    // À répondre : dernier message de la cliente resté sans réponse, commentaires de la cliente sans réponse de Lili
    var ms = S.messages.filter(function (m) { return m.espace_id === e.id; }).sort(function (a, b) { return String(a.cree_le).localeCompare(String(b.cree_le)); });
    var dernier = ms[ms.length - 1], attente = [];
    if (dernier && !deLili(dernier.auteur_id)) attente.push({ lien: base + "messages", qui: (St.personne(dernier.auteur_id) || {}).nom || "La cliente", texte: dernier.contenu, quand: dernier.cree_le, type: "Message" });
    var idsPubs = {}; pubs.forEach(function (p) { idsPubs[p.id] = p; });
    S.commentaires.filter(function (c) { return idsPubs[c.publication_id] && !c.parent_id && !c.resolu && !deLili(c.auteur_id); }).forEach(function (c) {
      var repondu = S.commentaires.some(function (x) { return x.parent_id === c.id && deLili(x.auteur_id); });
      if (!repondu) attente.push({ lien: "#p/" + c.publication_id, qui: (St.personne(c.auteur_id) || {}).nom || "La cliente", texte: c.contenu, quand: c.cree_le, type: "Commentaire sur « " + (idsPubs[c.publication_id].titre || "Sans titre") + " »" });
    });
    attente.sort(function (a, b) { return String(b.quand).localeCompare(String(a.quand)); });
    var repondre = carte("À répondre" + (attente.length ? " (" + attente.length + ")" : ""), el("a", { class: "btn-texte petit", href: base + "messages" }, [St.icone("commentaire"), "Messages"]),
      attente.length ? el("ul", { class: "ft-liste" }, attente.slice(0, 5).map(function (x) {
        return el("li", {}, [el("a", { href: x.lien, class: "ft-attente" }, [el("small", { text: x.type + " · " + x.qui + " · " + St.ilya(x.quand) }), el("span", { class: "ft-extrait", text: String(x.texte || "").slice(0, 160) })])]);
      })) : el("p", { class: "vide", text: "Rien n'attend de réponse." }));

    // Brief et infos clés : le brief (ton, cible, à éviter, objectifs) puis les infos clés partagées avec la page Brief
    var bf = S.briefs.filter(function (x) { return x.espace_id === e.id; })[0] || {};
    var lignesBrief = [];
    if (bf.ton) lignesBrief.push(["Ton", bf.ton]);
    if (bf.cible) lignesBrief.push(["Cible", bf.cible]);
    if ((bf.mots_non || []).length) lignesBrief.push(["À éviter", bf.mots_non.join(", ")]);
    if (bf.objectifs) lignesBrief.push(["Objectifs", bf.objectifs]);
    var briefVide = !lignesBrief.length && !(bf.piliers || []).length && !(bf.mots_oui || []).length;
    var lignesDl = lignesBrief.map(function (x) { return [el("dt", { text: x[0] }), el("dd", { text: x[1] })]; }).reduce(function (a, x) { return a.concat(x); }, []);
    var brief = carte("Brief et infos clés", el("a", { class: "btn-texte petit", href: base + "brief" }, [St.icone("crayon"), briefVide ? "Remplir le brief" : "Brief complet"]),
      el("div", {}, [
        briefVide ? el("p", { class: "ft-a-remplir" }, ["Brief à remplir : ton, cible, mots à éviter, objectifs. ", el("a", { href: base + "brief", text: "Le remplir" })]) : el("dl", { class: "ft-brief" }, lignesDl),
        St.infosCles(e, membres)
      ]));

    // Suivi : chiffres du mois et factures en attente
    var factures = St.estLili() ? S.factures.filter(function (f) { return f.espace_id === e.id && f.statut === "emise"; }) : [];
    var euros = function (n) { return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(+n || 0); };
    var suivi = carte("Suivi", el("a", { class: "btn-texte petit", href: base + "facturation" }, [St.icone("euro"), "Facturation"]), el("div", {}, [
      el("div", { class: "ft-chiffres" }, chiffres.map(function (c) { return el("div", { class: "chiffre " + (c[3] || "") }, [el("span", { text: c[0] }), el("b", { text: String(c[1]) }), el("small", { text: c[2] })]); })),
      factures.length ? el("ul", { class: "ft-liste ft-factures" }, factures.map(function (f) {
        var retard = f.echeance && new Date(f.echeance + "T23:59:59") < new Date();
        return el("li", {}, [el("a", { href: base + "facturation", class: "ft-facture" + (retard ? " retard" : "") }, [
          el("span", { text: "Facture " + (f.numero || "") + (f.periode ? " · " + f.periode : "") }), el("b", { text: euros(f.total_ttc) }),
          el("small", { text: retard ? "en retard depuis le " + St.fmt(f.echeance, { day: "numeric", month: "short" }) : f.echeance ? "à régler avant le " + St.fmt(f.echeance, { day: "numeric", month: "short" }) : "à encaisser" })])]);
      })) : el("p", { class: "vide", text: "Aucune facture en attente." })]), "ft-suivi");

    return el("div", { class: "ft-grille" }, [gauche, el("div", { class: "ft-cote" }, [repondre, brief, suivi])]);
  }

  // ---------- Publications : toutes, ou celles d'un client ----------
  V.publications = function (r, eForce) {
    var filtre = (r.query && r.query.statut) || "actives", eId = eForce ? eForce.id : (r.query && r.query.client) || "";
    var pubs = St.publicationsVisibles().filter(function (p) { return !eId || p.espace_id === eId; });
    var compte = function (f) { return pubs.filter(f).length; };
    // Une publication non publiée dont le jour est passé (souvent reprise de Notion sans la case « Done ») ne reste pas
    // dans « En cours » ni dans les statuts : elle va dans « Date passée ». Rien n'est effacé ni modifié, rien ne part vers Notion.
    var debut = St.debutJour(new Date());
    var passee = function (p) { return p.statut !== "publie" && !!p.date_prevue && new Date(p.date_prevue) < debut; };
    var groupes = (St.estLili()
      ? [["actives", "En cours", function (p) { return p.statut !== "publie" && !passee(p); }], ["idee", "Idées"], ["en-creation", "En création", function (p) { return ["en-creation", "a-valider", "modifs-demandees"].indexOf(p.statut) >= 0 && !passee(p); }], ["valide", "Prêtes"], ["programme", "Programmées"], ["publie", "Publiées"]]
      : [["actives", "En cours", function (p) { return p.statut !== "publie" && !passee(p); }], ["valide", "Prêtes"], ["programme", "Programmées"], ["publie", "Publiées"], ["idee", "Mes idées"]])
      .map(function (x) { return x[2] ? x : [x[0], x[1], function (p) { return p.statut === x[0] && !passee(p); }]; });
    if (St.estLili() && (filtre === "passees" || compte(passee))) groupes.push(["passees", "Date passée", passee]);
    var g = groupes.filter(function (x) { return x[0] === filtre; })[0] || groupes[0], test = g[2];
    var liste = pubs.filter(test).sort(function (a, b) { return String(a.date_prevue || "9999").localeCompare(String(b.date_prevue || "9999")) * (g[0] === "passees" ? -1 : 1); });
    var base = eForce ? "#" + eForce.slug + "/publications" : "#publications";
    var chips = el("nav", { class: "puces-filtre", "aria-label": "Filtrer par statut" }, groupes.map(function (x) {
      var n = compte(x[2]);
      return el("a", { href: base + "?statut=" + x[0] + (eId && !eForce ? "&client=" + eId : ""), class: "puce" + (x[0] === g[0] ? " active" : ""), "aria-current": x[0] === g[0] ? "true" : null }, [x[1], el("span", { text: String(n) })]);
    }));
    var choixClient = !eForce && St.estLili() ? el("select", { class: "choix-client", "aria-label": "Client", onchange: function (ev) { St.aller("publications?statut=" + g[0] + (ev.target.value ? "&client=" + ev.target.value : "")); } },
      [el("option", { value: "", text: "Tous les clients" })].concat(St.espacesActifs().map(function (e) { return el("option", { value: e.id, selected: e.id === eId, text: e.nom }); }))) : null;
    var actions = [choixClient, St.estLili() ? el("button", { type: "button", class: "btn-plein", onclick: function () { St.nouvellePublication(eId || null); } }, [St.icone("plus"), "Nouvelle"]) : null,
      !St.estLili() ? el("button", { type: "button", class: "btn-texte", onclick: function () { proposerIdee(); } }, [St.icone("plus"), "Proposer une idée"]) : null];
    return el("div", { class: "vue-publications" }, [
      eForce ? null : St.entete(null, "Publications", null, actions),
      eForce ? el("div", { class: "barre-outils" }, actions) : null,
      chips,
      g[0] === "passees" ? el("p", { class: "phrase", text: "Publications dont la date est passée sans être marquées « Publiée », de la plus récente à la plus ancienne. Elles ne sont ni effacées ni modifiées." }) : null,
      liste.length ? el("div", { class: "grille-cartes" }, liste.map(function (p) { return St.cartePublication(p, { sansClient: !!eForce || !St.estLili() }); }))
        : St.vide("Aucune publication ici.")
    ]);
  };
  // Un client propose une idée : publication « idée » à son nom, visible de lui et de Lili
  // 10/12/2026 (demande d'Antonin, comme l'étiquette « Attendu » de Notion) : la cliente rattache sa demande à une
  // actualité, choisit le format, le réseau et le jour souhaité ; la publication porte l'étiquette « attendu ».
  function proposerIdee(o) {
    o = o || {};
    var e = St.espacesClient()[0]; if (!e) return;
    var titre = el("input", { type: "text", placeholder: "Votre idée en une phrase", maxlength: 140 }), detail = el("textarea", { rows: 4, placeholder: "Quelques mots de plus (facultatif)" });
    var auj = St.iso(new Date()).slice(0, 10);
    var ops = S.operations.filter(function (x) { return x.espace_id === e.id && x.visibilite !== "interne" && (x.fin || x.debut || "9999") >= auj || x.id === o.operation_id; })
      .sort(function (a, b) { return String(a.debut || "").localeCompare(String(b.debut || "")); });
    var actualite = el("select", {}, [el("option", { value: "", text: "Aucune actualité" })].concat(ops.map(function (x) { return el("option", { value: x.id, selected: x.id === o.operation_id, text: x.libelle }); })));
    var format = el("select", {}, [["post", "Post"], ["story", "Story"], ["reel", "Reel"], ["carrousel", "Carrousel"]].map(function (x) { return el("option", { value: x[0], text: x[1] }); }));
    var resDispo = (e.reseaux && e.reseaux.length ? e.reseaux : ["instagram"]).filter(function (r) { return St.RESEAUX[r]; });
    var reseau = el("select", {}, resDispo.map(function (r) { return el("option", { value: r, text: St.RESEAUX[r].nom }); }));
    var jour = el("input", { type: "date", min: auj });
    var lignes = el("div", { class: "idee-champs" }, [el("label", { class: "champ" }, ["Actualité", actualite]), el("label", { class: "champ" }, ["Format", format]),
      el("label", { class: "champ" }, ["Réseau", reseau]), el("label", { class: "champ" }, ["Jour souhaité", jour])]);
    // Pièces jointes : photos, vidéos, PDF, documents (10 au plus) ; elles vont dans la médiathèque, dossier « Idées »
    var pieces = [], liste = el("div", { class: "pieces-idee" });
    var fichier = el("input", { type: "file", multiple: true, hidden: true, accept: "image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip", onchange: function () {
      Array.prototype.slice.call(fichier.files || []).forEach(function (f) { if (pieces.length < 10) pieces.push(f); }); fichier.value = ""; peindre();
    } });
    function peindre() {
      liste.textContent = "";
      pieces.forEach(function (f, i) { liste.appendChild(el("span", { class: "puce" }, [St.icone(/^image\//.test(f.type) ? "publications" : "trombone"), f.name + " · " + Math.max(1, Math.round(f.size / 1024)) + " Ko",
        el("button", { type: "button", class: "btn-icone petit", "aria-label": "Retirer " + f.name, onclick: function () { pieces.splice(i, 1); peindre(); } }, [St.icone("fermer")])])); });
      liste.appendChild(el("button", { type: "button", class: "btn-texte", onclick: function () { fichier.click(); } }, [St.icone("trombone"), pieces.length ? "Ajouter un fichier" : "Joindre des photos ou des fichiers"]));
    }
    peindre();
    St.fenetre({ titre: o.operation_id ? "Demander une publication" : "Proposer une idée", sous: "Lili la reçoit tout de suite et vous dira comment la mettre en forme.", corps: [titre, lignes, detail, liste, fichier], actions: [{ texte: "Annuler" }, { texte: "Envoyer l'idée", principal: true, action: function (fermer) {
      if (!titre.value.trim()) { titre.focus(); return; }
      St.signaler(pieces.length ? "Envoi de l'idée et de " + pieces.length + " fichier" + (pieces.length > 1 ? "s" : "") + "…" : "Envoi de l'idée…");
      var h = ((e.heures_defaut || {})[reseau.value] || St.HEURES[reseau.value] || "12:30"), quand = null;
      if (jour.value) { quand = new Date(jour.value + "T12:00:00"); quand.setHours(+h.slice(0, 2), +h.slice(3, 5), 0, 0); }
      St.creer("publications", { espace_id: e.id, titre: titre.value.trim(), legende: detail.value.trim(), statut: "idee", visibilite: "partage", auteur_id: S.moi.id, reseaux: [reseau.value], format: format.value,
        date_prevue: quand ? quand.toISOString() : null, operation_id: actualite.value || null, hashtags: [], mentions: [], etapes: [], etiquettes: ["attendu"] })
        .then(function (p) {
          if (!pieces.length || !p) return;
          return pieces.reduce(function (suite, f, i) {
            return suite.then(function () { return St.televerser(f, e.id, "Idées"); }).then(function (m) { if (m) return St.creer("publication_medias", { publication_id: p.id, media_id: m.id, rang: i }); });
          }, Promise.resolve());
        })
        .then(function () { fermer(); St.signaler("Idée envoyée à Lili"); St.dessiner(false); }, function (x) { St.signaler("Envoi impossible : " + x.message, true); });
    } }] });
  }
  St.proposerIdee = proposerIdee;
})(window.Studio);

/* Pages de Lili : Aujourd'hui, page d'un client (présentation et rubriques), liste des publications. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;

  // ---------- Aujourd'hui (09/12/2026, demande d'Antonin) : le résumé du matin, les rappels importants, puis la frise
  // des deux mois par cliente et les trois prochaines semaines. Tout se
  // redessine seul à chaque changement de publication (temps réel) : une story ou un post passé « Publié » s'y voit
  // aussitôt, et une cliente dont tout est en ligne est marquée « Tout est en ligne ».
  var COURT = { "idee": "Idée", "en-creation": "En création", "a-valider": "À valider", "modifs-demandees": "À reprendre", "valide": "Prête", "programme": "Programmée", "publie": "En ligne" };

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

  // La frise (inspirée de la piste « Frise » du planning des clientes) : deux mois, une barre par cliente qui va de sa
  // première à sa dernière publication de la période ; la partie foncée = ce qui est déjà en ligne, chaque point = une
  // publication (couleur = son état). Puis les trois prochaines semaines en colonnes.
  var decalageMois = 0;   // 0 = ce mois-ci et le suivant ; gardé le temps de la visite
  function etiquetteEtat(p, et) { return et === "manque" ? "Pas en ligne" : COURT[p.statut] || p.statut; }

  function frise(pubs, maintenant) {
    var debut = new Date(maintenant.getFullYear(), maintenant.getMonth() + decalageMois, 1), fin = new Date(debut.getFullYear(), debut.getMonth() + 2, 1);
    var duree = fin - debut, pos = function (d) { return Math.max(0, Math.min(100, (new Date(d) - debut) / duree * 100)); };
    var dedans = pubs.filter(function (p) { var d = p.date_prevue && new Date(p.date_prevue); return d && d >= debut && d < fin && !(St.ideeAgent && St.ideeAgent(p)); })
      .sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); });
    // Repères : le 1er du mois et chaque lundi
    var reperes = [], j = new Date(debut);
    while (j < fin) { if (j.getDate() === 1 || (j.getDay() === 1 && j.getDate() > 3 && j.getDate() < new Date(j.getFullYear(), j.getMonth() + 1, 0).getDate() - 2)) reperes.push(new Date(j)); j = St.ajouterJours(j, 1); }
    var axe = el("div", { class: "fr-axe" }, reperes.map(function (d) {
      return el("span", { style: { left: pos(d) + "%" }, text: d.getDate() === 1 ? St.fmt(d, { day: "numeric", month: "short" }) : String(d.getDate()) });
    }));
    var ligneAuj = maintenant >= debut && maintenant < fin ? el("i", { class: "fr-auj", style: { left: pos(maintenant) + "%" } }, [el("span", { text: "Aujourd'hui" })]) : null;
    var espaces = St.espacesActifs().filter(function (e) { return e.statut !== "pause" || dedans.some(function (p) { return p.espace_id === e.id; }); });
    var lignes = espaces.map(function (e) {
      var ps = dedans.filter(function (p) { return p.espace_id === e.id; });
      var ok = ps.filter(function (p) { return p.statut === "publie"; }), manque = ps.filter(function (p) { return etatFrise(p, maintenant) === "manque"; }).length;
      var fini = ps.length && ok.length === ps.length;
      var etat = !ps.length ? "Rien de prévu" : fini ? "Tout est en ligne" : ok.length + " sur " + ps.length + " en ligne" + (manque ? " · " + manque + " en retard" : "");
      var piste = el("div", { class: "fr-piste" });
      if (ps.length) {
        var g = pos(ps[0].date_prevue), dr = pos(ps[ps.length - 1].date_prevue), dernierOk = ok.length ? pos(ok[ok.length - 1].date_prevue) : g;
        piste.appendChild(el("span", { class: "fr-barre", style: { left: g + "%", width: Math.max(dr - g, 0.6) + "%" } }));
        if (ok.length) piste.appendChild(el("span", { class: "fr-fait", style: { left: g + "%", width: Math.max(dernierOk - g, 0.6) + "%" } }));
        ps.forEach(function (p) {
          var et = etatFrise(p, maintenant);
          piste.appendChild(el("a", { class: "fr-point f-" + et, href: "#p/" + p.id, style: { left: pos(p.date_prevue) + "%" },
            title: St.fmt(p.date_prevue, { weekday: "short", day: "numeric", month: "short" }) + " " + St.hm(p.date_prevue) + " · " + (St.FORMATS[p.format] || "") + " · " + (p.titre || "Sans titre") + " · " + etiquetteEtat(p, et),
            "aria-label": (p.titre || "Sans titre") + ", " + etiquetteEtat(p, et) }));
        });
      }
      return el("div", { class: "fr-ligne" + (fini ? " fini" : "") + (!ps.length ? " vide" : ""), style: { "--c": e.couleur } }, [
        el("a", { class: "fr-client", href: "#" + e.slug + "/calendrier" }, [el("b", { text: e.nom }), el("small", { class: fini ? "frise-fini" : manque ? "frise-manque" : "", text: etat })]),
        piste]);
    });
    var titre = decalageMois === 0 ? "Où en sont mes clientes" : St.fmt(debut, { month: "long" }) + " et " + St.fmt(St.ajouterJours(fin, -1), { month: "long", year: "numeric" });
    var aller = function (n) { decalageMois = n; St.dessiner(false); };
    var moisPrec = new Date(debut.getFullYear(), debut.getMonth() - 1, 1);
    var total = { ok: 0, prog: 0, prete: 0, afaire: 0, manque: 0 };
    dedans.forEach(function (p) { total[etatFrise(p, maintenant)]++; });
    var resume = dedans.length ? total.ok + " en ligne sur " + dedans.length + " publications" + (total.manque ? " · " + total.manque + " en retard" : "") : "Aucune publication sur ces deux mois";
    return el("section", { class: "bloc frise", "aria-label": "Frise des publications par cliente" }, [
      el("header", {}, [el("h2", { text: titre }), el("span", { class: "frise-resume", text: resume }),
        el("span", { class: "frise-nav" }, [
          el("button", { type: "button", class: "btn-texte petit", onclick: function () { aller(decalageMois - 1); } }, ["‹ " + St.fmt(moisPrec, { month: "long" })]),
          decalageMois ? el("button", { type: "button", class: "btn-texte petit", text: "Aujourd'hui", onclick: function () { aller(0); } }) : null,
          el("button", { type: "button", class: "btn-texte petit", onclick: function () { aller(decalageMois + 1); } }, [St.fmt(fin, { month: "long" }) + " ›"])])]),
      el("ul", { class: "frise-legende" }, [["ok", "En ligne"], ["prog", "Programmée"], ["prete", "Prête"], ["afaire", "À préparer"], ["manque", "Heure passée, pas en ligne"]].map(function (x) { return el("li", { class: "f-" + x[0] }, [el("i"), x[1]]); })),
      el("div", { class: "fr-defile" }, [el("div", { class: "fr-grille" }, [
        el("div", { class: "fr-ligne fr-tete" }, [el("span"), axe]),
        el("div", { class: "fr-corps" }, lignes.concat([el("div", { class: "fr-repere" }, [el("span"), el("div", { class: "fr-piste" }, [ligneAuj])])]))])])
    ]);
  }

  // Les trois prochaines semaines, toutes clientes, en colonnes (comme la piste « Frise »)
  function semaines(pubs, maintenant) {
    var lundi = St.ajouterJours(St.debutJour(maintenant), -((maintenant.getDay() + 6) % 7));
    var noms = ["Cette semaine", "Semaine prochaine", "Dans deux semaines"];
    return el("div", { class: "fr-semaines" }, noms.map(function (nom, i) {
      var d = St.ajouterJours(lundi, 7 * i), f = St.ajouterJours(d, 7);
      var ps = pubs.filter(function (p) { var x = p.date_prevue && new Date(p.date_prevue); return x && x >= d && x < f && !(St.ideeAgent && St.ideeAgent(p)); })
        .sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); });
      var MAX = 8;
      return el("section", { class: "fr-semaine" }, [
        el("header", {}, [el("h3", { text: nom }), el("small", { class: "mono", text: d.getDate() + " – " + St.fmt(St.ajouterJours(f, -1), { day: "numeric", month: "short" }) })]),
        ps.length ? el("div", { class: "fr-cartes" }, ps.slice(0, MAX).map(function (p) {
          var e = St.espace(p.espace_id) || {}, m = St.mediasDe(p.id)[0], et = etatFrise(p, maintenant);
          return el("a", { class: "fr-carte f-" + et, href: "#p/" + p.id, style: { "--c": e.couleur } }, [
            el("span", { class: "fr-vignette" }, [m ? St.image(m, { classe: "frise-img" }) : el("span", { text: St.FORMATS[p.format] || "" })]),
            el("span", { class: "fr-carte-texte" }, [el("b", { text: p.titre || "Sans titre" }),
              el("small", { text: St.fmt(p.date_prevue, { weekday: "short", day: "numeric" }) + " · " + St.hm(p.date_prevue) + " · " + (e.nom || "") }),
              el("span", { class: "fr-etiquettes" }, [p.format ? el("span", { class: "fr-format", text: St.FORMATS[p.format] || p.format }) : null, el("span", { class: "fr-etat", text: etiquetteEtat(p, et) })])])]);
        }).concat(ps.length > MAX ? [el("a", { class: "btn-texte petit fr-plus", href: "#calendrier?vue=semaine&jour=" + St.iso(d), text: (ps.length - MAX) + " de plus dans le calendrier" })] : []))
          : el("p", { class: "vide", text: "Rien de prévu." })]);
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
      frise(pubs, maintenant),
      semaines(pubs, maintenant)
    ]);
    // Sur téléphone, la frise défile : elle s'ouvre sur aujourd'hui
    requestAnimationFrame(function () {
      var d = page.querySelector(".fr-defile"), a = page.querySelector(".fr-auj");
      if (d && a && d.scrollWidth > d.clientWidth) d.scrollLeft = Math.max(0, a.getBoundingClientRect().left - d.getBoundingClientRect().left - 160);
    });
    return page;
  };

  // ---------- Sommaire d'un client : quatre « unes » vivantes, puis le dossier en table des matières ----------
  var COULEURS_STATUT = { "idee": "#8A78B5", "en-creation": "#B98A52", "a-valider": "#A9553A", "modifs-demandees": "#C4513F", "valide": "#3F8A66", "programme": "#3F78AE", "publie": "#A8A29A" };
  function sommaire(e, pubs, prochaines) {
    var base = "#" + e.slug + "/", rubs = St.rubriquesClient();
    var a = function (id) { return rubs.some(function (x) { return x.id === id; }); };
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
    var parts = St.ORDRE_STATUTS.map(function (st) { return [st, actives.filter(function (p) { return p.statut === st; }).length]; }).filter(function (x) { return x[1]; });
    var enCours = parts.filter(function (x) { return x[0] !== "publie"; });
    var publications = une("publications", "Publications", el("div", { class: "som-pubs" }, [
      el("b", { class: "som-nombre", text: String(actives.length) }),
      el("div", { class: "som-barre", role: "img", "aria-label": parts.map(function (x) { return x[1] + " " + St.STATUTS[x[0]]; }).join(", ") }, parts.map(function (x) { return el("i", { style: { "flex-grow": String(x[1]), background: COULEURS_STATUT[x[0]] } }); })),
      el("ul", { class: "som-legende" }, (enCours.length ? enCours : parts).slice(0, 4).map(function (x) { return el("li", {}, [el("i", { style: { background: COULEURS_STATUT[x[0]] } }), el("b", { text: String(x[1]) }), " " + St.STATUTS[x[0]].toLowerCase()]); }))
    ]));
    // Planning : les prochaines lignes, comme le client les voit
    var lignes = prochaines.filter(function (p) { return p.visibilite === "partage"; }).slice(0, 3);
    var planning = a("planning") ? une("planning", "Planning", el("div", { class: "som-lignes" }, lignes.length ? lignes.map(function (p) {
      return el("span", {}, [el("i", { style: { background: COULEURS_STATUT[p.statut] } }), el("b", { text: p.titre || "Sans titre" }), el("em", { text: St.fmt(p.date_prevue, { day: "numeric", month: "short" }) })]);
    }) : [el("p", { class: "som-rien", text: "Rien de partagé à venir" })]), "Ce que voit le client") : null;
    // Médiathèque : les derniers visuels
    var medias = S.medias.filter(function (m) { return m.espace_id === e.id && !m.corbeille_le; });
    var derniers = medias.filter(function (m) { return m.type !== "video" || m.apercu_chemin; }).sort(function (x, y) { return String(y.cree_le).localeCompare(String(x.cree_le)); }).slice(0, 4);
    var mediatheque = une("mediatheque", "Médiathèque", el("div", { class: "som-mosaique n" + derniers.length }, derniers.length ? derniers.map(function (m) { return St.image(m, { classe: "som-img" }); })
      : [el("p", { class: "som-rien", text: "Aucun fichier" })]), medias.length + " fichier" + (medias.length > 1 ? "s" : ""));
    // Le dossier : table des matières numérotée
    var dossier = rubs.filter(function (x) { return ["calendrier", "publications", "planning", "mediatheque"].indexOf(x.id) < 0; });
    var AFAIRE = { "À rédiger": 1, "Inviter le client": 1 }, INTERNES = { facturation: 1, notes: 1 };
    return el("nav", { class: "sommaire", "aria-label": "Rubriques de " + e.nom }, [
      el("div", { class: "som-unes" }, [calendrier, publications, planning, mediatheque].filter(Boolean)),
      el("div", { class: "som-dossier" }, [
        el("h2", {}, [el("span", { text: "Le dossier" }), el("small", { text: e.nom })]),
        el("ol", {}, dossier.map(function (x, i) {
          var resume = St.resumes && St.resumes[x.id] ? St.resumes[x.id](e) : "";
          return el("li", {}, [el("a", { href: base + x.id }, [
            el("i", { class: "som-no", text: (i < 9 ? "0" : "") + (i + 1) }),
            el("b", {}, [x.nom.replace(/ \(.*\)$/, ""), INTERNES[x.id] ? St.icone("cadenas", "som-cadenas") : null]),
            el("span", { class: "som-points", "aria-hidden": "true" }),
            el("small", { class: AFAIRE[resume] ? "a-faire" : "", text: resume }),
            St.icone("fleche", "som-fleche")])]);
        }))
      ])
    ]);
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
          el("nav", { class: "mini-menu", "aria-label": "Rubriques" }, St.rubriquesClient().map(function (x) {
            return el("a", { href: "#" + e.slug + "/" + x.id, "aria-current": x.id === rub.id ? "page" : null }, [St.icone(x.icone), x.nom]);
          }))
        ]),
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
      ["À valider", pubs.filter(function (p) { return p.statut === "a-valider"; }).length, "chez le client"],
      ["À reprendre", pubs.filter(function (p) { return p.statut === "modifs-demandees"; }).length, "modifications demandées"],
      ["Avance", av.jours == null ? "—" : av.jours + " j", av.jusque ? "jusqu'au " + St.fmt(av.jusque, { day: "numeric", month: "long" }) : "rien de programmé", "a-" + av.niveau]
    ];
    if (pr.forfait_mensuel_ht) chiffres.push(["Forfait", new Intl.NumberFormat("fr-FR").format(pr.forfait_mensuel_ht) + " €", "HT par mois"]);
    var prochaines = pubs.filter(function (p) { return p.date_prevue && new Date(p.date_prevue) >= St.debutJour(new Date()); }).sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); }).slice(0, 4);
    return el("div", { class: "vue-client", style: { "--c": e.couleur } }, [
      el("div", { class: "couverture" }, [couv ? el("img", { src: couv, alt: "" }) : null]),
      el("header", { class: "entete-client" }, [St.logoEspace(e, "grand"), el("div", {}, [el("p", { class: "surtitre", text: [e.metier, (e.reseaux || []).map(function (x) { return (St.RESEAUX[x] || {}).nom; }).join(" · ")].filter(Boolean).join(" · ") }), el("h1", { class: "titre-page", text: e.nom }),
        el("p", { class: "phrase", text: membres.length ? "Avec " + membres.map(function (m) { var p = St.personne(m.personne_id) || {}; return p.nom + (m.fonction ? " (" + m.fonction.toLowerCase() + ")" : ""); }).join(", ") : "Aucun membre invité pour l'instant." }, membres.length ? [] : [" ", el("a", { href: "#" + e.slug + "/equipe", text: "Inviter le client" })])]),
        el("div", { class: "entete-actions" }, [el("button", { type: "button", class: "btn-texte", onclick: function () { St.editerEspace(e); } }, [St.icone("reglages"), "Fiche"]),
          St.envoiGroupe && !(St.sansValidation && St.sansValidation(e.id)) ? el("button", { type: "button", class: "btn-texte", onclick: function () { St.envoiGroupe(e); } }, [St.icone("envoyer"), "Envoyer à valider"]) : null,
          el("button", { type: "button", class: "btn-plein", onclick: function () { St.nouvellePublication(e.id); } }, [St.icone("plus"), "Nouvelle publication"])])]),
      el("div", { class: "chiffres" }, chiffres.map(function (c) { return el("div", { class: "chiffre " + (c[3] || "") }, [el("span", { text: c[0] }), el("b", { text: String(c[1]) }), el("small", { text: c[2] })]); })),
      sommaire(e, pubs, prochaines),
      prochaines.length ? el("section", { class: "a-venir" }, [el("h2", { text: "À venir" }), el("div", { class: "grille-cartes" }, prochaines.map(function (p) { return St.cartePublication(p, { sansClient: true }); }))]) : null
    ]);
  };

  // ---------- Publications : toutes, ou celles d'un client ----------
  V.publications = function (r, eForce) {
    var filtre = (r.query && r.query.statut) || "actives", eId = eForce ? eForce.id : (r.query && r.query.client) || "";
    var pubs = St.publicationsVisibles().filter(function (p) { return !eId || p.espace_id === eId; });
    var compte = function (f) { return pubs.filter(f).length; };
    var groupes = St.estLili()
      ? [["actives", "En cours", function (p) { return p.statut !== "publie"; }], ["idee", "Idées"], ["en-creation", "En création"], ["a-valider", "À valider"], ["modifs-demandees", "À reprendre"], ["valide", "Validées"], ["programme", "Programmées"], ["publie", "Publiées"]]
      : [["actives", "En cours", function (p) { return p.statut !== "publie"; }], ["a-valider", "À valider"], ["valide", "Validées"], ["programme", "Programmées"], ["publie", "Publiées"], ["idee", "Mes idées"]];
    var g = groupes.filter(function (x) { return x[0] === filtre; })[0] || groupes[0], test = g[2] || function (p) { return p.statut === g[0]; };
    var liste = pubs.filter(test).sort(function (a, b) { return String(a.date_prevue || "9999").localeCompare(String(b.date_prevue || "9999")); });
    var base = eForce ? "#" + eForce.slug + "/publications" : "#publications";
    var chips = el("nav", { class: "puces-filtre", "aria-label": "Filtrer par statut" }, groupes.map(function (x) {
      var n = compte(x[2] || function (p) { return p.statut === x[0]; });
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
      liste.length ? el("div", { class: "grille-cartes" }, liste.map(function (p) { return St.cartePublication(p, { sansClient: !!eForce || !St.estLili() }); }))
        : St.vide(g[0] === "a-valider" ? "Aucune publication n'attend de validation." : "Aucune publication ici.")
    ]);
  };
  // Un client propose une idée : publication « idée » à son nom, visible de lui et de Lili
  function proposerIdee() {
    var e = St.espacesClient()[0]; if (!e) return;
    var titre = el("input", { type: "text", placeholder: "Votre idée en une phrase", maxlength: 140 }), detail = el("textarea", { rows: 4, placeholder: "Quelques mots de plus (facultatif)" });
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
    St.fenetre({ titre: "Proposer une idée", sous: "Lili la reçoit tout de suite et vous dira comment la mettre en forme.", corps: [titre, detail, liste, fichier], actions: [{ texte: "Annuler" }, { texte: "Envoyer l'idée", principal: true, action: function (fermer) {
      if (!titre.value.trim()) { titre.focus(); return; }
      St.signaler(pieces.length ? "Envoi de l'idée et de " + pieces.length + " fichier" + (pieces.length > 1 ? "s" : "") + "…" : "Envoi de l'idée…");
      St.creer("publications", { espace_id: e.id, titre: titre.value.trim(), legende: detail.value.trim(), statut: "idee", visibilite: "partage", auteur_id: S.moi.id, reseaux: (e.reseaux || []).slice(0, 1), format: "post", hashtags: [], mentions: [], etapes: [], etiquettes: [] })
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

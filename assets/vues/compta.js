/* Comptabilité et suivi (22/11/2026), Lili seule : #compta?mois=AAAA-MM
   - ce qu'elle déclare à l'URSSAF ce mois-ci (chiffre encaissé HT) et les cotisations estimées ;
   - la TVA à mettre de côté (collectée sur ses encaissements, moins la TVA déductible qu'elle note) ;
   - son chiffre de l'année face au plafond de la micro-entreprise ;
   - les factures automatiques de fin de mois (un brouillon par client au forfait), émises et envoyées en un clic
     depuis sa boîte Gmail, PDF joint ; le suivi des factures (envoyée, en retard, relance, payée) ;
   - son compte pro Revolut Business relié en lecture seule : opérations, rapprochement avec les factures.
   Les taux sont des réglages (Réglages de la page) : rien n'est envoyé à l'URSSAF ni aux impôts, c'est un tableau de bord. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  // Micro-entreprise, activité libérale (SSI), 2026 : à vérifier chaque année (Réglages de la page)
  // TVA et CFE : voir « Calendrier fiscal » plus bas (reglages.compta.fiscal) ; l'ancien echeances_tva n'est plus lu.
  var DEFAUTS = { taux_cotisations: 25.6, taux_cfp: 0.2, versement_liberatoire: false, taux_vl: 2.2, plafond: 83600, deductible: {} };

  function reglage(cle) { return ((S.reglages.filter(function (r) { return r.cle === cle; })[0] || {}).valeur) || {}; }
  function cfg() { return Object.assign({}, DEFAUTS, reglage("compta")); }
  function euros(x) { return St.aides.euros(x); }
  function arrondi(x) { return Math.round((+x || 0) * 100) / 100; }
  function moisDe(d) { return String(d || "").slice(0, 7); }
  function nomMois(m, court) { var p = m.split("-"); var n = MOIS[+p[1] - 1]; return (court ? n : n.charAt(0).toUpperCase() + n.slice(1)) + " " + p[0]; }
  function decaler(m, n) { var p = m.split("-"), d = new Date(+p[0], +p[1] - 1 + n, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
  function dernierJour(m) { var p = m.split("-"); return new Date(+p[0], +p[1], 0); }
  function moisCourant() { return St.iso(new Date()).slice(0, 7); }
  function espaceNom(f) { var e = f.espace_id && St.espace(f.espace_id); return e ? e.nom : "Sans client"; }
  function adresseFacturation(f) {
    var pr = f.espace_id && St.prive ? (St.prive(f.espace_id) || {}) : {};
    if (pr.email_facturation) return pr.email_facturation;
    var m = S.membres.filter(function (x) { return x.espace_id === f.espace_id && x.role === "client"; }).map(function (x) { return St.personne(x.personne_id); }).filter(function (p) { return p && p.email; })[0];
    return m ? m.email : "";
  }

  // ---------- Les chiffres d'un mois ----------
  function encaisseesDu(m) { return S.factures.filter(function (f) { return f.payee_le && moisDe(f.payee_le) === m && f.statut !== "annulee"; }); }
  function chiffres(m) {
    var c = cfg(), fs = encaisseesDu(m);
    var ht = arrondi(fs.reduce(function (s, f) { return s + (+f.total_ht || 0); }, 0)), tva = arrondi(fs.reduce(function (s, f) { return s + (+f.total_tva || 0); }, 0));
    var taux = (+c.taux_cotisations || 0) + (+c.taux_cfp || 0) + (c.versement_liberatoire ? (+c.taux_vl || 0) : 0);
    var cotisations = arrondi(ht * taux / 100), deductible = arrondi((c.deductible || {})[m] || 0);
    var annee = m.slice(0, 4), ca = caAnnee(annee, c);
    return { factures: fs, ht: ht, tva: tva, taux: taux, cotisations: cotisations, deductible: deductible, tvaNette: arrondi(Math.max(0, tva - deductible)), caAnnee: ca.total, caSaisi: ca.saisis, plafond: +c.plafond || 0, c: c };
  }
  // Chiffre de l'année : mois par mois, le chiffre noté par Lili (reglages.compta.ca_saisi, son tableau de suivi)
  // s'il existe, sinon les factures payées ce mois-là. Sert aux mois d'avant le studio (05/12/2026, demande d'Antonin).
  function caAnnee(annee, c) {
    var saisi = (c || cfg()).ca_saisi || {}, total = 0, saisis = 0;
    for (var i = 1; i <= 12; i++) {
      var mm = annee + "-" + String(i).padStart(2, "0");
      if (saisi[mm] !== undefined && saisi[mm] !== null && saisi[mm] !== "") { total += +saisi[mm] || 0; saisis++; }
      else total += encaisseesDu(mm).reduce(function (s, f) { return s + (+f.total_ht || 0); }, 0);
    }
    return { total: arrondi(total), saisis: saisis };
  }

  // ---------- Calendrier fiscal : TVA et CFE (10/12/2026, d'après les avis des impôts de Lili) ----------
  // Régime réel simplifié jusqu'en 2026 : acompte de juillet (55 % de la TVA due l'année d'avant), acompte de décembre
  // (40 %), déclaration annuelle CA12 début mai pour le solde (TVA de l'année moins les acomptes). Le régime simplifié
  // est supprimé au 1er janvier 2027 : dernière CA12 (année 2026) le 4 mai 2027, puis une CA3 par trimestre (janvier,
  // avril, juillet, octobre), sans acompte. CFE chaque 15 décembre. Montants : ceux notés par Lili d'abord (montants
  // demandés par les impôts), sinon une estimation. Mêmes règles que la fonction SQL echeances_fiscales(), qui
  // prévient Lili 7 jours puis 1 jour avant.
  function fiscal(c) { return Object.assign({ jour_tva: 15, jour_ca12: 4, passage_trimestriel: 2027, jour_cfe: 15, cfe: 0, montants: {}, tva_due: {} }, (c || cfg()).fiscal || {}); }
  function cleMois(a, m) { return a + "-" + String(m).padStart(2, "0"); }
  // TVA d'un mois : chiffre noté par Lili (HT, à 20 %) s'il existe, sinon la TVA des factures payées ce mois-là
  function tvaMois(mm, c) {
    var saisi = (c.ca_saisi || {})[mm];
    if (saisi !== undefined && saisi !== null && saisi !== "") return (+saisi || 0) * 0.2;
    return encaisseesDu(mm).reduce(function (s, f) { return s + (+f.total_tva || 0); }, 0);
  }
  // TVA nette (collectée moins déductible notée) de [de, a[ en mois AAAA-MM
  function tvaPeriode(de, a, c) {
    var t = 0, mm = de;
    while (mm < a) { t += tvaMois(mm, c) - (+(c.deductible || {})[mm] || 0); mm = decaler(mm, 1); }
    return arrondi(Math.max(0, t));
  }
  function tvaDue(annee, c) { var f = fiscal(c), v = f.tva_due[annee]; return v !== undefined && v !== null && v !== "" ? +v : tvaPeriode(annee + "-01", (+annee + 1) + "-01", c); }
  function montantNote(f, cle) { var v = f.montants[cle]; return v !== undefined && v !== null && v !== "" ? +v : null; }
  function acompte(annee, mois, c) {
    var f = fiscal(c), cle = cleMois(annee, mois) + "-acompte", note = montantNote(f, cle), base = tvaDue(annee - 1, c);
    return { cle: cle, montant: note !== null ? note : arrondi(base * (mois === 7 ? 0.55 : 0.40)), note: note !== null, base: base };
  }
  function echeancesAnnee(annee, c) {
    var f = fiscal(c), res = [], passage = +f.passage_trimestriel || 9999, jt = Math.min(28, +f.jour_tva || 15);
    function date(m, j) { return new Date(annee, m - 1, Math.min(28, j)); }
    // Solde de l'année d'avant (CA12), au régime simplifié
    if (annee - 1 < passage) {
      var cle12 = (annee - 1) + "-ca12", n12 = montantNote(f, cle12);
      var dejaPaye = [7, 12].reduce(function (t, m) { var a = acompte(annee - 1, m, c); return t + (a.note || a.base > 1000 ? a.montant : 0); }, 0);
      res.push({ cle: cle12, date: date(5, +f.jour_ca12 || 4), titre: "TVA : déclaration annuelle " + (annee - 1) + " (CA12)",
        montant: n12 !== null ? n12 : arrondi(Math.max(0, tvaDue(annee - 1, c) - dejaPaye)),
        detail: n12 !== null ? "Montant noté" : "TVA de " + (annee - 1) + " moins les acomptes de juillet et décembre" });
    }
    if (annee < passage) {
      [7, 12].forEach(function (m) {
        var a = acompte(annee, m, c);
        if (!a.note && a.base <= 1000) return; // pas d'acompte si la TVA de l'année d'avant est sous 1 000 €
        res.push({ cle: a.cle, date: date(m, jt), titre: "TVA : acompte de " + MOIS[m - 1], montant: a.montant,
          detail: a.note ? "Montant demandé par les impôts" : (m === 7 ? "55 %" : "40 %") + " de la TVA de " + (annee - 1) + " (" + euros(a.base) + ")" });
      });
    } else {
      // Une CA3 par trimestre, le mois qui suit le trimestre
      [[1, -3], [4, 0], [7, 3], [10, 6]].forEach(function (x) {
        var de = decaler(cleMois(annee, 1), x[1]), a = decaler(de, 3), an = +de.slice(0, 4);
        if (an < passage) return;
        var cle3 = cleMois(annee, x[0]) + "-ca3", n3 = montantNote(f, cle3), t = Math.floor((+de.slice(5, 7) - 1) / 3) + 1;
        res.push({ cle: cle3, date: date(x[0], jt), titre: "TVA du " + (t === 1 ? "1er" : t + "e") + " trimestre " + an + " (CA3)",
          montant: n3 !== null ? n3 : tvaPeriode(de, a, c), detail: n3 !== null ? "Montant noté" : "TVA encaissée " + (/^[aeiou]/.test(MOIS[+de.slice(5, 7) - 1]) ? "d'" : "de ") + MOIS[+de.slice(5, 7) - 1] + " à " + MOIS[(+a.slice(5, 7) + 10) % 12] });
      });
    }
    var cleC = annee + "-cfe", nC = montantNote(f, cleC);
    res.push({ cle: cleC, date: date(12, +f.jour_cfe || 15), titre: "CFE " + annee, montant: nC !== null ? nC : (+f.cfe || null), detail: "Cotisation foncière des entreprises (avis sur impots.gouv.fr)" });
    return res;
  }
  St.echeancesFiscales = function (annee) { return echeancesAnnee(annee, cfg()); };

  // ---------- Prochaines dates limites (URSSAF chaque mois, TVA et CFE) ----------
  St.echeancesCompta = function (jours) {
    var c = cfg(), auj = St.debutJour(new Date()), lim = St.ajouterJours(auj, jours || 60), res = [];
    var mPrec = decaler(moisCourant(), -1), k = chiffres(mPrec), fin = dernierJour(moisCourant());
    res.push({ date: fin, titre: "Déclaration URSSAF de " + nomMois(mPrec, true).replace(/ \d+$/, ""), montant: k.cotisations, detail: euros(k.ht) + " encaissés en " + nomMois(mPrec, true), lien: "#compta?mois=" + mPrec });
    [auj.getFullYear(), auj.getFullYear() + 1].forEach(function (an) {
      echeancesAnnee(an, c).forEach(function (x) { res.push(Object.assign({ lien: "#compta" }, x)); });
    });
    // Factures du mois à faire dans Tiime (10/12/2026) : clientes actives au forfait sans facture pour ce mois.
    // Même règle que rappels_compta() (notification et e-mail 2 jours avant la fin du mois, puis le dernier jour).
    var reste = aFacturer(moisCourant());
    if (reste.length) res.push({ date: fin, titre: "Factures de " + MOIS[+moisCourant().slice(5) - 1] + " à faire dans Tiime", montant: null, lien: "#compta",
      detail: reste.map(function (x) { return x.nom + " (" + euros(x.ht) + " HT)"; }).join(", ") });
    return res.filter(function (x) { return x.date >= auj && x.date <= lim; }).sort(function (a, b) { return a.date - b.date; });
  };
  function aFacturer(m) {
    var nom = MOIS[+m.slice(5) - 1], debut = St.iso(St.ajouterJours(new Date(+m.slice(0, 4), +m.slice(5) - 1, 1), -15));
    return S.prives.map(function (p) { var e = St.espace(p.espace_id); return e && e.statut === "actif" && +p.forfait_mensuel_ht > 0 ? { e: e, nom: e.nom, ht: +p.forfait_mensuel_ht } : null; }).filter(Boolean)
      .filter(function (x) {
        return !S.factures.some(function (f) {
          return f.espace_id === x.e.id && f.statut !== "annulee" && String(f.periode || "").split(" ")[0].toLowerCase() === nom && String(f.date_facture || f.cree_le || "").slice(0, 10) >= debut;
        });
      }).sort(function (a, b) { return (a.e.ordre || 0) - (b.e.ordre || 0) || a.nom.localeCompare(b.nom); });
  }
  // Bloc d'Aujourd'hui : ce qu'il faudra payer dans les 15 jours
  St.blocEcheances = function () {
    if (!St.estLili()) return null;
    var es = St.echeancesCompta(15); if (!es.length) return null;
    var auj = St.debutJour(new Date());
    return St.bloc("À payer bientôt", es.length, el("ul", { class: "echeances" }, es.map(function (x) {
      var j = Math.round((x.date - auj) / 86400000);
      return el("li", { class: j <= 3 ? "proche" : "" }, [el("a", { href: x.lien }, [
        el("span", { class: "echeance-quand" }, [el("b", { text: j === 0 ? "Aujourd'hui" : j === 1 ? "Demain" : "Dans " + j + " jours" }), el("small", { text: St.fmt(x.date, { day: "numeric", month: "long" }) })]),
        el("span", { class: "echeance-quoi" }, [el("b", { text: x.titre }), el("small", { text: x.detail })]),
        x.montant != null ? el("b", { class: "mono echeance-montant", text: "≈ " + euros(x.montant) }) : null])]);
    })));
  };

  // Pastille de la barre latérale : factures du mois prêtes à envoyer, ou factures en retard
  V.comptaAlerte = function () {
    var auj = St.iso(new Date());
    return S.factures.filter(function (f) { return (f.auto_mois && f.statut === "brouillon") || (f.statut === "emise" && f.echeance && f.echeance < auj); }).length;
  };

  // ======================================================================
  // La page
  // ======================================================================
  V.compta = function (r) {
    var q = r.query || {}, m = /^\d{4}-\d{2}$/.test(q.mois || "") ? q.mois : moisCourant(), k = chiffres(m);
    if (q.banque) { St.signaler(q.banque === "ok" ? "Compte Revolut relié : les opérations arrivent" : "Liaison Revolut impossible : " + q.banque, q.banque !== "ok"); history.replaceState(null, "", "#compta"); }
    var page = el("div", { class: "vue-compta pile" });
    var aller = function (n) { St.aller("compta?mois=" + decaler(m, n)); };
    page.appendChild(St.entete(null, "Comptabilité", "Ce qu'il faut déclarer, mettre de côté et envoyer. Un tableau de bord : rien ne part sans vous.", [
      el("span", { class: "compta-mois" }, [
        el("button", { type: "button", class: "btn-icone", "aria-label": "Mois précédent", onclick: function () { aller(-1); } }, [St.icone("retour")]),
        el("b", { text: nomMois(m) }),
        el("button", { type: "button", class: "btn-icone retourne", "aria-label": "Mois suivant", onclick: function () { aller(1); } }, [St.icone("retour")])]),
      el("button", { type: "button", class: "btn-texte", onclick: reglagesCompta }, [St.icone("reglages"), "Taux, TVA et CFE"])]));

    // Les quatre chiffres
    // Déclaration mensuelle : à la fin du mois affiché, on déclare le chiffre encaissé le mois d'avant (10/12/2026).
    var mUrssaf = decaler(m, -1), kU = chiffres(mUrssaf), echeanceUrssaf = dernierJour(m);
    var part = k.plafond ? Math.min(100, Math.round(k.caAnnee / k.plafond * 100)) : 0;
    page.appendChild(el("div", { class: "compta-cartes" }, [
      carteChiffre("URSSAF · à déclarer", euros(kU.ht), "Chiffre encaissé HT en " + nomMois(mUrssaf, true) + ". Cotisations estimées : " + euros(kU.cotisations) + " (" + String(arrondi(kU.taux)).replace(".", ",") + " %).",
        "Déclaration avant le " + St.fmt(echeanceUrssaf, { day: "numeric", month: "long" }), "https://autoentrepreneur.urssaf.fr", "terre"),
      carteChiffre("TVA à mettre de côté", euros(k.tvaNette), "Collectée sur vos encaissements : " + euros(k.tva) + (k.deductible ? " · déductible notée : " + euros(k.deductible) : "") + ".",
        prochaineTva(), null, "encre",
        el("button", { type: "button", class: "btn-texte petit", onclick: function () { noterDeductible(m); } }, [St.icone("plume"), "Noter la TVA déductible"])),
      carteChiffre("À mettre de côté", euros(arrondi(k.cotisations + k.tvaNette)), "Cotisations URSSAF" + (k.c.versement_liberatoire ? " et impôt (versement libératoire)" : "") + " + TVA du mois.", null, null, "creme"),
      carteChiffre("Chiffre " + m.slice(0, 4), euros(k.caAnnee), (k.plafond ? part + " % du plafond de la micro-entreprise (" + euros(k.plafond) + ")." : "") +
        (k.caSaisi ? " " + (k.caSaisi === 12 ? "Chiffres de votre tableau." : k.caSaisi + " mois tirés de votre tableau, les autres de vos factures payées.") : ""), null, null, "",
        el("div", {}, [k.plafond ? el("div", { class: "jauge" + (part >= 90 ? " depasse" : "") }, [el("i", { style: { width: part + "%" } })]) : null,
          el("button", { type: "button", class: "btn-texte petit", onclick: function () { chiffreParMois(m.slice(0, 4)); } }, [St.icone("plume"), "Chiffre par mois"])]))
    ]));

    var pretes = blocPretes(); if (pretes) page.appendChild(pretes);
    if (St.tableauFactures) page.appendChild(St.tableauFactures());   // la base Factures de Notion, à l'identique (factures-notion.js)
    page.appendChild(blocFacturesDuMois(m));
    page.appendChild(blocSuivi());
    page.appendChild(blocBanque(m));
    if (k.factures.length) page.appendChild(el("section", { class: "bloc" }, [el("header", {}, [el("h2", { text: "Encaissé en " + nomMois(m, true) }), el("span", { class: "compte", text: String(k.factures.length) })]),
      el("ul", { class: "liste-compta" }, k.factures.map(function (f) {
        return el("li", {}, [el("span", { class: "mono", text: St.fmt(f.payee_le + (String(f.payee_le).length === 10 ? "T12:00:00" : ""), { day: "numeric", month: "short" }) }),
          el("span", { text: "Facture " + (f.numero || "") + " · " + espaceNom(f) }), el("span", { class: "mono", text: euros(f.total_ht) + " HT" }), el("b", { class: "mono", text: euros(f.total_ttc) })]);
      }))]));
    return page;
  };
  // Prochain paiement de TVA (acompte, CA12 ou CA3), pour la carte « TVA à mettre de côté »
  function prochaineTva() {
    var x = St.echeancesCompta(400).filter(function (e) { return /^TVA/.test(e.titre); })[0];
    return x ? "Prochain paiement : " + x.titre.replace(/^TVA : /, "") + ", ≈ " + euros(x.montant) + " le " + St.fmt(x.date, { day: "numeric", month: "long" }) : "Aucun paiement prévu";
  }
  function carteChiffre(titre, valeur, phrase, echeance, lien, ton, extra) {
    return el("article", { class: "compta-carte " + (ton || "") }, [el("small", { class: "compta-etiquette", text: titre }), el("b", { class: "compta-valeur", text: valeur }),
      el("p", { text: phrase }), echeance ? el("p", { class: "compta-echeance" }, [St.icone("horloge"), echeance]) : null,
      lien ? el("a", { class: "btn-texte petit", href: lien, target: "_blank", rel: "noopener" }, [St.icone("fleche"), "Déclarer sur le site de l'URSSAF"]) : null, extra || null]);
  }

  // ---------- Factures automatiques de fin de mois ----------
  function blocFacturesDuMois(m) {
    var auto = S.factures.filter(function (f) { return f.auto_mois === m; });
    var aEnvoyer = auto.filter(function (f) { return f.statut === "brouillon" || (f.statut === "emise" && !f.envoyee_le); });
    var clientsAuto = S.prives.filter(function (p) { var e = St.espace(p.espace_id); return p.facture_auto && e && e.statut === "actif" && +p.forfait_mensuel_ht > 0; });
    var fin = dernierJour(m);
    return el("section", { class: "bloc" }, [
      el("header", {}, [el("h2", { text: "Factures de fin de mois" }), el("span", { class: "compte", text: auto.length + " / " + clientsAuto.length }),
        el("button", { type: "button", class: "btn-texte bloc-lien", onclick: function () { preparer(m); } }, [St.icone("plus"), "Préparer maintenant"])]),
      el("p", { class: "aide", text: clientsAuto.length ? "Le " + St.fmt(fin, { day: "numeric", month: "long" }) + " au matin, un brouillon est préparé pour chaque client au forfait (" + clientsAuto.map(function (p) { return St.espace(p.espace_id).nom; }).join(", ") + "). Vous relisez, puis un clic les émet et les envoie depuis votre boîte Gmail, PDF joint."
        : "Aucun client en facture automatique : dans la fiche d'un client (bouton « Fiche »), cochez « Facture automatique en fin de mois » et indiquez son forfait mensuel." }),
      auto.length ? el("ul", { class: "liste-compta" }, auto.map(function (f) {
        var a = adresseFacturation(f);
        return el("li", {}, [el("span", { text: espaceNom(f) }), el("small", { class: a ? "" : "alerte-texte", text: a || "pas d'adresse de facturation" }), el("b", { class: "mono", text: euros(f.total_ttc) }),
          el("span", { class: "etat-piece e-" + f.statut, text: f.envoyee_le ? "Envoyée" : f.statut === "brouillon" ? "À relire" : "Émise" }),
          el("span", { class: "actions-ligne" }, [f.statut === "brouillon" ? el("button", { type: "button", class: "btn-texte", text: "Relire", onclick: function () { St.aides.editerPiece("factures", f); } }) : null,
            el("button", { type: "button", class: "btn-texte", onclick: function () { St.ouvrirPdfPiece("factures", f); } }, [St.icone("imprimer"), "PDF"])])]);
      })) : null,
      aEnvoyer.length ? el("div", { class: "actions-ligne", style: { "justify-content": "flex-end", "margin-top": "12px" } }, [
        el("button", { type: "button", class: "btn-plein", onclick: function () { emettreEtEnvoyer(aEnvoyer); } }, [St.icone("envoyer"), "Émettre et envoyer " + (aEnvoyer.length > 1 ? "les " + aEnvoyer.length + " factures" : "la facture")])]) : null
    ]);
  }
  function preparer(m) {
    if (St.X.demo) {
      var n = 0, noms = MOIS[+m.slice(5) - 1];
      S.prives.forEach(function (p) {
        var e = St.espace(p.espace_id); if (!p.facture_auto || !e || e.statut !== "actif" || !(+p.forfait_mensuel_ht > 0)) return;
        if (S.factures.some(function (f) { return f.espace_id === e.id && f.auto_mois === m; })) return;
        var ht = +p.forfait_mensuel_ht; n++;
        St.creer("factures", { espace_id: e.id, objet: "Community management", periode: noms.charAt(0).toUpperCase() + noms.slice(1) + " " + m.slice(0, 4), statut: "brouillon", auto_mois: m,
          lignes: [{ libelle: p.facture_libelle || "Prestation social media & community manager", quantite: 1, prix_ht: ht, tva: 20 }], total_ht: ht, total_tva: arrondi(ht * .2), total_ttc: arrondi(ht * 1.2) });
      });
      St.signaler(n ? n + " facture" + (n > 1 ? "s" : "") + " préparée" + (n > 1 ? "s" : "") : "Rien à préparer : chaque client au forfait a déjà sa facture du mois"); St.dessiner(false); return;
    }
    var p = m.split("-");
    St.X.db.rpc("preparer_factures_du_mois", { p_jour: St.iso(new Date(+p[0], +p[1] - 1, 15)) }).then(function (r) {
      if (r.error) return St.signaler(r.error.message, true);
      St.signaler(r.data ? r.data + " facture" + (r.data > 1 ? "s" : "") + " préparée" + (r.data > 1 ? "s" : "") + " (brouillons)" : "Rien à préparer : chaque client au forfait a déjà sa facture du mois");
      St.charger(["factures"]).then(function () { St.dessiner(false); });
    });
  }
  function base64(blob) { return new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(",")[1]); }; r.onerror = ko; r.readAsDataURL(blob); }); }
  function corpsMail(f, relance) {
    var ent = St.aides.entreprise(), E = St.aides.echapper, sg = St.signatures ? St.signatures() : null, sig = sg && sg.liste.filter(function (s) { return s.id === sg.nouveau; })[0];
    var n = f.numero ? " n° " + E(String(f.numero)) : "";
    var txt = relance
      ? "<p>Bonjour,</p><p>Sauf erreur de ma part, la facture" + n + " du " + St.fmt(f.date_facture + "T12:00:00", { day: "numeric", month: "long" }) + " (" + E(euros(f.total_ttc)) + ") n'a pas encore été réglée. Je vous la remets en pièce jointe.</p><p>Merci par avance,</p>"
      : "<p>Bonjour,</p><p>Veuillez trouver ci-joint la facture" + n + (f.periode ? " pour " + E(f.periode.toLowerCase()) : "") + ", d'un montant de " + E(euros(f.total_ttc)) + ".</p><p>Belle journée,</p>";
    return txt + (sig ? '<p><br></p><div class="signature-mail">-- <br>' + sig.html + "</div>" : "<p>" + E(ent.nom || "") + "</p>");
  }
  function objetMail(f, relance) { var ent = St.aides.entreprise(); return (relance ? "Relance : facture" : "Facture") + (f.numero ? " n° " + f.numero : "") + (f.periode ? " · " + f.periode : "") + (ent.nom ? " · " + ent.nom : ""); }
  // Envoie une facture (émise) depuis la boîte Gmail de Lili, PDF joint, puis note l'envoi
  function envoyer(f, relance) {
    var a = adresseFacturation(f); if (!a) return Promise.reject(new Error(espaceNom(f) + " : pas d'adresse de facturation (fiche du client)"));
    if (St.X.demo) return St.maj("factures", f.id, relance ? { relancee_le: new Date().toISOString() } : { envoyee_le: new Date().toISOString() });
    return pdfDe(f).then(base64).then(function (c) {
      return St.appel("messagerie", { action: "envoyer", mode: "nouveau", a: a, objet: objetMail(f, relance), html: corpsMail(f, relance), pieces: [{ nom: nomPdf(f), type: "application/pdf", contenu: c }] });
    }).then(function () { return St.maj("factures", f.id, relance ? { relancee_le: new Date().toISOString() } : { envoyee_le: new Date().toISOString() }); });
  }
  // Le PDF d'une facture : celui de Tiime (déposé dans Notion ou dans le tableau) s'il existe, sinon celui du studio
  function pdfDe(f) { return f.pdf_path ? St.fichierBlob({ bucket: "livrables", chemin: f.pdf_path, nom: nomPdf(f) }) : St.pdfPiece("factures", f); }
  function nomPdf(f) { return f.pdf_path ? "Facture " + (f.numero || "") + (f.periode ? " - " + f.periode : "") + ".pdf" : St.nomPdfPiece("factures", f); }

  // ---------- Factures arrivées de Tiime, mail prêt (10/12/2026, choix d'Antonin : préparé, envoyé d'un clic) ----------
  // Une facture numérotée avec son PDF, datée du 10/12/2026 ou après, pas encore envoyée : le mail type est prêt.
  // Rien ne part sans le clic « Envoyer » de Lili (règle du studio).
  var PRETES_DEPUIS = "2026-12-10";
  function facturesPretes() {
    return S.factures.filter(function (f) { return f.pdf_path && f.numero && !f.envoyee_le && (f.statut === "emise" || f.statut === "payee") && String(f.date_facture || "") >= PRETES_DEPUIS; })
      .sort(function (a, b) { return (+a.numero || 0) - (+b.numero || 0); });
  }
  St.facturesPretes = facturesPretes;
  function texteMail(f) {
    var n = f.numero ? " n° " + f.numero : "";
    return "Bonjour,\n\nVeuillez trouver ci-joint la facture" + n + (f.periode ? " pour " + String(f.periode).toLowerCase() : "") + ", d'un montant de " + euros(f.total_ttc) + " TTC.\n\nBelle journée,";
  }
  function relireEtEnvoyer(f) {
    var a = el("input", { type: "email", value: adresseFacturation(f), "aria-label": "Destinataire", placeholder: "adresse de facturation" });
    var objet = el("input", { type: "text", value: objetMail(f, false), "aria-label": "Objet" });
    var msg = el("textarea", { rows: 7, "aria-label": "Message" }); msg.value = texteMail(f);
    St.fenetre({ titre: "Facture " + (f.numero || "") + " · " + espaceNom(f), classe: "large", sous: "Le mail part depuis votre boîte Gmail, avec votre signature et le PDF de la facture.",
      corps: [el("label", { class: "champ" }, [el("span", { text: "À" }), a]), el("label", { class: "champ" }, [el("span", { text: "Objet" }), objet]),
        el("label", { class: "champ" }, [el("span", { text: "Message" }), msg]),
        el("p", { class: "aide" }, [St.icone("brief"), " ", el("button", { type: "button", class: "btn-texte petit", text: nomPdf(f), onclick: function () { pdfDe(f).then(function (b) { var u = URL.createObjectURL(b); window.open(u, "_blank"); setTimeout(function () { URL.revokeObjectURL(u); }, 300000); }, function (e) { St.signaler(e.message, true); }); } })])],
      actions: [{ texte: "Plus tard" }, { texte: "Envoyer", principal: true, action: function (fermer) {
        var dest = a.value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(dest)) { a.focus(); return St.signaler("Indiquez l'adresse de la cliente", true); }
        var E = St.aides.echapper, sg = St.signatures ? St.signatures() : null, sig = sg && sg.liste.filter(function (x) { return x.id === sg.nouveau; })[0];
        var html = msg.value.split(/\n{2,}/).map(function (p) { return "<p>" + E(p).replace(/\n/g, "<br>") + "</p>"; }).join("") + (sig ? '<p><br></p><div class="signature-mail">-- <br>' + sig.html + "</div>" : "");
        fermer();
        if (St.X.demo) { St.maj("factures", f.id, { envoyee_le: new Date().toISOString() }).then(function () { St.signaler("Démonstration : rien n'est envoyé"); St.dessiner(false); }); return; }
        St.signaler("Envoi de la facture…");
        pdfDe(f).then(base64).then(function (c) {
          return St.appel("messagerie", { action: "envoyer", mode: "nouveau", a: dest, objet: objet.value.trim() || objetMail(f, false), html: html, pieces: [{ nom: nomPdf(f), type: "application/pdf", contenu: c }] });
        }).then(function () { return St.maj("factures", f.id, { envoyee_le: new Date().toISOString() }); })
          .then(function () { St.signaler("Facture " + (f.numero || "") + " envoyée à " + dest); St.dessiner(false); }, function (e) { St.signaler("Envoi impossible : " + e.message, true); });
      } }] });
  }
  function blocPretes() {
    var fs = facturesPretes(); if (!fs.length) return null;
    return el("section", { class: "bloc alerte" }, [
      el("header", {}, [el("h2", { text: "Factures à envoyer" }), el("span", { class: "compte", text: String(fs.length) })]),
      el("p", { class: "aide", text: "Ces factures sont arrivées avec leur PDF. Le mail est prêt : relisez-le, puis envoyez-le." }),
      el("ul", { class: "liste-compta" }, fs.map(function (f) {
        var adr = adresseFacturation(f);
        return el("li", {}, [el("span", { text: "Facture " + f.numero + " · " + espaceNom(f) }), el("small", { class: adr ? "" : "alerte-texte", text: adr || "pas d'adresse de facturation" }),
          el("b", { class: "mono", text: euros(f.total_ttc) }),
          el("span", { class: "actions-ligne" }, [el("button", { type: "button", class: "btn-plein petit", onclick: function () { relireEtEnvoyer(f); } }, [St.icone("envoyer"), "Relire et envoyer"])])]);
      }))]);
  }
  function emettreEtEnvoyer(liste) {
    var sans = liste.filter(function (f) { return !adresseFacturation(f); });
    St.fenetre({ titre: "Émettre et envoyer " + (liste.length > 1 ? liste.length + " factures" : "la facture") + " ?", classe: "large",
      sous: "Chaque facture reçoit son numéro (elle ne se modifie plus ensuite), puis part depuis votre boîte Gmail avec son PDF.",
      corps: [el("ul", { class: "liste-compta" }, liste.map(function (f) { var a = adresseFacturation(f); return el("li", {}, [el("span", { text: espaceNom(f) }), el("small", { class: a ? "" : "alerte-texte", text: a || "pas d'adresse : ignorée" }), el("b", { class: "mono", text: euros(f.total_ttc) })]); })),
        sans.length ? el("p", { class: "aide", text: "Ajoutez l'adresse de facturation dans la fiche du client pour l'inclure." }) : null],
      actions: [{ texte: "Annuler" }, { texte: "Émettre et envoyer", principal: true, action: function (fermer) {
        fermer();
        var ok = 0, erreurs = [], auj = new Date(), ech = St.iso(St.ajouterJours(auj, 30));
        liste.filter(function (f) { return adresseFacturation(f); }).reduce(function (suite, f) {
          return suite.then(function () {
            var emise = f.statut === "brouillon" ? St.maj("factures", f.id, { statut: "emise", date_facture: St.iso(auj), echeance: f.echeance || ech }).then(function (x) { if (x) Object.assign(f, x); }) : Promise.resolve();
            return emise.then(function () { return envoyer(f, false); }).then(function () { ok++; St.signaler("Facture " + (f.numero || "") + " envoyée à " + espaceNom(f)); }, function (e) { erreurs.push(espaceNom(f) + " : " + e.message); });
          });
        }, Promise.resolve()).then(function () {
          St.signaler(ok + " facture" + (ok > 1 ? "s" : "") + " envoyée" + (ok > 1 ? "s" : "") + (erreurs.length ? " · " + erreurs.join(" ; ") : ""), !!erreurs.length);
          St.dessiner(false);
        });
      } }] });
  }

  // ---------- Suivi : émises non payées ----------
  function blocSuivi() {
    var auj = St.iso(new Date());
    var fs = S.factures.filter(function (f) { return f.statut === "emise"; }).sort(function (a, b) { return String(a.echeance || "").localeCompare(String(b.echeance || "")); });
    var du = arrondi(fs.reduce(function (s, f) { return s + (+f.total_ttc || 0); }, 0));
    return el("section", { class: "bloc" }, [
      el("header", {}, [el("h2", { text: "À encaisser" }), el("span", { class: "compte", text: fs.length ? fs.length + " · " + euros(du) : "0" })]),
      fs.length ? el("div", { class: "table-defile" }, [el("table", { class: "table-chiffres pieces" }, [
        el("thead", {}, [el("tr", {}, [el("th", { text: "N°" }), el("th", { text: "Client" }), el("th", { text: "Échéance" }), el("th", { class: "n", text: "TTC" }), el("th", { text: "Suivi" }), el("th", { text: "" })])]),
        el("tbody", {}, fs.map(function (f) {
          var retard = f.echeance && f.echeance < auj ? Math.round((new Date(auj) - new Date(f.echeance)) / 86400000) : 0;
          var suivi = retard ? "En retard de " + retard + " j" : f.envoyee_le ? "Envoyée le " + St.fmt(f.envoyee_le, { day: "numeric", month: "short" }) : "Pas encore envoyée";
          if (f.relancee_le) suivi += " · relancée le " + St.fmt(f.relancee_le, { day: "numeric", month: "short" });
          return el("tr", { class: retard ? "en-retard" : "" }, [el("td", { class: "mono", text: String(f.numero || "—") }), el("td", { text: espaceNom(f) }),
            el("td", { class: "mono", text: f.echeance ? St.fmt(f.echeance + "T12:00:00", { day: "numeric", month: "short" }) : "—" }), el("td", { class: "n", text: euros(f.total_ttc) }),
            el("td", {}, [el("span", { class: "etat-piece" + (retard ? " e-retard" : " e-emise"), text: suivi })]),
            el("td", { class: "actions-ligne" }, [
              !f.envoyee_le ? el("button", { type: "button", class: "btn-texte", text: "Envoyer", onclick: function () { action(f, false); } }) : null,
              retard || f.envoyee_le ? el("button", { type: "button", class: "btn-texte", text: "Relancer", onclick: function () { action(f, true); } }) : null,
              el("button", { type: "button", class: "btn-texte", text: "Payée", onclick: function () { payee(f); } })])]);
        }))])]) : St.vide("Tout est encaissé.")
    ]);
  }
  function action(f, relance) {
    var a = adresseFacturation(f);
    St.aides.confirmer(relance ? "Relancer " + espaceNom(f) + " ?" : "Envoyer la facture " + (f.numero || "") + " ?", (a ? "À " + a + ", " : "") + "depuis votre boîte Gmail, PDF joint.", relance ? "Relancer" : "Envoyer", function () {
      envoyer(f, relance).then(function () { St.signaler(relance ? "Relance envoyée" : "Facture envoyée"); St.dessiner(false); }, function (e) { St.signaler(e.message, true); });
    });
  }
  function payee(f, jour, op) {
    var champs = { statut: "payee", payee_le: jour || St.iso(new Date()) };
    return St.maj("factures", f.id, champs).then(function () {
      if (op) return St.maj("banque_operations", op.id, { facture_id: f.id, categorie: "client" });
    }).then(function () { St.signaler("Facture " + (f.numero || "") + " payée"); St.dessiner(false); });
  }

  // ---------- Compte pro (Revolut Business) ----------
  function blocBanque(m) {
    var li = S.banqueLiaisons[0], relie = !!(li && li.nom);
    var entree = el("input", { type: "file", accept: ".csv,text/csv", hidden: true, onchange: function () { importer(entree.files[0]); entree.value = ""; } });
    var boutonImport = el("button", { type: "button", class: relie || S.banqueOps.length ? "btn-texte bloc-lien" : "btn-plein", onclick: function () { entree.click(); } }, [St.icone("deposer"), "Importer un relevé Revolut"]);
    if (!relie && !S.banqueOps.length) return el("section", { class: "bloc compta-banque" }, [
      el("header", {}, [el("h2", { text: "Compte bancaire" })]),
      el("p", { class: "phrase", text: "Importez le relevé de votre compte Revolut : les virements de vos clients se rapprochent de vos factures, vos paiements URSSAF et impôts sont repérés." }),
      el("p", { class: "aide", text: "Dans l'application Revolut : Compte › … › Relevé › Excel (CSV), choisissez la période, puis glissez le fichier ici. À refaire chaque mois ; les opérations déjà importées ne sont pas doublées." }),
      el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [boutonImport, entree,
        el("button", { type: "button", class: "btn-texte", onclick: relierRevolut }, [St.icone("lien"), "J'ai un compte Revolut Business"])])]);
    var ops = S.banqueOps.filter(function (o) { return moisDe(o.date) === m; });
    var entrees = arrondi(ops.filter(function (o) { return +o.montant > 0; }).reduce(function (s, o) { return s + (+o.montant); }, 0));
    var sorties = arrondi(ops.filter(function (o) { return +o.montant < 0; }).reduce(function (s, o) { return s - (+o.montant); }, 0));
    var aRegler = S.factures.filter(function (f) { return f.statut === "emise"; });
    var sugg = function (o) {
      if (o.facture_id || !(+o.montant > 0)) return null;
      return aRegler.filter(function (f) { return Math.abs((+f.total_ttc || 0) - (+o.montant)) < 0.01; })[0] || null;
    };
    var cat = function (o) {
      if (o.categorie) return o.categorie;
      var t = ((o.libelle || "") + " " + (o.contrepartie || "") + " " + (o.reference || "")).toLowerCase();
      return /urssaf/.test(t) ? "urssaf" : /dgfip|tresor public|impots|impôts|tva/.test(t) ? "impots" : +o.montant > 0 ? "client" : "depense";
    };
    var NOMS = { client: "Client", urssaf: "URSSAF", tva: "TVA", impots: "Impôts", depense: "Dépense", perso: "Perso", virement: "Virement interne", autre: "Autre" };
    return el("section", { class: "bloc compta-banque" }, [
      el("header", {}, [el("h2", { text: relie ? li.nom : "Compte bancaire" }), el("span", { class: "compte", text: relie && li.derniere_synchro ? "à jour " + St.ilya(li.derniere_synchro) : derniereOp() }),
        boutonImport, entree,
        relie ? el("button", { type: "button", class: "btn-texte bloc-lien", onclick: synchroniser }, [St.icone("rafraichir"), "Actualiser"]) : null,
        relie && !St.X.demo ? el("button", { type: "button", class: "btn-icone petit", title: "Délier le compte", "aria-label": "Délier le compte", onclick: delier }, [St.icone("fermer")]) : null]),
      relie && li.derniere_erreur ? el("p", { class: "alerte-texte", text: "Dernière erreur : " + li.derniere_erreur }) : null,
      el("p", { class: "aide", text: "En " + nomMois(m, true) + " : " + euros(entrees) + " reçus, " + euros(sorties) + " dépensés." }),
      ops.length ? el("ul", { class: "liste-compta banque" }, ops.slice(0, 60).map(function (o) {
        var s = sugg(o), f = o.facture_id && S.factures.filter(function (x) { return x.id === o.facture_id; })[0], c = cat(o);
        return el("li", {}, [el("span", { class: "mono", text: St.fmt(o.date, { day: "numeric", month: "short" }) }),
          el("span", { class: "banque-libelle" }, [el("b", { text: o.contrepartie || o.libelle || "Opération" }), o.reference ? el("small", { text: o.reference }) : null]),
          el("select", { class: "petit", "aria-label": "Catégorie", onchange: function (ev) { St.maj("banque_operations", o.id, { categorie: ev.target.value }); } },
            Object.keys(NOMS).map(function (k) { return el("option", { value: k, selected: k === c, text: NOMS[k] }); })),
          el("b", { class: "mono " + (+o.montant > 0 ? "positif" : ""), text: (+o.montant > 0 ? "+" : "") + euros(o.montant) }),
          f ? el("small", { class: "etiquette-partage", text: "Facture " + (f.numero || "") }) : s ? el("button", { type: "button", class: "btn-texte petit", onclick: function () { payee(s, String(o.date).slice(0, 10), o); } }, [St.icone("valider"), "Facture " + (s.numero || "") + " · " + espaceNom(s)]) : el("span")]);
      })) : St.vide("Aucune opération ce mois-ci.")
    ]);
  }
  function derniereOp() { var d = S.banqueOps.map(function (o) { return o.date; }).sort().pop(); return d ? "jusqu'au " + St.fmt(d, { day: "numeric", month: "short" }) : ""; }

  // ---------- Import du relevé Revolut (CSV de l'application, en français ou en anglais) ----------
  function lireCsv(texte) {
    var lignes = [], champ = "", ligne = [], q = false;
    texte = texte.replace(/^\ufeff/, "");
    var sep = (texte.split("\n")[0].match(/;/g) || []).length > (texte.split("\n")[0].match(/,/g) || []).length ? ";" : ",";
    for (var i = 0; i < texte.length; i++) {
      var c = texte[i];
      if (q) { if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; } else if (c === '"') q = false; else champ += c; }
      else if (c === '"') q = true;
      else if (c === sep) { ligne.push(champ); champ = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && texte[i + 1] === "\n") i++; ligne.push(champ); champ = ""; if (ligne.some(function (x) { return x.trim(); })) lignes.push(ligne); ligne = []; }
      else champ += c;
    }
    ligne.push(champ); if (ligne.some(function (x) { return x.trim(); })) lignes.push(ligne);
    return lignes;
  }
  function nombre(x) { x = String(x || "").replace(/\s|\u00a0|\u202f/g, ""); if (/,\d{1,2}$/.test(x)) x = x.replace(/\./g, "").replace(",", "."); return parseFloat(x) || 0; }
  function empreinte(t) { return crypto.subtle.digest("SHA-1", new TextEncoder().encode(t)).then(function (h) { return Array.from(new Uint8Array(h)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join(""); }); }
  function importer(fichier) {
    if (!fichier) return;
    var r = new FileReader();
    r.onload = function () {
      var t = lireCsv(String(r.result)); if (t.length < 2) return St.signaler("Fichier vide ou illisible", true);
      var tete = t[0].map(function (x) { return x.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); });
      var col = function () { for (var i = 0; i < arguments.length; i++) { var k = tete.indexOf(arguments[i]); if (k >= 0) return k; } return -1; };
      var c = { type: col("type"), debut: col("started date", "date de debut"), fin: col("completed date", "date de fin", "date de realisation"), desc: col("description"),
        montant: col("amount", "montant"), frais: col("fee", "frais"), devise: col("currency", "devise"), etat: col("state", "etat"), solde: col("balance", "solde") };
      if (c.montant < 0 || (c.fin < 0 && c.debut < 0)) return St.signaler("Ce fichier ne ressemble pas à un relevé Revolut (colonnes Date et Montant introuvables)", true);
      var lignes = t.slice(1).filter(function (l) { var e = c.etat >= 0 ? (l[c.etat] || "").toLowerCase() : ""; return !/revert|declin|fail|annul|refus|echou|échou/.test(e); });
      Promise.all(lignes.map(function (l) {
        var quand = (l[c.fin] || l[c.debut] || "").trim(), d = new Date(quand.replace(" ", "T"));
        if (isNaN(d)) return null;
        var montant = arrondi(nombre(l[c.montant]) - (c.frais >= 0 ? nombre(l[c.frais]) : 0)), desc = (l[c.desc] || "").trim();
        var cle = [quand, montant, desc, c.solde >= 0 ? l[c.solde] : ""].join("|");
        return empreinte(cle).then(function (h) {
          return { id: "csv:" + h, date: d.toISOString(), montant: montant, devise: (c.devise >= 0 && l[c.devise]) || "EUR", libelle: desc, contrepartie: desc,
            type: c.type >= 0 ? (l[c.type] || "").toLowerCase() : null, etat: c.etat >= 0 ? (l[c.etat] || "").toLowerCase() : null, solde_apres: c.solde >= 0 && l[c.solde] ? nombre(l[c.solde]) : null };
        });
      })).then(function (ops) {
        ops = ops.filter(Boolean);
        var deja = {}; S.banqueOps.forEach(function (o) { deja[o.id] = true; });
        var nouvelles = ops.filter(function (o) { if (deja[o.id]) return false; deja[o.id] = true; return true; });
        if (!nouvelles.length) return St.signaler("Rien de nouveau : ces " + ops.length + " opérations sont déjà importées");
        if (St.X.demo) { S.banqueOps = nouvelles.concat(S.banqueOps); St.signaler(nouvelles.length + " opérations importées (démonstration)"); St.dessiner(false); return; }
        var lots = []; for (var i = 0; i < nouvelles.length; i += 500) lots.push(nouvelles.slice(i, i + 500));
        lots.reduce(function (p, lot) { return p.then(function () { return St.X.db.from("banque_operations").upsert(lot, { onConflict: "id", ignoreDuplicates: true }).then(function (x) { if (x.error) throw x.error; }); }); }, Promise.resolve())
          .then(function () { St.signaler(nouvelles.length + " opération" + (nouvelles.length > 1 ? "s" : "") + " importée" + (nouvelles.length > 1 ? "s" : "")); return St.charger(["banque_operations"]); })
          .then(function () { St.dessiner(false); }, function (e) { St.signaler("Import impossible : " + e.message, true); });
      });
    };
    r.readAsText(fichier);
  }
  function synchroniser() {
    if (St.X.demo) return St.signaler("Démonstration : rien à actualiser");
    St.signaler("Lecture du compte…");
    St.appel("banque", { action: "synchro" }).then(function (r) { St.signaler((r.nouvelles || 0) + " nouvelle" + ((r.nouvelles || 0) > 1 ? "s" : "") + " opération" + ((r.nouvelles || 0) > 1 ? "s" : "")); return St.charger(["banque_operations", "banque_liaisons"]); })
      .then(function () { St.dessiner(false); }, function (e) { St.signaler(e.message, true); });
  }
  // Liaison : une clé API Revolut en lecture seule, créée par Lili dans la console API de Revolut, collée ici
  function relierRevolut() {
    if (St.X.demo) return St.signaler("Démonstration : la liaison se fait sur le vrai studio", true);
    var cle = el("input", { type: "password", autocomplete: "off", placeholder: "r_prod_…", "aria-label": "Clé API Revolut" });
    St.fenetre({ titre: "Relier Revolut Business", classe: "large", sous: "Lecture seule : le studio voit vos comptes et vos opérations, il ne peut faire aucun paiement.", corps: [
      el("ol", { class: "etapes-liaison" }, [
        el("li", {}, ["Sur ordinateur, ouvrez Revolut Business, puis la console API : ", el("a", { href: "https://business.revolut.com/settings/api", target: "_blank", rel: "noopener", text: "Paramètres › API" }), "."]),
        el("li", {}, ["Créez une clé API (nom : « Studio Lili ») et ne cochez que ", el("b", { text: "Accounts : Read" }), " et ", el("b", { text: "Transactions : Read" }), ". Surtout pas de droit de paiement."]),
        el("li", {}, ["Copiez la clé et collez-la ici :", cle]),
        el("li", {}, ["« Relier » vérifie la clé et lit vos opérations des quatre derniers mois. Ensuite, le compte se met à jour tout seul toutes les heures."])])],
      actions: [{ texte: "Annuler" }, { texte: "Relier", principal: true, action: function (fermer) {
        var v = cle.value.trim(); if (v.length < 20) { cle.focus(); return St.signaler("Collez la clé API donnée par Revolut", true); }
        St.signaler("Vérification de la clé…");
        St.appel("banque", { action: "relier", cle: v }).then(function (r) {
          fermer(); St.signaler("Compte relié : " + (r.nouvelles || 0) + " opérations lues");
          return St.charger(["banque_liaisons", "banque_operations"]).then(function () { St.dessiner(false); });
        }, function (e) { St.signaler(e.message, true); });
      } }] });
  }
  function delier() {
    St.aides.confirmer("Délier le compte Revolut ?", "Le studio oublie la clé ; les opérations déjà lues restent. Pensez aussi à supprimer la clé dans Revolut.", "Délier", function () {
      St.appel("banque", { action: "delier" }).then(function () { return St.charger(["banque_liaisons"]); }).then(function () { St.dessiner(false); }, function (e) { St.signaler(e.message, true); });
    });
  }

  // ---------- Réglages : taux, plafond, régime de TVA ; TVA déductible du mois ----------
  function reglagesCompta() {
    var c = cfg(), A = St.aides;
    var t = A.texte(c.taux_cotisations, { type: "number", attrs: { step: "0.1", min: 0 } }), cfp = A.texte(c.taux_cfp, { type: "number", attrs: { step: "0.01", min: 0 } });
    var vl = el("input", { type: "checkbox", checked: !!c.versement_liberatoire }), tvl = A.texte(c.taux_vl, { type: "number", attrs: { step: "0.1", min: 0 } });
    var plafond = A.texte(c.plafond, { type: "number", attrs: { step: "100", min: 0 } });
    // TVA et CFE : montants demandés par les impôts (avis d'acompte, avis de CFE), sinon estimation
    var f = fiscal(c), an = new Date().getFullYear(), nombre = function (v, pas) { return A.texte(v === undefined || v === null ? "" : v, { type: "number", attrs: { step: pas || "1", min: 0 } }); };
    var jourTva = A.texte(f.jour_tva, { type: "number", attrs: { min: 1, max: 28 } }), jourCfe = A.texte(f.jour_cfe, { type: "number", attrs: { min: 1, max: 28 } });
    var passage = nombre(f.passage_trimestriel), cfe = nombre(f.cfe), dues = [an - 1, an].map(function (a) { return { a: String(a), champ: nombre(f.tva_due[a], "0.01") }; });
    var aVenir = echeancesAnnee(an, c).concat(echeancesAnnee(an + 1, c)).filter(function (x) { return !/-cfe$/.test(x.cle) && x.date >= St.debutJour(new Date()); })
      .map(function (x) { return { x: x, champ: A.texte(f.montants[x.cle] !== undefined ? f.montants[x.cle] : "", { type: "number", attrs: { step: "0.01", min: 0, placeholder: x.montant != null ? "≈ " + arrondi(x.montant) + " (estimé)" : "" } }) }; });
    var cfeNotees = [an, an + 1].map(function (a) { return { cle: a + "-cfe", a: a, champ: A.texte(f.montants[a + "-cfe"] !== undefined ? f.montants[a + "-cfe"] : "", { type: "number", attrs: { step: "1", min: 0, placeholder: "montant de l'avis" } }) }; });
    St.fenetre({ titre: "Taux, TVA et CFE", sous: "Micro-entreprise, activité libérale. Vérifiez ces taux chaque année sur le site de l'URSSAF.", corps: [
      el("div", { class: "deux-colonnes" }, [A.champ("Cotisations sociales (%)", t), A.champ("Formation professionnelle (%)", cfp)]),
      el("label", { class: "case-option" }, [vl, el("span", {}, [el("b", { text: "Versement libératoire de l'impôt" }), el("small", { text: "Si vous l'avez choisi : l'impôt sur le revenu est payé avec les cotisations." })])]),
      el("div", { class: "deux-colonnes" }, [A.champ("Taux du versement libératoire (%)", tvl), A.champ("Plafond de chiffre d'affaires (€)", plafond)]),
      el("h3", { text: "TVA et CFE" }),
      el("p", { class: "aide", text: "Régime réel simplifié jusqu'en " + ((+f.passage_trimestriel || 2027) - 1) + " : acompte en juillet (55 % de la TVA de l'année d'avant), acompte en décembre (40 %), solde avec la déclaration annuelle début mai. Ensuite, une déclaration par trimestre. Un rappel arrive 7 jours puis 1 jour avant chaque paiement." }),
      el("div", { class: "deux-colonnes" }, [A.champ("Jour limite de la TVA", jourTva), A.champ("Déclaration par trimestre à partir de", passage)]),
      el("div", { class: "deux-colonnes" }, dues.map(function (d) { return A.champ("TVA due pour " + d.a + " (€, si connue)", d.champ); })),
      el("p", { class: "aide", text: "Montants demandés par les impôts (laisser vide pour l'estimation du studio) :" }),
      el("div", { class: "deux-colonnes" }, aVenir.map(function (l) { return A.champ(l.x.titre + " · " + St.fmt(l.x.date, { day: "numeric", month: "short", year: "numeric" }), l.champ); })),
      el("div", { class: "deux-colonnes" }, [A.champ("CFE : jour limite en décembre", jourCfe), A.champ("CFE habituelle (€)", cfe)]),
      el("div", { class: "deux-colonnes" }, cfeNotees.map(function (l) { return A.champ("CFE " + l.a + " (€)", l.champ); }))],
      actions: [{ texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
        var v = Object.assign({}, reglage("compta"), { taux_cotisations: +t.value || 0, taux_cfp: +cfp.value || 0, versement_liberatoire: vl.checked, taux_vl: +tvl.value || 0, plafond: +plafond.value || 0 });
        var nf = Object.assign({}, (reglage("compta").fiscal || {}), { jour_tva: Math.min(28, Math.max(1, +jourTva.value || 15)), jour_cfe: Math.min(28, Math.max(1, +jourCfe.value || 15)),
          passage_trimestriel: +passage.value || 2027, cfe: +cfe.value || 0 });
        var lu = function (ch) { var t = String(ch.value).trim().replace(",", "."); return t === "" ? null : arrondi(t); };
        nf.montants = Object.assign({}, nf.montants || {}); nf.tva_due = Object.assign({}, nf.tva_due || {});
        aVenir.forEach(function (l) { var x = lu(l.champ); if (x === null) delete nf.montants[l.x.cle]; else nf.montants[l.x.cle] = x; });
        cfeNotees.forEach(function (l) { var x = lu(l.champ); if (x === null) delete nf.montants[l.cle]; else nf.montants[l.cle] = x; });
        dues.forEach(function (d) { var x = lu(d.champ); if (x === null) delete nf.tva_due[d.a]; else nf.tva_due[d.a] = x; });
        v.fiscal = nf;
        St.enregistrer("reglages", { cle: "compta", valeur: v, modifie_le: new Date().toISOString() }).then(function () { fermer(); St.dessiner(false); });
      } }] });
  }
  // Le chiffre encaissé HT de chaque mois, noté à la main (mois d'avant le studio) ; vide = les factures payées
  function chiffreParMois(annee) {
    var A = St.aides, saisi = cfg().ca_saisi || {};
    var champs = MOIS.map(function (n, i) {
      var mm = annee + "-" + String(i + 1).padStart(2, "0"), f = encaisseesDu(mm).reduce(function (s, x) { return s + (+x.total_ht || 0); }, 0);
      return { mm: mm, nom: n, champ: A.texte(saisi[mm] !== undefined && saisi[mm] !== null ? saisi[mm] : "", { type: "number", attrs: { step: "0.01", min: 0, placeholder: arrondi(f) + " (factures)" } }) };
    });
    St.fenetre({ titre: "Chiffre encaissé " + annee, sous: "Le chiffre d'affaires HT encaissé chaque mois. Laissez vide pour prendre les factures payées ce mois-là.", corps: [
      el("div", { class: "deux-colonnes" }, champs.map(function (l) { return A.champ(l.nom.charAt(0).toUpperCase() + l.nom.slice(1), l.champ); }))],
      actions: [{ texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
        var v = Object.assign({}, reglage("compta")); v.ca_saisi = Object.assign({}, v.ca_saisi || {});
        champs.forEach(function (l) { var t = String(l.champ.value).trim(); if (t === "") delete v.ca_saisi[l.mm]; else v.ca_saisi[l.mm] = arrondi(t.replace(",", ".")); });
        St.enregistrer("reglages", { cle: "compta", valeur: v, modifie_le: new Date().toISOString() }).then(function () { fermer(); St.dessiner(false); });
      } }] });
  }
  function noterDeductible(m) {
    var c = cfg(), A = St.aides, champ = A.texte((c.deductible || {})[m] || "", { type: "number", attrs: { step: "0.01", min: 0 } });
    St.fenetre({ titre: "TVA déductible · " + nomMois(m), sous: "La TVA payée sur vos achats professionnels du mois (logiciels, matériel…), qui vient en moins de la TVA à reverser.", corps: [A.champ("TVA déductible (€)", champ)],
      actions: [{ texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
        var v = Object.assign({}, reglage("compta")); v.deductible = Object.assign({}, v.deductible || {}); v.deductible[m] = +champ.value || 0;
        St.enregistrer("reglages", { cle: "compta", valeur: v, modifie_le: new Date().toISOString() }).then(function () { fermer(); St.dessiner(false); });
      } }] });
  }
})(window.Studio);

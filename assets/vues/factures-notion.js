/* Tableau « Factures » de la Comptabilité, à l'identique de la base Factures du Notion de Lili (« Mon espace CM ›
   Facturation › Factures », relevée le 10/12/2026, demande d'Antonin : « un tableau strictement similaire »).
   - Mêmes colonnes, mêmes types et mêmes formules :
       N. Facture (texte), Client (titre), Viré (case), Date Facture (date), Période (choix), Facture PDF (fichier),
       Montant HT et Montant TTC (nombre en euros), Statut (choix), Payée le (date), Notes (texte, masquée),
       TVA Collectée (20%) = HT × 0,2 ; URSSAF (26.94%) = HT × 0,2694 ; À virer sur CJ = (TTC − HT × 0,2) − HT × 0,2694.
   - Mêmes vues : Default view (ordre de création), Toutes les factures (Date Facture décroissante), À encaisser
     (Statut = En attente, Date Facture croissante), Par mois (tableau groupé par Période), Vue cartes (galerie). Notion
     a deux vues « À encaisser » identiques : une seule ici. Les émojis des noms de vue ne sont pas repris (règle du studio).
   - Mêmes couleurs de choix (variables --nf-*, mode sombre compris).
   Données : la table factures du studio ; ce qu'elle n'a pas (client tel qu'écrit dans Notion, Période, Statut exact,
   Notes, nom du PDF) vient de la photo du lien Notion (notion_pages.valeurs, clés « _… », remplie par la fonction notion).
   Viré, Statut et Payée le se modifient dans le tableau ; la fonction notion ({action: factures}) les renvoie aussitôt
   vers Notion quand le renvoi est allumé (Réglages › Notion). */
(function (St) {
  "use strict";
  var el = St.el, S = St.S;
  var MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
  // Couleurs des choix, comme dans Notion
  var C_PERIODE = { "Janvier": "blue", "Février": "blue", "Mars": "green", "Avril": "green", "Mai": "green", "Juin": "yellow", "Juillet": "yellow", "Août": "orange", "Septembre": "orange", "Octobre": "red", "Novembre": "red", "Décembre": "purple" };
  var C_STATUT = { "Acquittée": "green", "En attente": "yellow", "En retard": "red", "Brouillon": "gray" };
  // Colonnes : [clé, nom, type]
  var COL = {
    numero: ["N. Facture", "texte"], client: ["Client", "titre"], viree: ["Viré", "case"], date: ["Date Facture", "date"], periode: ["Période", "choix"],
    pdf: ["Facture PDF", "fichier"], ht: ["Montant HT", "nombre"], ttc: ["Montant TTC", "nombre"], statut: ["Statut", "choix"], payee: ["Payée le", "date"],
    virer: ["À virer sur CJ", "formule"], tva: ["TVA Collectée (20%)", "formule"], urssaf: ["URSSAF (26.94%)", "formule"], notes: ["Notes", "texte"]
  };
  var VUES = [
    { id: "defaut", nom: "Default view", type: "table", cols: ["numero", "client", "viree", "date", "periode", "pdf", "ht", "ttc", "statut", "payee", "virer", "tva", "urssaf"], larges: { client: 280 } },
    { id: "toutes", nom: "Toutes les factures", type: "table", cols: ["client", "numero", "date", "periode", "ht", "ttc", "tva", "urssaf", "virer", "payee", "statut", "pdf"], tri: "date-desc" },
    { id: "encaisser", nom: "À encaisser", type: "table", cols: ["client", "date", "pdf", "ht", "ttc", "numero", "notes"], tri: "date-asc", filtre: function (x) { return x.statut === "En attente"; } },
    { id: "mois", nom: "Par mois", type: "tableau" },
    { id: "cartes", nom: "Vue cartes", type: "galerie", tri: "date-desc" }
  ];
  var VAL = null, chargement = null, recherche = "", envoi = null;

  // ---------- Données ----------
  function valeurs() {
    if (VAL) return VAL;
    if (St.X.demo) { VAL = {}; return VAL; }
    if (!chargement) chargement = St.X.db.from("notion_pages").select("cible_id, valeurs").eq("cible", "facture").then(function (r) {
      VAL = {}; (r.data || []).forEach(function (l) { if (l.cible_id) VAL[l.cible_id] = l.valeurs || {}; });
      St.dessiner(false);
    }, function () { VAL = {}; });
    return {};
  }
  function simple(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function arr(x, n) { var p = Math.pow(10, n || 9); return Math.round(x * p) / p; }
  function ligne(f, V) {
    var v = V[f.id] || {}, e = f.espace_id && St.espace(f.espace_id), pr = e && St.prive ? (St.prive(e.id) || {}) : {};
    var ht = f.total_ht != null ? +f.total_ht : null, ttc = f.total_ttc != null ? +f.total_ttc : null;
    var mois = v._periode || (String(f.periode || "").split(" ")[0] || "");
    // Période : celle de Notion, sinon le mois écrit dans la période du studio (« Décembre 2026 »), sinon le mois de la facture
    mois = MOIS.filter(function (m) { return simple(m) === simple(mois); })[0] || (f.date_facture ? MOIS[+String(f.date_facture).slice(5, 7) - 1] : "");
    var statut = f.statut === "payee" ? "Acquittée" : f.statut === "brouillon" ? "Brouillon" : (v._statut === "En retard" ? "En retard" : "En attente");
    var client = v._client || pr.raison_sociale || (e ? e.nom : String(f.objet || "").split(" · ")[1] || "Sans client");
    if (St.X.demo && !v._client) client = client.toUpperCase();
    return { f: f, id: f.id, numero: f.numero != null ? String(f.numero) : "", client: client, viree: !!f.viree, date: f.date_facture || null, periode: mois, statut: statut,
      // PDF : celui de Tiime (copié depuis Notion ou joint ici) ; une facture faite dans le studio a son PDF fabriqué par le studio
      pdf: f.pdf_path ? (v._pdf || "Facture_" + String(f.numero || "").padStart(6, "0") + ".pdf") : (V[f.id] || /^facture:/.test(f.notion_id || "")) ? "" : f.numero ? "Facture_" + String(f.numero).padStart(6, "0") + ".pdf" : "", ht: ht, ttc: ttc, payee: f.payee_le || null, notes: v._notes || "",
      tva: ht != null ? arr(ht * 0.2) : null, urssaf: ht != null ? arr(ht * 0.2694) : null, virer: ht != null && ttc != null ? arr((ttc - ht * 0.2) - ht * 0.2694) : null };
  }
  function lignes() {
    var V = valeurs();
    return S.factures.filter(function (f) { return f.statut !== "annulee"; })
      .sort(function (a, b) { return (a.numero == null) - (b.numero == null) || (+a.numero || 0) - (+b.numero || 0) || String(a.cree_le || "").localeCompare(String(b.cree_le || "")); })
      .map(function (f) { return ligne(f, V); });
  }

  // ---------- Affichage des valeurs, comme Notion ----------
  function euros(x) { return x == null ? "" : new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(x) + " €"; }
  function nombre(x) { return x == null ? "" : String(x).replace(".", ","); }   // formules : nombre brut, sans séparateur de milliers
  function date(d) { return d ? St.fmt(String(d).slice(0, 10) + "T12:00:00", { day: "numeric", month: "long", year: "numeric" }) : ""; }
  function pastille(texte, couleur) { return texte ? el("span", { class: "nf-choix", "data-c": couleur || "gray", text: texte }) : null; }
  function icoType(t) {
    var g = { titre: "Aa", texte: "≡", nombre: "#", formule: "Σ" }[t];
    if (g) return el("span", { class: "nf-type", "aria-hidden": "true", text: g });
    if (t === "case") return el("span", { class: "nf-type nf-type-case", "aria-hidden": "true" });
    if (t === "date") return el("span", { class: "nf-type", "aria-hidden": "true" }, [St.icone("calendrier")]);
    if (t === "choix") return el("span", { class: "nf-type nf-type-choix", "aria-hidden": "true" });
    return el("span", { class: "nf-type", "aria-hidden": "true" }, [St.icone("lien")]);
  }

  // ---------- Modifications (Viré, Statut, Payée le) ----------
  function changer(x, champs) {
    return St.maj("factures", x.id, champs).then(function (r) {
      if (!r) return;
      St.dessiner(false);
      if (St.X.demo) return;
      // Renvoi vers Notion : on attend que les clics se calment
      clearTimeout(envoi);
      envoi = setTimeout(function () {
        St.appel("notion", { action: "factures" }).then(function (rep) {
          if (rep && rep.refus) St.signaler(rep.refus, true);
          VAL = null; chargement = null; St.dessiner(false);
        }, function () { /* le passage des 15 minutes rattrapera */ });
      }, 1500);
    });
  }
  function caseViree(x) {
    return el("input", { type: "checkbox", class: "nf-case", checked: x.viree, "aria-label": "Viré · facture " + x.numero, onclick: function (ev) { ev.stopPropagation(); },
      onchange: function (ev) { changer(x, { viree: ev.target.checked }); } });
  }
  function choixStatut(x) {
    var noms = x.statut === "Brouillon" ? ["Brouillon"] : ["Acquittée", "En attente"];
    if (x.statut === "En retard") noms.push("En retard");
    var s = el("select", { class: "nf-choix nf-select", "data-c": C_STATUT[x.statut], "aria-label": "Statut · facture " + x.numero, onclick: function (ev) { ev.stopPropagation(); },
      onchange: function (ev) {
        var v = ev.target.value;
        if (v === "Acquittée") changer(x, { statut: "payee", payee_le: x.payee || St.iso(new Date()) });
        else if (v === "En attente") changer(x, { statut: "emise", payee_le: null });
      } }, noms.map(function (n) { return el("option", { value: n, selected: n === x.statut, text: n }); }));
    if (x.statut === "Brouillon") s.disabled = true;
    return s;
  }
  // Payée le : la date écrite comme Notion ; un clic ouvre le calendrier du navigateur
  function datePayee(x) {
    var champ = el("input", { type: "date", class: "nf-date-cache", tabindex: -1, "aria-hidden": "true", value: x.payee ? String(x.payee).slice(0, 10) : "",
      onchange: function (ev) { var d = ev.target.value || null; changer(x, d ? { payee_le: d, statut: x.f.statut === "brouillon" ? "brouillon" : "payee" } : { payee_le: null }); } });
    return el("span", { class: "nf-date" }, [champ, el("button", { type: "button", class: "nf-date-texte", "aria-label": "Payée le · facture " + x.numero + (x.payee ? " : " + date(x.payee) : ""), onclick: function (ev) {
      ev.stopPropagation();
      try { champ.showPicker(); } catch (e) { champ.removeAttribute("tabindex"); champ.classList.add("visible"); champ.focus(); }
    } }, [x.payee ? date(x.payee) : "\u00a0"])]);
  }
  function ouvrirPdf(x, ev) {
    if (ev) ev.stopPropagation();
    if (x.f.pdf_path) {
      if (St.X.demo) return St.signaler("Démonstration : pas de PDF", true);
      var w = window.open("", "_blank");
      St.X.db.storage.from("livrables").createSignedUrl(x.f.pdf_path, 600).then(function (r) {
        if (r.error || !r.data) { if (w) w.close(); St.signaler("PDF introuvable", true); return; }
        if (w) w.location = r.data.signedUrl; else location.href = r.data.signedUrl;
      });
    } else St.ouvrirPdfPiece("factures", x.f);
  }
  function fichier(x) {
    if (x.pdf) return el("button", { type: "button", class: "nf-fichier", title: x.pdf, onclick: function (ev) { ouvrirPdf(x, ev); } }, [St.icone("brief"), el("span", { text: x.pdf })]);
    if (!x.f.numero || x.statut === "Brouillon") return null;
    // Pas encore de PDF : on joint celui de Tiime ici ; le mail à la cliente est alors prêt dans « Factures à envoyer »
    var entree = el("input", { type: "file", accept: "application/pdf,.pdf", hidden: true, onchange: function () { joindre(x, entree.files[0]); entree.value = ""; } });
    return el("span", {}, [entree, el("button", { type: "button", class: "nf-nouvelle nf-joindre", onclick: function (ev) { ev.stopPropagation(); entree.click(); } }, [St.icone("plus"), "Joindre le PDF"])]);
  }
  function joindre(x, f) {
    if (!f) return;
    if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) return St.signaler("Choisissez le PDF de la facture", true);
    if (St.X.demo) { St.maj("factures", x.id, { pdf_path: "demo/factures/" + x.f.numero + ".pdf" }).then(function () { St.signaler("PDF joint (démonstration)"); St.dessiner(false); }); return; }
    var chemin = (x.f.espace_id || "sans-espace") + "/factures/" + x.f.numero + ".pdf";
    St.signaler("Envoi du PDF…");
    St.X.db.storage.from("livrables").upload(chemin, f, { contentType: "application/pdf", upsert: true }).then(function (r) {
      if (r.error) throw r.error;
      return St.maj("factures", x.id, { pdf_path: chemin });
    }).then(function () { St.signaler("PDF joint : le mail à la cliente est prêt dans « Factures à envoyer »"); St.dessiner(false); }, function (e) { St.signaler("PDF non joint : " + e.message, true); });
  }

  // Une facture ouverte, comme une page Notion : toutes ses propriétés
  function ouvrir(x) {
    if (x.f.statut === "brouillon") return St.aides.editerPiece("factures", x.f);
    var props = ["numero", "viree", "date", "periode", "pdf", "ht", "ttc", "statut", "payee", "virer", "tva", "urssaf", "notes"];
    St.fenetre({ titre: x.client, classe: "large nf-page", corps: [el("dl", { class: "nf-proprietes" }, props.map(function (k) {
      return [el("dt", {}, [icoType(COL[k][1]), COL[k][0]]), el("dd", {}, [cellule(x, k, true) || el("span", { class: "nf-vide", text: "Vide" })])];
    }).reduce(function (a, b) { return a.concat(b); }, []))],
      actions: [{ texte: "Fermer" }, { texte: "Ouvrir le PDF", principal: true, action: function (fermer) { fermer(); ouvrirPdf(x); } }] });
  }

  function cellule(x, k, page) {
    switch (k) {
      case "numero": return el("span", { text: x.numero });
      case "client": return page ? el("b", { text: x.client }) : el("button", { type: "button", class: "nf-titre", onclick: function () { ouvrir(x); } }, [St.icone("brief"), el("span", { text: x.client })]);
      case "viree": return caseViree(x);
      case "date": return el("span", { text: date(x.date) });
      case "periode": return pastille(x.periode, C_PERIODE[x.periode]);
      case "pdf": return fichier(x);
      case "ht": case "ttc": return el("span", { text: euros(x[k]) });
      case "statut": return choixStatut(x);
      case "payee": return datePayee(x);
      case "virer": case "tva": case "urssaf": return el("span", { text: nombre(x[k]) });
      case "notes": return el("span", { text: x.notes });
    }
    return null;
  }

  // ---------- Les vues ----------
  function trier(liste, tri) {
    if (!tri) return liste;
    var sens = tri === "date-desc" ? -1 : 1;
    return liste.slice().sort(function (a, b) { if (!a.date) return 1; if (!b.date) return -1; return sens * a.date.localeCompare(b.date); });
  }
  function nouvelle() { St.aides.editerPiece("factures", {}); }
  function table(v, liste) {
    var DROITE = { ht: 1, ttc: 1, virer: 1, tva: 1, urssaf: 1 };
    return el("div", { class: "nf-defile" }, [el("table", { class: "nf-table" }, [
      el("colgroup", {}, v.cols.map(function (k) { return el("col", { style: { width: ((v.larges || {})[k] || (k === "client" ? 220 : k === "viree" ? 70 : 150)) + "px" } }); })),
      el("thead", {}, [el("tr", {}, v.cols.map(function (k) { return el("th", { scope: "col" }, [icoType(COL[k][1]), el("span", { text: COL[k][0] })]); }))]),
      el("tbody", {}, liste.map(function (x) {
        return el("tr", {}, v.cols.map(function (k) { return el("td", { class: (DROITE[k] ? "n " : "") + "nf-" + k }, [cellule(x, k)]); }));
      })),
      el("tfoot", {}, [el("tr", {}, [el("td", { colspan: v.cols.length }, [el("button", { type: "button", class: "nf-nouvelle", onclick: nouvelle }, [St.icone("plus"), "Nouvelle page"])])])])
    ])]);
  }
  function carte(x, champs) {
    return el("article", { class: "nf-carte", tabindex: 0, onclick: function () { ouvrir(x); }, onkeydown: function (ev) { if (ev.key === "Enter") ouvrir(x); } },
      [el("b", { text: x.client })].concat(champs.map(function (k) {
        var c = k === "ttc" ? el("span", { text: euros(x.ttc) }) : k === "virer" ? el("span", { text: nombre(x.virer) }) : k === "statut" ? pastille(x.statut, C_STATUT[x.statut]) : pastille(x.periode, C_PERIODE[x.periode]);
        return c ? el("div", {}, [c]) : null;
      })));
  }
  function tableau(liste) {
    var groupes = MOIS.map(function (m) { return { nom: m, liste: liste.filter(function (x) { return x.periode === m; }) }; });
    var sans = liste.filter(function (x) { return !x.periode; });
    if (sans.length) groupes.push({ nom: "", liste: sans });
    return el("div", { class: "nf-tableau" }, groupes.map(function (g) {
      return el("section", { class: "nf-colonne", "data-c": C_PERIODE[g.nom] || "gray" }, [
        el("header", {}, [g.nom ? pastille(g.nom, C_PERIODE[g.nom]) : el("span", { class: "nf-choix", "data-c": "gray", text: "Pas de Période" }), el("small", { text: String(g.liste.length) })]),
        el("div", { class: "nf-pile" }, g.liste.map(function (x) { return carte(x, []); })),
        el("button", { type: "button", class: "nf-nouvelle", onclick: nouvelle }, [St.icone("plus"), "Nouvelle page"])]);
    }));
  }
  function galerie(liste) {
    return el("div", { class: "nf-galerie" }, liste.map(function (x) { return carte(x, ["ttc", "virer", "statut", "periode"]); }));
  }

  // ---------- Le bloc ----------
  St.tableauFactures = function () {
    var vueId = localStorage.getItem("studio-compta-vue") || "defaut", v = VUES.filter(function (x) { return x.id === vueId; })[0] || VUES[0];
    var zone = el("div", { class: "nf-zone" });
    var dessiner = function () {
      var liste = lignes();
      if (v.filtre) liste = liste.filter(v.filtre);
      if (recherche.trim()) {
        var q = simple(recherche).split(/\s+/).filter(Boolean);
        liste = liste.filter(function (x) { var t = simple([x.numero, x.client, x.periode, x.statut, x.notes, date(x.date)].join(" ")); return q.every(function (m) { return t.indexOf(m) >= 0; }); });
      }
      liste = trier(liste, v.tri);
      zone.textContent = "";
      zone.appendChild(v.type === "table" ? table(v, liste) : v.type === "tableau" ? tableau(liste) : galerie(liste));
    };
    var onglets = el("div", { class: "nf-vues", role: "tablist", "aria-label": "Vues des factures" }, VUES.map(function (x) {
      return el("button", { type: "button", role: "tab", class: "nf-vue" + (x === v ? " actif" : ""), "aria-selected": x === v ? "true" : "false", onclick: function () {
        v = x; localStorage.setItem("studio-compta-vue", x.id);
        Array.prototype.forEach.call(onglets.children, function (b, i) { var a = VUES[i] === v; b.classList.toggle("actif", a); b.setAttribute("aria-selected", a ? "true" : "false"); });
        dessiner();
      } }, [el("span", { class: "nf-vue-ico nf-vue-" + x.type, "aria-hidden": "true" }), x.nom]);
    }));
    var champ = el("input", { type: "search", class: "nf-recherche", placeholder: "Rechercher…", value: recherche, "aria-label": "Rechercher une facture", oninput: function (ev) { recherche = ev.target.value; dessiner(); } });
    dessiner();
    return el("section", { class: "bloc nf-bloc" }, [
      el("header", {}, [el("h2", { text: "Factures" }), el("span", { class: "compte", text: String(S.factures.filter(function (f) { return f.statut !== "annulee"; }).length) })]),
      el("div", { class: "nf-barre" }, [onglets, el("div", { class: "nf-outils" }, [champ, el("button", { type: "button", class: "btn-plein petit", onclick: nouvelle }, [St.icone("plus"), "Nouveau"])])]),
      zone]);
  };
})(window.Studio);

/* Mails : la messagerie de Lili (sa boîte Gmail), pensée pour rivaliser avec Gmail sans quitter le studio.
   Conversations, dossiers et libellés, un raccourci par client, recherche Gmail et filtres, sélection multiple,
   lecture en fil (HTML isolé, images distantes bloquées jusqu'au clic), rédaction mise en forme avec signature et
   réponses types, pièces jointes glissées, annulation d'envoi, envoi programmé, brouillons enregistrés tout seuls,
   « En vacances » (réponse automatique Gmail), raccourcis clavier façon Gmail (touche ? pour la liste).
   Fonction serveur « messagerie » ; rien n'est jamais effacé définitivement. Adresse : #mails  (?message=… au retour de Google) */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V, MARQUE = window.MARQUE || {};
  var M = { cache: {}, ranges: {}, dossier: "INBOX", q: "", filtre: "", client: "", onglet: "", fils: [], suite: null, page: 0, jetons: [""], estimation: null, ouvert: null, fil: null, sel: {},
    dossiers: [], boites: null, charge: false, erreur: "", images: false, curseur: -1, programmes: [], etendus: {}, minute: null, tries: {}, railTel: false, autresLibelles: false };
  // Préférences de cet appareil : volet de lecture à droite (sinon la conversation remplace la liste, comme Gmail par défaut)
  // et colonne des dossiers repliée en icônes
  function pref(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (x) { /* stockage indisponible */ } return null; }
  M.volet = pref("studio-mails-volet") === "droite"; M.rail = pref("studio-mails-rail") === "replie";
  var PAR_PAGE = 40;
  var CATS = [["clientes", "Clientes"], ["factures", "Factures"], ["administratif", "Administratif"], ["reseaux", "Réseaux sociaux"], ["publicites", "Publicités"], ["autre", "Autre (sans libellé)"]];
  var POLICE = "font-family:Arial,sans-serif;font-size:14px;line-height:1.5";

  // ======================================================================
  // Réglages de la messagerie (Réglages > Signatures, Réponses types, Mails)
  // ======================================================================
  function reglage(cle) { return ((S.reglages.filter(function (r) { return r.cle === cle; })[0] || {}).valeur) || {}; }
  St.signatures = function () { var r = reglage("signatures"); return { liste: r.liste || [], nouveau: r.nouveau || null, reponse: r.reponse || null }; };
  St.modelesMail = function () { return reglage("modeles_mail").liste || []; };
  St.reglagesMails = function () { var r = reglage("mails"); return { annulation: r.annulation == null ? 8 : +r.annulation }; };
  St.vacancesActives = function () {
    var v = reglage("vacances"), auj = St.iso(new Date());
    return v.actif && v.fin >= auj ? v : null;
  };

  // ======================================================================
  // Éditeur mis en forme (rédaction des mails, signatures, réponses types)
  // ======================================================================
  St.editeurRiche = function (html, o) {
    o = o || {};
    var zone = el("div", { class: "editeur-zone", contenteditable: "true", role: "textbox", "aria-multiline": "true", "aria-label": o.label || "Texte", "data-vide": o.aide || "" });
    zone.innerHTML = html || "";
    var cmd = function (c, v) { zone.focus(); document.execCommand(c, false, v || null); };
    var bouton = function (ic, titre, f) { return el("button", { type: "button", class: "btn-icone petit", title: titre, "aria-label": titre, onmousedown: function (ev) { ev.preventDefault(); }, onclick: f }, [St.icone(ic)]); };
    var barre = el("div", { class: "editeur-barre", role: "toolbar", "aria-label": "Mise en forme" }, [
      bouton("gras", "Gras (Cmd+B)", function () { cmd("bold"); }), bouton("italique", "Italique (Cmd+I)", function () { cmd("italic"); }),
      bouton("souligne", "Souligné (Cmd+U)", function () { cmd("underline"); }), bouton("liste", "Liste à puces", function () { cmd("insertUnorderedList"); }),
      bouton("citation", "Citation", function () { cmd("formatBlock", "blockquote"); }),
      bouton("lien", "Lien", function () { var u = prompt("Adresse du lien (https://…)"); if (u && /^(https?:|mailto:)/.test(u.trim())) cmd("createLink", u.trim()); }),
      el("button", { type: "button", class: "btn-texte petit", title: "Effacer la mise en forme", onmousedown: function (ev) { ev.preventDefault(); }, onclick: function () { cmd("removeFormat"); } }, ["Aa"])
    ].concat(o.extra || []));
    zone.addEventListener("paste", function (ev) {   // coller du texte brut : pas de styles parasites venus d'ailleurs
      if (!ev.clipboardData) return; var t = ev.clipboardData.getData("text/plain"); if (!t) return;
      ev.preventDefault(); document.execCommand("insertText", false, t);
    });
    return { el: el("div", { class: "editeur" + (o.classe ? " " + o.classe : "") }, [barre, zone]), zone: zone,
      html: function () { return zone.innerHTML; }, vide: function () { return !zone.textContent.trim() && !zone.querySelector("img"); },
      inserer: function (h) { zone.focus(); document.execCommand("insertHTML", false, h); } };
  };

  // ======================================================================
  // Données : démonstration ou Gmail
  // ======================================================================
  function demoFils() {
    var h = function (n) { return new Date(Date.now() - n * 3600000).toISOString(); };
    var m = function (id, de, a, date, texte, lu) { return { id: id, de: de, a: a, cc: "", date: date, objet: "", texte: texte, html: "", extrait: texte.slice(0, 90), lu: lu !== false, pieces: [] }; };
    var lili = "Lili Rouzier <lili@demo.exemple>";
    var photo = function (i, nomP) { return { id: "pj" + i, nom: nomP, type: "image/jpeg", taille: 840000 + i * 91000, demo: function () { var ms = S.medias.filter(function (x) { return x.type === "image" && x.url; }); return St.fichierBlob({ media: ms[i % ms.length] }); } }; };
    var liste = [
      { id: "f1", nb: 3, de: ["Inès Morel <ines@maison-ondine.exemple>", lili], objet: "Photos de l'atelier couronnes", date: h(1), lu: false, suivi: true, pieces: true, libelles: [],
        extrait: "Parfait, je vous envoie aussi celles du stand dès que possible !", messages: [
          m("m1", "Inès Morel <ines@maison-ondine.exemple>", lili, h(26), "Bonjour Lili,\n\nJe vous envoie les photos de l'atelier couronnes de samedi. Dites-moi si la lumière vous convient pour le carrousel.\n\nBelle journée,\nInès"),
          m("m2", lili, "Inès Morel <ines@maison-ondine.exemple>", h(20), "Merci Inès, elles sont superbes ! Je garde les 4 premières pour le carrousel de mardi.\n\nLili"),
          m("m3", "Inès Morel <ines@maison-ondine.exemple>", lili, h(1), "Parfait, je vous envoie aussi celles du stand dès que possible !\n\nInès", false)] },
      { id: "f2", nb: 1, de: ["Claire Dubois <claire@cafe-lumiere.exemple>"], objet: "Carte de Noël : les prix", date: h(5), lu: true, pieces: false, libelles: [],
        extrait: "Voici les prix définitifs pour la carte : chaï 4,50 €, chocolat viennois 5 €…", messages: [
          m("m4", "Claire Dubois <claire@cafe-lumiere.exemple>", lili, h(5), "Bonjour Lili,\n\nVoici les prix définitifs pour la carte : chaï 4,50 €, chocolat viennois 5 €, bûche 6,50 €.\n\nClaire")] },
      { id: "f3", nb: 2, de: ["Hugo Lemaire <hugo@atelier-sable.exemple>", lili], objet: "Article LinkedIn", date: h(26), lu: true, pieces: false, libelles: [],
        extrait: "Merci pour le premier jet, je relis ce soir et je reviens vers vous.", messages: [
          m("m5", lili, "Hugo Lemaire <hugo@atelier-sable.exemple>", h(30), "Bonjour Hugo, voici le premier jet de l'article. Bonne lecture !\n\nLili"),
          m("m6", "Hugo Lemaire <hugo@atelier-sable.exemple>", lili, h(26), "Merci pour le premier jet, je relis ce soir et je reviens vers vous.\n\nHugo")] },
      { id: "f4", nb: 1, de: ["Imprimerie Duval <contact@imprimerie.exemple>"], objet: "Devis flyers A5", date: h(50), lu: true, pieces: true, libelles: [],
        extrait: "Suite à votre demande, veuillez trouver notre devis en pièce jointe.", messages: [
          m("m7", "Imprimerie Duval <contact@imprimerie.exemple>", lili, h(50), "Bonjour,\n\nSuite à votre demande, veuillez trouver notre devis en pièce jointe.\n\nCordialement,\nImprimerie Duval")] },
      { id: "f5", nb: 1, de: ["Newsletter Créa <news@crea.exemple>"], objet: "Les tendances Instagram de décembre", date: h(70), lu: false, pieces: false, libelles: [],
        extrait: "Carrousels, reels courts, coulisses : ce qui marche ce mois-ci.", messages: [
          m("m8", "Newsletter Créa <news@crea.exemple>", lili, h(70), "Carrousels, reels courts, coulisses : ce qui marche ce mois-ci.", false)] }
    ];
    liste.push({ id: "f6", nb: 1, de: ["Maison Déco <offres@maison-deco.exemple>"], objet: "-40 % sur toute la collection", date: h(9), lu: false, pieces: false, libelles: [], corbeille: true,
      extrait: "Derniers jours pour profiter des soldes privées.", messages: [m("m9", "Maison Déco <offres@maison-deco.exemple>", lili, h(9), "Derniers jours pour profiter des soldes privées.", false)] });
    liste[4].corbeille = true;
    var t = function (f, c, raison) { M.tries[f.id] = { fil_id: f.id, categorie: c, raison: raison, expediteur: f.de[0], objet: f.objet, archive: false, corbeille_le: c === "publicites" ? f.date : null, trie_le: f.date }; };
    t(liste[0], "clientes", "adresse d'une cliente"); t(liste[1], "clientes", "adresse d'une cliente"); t(liste[2], "clientes", "adresse d'une cliente");
    t(liste[3], "autre", "aucune règle"); t(liste[4], "publicites", "onglet Promotions de Gmail"); t(liste[5], "publicites", "assistant");
    liste[0].messages[0].pieces = [photo(0, "atelier-couronnes-1.jpg"), photo(1, "atelier-couronnes-2.jpg"), photo(2, "atelier-couronnes-3.jpg")];
    liste[3].messages[0].pieces = [{ id: "pj9", nom: "Devis flyers A5.pdf", type: "application/pdf", taille: 48000, demo: function () { return Promise.resolve(St.pdfDemo("Imprimerie Duval - Devis flyers A5", ["1 000 flyers A5, recto verso, papier 170 g", "Total : 189,00 EUR TTC", "Document de demonstration."])); } }];
    return liste;
  }
  function appel(corps, fonction) {
    if (St.X.demo) return Promise.resolve({});
    return St.X.db.functions.invoke(fonction || "messagerie", { body: corps }).then(function (r) {
      if (r.error) { return (r.error.context && r.error.context.json ? r.error.context.json().catch(function () { return {}; }) : Promise.resolve({})).then(function (j) { throw new Error(messageErreur((j && j.erreur) || r.error.message)); }); }
      return r.data;
    });
  }
  function adresse(de) { var m = /<([^>]+)>/.exec(de || ""); return (m ? m[1] : de || "").trim().toLowerCase(); }
  function nom(de) { return String(de || "").replace(/<[^>]*>/g, "").replace(/"/g, "").trim() || adresse(de); }
  function moi(de) { var b = M.boites && M.boites[0]; return b && adresse(de) === String(b.email).toLowerCase() || (St.X.demo && /lili@demo/.test(de)); }
  // Client d'une adresse : une personne membre d'un espace, à la même adresse (ou, en démonstration, au même domaine)
  function clientDe(de) {
    var a = adresse(de), p = S.personnes.filter(function (x) { return x.email && x.email.toLowerCase() === a; })[0];
    if (p) { var m = S.membres.filter(function (x) { return x.personne_id === p.id; })[0]; if (m) return St.espace(m.espace_id); }
    if (St.X.demo) { var dom = a.split("@")[1] || ""; return St.espacesActifs().filter(function (e) { return dom.indexOf(e.slug) === 0; })[0] || null; }
    return null;
  }
  function clientDuFil(f) { for (var i = 0; i < (f.de || []).length; i++) { var e = clientDe(f.de[i]); if (e) return e; } return null; }
  function adressesClient(e) {
    return S.membres.filter(function (m) { return m.espace_id === e.id; }).map(function (m) { var p = St.personne(m.personne_id); return p && p.email; }).filter(Boolean);
  }
  function requete() {
    var q = M.q;
    if (M.client) { var e = St.espace(M.client), ad = e ? adressesClient(e) : []; if (ad.length) q = "{" + ad.map(function (x) { return "from:" + x + " to:" + x; }).join(" ") + "} " + q; }
    if (M.filtre === "non_lus") q += " is:unread"; if (M.filtre === "pieces") q += " has:attachment";
    if (M.filtre === "clients") { var toutes = St.espacesActifs().reduce(function (l, e) { return l.concat(adressesClient(e)); }, []); if (toutes.length) q += " {" + toutes.map(function (x) { return "from:" + x; }).join(" ") + "}"; }
    return q.trim();
  }
  // Onglets de la boîte de réception, tirés des libellés posés par le tri automatique
  var ONGLETS = ["clientes", "factures", "administratif", "reseaux"];
  function libelleCat(c) { var n = nomCat(c); return M.dossiers.filter(function (x) { return x.nom === n || x.id === "tri-" + c; })[0] || null; }
  function enReception() { return M.dossier === "INBOX" && !M.client && !M.q; }
  // Erreurs de Gmail dites simplement (le quota par minute se libère tout seul)
  var QUOTA_TEXTE = "Gmail demande une courte pause : trop de demandes en une minute. Réessayez dans une minute.";
  function messageErreur(t) {
    t = String(t || "");
    if (/Gmail 4(29|03) *:.*(Quota|rate)|Quota exceeded|rateLimitExceeded|RATE_LIMIT|courte pause/i.test(t)) return QUOTA_TEXTE;
    return t;
  }
  // Recharger la liste. o : "suivante" / "precedente" (pages de 40), "meme" (relire la page en cours), sinon retour en page 1.
  function charger(o) {
    if (o === "suivante" && M.suite) { M.jetons[M.page + 1] = M.suite; M.page++; }
    else if (o === "precedente" && M.page > 0) M.page--;
    else if (o !== "meme") { M.page = 0; M.jetons = [""]; }
    if (St.X.demo) {
      if (!M.demo) { M.demo = demoFils(); M.boites = [{ email: "lili@demo.exemple", vacances_possible: true }]; }
      M.dossiers = [{ id: "INBOX", nom: "Boîte de réception", type: "reception", non_lus: M.demo.filter(function (f) { return !f.lu && !f.corbeille && !f.archive; }).length }, { id: "STARRED", nom: "Suivis", type: "etoile" },
        { id: "SENT", nom: "Envoyés", type: "envoyes" }, { id: "DRAFT", nom: "Brouillons", type: "brouillons" }, { id: "TRASH", nom: "Corbeille", type: "corbeille" },
        { id: "Label_1", nom: "Factures", type: "perso" }].concat(CATS.slice(0, 5).filter(function (c) { return c[0] !== "factures"; }).map(function (c) { return { id: "tri-" + c[0], nom: c[1], type: "perso" }; }));
      var q = (M.q || "").toLowerCase();
      M.fils = M.demo.filter(function (f) {
        var cat = (M.tries[f.id] || {}).categorie;
        if (M.dossier === "STARRED" && !f.suivi) return false; if (M.dossier === "TRASH") return !!f.corbeille; if (f.corbeille) return false;
        if (M.dossier === "INBOX" && f.archive) return false; if (M.dossier === "SENT") return f.de.some(moi);
        if (M.dossier.indexOf("tri-") === 0) return cat === M.dossier.slice(4);
        if (M.dossier === "Label_1") return cat === "factures";
        if (M.dossier === "DRAFT" || M.dossier === "SPAM") return false;
        if (enReception() && M.onglet && cat !== M.onglet) return false;
        if (M.filtre === "non_lus" && f.lu) return false; if (M.filtre === "pieces" && !f.pieces) return false; if (M.filtre === "clients" && !clientDuFil(f)) return false;
        if (M.client && (clientDuFil(f) || {}).id !== M.client) return false;
        return !q || (f.objet + " " + f.extrait + " " + f.de.join(" ")).toLowerCase().indexOf(q) >= 0;
      });
      M.dossiers.forEach(function (d) { if (d.id.indexOf("tri-") === 0 || d.id === "Label_1") { var c = d.id === "Label_1" ? "factures" : d.id.slice(4); d.non_lus = M.demo.filter(function (f) { return !f.lu && !f.corbeille && (M.tries[f.id] || {}).categorie === c; }).length; } });
      M.nonLus = null;
      if (avecNonLus()) { var nl = M.fils.filter(function (f) { return !f.lu; }); if (nl.length) { M.nonLus = {}; nl.forEach(function (f) { M.nonLus[f.id] = true; }); M.fils = nl.concat(M.fils.filter(function (f) { return f.lu; })); } }
      M.suite = null; M.estimation = M.fils.length; return Promise.resolve();
    }
    M.charge = true; M.erreur = ""; M.chargeLe = Date.now(); M.hashCharge = location.hash;
    var p = M.boites ? Promise.resolve() : appel({ action: "etat" }).then(function (r) { M.boites = r.boites || []; });
    return p.then(function () {
      if (!M.boites.length) return;
      var q = requete(), dossier = M.dossier === "TOUS" || M.client || M.dossier === "PROGRAMMES" ? "" : M.dossier;
      if (M.dossier === "TOUS" && !q) q = "-in:trash -in:spam";
      // Onglet de la réception : le libellé du tri, limité à ce qui est encore dans la boîte de réception
      // Les dossiers (compteurs) sont relus à chaque fois ; au premier passage, la liste les attend (onglets du tri)
      // La liste n'attend les dossiers que pour un onglet du tri (il faut l'identifiant de son libellé) : sinon les deux
      // lectures partent ensemble (10/12/2026, page jugée lente).
      var listes = appel({ action: "dossiers" }).then(majDossiers), avant = M.dossiers.length || !(enReception() && M.onglet) ? Promise.resolve() : listes;
      var cle = cleListe();
      return Promise.all([
        listes,
        M.dossier === "PROGRAMMES" ? null : avant.then(function () {
          if (enReception() && M.onglet) { var lab = libelleCat(M.onglet); if (lab) { dossier = lab.id; q = (q + " in:inbox").trim(); } }
          // Non lus regroupés en tête (10/12/2026, demande d'Antonin : « regrouper et remonter les mails non lus ») : en
          // page 1, la fonction lit aussi les non lus du dossier ou de l'onglet (25 au plus), dans la même demande et sans
          // relire deux fois une conversation (une seconde demande à part faisait dépasser le quota de Gmail par minute).
          return appel({ action: "fils", dossier: dossier, q: q, suite: M.jetons[M.page] || "", non_lus: avecNonLus() }).then(function (r) {
            var ids = null; (r.non_lus || []).forEach(function (id) { (ids = ids || {})[id] = true; });
            r.nonLus = ids; return r;
          });
        }).then(function (r) { if (!r) return; M.cache[cle] = { fils: r.fils || [], suite: r.suite, estimation: r.estimation, nonLus: r.nonLus || null };
          if (cle !== cleListe()) return;   // Lili a changé d'onglet entre-temps : cette liste n'est plus celle affichée
          M.nonLus = r.nonLus || null;
          if (cle !== cleListe()) return;   // Lili a changé d'onglet entre-temps : cette liste n'est plus celle affichée
          M.fils = r.fils || []; M.suite = r.suite; M.estimation = r.estimation; }),
        St.X.db.from("mails_tries").select("*").gte("trie_le", new Date(Date.now() - 14 * 86400000).toISOString()).order("trie_le", { ascending: false }).limit(1000).then(function (r) {
          if (r.error) return; M.tries = {}; (r.data || []).forEach(function (x) { M.tries[x.fil_id] = x; });
        }),
        St.X.db.from("mails_programmes").select("id, envoyer_le, statut, erreur, contenu").in("statut", ["prevu", "erreur"]).order("envoyer_le").then(function (r) {
          M.programmes = (r.data || []).map(function (x) { var c = x.contenu || {}; return { id: x.id, envoyer_le: x.envoyer_le, statut: x.statut, erreur: x.erreur, a: c.a, objet: c.objet, html: c.html, cc: c.cc }; });
        })
      ]);
    }).catch(function (e) {
      var m = messageErreur(e.message), quota = m === QUOTA_TEXTE;
      // Quota de Gmail : la relecture automatique fait une pause de 2 minutes ; une liste déjà affichée reste à l'écran
      if (quota) M.pauseJusqu = Date.now() + 120000;
      if (quota && o === "meme" && M.fils.length) return;
      M.erreur = quota ? "Gmail demande une courte pause : trop de demandes en une minute. La liste se recharge d'elle-même dans deux minutes, ou cliquez sur Réessayer." : m;
    }).then(function () { M.charge = false; });
  }
  // Dernière liste lue pour chaque dossier, onglet et page (mémoire de la page seulement, rien n'est enregistré) :
  // un onglet déjà ouvert s'affiche tout de suite, puis Gmail est relu en arrière-plan.
  function cleListe() { return [M.dossier, M.onglet, M.client, M.q, M.filtre, M.page].join("|"); }
  function depuisCache() { var c = M.cache[cleListe()]; M.fils = c ? c.fils : []; M.suite = c ? c.suite : null; M.estimation = c ? c.estimation : null; M.nonLus = c ? c.nonLus : null; }
  // Groupe « Non lus » : page 1 des dossiers où l'on reçoit (pas Envoyés, Brouillons, Corbeille, Indésirables), sauf si le
  // filtre « Non lus » est déjà mis
  function avecNonLus() { return M.page === 0 && M.filtre !== "non_lus" && ["SENT", "DRAFT", "TRASH", "SPAM", "PROGRAMMES"].indexOf(M.dossier) < 0; }
  function majDossiers(r) { M.dossiers = r.dossiers || []; var i = M.dossiers.filter(function (d) { return d.id === "INBOX"; })[0]; S.mailsNonLus = i ? i.non_lus : 0; }
  function redessiner() {
    var z = document.getElementById("vue-mails"); if (!z) return;
    var l = z.querySelector(".mx-liste"), y = l ? l.scrollTop : 0, r = z.querySelector(".mx-rail"), yr = r ? r.scrollTop : 0;
    var lu = z.querySelector(".mx-lecteur"), yl = lu && lu.dataset.fil === String(M.ouvert) ? lu.scrollTop : 0;
    z.replaceWith(V.mails(S.route, true));
    var n = document.getElementById("vue-mails");
    if (y && n.querySelector(".mx-liste")) n.querySelector(".mx-liste").scrollTop = y;
    if (yr && n.querySelector(".mx-rail")) n.querySelector(".mx-rail").scrollTop = yr;
    if (yl && n.querySelector(".mx-lecteur")) n.querySelector(".mx-lecteur").scrollTop = yl;
  }
  function dateCourte(d) { return St.memeJour(d, new Date()) ? St.hm(d) : (new Date(d).getFullYear() === new Date().getFullYear() ? St.fmt(d, { day: "numeric", month: "short" }) : St.fmt(d, { day: "2-digit", month: "2-digit", year: "numeric" })); }
  function etroit() { return window.matchMedia("(max-width: 900px)").matches; }
  function aller(o) {   // changer de dossier, de client ou d'onglet : on repart d'une liste propre
    M.dossier = o.dossier || "INBOX"; M.client = o.client || ""; M.q = o.q || ""; M.filtre = ""; M.onglet = o.onglet || "";
    M.ouvert = null; M.fil = null; M.sel = {}; M.curseur = -1; M.railTel = false; M.page = 0; M.jetons = [""]; depuisCache(); charger().then(redessiner); redessiner();
  }

  // ======================================================================
  // La page : colonne des dossiers à gauche, liste ou lecture à droite (disposition de Gmail)
  // ======================================================================
  V.mails = function (r, sansCharger) {
    var q = (r && r.query) || {};
    // Retour de Google après « Relier » : message affiché une seule fois, puis la boîte est relue. Le message est retiré
    // de la route aussi, sinon un redessin du studio remettait la boîte à zéro après sa lecture (bloqué sur
    // « Ouverture de la boîte… », 04/12/2026).
    if (q.message) { St.signaler(q.message, /impossible|refusée|expiré/i.test(q.message)); history.replaceState(null, "", "#mails"); delete q.message; M.boites = null; M.dossiers = []; M.chargeLe = 0; M.hashCharge = null; }
    // Recherche lancée depuis la barre du haut : #mails?q=… cherche dans toute la boîte Gmail
    if (q.q) { M.q = q.q; M.dossier = "TOUS"; M.client = ""; M.filtre = ""; M.onglet = ""; M.ouvert = null; M.fil = null; M.sel = {}; M.curseur = -1; M.chargeLe = 0; M.hashCharge = null; history.replaceState(null, "", "#mails"); }
    var page = el("div", { class: "vue-mails" + (M.rail ? " rail-replie" : "") + (M.railTel ? " rail-ouvert" : "") + (M.volet && !etroit() ? " avec-volet" : "") + (M.ouvert ? " en-lecture" : ""), id: "vue-mails" });
    // Gmail n'est interrogé qu'en arrivant sur la page (ou après une minute), pas à chaque rafraîchissement du studio
    if (!sansCharger && !M.charge && (!M.boites || M.hashCharge !== location.hash || Date.now() - (M.chargeLe || 0) > 60000)) { charger("meme").then(redessiner); }
    if (M.boites && !M.boites.length) {
      page.classList.add("mx-seul");
      page.appendChild(el("div", { class: "relier-boite" }, [St.icone("mail", "grande-ic"), el("h2", { text: "Reliez votre boîte Gmail" }),
        el("p", { text: "Vos mails arrivent ici, à côté de vos clients : lire, répondre, archiver, programmer, sans quitter le studio. Google vous demandera l'accès à Gmail ; rien n'est jamais effacé définitivement." }),
        el("button", { type: "button", class: "btn-plein", onclick: relier }, ["Relier ma boîte Gmail"])]));
      return page;
    }
    if (!M.boites) {
      page.classList.add("mx-seul");
      page.appendChild(M.erreur && !M.charge ? el("div", { class: "relier-boite" }, [el("p", { text: "La boîte n'a pas pu être ouverte : " + M.erreur }),
        el("button", { type: "button", class: "btn-plein", text: "Réessayer", onclick: function () { M.erreur = ""; charger("meme").then(redessiner); redessiner(); } })])
        : el("p", { class: "aside", text: "Ouverture de la boîte…" }));
      return page;
    }
    page.appendChild(rail());
    page.appendChild(el("div", { class: "mx-voile", onclick: function () { M.railTel = false; redessiner(); } }));
    page.appendChild(principal());
    if (!M.ouvert || !etroit()) page.appendChild(el("button", { type: "button", class: "mx-ecrire-flottant", "aria-label": "Nouveau message", onclick: function () { ecrire({}); } }, [St.icone("plume"), el("span", { text: "Écrire" })]));
    return page;
  };

  // ---------- Colonne des dossiers ----------
  var SYSTEMES = /^(\[gmail\]|\[imap\]|deleted messages|sent messages|notes$|drafts$|junk$)/i;
  function rail() {
    var nav = el("aside", { class: "mx-rail", "aria-label": "Dossiers" });
    var bouton = function (o, nomD, ic, compte, actif, couleur) {
      return el("button", { type: "button", class: "mx-dossier", title: nomD, "aria-current": actif ? "true" : null, style: couleur ? { "--c": couleur } : null, onclick: function () { aller(o); } },
        [typeof ic === "string" ? St.icone(ic) : ic, el("span", { class: "mx-dossier-nom", text: nomD }), compte ? el("b", { text: compte > 999 ? "999+" : String(compte) }) : null]);
    };
    var d = function (id) { return M.dossiers.filter(function (x) { return x.id === id; })[0] || {}; };
    var cur = function (id) { return !M.client && !M.q && M.dossier === id; };
    nav.appendChild(el("button", { type: "button", class: "mx-ecrire", title: "Nouveau message (touche C)", onclick: function () { ecrire({}); } }, [St.icone("plume"), el("span", { text: "Nouveau message" })]));
    var base = el("nav", { class: "mx-groupe-dossiers" }, [
      bouton({ dossier: "INBOX" }, "Boîte de réception", "boite", d("INBOX").non_lus, cur("INBOX")),
      bouton({ dossier: "STARRED" }, "Suivis", "etoile", null, cur("STARRED")),
      bouton({ dossier: "PROGRAMMES" }, "Programmés", "horloge", M.programmes.filter(function (p) { return p.statut === "prevu"; }).length || null, cur("PROGRAMMES")),
      bouton({ dossier: "SENT" }, "Envoyés", "envoyer", null, cur("SENT")),
      bouton({ dossier: "DRAFT" }, "Brouillons", "plume", null, cur("DRAFT")),
      bouton({ dossier: "TOUS" }, "Tous les messages", "archiver", null, cur("TOUS")),
      bouton({ dossier: "SPAM" }, "Indésirables", "alerte", null, cur("SPAM")),
      bouton({ dossier: "TRASH" }, "Corbeille", "corbeille", null, cur("TRASH"))]);
    nav.appendChild(base);
    var clients = St.espacesActifs().filter(function (e) { return St.X.demo || adressesClient(e).length; });
    if (clients.length) {
      nav.appendChild(el("p", { class: "mx-titre", text: "Clients" }));
      nav.appendChild(el("nav", { class: "mx-groupe-dossiers" }, clients.map(function (e) {
        return bouton({ client: e.id, dossier: "TOUS" }, e.nom, el("i", { class: "pastille-client", style: { "--c": e.couleur } }), null, M.client === e.id, e.couleur);
      })));
    }
    var perso = M.dossiers.filter(function (x) { return x.type === "perso"; });
    var principaux = perso.filter(function (x) { return !SYSTEMES.test(x.nom); }), autres = perso.filter(function (x) { return SYSTEMES.test(x.nom); });
    nav.appendChild(el("p", { class: "mx-titre" }, [el("span", { text: "Libellés" }), el("button", { type: "button", class: "btn-icone petit", title: "Nouveau libellé", "aria-label": "Nouveau libellé", onclick: nouveauLibelle }, [St.icone("plus")])]));
    var libelle = function (x) {
      var parts = x.nom.split("/"), b = bouton({ dossier: x.id }, parts[parts.length - 1], "etiquette", x.non_lus || null, cur(x.id));
      b.title = x.nom; if (parts.length > 1) b.style.paddingLeft = (12 + 14 * (parts.length - 1)) + "px"; return b;
    };
    nav.appendChild(el("nav", { class: "mx-groupe-dossiers mx-libelles" }, principaux.map(libelle).concat(autres.length ? [
      el("button", { type: "button", class: "mx-dossier mx-plus-libelles", "aria-expanded": M.autresLibelles ? "true" : "false", onclick: function () { M.autresLibelles = !M.autresLibelles; redessiner(); } },
        [St.icone(M.autresLibelles ? "haut" : "bas"), el("span", { class: "mx-dossier-nom", text: M.autresLibelles ? "Moins" : "Plus (" + autres.length + ")" })])
    ].concat(M.autresLibelles ? autres.map(libelle) : []) : [])));
    var vac = St.vacancesActives();
    nav.appendChild(el("div", { class: "mx-rail-bas" }, [
      el("button", { type: "button", class: "mx-dossier mx-vacances" + (vac ? " actif" : ""), title: "Réponse automatique, bandeau chez les clients, pause des notifications", onclick: function () { St.vacances(); } },
        [St.icone("soleil"), el("span", { class: "mx-dossier-nom", text: vac ? "En vacances jusqu'au " + St.fmt(vac.fin + "T12:00:00", { day: "numeric", month: "short" }) : "En vacances" })]),
      M.boites[0] ? el("small", { class: "mx-compte", title: M.boites[0].email, text: M.boites[0].email + (St.X.demo ? " (démonstration)" : "") }) : null]));
    return nav;
  }
  function nouveauLibelle(cb) {
    var n = el("input", { type: "text", placeholder: "Nom du libellé" });
    St.fenetre({ titre: "Nouveau libellé", corps: [n], actions: [{ texte: "Annuler" }, { texte: "Créer", principal: true, action: function (f) {
      if (!n.value.trim()) return;
      if (St.X.demo) { f(); M.dossiers.push({ id: "Label_" + Date.now(), nom: n.value.trim(), type: "perso" }); redessiner(); return; }
      appel({ action: "nouveau_libelle", nom: n.value.trim() }).then(function (r) { f(); M.dossiers.push({ id: r.libelle.id, nom: r.libelle.name, type: "perso" }); if (typeof cb === "function") cb(r.libelle.id); redessiner(); }, function (e) { St.signaler(e.message, true); });
    } }] });
  }

  // ---------- Partie droite : recherche, outils, liste ou lecture ----------
  function principal() {
    var zone = el("section", { class: "mx-principal" });
    zone.appendChild(barreHaut());
    if (M.boites[0] && M.boites[0].erreur) zone.appendChild(el("p", { class: "alerte-texte mx-alerte" }, ["La connexion à Gmail a un souci : " + M.boites[0].erreur + " ", el("button", { type: "button", class: "btn-texte", text: "Relier à nouveau", onclick: relier })]));
    var volet = M.volet && !etroit();
    if (M.ouvert && !volet) { zone.appendChild(lecteur(false)); return zone; }
    var gauche = el("div", { class: "mx-colonne" }, [barreOutils(), enReception() ? onglets() : null, enReception() ? bandeauTri() : null, liste()]);
    zone.appendChild(volet ? el("div", { class: "mx-scinde" }, [gauche, lecteur(true)]) : gauche);
    return zone;
  }
  function barreHaut() {
    var champ = el("input", { type: "search", id: "mx-cherche", placeholder: "Rechercher dans les mails", value: M.q, "aria-label": "Rechercher dans les mails", autocomplete: "off" });
    var form = el("form", { class: "mx-recherche", role: "search", onsubmit: function (ev) { ev.preventDefault(); var t = champ.value.trim(); champ.blur(); aller(t ? { dossier: "TOUS", q: t } : { dossier: "INBOX" }); } }, [
      el("button", { type: "submit", class: "btn-icone petit", title: "Rechercher", "aria-label": "Rechercher" }, [St.icone("recherche")]), champ,
      M.q ? el("button", { type: "button", class: "btn-icone petit", title: "Effacer la recherche", "aria-label": "Effacer la recherche", onclick: function () { aller({ dossier: "INBOX" }); } }, [St.icone("fermer")]) : null,
      el("button", { type: "button", class: "btn-icone petit mx-astuces", title: "Recherche avancée", "aria-label": "Recherche avancée", onclick: astucesRecherche }, [St.icone("reglage")])]);
    return el("div", { class: "mx-haut" }, [
      el("button", { type: "button", class: "btn-icone mx-burger", title: etroit() ? "Dossiers" : (M.rail ? "Déplier les dossiers" : "Replier les dossiers"), "aria-label": "Dossiers", onclick: function () {
        if (etroit()) { M.railTel = !M.railTel; redessiner(); return; }
        M.rail = !M.rail; pref("studio-mails-rail", M.rail ? "replie" : "ouvert"); redessiner();
      } }, [St.icone("menu")]),
      form,
      el("button", { type: "button", class: "btn-icone mx-volet" + (M.volet ? " actif" : ""), title: M.volet ? "Lecture en plein écran (comme Gmail)" : "Volet de lecture à droite", "aria-label": "Volet de lecture", "aria-pressed": M.volet ? "true" : "false", onclick: function () {
        M.volet = !M.volet; pref("studio-mails-volet", M.volet ? "droite" : "aucun"); redessiner();
      } }, [St.icone("volet")]),
      el("button", { type: "button", class: "btn-icone", title: "Raccourcis clavier (?)", "aria-label": "Raccourcis clavier", onclick: aideClavier }, [el("b", { class: "mx-kbd-aide", text: "?" })])
    ]);
  }
  function astucesRecherche() {
    var champs = [["de", "De", "ines@… ou un nom"], ["a", "À", ""], ["objet", "Objet", ""], ["mots", "Contient les mots", ""]], entrees = {};
    var piece = el("input", { type: "checkbox" }), apres = el("input", { type: "date" });
    St.fenetre({ titre: "Recherche avancée", corps: champs.map(function (c) { entrees[c[0]] = el("input", { type: "text", placeholder: c[2] }); return St.aides.champ(c[1], entrees[c[0]]); })
      .concat([St.aides.champ("Reçu après le", apres), el("label", { class: "case-option" }, [piece, el("span", {}, [el("b", { text: "Avec pièce jointe" })])])]),
      actions: [{ texte: "Annuler" }, { texte: "Rechercher", principal: true, action: function (f) {
        var v = function (k) { return entrees[k].value.trim(); }, q = [];
        if (v("de")) q.push("from:" + v("de").replace(/\s+/g, "")); if (v("a")) q.push("to:" + v("a").replace(/\s+/g, "")); if (v("objet")) q.push("subject:(" + v("objet") + ")");
        if (v("mots")) q.push(v("mots")); if (piece.checked) q.push("has:attachment"); if (apres.value) q.push("after:" + apres.value.replace(/-/g, "/"));
        f(); if (q.length) aller({ dossier: "TOUS", q: q.join(" ") });
      } }] });
  }
  function barreOutils() {
    var ids = Object.keys(M.sel).filter(function (k) { return M.sel[k]; }), tous = M.fils.length && ids.length === M.fils.length;
    var coche = el("input", { type: "checkbox", class: "coche", title: "Tout sélectionner", "aria-label": "Tout sélectionner", checked: !!tous, onchange: function (ev) { M.sel = {}; if (ev.target.checked) M.fils.forEach(function (f) { M.sel[f.id] = true; }); redessiner(); } });
    if (ids.length && !tous) coche.indeterminate = true;
    var actions = ids.length ? [
      el("small", { class: "mx-nb-sel", text: ids.length + " sélectionnée" + (ids.length > 1 ? "s" : "") }),
      outil("archiver", "Archiver (E)", function () { ranger(ids, "archiver"); }), outil("alerte", "Indésirable (!)", function () { ranger(ids, "indesirable"); }),
      outil("corbeille", "Corbeille (#)", function () { ranger(ids, "corbeille"); }), el("span", { class: "mx-sep" }),
      outil("lu", "Marquer comme lu (Maj+I)", function () { ranger(ids, "lu"); }), outil("mail", "Marquer comme non lu (Maj+U)", function () { ranger(ids, "non_lu"); }),
      outil("etoile", "Suivre (S)", function () { ranger(ids, "suivi"); }), outil("etiquette", "Libellé (L)", function () { libeller(ids); }),
      M.dossier !== "INBOX" ? outil("boite", "Remettre dans la boîte de réception", function () { ranger(ids, "reception"); }) : null
    ] : [
      el("button", { type: "button", class: "btn-icone petit mx-actualiser" + (M.charge ? " tourne" : ""), title: "Actualiser", "aria-label": "Actualiser", onclick: actualiser }, [St.icone("rafraichir")]),
      M.dossier === "PROGRAMMES" ? null : el("span", { class: "mx-filtres" }, [["non_lus", "Non lus"], ["pieces", "Pièces jointes"], ["clients", "Clientes"]].map(function (f) {
        return el("button", { type: "button", class: "mx-filtre" + (M.filtre === f[0] ? " actif" : ""), "aria-pressed": M.filtre === f[0] ? "true" : "false", onclick: function () { M.filtre = M.filtre === f[0] ? "" : f[0]; M.sel = {}; charger().then(redessiner); } }, [f[1]]);
      }))];
    var debut = M.page * PAR_PAGE + 1, fin = M.page * PAR_PAGE + M.fils.length;
    var total = !M.fils.length ? "" : debut + "–" + fin + " sur " + (M.suite ? (M.estimation && M.estimation > fin ? "environ " + M.estimation.toLocaleString("fr-FR") : "plusieurs") : fin);
    return el("div", { class: "mx-outils" }, [M.dossier === "PROGRAMMES" ? null : coche].concat(actions).concat([el("span", { class: "espace" }),
      M.dossier === "PROGRAMMES" ? null : el("span", { class: "mx-pages" }, [el("small", { text: M.charge && !M.fils.length ? "Chargement…" : total }),
        el("button", { type: "button", class: "btn-icone petit", title: "Plus récents", "aria-label": "Plus récents", disabled: M.page === 0 || M.charge, onclick: function () { charger("precedente").then(redessiner); } }, [St.icone("gauche")]),
        el("button", { type: "button", class: "btn-icone petit", title: "Plus anciens", "aria-label": "Plus anciens", disabled: !M.suite || M.charge, onclick: function () { charger("suivante").then(redessiner); } }, [St.icone("droite")])])]));
  }
  function onglets() {
    if (!triActif()) return null;
    var l = ONGLETS.map(function (c) { return [c, libelleCat(c)]; }).filter(function (x) { return x[1]; });
    if (!l.length) return null;
    var tout = M.dossiers.filter(function (d) { return d.id === "INBOX"; })[0] || {};
    var onglet = function (c, nomO, ic, n) {
      return el("button", { type: "button", role: "tab", class: "mx-onglet", "aria-selected": M.onglet === c ? "true" : "false", onclick: function () { if (M.onglet !== c) aller({ dossier: "INBOX", onglet: c }); } },
        [St.icone(ic), el("span", { text: nomO }), n ? el("b", { text: String(n) }) : null]);
    };
    var ic = { clientes: "personnes", factures: "euro", administratif: "brief", reseaux: "publications" };
    return el("div", { class: "mx-onglets", role: "tablist", "aria-label": "Rangement du tri automatique" }, [onglet("", "Tout", "boite", tout.non_lus)]
      .concat(l.map(function (x) { return onglet(x[0], nomCat(x[0]), ic[x[0]], x[1].non_lus); })));
  }
  function liste() {
    if (M.dossier === "PROGRAMMES") return listeProgrammes();
    if (M.erreur) return el("p", { class: "alerte-texte mx-vide", text: M.erreur });
    if (!M.fils.length) return M.charge ? el("div", { class: "mx-vide" }, [el("p", { class: "aside", text: "Chargement…" })]) : el("div", { class: "mx-vide" }, [St.icone(M.dossier === "INBOX" && !M.q && !M.filtre ? "boite" : "recherche", "grande-ic"),
      el("p", { text: M.q || M.filtre || M.client ? "Aucune conversation ne correspond." : M.dossier === "INBOX" ? (M.onglet ? "Rien dans cet onglet." : "Boîte de réception vide. Bravo !") : "Rien ici." })]);
    var lignes = M.fils.map(function (f, i) { return ligneFil(f, i); });
    if (M.nonLus && avecNonLus()) {
      var n = 0; while (n < M.fils.length && M.nonLus[M.fils[n].id]) n++;
      var tete = function (t) { return el("li", { class: "mx-groupe", role: "presentation", text: t }); };
      if (n) { lignes.splice(n, 0, tete("Déjà lus")); lignes.unshift(tete("Non lus · " + n)); }
    }
    return el("ul", { class: "mx-liste", role: "listbox", "aria-label": "Conversations", "aria-multiselectable": "true" }, lignes);
  }
  // Bouton « Actualiser » : relit Gmail tout de suite ; la flèche tourne le temps de la lecture
  function actualiser(ev) {
    var b = ev && ev.currentTarget; if (b) { b.classList.add("tourne"); b.disabled = true; }
    Promise.all([charger("meme"), new Promise(function (r) { setTimeout(r, 500); })]).then(function () {
      redessiner(); St.signaler("Boîte à jour");
    }, function () { redessiner(); });
  }
  function outil(ic, titre, f) { return el("button", { type: "button", class: "btn-icone petit", title: titre, "aria-label": titre, onclick: f }, [St.icone(ic)]); }
  function chipsFil(f, e) {
    var l = [], t = M.tries[f.id];
    if (t && t.categorie !== "autre" && t.categorie !== M.onglet && !(e && t.categorie === "clientes") && !(t.categorie === "publicites" && t.corbeille_le && M.dossier === "TRASH")) l.push(nomCat(t.categorie));
    (f.libelles || []).forEach(function (id) { var d = M.dossiers.filter(function (x) { return x.id === id; })[0]; if (d && d.id !== M.dossier && l.indexOf(d.nom) < 0 && !SYSTEMES.test(d.nom)) l.push(d.nom); });
    return l.slice(0, 2);
  }
  function ligneFil(f, i) {
    var e = clientDuFil(f), autres = f.de.filter(function (x) { return !moi(x); });
    var qui = (autres.length ? autres : f.de).slice(-3).map(function (x) { return moi(x) ? "moi" : nom(x).split(" ")[0]; });
    if (autres.length !== f.de.length && autres.length) qui.push("moi");
    if (M.dossier === "SENT") qui = ["À : " + nom((f.messages && f.messages[0] && f.messages[0].a) || f.de.filter(function (x) { return !moi(x); })[0] || "")];
    var li = el("li", { class: "mx-fil" + (f.lu ? "" : " non-lu") + (M.ouvert === f.id ? " ouvert" : "") + (M.sel[f.id] ? " choisi" : "") + (M.curseur === i ? " curseur" : ""),
      role: "option", "aria-selected": M.sel[f.id] ? "true" : "false", onclick: function (ev) {
        if (ev.target.closest("input, .mx-etoile, .mx-survol")) return;
        // Marge gauche de la ligne (bord, case et quelques pixels autour, sur toute la hauteur) = cocher, jamais ouvrir
        // (10/12/2026, retour d'Antonin : un clic juste à côté de la case ouvrait le mail)
        var c = li.querySelector(".coche"), r = c && c.getBoundingClientRect();
        if (r && r.width && ev.clientX <= r.right + 6) { M.sel[f.id] = !M.sel[f.id]; M.curseur = i; redessiner(); return; }
        if (ev.metaKey || ev.ctrlKey) { M.sel[f.id] = !M.sel[f.id]; redessiner(); return; }
        M.curseur = i; ouvrir(f);
      } }, [
      el("input", { type: "checkbox", class: "coche", "aria-label": "Sélectionner « " + (f.objet || "sans objet") + " »", checked: !!M.sel[f.id], onchange: function (ev) { M.sel[f.id] = ev.target.checked; M.curseur = i; redessiner(); } }),
      el("button", { type: "button", class: "mx-etoile" + (f.suivi ? " oui" : ""), title: f.suivi ? "Suivi" : "Non suivi", "aria-label": f.suivi ? "Ne plus suivre" : "Suivre", "aria-pressed": f.suivi ? "true" : "false", onclick: function () { ranger([f.id], f.suivi ? "non_suivi" : "suivi"); } }, [St.icone("etoile")]),
      el("span", { class: "mx-qui" }, [e ? el("i", { class: "pastille-client mx-qui-pastille", style: { "--c": e.couleur }, title: e.nom }) : null, el("span", { class: "mx-qui-nom", text: Array.from(new Set(qui)).join(", ") }), f.nb > 1 ? el("small", { text: String(f.nb) }) : null]),
      el("span", { class: "mx-sujet" }, [
        e ? el("a", { class: "mx-puce mx-puce-client", href: "#" + e.slug, title: "Ouvrir la page de " + e.nom, style: { "--c": e.couleur }, onclick: function (ev) { ev.stopPropagation(); } }, [el("i", { class: "pastille-client" }), e.nom]) : null]
        .concat(chipsFil(f, e).map(function (c) { return el("span", { class: "mx-puce", text: c }); }))
        .concat([el("b", { class: "mx-objet-ligne", text: f.objet || "(sans objet)" }), el("span", { class: "mx-extrait", text: f.extrait || "" })])),
      f.pieces ? el("span", { class: "mx-pj", title: "Pièce jointe" }, [St.icone("trombone")]) : el("span"),
      el("span", { class: "mx-date", title: St.fmt(f.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + " · " + St.hm(f.date), text: dateCourte(f.date) }),
      el("span", { class: "mx-survol" }, [outil("archiver", "Archiver (E)", function () { ranger([f.id], "archiver"); }),
        outil("corbeille", "Corbeille (#)", function () { ranger([f.id], "corbeille"); }),
        outil(f.lu ? "mail" : "lu", f.lu ? "Marquer comme non lu" : "Marquer comme lu", function () { ranger([f.id], f.lu ? "non_lu" : "lu"); }),
        outil("taches", "Créer une tâche", function () { tache(f.objet || "(sans objet)", e, null); })])
    ]);
    return li;
  }
  function listeProgrammes() {
    if (!M.programmes.length) return el("div", { class: "mx-vide" }, [St.icone("horloge", "grande-ic"), el("p", { text: "Aucun envoi programmé." }), el("small", { class: "aside", text: "Dans un message : flèche à côté d'Envoyer, puis « Programmer l'envoi »." })]);
    return el("ul", { class: "mx-liste" }, M.programmes.map(function (p) {
      return el("li", { class: "mx-fil programme" }, [St.icone("horloge"),
        el("span", { class: "mx-qui" }, [el("span", { class: "mx-qui-nom", text: "À " + (Array.isArray(p.a) ? p.a.join(", ") : p.a || "") })]),
        el("span", { class: "mx-sujet" }, [el("b", { class: "mx-objet-ligne", text: p.objet || "(sans objet)" }), p.erreur ? el("span", { class: "alerte-texte", text: " – " + p.erreur }) : null]),
        el("span", { class: "mx-date", text: p.statut === "erreur" ? "Échec" : St.fmt(p.envoyer_le, { weekday: "short", day: "numeric", month: "short" }) + " " + St.hm(p.envoyer_le) }),
        el("button", { type: "button", class: "btn-texte petit", text: "Annuler l'envoi", onclick: function () {
          St.X.db.from("mails_programmes").update({ statut: "annule" }).eq("id", p.id).then(function (r) {
            if (r.error) return St.signaler(r.error.message, true);
            M.programmes = M.programmes.filter(function (x) { return x.id !== p.id; }); St.signaler("Envoi programmé annulé");
            ecrire({ a: Array.isArray(p.a) ? p.a.join(", ") : p.a, cc: p.cc, objet: p.objet, html: p.html, sansSignature: true }); redessiner();
          });
        } })]);
    }));
  }

  // ---------- Tri automatique (fonction « tri-mails ») ----------
  // L'agent range les nouveaux mails toutes les 15 minutes avec des libellés Gmail ; les publicités sortent de la boîte
  // de réception (archivées). Rien ne part à la corbeille sans le bouton ci-dessous, et Lili peut corriger chaque tri.
  function triActif() { return reglage("tri_mails").actif !== false; }
  function nomCat(c) { return (CATS.filter(function (x) { return x[0] === c; })[0] || [c, c])[1]; }
  function pubsEnAttente() { return Object.keys(M.tries).map(function (k) { return M.tries[k]; }).filter(function (x) { return x.categorie === "publicites" && x.archive && !x.corbeille_le; }); }
  function voirCategorie(c) {
    var nomL = nomCat(c), d = M.dossiers.filter(function (x) { return x.nom === nomL; })[0];
    if (!d) return St.signaler("Le libellé « " + nomL + " » apparaîtra après le premier tri.");
    M.dossier = d.id; M.client = ""; M.q = ""; M.filtre = ""; M.ouvert = null; M.fil = null; M.sel = {}; M.curseur = -1;
    charger().then(redessiner);
  }
  St.triMailsActif = triActif;
  St.basculerTriMails = function (actif) {
    return St.enregistrer("reglages", { cle: "tri_mails", valeur: Object.assign({}, reglage("tri_mails"), { actif: actif }), modifie_le: new Date().toISOString() })
      .then(function () { St.signaler(actif ? "Le tri automatique est en route" : "Le tri automatique est coupé"); redessiner(); });
  };
  function bandeauTri() {
    if (!triActif()) return el("div", { class: "mx-tri coupe" }, [St.icone("etiquette"), el("span", { class: "mx-tri-texte", text: "Le tri automatique de vos mails est coupé." }),
      el("button", { type: "button", class: "btn-texte petit", text: "Le remettre en route", onclick: function () { St.basculerTriMails(true); } })]);
    var semaine = Date.now() - 7 * 86400000, liste = Object.keys(M.tries).map(function (k) { return M.tries[k]; }).filter(function (x) { return new Date(x.trie_le).getTime() > semaine; });
    var ranges = liste.filter(function (x) { return x.categorie !== "autre" && x.categorie !== "publicites"; }).length, pubs = pubsEnAttente();
    var jetees = liste.filter(function (x) { return x.categorie === "publicites" && x.corbeille_le; }).length;
    var dernier = reglage("tri_mails").dernier_passage;
    var texte = ranges ? ranges + " mail" + (ranges > 1 ? "s" : "") + " rangé" + (ranges > 1 ? "s" : "") + " cette semaine" : "Rien à ranger pour l'instant";
    if (jetees) texte += (ranges ? ", " : ", ") + jetees + " publicité" + (jetees > 1 ? "s" : "") + " à la corbeille";
    return el("div", { class: "mx-tri", title: "Les mails triés restent dans la boîte de réception ; les publicités vont à la corbeille (30 jours)." }, [St.icone("etiquette"),
      el("span", { class: "mx-tri-texte" }, [el("b", { text: "Tri automatique" }), " · " + texte, dernier ? el("small", { text: " · passage à " + St.hm(dernier) }) : null]),
      el("span", { class: "mx-tri-actions" }, [
        jetees ? el("button", { type: "button", class: "btn-texte petit", text: "Voir la corbeille", title: "Les publicités y restent 30 jours : « Changer » en remet une dans la boîte", onclick: function () { aller({ dossier: "TRASH" }); } }) : null,
        pubs.length ? el("button", { type: "button", class: "btn-texte petit", text: "Voir les publicités", onclick: function () { voirCategorie("publicites"); } }) : null,
        pubs.length ? el("button", { type: "button", class: "btn-texte petit", text: "Tout mettre à la corbeille", onclick: viderPublicites }) : null,
        el("button", { type: "button", class: "btn-texte petit", text: "Trier maintenant", onclick: function (ev) {
          var b = ev.currentTarget; b.disabled = true; b.textContent = "Tri en cours…";
          (St.X.demo ? Promise.resolve({ tries: 0 }) : appel({ action: "trier" }, "tri-mails")).then(function (r) {
            St.signaler(r.boite === false ? "Aucune boîte Gmail reliée" : r.tries ? r.tries + " mail" + (r.tries > 1 ? "s" : "") + " rangé" + (r.tries > 1 ? "s" : "") : "Rien de nouveau à ranger");
            M.chargeLe = 0; return charger("meme");
          }).catch(function (e) { St.signaler(e.message, true); }).then(redessiner);
        } })])]);
  }
  function viderPublicites() {
    var n = pubsEnAttente().length;
    St.fenetre({ titre: "Mettre les publicités à la corbeille ?", corps: [el("p", { text: n + " publicité" + (n > 1 ? "s" : "") + " triée" + (n > 1 ? "s" : "") + " par l'agent iront dans la corbeille de Gmail. Elles y restent 30 jours : vous pouvez les récupérer d'un clic. Celles que vous avez remises dans la boîte de réception ou suivies (étoile) ne bougent pas." })],
      actions: [{ texte: "Annuler" }, { texte: "Mettre à la corbeille", principal: true, action: function (fermer) {
        fermer();
        if (St.X.demo) { pubsEnAttente().forEach(function (x) { x.corbeille_le = new Date().toISOString(); var f = M.demo.filter(function (y) { return y.id === x.fil_id; })[0]; if (f) f.corbeille = true; }); St.signaler(n + " publicité" + (n > 1 ? "s" : "") + " à la corbeille (démonstration)"); charger().then(redessiner); return; }
        appel({ action: "vider_publicites" }, "tri-mails").then(function (r) {
          St.signaler((r.corbeille || 0) + " publicité" + (r.corbeille > 1 ? "s" : "") + " à la corbeille (récupérables 30 jours dans Gmail)"); M.chargeLe = 0; return charger();
        }).catch(function (e) { St.signaler(e.message, true); }).then(redessiner);
      } }] });
  }
  function ligneTri(t) {
    var choix = el("select", { class: "mx-tri-choix", "aria-label": "Changer le rangement", onchange: function (ev) {
      var c = ev.target.value, adr = adresse(t.expediteur);
      var fin = function () {
        t.categorie = c; t.archive = false; t.corbeille_le = c === "publicites" ? new Date().toISOString() : null; t.raison = "corrigé par vous"; t.annule_le = new Date().toISOString();
        St.signaler("C'est noté : les prochains mails de " + (adr || "cet expéditeur") + " iront dans « " + nomCat(c) + " »."); M.chargeLe = 0; charger().then(redessiner);
      };
      if (St.X.demo) { var f = M.demo.filter(function (y) { return y.id === t.fil_id; })[0]; if (f) { f.archive = false; f.corbeille = c === "publicites"; } fin(); return; }
      appel({ action: "corriger", fil: t.fil_id, categorie: c }, "tri-mails").then(fin, function (e) { St.signaler(e.message, true); redessiner(); });
    } }, CATS.map(function (c) { return el("option", { value: c[0], selected: c[0] === t.categorie, text: c[1] }); }));
    return el("p", { class: "mx-tri-ligne" }, [St.icone("etiquette"),
      t.categorie === "autre" ? "Laissé sans libellé par le tri automatique" : t.categorie === "publicites" && t.corbeille_le ? "Publicité mise à la corbeille par le tri automatique (récupérable 30 jours)" : "Rangé dans « " + nomCat(t.categorie) + " »" + (t.archive ? ", sorti de la boîte de réception" : ""),
      t.raison ? el("small", { text: " (" + t.raison + ")" }) : null, el("span", { class: "espace" }), el("label", { class: "mx-tri-changer" }, ["Changer : ", choix])]);
  }

  // ---------- Lecture d'une conversation ----------
  function ouvrir(f) {
    M.ouvert = f.id; M.images = false; M.etendus = {}; var i = M.fils.indexOf(f); if (i >= 0) M.curseur = i;
    if (!f.lu) { f.lu = true; if (S.mailsNonLus) S.mailsNonLus--; }
    if (St.X.demo) { M.fil = { id: f.id, messages: f.messages.map(function (m) { return Object.assign({}, m, { objet: f.objet }); }), lien: "#" }; f.messages.forEach(function (m) { m.lu = true; }); redessiner(); haut(); return; }
    M.fil = { chargement: true, id: f.id, objet: f.objet }; redessiner(); haut();
    appel({ action: "fil", id: f.id }).then(function (l) { if (M.ouvert === f.id) { M.fil = l; redessiner(); } })
      .catch(function (e) { M.fil = null; M.ouvert = null; St.signaler(e.message, true); redessiner(); });
  }
  function haut() { var z = document.querySelector("#vue-mails .mx-lecteur"); if (z) z.scrollTop = 0; }
  function fermerLecture() { M.ouvert = null; M.fil = null; redessiner(); var li = document.querySelector(".mx-fil.curseur"); if (li) li.scrollIntoView({ block: "nearest" }); }
  function voisin(d) { var f = filCourant(), i = f ? M.fils.indexOf(f) + d : -1; if (M.fils[i]) { M.curseur = i; ouvrir(M.fils[i]); return true; } return false; }
  function filCourant() { return M.fils.filter(function (f) { return f.id === M.ouvert; })[0] || null; }
  function lecteur(volet) {
    var zone = el("section", { class: "mx-lecteur", "aria-label": "Lecture", "data-fil": M.ouvert || "" });
    if (!M.fil) { zone.appendChild(el("div", { class: "mx-accueil" }, [St.icone("mail", "grande-ic"), el("p", { text: "Aucune conversation ouverte." }),
      el("small", { text: "J et K pour descendre et monter, Entrée pour ouvrir, C pour écrire, ? pour tous les raccourcis." })])); return zone; }
    var f = filCourant() || { id: M.fil.id, suivi: false }, ms = M.fil.messages || [], dernier = ms[ms.length - 1] || {};
    var idx = M.fils.indexOf(filCourant());
    var objet = (ms[0] || {}).objet || f.objet || M.fil.objet || "(sans objet)";
    var e = null; ms.forEach(function (m) { if (!e && !moi(m.de)) e = clientDe(m.de); });
    zone.appendChild(el("div", { class: "mx-barre-lecture" }, [
      volet ? outil("fermer", "Fermer (U)", fermerLecture) : outil("gauche", "Revenir à la liste (U)", fermerLecture), el("span", { class: "mx-sep" }),
      outil("archiver", "Archiver (E)", function () { ranger([f.id], "archiver"); }), outil("alerte", "Indésirable (!)", function () { ranger([f.id], "indesirable"); }),
      outil("corbeille", "Corbeille (#)", function () { ranger([f.id], "corbeille"); }), el("span", { class: "mx-sep" }),
      outil("mail", "Marquer comme non lu (Maj+U)", function () { ranger([f.id], "non_lu"); }),
      el("button", { type: "button", class: "btn-icone petit mx-etoile" + (f.suivi ? " oui" : ""), title: "Suivre (S)", "aria-label": "Suivre", "aria-pressed": f.suivi ? "true" : "false", onclick: function () { ranger([f.id], f.suivi ? "non_suivi" : "suivi"); } }, [St.icone("etoile")]),
      outil("etiquette", "Libellé (L)", function () { libeller([f.id]); }),
      outil("taches", "Créer une tâche", function () { tache(objet, e, M.fil.lien); }),
      M.dossier !== "INBOX" ? outil("boite", "Remettre dans la boîte de réception", function () { ranger([f.id], "reception"); }) : null,
      el("span", { class: "espace" }),
      idx >= 0 ? el("span", { class: "mx-pages" }, [el("small", { text: (M.page * PAR_PAGE + idx + 1) + " sur " + (M.page * PAR_PAGE + M.fils.length) + (M.suite ? "+" : "") }),
        el("button", { type: "button", class: "btn-icone petit", title: "Plus récent (K)", "aria-label": "Plus récent", disabled: idx <= 0, onclick: function () { voisin(-1); } }, [St.icone("gauche")]),
        el("button", { type: "button", class: "btn-icone petit", title: "Plus ancien (J)", "aria-label": "Plus ancien", disabled: idx >= M.fils.length - 1, onclick: function () { voisin(1); } }, [St.icone("droite")])]) : null,
      M.fil.lien && M.fil.lien !== "#" ? el("a", { class: "btn-icone petit", href: M.fil.lien, target: "_blank", rel: "noopener", title: "Ouvrir dans Gmail", "aria-label": "Ouvrir dans Gmail" }, [St.icone("lien")]) : null
    ]));
    var corps = el("div", { class: "mx-lecture-corps" });
    zone.appendChild(corps);
    var t = M.tries[f.id];
    corps.appendChild(el("div", { class: "mx-objet-ligne-haut" }, [el("h2", { class: "mx-objet", text: objet }),
      e ? el("a", { class: "mx-puce mx-puce-client", href: "#" + e.slug, style: { "--c": e.couleur } }, [el("i", { class: "pastille-client" }), e.nom]) : null,
      t && t.categorie !== "autre" && !(e && t.categorie === "clientes") ? el("span", { class: "mx-puce", text: nomCat(t.categorie) }) : null]));
    if (M.fil.chargement) { corps.appendChild(el("p", { class: "aside", text: "Ouverture de la conversation…" })); return zone; }
    if (t) corps.appendChild(ligneTri(t));
    if (e) corps.appendChild(carteClient(e));
    var dernierOuvert = ms.length - 1;
    // Plus de trois messages repliés d'affilée : un seul bouton « n messages plus anciens », comme Gmail
    var replies = ms.map(function (m, i) { return !(i === dernierOuvert || !m.lu || M.etendus[m.id]); });
    var i = 0;
    while (i < ms.length) {
      var m = ms[i];
      if (replies[i] && i > 0) {
        var j = i; while (j < ms.length && replies[j]) j++;
        if (j - i >= 3 && !M.tousEtendus) {
          var n = j - i;
          corps.appendChild(el("button", { type: "button", class: "mx-plus-messages", onclick: function () { M.tousEtendus = true; redessiner(); } }, [el("span", { text: n + " messages plus anciens" })]));
          i = j; continue;
        }
      }
      corps.appendChild(!replies[i] ? messageComplet(m) : (function (m) { return el("button", { type: "button", class: "mx-message replie", onclick: function () { M.etendus[m.id] = true; redessiner(); } }, [
        avatar(m.de), el("b", { text: moi(m.de) ? "Moi" : nom(m.de) }), el("span", { class: "mx-extrait", text: m.extrait || "" }), el("small", { text: dateCourte(m.date) })]); })(m));
      i++;
    }
    corps.appendChild(el("div", { class: "mx-repondre" }, [
      el("button", { type: "button", class: "btn-texte", title: "Répondre (R)", onclick: function () { ecrire({ mode: "repondre", origine: dernier }); } }, [St.icone("repondre"), "Répondre"]),
      el("button", { type: "button", class: "btn-texte", title: "Répondre à tous (A)", onclick: function () { ecrire({ mode: "repondre_tous", origine: dernier }); } }, [St.icone("personnes"), "Répondre à tous"]),
      el("button", { type: "button", class: "btn-texte", title: "Transférer (F)", onclick: function () { ecrire({ mode: "transferer", origine: dernier }); } }, [St.icone("transferer"), "Transférer"])
    ]));
    return zone;
  }
  function avatar(de) { var e = clientDe(de); return el("span", { class: "avatar", style: { "--c": moi(de) ? "var(--terre)" : e ? e.couleur : "#8B8178" }, text: St.initiales(moi(de) ? (MARQUE.proprietaire || "L R") : nom(de)) }); }
  function carteClient(e) {
    var pubs = St.publicationsVisibles().filter(function (p) { return p.espace_id === e.id; });
    var prochaine = pubs.filter(function (p) { return p.date_prevue && new Date(p.date_prevue) >= new Date(); }).sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); })[0];
    return el("a", { class: "mx-carte-client", href: "#" + e.slug, style: { "--c": e.couleur } }, [St.logoEspace(e, "petit"), el("span", {}, [el("b", { text: e.nom }),
      el("small", { text: [prochaine ? "prochaine : " + (prochaine.titre || "publication") + ", " + St.quand(prochaine.date_prevue) : null].filter(Boolean).join(" · ") || "Rien en attente" })]),
      St.icone("fleche")]);
  }
  function messageComplet(m) {
    var corps;
    if (m.html) {
      var html = m.html.replace(/cid:([^"'\s)]+)/g, function (x, cid) { return (m.images || {})[cid] || x; });
      // Tout ce qui viendrait d'ailleurs (images, srcset, fonds, styles, polices) est bloqué par une règle de sécurité
      // du cadre lui-même, pas seulement les balises <img> : rien ne peut signaler à l'expéditeur que le mail est lu.
      var bloque = !M.images && /(src|srcset|background|poster)\s*=\s*["']?\s*(https?:)?\/\/|url\(\s*["']?\s*(https?:)?\/\/|@import/i.test(html);
      if (bloque) html = html.replace(/(<img[^>]+)src=(["']?)https?:/gi, "$1data-bloque=$2https:");
      var cadre = el("iframe", { class: "mx-html", sandbox: "allow-popups allow-popups-to-escape-sandbox", title: "Contenu du mail", referrerpolicy: "no-referrer" });
      var regle = "default-src 'none'; style-src 'unsafe-inline'; font-src data:; media-src data: blob:; img-src data: blob:" + (M.images ? " https: http:" : "");
      cadre.srcdoc = '<meta http-equiv="Content-Security-Policy" content="' + regle + '"><base target="_blank"><meta name="referrer" content="no-referrer"><style>body{font:14px/1.55 -apple-system,Segoe UI,Arial,sans-serif;color:#1E1A17;background:#fff;margin:4px 2px;word-wrap:break-word}img{max-width:100%;height:auto}blockquote{margin:0 0 0 .8ex;border-left:2px solid #ddd;padding-left:1ex;color:#555}</style>' + html;
      cadre.addEventListener("load", function () { try { cadre.style.height = Math.min(6000, cadre.contentDocument.documentElement.scrollHeight + 12) + "px"; } catch (x) { cadre.style.height = "60vh"; } });
      corps = el("div", {}, [bloque ? el("p", { class: "aside" }, ["Images distantes bloquées (elles peuvent servir à pister la lecture). ", el("button", { type: "button", class: "btn-texte petit", text: "Les afficher", onclick: function () { M.images = true; redessiner(); } })]) : null, cadre]);
    } else corps = el("div", { class: "mx-texte", text: m.texte || "" });
    var e = moi(m.de) ? null : clientDe(m.de);
    return el("article", { class: "mx-message" }, [
      el("header", {}, [avatar(m.de), el("span", { class: "mx-exp" }, [el("b", { text: moi(m.de) ? "Moi" : nom(m.de) }), el("small", { text: " <" + adresse(m.de) + ">" }),
        e ? el("a", { class: "puce-client", href: "#" + e.slug, style: { "--c": e.couleur } }, [el("i", { class: "pastille-client" }), e.nom]) : null,
        el("br"), el("small", { text: "à " + (m.a || "") + (m.cc ? " · cc " + m.cc : "") })]),
        el("small", { class: "mx-date-long", text: St.fmt(m.date, { weekday: "short", day: "numeric", month: "short" }) + " · " + St.hm(m.date) }),
        el("span", { class: "mx-actions-message" }, [outil("repondre", "Répondre", function () { ecrire({ mode: "repondre", origine: m }); }), outil("transferer", "Transférer", function () { ecrire({ mode: "transferer", origine: m }); })])]),
      corps,
      (m.pieces || []).length ? el("div", { class: "mx-pieces" }, m.pieces.map(function (p) {
        var range = M.ranges[m.id + "/" + p.id];
        return el("span", { class: "mx-piece-bloc" }, [
          el("button", { type: "button", class: "mx-piece", onclick: function () { telecharger(m, p); } }, [St.icone(/^image\//.test(p.type || "") ? "publications" : "trombone"),
            el("span", {}, [el("b", { text: p.nom }), el("small", { text: range ? "Dans la médiathèque de " + range : St.tailleFichier(p.taille || 0) })])]),
          el("button", { type: "button", class: "btn-icone petit mx-piece-ranger" + (range ? " fait" : ""), title: "Ajouter à la médiathèque d'un client", "aria-label": "Ajouter « " + p.nom + " » à la médiathèque d'un client",
            onclick: function () { versMediatheque(m, [p]); } }, [St.icone(range ? "valider" : "mediatheque")])]);
      }).concat(m.pieces.length > 1 ? [el("button", { type: "button", class: "btn-texte mx-tout-ranger", onclick: function () { versMediatheque(m, m.pieces); } }, [St.icone("mediatheque"), "Tout ajouter à la médiathèque"])] : [])) : null
    ]);
  }
  // Octets d'une pièce jointe reçue (Gmail), en fichier prêt à ranger ou à ouvrir
  function fichierPiece(m, p) {
    if (p.demo) return p.demo().then(function (b) { return new File([b], p.nom, { type: p.type || b.type }); });
    if (St.X.demo) return Promise.reject(new Error("pièce jointe de démonstration"));
    return appel({ action: "piece", id: m.id, piece: p.id }).then(function (x) {
      var octets = atob(x.contenu), tab = new Uint8Array(octets.length); for (var i = 0; i < octets.length; i++) tab[i] = octets.charCodeAt(i);
      return new File([tab], x.nom || p.nom, { type: x.type || p.type || "application/octet-stream" });
    });
  }
  function telecharger(m, p) {
    St.signaler("Ouverture de « " + p.nom + " »…");
    var w = /^(image\/|application\/pdf)/.test(p.type || "") ? window.open("", "_blank") : null;
    fichierPiece(m, p).then(function (f) {
      var url = URL.createObjectURL(f);
      if (w) w.location = url; else { var a = el("a", { href: url, download: f.name }); document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }).catch(function (e) { if (w) w.close(); St.signaler(e.message, true); });
  }
  // Pièces jointes reçues -> médiathèque d'un client (dossier « Reçu par mail » par défaut)
  function versMediatheque(m, pieces) {
    var exp = moi(m.de) ? null : clientDe(m.de), e0 = exp || clientDuFil(M.fil || {}) || null;
    var choisies = {}; pieces.forEach(function (p) { choisies[p.id] = true; });
    var client = el("select", { "aria-label": "Client", onchange: function () { majDossiers(); } },
      [el("option", { value: "", text: "Choisir un client" })].concat(St.espacesActifs().map(function (e) { return el("option", { value: e.id, selected: e0 && e.id === e0.id, text: e.nom }); })));
    var liste = el("datalist", { id: "mx-dossiers-media" });
    var dossier = el("input", { type: "text", value: "Reçu par mail", list: "mx-dossiers-media", "aria-label": "Dossier" });
    function majDossiers() {
      liste.textContent = "";
      Array.from(new Set(S.medias.filter(function (x) { return x.espace_id === client.value && x.dossier; }).map(function (x) { return x.dossier; }))).sort().forEach(function (d) { liste.appendChild(el("option", { value: d })); });
    }
    majDossiers();
    var partage = el("input", { type: "checkbox", checked: !!exp });
    var corps = [St.aides.champ("Client", client), St.aides.champ("Dossier", dossier), liste,
      el("label", { class: "case-option" }, [partage, el("span", {}, [el("b", { text: "Visible par le client" }), el("small", { text: "Sinon, réservé à vous (vous pourrez le partager plus tard depuis la médiathèque)." })])])];
    if (pieces.length > 1) corps.push(el("div", { class: "mx-choix-pieces" }, pieces.map(function (p) {
      return el("label", { class: "case-ligne" }, [el("input", { type: "checkbox", checked: true, onchange: function (ev) { choisies[p.id] = ev.target.checked; } }), el("span", { text: p.nom + " · " + St.tailleFichier(p.taille || 0) })]);
    })));
    St.fenetre({ titre: pieces.length > 1 ? "Ajouter les pièces jointes à la médiathèque" : "Ajouter à la médiathèque", sous: pieces.length > 1 ? null : pieces[0].nom, corps: corps,
      actions: [{ texte: "Annuler" }, { texte: "Ajouter", principal: true, action: function (fermer) {
        var e = St.espace(client.value); if (!e) { client.focus(); return St.signaler("Choisissez le client", true); }
        var l = pieces.filter(function (p) { return choisies[p.id]; }); if (!l.length) return;
        var d = dossier.value.trim() || "Reçu par mail";
        fermer(); St.signaler("Ajout de " + l.length + " fichier" + (l.length > 1 ? "s" : "") + " à la médiathèque de " + e.nom + "…");
        l.reduce(function (suite, p) {
          return suite.then(function () { return fichierPiece(m, p); }).then(function (f) { return St.televerser(f, e.id, d, { visibilite: partage.checked ? "partage" : "interne" }); })
            .then(function () { M.ranges[m.id + "/" + p.id] = e.nom; });
        }, Promise.resolve()).then(function () {
          St.signaler(l.length > 1 ? l.length + " fichiers ajoutés à la médiathèque de " + e.nom : "Ajouté à la médiathèque de " + e.nom + " (dossier " + d + ")"); redessiner();
        }).catch(function (x) { St.signaler("Ajout impossible : " + x.message, true); redessiner(); });
      } }] });
  }
  function tache(objet, e, lien) {
    St.creer("taches", { titre: "Répondre : " + objet, notes: lien && lien !== "#" ? "Mail : " + lien : null, espace_id: e ? e.id : null, echeance: St.iso(new Date()), priorite: "moyenne", statut: "a-faire" })
      .then(function () { St.signaler("Tâche créée pour aujourd'hui"); });
  }

  // ---------- Ranger, libeller ----------
  function ranger(ids, quoi) {
    var sort = ["archiver", "corbeille", "indesirable"].indexOf(quoi) >= 0 && M.dossier !== "TOUS" || (quoi === "reception" && M.dossier !== "INBOX");
    var noms = { archiver: "Archivée", corbeille: "Mise à la corbeille", indesirable: "Signalée comme indésirable", lu: "Marquée comme lue", non_lu: "Marquée comme non lue", suivi: "Suivie", non_suivi: "Plus suivie", reception: "Remise dans la boîte" };
    ids.forEach(function (id) {
      var f = M.fils.filter(function (x) { return x.id === id; })[0]; if (!f) return;
      if (quoi === "lu") f.lu = true; if (quoi === "non_lu") f.lu = false; if (quoi === "suivi") f.suivi = true; if (quoi === "non_suivi") f.suivi = false;
      if (St.X.demo) { if (quoi === "archiver") f.archive = true; if (quoi === "corbeille") f.corbeille = true; }
    });
    var avant = M.fils.slice();
    if (sort) { M.fils = M.fils.filter(function (f) { return ids.indexOf(f.id) < 0; }); if (ids.indexOf(M.ouvert) >= 0) { M.ouvert = null; M.fil = null; } }
    if (quoi === "non_lu" && ids.indexOf(M.ouvert) >= 0) { M.ouvert = null; M.fil = null; }
    M.sel = {}; redessiner();
    var n = ids.length > 1 ? ids.length + " conversations : " : "";
    St.signaler(n + (noms[quoi] || "C'est fait").toLowerCase().replace(/^./, function (c) { return n ? c : c.toUpperCase(); }) + (quoi === "corbeille" ? " (récupérable 30 jours)" : ""));
    if (St.X.demo) return;
    appel({ action: "ranger", ids: ids, quoi: quoi }).catch(function (e) { St.signaler(e.message, true); M.fils = avant; redessiner(); });
  }
  function libeller(ids) {
    var perso = M.dossiers.filter(function (x) { return x.type === "perso"; });
    var choix = el("div", { class: "cases" }, perso.map(function (x) { return el("label", { class: "case" }, [el("input", { type: "checkbox", value: x.id }), x.nom]); }));
    St.fenetre({ titre: "Libellés", sous: ids.length > 1 ? ids.length + " conversations" : null, corps: [perso.length ? choix : el("p", { class: "aside", text: "Aucun libellé : créez-en un." }),
      el("button", { type: "button", class: "btn-texte", onclick: function () { document.querySelector("dialog[open]").close(); nouveauLibelle(function () { libeller(ids); }); } }, [St.icone("plus"), "Nouveau libellé"])],
      actions: [{ texte: "Annuler" }, { texte: "Appliquer", principal: true, action: function (f) {
        var ajout = Array.from(choix.querySelectorAll("input:checked")).map(function (x) { return x.value; }); f();
        if (!ajout.length) return;
        if (St.X.demo) return St.signaler("Libellé appliqué (démonstration)");
        appel({ action: "libeller", ids: ids, ajout: ajout, retrait: [] }).then(function () { St.signaler("Libellé appliqué"); charger().then(redessiner); }, function (e) { St.signaler(e.message, true); });
      } }] });
  }
  function relier() {
    if (St.X.demo) return St.signaler("En démonstration, aucune boîte n'est reliée.");
    St.X.db.functions.invoke("connexion-google", { body: {} }).then(function (r) {
      if (r.error || !r.data || !r.data.url) return St.signaler("Impossible d'ouvrir Google : " + ((r.data && r.data.erreur) || (r.error && r.error.message) || ""), true);
      location.href = r.data.url;
    });
  }
  St.relierGmail = relier;

  // ======================================================================
  // Rédaction : fenêtre en bas à droite, mise en forme, signature, réponses types, pièces jointes glissées,
  // brouillon enregistré tout seul, annulation d'envoi, envoi programmé
  // ======================================================================
  var redaction = null;
  function ecrire(o) {
    if (redaction && !confirm("Un message est déjà en cours d'écriture. Le remplacer ?")) return;
    if (redaction) redaction.fermer(true);
    var l = o.origine, mode = o.mode || "nouveau", brouillonId = o.brouillon_id || null, pieces = [], modifie = false, minuterie = null;
    var re = function (s) { return /^(re|tr|fwd)\s*:/i.test(s || "") ? s : (mode === "transferer" ? "Tr : " : "Re : ") + (s || ""); };
    var aDefaut = mode === "repondre" || mode === "repondre_tous" ? (moi(l.de) ? l.a : adresse(l.de)) : (o.a || "");
    var ccDefaut = mode === "repondre_tous" ? [l.a, l.cc].filter(Boolean).join(",").split(",").map(adresse).filter(function (x) { return x && !moi(x) && x !== adresse(aDefaut); }).join(", ") : (o.cc || "");
    var a = champAdresses(aDefaut, "À"), cc = champAdresses(ccDefaut, "Cc"), cci = champAdresses("", "Cci");
    var ligneCc = el("div", { class: "mx-ligne", hidden: !ccDefaut }, [el("span", { text: "Cc" }), cc.el]), ligneCci = el("div", { class: "mx-ligne", hidden: true }, [el("span", { text: "Cci" }), cci.el]);
    var objet = el("input", { type: "text", class: "mx-objet-champ", placeholder: "Objet", value: l ? re(l.objet) : (o.objet || ""), "aria-label": "Objet" });
    var sigs = St.signatures(), sigId = mode === "nouveau" ? sigs.nouveau : sigs.reponse;
    var sig = sigs.liste.filter(function (s) { return s.id === sigId; })[0];
    var depart = (o.html || "") + (o.sansSignature || !sig ? "" : '<p><br></p><div class="signature-mail" data-signature="' + sig.id + '">-- <br>' + sig.html + "</div>");
    var choixSig = sigs.liste.length ? el("select", { class: "petit", "aria-label": "Signature", title: "Signature", onchange: function () {
      var z = ed.zone.querySelector(".signature-mail"), s = sigs.liste.filter(function (x) { return x.id === choixSig.value; })[0];
      if (z) z.remove(); if (s) ed.zone.insertAdjacentHTML("beforeend", '<div class="signature-mail" data-signature="' + s.id + '">-- <br>' + s.html + "</div>");
    } }, [el("option", { value: "", text: "Sans signature" })].concat(sigs.liste.map(function (s) { return el("option", { value: s.id, selected: sig && s.id === sig.id, text: s.nom }); }))) : null;
    var modeles = St.modelesMail();
    var choixModele = modeles.length ? el("select", { class: "petit", "aria-label": "Réponse type", title: "Insérer une réponse type", onchange: function () {
      var m = modeles.filter(function (x) { return x.id === choixModele.value; })[0]; choixModele.value = ""; if (!m) return;
      ed.inserer(m.html); if (m.objet && !objet.value.trim()) objet.value = m.objet;
    } }, [el("option", { value: "", text: "Réponses types…" })].concat(modeles.map(function (m) { return el("option", { value: m.id, text: m.nom }); }))) : null;
    var fichier = el("input", { type: "file", multiple: true, hidden: true, onchange: function () { ajouterFichiers(fichier.files); fichier.value = ""; } });
    var ed = St.editeurRiche(depart, { label: "Message", aide: mode === "transferer" ? "Un mot avant le message transféré…" : "Votre message",
      extra: [el("span", { class: "espace" }), el("button", { type: "button", class: "btn-icone petit", title: "Joindre un fichier", "aria-label": "Joindre un fichier", onclick: function () { fichier.click(); } }, [St.icone("trombone")]),
        St.choisirDocuments ? el("button", { type: "button", class: "btn-icone petit", title: "Joindre depuis le studio (médiathèque, documents, factures)", "aria-label": "Joindre depuis le studio", onclick: function () {
          var dest = String(a.valeur() || "").split(",").map(function (x) { return clientDe(x); }).filter(Boolean)[0] || (l && clientDe(l.de));
          St.choisirDocuments({ espace: dest ? dest.id : "" }).then(function (fs) { ajouterFichiers(fs); });
        } }, [St.icone("mediatheque")]) : null, choixModele, choixSig] });
    var listePieces = el("div", { class: "mx-pieces-jointes" });
    function dessinerPieces() {
      listePieces.textContent = "";
      pieces.forEach(function (p, i) { listePieces.appendChild(el("span", { class: "puce" }, [St.icone("trombone"), p.nom + " · " + Math.max(1, Math.round(p.taille / 1024)) + " Ko",
        el("button", { type: "button", class: "btn-icone petit", "aria-label": "Retirer " + p.nom, onclick: function () { pieces.splice(i, 1); dessinerPieces(); } }, [St.icone("fermer")])])); });
      if (mode === "transferer" && l && (l.pieces || []).length) listePieces.appendChild(el("small", { class: "aside", text: "Les pièces jointes d'origine sont transférées." }));
    }
    function ajouterFichiers(files) {
      Array.prototype.forEach.call(files || [], function (f) {
        if (pieces.reduce(function (s, p) { return s + p.taille; }, 0) + f.size > 20e6) return St.signaler("20 Mo au plus de pièces jointes", true);
        var r = new FileReader(); r.onload = function () { pieces.push({ nom: f.name, type: f.type, taille: f.size, contenu: String(r.result).split(",")[1] }); dessinerPieces(); modifie = true; }; r.readAsDataURL(f);
      });
    }
    dessinerPieces();
    if (o.fichiers) ajouterFichiers(o.fichiers);
    var titre = el("b", { text: mode === "nouveau" ? "Nouveau message" : mode === "transferer" ? "Transférer" : "Répondre" + (l ? " à " + (moi(l.de) ? nom(l.a) : nom(l.de)) : "") });
    var fen = el("section", { class: "mx-redaction", role: "dialog", "aria-label": "Rédaction",
      ondragover: function (ev) { ev.preventDefault(); fen.classList.add("survol"); }, ondragleave: function () { fen.classList.remove("survol"); },
      ondrop: function (ev) { ev.preventDefault(); fen.classList.remove("survol"); ajouterFichiers(ev.dataTransfer.files); } }, [
      el("header", { onclick: function (ev) { if (ev.target.closest("button")) return; fen.classList.toggle("reduite"); } }, [titre, el("span", { class: "espace" }),
        el("button", { type: "button", class: "btn-icone petit", title: "Réduire", "aria-label": "Réduire", onclick: function () { fen.classList.toggle("reduite"); } }, ["–"]),
        el("button", { type: "button", class: "btn-icone petit", title: "Agrandir", "aria-label": "Agrandir", onclick: function () { fen.classList.toggle("grande"); } }, ["⤢"]),
        el("button", { type: "button", class: "btn-icone petit", title: "Fermer (le brouillon est gardé)", "aria-label": "Fermer", onclick: function () { fermer(); } }, [St.icone("fermer")])]),
      el("div", { class: "mx-champs" }, [
        el("div", { class: "mx-ligne" }, [el("span", { text: "À" }), a.el, el("button", { type: "button", class: "btn-texte petit", text: "Cc Cci", onclick: function () { ligneCc.hidden = false; ligneCci.hidden = false; } })]),
        ligneCc, ligneCci, el("div", { class: "mx-ligne" }, [objet])]),
      ed.el, listePieces, fichier,
      el("footer", {}, [
        el("span", { class: "mx-envoyer" }, [
          el("button", { type: "button", class: "btn-plein", title: "Envoyer (Cmd+Entrée)", onclick: function () { partir(); } }, [St.icone("envoyer"), "Envoyer"]),
          el("button", { type: "button", class: "btn-plein mx-plus-envoi", title: "Programmer l'envoi", "aria-label": "Programmer l'envoi", onclick: function () { programmer(); } }, [St.icone("horloge")])]),
        el("small", { class: "mx-etat", id: "mx-etat" }),
        el("span", { class: "espace" }),
        el("button", { type: "button", class: "btn-icone petit", title: "Supprimer le brouillon", "aria-label": "Supprimer le brouillon", onclick: function () {
          if (!ed.vide() && !confirm("Abandonner ce message ?")) return; jeter();
        } }, [St.icone("corbeille")])])
    ]);
    document.body.appendChild(fen);
    [a, cc, cci].forEach(function (x) { x.input.addEventListener("input", function () { modifie = true; }); });
    objet.addEventListener("input", function () { modifie = true; }); ed.zone.addEventListener("input", function () { modifie = true; });
    fen.addEventListener("keydown", function (ev) { if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") { ev.preventDefault(); partir(); } if (ev.key === "Escape") { ev.stopPropagation(); fermer(); } });
    setTimeout(function () { (mode === "repondre" || mode === "repondre_tous" ? ed.zone : a.input).focus(); if (mode !== "nouveau") { var r = document.createRange(); r.setStart(ed.zone, 0); r.collapse(true); var s = getSelection(); s.removeAllRanges(); s.addRange(r); } }, 30);
    var etat = function (t) { var z = fen.querySelector(".mx-etat"); if (z) z.textContent = t; };
    function contenu() { return { mode: mode, origine: l ? l.id : null, a: a.valeur(), cc: cc.valeur(), cci: cci.valeur(), objet: objet.value, html: ed.html(), pieces: pieces.map(function (p) { return { nom: p.nom, type: p.type, contenu: p.contenu }; }) }; }
    // Brouillon gardé dans Gmail, toutes les 20 secondes après une modification
    minuterie = setInterval(function () { if (modifie && !St.X.demo && (a.valeur() || objet.value || !ed.vide())) brouillon(); }, 20000);
    function brouillon() {
      modifie = false; etat("Enregistrement…");
      return appel(Object.assign({ action: "brouillon", brouillon_id: brouillonId }, contenu())).then(function (r) { brouillonId = r.brouillon_id || brouillonId; etat("Brouillon enregistré " + St.hm(new Date())); }, function () { etat("Brouillon non enregistré"); modifie = true; });
    }
    function fermer(silencieux) {
      clearInterval(minuterie); fen.remove(); redaction = null;
      if (!silencieux && modifie && !St.X.demo && (a.valeur() || objet.value || !ed.vide())) brouillon().then(function () { St.signaler("Brouillon gardé dans Gmail"); });
    }
    function jeter() { clearInterval(minuterie); fen.remove(); redaction = null; St.signaler(brouillonId ? "Message abandonné (le brouillon reste dans Gmail > Brouillons)" : "Message abandonné"); }
    function verifier() {
      if (!a.valeur() && !cc.valeur() && !cci.valeur()) { a.input.focus(); St.signaler("Ajoutez au moins un destinataire", true); return false; }
      if (!objet.value.trim() && !confirm("Envoyer sans objet ?")) { objet.focus(); return false; }
      if (/pi[eè]ce jointe|ci-joint|en pj\b/i.test(ed.zone.textContent) && !pieces.length && mode !== "transferer" && !confirm("Vous parlez d'une pièce jointe, mais il n'y en a pas. Envoyer quand même ?")) return false;
      return true;
    }
    // Envoyer, avec quelques secondes pour se raviser (réglable dans Réglages > Mails)
    function partir() {
      if (!verifier()) return;
      var c = contenu(), delai = St.reglagesMails().annulation, annule = false;
      clearInterval(minuterie); fen.hidden = true;
      var envoi = function () {
        if (annule) return;
        fen.remove(); redaction = null;
        if (St.X.demo) return St.signaler("En démonstration, rien n'est envoyé.");
        appel(Object.assign({ action: "envoyer", brouillon_id: brouillonId }, c)).then(function () { St.signaler("Message envoyé"); if (M.dossier === "SENT" || M.ouvert) charger().then(function () { if (M.ouvert) { var f = filCourant(); if (f) ouvrir(f); } else redessiner(); }); },
          function (e) { St.signaler("Non envoyé : " + e.message, true); fen.hidden = false; document.body.appendChild(fen); redaction = api; });
      };
      if (!delai) return envoi();
      var t = setTimeout(envoi, delai * 1000);
      toastAnnuler("Envoi dans " + delai + " s", function () { annule = true; clearTimeout(t); fen.hidden = false; St.signaler("Envoi annulé : le message est rouvert"); }, delai);
    }
    function programmer() {
      if (!verifier()) return;
      var demain = new Date(); demain.setDate(demain.getDate() + 1); demain.setHours(8, 0, 0, 0);
      var lundi = St.lundi(St.ajouterJours(new Date(), 7)); lundi.setHours(8, 0, 0, 0);
      var apresMidi = new Date(); apresMidi.setHours(14, 0, 0, 0); if (apresMidi < new Date()) apresMidi = null;
      var jour = el("input", { type: "date", value: St.iso(demain), "aria-label": "Jour" }), heure = el("input", { type: "time", value: "08:00", "aria-label": "Heure" });
      var vite = [apresMidi && ["Cet après-midi, 14 h", apresMidi], ["Demain, 8 h", demain], ["Lundi, 8 h", lundi]].filter(Boolean);
      var go = function (quand, fermerF) {
        if (quand < new Date()) return St.signaler("Choisissez un moment à venir", true);
        fermerF();
        if (St.X.demo) { clearInterval(minuterie); fen.remove(); redaction = null; return St.signaler("Démonstration : envoi programmé pour " + St.fmt(quand, { weekday: "long", day: "numeric", month: "long" }) + " " + St.hm(quand)); }
        appel(Object.assign({ action: "programmer", envoyer_le: quand.toISOString(), brouillon_id: brouillonId }, contenu())).then(function () {
          clearInterval(minuterie); fen.remove(); redaction = null;
          St.signaler("Envoi programmé : " + St.fmt(quand, { weekday: "long", day: "numeric", month: "long" }) + " à " + St.hm(quand)); charger().then(redessiner);
        }, function (e) { St.signaler(e.message, true); });
      };
      St.fenetre({ titre: "Programmer l'envoi", sous: "Le message partira tout seul depuis votre boîte, même ordinateur éteint.", corps: [
        el("div", { class: "pile-serree" }, vite.map(function (v) { return el("button", { type: "button", class: "choix-envoi", onclick: function () { go(v[1], function () { document.querySelector("dialog[open]").close(); }); } }, [el("b", { text: v[0] }), el("small", { text: St.fmt(v[1], { weekday: "long", day: "numeric", month: "long" }) })]); })),
        el("div", { class: "deux-colonnes" }, [jour, heure])],
        actions: [{ texte: "Annuler" }, { texte: "Programmer", principal: true, action: function (f) { var d = new Date(jour.value + "T" + (heure.value || "08:00") + ":00"); go(d, f); } }] });
    }
    var api = { fermer: fermer };
    redaction = api;
  }
  // Carnet d'adresses, comme Gmail : clientes du studio, personnes à qui Lili a écrit (dossier Envoyés),
  // correspondants de la boîte. Gardé en mémoire le temps de la visite, jamais enregistré ailleurs.
  var RE_ADRESSES = /(?:"([^"]*)"|([^<>,;"]*?))\s*<([^<>\s]+@[^<>\s]+)>|([^\s<>,;"]+@[^\s<>,;"]+)/g;
  function noterContacts(chaine, poids, date) {
    if (!chaine) return;
    var c = M.carnet || (M.carnet = {}), t = date ? +new Date(date) || 0 : 0, r;
    RE_ADRESSES.lastIndex = 0;
    while ((r = RE_ADRESSES.exec(String(chaine)))) {
      var email = (r[3] || r[4] || "").trim().toLowerCase(), n = (r[1] || r[2] || "").trim();
      if (!email || moi(email) || /no-?reply|ne-pas-repondre|nepasrepondre|mailer-daemon|notifications?@/.test(email)) continue;
      var x = c[email] || (c[email] = { email: email, nom: "", score: 0, dernier: 0 });
      if (n && n.indexOf("@") < 0 && (!x.nom || poids >= 3)) x.nom = n;
      x.score += poids; if (t > x.dernier) x.dernier = t;
    }
  }
  function chargerCarnet() {
    if (M.carnetCharge) return M.carnetCharge;
    if (St.X.demo) {
      if (!M.demo) M.demo = demoFils();
      M.demo.forEach(function (f) { (f.messages || []).forEach(function (m) { var envoye = moi(m.de); noterContacts(m.de, 1, m.date); noterContacts(m.a, envoye ? 3 : 1, m.date); noterContacts(m.cc, envoye ? 2 : 1, m.date); }); });
      return (M.carnetCharge = Promise.resolve());
    }
    // Trois pages du dossier Envoyés (120 conversations) : les destinataires comptent triple.
    var page = function (suite, n) {
      return appel({ action: "fils", dossier: "SENT", q: "", suite: suite || "" }).then(function (r) {
        (r.fils || []).forEach(function (f) { noterContacts(f.a, 3, f.date); (f.de || []).forEach(function (d) { noterContacts(d, 1, f.date); }); });
        if (r.suite && n < 3) return page(r.suite, n + 1);
      });
    };
    // Carnet Google (contacts et « autres contacts »), si la boîte a donné l'accord
    var google = appel({ action: "contacts" }).then(function (r) {
      M.contactsDroit = r.droit !== false;
      (r.contacts || []).forEach(function (x) { noterContacts(x.nom ? '"' + x.nom.replace(/"/g, "") + '" <' + x.email + ">" : x.email, x.carnet === "contacts" ? 2 : 1, null); });
    }).catch(function () {});
    M.carnetCharge = Promise.all([page("", 1), google]).catch(function () { M.carnetCharge = null; });
    return M.carnetCharge;
  }
  function contactsConnus() {
    var vus = {}, l = [];
    var ajouter = function (x, bonus) { var k = x.email.toLowerCase(); if (vus[k]) { vus[k].score += bonus; if (x.e && !vus[k].e) vus[k].e = x.e; if (x.nom && !vus[k].nom) vus[k].nom = x.nom; return; } vus[k] = { email: k, nom: x.nom || "", score: (x.score || 0) + bonus, dernier: x.dernier || 0, e: x.e || null }; l.push(vus[k]); };
    S.personnes.forEach(function (p) { if (p.email && p.role !== "proprietaire") { var m = S.membres.filter(function (x) { return x.personne_id === p.id; })[0]; ajouter({ email: p.email, nom: p.nom, e: m && St.espace(m.espace_id) }, 6); } });
    Object.keys(M.carnet || {}).forEach(function (k) { ajouter(M.carnet[k], 0); });
    M.fils.forEach(function (f) { (f.de || []).forEach(function (d) { var ad = adresse(d); if (ad && !moi(d)) ajouter({ email: ad, nom: nom(d), dernier: +new Date(f.date) || 0 }, 1); }); });
    l.forEach(function (c) { if (!c.e) c.e = clientDe(c.email); });
    return l;
  }
  function sansAccents(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  // Champ d'adresses avec propositions dès la première lettre (flèches, Entrée ou Tab pour choisir)
  function champAdresses(valeur, libelle) {
    var input = el("input", { type: "text", value: valeur || "", "aria-label": libelle, autocomplete: "off", spellcheck: "false", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false" });
    var menu = el("ul", { class: "mx-propositions", hidden: true, role: "listbox" });
    var resultats = [], actif = 0;
    chargerCarnet();
    var fermerMenu = function () { menu.hidden = true; input.setAttribute("aria-expanded", "false"); };
    var choisir = function (c) {
      var parts = input.value.split(/[,;]/); parts.pop();
      var deja = parts.map(function (x) { return adresse(x); });
      if (deja.indexOf(c.email) < 0) parts.push(c.email);
      input.value = parts.map(function (x) { return x.trim(); }).filter(Boolean).join(", ") + ", ";
      fermerMenu(); input.focus();
    };
    var marquer = function () { Array.prototype.forEach.call(menu.querySelectorAll("li[role=option]"), function (li, i) { li.classList.toggle("actif", i === actif); li.setAttribute("aria-selected", i === actif ? "true" : "false"); }); };
    var proposer = function () {
      var t = sansAccents(input.value.split(/[,;]/).pop().trim()); menu.textContent = ""; resultats = []; actif = 0;
      if (!t) { fermerMenu(); return; }
      var deja = input.value.split(/[,;]/).slice(0, -1).map(function (x) { return adresse(x); });
      resultats = contactsConnus().map(function (c) {
        var n = sansAccents(c.nom), e = c.email, debut = 0;
        if (e.indexOf(t) === 0 || n.indexOf(t) === 0) debut = 3;
        else if ((" " + n).indexOf(" " + t) >= 0 || /[._\-@]/.test(e) && e.split(/[._\-@]/).some(function (m) { return m.indexOf(t) === 0; })) debut = 2;
        else if (n.indexOf(t) >= 0 || e.indexOf(t) >= 0) debut = t.length >= 2 ? 1 : 0;
        return { c: c, d: debut };
      }).filter(function (x) { return x.d > 0 && deja.indexOf(x.c.email) < 0; })
        .sort(function (x, y) { return y.d - x.d || (y.c.e ? 1 : 0) - (x.c.e ? 1 : 0) || y.c.score - x.c.score || y.c.dernier - x.c.dernier; })
        .slice(0, 8).map(function (x) { return x.c; });
      resultats.forEach(function (c, i) {
        menu.appendChild(el("li", { role: "option", onmousedown: function (ev) { ev.preventDefault(); choisir(c); }, onmousemove: function () { if (actif !== i) { actif = i; marquer(); } } }, [
          el("span", { class: "mx-prop-initiale", style: c.e && c.e.couleur ? "background:" + St.foncee(c.e.couleur) : "", text: (c.nom || c.email).trim().charAt(0).toUpperCase() }),
          el("span", { class: "mx-prop-texte" }, [el("b", { text: c.nom || c.email }), el("small", { text: c.email + (c.e ? " · " + c.e.nom : "") })])]));
      });
      if (resultats.length && M.contactsDroit === false && St.relierGmail) menu.appendChild(el("li", { class: "mx-prop-pied", role: "presentation", onmousedown: function (ev) { ev.preventDefault(); } }, [
        el("small", { text: "Vos contacts Google n'apparaissent pas encore. " }), el("button", { type: "button", class: "btn-texte", text: "Les ajouter", onmousedown: function (ev) { ev.preventDefault(); St.relierGmail(); } })]));
      marquer(); menu.hidden = !resultats.length; input.setAttribute("aria-expanded", resultats.length ? "true" : "false");
    };
    input.addEventListener("input", proposer);
    input.addEventListener("keydown", function (ev) {
      if (menu.hidden || !resultats.length) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); actif = (actif + (ev.key === "ArrowDown" ? 1 : resultats.length - 1)) % resultats.length; marquer(); }
      else if (ev.key === "Enter" || ev.key === "Tab" && !ev.shiftKey) { ev.preventDefault(); choisir(resultats[actif]); }
      else if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); fermerMenu(); }
    });
    input.addEventListener("blur", function () { setTimeout(fermerMenu, 150); });
    return { el: el("div", { class: "mx-adresses" }, [input, menu]), input: input, valeur: function () { return input.value.split(/[,;]/).map(function (x) { return x.trim(); }).filter(Boolean).join(", "); } };
  }
  St.champAdresses = champAdresses;   // aussi pour les invités d'un rendez-vous (agenda.js, 10/12/2026)
  function toastAnnuler(texte, annuler, secondes) {
    var t = el("div", { class: "toast vu mx-toast", role: "status" }, [el("span", { text: texte }), el("button", { type: "button", class: "btn-texte", text: "Annuler", onclick: function () { t.remove(); annuler(); } })]);
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, secondes * 1000);
  }

  // ======================================================================
  // Raccourcis clavier façon Gmail (page Mails seulement)
  // ======================================================================
  var RACCOURCIS = [["C", "Nouveau message"], ["/", "Rechercher"], ["J / K", "Conversation suivante / précédente (aussi dans une conversation ouverte)"], ["Entrée ou O", "Ouvrir"],
    ["U ou Échap", "Revenir à la liste"], ["E", "Archiver"], ["!", "Indésirable"], ["#", "Corbeille"], ["[ / ]", "Archiver puis ouvrir la plus récente / la plus ancienne"],
    ["R", "Répondre"], ["A", "Répondre à tous"], ["F", "Transférer"], ["S", "Suivre (étoile)"], ["L", "Libellé"], ["X", "Sélectionner"], ["Maj+I / Maj+U", "Marquer lu / non lu"],
    ["G puis I", "Boîte de réception"], ["G puis S", "Suivis"], ["G puis T", "Envoyés"], ["G puis D", "Brouillons"], ["G puis A", "Tous les messages"],
    ["Cmd+Entrée", "Envoyer (dans un message)"], ["Cmd+\\", "Replier ou déplier le menu du studio"], ["?", "Cette aide"]];
  function aideClavier() {
    St.fenetre({ titre: "Raccourcis clavier", classe: "large", corps: [el("div", { class: "table-defile" }, [el("table", { class: "table-chiffres" }, [el("tbody", {}, RACCOURCIS.map(function (r) { return el("tr", {}, [el("td", {}, [el("kbd", { text: r[0] })]), el("td", { text: r[1] })]); }))])])], actions: [{ texte: "Fermer" }] });
  }
  var prefixeG = 0;
  V.toucheMails = function (ev) {
    if (redaction && document.querySelector(".mx-redaction:not([hidden])") && document.activeElement && document.activeElement.closest(".mx-redaction")) return false;
    if (M.curseur < 0 && M.fils.length && !M.ouvert && /^[xesl#!]$/.test(ev.key)) M.curseur = 0;
    var k = ev.key, f = M.fils[M.curseur], courant = filCourant() || f;
    var dernier = M.fil && M.fil.messages && M.fil.messages[M.fil.messages.length - 1];
    if (prefixeG && Date.now() - prefixeG < 1500) {
      prefixeG = 0; var cible = { i: "INBOX", s: "STARRED", t: "SENT", d: "DRAFT", a: "TOUS" }[k.toLowerCase()];
      if (cible) { aller({ dossier: cible }); return true; }
    }
    prefixeG = 0;
    if (k === "g" || k === "G") { prefixeG = Date.now(); return true; }
    if (k === "c" || k === "C" && !ev.shiftKey) { ecrire({}); return true; }
    if (k === "/") { var c = document.getElementById("mx-cherche"); if (c) { c.focus(); c.select(); } return true; }
    if (k === "?") { aideClavier(); return true; }
    if (k === "j" || k === "k" || k === "ArrowDown" && !M.ouvert || k === "ArrowUp" && !M.ouvert) {
      var bas = k === "j" || k === "ArrowDown";
      if (M.ouvert) { voisin(bas ? 1 : -1); return true; }
      M.curseur = Math.max(0, Math.min(M.fils.length - 1, M.curseur + (bas ? 1 : -1)));
      document.querySelectorAll(".mx-fil.curseur").forEach(function (x) { x.classList.remove("curseur"); });
      var li = document.querySelectorAll("#vue-mails .mx-liste > .mx-fil")[M.curseur];
      if (li) { li.classList.add("curseur"); li.scrollIntoView({ block: "nearest" }); }
      if (M.volet && !etroit() && M.ouvert && M.fils[M.curseur]) ouvrir(M.fils[M.curseur]);
      return true;
    }
    if ((k === "o" || k === "Enter") && f && !M.ouvert) { ouvrir(f); return true; }
    if ((k === "u" || k === "Escape") && M.ouvert) { fermerLecture(); return true; }
    if ((k === "[" || k === "]") && courant) { var i = M.fils.indexOf(courant), suivant = M.fils[k === "]" ? i + 1 : i - 1]; ranger([courant.id], "archiver"); if (suivant) ouvrir(suivant); return true; }
    if (k === "e" && courant) { ranger([courant.id], "archiver"); return true; }
    if (k === "!" && courant) { ranger([courant.id], "indesirable"); return true; }
    if (k === "#" && courant) { ranger([courant.id], "corbeille"); return true; }
    if (k === "s" && courant) { ranger([courant.id], courant.suivi ? "non_suivi" : "suivi"); return true; }
    if (k === "l" && courant) { libeller(Object.keys(M.sel).filter(function (x) { return M.sel[x]; }).length ? Object.keys(M.sel).filter(function (x) { return M.sel[x]; }) : [courant.id]); return true; }
    if (k === "x" && f) { M.sel[f.id] = !M.sel[f.id]; redessiner(); return true; }
    if (k === "I" && ev.shiftKey && courant) { ranger([courant.id], "lu"); return true; }
    if (k === "U" && ev.shiftKey && courant) { ranger([courant.id], "non_lu"); return true; }
    if (dernier && M.ouvert && (k === "r" || k === "a" || k === "f")) { ecrire({ mode: k === "r" ? "repondre" : k === "a" ? "repondre_tous" : "transferer", origine: dernier }); return true; }
    return false;
  };
  // Nouveaux mails : la liste se met à jour toute seule chaque minute quand la page est ouverte (en page 1)
  setInterval(function () {
    if (!St.X.demarre || St.X.demo || S.route.nom !== "mails" || M.charge || Date.now() < (M.pauseJusqu || 0) || M.page > 0 || document.hidden || St.enSaisie() || redaction || Object.keys(M.sel).some(function (k) { return M.sel[k]; })) return;
    var avant = (M.fils[0] || {}).id;
    charger("meme").then(function () { if ((M.fils[0] || {}).id !== avant) redessiner(); });
  }, 60000);
  St.ecrireMail = ecrire;
})(window.Studio);

/* Agenda (10/12/2026, demande d'Antonin : « un onglet agenda avec l'agenda personnel de Lili, qui est dans Apple
   Calendar »). Lili seule. #agenda?vue=semaine|mois|liste&jour=AAAA-MM-JJ
   Le Calendrier de son iPhone affiche en fait son agenda Google (compte Gmail) : la fonction « agenda » le lit avec la
   boîte Gmail déjà reliée au studio (pseudo-agenda « google »). En plus, au besoin, des calendriers iCloud en lecture
   seule par leur lien public (table agendas_externes, lien jamais lisible du navigateur). Rendez-vous lus à chaque
   période affichée, rien n'est gardé en base ; et les
   rendez-vous du studio (S.rdv, modifiables comme dans le calendrier). Agendas masqués d'un clic sur leur pastille
   (studio-agenda-masques, sur cet appareil). Classes ag-*. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;
  var M = { cle: null, evts: [], etat: "", message: "", erreurs: {}, n: 0, google: undefined };   // google : undefined = pas encore su
  var COULEURS = ["#5B7DB1", "#4F8A6E", "#8A63B3", "#C2873A", "#3E8A99", "#B35A7A"];
  var TERRE = "#A9553A", HAUTEUR = 44;

  function agendas() { return (S.agendas || []).slice().sort(function (a, b) { return (a.ordre || 0) - (b.ordre || 0) || String(a.cree_le).localeCompare(String(b.cree_le)); }); }
  // Agenda Google (lu par la boîte Gmail reliée) en tête, puis les agendas iCloud
  function tous() { return (M.google ? [{ id: "google", nom: "Agenda Google", couleur: "#8A63B3", actif: true, google: true }] : []).concat(agendas()); }
  function masques() { try { return JSON.parse(localStorage.getItem("studio-agenda-masques") || "[]"); } catch (e) { return []; } }
  function basculer(id) {
    var l = masques(), i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else l.push(id);
    try { localStorage.setItem("studio-agenda-masques", JSON.stringify(l)); } catch (e) { /* stockage refusé : tant pis */ }
    St.dessiner(false);
  }
  function telephone() { return matchMedia("(max-width: 700px)").matches; }
  var heure = function (d) { return d.getHours() + " h" + (d.getMinutes() ? St.pad(d.getMinutes()) : ""); };
  var jourLocal = function (s) { return new Date(s + "T00:00:00"); };

  // ---------- Période affichée ----------
  function periode(vue, ref) {
    if (vue === "mois") { var p = new Date(ref.getFullYear(), ref.getMonth(), 1), d = St.lundi(p); return { du: d, au: St.ajouterJours(d, 42), titre: St.fmt(p, { month: "long", year: "numeric" }), avant: new Date(ref.getFullYear(), ref.getMonth() - 1, 1), apres: new Date(ref.getFullYear(), ref.getMonth() + 1, 1) }; }
    if (vue === "liste") { var j = St.debutJour(ref); return { du: j, au: St.ajouterJours(j, 31), titre: "À partir du " + St.fmt(j, { day: "numeric", month: "long" }), avant: St.ajouterJours(j, -30), apres: St.ajouterJours(j, 30) }; }
    var l = St.lundi(ref), f = St.ajouterJours(l, 6);
    return { du: l, au: St.ajouterJours(l, 7), avant: St.ajouterJours(l, -7), apres: St.ajouterJours(l, 7),
      titre: l.getMonth() === f.getMonth() ? St.fmt(l, { day: "numeric" }) + " – " + St.fmt(f, { day: "numeric", month: "long", year: "numeric" }) : St.fmt(l, { day: "numeric", month: "short" }) + " – " + St.fmt(f, { day: "numeric", month: "short", year: "numeric" }) };
  }

  // ---------- Lecture des rendez-vous ----------
  function charger(du, au) {
    var cle = du.toISOString() + "|" + au.toISOString() + "|" + agendas().filter(function (a) { return a.actif; }).map(function (a) { return a.id; }).join(",");
    if (cle === M.cle) return;
    M.cle = cle; var n = ++M.n;
    if (St.X.demo) { M.evts = demo(du, au); M.etat = "ok"; M.erreurs = {}; M.google = { email: "démonstration" }; return; }
    M.etat = "charge";
    St.appel("agenda", { action: "evenements", du: du.toISOString(), au: au.toISOString() }).then(function (r) {
      if (n !== M.n) return;
      M.evts = r.evenements || []; M.erreurs = {}; M.google = r.google || null; (r.agendas || []).forEach(function (a) { if (a.erreur) M.erreurs[a.id] = a.erreur; });
      M.etat = "ok";
    }, function (e) { if (n !== M.n) return; M.etat = "erreur"; M.message = e.message; }).then(function () { if (n === M.n && S.route.nom === "agenda") St.dessiner(false); });
  }
  // Tout ce qui s'affiche : agendas d'Apple (non masqués) et rendez-vous du studio, au même format
  function elements(du, au) {
    var cach = masques(), ag = {}; tous().forEach(function (a) { ag[a.id] = a; });
    var l = M.evts.filter(function (e) { return ag[e.agenda_id] && cach.indexOf(e.agenda_id) < 0; }).map(function (e) {
      return { source: "apple", agenda: ag[e.agenda_id], couleur: ag[e.agenda_id].couleur, titre: e.titre, lieu: e.lieu, notes: e.notes, journee: e.journee, repete: e.repete,
        debut: e.journee ? jourLocal(e.debut) : new Date(e.debut), fin: e.journee ? jourLocal(e.fin) : new Date(e.fin) };
    });
    if (cach.indexOf("studio") < 0) (S.rdv || []).forEach(function (r) {
      var d = new Date(r.debut), f = r.fin ? new Date(r.fin) : new Date(d.getTime() + 3600000), e = r.espace_id && St.espace(r.espace_id);
      var lieu = e && r.lieu && r.lieu.indexOf(e.nom) >= 0 ? r.lieu : [e && e.nom, r.lieu].filter(Boolean).join(" · ");
      if (f > du && d < au) l.push({ source: "studio", rdv: r, couleur: TERRE, titre: r.titre || "Rendez-vous", lieu: lieu || null, journee: false, debut: d, fin: f });
    });
    return l.sort(function (a, b) { return a.debut - b.debut || (b.journee ? 1 : 0) - (a.journee ? 1 : 0); });
  }
  var duJour = function (l, j) { var f = St.ajouterJours(j, 1); return l.filter(function (e) { return e.debut < f && (e.fin > j || (+e.fin === +e.debut && e.debut >= j)); }); };

  // ---------- Fiche d'un rendez-vous ----------
  function ouvrir(e) {
    if (e.source === "studio") return St.editerRdv(e.rdv);
    var quand = e.journee
      ? (St.joursEntre(e.debut, e.fin) > 1 ? "Du " + St.fmt(e.debut, { weekday: "long", day: "numeric", month: "long" }) + " au " + St.fmt(St.ajouterJours(e.fin, -1), { weekday: "long", day: "numeric", month: "long" }) : St.fmt(e.debut, { weekday: "long", day: "numeric", month: "long" }) + ", toute la journée")
      : St.fmt(e.debut, { weekday: "long", day: "numeric", month: "long" }) + ", " + heure(e.debut) + " – " + heure(e.fin);
    St.fenetre({ titre: e.titre, classe: "ag-fiche", fermerDehors: true, corps: [
      el("p", { class: "ag-quand" }, [el("i", { class: "ag-point", style: { "--c": e.couleur } }), quand.charAt(0).toUpperCase() + quand.slice(1)]),
      e.lieu ? el("p", { class: "ag-lieu", text: e.lieu }) : null,
      e.notes ? el("p", { class: "ag-notes", text: e.notes }) : null,
      el("p", { class: "aide", text: (e.agenda.google ? "Agenda Google" : "Agenda « " + e.agenda.nom + " »") + (e.repete ? ", rendez-vous qui se répète" : "") + ". Pour le modifier : Calendrier, sur l'iPhone ou le Mac (le studio le lit, il ne l'écrit pas)." })
    ], actions: [{ texte: "Fermer" }] });
  }
  function puce(e, avecHeure) {
    return el("button", { type: "button", class: "ag-puce" + (e.source === "studio" ? " studio" : "") + (e.journee ? " journee" : ""), style: { "--c": e.couleur }, title: e.titre + (e.lieu ? " · " + e.lieu : ""), onclick: function () { ouvrir(e); } },
      [e.journee ? null : el("i", { class: "ag-point" }), avecHeure && !e.journee ? el("b", { text: heure(e.debut) }) : null, el("span", { text: e.titre })]);
  }

  // ---------- Semaine, heure par heure ----------
  function semaine(l, p) {
    var jours = []; for (var i = 0; i < 7; i++) jours.push(St.ajouterJours(p.du, i));
    var h0 = 8, h1 = 20;
    l.forEach(function (e) { if (e.journee) return; h0 = Math.min(h0, e.debut.getHours()); var hf = e.fin.getHours() + (e.fin.getMinutes() ? 1 : 0); if (St.memeJour(e.debut, e.fin)) h1 = Math.max(h1, hf); });
    h0 = Math.max(0, h0); h1 = Math.min(24, Math.max(h1, h0 + 6));
    var maintenant = new Date();
    var colonnes = jours.map(function (j) {
      var du = duJour(l, j).filter(function (e) { return !e.journee; });
      // Rendez-vous qui se chevauchent : côte à côte, chacun dans sa piste
      var pistes = [], groupes = [], g = null, finG = 0;
      du.forEach(function (e) {
        var d = Math.max(e.debut, j), f = Math.max(Math.min(e.fin, St.ajouterJours(j, 1)), d + 20 * 60000);
        if (!g || d >= finG) { g = { items: [], pistes: [] }; groupes.push(g); finG = 0; }
        var k = 0; while (g.pistes[k] && g.pistes[k] > d) k++;
        g.pistes[k] = f; finG = Math.max(finG, f); g.items.push({ e: e, d: d, f: f, k: k });
      });
      groupes.forEach(function (gr) { gr.items.forEach(function (x) { pistes.push({ x: x, n: gr.pistes.length }); }); });
      var col = el("div", { class: "ag-col" + (St.memeJour(j, maintenant) ? " aujourdhui" : "") + ([0, 6].indexOf(j.getDay()) >= 0 ? " weekend" : ""), style: { height: (h1 - h0) * HAUTEUR + "px" } }, pistes.map(function (o) {
        var x = o.x, haut = ((x.d - j) / 3600000 - h0) * HAUTEUR, h = Math.max(20, (x.f - x.d) / 3600000 * HAUTEUR - 2);
        var b = puce(x.e, false); b.className += " bloc-heure" + (h < 30 ? " court" : "");
        b.style.top = haut + "px"; b.style.height = h + "px"; b.style.left = "calc(" + (x.k / o.n * 100) + "% + 2px)"; b.style.width = "calc(" + (100 / o.n) + "% - 4px)";
        b.insertBefore(el("small", { text: heure(x.e.debut) + (h >= 34 ? " – " + heure(x.e.fin) : "") }), b.firstChild);
        if (h > 52 && x.e.lieu) b.appendChild(el("small", { class: "ag-bloc-lieu", text: x.e.lieu }));
        return b;
      }));
      if (St.memeJour(j, maintenant) && maintenant.getHours() >= h0 && maintenant.getHours() < h1) col.appendChild(el("i", { class: "ag-maintenant", style: { top: ((maintenant.getHours() + maintenant.getMinutes() / 60) - h0) * HAUTEUR + "px" } }));
      return col;
    });
    var heures = []; for (var h = h0; h < h1; h++) heures.push(el("span", { text: h + " h" }));
    var journees = jours.map(function (j) { return el("div", { class: "ag-journee" }, duJour(l, j).filter(function (e) { return e.journee; }).map(function (e) { return puce(e, false); })); });
    return el("div", { class: "ag-semaine" }, [
      el("div", { class: "ag-tete" }, [el("span")].concat(jours.map(function (j) { return el("a", { href: "#agenda?vue=liste&jour=" + St.iso(j), class: St.memeJour(j, maintenant) ? "aujourdhui" : null }, [el("small", { text: St.fmt(j, { weekday: "short" }) }), el("b", { text: String(j.getDate()) })]); }))),
      journees.some(function (x) { return x.childNodes.length; }) ? el("div", { class: "ag-ligne-journee" }, [el("span", { class: "ag-heure-vide", text: "Journée" })].concat(journees)) : null,
      el("div", { class: "ag-grille", style: { "--h": HAUTEUR + "px" } }, [el("div", { class: "ag-heures" }, heures)].concat(colonnes))
    ]);
  }

  // ---------- Mois ----------
  function mois(l, p, ref) {
    var auj = new Date();
    return el("div", { class: "cal-mois ag-mois" }, [
      el("div", { class: "cal-entete" }, ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."].map(function (t) { return el("span", { text: t }); })),
      el("div", { class: "cal-grille" }, Array.apply(null, Array(42)).map(function (_, i) {
        var j = St.ajouterJours(p.du, i), du = duJour(l, j), hors = j.getMonth() !== ref.getMonth();
        return el("div", { class: "cal-jour" + (hors ? " hors" : "") + ([0, 6].indexOf(j.getDay()) >= 0 ? " weekend" : "") + (St.memeJour(j, auj) ? " aujourdhui" : "") }, [
          el("header", {}, [el("a", { class: "cal-num", href: "#agenda?vue=semaine&jour=" + St.iso(j), text: String(j.getDate()) })])
        ].concat(du.slice(0, 4).map(function (e) { return puce(e, true); }))
          .concat(du.length > 4 ? [el("a", { class: "ag-plus", href: "#agenda?vue=liste&jour=" + St.iso(j), text: "+ " + (du.length - 4) })] : []));
      }))
    ]);
  }

  // ---------- Liste (téléphone) ----------
  function liste(l, p) {
    var auj = new Date(), res = [];
    for (var i = 0; i < 31; i++) {
      var j = St.ajouterJours(p.du, i), du = duJour(l, j);
      if (!du.length && !St.memeJour(j, auj)) continue;
      res.push(el("section", { class: "ag-liste-jour" + (St.memeJour(j, auj) ? " aujourdhui" : "") }, [
        el("h3", { text: St.memeJour(j, auj) ? "Aujourd'hui" : St.fmt(j, { weekday: "long", day: "numeric", month: "long" }) }),
        du.length ? el("div", { class: "ag-lignes" }, du.map(function (e) {
          return el("button", { type: "button", class: "ag-ligne", style: { "--c": e.couleur }, onclick: function () { ouvrir(e); } }, [
            el("span", { class: "ag-ligne-heure" }, e.journee ? ["Journée"] : [heure(e.debut), el("small", { text: heure(e.fin) })]),
            el("span", { class: "ag-ligne-texte" }, [el("b", { text: e.titre }), e.lieu ? el("small", { text: e.lieu }) : null]),
            el("small", { class: "ag-ligne-source", text: e.source === "studio" ? "Studio" : e.agenda.nom })]);
        })) : el("p", { class: "vide", text: "Rien de prévu." })]));
    }
    return el("div", { class: "ag-liste" }, res.length ? res : [el("p", { class: "vide", text: "Aucun rendez-vous sur cette période." })]);
  }

  // ---------- Relier et régler les agendas ----------
  function etapes() {
    var b = function (t) { return el("b", { text: t }); };
    return el("div", { class: "ag-etapes" }, [
      el("div", {}, [el("h3", { text: "Sur l'iPhone" }), el("ol", {}, [
        el("li", {}, ["Ouvrez ", b("Calendrier"), ", puis ", b("Calendriers"), " en bas de l'écran."]),
        el("li", {}, ["Touchez le ", b("i"), " à droite de l'agenda à montrer (il doit être sous « iCloud »)."]),
        el("li", {}, ["Activez ", b("Calendrier public"), ", puis touchez ", b("Partager le lien"), " et ", b("Copier"), "."]),
        el("li", {}, ["Collez le lien ci-dessous (ou envoyez-le-vous par message pour le coller depuis l'ordinateur)."])])]),
      el("div", {}, [el("h3", { text: "Ou sur le Mac" }), el("ol", {}, [
        el("li", {}, ["Ouvrez ", b("Calendrier"), ", faites un clic droit sur l'agenda dans la colonne de gauche."]),
        el("li", {}, ["Choisissez ", b("Partager le calendrier…"), ", cochez ", b("Calendrier public"), ", puis copiez l'adresse."])])])
    ]);
  }
  function formulaire(apres) {
    var champ = el("input", { type: "url", inputmode: "url", autocomplete: "off", placeholder: "webcal://p…-caldav.icloud.com/published/2/…", "aria-label": "Lien de partage du calendrier" });
    var nom = el("input", { type: "text", maxlength: 60, placeholder: "Nom (facultatif : celui de l'agenda sinon)", "aria-label": "Nom de l'agenda" });
    var bouton = el("button", { type: "button", class: "btn-plein", onclick: function () {
      if (St.X.demo) return St.signaler("Démonstration : la liaison se fait sur le vrai studio", true);
      if (!champ.value.trim()) return champ.focus();
      bouton.disabled = true; St.signaler("Lecture de l'agenda…");
      St.appel("agenda", { action: "ajouter", lien: champ.value.trim(), nom: nom.value.trim(), couleur: COULEURS[agendas().length % COULEURS.length] }).then(function (r) {
        St.signaler("Agenda « " + r.nom + " » relié (" + r.evenements + " rendez-vous)");
        M.cle = null; return St.charger(["agendas_externes"]).then(function () { if (apres) apres(); St.dessiner(false); });
      }, function (e) { St.signaler(e.message, true); }).then(function () { bouton.disabled = false; });
    } }, [St.icone("lien"), "Relier cet agenda"]);
    return el("div", { class: "pile-serree ag-formulaire" }, [champ, nom, el("div", { class: "rangee" }, [bouton]),
      el("p", { class: "aide", text: "Le lien est vérifié puis gardé sur le serveur : il ne s'affiche plus jamais ici. Attention : toute personne qui possède ce lien peut lire l'agenda ; ne le donnez à personne d'autre. Pour couper l'accès, désactivez « Calendrier public » sur l'iPhone." })]);
  }
  function regler() {
    var d;
    var lignes = function () {
      return agendas().map(function (a) {
        return el("div", { class: "ag-reglage" }, [
          el("div", { class: "ag-couleurs", role: "radiogroup", "aria-label": "Couleur" }, COULEURS.map(function (c) {
            return el("button", { type: "button", class: "ag-couleur", role: "radio", "aria-checked": a.couleur === c ? "true" : "false", "aria-label": "Couleur " + c, style: { "--c": c }, onclick: function () { St.maj("agendas_externes", a.id, { couleur: c }).then(function () { rafraichir(); St.dessiner(false); }); } });
          })),
          el("input", { type: "text", value: a.nom, maxlength: 60, "aria-label": "Nom de l'agenda", "data-auto": "", onchange: function (ev) { var v = ev.target.value.trim(); if (v) St.maj("agendas_externes", a.id, { nom: v }).then(function () { St.dessiner(false); }); } }),
          el("label", { class: "ag-actif" }, [el("input", { type: "checkbox", class: "coche", checked: !!a.actif, onchange: function (ev) { St.maj("agendas_externes", a.id, { actif: ev.target.checked }).then(function () { M.cle = null; St.dessiner(false); }); } }), "Affiché"]),
          el("button", { type: "button", class: "btn-texte danger", onclick: function () {
            if (!confirm("Retirer l'agenda « " + a.nom + " » du studio ? Rien n'est effacé dans le Calendrier de Lili.")) return;
            St.supprimer("agendas_externes", { id: a.id }).then(function () { M.cle = null; rafraichir(); St.dessiner(false); });
          } }, [St.icone("corbeille"), "Retirer"]),
          a.derniere_erreur ? el("p", { class: "ag-erreur", text: a.derniere_erreur }) : (a.lu_le ? el("p", { class: "aide", text: "Lu " + St.ilya(a.lu_le) + (a.nb_evenements != null ? " · " + a.nb_evenements + " rendez-vous dans l'agenda" : "") }) : null)
        ]);
      });
    };
    var zone = el("div", { class: "ag-reglages" }, lignes());
    function rafraichir() { zone.textContent = ""; lignes().forEach(function (x) { zone.appendChild(x); }); }
    var google = M.google
      ? el("div", { class: "ag-reglage ag-google" }, [el("i", { class: "ag-point", style: { "--c": "#8A63B3" } }), el("div", {}, [el("b", { text: "Agenda Google" }), el("p", { class: "aide", text: "Lu avec la boîte Gmail reliée au studio (" + M.google.email + "). C'est l'agenda que le Calendrier de l'iPhone affiche sous ce compte." })])])
      : el("div", { class: "ag-reglage ag-google" }, [el("i", { class: "ag-point", style: { "--c": "#8A63B3" } }), el("div", {}, [el("b", { text: "Agenda Google : pas relié" }), el("p", { class: "aide", text: "Reliez la boîte Gmail depuis la page Mails, en acceptant la lecture de l'agenda." })]), el("a", { class: "btn-texte", href: "#mails", text: "Page Mails" })]);
    d = St.fenetre({ titre: "Agendas reliés", classe: "ag-fenetre", sous: "Le studio lit ces agendas, il ne les modifie jamais.", corps: [
      google, zone, el("details", { class: "ag-ajout" }, [el("summary", { text: "Relier un agenda iCloud (facultatif)" }), etapes(), formulaire(function () { rafraichir(); })])
    ], actions: [{ texte: "Fermer" }] });
    return d;
  }

  // ---------- La page ----------
  V.agenda = function (r) {
    var q = r.query || {}, vue = ["semaine", "mois", "liste"].indexOf(q.vue) >= 0 ? q.vue : (telephone() ? "liste" : "semaine");
    var ref = q.jour && /^\d{4}-\d{2}-\d{2}$/.test(q.jour) ? jourLocal(q.jour) : St.debutJour(new Date()), p = periode(vue, ref);
    var lien = function (o) { var v = Object.assign({ vue: vue, jour: St.iso(ref) }, o || {}); return "agenda?vue=" + v.vue + "&jour=" + v.jour; };
    if (St.X.demo) demoAgendas();
    charger(p.du, p.au);
    var liste_ = tous();
    if (!St.X.demo && !liste_.length && M.google === null) {
      return el("div", { class: "vue-agenda" }, [St.entete(null, "Agenda", "L'agenda personnel de Lili, tel qu'il est dans le Calendrier de l'iPhone et du Mac, à côté des rendez-vous du studio."),
        el("section", { class: "bloc ag-relier" }, [el("h2", { text: "Relier l'agenda" }),
          el("p", { class: "phrase", text: "Si l'agenda de l'iPhone est un agenda Google (compte Gmail), il suffit de relier la boîte Gmail depuis la page Mails en acceptant la lecture de l'agenda : il apparaîtra ici tout seul." }),
          el("a", { class: "btn-plein", href: "#mails", text: "Ouvrir la page Mails" }),
          el("details", { class: "ag-ajout" }, [el("summary", { text: "C'est un agenda iCloud" }), etapes(), formulaire()])]),
        S.rdv && S.rdv.length ? el("p", { class: "aide", text: "En attendant, les rendez-vous du studio sont dans le Calendrier." }) : null]);
    }
    var l = elements(p.du, p.au), cach = masques();
    var pastilles = liste_.map(function (a) {
      return el("button", { type: "button", class: "ag-pastille" + (cach.indexOf(a.id) >= 0 ? " masque" : "") + (a.actif ? "" : " eteint"), style: { "--c": a.couleur }, "aria-pressed": cach.indexOf(a.id) < 0 ? "true" : "false",
        title: a.actif ? (cach.indexOf(a.id) >= 0 ? "Afficher" : "Masquer") : "Éteint dans « Agendas reliés »", onclick: function () { if (a.actif) basculer(a.id); else regler(); } }, [el("i"), a.nom, M.erreurs[a.id] ? el("b", { class: "ag-alerte", text: "!" }) : null]);
    }).concat([el("button", { type: "button", class: "ag-pastille" + (cach.indexOf("studio") >= 0 ? " masque" : ""), style: { "--c": TERRE }, "aria-pressed": cach.indexOf("studio") < 0 ? "true" : "false", onclick: function () { basculer("studio"); } }, [el("i"), "Rendez-vous du studio"])]);
    var erreurs = Object.keys(M.erreurs).map(function (id) { var a = liste_.filter(function (x) { return x.id === id; })[0]; return a ? el("p", { class: "ag-erreur", text: "« " + a.nom + " » : " + M.erreurs[id] }) : null; }).filter(Boolean);
    var corps = vue === "mois" ? mois(l, p, ref) : vue === "liste" ? liste(l, p) : semaine(l, p);
    return el("div", { class: "vue-agenda" + (M.etat === "charge" ? " ag-charge" : "") }, [
      St.entete(null, "Agenda", "L'agenda personnel de Lili, celui du Calendrier de son iPhone, et les rendez-vous du studio.", [
        el("button", { type: "button", class: "btn-texte", onclick: function () { St.editerRdv({ espace_id: null }, ref); } }, [St.icone("plus"), "Rendez-vous du studio"]),
        el("button", { type: "button", class: "btn-texte", onclick: regler }, [St.icone("reglage"), "Agendas reliés"])]),
      el("div", { class: "cal-outils" }, [
        el("div", { class: "cal-nav" }, [
          el("a", { class: "btn-icone", href: "#" + lien({ jour: St.iso(p.avant) }), "aria-label": "Période précédente" }, [St.icone("retour")]),
          el("a", { class: "btn-texte", href: "#" + lien({ jour: St.iso(new Date()) }), text: "Aujourd'hui" }),
          el("a", { class: "btn-icone", href: "#" + lien({ jour: St.iso(p.apres) }), "aria-label": "Période suivante" }, [St.icone("fleche")]),
          el("h2", { class: "cal-titre", text: p.titre }),
          el("button", { type: "button", class: "btn-icone ag-actualiser", "aria-label": "Relire l'agenda", title: "Relire l'agenda", onclick: function () { M.cle = null; St.dessiner(false); } }, [St.icone("rafraichir")])
        ]),
        el("div", { class: "cal-choix" }, [el("nav", { class: "vues", "aria-label": "Affichage" }, [["semaine", "Semaine"], ["mois", "Mois"], ["liste", "Liste"]].map(function (x) {
          return el("a", { href: "#" + lien({ vue: x[0] }), "aria-current": x[0] === vue ? "true" : null, text: x[1] });
        }))])
      ]),
      el("div", { class: "ag-pastilles" }, pastilles),
      M.etat === "erreur" ? el("p", { class: "ag-erreur", text: "L'agenda n'a pas pu être lu : " + M.message }) : null
    ].concat(erreurs).concat([corps]));
  };

  // ---------- Démonstration : un agenda personnel fictif ----------
  function demoAgendas() {
    if (!S.agendas || !S.agendas.length) S.agendas = [{ id: "ag-famille", nom: "Famille (iCloud)", couleur: "#4F8A6E", actif: true, ordre: 1, lu_le: new Date().toISOString(), nb_evenements: 4 }];
  }
  function demo(du, au) {
    var l = [], auj = St.debutJour(new Date());
    var t = function (j, h, m) { var d = St.ajouterJours(auj, j); d.setHours(h, m || 0, 0, 0); return d.toISOString(); };
    var a = function (ag, titre, j, h, m, duree, lieu) { l.push({ agenda_id: ag, titre: titre, debut: t(j, h, m), fin: new Date(new Date(t(j, h, m)).getTime() + duree * 60000).toISOString(), journee: false, lieu: lieu || null, notes: null, repete: false }); };
    for (var k = -35; k < 70; k += 7) { var lun = St.ajouterJours(St.lundi(auj), k); a("google", "Pilates", St.joursEntre(auj, lun) + 1, 18, 30, 60, "Studio Respire"); l[l.length - 1].repete = true; }
    a("google", "Dentiste", 1, 9, 0, 45, "Cabinet du Dr Martin"); a("google", "Déjeuner avec Camille", 0, 12, 30, 90, "Le Petit Bistrot");
    a("ag-famille", "Anniversaire de Paul", 4, 19, 0, 180); a("google", "Coiffeur", 6, 10, 0, 60); a("ag-famille", "Récupérer les enfants", 2, 16, 30, 30);
    a("google", "Appel banque", 3, 11, 0, 30); a("ag-famille", "Repas de famille", 9, 12, 0, 180, "Chez maman");
    var j = function (ag, titre, de, nb) { l.push({ agenda_id: ag, titre: titre, debut: St.iso(St.ajouterJours(auj, de)), fin: St.iso(St.ajouterJours(auj, de + nb)), journee: true, lieu: null, notes: null, repete: false }); };
    j("ag-famille", "Week-end à la mer", 12, 2); j("google", "Journée off", 5, 1);
    return l.filter(function (e) { var d = e.journee ? jourLocal(e.debut) : new Date(e.debut), f = e.journee ? jourLocal(e.fin) : new Date(e.fin); return f > du && d < au; });
  }
})(window.Studio);

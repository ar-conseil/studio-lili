/* Calendrier éditorial : mois, semaine, jour ou liste ; tous les clients ou un seul ; publications glissées d'un jour à l'autre
   (souris, ou appui long au doigt) ; en fond : jours fériés, temps forts commerciaux, opérations et absences du client.
   Adresse : #calendrier?vue=mois|semaine|jour|liste&jour=AAAA-MM-JJ&client=<id>  (ou #<client>/calendrier) ; ← → période, T aujourd'hui. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;

  // ---------- Jours fériés et temps forts commerciaux (calculés pour n'importe quelle année) ----------
  function paques(a) {
    var b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4, g = Math.floor((c + 8) / 25), h = Math.floor((c - g + 1) / 3),
      i = (19 * b + c - e - h + 15) % 30, k = Math.floor(d / 4), l = d % 4, m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * i + 22 * m) / 451),
      mois = Math.floor((i + m - 7 * n + 114) / 31), jour = ((i + m - 7 * n + 114) % 31) + 1;
    return new Date(a, mois - 1, jour);
  }
  function nieme(a, mois, jourSemaine, rang) { // rang 1..4, ou -1 pour le dernier
    if (rang > 0) { var d = new Date(a, mois, 1); while (d.getDay() !== jourSemaine) d.setDate(d.getDate() + 1); d.setDate(d.getDate() + 7 * (rang - 1)); return d; }
    var f = new Date(a, mois + 1, 0); while (f.getDay() !== jourSemaine) f.setDate(f.getDate() - 1); return f;
  }
  var cacheAnnee = {};
  function reperesAnnee(a) {
    if (cacheAnnee[a]) return cacheAnnee[a];
    var P = paques(a), j = function (m, d) { return new Date(a, m, d); }, plus = function (d, n) { return St.ajouterJours(d, n); };
    var feries = [[j(0, 1), "Jour de l'an"], [plus(P, 1), "Lundi de Pâques"], [j(4, 1), "Fête du travail"], [j(4, 8), "Victoire 1945"], [plus(P, 39), "Ascension"],
      [plus(P, 50), "Lundi de Pentecôte"], [j(6, 14), "Fête nationale"], [j(7, 15), "Assomption"], [j(10, 1), "Toussaint"], [j(10, 11), "Armistice"], [j(11, 25), "Noël"]];
    var meres = nieme(a, 4, 0, -1); if (St.memeJour(meres, plus(P, 49))) meres = plus(meres, 7);
    var soldesHiver = nieme(a, 0, 3, 2), soldesEte = nieme(a, 5, 3, -1), blackFriday = plus(nieme(a, 10, 4, 4), 1);
    var forts = [[j(0, 6), "Épiphanie"], [j(1, 2), "Chandeleur"], [j(1, 14), "Saint-Valentin"], [nieme(a, 2, 0, 1), "Fête des grands-mères"], [j(2, 8), "Journée des droits des femmes"],
      [P, "Pâques"], [meres, "Fête des mères"], [nieme(a, 5, 0, 3), "Fête des pères"], [j(5, 21), "Fête de la musique"], [nieme(a, 8, 1, 1), "Rentrée"],
      [j(9, 31), "Halloween"], [blackFriday, "Black Friday"], [plus(blackFriday, 3), "Cyber Monday"], [j(11, 24), "Réveillon de Noël"], [j(11, 31), "Saint-Sylvestre"]];
    var periodes = [[soldesHiver, plus(soldesHiver, 27), "Soldes d'hiver"], [soldesEte, plus(soldesEte, 27), "Soldes d'été"], [j(11, 1), j(11, 24), "Avent"]];
    var r = { feries: {}, forts: {}, periodes: periodes };
    feries.forEach(function (x) { r.feries[St.iso(x[0])] = x[1]; });
    forts.forEach(function (x) { var k = St.iso(x[0]); r.forts[k] = (r.forts[k] ? r.forts[k] + " · " : "") + x[1]; });
    return (cacheAnnee[a] = r);
  }
  function reperesJour(d, espaceId) {
    var k = St.iso(d), r = reperesAnnee(d.getFullYear()), res = { ferie: r.feries[k], forts: [], bandes: [] };
    if (r.forts[k]) res.forts.push(r.forts[k]);
    r.periodes.forEach(function (p) { if (d >= St.debutJour(p[0]) && d <= p[1]) res.bandes.push({ libelle: p[2], type: "commercial" }); });
    S.tempsForts.forEach(function (t) {
      if (espaceId && t.espace_id && t.espace_id !== espaceId) return;
      if (opts.commeClient && t.visibilite === "interne") return;   // vu « comme la cliente » : rien d'interne
      if (k >= t.debut && k <= (t.fin || t.debut)) res.bandes.push({ libelle: t.libelle + (t.espace_id && !espaceId ? " · " + ((St.espace(t.espace_id) || {}).nom || "") : ""), type: t.type, c: t.espace_id && (St.espace(t.espace_id) || {}).couleur });
    });
    S.operations.forEach(function (o) {
      if (espaceId && o.espace_id !== espaceId) return;
      if (opts.commeClient && o.visibilite === "interne") return;
      if (o.debut && k >= o.debut && k <= (o.fin || o.debut)) res.bandes.push({ libelle: o.libelle, type: "operation", c: o.couleur || (St.espace(o.espace_id) || {}).couleur });
    });
    return res;
  }

  // ---------- Glisser une publication d'un jour à l'autre ----------
  function activerGlisser(carte, p, deposer) {
    if (!liliCal()) return;
    carte.addEventListener("pointerdown", function (ev) {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      var x0 = ev.clientX, y0 = ev.clientY, tactile = ev.pointerType !== "mouse", g = null, minuterie = null;
      function demarrer(x, y) {
        var r = carte.getBoundingClientRect();
        g = St.X.glisse = { dx: x - r.left, dy: y - r.top, cible: null, fantome: carte.cloneNode(true) };
        g.fantome.classList.add("fantome"); g.fantome.style.width = r.width + "px"; document.body.appendChild(g.fantome);
        carte.classList.add("glissee"); document.documentElement.classList.add("en-glisse");
        if (tactile && navigator.vibrate) navigator.vibrate(8);
        placer(x, y);
      }
      function placer(x, y) {
        g.fantome.style.transform = "translate3d(" + (x - g.dx) + "px," + (y - g.dy) + "px,0) rotate(2deg)";
        var sous = document.elementFromPoint(x, y), jour = sous && sous.closest("[data-jour], [data-op]");
        if (jour !== g.cible) { if (g.cible) g.cible.classList.remove("survol"); g.cible = jour; if (jour) jour.classList.add("survol"); }
        if (y < 60) window.scrollBy(0, -12); else if (y > innerHeight - 60) window.scrollBy(0, 12);
      }
      function bouger(e) {
        if (g) { e.preventDefault(); placer(e.clientX, e.clientY); return; }
        var d = Math.hypot(e.clientX - x0, e.clientY - y0);
        if (tactile) { if (d > 10) fin(); } else if (d > 5) demarrer(e.clientX, e.clientY);
      }
      function lacher() {
        var cible = g && g.cible, avait = !!g; fin();
        if (!avait) return;
        St.X.finGlisse = Date.now();
        if (!cible) return;
        if (deposer) { deposer(cible); return; }
        // Vue Kanban : lâchée dans la colonne d'une actualité, la publication change d'actualité (pas de jour)
        if (cible.hasAttribute("data-op")) {
          var op = cible.dataset.op || null, o = op && St.S.operations.filter(function (x) { return x.id === op; })[0];
          if ((p.operation_id || null) === op) return;
          if (o && o.espace_id !== p.espace_id) { St.signaler("Cette actualité est celle d'une autre cliente.", true); return; }
          St.maj("publications", p.id, { operation_id: op }).then(function () { St.signaler("« " + (p.titre || "Sans titre") + " » rangée " + (o ? "dans « " + o.libelle + " »" : "sans actualité")); St.dessiner(false); });
          St.dessiner(false); return;
        }
        var nouveau = new Date(cible.dataset.jour + "T12:00:00"), ancien = p.date_prevue ? new Date(p.date_prevue) : null;
        if (ancien) nouveau.setHours(ancien.getHours(), ancien.getMinutes(), 0, 0);
        else { var h = St.HEURES[(p.reseaux || [])[0]] || "12:30"; nouveau.setHours(+h.slice(0, 2), +h.slice(3), 0, 0); }
        // Vue Jour : lâchée sur une heure, la publication prend cette heure (les minutes sont gardées)
        var surHeure = cible.dataset.heure != null && cible.dataset.heure !== "";
        if (surHeure) nouveau.setHours(+cible.dataset.heure);
        if (ancien && nouveau.getTime() === ancien.getTime()) return;
        St.maj("publications", p.id, { date_prevue: nouveau.toISOString() }).then(function () { St.signaler("« " + (p.titre || "Sans titre") + " » déplacée " + (surHeure ? "à " + St.hm(nouveau) : "au " + St.fmt(nouveau, { weekday: "long", day: "numeric", month: "long" }))); St.dessiner(false); });
        St.dessiner(false);
      }
      function fin() {
        clearTimeout(minuterie);
        document.removeEventListener("pointermove", bouger); document.removeEventListener("pointerup", lacher); document.removeEventListener("pointercancel", fin);
        if (g) { g.fantome.remove(); carte.classList.remove("glissee"); document.documentElement.classList.remove("en-glisse"); if (g.cible) g.cible.classList.remove("survol"); }
        g = St.X.glisse = null;
      }
      if (tactile) minuterie = setTimeout(function () { demarrer(x0, y0); }, 280);
      document.addEventListener("pointermove", bouger, { passive: false });
      document.addEventListener("pointerup", lacher); document.addEventListener("pointercancel", fin);
    });
    carte.addEventListener("click", function (ev) { if (St.X.finGlisse && Date.now() - St.X.finGlisse < 300) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, true);
  }
  document.addEventListener("touchmove", function (e) { if (St.X.glisse) e.preventDefault(); }, { passive: false });
  document.addEventListener("contextmenu", function (e) { if (St.X.glisse) e.preventDefault(); });

  // Couleur de toute l'étiquette (09/12/2026, demande d'Antonin) : vert si programmée ou publiée, rouge sinon.
  // Plus de point de statut (même jour) : l'étiquette dit réseaux, format (Story, Post, Réel…) et cliente.
  function etatCal(p) { return p.statut === "programme" || p.statut === "publie" ? " cal-ok" : " cal-ko"; }

  // Demande « Attendu » de la cliente (10/12/2026, comme l'étiquette « Attendu » de ses calendriers Notion) : une idée
  // qu'elle a créée (étiquette « attendu », ou idée dont l'autrice est une cliente). Lili la reprend en la faisant avancer.
  St.estAttendu = function (p) {
    if (!p || p.statut !== "idee") return false;
    if ((p.etiquettes || []).indexOf("attendu") >= 0) return true;
    var a = p.auteur_id && St.personne(p.auteur_id); return !!(a && a.role === "client");
  };
  function puceCal(p, avecClient, avecDate) {
    var e = St.espace(p.espace_id) || {}, m = St.mediasDe(p.id)[0], att = St.estAttendu(p);
    var a = el("a", { class: "puce-cal s-" + p.statut + etatCal(p) + (att ? " cal-attendu" : ""), href: "#p/" + p.id, style: { "--c": e.couleur }, title: (p.date_prevue ? St.hm(p.date_prevue) + " · " : "") + (e.nom ? e.nom + " · " : "") + (p.titre || "Sans titre") + " · " + St.STATUTS[p.statut], draggable: "false" }, [
      m ? St.image(m, { classe: "puce-cal-img" }) : el("span", { class: "puce-cal-img vide" }),
      el("span", { class: "puce-cal-texte" }, [el("b", { text: p.titre || "Sans titre" }),
        el("small", {}, [att ? el("span", { class: "badge-attendu", text: "Demande" }) : null, avecDate && p.date_prevue ? el("span", { class: "puce-cal-date", text: St.fmt(p.date_prevue, { weekday: "short", day: "numeric" }) }) : null,
          St.pastillesReseaux(p.reseaux), St.FORMATS[p.format] ? el("span", { class: "puce-cal-format", text: St.FORMATS[p.format] }) : null,
          avecClient && e.nom ? el("span", { class: "puce-cal-client", text: e.nom }) : null])])
    ]);
    if (opts.ouvrir) a.addEventListener("click", function (ev) { opts.ouvrir(p, ev); });
    activerGlisser(a, p);
    return a;
  }

  // ---------- Filtres et stories regroupées (10/12/2026, demande d'Antonin : 3 à 5 stories par jour noyaient les posts) ----------
  // Filtres gardés sur cet appareil : Tout / Posts / Stories et le réseau. Côté cliente, les réseaux sont des onglets
  // (Instagram, Facebook…), comme ses calendriers Notion ; côté Lili, « Tous les réseaux » en plus.
  function estStory(p) { return p.format === "story"; }
  function cleFiltre() { return liliCal() ? "studio-cal-filtre" : "studio-cal-filtre-cliente"; }
  function lireFiltre() { try { return JSON.parse(localStorage.getItem(cleFiltre()) || "{}") || {}; } catch (x) { return {}; } }
  function ecrireFiltre(f) { try { localStorage.setItem(cleFiltre(), JSON.stringify(f)); } catch (x) { /* stockage indisponible */ } St.dessiner(false); }
  // Stories d'une cliente un même jour (retour d'Antonin du 10/12 : un menu dépliant n'est pas assez visuel) : une rangée
  // de petites vignettes verticales, bordées de vert si programmée ou publiée, de rouge sinon ; un clic ouvre la story,
  // on la glisse sur un autre jour comme une carte. Le nombre et ce qui reste à programmer sont écrits au-dessus.
  function vignetteStory(p) {
    var m = St.mediasDe(p.id)[0], e = St.espace(p.espace_id) || {};
    var a = el("a", { class: "cal-story" + etatCal(p) + (St.estAttendu(p) ? " cal-attendu" : ""), href: "#p/" + p.id, draggable: "false", style: { "--c": e.couleur },
      title: (p.date_prevue ? St.hm(p.date_prevue) + " · " : "") + (p.titre || "Sans titre") + " · " + ((p.reseaux || []).map(function (r) { return (St.RESEAUX[r] || {}).nom || r; }).join(", ")) + " · " + (St.STATUTS[p.statut] || p.statut) },
      [m ? St.image(m, { classe: "cal-story-img" }) : el("span", { class: "cal-story-img vide" })]);
    if (opts.ouvrir) a.addEventListener("click", function (ev) { opts.ouvrir(p, ev); });
    activerGlisser(a, p);
    return a;
  }
  function groupeStories(liste, avecClient) {
    var e = St.espace(liste[0].espace_id) || {}, n = liste.length;
    var ko = liste.filter(function (p) { return p.statut !== "programme" && p.statut !== "publie"; }).length;
    return el("div", { class: "cal-stories" + (ko ? " cal-ko" : " cal-ok"), style: { "--c": e.couleur } }, [
      el("small", { class: "cal-stories-tete" }, [el("b", { text: n + " stor" + (n > 1 ? "ies" : "y") }),
        ko ? el("span", { class: "cal-stories-ko", text: ko + " à programmer" }) : null,
        avecClient && e.nom ? el("span", { class: "cal-stories-client", text: e.nom }) : null]),
      el("div", { class: "cal-stories-rang" }, liste.map(vignetteStory))]);
  }
  // Publications d'une case : les posts en cartes, puis les stories regroupées par cliente
  function contenuCase(ps, k, avecClient, max) {
    var autres = ps.filter(function (p) { return !estStory(p); }), stories = ps.filter(estStory);
    var visibles = autres.slice(0, max), parEspace = {}, ordre = [];
    stories.forEach(function (p) { if (!parEspace[p.espace_id]) { parEspace[p.espace_id] = []; ordre.push(p.espace_id); } parEspace[p.espace_id].push(p); });
    // Même en-tête que les stories au-dessus des posts (10/12, demande d'Antonin) : « 3 posts · 2 à programmer »
    var koPosts = autres.filter(function (p) { return p.statut !== "programme" && p.statut !== "publie"; }).length;
    var tete = autres.length ? el("small", { class: "cal-stories-tete cal-posts-tete" + (koPosts ? " cal-ko" : " cal-ok") }, [
      el("b", { text: autres.length + " post" + (autres.length > 1 ? "s" : "") }),
      koPosts ? el("span", { class: "cal-stories-ko", text: koPosts + " à programmer" }) : null]) : null;
    return { cartes: (tete ? [tete] : []).concat(visibles.map(function (p) { return puceCal(p, avecClient); })), reste: autres.length - visibles.length,
      groupes: ordre.map(function (id) { return groupeStories(parEspace[id], avecClient); }) };
  }

  // ---------- La page ----------
  var etat = { ref: null }, lienJour = null, opts = {};
  // Lili, sauf quand le calendrier est montré « comme la cliente » (rubrique Planning d'une cliente)
  function liliCal() { return St.estLili() && !opts.commeClient; }
  // o (facultatif, planning des clientes) : {lien(vue, jour), filtre(p), commeClient, ouvrir(p, ev)}
  V.calendrier = function (r, eForce, o) {
    opts = o || {};
    var q = r.query || {}, etroit = matchMedia("(max-width: 760px)").matches;
    var vue = q.vue || (etroit ? "liste" : "mois"), ref = q.jour ? new Date(q.jour + "T12:00:00") : new Date();
    var eId = eForce ? eForce.id : (!liliCal() ? (St.espacesClient()[0] || {}).id : q.client || "");
    var base = eForce ? eForce.slug + "/calendrier" : "calendrier";
    var lien = function (o) { var x = Object.assign({ vue: vue, jour: St.iso(ref), client: eForce ? "" : eId }, o); return opts.lien ? opts.lien(x.vue, x.jour) : base + "?vue=" + x.vue + "&jour=" + x.jour + (x.client && liliCal() && !eForce ? "&client=" + x.client : ""); };
    var garder = function (p) { return eId ? p.espace_id === eId : !St.archivee(p.espace_id); };
    if (liliCal()) St.arreterNotionArchives && St.arreterNotionArchives();
    var toutes = St.publicationsVisibles().filter(function (p) { return p.date_prevue && garder(p) && (!opts.filtre || opts.filtre(p)); });
    // Réseaux présents (Instagram et Facebook d'abord), filtre Tout / Posts / Stories et réseau choisi
    var presents = Object.keys(St.RESEAUX).filter(function (r) { return toutes.some(function (p) { return (p.reseaux || []).indexOf(r) >= 0; }); });
    var f = lireFiltre(), fType = ["posts", "stories"].indexOf(f.type) >= 0 ? f.type : "tout";
    var ongletsCliente = !liliCal() && presents.length > 1;
    var fRes = presents.indexOf(f.reseau) >= 0 ? f.reseau : ongletsCliente ? presents[0] : "";
    var passeFiltre = function (p) {
      if (fType === "posts" && estStory(p)) return false;
      if (fType === "stories" && !estStory(p)) return false;
      return !fRes || (p.reseaux || []).indexOf(fRes) >= 0;
    };
    var pubs = toutes.filter(passeFiltre);
    var parJour = {}; pubs.forEach(function (p) { var k = St.iso(p.date_prevue); (parJour[k] = parJour[k] || []).push(p); });
    Object.keys(parJour).forEach(function (k) { parJour[k].sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); }); });
    var sansDate = St.publicationsVisibles().filter(function (p) { return !p.date_prevue && garder(p) && p.statut !== "publie" && passeFiltre(p); });

    lienJour = function (k) { return lien({ vue: "jour", jour: k }); };
    var titre, corps, precedent, suivant;
    if (vue === "mois") {
      var d1 = new Date(ref.getFullYear(), ref.getMonth(), 1), debut = St.lundi(d1);
      titre = St.fmt(d1, { month: "long", year: "numeric" });
      precedent = new Date(ref.getFullYear(), ref.getMonth() - 1, 1); suivant = new Date(ref.getFullYear(), ref.getMonth() + 1, 1);
      var cases = [];
      for (var i = 0; i < 42; i++) {
        var j = St.ajouterJours(debut, i); if (i === 35 && j.getMonth() !== ref.getMonth()) break;
        cases.push(caseJour(j, parJour[St.iso(j)] || [], j.getMonth() !== ref.getMonth(), eId, 4));
      }
      corps = el("div", { class: "cal-mois" }, [el("div", { class: "cal-entete" }, ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."].map(function (x) { return el("span", { text: x }); }))].concat([el("div", { class: "cal-grille" }, cases)]));
    } else if (vue === "semaine") {
      var l = St.lundi(ref); titre = (etroit ? "Sem. du " : "Semaine du ") + St.fmt(l, { day: "numeric", month: etroit ? "short" : "long" });
      precedent = St.ajouterJours(ref, -7); suivant = St.ajouterJours(ref, 7);
      corps = el("div", { class: "cal-semaine" }, Array.from({ length: 7 }, function (_, k) { var j = St.ajouterJours(l, k); return caseJour(j, parJour[St.iso(j)] || [], false, eId, 99, true); }));
    } else if (vue === "jour") {
      // Une journée, heure par heure : rendez-vous et publications à leur heure, ligne de l'heure qu'il est
      var jr = St.debutJour(ref), kj = St.iso(jr), repJ = reperesJour(jr, eId), estAuj = St.memeJour(jr, new Date());
      titre = St.fmt(jr, etroit ? { weekday: "short", day: "numeric", month: "short" } : { weekday: "long", day: "numeric", month: "long" }); titre = titre.charAt(0).toUpperCase() + titre.slice(1);
      precedent = St.ajouterJours(jr, -1); suivant = St.ajouterJours(jr, 1);
      var psJ = parJour[kj] || [], rdvs = liliCal() ? St.rdvDu(jr).filter(function (x) { return !eId || x.espace_id === eId; }) : [];
      var heures = psJ.map(function (p) { return new Date(p.date_prevue).getHours(); }).concat(rdvs.map(function (x) { return new Date(x.debut).getHours(); }));
      var hMin = Math.min.apply(null, [liliCal() ? 7 : 8].concat(heures)), hMax = Math.max.apply(null, [liliCal() ? 21 : 19].concat(heures)), mnt = new Date();
      var rangees = [];
      for (var hh = hMin; hh <= hMax; hh++) (function (h) {
        var pubsH = psJ.filter(function (p) { return new Date(p.date_prevue).getHours() === h; }), rdvH = rdvs.filter(function (x) { return new Date(x.debut).getHours() === h; });
        var plein = pubsH.length || rdvH.length, ici = estAuj && mnt.getHours() === h;
        rangees.push(el("div", { class: "cj-heure" + (plein ? " plein" : "") + (ici ? " maintenant" : ""), "data-jour": kj, "data-heure": String(h) }, [
          el("span", { class: "cj-h", text: (h < 10 ? "0" : "") + h + ":00" }),
          el("div", { class: "cj-contenu" }, [
            ici ? el("i", { class: "cj-ligne", style: { top: Math.round(mnt.getMinutes() / 60 * 100) + "%" }, "aria-label": "Maintenant, " + St.hm(mnt) }) : null,
            rdvH.length ? el("div", { class: "cj-rdvs" }, rdvH.map(function (x) {
              var ex = St.espace(x.espace_id);
              return glisserRdv(el("button", { type: "button", class: "cj-rdv", style: ex ? { "--c": ex.couleur } : null, onclick: function () { St.editerRdv(x); } }, [
                el("b", { text: St.libelleRdv(x) }), el("span", { text: x.titre }), el("small", { text: [ex && ex.nom, x.lieu].filter(Boolean).join(" · ") })]), x);
            })) : null,
            pubsH.length ? el("div", { class: "cj-pubs" }, pubsH.map(function (p) {
              var ep = St.espace(p.espace_id) || {}, m = St.mediasDe(p.id)[0];
              var carteP = el("a", { class: "cj-pub" + etatCal(p), href: "#p/" + p.id, style: { "--c": ep.couleur }, draggable: "false" }, [
                m ? St.image(m, { classe: "cj-pub-img" }) : el("span", { class: "cj-pub-img vide" }, [St.icone("publications")]),
                el("span", { class: "cj-pub-texte" }, [el("small", {}, [el("b", { text: St.hm(p.date_prevue) }), !eId && ep.nom ? " · " + ep.nom : ""]),
                  el("b", { text: p.titre || "Sans titre" }), el("small", {}, [St.pastillesReseaux(p.reseaux), " " + (St.FORMATS[p.format] || "")])]),
                el("span", { class: "pl-tag pl-statut s-" + p.statut }, [el("i"), St.STATUTS[p.statut] || p.statut])]);
              activerGlisser(carteP, p);
              return carteP;
            })) : null
          ])
        ]));
      })(hh);
      var compte = [psJ.length ? psJ.length + " publication" + (psJ.length > 1 ? "s" : "") : null, rdvs.length ? rdvs.length + " rendez-vous" : null].filter(Boolean).join(" · ") || "Journée libre";
      corps = el("div", { class: "cal-jour-vue", "data-jour": kj }, [
        el("aside", { class: "cj-tete" + (estAuj ? " aujourdhui" : "") }, [
          el("span", { class: "cj-semaine", text: St.fmt(jr, { weekday: "long" }) }),
          el("b", { class: "cj-num", text: String(jr.getDate()) }),
          el("span", { class: "cj-mois", text: St.fmt(jr, { month: "long", year: "numeric" }) }),
          el("p", { class: "cj-compte", text: compte }),
          repJ.ferie ? el("span", { class: "ferie", text: repJ.ferie }) : null,
          repJ.forts.length ? el("span", { class: "temps-fort", text: repJ.forts.join(" · ") }) : null,
          repJ.bandes.length ? el("div", { class: "cal-bandes" }, repJ.bandes.map(function (b) { return el("span", { class: "bande b-" + b.type, style: b.c ? { "--c": b.c } : null, text: b.libelle, title: b.libelle }); })) : null,
          liliCal() ? el("div", { class: "cj-actions" }, [
            el("button", { type: "button", class: "btn-plein petit", onclick: function () { St.nouvellePublication(eId || null, jr); } }, [St.icone("plus"), "Publication"]),
            el("button", { type: "button", class: "btn-texte", onclick: function () { St.editerRdv({ espace_id: eId || null }, jr); } }, [St.icone("plus"), "Rendez-vous"])]) : null
        ]),
        el("div", { class: "cj-heures" }, rangees)
      ]);
    } else if (vue === "kanban") {
      // Kanban par actualité (10/12/2026, demande d'Antonin) : une colonne par actualité du mois (bandeaux Avent, Jeux
      // concours…), avec ses posts en cartes et ses stories en vignettes, vert si programmé ou publié, rouge sinon ;
      // « Sans actualité » à la fin. Lili glisse une carte d'une colonne à l'autre pour changer son actualité.
      var k1 = new Date(ref.getFullYear(), ref.getMonth(), 1), k2 = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
      titre = St.fmt(k1, { month: "long", year: "numeric" });
      precedent = new Date(ref.getFullYear(), ref.getMonth() - 1, 1); suivant = new Date(ref.getFullYear(), ref.getMonth() + 1, 1);
      if (q.attendu && q.attendu !== attenduOuvert) { attenduOuvert = q.attendu; var oa = S.operations.filter(function (x) { return x.id === q.attendu; })[0]; if (oa) setTimeout(function () { St.ouvrirAttendu(oa); }, 80); }
      corps = kanban(pubs.filter(function (p) { var d = new Date(p.date_prevue); return d >= k1 && d <= St.ajouterJours(k2, 1); }), St.iso(k1).slice(0, 10), St.iso(k2).slice(0, 10), eId, garder);
    } else {
      var d0 = St.debutJour(ref); titre = (etroit ? "Dès le " : "À partir du ") + St.fmt(d0, { day: "numeric", month: etroit ? "short" : "long" });
      precedent = St.ajouterJours(ref, -14); suivant = St.ajouterJours(ref, 14);
      var jours = [];
      for (var n = 0; n < 45; n++) { var jj = St.ajouterJours(d0, n), ps = parJour[St.iso(jj)] || [], rep = reperesJour(jj, eId); var rv = rdvJour(jj, eId); if (ps.length || rv.length || rep.ferie || rep.forts.length || n === 0) jours.push([jj, ps, rep, rv]); }
      corps = el("div", { class: "cal-liste" }, jours.map(function (x) {
        var aujour = St.memeJour(x[0], new Date());
        return el("section", { class: "cal-liste-jour" + (aujour ? " aujourdhui" : ""), "data-jour": St.iso(x[0]) }, [
          el("header", {}, [el("b", { text: aujour ? "Aujourd'hui" : St.fmt(x[0], { weekday: "long", day: "numeric", month: "long" }) }),
            x[2].ferie ? el("span", { class: "ferie", text: x[2].ferie }) : null, x[2].forts.length ? el("span", { class: "temps-fort", text: x[2].forts.join(" · ") }) : null,
            liliCal() ? el("button", { type: "button", class: "btn-ajout-jour", "aria-label": "Nouvelle publication ce jour", onclick: function () { St.nouvellePublication(eId || null, x[0]); } }, [St.icone("plus")]) : null]),
          x[3] && x[3].length ? el("div", { class: "cal-rdv-liste" }, x[3]) : null,
          x[1].length ? el("div", { class: "grille-cartes compacte" }, x[1].map(function (p) { var c = St.cartePublication(p, { compacte: true, sansClient: !!eId }); c.className += etatCal(p); activerGlisser(c, p); return c; })) : (x[3] && x[3].length ? null : el("p", { class: "vide", text: "Rien de prévu." }))
        ]);
      }));
    }
    etat.ref = ref; etat.lien = lien; etat.precedent = precedent; etat.suivant = suivant;

    var outils = el("div", { class: "cal-outils" }, [
      el("div", { class: "cal-nav" }, [
        el("a", { class: "btn-icone", href: "#" + lien({ jour: St.iso(precedent) }), "aria-label": "Période précédente (←)" }, [St.icone("retour")]),
        el("a", { class: "btn-texte", href: "#" + lien({ jour: St.iso(new Date()) }), text: "Aujourd'hui" }),
        el("a", { class: "btn-icone", href: "#" + lien({ jour: St.iso(suivant) }), "aria-label": "Période suivante (→)" }, [St.icone("fleche")]),
        el("h2", { class: "cal-titre", text: titre })
      ]),
      el("div", { class: "cal-choix" }, [
        liliCal() ? el("button", { type: "button", class: "btn-texte", onclick: function () { St.editerRdv({ espace_id: eId || null }, ref); } }, [St.icone("plus"), "Rendez-vous"]) : null,
        liliCal() && !eForce && !opts.lien ? el("select", { class: "choix-client", "aria-label": "Client", onchange: function (ev) { St.aller(lien({ client: ev.target.value })); } },
          [el("option", { value: "", text: "Tous les clients" })].concat(St.espacesActifs().map(function (e) { return el("option", { value: e.id, selected: e.id === eId, text: e.nom }); }))) : null,
        el("nav", { class: "vues", "aria-label": "Affichage" }, [["mois", "Mois"], ["semaine", "Semaine"], ["jour", "Jour"], ["liste", "Liste"], ["kanban", "Kanban"]].map(function (x) {
          return el("a", { href: "#" + lien({ vue: x[0] }), "aria-current": x[0] === vue ? "true" : null, text: x[1] });
        }))
      ])
    ]);
    var segment = function (valeurs, actuel, choisir, etiquette) {
      return el("nav", { class: "vues cal-filtre", "aria-label": etiquette }, valeurs.map(function (x) {
        return el("button", { type: "button", "aria-pressed": x[0] === actuel ? "true" : "false", onclick: function () { choisir(x[0]); } }, [].concat(x[1]));
      }));
    };
    var filtres = el("div", { class: "cal-filtres" }, [
      segment([["tout", "Tout"], ["posts", "Posts"], ["stories", "Stories"]], fType, function (v) { ecrireFiltre({ type: v, reseau: fRes }); }, "Type de publication"),
      !ongletsCliente && presents.length > 1 ? segment([["", "Tous"]].concat(presents.map(function (r) { return [r, [el("span", { class: "res r-" + r, text: St.RESEAUX[r].court }), " " + St.RESEAUX[r].nom]]; })),
        fRes, function (v) { ecrireFiltre({ type: fType, reseau: v }); }, "Réseau") : null
    ]);
    var onglets = ongletsCliente ? el("nav", { class: "cal-onglets", "aria-label": "Réseau" }, presents.map(function (r) {
      return el("button", { type: "button", "aria-current": r === fRes ? "true" : null, onclick: function () { ecrireFiltre({ type: fType, reseau: r }); } },
        [el("span", { class: "res r-" + r, text: St.RESEAUX[r].court }), " " + St.RESEAUX[r].nom]);
    })) : null;
    var legende = el("p", { class: "cal-legende" }, [el("span", { class: "cal-ok" }, [el("i"), "Programmé ou publié"]), el("span", { class: "cal-ko" }, [el("i"), "Pas encore programmé"]), ]);
    allerAujourdhui();
    return el("div", { class: "vue-calendrier" }, [
      eForce || opts.lien ? null : St.entete(null, "Calendrier éditorial", liliCal() ? vue === "jour" ? "Glissez une publication pour la changer d'heure." : vue === "kanban" ? "Glissez une publication dans une autre colonne pour changer son actualité." : "Glissez une publication pour la changer de jour." : null),
      onglets, outils, filtres, legende, corps,
      sansDate.length && liliCal() ? el("section", { class: "sans-date" }, [el("h2", { text: "Sans date" }), el("p", { class: "aside", text: "Glissez-les sur un jour pour les programmer." }),
        el("div", { class: "sans-date-liste" }, sansDate.map(function (p) { return puceCal(p, !eId); }))]) : null
    ]);
  };
  // À l'ouverture du calendrier (ou d'une autre période), la page défile jusqu'au jour J (vue Jour : l'heure qu'il est),
  // une seule fois par adresse : un nouveau dessin (temps réel, glisser) ne bouge pas la page.
  var adresseDefilee = null, attenduOuvert = null;
  function allerAujourdhui() {
    var adr = location.hash;
    if (adr === adresseDefilee) return;
    adresseDefilee = adr;
    var essais = 0;
    (function chercher() {
      var cible = document.querySelector(".vue-calendrier .cj-heure.maintenant, .vue-calendrier .cal-jour.aujourdhui, .vue-calendrier .cal-liste-jour.aujourdhui");
      if (!cible) { if (++essais < 20) setTimeout(chercher, 50); return; }
      var b = cible.getBoundingClientRect(), haut = 90;
      if (b.top >= haut && (b.bottom <= innerHeight || b.top <= innerHeight * 0.6)) return;
      scrollTo({ top: Math.max(0, scrollY + b.top - Math.max(haut, (innerHeight - b.height) / 3)), behavior: "auto" });
    })();
  }
  // Glisser un rendez-vous : sur un autre jour (mois, semaine, liste) il garde son heure ; sur une heure (vue Jour)
  // il prend cette heure et garde ses minutes. Sa durée ne change pas.
  function glisserRdv(bouton, r) {
    bouton.setAttribute("draggable", "false");
    activerGlisser(bouton, r, function (cible) {
      var ancien = new Date(r.debut), nouveau = new Date(cible.dataset.jour + "T12:00:00");
      nouveau.setHours(ancien.getHours(), ancien.getMinutes(), 0, 0);
      var surHeure = cible.dataset.heure != null && cible.dataset.heure !== "";
      if (surHeure) nouveau.setHours(+cible.dataset.heure);
      if (nouveau.getTime() === ancien.getTime()) return;
      var champs = { debut: nouveau.toISOString() };
      if (r.fin) champs.fin = new Date(nouveau.getTime() + (new Date(r.fin).getTime() - ancien.getTime())).toISOString();
      St.maj("rendez_vous", r.id, champs).then(function () {
        St.signaler("« " + r.titre + " » déplacé " + (surHeure ? "à " + St.hm(nouveau) : "au " + St.fmt(nouveau, { weekday: "long", day: "numeric", month: "long" }))); St.dessiner(false); });
      St.dessiner(false);
    });
    return bouton;
  }
  // Rendez-vous de Lili dans une case du calendrier (filtrés par client si un client est choisi)
  function rdvJour(j, eId) {
    if (!liliCal()) return [];
    return St.rdvDu(j).filter(function (r) { return eId ? r.espace_id === eId : !St.archivee(r.espace_id); }).map(function (r) {
      var e = St.espace(r.espace_id);
      return glisserRdv(el("button", { type: "button", class: "cal-rdv", style: e ? { "--c": e.couleur } : null, title: [r.titre, St.libelleRdv(r), r.lieu, e && e.nom].filter(Boolean).join(" · "),
        onclick: function () { St.editerRdv(r); } }, [el("b", { text: St.libelleRdv(r).split("–")[0] }), " " + r.titre]), r);
    });
  }
  // « + n » d'une case (09/12/2026, demande d'Antonin) : toutes les publications du jour dans une fenêtre posée sur la
  // case, sans quitter le calendrier. Échap, clic à côté ou changement de page la ferment.
  var jourOuvert = null;
  function fermerJour() {
    if (!jourOuvert) return;
    jourOuvert.el.remove(); document.removeEventListener("pointerdown", jourOuvert.dehors, true);
    document.removeEventListener("keydown", jourOuvert.echap, true); window.removeEventListener("hashchange", fermerJour);
    window.removeEventListener("resize", fermerJour); var b = jourOuvert.bouton; jourOuvert = null; if (b && b.isConnected) b.focus();
  }
  function ouvrirJour(bouton, j, ps, eId) {
    fermerJour();
    var k = St.iso(j), cellule = bouton.closest(".cal-jour") || bouton;
    var boite = el("div", { class: "cal-jour-ouvert", role: "dialog", "aria-label": "Publications du " + St.fmt(j, { weekday: "long", day: "numeric", month: "long" }) }, [
      el("header", {}, [
        el("b", { text: St.fmt(j, { weekday: "long", day: "numeric", month: "long" }) }),
        el("small", { text: ps.length + " publications" }),
        el("button", { type: "button", class: "cal-jour-fermer", "aria-label": "Fermer", onclick: fermerJour }, [St.icone("fermer")])]),
      el("div", { class: "cal-jour-liste" }, rdvJour(j, eId).concat(ps.map(function (p) { return puceCal(p, !eId); }))),
      el("footer", {}, [
        St.estLili() ? el("button", { type: "button", class: "btn-texte petit", onclick: function () { fermerJour(); St.nouvellePublication(eId || null, j); } }, [St.icone("plus"), " Publication"]) : null,
        el("a", { class: "btn-texte petit", href: "#" + (lienJour ? lienJour(k) : "calendrier?vue=jour&jour=" + k), onclick: fermerJour, text: "Voir la journée heure par heure" })])
    ]);
    document.body.appendChild(boite);
    var r = cellule.getBoundingClientRect(), l = Math.max(cellule.offsetWidth + 60, 360), larg = Math.min(l, window.innerWidth - 16);
    boite.style.width = larg + "px";
    var x = Math.min(Math.max(8, r.left + r.width / 2 - larg / 2), window.innerWidth - larg - 8);
    var h = boite.offsetHeight, y = r.top - 6;
    if (y + h > window.innerHeight - 8) y = Math.max(8, window.innerHeight - 8 - h);
    boite.style.left = Math.round(x + window.scrollX) + "px"; boite.style.top = Math.round(y + window.scrollY) + "px";
    jourOuvert = { el: boite, bouton: bouton,
      dehors: function (ev) { if (!boite.contains(ev.target) && !St.X.glisse) fermerJour(); },
      echap: function (ev) { if (ev.key === "Escape") { ev.preventDefault(); ev.stopImmediatePropagation(); fermerJour(); } } };
    document.addEventListener("pointerdown", jourOuvert.dehors, true); document.addEventListener("keydown", jourOuvert.echap, true);
    window.addEventListener("hashchange", fermerJour); window.addEventListener("resize", fermerJour);
    var premier = boite.querySelector(".cal-jour-liste a, .cal-jour-liste button"); if (premier) premier.focus({ preventScroll: true });
  }

  function caseJour(j, ps, horsMois, eId, max, grand) {
    var rep = reperesJour(j, eId), aujour = St.memeJour(j, new Date()), k = St.iso(j), week = j.getDay() === 0 || j.getDay() === 6;
    var cc = contenuCase(ps, k, !eId, max), reste = cc.reste;
    return el("div", { class: "cal-jour" + (horsMois ? " hors" : "") + (aujour ? " aujourdhui" : "") + (rep.ferie ? " ferie" : "") + (week ? " weekend" : ""), "data-jour": k }, [
      el("header", {}, [el("a", { class: "cal-num", href: "#" + (lienJour ? lienJour(k) : "calendrier?vue=jour&jour=" + k), title: "Voir la journée", draggable: "false", text: grand ? St.fmt(j, { weekday: "short", day: "numeric" }) : String(j.getDate()) }),
        rep.ferie ? el("span", { class: "ferie", text: rep.ferie, title: rep.ferie }) : rep.forts.length ? el("span", { class: "temps-fort", text: rep.forts[0], title: rep.forts.join(" · ") }) : null,
        liliCal() ? el("button", { type: "button", class: "btn-ajout-jour", "aria-label": "Nouvelle publication le " + St.fmt(j, { day: "numeric", month: "long" }), onclick: function () { St.nouvellePublication(eId || null, j); } }, [St.icone("plus")]) : null]),
      rep.bandes.length ? el("div", { class: "cal-bandes" }, rep.bandes.slice(0, 3).map(function (b) { return el("span", { class: "bande b-" + b.type, style: b.c ? { "--c": b.c } : null, text: b.libelle, title: b.libelle }); })) : null,
      el("div", { class: "cal-pubs" }, rdvJour(j, eId).concat(cc.cartes).concat(cc.groupes).concat(reste > 0 ? [el("a", { class: "cal-plus", href: "#" + (lienJour ? lienJour(k) : "calendrier?vue=jour&jour=" + k), text: "+ " + reste,
        title: "Voir les " + ps.length + " publications du jour", "aria-haspopup": "dialog", onclick: function (ev) { ev.preventDefault(); ouvrirJour(this, j, ps, eId); } })] : []))
    ]);
  }
  // ---------- Kanban par actualité ----------
  // « Attendu » (10/12/2026, retour d'Antonin) : ce que la cliente attend pour une actualité, écrit sur l'actualité
  // elle-même comme une discussion (dans Notion, les commentaires de la page : « FACEBOOK : événement le 28/12, relance
  // le 11/01… »). Table actualite_notes : la cliente écrit sur une actualité partagée de son espace, Lili lit et répond,
  // chacune corrige ou retire ses propres messages. Chaque message prévient l'autre (journal « actualite.attendu »).
  St.notesActualite = function (opId) {
    return (S.attendus || []).filter(function (n) { return n.operation_id === opId; }).sort(function (a, b) { return String(a.cree_le).localeCompare(String(b.cree_le)); });
  };
  function blocAttendu(o) {
    if (!o || (o.visibilite === "interne" && !liliCal())) return null;
    var notes = St.notesActualite(o.id), lili = St.estLili();
    if (!notes.length) return el("button", { type: "button", class: "kb-attendu kb-attendu-vide", onclick: function () { St.ouvrirAttendu(o); } },
      [St.icone("plus"), lili ? "Noter ce qui est attendu" : "Écrire ce que vous attendez"]);
    // La dernière consigne de la cliente d'abord (c'est elle qui compte), sinon le dernier message
    var deCliente = notes.filter(function (n) { return (St.personne(n.auteur_id) || {}).role === "client"; });
    var n = deCliente[deCliente.length - 1] || notes[notes.length - 1], auteur = (St.personne(n.auteur_id) || {}).nom || "";
    return el("button", { type: "button", class: "kb-attendu", title: "Lire et répondre", onclick: function () { St.ouvrirAttendu(o); } }, [
      el("span", { class: "kb-attendu-tete" }, [el("b", { text: "Attendu" }), el("small", { text: notes.length > 1 ? notes.length + " messages" : (auteur.split(" ")[0] + " · " + St.ilya(n.cree_le)) })]),
      el("span", { class: "kb-attendu-texte", text: n.contenu })]);
  }
  // Les consignes « Attendu » deviennent des étiquettes rangées dans la colonne de l'actualité (10/12/2026, demande
  // d'Antonin : « créer les étiquettes en question sur chaque tableau, ensuite on viendra les remplir »). L'agent (fonction
  // legendes, {action: attendu}, Haiku) rend la liste ; Lili la relit et coche ; rien n'est créé sans son clic.
  // Étiquettes créées : « en création », internes, à la date et à l'heure habituelle du réseau, rouges tant qu'elles ne
  // sont pas programmées ; la consigne de la cliente devient une note interne de l'étiquette.
  function etiquettesDemo(o) {
    // Démonstration seulement : lecture simple des dates « 26/12 » de chaque ligne « RÉSEAU : … »
    var res = [], auj = St.iso(new Date()).slice(0, 10), an = +auj.slice(0, 4);
    St.notesActualite(o.id).forEach(function (n) {
      if ((St.personne(n.auteur_id) || {}).role !== "client") return;
      n.contenu.split("\n").forEach(function (l) {
        var m = /^\s*(facebook|instagram|linkedin|tiktok)\s*:(.*)$/i.exec(l); if (!m) return;
        var reseau = m[1].toLowerCase();
        m[2].split(",").forEach(function (bout) {
          var d = /(\d{1,2})\/(\d{1,2})/.exec(bout); if (!d) return;
          var j = an + "-" + ("0" + d[2]).slice(-2) + "-" + ("0" + d[1]).slice(-2); if (j < auj) j = (an + 1) + j.slice(4);
          var f = /event|événement/i.test(bout) ? "evenement" : /story/i.test(bout) ? "story" : /reel/i.test(bout) ? "reel" : "post";
          if (/fois par semaine/i.test(bout)) {   // rythme : lundi, mercredi, vendredi jusqu'à la date
            for (var k = new Date(auj + "T12:00:00"); St.iso(k).slice(0, 10) <= j; k = St.ajouterJours(k, 1))
              if ([1, 3, 5].indexOf(k.getDay()) >= 0) res.push({ jour: St.iso(k).slice(0, 10), reseau: reseau, format: f, titre: "Story " + o.libelle.toLowerCase(), note: bout.trim() });
            return;
          }
          res.push({ jour: j, reseau: reseau, format: f, titre: (/relance/i.test(bout) ? "Relance " : f === "evenement" ? "Événement " : f === "story" ? "Story " : "Post ") + o.libelle.toLowerCase(), note: bout.trim() });
        });
      });
    });
    return Promise.resolve({ etiquettes: res });
  }
  St.creerEtiquettesAttendu = function (o, apres) {
    var attente = St.fenetre({ titre: "Lecture des consignes…", sous: "L'agent lit ce que la cliente attend pour « " + o.libelle + " ».", corps: [], actions: [{ texte: "Fermer" }] });
    (St.X.demo ? etiquettesDemo(o) : St.appel("legendes", { action: "attendu", operation_id: o.id })).then(function (r) {
      attente.close();
      var liste = ((r && r.etiquettes) || []).sort(function (a, b) { return a.jour.localeCompare(b.jour) || a.reseau.localeCompare(b.reseau); });
      if (!liste.length) { St.signaler("Aucune étiquette à créer : les consignes ne donnent ni date ni réseau, ou tout existe déjà."); return; }
      var coches = liste.map(function () { return true; });
      var FMT = { post: "Post", story: "Story", reel: "Reel", carrousel: "Carrousel", evenement: "Événement", couverture: "Couverture", video: "Vidéo" };
      var lignes = el("div", { class: "att-etiq" }, liste.map(function (x, i) {
        var titre = el("input", { type: "text", class: "att-etiq-titre", value: x.titre, "aria-label": "Titre de l'étiquette", oninput: function () { x.titre = titre.value; } });
        return el("label", { class: "att-etiq-ligne" }, [
          el("input", { type: "checkbox", checked: true, onchange: function (ev) { coches[i] = ev.target.checked; compter(); } }),
          el("span", { class: "att-etiq-jour", text: St.fmt(x.jour + "T12:00:00", { weekday: "short", day: "numeric", month: "short" }) }),
          el("span", { class: "att-etiq-res", text: (St.RESEAUX[x.reseau] || {}).nom || x.reseau }),
          el("b", { class: "att-etiq-fmt", text: FMT[x.format] || x.format }),
          titre,
          x.note ? el("small", { class: "att-etiq-note", text: x.note, title: x.note }) : null]);
      }));
      var bouton;
      function compter() { var n = coches.filter(Boolean).length; if (bouton) { bouton.textContent = "Créer " + n + " étiquette" + (n > 1 ? "s" : ""); bouton.disabled = !n; } }
      var f = St.fenetre({ titre: "Étiquettes à créer · " + o.libelle, classe: "fenetre-attendu fenetre-etiq",
        sous: "Tirées des consignes de la cliente. Décochez ce qui ne convient pas ; vous les remplirez ensuite dans la colonne.",
        corps: [lignes], actions: [{ texte: "Annuler" }, { texte: "Créer", principal: true, action: function (fermer) { creer(fermer); } }] });
      bouton = f.querySelector(".fenetre-actions .btn-plein"); compter();
      function creer(fermer) {
        var e = St.espace(o.espace_id) || {}, choix = liste.filter(function (x, i) { return coches[i]; });
        Promise.all(choix.map(function (x) {
          var h = (e.heures_defaut || {})[x.format === "story" ? "story" : x.reseau] || St.HEURES[x.format === "story" ? "story" : x.reseau] || "12:30";
          var d = new Date(x.jour + "T12:00:00"); d.setHours(+h.slice(0, 2), +h.slice(3, 5), 0, 0);
          return St.creer("publications", { espace_id: o.espace_id, titre: x.titre, reseaux: [x.reseau], format: x.format, statut: "en-creation", visibilite: "interne",
            date_prevue: d.toISOString(), operation_id: o.id, legende: "", hashtags: [], mentions: [], etapes: [], etiquettes: ["attendu-cliente"] })
            .then(function (p) { if (p && x.note) return St.creer("notes_internes", { espace_id: o.espace_id, publication_id: p.id, contenu: "Consigne de la cliente : " + x.note }); });
        })).then(function () {
          fermer(); St.signaler(choix.length + " étiquette" + (choix.length > 1 ? "s créées" : " créée") + " dans « " + o.libelle + " »."); St.dessiner(false); if (apres) apres();
        }, function () { St.dessiner(false); });
      }
    }, function (err) { attente.close(); St.signaler("Lecture impossible : " + err.message, true); });
  };
  St.ouvrirAttendu = function (o) {
    var lili = St.estLili(), moi = S.moi ? S.moi.id : null;
    var liste = el("div", { class: "att-fil" });
    var champ = el("textarea", { class: "att-champ", rows: 4, maxlength: 4000, "aria-label": "Votre message",
      placeholder: lili ? "Votre réponse ou une précision (dates, réseaux, comptes à identifier…)" : "Par réseau : ce qui doit être publié, les dates, les relances, les comptes à identifier…" });
    function peindre() {
      var notes = St.notesActualite(o.id);
      liste.replaceChildren.apply(liste, notes.length ? notes.map(function (n) {
        var p = St.personne(n.auteur_id) || {}, mien = n.auteur_id === moi;
        var texte = el("p", { class: "att-texte", text: n.contenu });
        var boutons = el("span", { class: "att-actions" }, [
          mien ? el("button", { type: "button", class: "btn-texte petit", text: "Modifier", onclick: function () {
            var zone = el("textarea", { class: "att-champ", rows: Math.min(10, n.contenu.split("\n").length + 1), maxlength: 4000 }); zone.value = n.contenu;
            texte.replaceWith(zone); zone.focus();
            boutons.replaceChildren(el("button", { type: "button", class: "btn-plein petit", text: "Enregistrer", onclick: function () {
              var v = zone.value.trim(); if (!v) return;
              St.maj("actualite_notes", n.id, { contenu: v, modifie_le: new Date().toISOString() }).then(peindre, peindre);
            } }), el("button", { type: "button", class: "btn-texte petit", text: "Annuler", onclick: peindre }));
          } }) : null,
          mien || lili ? el("button", { type: "button", class: "btn-texte petit danger", text: "Retirer", onclick: function () {
            if (!confirm("Retirer ce message ?")) return;
            St.supprimer("actualite_notes", { id: n.id }).then(peindre, peindre);
          } }) : null]);
        return el("article", { class: "att-message" + (p.role === "client" ? " att-cliente" : "") }, [
          el("header", {}, [el("b", { text: p.nom || "Quelqu'un" }), el("small", { text: St.fmt(n.cree_le, { day: "numeric", month: "short" }) + " à " + St.hm(n.cree_le) + (n.modifie_le ? " · modifié" : "") }), boutons]),
          texte]);
      }) : [el("p", { class: "aside", text: lili ? "La cliente n'a encore rien écrit sur cette actualité." : "Écrivez ici ce que vous attendez pour cette actualité : Lili est prévenue." })]);
      liste.scrollTop = liste.scrollHeight;
      if (St.X.demarre) St.dessiner(false);
    }
    function envoyer() {
      var v = champ.value.trim(); if (!v) { champ.focus(); return; }
      St.creer("actualite_notes", { operation_id: o.id, espace_id: o.espace_id, auteur_id: moi, contenu: v }).then(function () { champ.value = ""; peindre(); champ.focus(); }, function () {});
    }
    champ.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); envoyer(); } });
    var dates = o.debut ? St.fmt(o.debut + "T12:00:00", { day: "numeric", month: "long" }) + (o.fin && o.fin !== o.debut ? " au " + St.fmt(o.fin + "T12:00:00", { day: "numeric", month: "long" }) : "") : "";
    St.fenetre({ titre: "Attendu · " + o.libelle, sous: (dates ? "Du " + dates + ". " : "") + (lili ? "Ce que la cliente attend pour cette actualité." : "Ce que vous attendez de Lili pour cette actualité."), classe: "fenetre-attendu",
      corps: [liste, lili && St.notesActualite(o.id).length ? el("div", { class: "att-creer" }, [
          el("button", { type: "button", class: "btn-plein petit", onclick: function () { St.creerEtiquettesAttendu(o); } }, [St.icone("plus"), "Créer les étiquettes dans la colonne"]),
          el("small", { text: "L'agent lit les consignes et propose les posts, stories et événements datés. Vous cochez, puis vous les remplissez." })]) : null,
        el("label", { class: "att-ecrire" }, [el("span", { text: lili ? "Répondre" : "Ajouter un message" }), champ])],
      actions: [{ texte: "Fermer" }, { texte: "Envoyer", principal: true, action: envoyer }] });
    peindre(); setTimeout(function () { champ.focus(); }, 50);
  };
  function kanban(ps, du, au, eId, garder) {
    var ops = S.operations.filter(function (o) {
      if (eId ? o.espace_id !== eId : St.archivee(o.espace_id)) return false;
      if (!liliCal() && o.visibilite === "interne") return false;
      var debut = o.debut || "0000", fin = o.fin || o.debut || "9999";
      return (debut <= au && fin >= du) || ps.some(function (p) { return p.operation_id === o.id; });
    }).sort(function (a, b) { return String(a.debut || "").localeCompare(String(b.debut || "")) || String(a.libelle).localeCompare(String(b.libelle)); });
    var connues = {}; ops.forEach(function (o) { connues[o.id] = true; });
    var colonnes = ops.map(function (o) { return { o: o, ps: ps.filter(function (p) { return p.operation_id === o.id; }) }; });
    var sans = ps.filter(function (p) { return !p.operation_id || !connues[p.operation_id]; });
    colonnes.push({ o: null, ps: sans });
    var fmtJ = function (d) { return d ? St.fmt(d + "T12:00:00", { day: "numeric", month: "short" }) : ""; };
    var espaceCliente = !liliCal() ? (St.espacesClient()[0] || {}).id : eId;
    return el("div", { class: "cal-kanban" }, colonnes.map(function (c) {
      var o = c.o, e = o ? St.espace(o.espace_id) || {} : {}, couleur = o ? (o.couleur || e.couleur) : "#8a8178";
      var posts = c.ps.filter(function (p) { return !estStory(p); }).sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); });
      var stories = c.ps.filter(estStory).sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); });
      var ko = c.ps.filter(function (p) { return p.statut !== "programme" && p.statut !== "publie" && !St.estAttendu(p); }).length;
      var attendus = c.ps.filter(St.estAttendu).length;
      var dates = o && (o.debut || o.fin) ? (o.fin && o.fin !== o.debut ? fmtJ(o.debut) + " – " + fmtJ(o.fin) : fmtJ(o.debut || o.fin)) : "";
      var parEspace = {}, ordre = [];
      stories.forEach(function (p) { if (!parEspace[p.espace_id]) { parEspace[p.espace_id] = []; ordre.push(p.espace_id); } parEspace[p.espace_id].push(p); });
      // La cliente peut modifier une actualité qu'elle a créée ; Lili toutes
      var modifiable = o && (liliCal() || (S.moi && o.cree_par === S.moi.id));
      var ajouter = liliCal()
        ? (o ? el("button", { type: "button", class: "btn-icone petit", "aria-label": "Nouvelle publication dans « " + o.libelle + " »", title: "Nouvelle publication dans cette actualité", onclick: function () { nouvelleDans(o); } }, [St.icone("plus")]) : null)
        : null;
      var demander = !St.estLili() && St.proposerIdee ? el("button", { type: "button", class: "kb-demander", onclick: function () { St.proposerIdee({ operation_id: o ? o.id : "" }); } }, [St.icone("plus"), o ? "Demander une publication" : "Proposer une idée"]) : null;
      return el("section", { class: "kb-col" + (o ? "" : " kb-sans"), "data-op": o ? o.id : "", style: { "--c": couleur } }, [
        el("header", { class: "kb-tete" }, [
          el("div", { class: "kb-titre" }, [el("i", { class: "kb-pastille" }),
            modifiable ? el("button", { type: "button", class: "kb-nom", title: "Modifier l'actualité", onclick: function () { St.editerActualite(o, o.espace_id); }, text: o.libelle })
              : el("b", { class: "kb-nom", text: o ? o.libelle : "Sans actualité" }), ajouter]),
          el("small", { class: "kb-sous" }, [dates || null, !eId && o && e.nom ? (dates ? " · " : "") + e.nom : null, o && o.visibilite === "interne" ? " · interne" : null].filter(Boolean)),
          o && o.description ? el("p", { class: "kb-desc", text: o.description, title: o.description }) : null,
          blocAttendu(o),
          el("p", { class: "kb-compte" }, [
            el("span", { text: posts.length + " post" + (posts.length > 1 ? "s" : "") + " · " + stories.length + " stor" + (stories.length > 1 ? "ies" : "y") }),
            ko ? el("span", { class: "kb-ko", text: ko + " à programmer" }) : null,
            attendus ? el("span", { class: "kb-att", text: attendus + " demande" + (attendus > 1 ? "s" : "") }) : null])
        ]),
        el("div", { class: "kb-corps" }, [posts.length ? el("div", { class: "kb-posts" }, posts.map(function (p) { return puceCal(p, !eId, true); })) : null]
          .concat(ordre.map(function (id) { return groupeStories(parEspace[id], !eId); }))
          .concat([!c.ps.length ? el("p", { class: "kb-vide", text: o ? "Rien de prévu ce mois-ci." : "Tout est rangé." }) : null, demander]))
      ]);
    }).concat(espaceCliente ? [el("button", { type: "button", class: "kb-nouvelle", onclick: function () { St.editerActualite(null, espaceCliente); } }, [St.icone("plus"), "Nouvelle actualité"])] : []));
  }
  // Nouvelle publication de Lili, déjà rangée dans l'actualité (au premier jour de l'actualité s'il est à venir)
  function nouvelleDans(o) {
    var auj = St.iso(new Date()).slice(0, 10), jour = o.debut && o.debut > auj ? o.debut : auj;
    var es = St.espace(o.espace_id) || {}, res = es.reseaux && es.reseaux.length ? es.reseaux.slice(0, 1) : ["instagram"];
    var h = (es.heures_defaut || {})[res[0]] || St.HEURES[res[0]] || "12:30", d = new Date(jour + "T12:00:00"); d.setHours(+h.slice(0, 2), +h.slice(3, 5), 0, 0);
    St.creer("publications", { espace_id: o.espace_id, titre: "", reseaux: res, format: "post", statut: "idee", visibilite: "interne", date_prevue: d.toISOString(), operation_id: o.id, legende: "", hashtags: [], mentions: [], etapes: [], etiquettes: [] })
      .then(function (p) { if (p) St.aller("p/" + p.id); });
  }
  // ← → et T dans le calendrier
  var avant = V.touche;
  V.touche = function (ev) {
    var r = S.route, dansCal = r.nom === "calendrier" || (r.nom === "client" && r.rubrique === "calendrier");
    if (dansCal && etat.lien) {
      if (ev.key === "ArrowLeft") { St.aller(etat.lien({ jour: St.iso(etat.precedent) })); return true; }
      if (ev.key === "ArrowRight") { St.aller(etat.lien({ jour: St.iso(etat.suivant) })); return true; }
      if (ev.key === "t" || ev.key === "T") { St.aller(etat.lien({ jour: St.iso(new Date()) })); return true; }
    }
    return avant ? avant(ev) : false;
  };
})(window.Studio);

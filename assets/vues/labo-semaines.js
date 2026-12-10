/* Semaines programmées par thème (06/12/2026, demande d'Antonin) : troisième onglet du Laboratoire, pour toutes les clientes.
   Lili choisit une cliente, une période et un thème (ou une consigne de campagne), le rythme (stories par jour,
   publications par semaine et leurs formats) et, si elle veut, le site de la cliente pour que l'agent s'en inspire.
   · Une semaine : l'agent (fonction « semaine ») prépare tout de suite les stories et les publications.
   · Plusieurs semaines : l'agent propose d'abord un thème par semaine (plan de campagne) ; Lili les corrige, puis crée
     les semaines une par une ou toutes d'un coup.
   Les étiquettes sont créées ici, dans le navigateur : statut « idée », interne (la cliente ne les voit jamais),
   étiquette « agent-semaine », date et heure, légende, contenu à créer, visuels de la médiathèque. Elles apparaissent
   aussitôt dans le calendrier. « Tout garder » les passe en création ; ensuite elles suivent le chemin habituel
   (validation par la cliente, ou « Marquer prête » pour une cliente sans validation, puis Programmation).
   Rien n'est envoyé, validé ni publié par l'agent. Projet labo_projets de type « campagne » :
   options = { du, au, site, rythme }, recette = { semaines: [{ debut, theme, idee, publication_ids, cout, cree_le }] }. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S;
  var FORMATS_P = { reel: "Reel", carrousel: "Carrousel", video: "Vidéo", post: "Photo" };
  var COUT_SEMAINE = 0.3, COUT_PLAN = 0.03;      // estimations en dollars, affichées à Lili (non mesurées avant la mise en ligne)
  var E = { travail: {}, arret: {}, budget: null, attenteBudget: false };
  var Sm = St.laboSemaines = {};
  St.laboReformuler = function (champ, sur, ctx, o) { return boutonReformuler(champ, sur, ctx, o); };

  function regAgents() { return ((S.reglages.filter(function (r) { return r.cle === "agents"; })[0] || {}).valeur) || {}; }
  function plafond() { var v = +((regAgents().semaine || {}).plafond); return isFinite(v) && v >= 0 && (regAgents().semaine || {}).plafond != null ? Math.min(50, v) : 8; }
  function jourIso(d) { return St.iso(d); }
  function plus(iso, n) { return St.iso(St.ajouterJours(new Date(iso + "T12:00:00"), n)); }
  function lisible(iso, o) { return St.fmt(new Date(iso + "T12:00:00"), o || { weekday: "long", day: "numeric", month: "long" }); }
  // Semaines du lundi au dimanche ; la première part du jour choisi et va jusqu'au dimanche (au moins trois jours)
  function finDe(debut) { var d = new Date(plus(debut, 2) + "T12:00:00"); return plus(St.iso(d), (7 - d.getDay()) % 7); }
  function debuts(du, au) { var l = []; for (var d = du; d <= au && l.length < 60; d = plus(finDe(d), 1)) l.push(d); return l; }
  function fin(s) { return s.fin || plus(s.debut, 6); }
  function semaines(p) { return ((p.recette || {}).semaines || []); }
  function pubsDe(s) { return (s.publication_ids || []).map(St.publication).filter(function (x) { return x && !x.corbeille_le; }); }
  function rythme(p) { return (p.options || {}).rythme || {}; }
  function euros(v) { return String((Math.round(v * 100) / 100).toFixed(2)).replace(".", ",") + " $"; }
  function phraseRythme(r) {
    var f = (r.formats || []).map(function (k) { return (FORMATS_P[k] || k).toLowerCase(); });
    return [r.stories ? r.stories + (r.stories > 1 ? " stories par jour" : " story par jour") : null,
      r.posts ? r.posts + (r.posts > 1 ? " publications par semaine" : " publication par semaine") + (f.length ? " (" + f.join(", ") + ")" : "") : null].filter(Boolean).join(" et ");
  }
  function rafraichir() { if (St.laboratoire) St.laboratoire.rafraichir(); else St.dessiner(false); }
  function enregistrer(p) { return St.maj("labo_projets", p.id, { recette: p.recette, options: p.options, titre: p.titre }).catch(function () { /* déjà signalé */ }); }

  // ---------- Budget du mois (fonction « semaine ») ----------
  function budget() {
    if (St.X.demo) return el("p", { class: "aide", text: "Démonstration : les semaines sont fabriquées sur place, sans agent, et rien n'est enregistré." });
    var pl = plafond(), bu = E.budget;
    if (!bu && !E.attenteBudget) { E.attenteBudget = true; St.appel("semaine", { action: "budget" }).then(function (x) { E.budget = x; rafraichir(); }, function () { /* fonction pas encore en ligne */ }); }
    var changer = el("button", { type: "button", class: "btn-texte petit", text: "Modifier", onclick: function () {
      var v = prompt("Budget des semaines programmées par mois, en dollars (une semaine coûte environ 0,30 $) :", String(pl)); if (v == null) return;
      v = Math.round(Math.min(50, Math.max(0, +String(v).replace(",", ".") || 0)) * 100) / 100;
      var reg = Object.assign({}, regAgents()); reg.semaine = Object.assign({}, reg.semaine || {}, { plafond: v });
      St.enregistrer("reglages", { cle: "agents", valeur: reg, modifie_le: new Date().toISOString() }).then(function () { if (E.budget) E.budget.plafond = v; St.signaler("Budget des semaines : " + v + " $ par mois"); rafraichir(); }, function () {});
    } });
    return el("p", { class: "aide" }, [bu ? "Ce mois-ci : " + bu.demandes + (bu.demandes > 1 ? " demandes" : " demande") + ", environ " + euros(bu.depense) + " sur " + pl + " $. " : "Budget : " + pl + " $ par mois, une semaine coûte environ 0,30 $. ", changer]);
  }

  // ======================================================================
  // Le formulaire de l'accueil du Laboratoire (onglet « Programmer des semaines »)
  // ======================================================================
  Sm.compo = function (b, redessiner, micro) {
    var auj = jourIso(new Date());
    if (!b.du || b.du < auj) b.du = auj;
    if (!b.au || b.au < b.du) b.au = plus(b.du, 6);
    if (b.stories == null) b.stories = 2;
    if (b.posts == null) b.posts = 2;
    if (!b.formats) b.formats = ["reel", "carrousel"];
    if (b.site == null || b.siteEspace !== b.espace) {    // le site déjà donné pour cette cliente est repris
      var avant = (S.laboProjets || []).filter(function (p) { return p.type === "campagne" && p.espace_id === b.espace && (p.options || {}).site; })
        .sort(function (x, y) { return String(y.cree_le || "").localeCompare(String(x.cree_le || "")); })[0];
      b.site = avant ? avant.options.site : ""; b.siteEspace = b.espace;
    }
    var champ = function (nom, c, aide) { return el("label", { class: "labo-champ" }, [el("span", { text: nom }), c, aide ? el("small", { class: "aide", text: aide }) : null]); };
    var nb = function () { return debuts(b.du, b.au).length; };
    var resume = el("p", { class: "aide sem-resume" });
    var majResume = function () {
      var n = nb();
      resume.textContent = n === 1 ? "Une semaine : l'agent prépare tout de suite " + phraseRythme({ stories: b.stories, posts: b.posts, formats: b.formats }) + ". Environ 0,30 $."
        : n + " semaines : l'agent propose d'abord un thème par semaine, vous les corrigez, puis vous créez les semaines (environ 0,30 $ chacune, soit " + euros(n * COUT_SEMAINE) + " pour tout).";
    };
    var du = el("input", { type: "date", value: b.du, min: auj, "data-auto": "1", onchange: function () { b.du = du.value || auj; if (b.au < b.du) b.au = plus(b.du, 6); au.min = b.du; au.value = b.au; majResume(); } });
    var au = el("input", { type: "date", value: b.au, min: b.du, "data-auto": "1", onchange: function () { b.au = au.value && au.value >= b.du ? au.value : plus(b.du, 6); au.value = b.au; majResume(); } });
    var duree = function (lib, f) { return el("button", { type: "button", class: "puce", text: lib, onclick: function () { b.au = f(); au.value = b.au; majResume(); } }); };
    var finMois = function (mois) { var d = new Date(b.du + "T12:00:00"); d.setMonth(d.getMonth() + mois + 1, 0); return jourIso(d); };
    var stories = el("select", { "aria-label": "Stories par jour", onchange: function () { b.stories = +stories.value; majResume(); } }, [0, 1, 2, 3].map(function (n) { return el("option", { value: String(n), selected: b.stories === n, text: n ? n + " par jour" : "Aucune" }); }));
    var posts = el("select", { "aria-label": "Publications par semaine", onchange: function () { b.posts = +posts.value; majResume(); } }, [0, 1, 2, 3, 4, 5].map(function (n) { return el("option", { value: String(n), selected: b.posts === n, text: n ? n + " par semaine" : "Aucune" }); }));
    var formats = el("div", { class: "sem-formats" }, Object.keys(FORMATS_P).map(function (k) {
      var c = el("input", { type: "checkbox", checked: b.formats.indexOf(k) >= 0, onchange: function () { b.formats = Object.keys(FORMATS_P).filter(function (x) { return x === k ? c.checked : b.formats.indexOf(x) >= 0; }); majResume(); } });
      return el("label", { class: "sem-format" }, [c, FORMATS_P[k]]);
    }));
    var site = el("input", { type: "url", value: b.site || "", placeholder: "https://www.exemple.fr", "data-auto": "1", oninput: function () { b.site = site.value.trim(); } });
    var theme = el("textarea", { rows: 5, "aria-label": "Thème", "data-auto": "1", placeholder: "Par exemple : les coulisses de la préparation, ou pour une campagne : faire connaître le stage et remplir les inscriptions avant l'été.",
      oninput: function () { b.consigne = theme.value; } });
    theme.value = b.consigne || "";
    var lancer = el("button", { type: "button", class: "btn-plein grand", onclick: function () {
      if (!b.espace) return St.signaler("Choisissez une cliente.", true);
      if (!b.stories && !b.posts) return St.signaler("Choisissez au moins des stories ou des publications.", true);
      if (b.posts && !b.formats.length) return St.signaler("Cochez au moins un format de publication.", true);
      var n = nb(), t = (b.consigne || "").trim();
      if (n === 1 && !t) return St.signaler("Donnez un thème à la semaine.", true);
      lancer.disabled = true;
      var e = St.espace(b.espace) || {}, ds = debuts(b.du, b.au);
      var p = { espace_id: b.espace, type: "campagne", titre: n === 1 ? t.split(/\n/)[0].slice(0, 80) : "Campagne " + e.nom, consigne: t, media_ids: [],
        options: { du: b.du, au: n === 1 ? finDe(ds[0]) : b.au, site: b.site || "", rythme: { stories: b.stories, posts: b.posts, formats: b.formats.slice() } },
        recette: { semaines: n === 1 ? [{ debut: ds[0], fin: finDe(ds[0]), theme: t.slice(0, 300), idee: "" }] : [] }, echanges: [], modifie_le: new Date().toISOString() };
      St.creer("labo_projets", p).then(function (x) {
        b.consigne = ""; St.aller("laboratoire?projet=" + x.id);
        if (n === 1) creerSemaine(x, 0); else proposerThemes(x);
      }, function () { lancer.disabled = false; });
    } }, [St.icone("calendrier"), "Préparer"]);
    majResume();
    return [
      el("div", { class: "labo-rangee" }, [champ("Du", du), champ("Au", au)]),
      el("div", { class: "puces-filtre sem-durees" }, [duree("Une semaine", function () { return plus(b.du, 6); }), duree("Un mois", function () { return finMois(0); }),
        duree("Trois mois", function () { return finMois(2); }), duree("Six mois", function () { return finMois(5); })]),
      el("div", {}, [el("p", { class: "labo-etiquette" }, ["Thème de la semaine, ou idée de la campagne", micro ? micro(theme, function (v) { b.consigne = v; }) : null,
        boutonReformuler(theme, function (v) { b.consigne = v; }, function () { return { espace: b.espace, du: b.du, au: b.au }; })]), theme]),
      el("div", { class: "labo-rangee" }, [champ("Stories", stories), champ("Publications du fil", posts)]),
      el("div", {}, [el("p", { class: "labo-etiquette", text: "Formats des publications (l'agent les fait varier)" }), formats]),
      champ("Site de la cliente (facultatif)", site, "L'agent lit la page d'accueil pour reprendre les vraies informations : dates, lieu, prix, programme."),
      resume,
      el("div", { class: "labo-lancer" }, [lancer, budget()])
    ];
  };

  // « Reformuler avec l'IA » (Claude Haiku, quelques millièmes de dollar) : le texte du champ est réécrit plus clair et
  // plus détaillé, sans rien inventer ; « Annuler » remet le texte d'avant. Rien n'est enregistré par la fonction.
  function reformulerDemo(t) {
    return "Objectif : " + t.split(/[.!?\n]/)[0].trim() + ".\nCe qu'on met en avant : [à préciser : le produit ou le service principal].\nOffre et dates : reprendre l'offre et les dates citées, sinon [à préciser : dates].\n" +
      "Public visé : les clients habituels de la marque et leurs proches.\nTon : chaleureux, simple, qui donne envie.\nMessages clés : une idée forte par publication, un appel à réserver à la fin.\nFormats souhaités : stories chaque jour, reels et carrousels pour les temps forts.";
  }
  // o (facultatif) : {genre: "reel" | "retouche", libelle} = « Transformer mon prompt » (10/12/2026) : l'IA en fait un
  // prompt de professionnel ; ctx() donne aussi {duree, plans} pour un Reel.
  function promptDemo(t, genre, c) {
    if (genre === "retouche") return "Garder intacts le sujet, les visages, les produits et le cadrage.\nChangement demandé : " + t.split(/[.!?\n]/)[0].trim() + ", avec un rendu naturel.\nLumière douce et chaude, couleurs fidèles, netteté soignée, prête pour Instagram.\nÀ éviter : texte inventé dans l'image, peau plastique, déformations.";
    var n = Math.max(1, +(c && c.plans) || 3), l = ["Reel vertical, " + t.split(/[.!?\n]/)[0].trim() + ", ambiance chaleureuse, rythme doux, style photo réaliste, lumière dorée."];
    for (var i = 1; i <= n; i++) l.push("Plan " + i + " : " + (i === 1 ? "plan large accrocheur du décor, travelling lent vers l'avant" : i === n ? "gros plan émouvant, léger ralenti" : "plan moyen sur l'action, caméra qui glisse sur le côté") + ". Texte à l'écran : « [à préciser : texte du plan " + i + "] ».");
    l.push("Fin : carton aux couleurs de la cliente avec son nom et « [à préciser : appel à l'action] ».", "Musique : douce et entraînante.", "À éviter : marques et logos réels, texte dans les images, foule, visages déformés.");
    return l.join("\n");
  }
  function boutonReformuler(champ, sur, ctx, o) {
    o = o || {};
    var nom = o.libelle || "Reformuler avec l'IA";
    var avant = null;
    var annuler = el("button", { type: "button", class: "labo-micro", hidden: true, title: "Remettre mon texte d'avant", onclick: function () {
      if (avant == null) return; champ.value = avant; sur(avant); avant = null; annuler.hidden = true; champ.focus();
    } }, [St.icone("gauche"), el("span", { text: "Annuler" })]);
    var b = el("button", { type: "button", class: "labo-micro" + (o.genre ? " labo-pro" : ""), title: o.genre ? "L'IA transforme votre idée en prompt de professionnel, sans rien inventer (environ 1 centime)" : "L'IA réécrit votre texte plus clair et plus détaillé, sans rien inventer", onclick: function () {
      var t = champ.value.trim();
      if (t.length < 3) { St.signaler("Écrivez ou dictez d'abord votre idée.", true); champ.focus(); return; }
      var c = typeof ctx === "function" ? ctx() : (ctx || {});
      b.disabled = true; libelle.textContent = o.genre ? "Je transforme…" : "Je reformule…"; champ.setAttribute("aria-busy", "true");
      var appel = St.X.demo ? new Promise(function (r) { setTimeout(r, 700); }).then(function () { return { texte: o.genre ? promptDemo(t, o.genre, c) : reformulerDemo(t) }; })
        : St.appel("semaine", { action: "reformuler", genre: o.genre || null, texte: t, espace_id: c.espace || null, du: c.du || null, au: c.au || null, duree: c.duree || null, plans: c.plans || null });
      appel.then(function (r) {
        if (!r || !r.texte) throw new Error("rien reçu");
        avant = champ.value; champ.value = r.texte; sur(r.texte); annuler.hidden = false;
        St.signaler(o.genre ? "Prompt transformé : relisez-le, remplacez les [à préciser], puis lancez." : "Texte reformulé : relisez-le et corrigez ce qui ne va pas.");
      }).catch(function (x) { St.signaler("Reformulation impossible : " + x.message, true); })
        .then(function () { b.disabled = false; libelle.textContent = nom; champ.removeAttribute("aria-busy"); });
    } }, [St.icone("etincelle"), (libelle = el("span", { text: nom }))]);
    var libelle;
    return el("span", { class: "sem-reformuler" }, [b, annuler]);
  }

  // ======================================================================
  // L'agent : le plan de campagne, puis chaque semaine
  // ======================================================================
  function proposerThemes(p, libres) {
    var o = p.options || {};
    E.travail[p.id] = "Je prépare un thème pour chaque semaine…"; rafraichir();
    var appel = St.X.demo ? new Promise(function (r) { setTimeout(r, 900); }).then(function () { return { semaines: themesDemo(debuts(o.du, o.au)) }; })
      : St.appel("semaine", { action: "themes", espace_id: p.espace_id, du: o.du, au: o.au, consigne: p.consigne, site: o.site });
    return appel.then(function (rep) {
      var neuves = (rep.semaines || []).map(function (s) { return { debut: s.debut, fin: finDe(s.debut), theme: s.theme || "", idee: s.idee || "" }; });
      // Recommencer en gardant les semaines déjà créées : seules les semaines libres prennent un nouveau thème
      if (libres) { var par = {}; neuves.forEach(function (s) { par[s.debut] = s; }); p.recette.semaines = semaines(p).map(function (s, i) { var n = par[s.debut]; return libres[i] && n ? Object.assign({}, s, { theme: n.theme, idee: n.idee }) : s; }); }
      else p.recette = { semaines: neuves };
      if (!St.X.demo && o.site && !rep.site_lu) St.signaler("Le site n'a pas pu être lu : l'agent s'est servi du brief seulement.", true);
      E.budget = null; E.attenteBudget = false;
      return enregistrer(p);
    }).catch(function (x) { St.signaler("Plan non préparé : " + x.message, true); }).then(function () { delete E.travail[p.id]; rafraichir(); });
  }
  function themesDemo(ds) {
    var idees = [["Les coulisses", "On montre la préparation, l'équipe au travail et ce que personne ne voit."], ["Vos questions", "Une semaine pour répondre aux questions qu'on nous pose le plus."],
      ["Souvenirs de l'an passé", "Les meilleurs moments, en photos et en vidéos."], ["Le compte à rebours", "On rappelle les dates et on pousse à réserver."], ["L'équipe", "Qui est derrière, et pourquoi on le fait."]];
    return ds.map(function (d, i) { var x = idees[i % idees.length]; return { debut: d, theme: x[0], idee: x[1] }; });
  }
  // Médias déjà pris par les autres semaines de la campagne : l'agent en choisit d'autres
  function dejaPris(p) {
    var ids = [];
    semaines(p).forEach(function (s) { pubsDe(s).forEach(function (x) { St.mediasDe(x.id).forEach(function (m) { ids.push(m.id); }); }); });
    return ids;
  }
  function creerSemaine(p, i) {
    var s = semaines(p)[i], o = p.options || {}, cle = p.id + ":" + i;
    if (!s) return Promise.resolve(false);
    if (!String(s.theme || "").trim()) { St.signaler("Donnez d'abord un thème à cette semaine.", true); return Promise.resolve(false); }
    E.travail[cle] = true; rafraichir();
    var appel = St.X.demo ? new Promise(function (r) { setTimeout(r, 1200); }).then(function () { return { publications: semaineDemo(p, s) }; })
      : St.appel("semaine", { action: "semaine", espace_id: p.espace_id, debut: s.debut, fin: fin(s), theme: s.theme, idee: s.idee || "", consigne: p.consigne || "", site: o.site || "", rythme: rythme(p), deja: dejaPris(p) });
    return appel.then(function (rep) {
      if (rep.mois) E.budget = rep.mois;
      var liste = rep.publications || [], ids = [];
      return liste.reduce(function (pr, x) {
        return pr.then(function () {
          return St.creer("publications", { espace_id: p.espace_id, titre: x.titre, reseaux: x.reseaux, format: x.format, statut: "idee", visibilite: "interne", date_prevue: x.date_prevue,
            legende: x.legende || "", hashtags: x.hashtags || [], mentions: [], etapes: [], etiquettes: ["agent-semaine"], script: x.contenu || null })
            .then(function (pub) {
              ids.push(pub.id);
              var vis = (x.visuels || []).filter(St.media);
              return Promise.all([vis.length ? St.lierMedias(pub, vis) : null,
                St.creer("notes_internes", { espace_id: p.espace_id, publication_id: pub.id, contenu: "Préparé au Laboratoire, semaine « " + s.theme + " »" + (x.pourquoi ? " : " + x.pourquoi : "") }).catch(function () {})]);
            });
        });
      }, Promise.resolve()).then(function () {
        s.publication_ids = (s.publication_ids || []).concat(ids); s.cout = Math.round(((s.cout || 0) + (rep.cout || 0)) * 10000) / 10000; s.cree_le = new Date().toISOString();
        return enregistrer(p).then(function () { St.signaler("Semaine prête : " + ids.length + " étiquettes en idée dans le calendrier"); return true; });
      });
    }).catch(function (x) { St.signaler("Semaine non préparée : " + x.message, true); return false; }).then(function (ok) { delete E.travail[cle]; rafraichir(); return ok; });
  }
  function creerToutes(p) {
    var reste = semaines(p).map(function (s, i) { return i; }).filter(function (i) { var s = semaines(p)[i]; return !pubsDe(s).length && String(s.theme || "").trim() && fin(s) >= jourIso(new Date()); });
    if (!reste.length) return St.signaler("Toutes les semaines sont déjà créées.");
    if (!confirm("Créer " + reste.length + (reste.length > 1 ? " semaines" : " semaine") + " ? Comptez environ une minute et 0,30 $ par semaine (" + euros(reste.length * COUT_SEMAINE) + "). Vous pouvez arrêter en cours de route.")) return;
    E.arret[p.id] = false; E.travail[p.id + ":tout"] = reste.length;
    var suite = function (k) {
      if (k >= reste.length || E.arret[p.id]) { delete E.travail[p.id + ":tout"]; rafraichir(); return; }
      creerSemaine(p, reste[k]).then(function (ok) { if (!ok) { delete E.travail[p.id + ":tout"]; rafraichir(); return; } suite(k + 1); });
    };
    suite(0);
  }

  // Démonstration : une semaine fabriquée sur place avec les photos de la cliente
  function semaineDemo(p, s) {
    var r = rythme(p), e = St.espace(p.espace_id) || {}, auj = jourIso(new Date()), l = [];
    var photos = S.medias.filter(function (m) { return m.espace_id === p.espace_id && m.type === "image" && !m.corbeille_le; });
    var k = 0, photo = function () { var m = photos[k++ % Math.max(1, photos.length)]; return m ? [m.id] : []; };
    var textes = ["Bonjour ! Cette semaine, on vous parle de « " + s.theme + " ».\nSticker : sondage « Vous connaissiez ? » Oui / Pas encore", "Petite question du soir : qu'aimeriez-vous voir ?\nSticker : question",
      "Un détail que personne ne remarque.\nSticker : aucun", "On compte sur vous !\nSticker : compte à rebours"];
    for (var j = 0; plus(s.debut, j) <= fin(s); j++) {
      var d = plus(s.debut, j); if (d <= auj) continue;
      for (var n = 0; n < (r.stories || 0); n++) l.push({ date_prevue: new Date(d + "T" + (n ? "18:30" : "09:00") + ":00").toISOString(), format: "story", reseaux: ["instagram"], titre: s.theme + " : story " + (n ? "du soir" : "du matin"),
        legende: "", hashtags: [], contenu: textes[(j + n) % textes.length], visuels: photo(), pourquoi: "Démonstration." });
    }
    var fs = (r.formats || ["reel"]), jours = [1, 4, 2, 5, 3], rp = (e.reseaux || []).filter(function (x) { return x === "instagram" || x === "facebook"; });
    if (!rp.length) rp = ["instagram"];
    for (var q = 0; q < (r.posts || 0); q++) {
      var dj = plus(s.debut, jours[q % jours.length]); if (dj <= auj || dj > fin(s)) continue;
      var f = fs[q % fs.length];
      l.push({ date_prevue: new Date(dj + "T12:15:00").toISOString(), format: f, reseaux: rp,
        titre: s.theme + (f === "carrousel" ? " en 5 images" : f === "reel" ? " en 15 secondes" : ""), legende: s.theme + " : on vous emmène dans les coulisses.\n\n[à compléter : date et lien d'inscription]\n\nDites-nous en commentaire ce que vous aimeriez voir.",
        hashtags: ["lille", "coulisses"], contenu: f === "carrousel" ? "Visuel 1 : " + s.theme + "\nVisuel 2 : ce qu'on prépare\nVisuel 3 : l'équipe\nVisuel 4 : rendez-vous bientôt" : f === "reel" || f === "video" ? "0-2 s : accroche à l'écran « " + s.theme + " »\n2-10 s : trois plans des coulisses\n10-15 s : appel à l'action\nSon : musique entraînante" : null,
        visuels: f === "carrousel" ? photo().concat(photo(), photo()) : photo(), pourquoi: "Démonstration." });
    }
    return l.sort(function (a, b) { return a.date_prevue.localeCompare(b.date_prevue); });
  }

  // ======================================================================
  // Gestes sur une semaine créée
  // ======================================================================
  function garder(s) {
    var l = pubsDe(s).filter(function (x) { return x.statut === "idee"; });
    return Promise.all(l.map(function (x) { return St.maj("publications", x.id, { statut: "en-creation", etiquettes: (x.etiquettes || []).filter(function (t) { return t !== "agent-semaine"; }) }); }))
      .then(function () { St.signaler(l.length + (l.length > 1 ? " étiquettes passent" : " étiquette passe") + " en création"); rafraichir(); });
  }
  function pretes(s) {
    var l = pubsDe(s).filter(function (x) { return x.statut === "en-creation"; });
    if (!confirm("Marquer prêtes les " + l.length + " étiquettes de cette semaine, sans validation par la cliente ? Elles pourront ensuite être programmées dans la page Programmation.")) return;
    return Promise.all(l.map(function (x) { return St.maj("publications", x.id, { statut: "valide" }); })).then(function () { St.signaler("Semaine prête à programmer"); rafraichir(); });
  }
  function ecarter(p, s, refaire, i) {
    var l = pubsDe(s).filter(function (x) { return x.statut === "idee"; });
    if (!confirm(refaire ? "Mettre à la corbeille les " + l.length + " idées de cette semaine et en préparer de nouvelles (environ 0,30 $) ?" : "Mettre à la corbeille les " + l.length + " idées de cette semaine (30 jours) ? Celles déjà gardées restent.")) return;
    var quand = new Date().toISOString();
    return Promise.all(l.map(function (x) { return St.maj("publications", x.id, { corbeille_le: quand }); })).then(function () {
      s.publication_ids = (s.publication_ids || []).filter(function (id) { var x = St.publication(id); return x && !x.corbeille_le; });
      return enregistrer(p);
    }).then(function () { if (refaire) creerSemaine(p, i); else { St.signaler("Idées mises à la corbeille"); rafraichir(); } });
  }

  // ======================================================================
  // Page d'une campagne : #laboratoire?projet=<id>
  // ======================================================================
  function carteSemaine(p, s, i) {
    var e = St.espace(p.espace_id) || {}, cle = p.id + ":" + i, l = pubsDe(s), passee = fin(s) < jourIso(new Date());
    var titre = el("input", { type: "text", class: "sem-theme", value: s.theme || "", "aria-label": "Thème de la semaine", placeholder: "Thème de la semaine", "data-auto": "1", disabled: l.length > 0,
      onchange: function () { s.theme = titre.value.trim().slice(0, 300); enregistrer(p); } });
    var idee = el("textarea", { class: "sem-idee", rows: 2, "aria-label": "Idée de la semaine", placeholder: "L'angle, ce qu'on montre (facultatif)", "data-auto": "1", disabled: l.length > 0,
      onchange: function () { s.idee = idee.value.trim().slice(0, 600); enregistrer(p); } });
    idee.value = s.idee || "";
    var tete = el("header", { class: "sem-tete" }, [el("b", { text: "Du " + lisible(s.debut) + " au " + lisible(fin(s)) }),
      l.length ? el("span", { class: "sem-etat", text: (function () { var n = l.filter(function (x) { return x.statut === "idee"; }).length; return n ? n + " à relire" : "Gardée"; })() }) : null]);
    var corps;
    if (E.travail[cle]) corps = el("p", { class: "sem-attente", role: "status" }, [el("span", { class: "labo-pouls" }), "L'agent prépare la semaine… environ une minute."]);
    else if (!l.length) corps = passee ? el("p", { class: "aide", text: "Semaine passée." }) : el("div", { class: "rangee" }, [el("button", { type: "button", class: "btn-plein", disabled: !!E.travail[p.id + ":tout"], onclick: function () { creerSemaine(p, i); } }, [St.icone("etincelle"), "Créer la semaine"])]);
    else {
      var jours = {}; l.slice().sort(function (a, b) { return String(a.date_prevue).localeCompare(String(b.date_prevue)); }).forEach(function (x) { var d = St.iso(x.date_prevue); (jours[d] = jours[d] || []).push(x); });
      var nS = l.filter(function (x) { return x.format === "story"; }).length, idees = l.filter(function (x) { return x.statut === "idee"; }).length, creation = l.filter(function (x) { return x.statut === "en-creation"; }).length;
      corps = el("div", { class: "sem-contenu" }, [
        el("p", { class: "aide", text: nS + (nS > 1 ? " stories" : " story") + " et " + (l.length - nS) + (l.length - nS > 1 ? " publications" : " publication") + (idees ? ". Les idées restent invisibles pour la cliente tant que vous ne les gardez pas." : ".") }),
        el("div", { class: "sem-jours" }, Object.keys(jours).map(function (d) {
          return el("div", { class: "sem-jour" }, [el("b", { text: lisible(d, { weekday: "short", day: "numeric" }) }), el("ul", {}, jours[d].map(function (x) {
            var m = St.mediasDe(x.id)[0];
            return el("li", {}, [el("a", { href: "#p/" + x.id, class: "sem-pub" + (x.format === "story" ? " story" : "") }, [
              m ? el("img", { src: St.urlMedia(m, true) || "", alt: "", loading: "lazy" }) : el("span", { class: "sem-sans" }),
              el("span", {}, [el("small", { text: St.hm(x.date_prevue) + " · " + (St.FORMATS[x.format] || x.format) }), el("span", { text: x.titre })])]),
              St.modifierIdee ? el("button", { type: "button", class: "sem-modifier", "aria-label": "Modifier « " + (x.titre || "") + " »", title: "Modifier", onclick: function () { St.modifierIdee(x, rafraichir); } }, [St.icone("crayon")]) : null]);
          }))]);
        })),
        el("div", { class: "rangee" }, [
          idees ? el("button", { type: "button", class: "btn-plein", onclick: function () { garder(s); } }, [St.icone("valider"), "Tout garder"]) : null,
          creation && St.sansValidation && St.sansValidation(p.espace_id) ? el("button", { type: "button", class: "btn-plein", onclick: function () { pretes(s); } }, [St.icone("valider"), "Marquer prêtes (sans validation)"]) : null,
          el("a", { class: "btn-texte", href: "#calendrier?vue=semaine&jour=" + s.debut + "&client=" + e.id }, [St.icone("calendrier"), "Voir dans le calendrier"]),
          idees ? el("button", { type: "button", class: "btn-texte", text: "Refaire", onclick: function () { ecarter(p, s, true, i); } }) : null,
          idees ? el("button", { type: "button", class: "btn-texte danger", text: "Écarter", onclick: function () { ecarter(p, s, false); } }) : null])]);
    }
    return el("section", { class: "sem-carte" + (l.length ? " faite" : "") }, [tete, titre, l.length ? (s.idee ? el("p", { class: "aide", text: s.idee }) : null) : idee, corps]);
  }

  Sm.vue = function (p, supprimer) {
    var e = St.espace(p.espace_id) || {}, o = p.options || {}, ss = semaines(p), page = el("div", { class: "vue-labo pile", style: { "--c": e.couleur || "#A9553A" } });
    var titre = p.titre || "Campagne " + e.nom;
    page.appendChild(St.entete(e.nom + " · semaines programmées", titre, p.consigne && p.consigne !== titre ? "« " + p.consigne + " »" : null, [
      el("a", { class: "btn-texte", href: "#laboratoire" }, [St.icone("gauche"), "Laboratoire"]),
      el("button", { type: "button", class: "btn-texte", disabled: Sm.enCours(p), onclick: function () { modifierConsigne(p); } }, [St.icone("crayon"), "Modifier la consigne"]),
      el("button", { type: "button", class: "btn-texte danger", text: "Supprimer", onclick: function () { supprimer(p, "Supprimer ce plan ? Les étiquettes déjà créées restent dans le calendrier."); } })]));
    var faites = ss.filter(function (s) { return pubsDe(s).length; }).length;
    var tout = E.travail[p.id + ":tout"];
    page.appendChild(el("section", { class: "labo-compo sem-infos" }, [
      el("p", {}, [el("b", { text: ss.length > 1 ? ss.length + " semaines" : "Une semaine" }), " du " + lisible(o.du || (ss[0] || {}).debut || jourIso(new Date()), { day: "numeric", month: "long", year: "numeric" }) + " au " + lisible(o.au || (ss[0] ? fin(ss[0]) : jourIso(new Date())), { day: "numeric", month: "long", year: "numeric" }) + " · " + phraseRythme(rythme(p)) + "."]),
      o.site ? el("p", { class: "aide" }, ["Inspiration : ", el("a", { href: /^https?:/.test(o.site) ? o.site : "https://" + o.site, target: "_blank", rel: "noopener", text: o.site.replace(/^https?:\/\/(www\.)?/, "") })]) : null,
      ss.length > 1 ? el("p", { class: "aide", text: faites + " semaine" + (faites > 1 ? "s" : "") + " créée" + (faites > 1 ? "s" : "") + " sur " + ss.length + ". Corrigez les thèmes avant de créer une semaine : l'agent s'en sert tel quel." }) : null,
      ss.length > 1 ? el("div", { class: "rangee" }, [
        ss.length > 1 && faites < ss.length ? (tout ? el("button", { type: "button", class: "btn-texte", text: "Arrêter après cette semaine", onclick: function () { E.arret[p.id] = true; St.signaler("Arrêt après la semaine en cours"); } })
          : el("button", { type: "button", class: "btn-plein", onclick: function () { creerToutes(p); } }, [St.icone("etincelle"), "Créer toutes les semaines restantes"])) : null,
        ss.length > 1 ? el("button", { type: "button", class: "btn-texte", text: "Proposer d'autres thèmes", disabled: faites > 0 || !!E.travail[p.id], title: faites ? "Des semaines sont déjà créées" : "", onclick: function () { if (confirm("Remplacer tous les thèmes par de nouvelles propositions (environ 0,03 $) ?")) proposerThemes(p); } }) : null]) : null,
      budget()]));
    if (E.travail[p.id]) page.appendChild(el("section", { class: "labo-attente", role: "status" }, [el("span", { class: "labo-pouls" }), el("b", { text: E.travail[p.id] }), el("p", { class: "aide", text: "Comptez une trentaine de secondes. Vous pouvez rester ici." })]));
    else if (!ss.length) page.appendChild(el("section", { class: "labo-attente" }, [el("b", { text: "Pas encore de thèmes pour cette campagne." }),
      el("button", { type: "button", class: "btn-plein", onclick: function () { proposerThemes(p); } }, [St.icone("etincelle"), "Proposer un thème par semaine"])]));
    else page.appendChild(el("div", { class: "sem-liste" }, ss.map(function (s, i) { return carteSemaine(p, s, i); })));
    return page;
  };
  // Modifier la consigne de départ et recommencer : les idées pas encore gardées vont à la corbeille (au choix), les
  // semaines sans étiquette reçoivent de nouveaux thèmes (plan) ou la nouvelle consigne (une seule semaine) ; ce que
  // Lili a déjà gardé reste dans le calendrier.
  function modifierConsigne(p) {
    var ss = semaines(p), seule = ss.length === 1;
    var idees = []; ss.forEach(function (s) { pubsDe(s).forEach(function (x) { if (x.statut === "idee") idees.push(x); }); });
    var gardees = 0; ss.forEach(function (s) { gardees += pubsDe(s).filter(function (x) { return x.statut !== "idee"; }).length; });
    var champ = el("textarea", { rows: 7, class: "sem-consigne", "aria-label": "Consigne de la campagne" }); champ.value = p.consigne || "";
    var mic = St.laboratoire && St.laboratoire.micro ? St.laboratoire.micro(champ, function (v) { champ.value = v; }) : null;
    var effacer = el("input", { type: "checkbox", checked: true });
    St.fenetre({ titre: "Modifier la consigne", sous: seule ? "L'agent refait la semaine avec votre nouveau texte." : "L'agent propose de nouveaux thèmes à partir de votre nouveau texte.",
      corps: [el("div", {}, [el("p", { class: "labo-etiquette" }, ["Votre consigne", mic, boutonReformuler(champ, function () {}, { espace: p.espace_id, du: (p.options || {}).du, au: (p.options || {}).au })]), champ]),
        idees.length ? el("label", { class: "case" }, [effacer, " Mettre à la corbeille les " + idees.length + " idées déjà créées (pas encore gardées) et tout recommencer"]) : null,
        gardees ? el("p", { class: "aide", text: gardees + (gardees > 1 ? " étiquettes déjà gardées restent" : " étiquette déjà gardée reste") + " dans le calendrier, et leurs semaines aussi." }) : null],
      actions: [{ texte: "Annuler" }, { texte: "Enregistrer et recommencer", principal: true, action: function (fermer) {
        var t = champ.value.trim();
        if (!t) return St.signaler("Écrivez une consigne.", true);
        fermer();
        recommencer(p, t, idees.length && effacer.checked ? idees : []);
      } }] });
  }
  function recommencer(p, t, aJeter) {
    var ss = semaines(p), seule = ss.length === 1, quand = new Date().toISOString();
    p.consigne = t; if (seule) p.titre = t.split(/\n/)[0].slice(0, 80);
    E.travail[p.id] = "Je reprends avec votre nouvelle consigne…"; rafraichir();
    return Promise.all(aJeter.map(function (x) { return St.maj("publications", x.id, { corbeille_le: quand }); })).then(function () {
      ss.forEach(function (s) { s.publication_ids = (s.publication_ids || []).filter(function (id) { var x = St.publication(id); return x && !x.corbeille_le; }); });
      return St.maj("labo_projets", p.id, { consigne: p.consigne, titre: p.titre, recette: p.recette });
    }).then(function () {
      delete E.travail[p.id];
      if (seule) { var s = ss[0]; if (!pubsDe(s).length) { s.theme = t.slice(0, 300); s.idee = ""; return enregistrer(p).then(function () { return creerSemaine(p, 0); }); } St.signaler("Consigne enregistrée"); rafraichir(); return; }
      var libres = ss.filter(function (s) { return !pubsDe(s).length; });
      if (!libres.length) { St.signaler("Consigne enregistrée : toutes les semaines ont déjà des étiquettes gardées."); rafraichir(); return; }
      return proposerThemes(p, libres.length < ss.length ? ss.map(function (s) { return !pubsDe(s).length; }) : null);
    }).catch(function (x) { delete E.travail[p.id]; St.signaler("Consigne non enregistrée : " + x.message, true); rafraichir(); });
  }
  // Petit résumé pour la carte de « Vos créations »
  Sm.resume = function (p) { var ss = semaines(p), n = ss.filter(function (s) { return pubsDe(s).length; }).length; return ss.length > 1 ? n + " / " + ss.length + " semaines" : n ? "Semaine prête" : "Semaine"; };
  Sm.media = function (p) { var m = null; semaines(p).some(function (s) { return pubsDe(s).some(function (x) { m = St.mediasDe(x.id)[0] || null; return !!m; }); }); return m; };
  Sm.enCours = function (p) { return Object.keys(E.travail).some(function (k) { return k === p.id || k.indexOf(p.id + ":") === 0; }); };
})(window.Studio);

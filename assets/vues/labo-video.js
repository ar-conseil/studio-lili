/* Studio vidéo Reels (10/12/2026, demande d'Antonin) : #reels et #reels?projet=<id>. Lili seule.
   Un brief -> un storyboard écrit par Claude (ou à la main) -> une image de départ par plan (facultative, 0,03 $) ->
   un clip IA par plan (fal.ai) -> le montage aux couleurs de la cliente (Shotstack) -> MP4 rangé dans la médiathèque
   (dossier « Reels IA », Lili seule). Tout appel payant passe par la fonction « video », qui vérifie les plafonds
   (par Reel, par jour, par mois) et note le coût ; la page ne fait que lire les tables video_* et écrire le modèle de
   montage de la marque (video_modeles). Coût estimé affiché avant chaque lancement, coût réel après.
   Brouillon par défaut : modèle le moins cher, petite résolution, montage Shotstack « stage » (gratuit, filigrane).
   « Version finale » : MiniMax H3 en 768P (ou 2K en qualité haute), montage sans filigrane si SHOTSTACK_ENV = v1.
   Voir docs/studio-video.md.
   Mode simple (10/12/2026, demande d'Antonin : « je ne veux pas faire de montage moi-même ») : on écrit ce qu'on veut,
   « Créer le brouillon » fait tout (plans, clips, montage) ; on corrige en écrivant (seul ce qui change est refait) ;
   « Version finale » refait les clips en haute qualité ; « Ouvrir dans la table de montage » met le Reel dans la table
   du Laboratoire (textes, musique, coupes) pour finir à la main. Le réglage plan par plan reste dans « Réglages avancés ». */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V, X = St.X;
  var EN_COURS = ["image", "en-file", "en-cours", "rapatriement"];
  var ETATS = { "a-faire": "À générer", image: "Image en cours", "en-file": "En file d'attente", "en-cours": "En cours", rapatriement: "Rangement", fini: "Prêt", echec: "Échec", annule: "Annulé" };
  var ETATS_PROJET = { brief: "Brief", storyboard: "Storyboard", generation: "Génération en cours", "plans-prets": "Plans prêts", montage: "Montage en cours", livre: "Livré", erreur: "Erreur" };
  var ETATS_RENDU = { "en-file": "En file d'attente", "en-cours": "Montage en cours", rapatriement: "Rangement", fini: "Prêt", echec: "Échec" };
  var ANIMATIONS = { aucune: "Aucune", fadeIn: "Fondu", slideIn: "Glisse", typewriter: "Machine à écrire", ascend: "Monte", shift: "Décalé" };
  var R = { racine: null, cle: null, etat: null, catalogue: null, projets: null, plans: {}, rendus: {}, modeles: {}, urls: {}, minuteur: null, occupe: {}, form: null, demo: null, avance: {}, correction: {} };

  // ---------- Petits outils ----------
  function dollars(v) { v = +v || 0; return (v < 0.1 && v > 0 ? v.toFixed(3) : v.toFixed(2)).replace(".", ",") + " $"; }
  function arrondi(v) { return Math.round((+v || 0) * 10000) / 10000; }
  function appel(corps) {
    if (X.demo) return Promise.reject(new Error("En démonstration, rien n'est envoyé aux services de génération."));
    return St.appel("video", corps);
  }
  function erreur(e) { St.signaler((e && e.message) || "Erreur", true); }
  function espaceNom(id) { var e = St.espace(id); return e ? e.nom : "Cliente"; }
  function lien(id) { return "#reels" + (id ? "?projet=" + id : ""); }

  // Catalogue des modèles : rendu par la fonction (etat) ; en démonstration, lu dans le registre publié avec le site
  function chargerCatalogue() {
    if (R.catalogue) return Promise.resolve(R.catalogue);
    if (X.demo) return fetch("supabase/functions/_partage/video/registre.json").then(function (r) { return r.json(); }).then(function (j) {
      R.catalogue = { defauts: j.defauts, videos: j.videos, images: j.images };
      R.etat = { pret: { fal: false, shotstack: false, claude: false }, actif: true, plafonds: { reel: 5, jour: 10, mois: 20 }, depenses: { reel: 0, jour: 0, mois: 0 }, shotstack_final: "stage" };
      return R.catalogue;
    }).catch(function () { R.catalogue = { defauts: {}, videos: [], images: [] }; return R.catalogue; });
    return appel({ action: "etat" }).then(function (e) { R.etat = e; R.catalogue = e.catalogue; return R.catalogue; });
  }
  function modeleDe(id, mode) {
    var c = R.catalogue || { videos: [], defauts: {} };
    var m = c.videos.filter(function (x) { return x.id === id; })[0];
    return m || c.videos.filter(function (x) { return x.id === c.defauts[mode === "final" ? "final" : "brouillon"]; })[0] || c.videos[0] || null;
  }
  function qualite(p) { return p.mode === "final" ? ((p.brief || {}).qualite === "haute" ? "haute" : "final") : "brouillon"; }
  function dureePour(m, v) {
    v = +v > 0 ? +v : 5;
    if (!m) return v;
    if (m.duree.valeurs && m.duree.valeurs.length) return m.duree.valeurs.slice().sort(function (a, b) { return Math.abs(a - v) - Math.abs(b - v); })[0];
    var d = Math.min(m.duree.max || 10, Math.max(m.duree.min || 1, v));
    return m.duree.type === "decimal" ? Math.round(d * 10) / 10 : Math.round(d);
  }
  // Même calcul que _partage/video/couts.ts (le serveur refait le sien avant d'envoyer)
  function prixClip(p, pl) {
    var m = modeleDe(pl.modele, p.mode); if (!m) return 0;
    var res = m.resolutions ? (m.resolutions[qualite(p)] || m.resolutions.final) : null;
    var g = (res && m.prix[res]) || m.prix.tout || m.prix[Object.keys(m.prix)[0]];
    var son = (p.brief || {}).son !== false, avec = m.son === "toujours" || (m.son === "option" && son);
    return g ? arrondi((avec ? g.avec_son : g.sans_son) * dureePour(m, pl.duree)) : 0;
  }
  function prixImage() { var i = ((R.catalogue || {}).images || [])[0]; return i ? +i.prix_image || 0 : 0.03; }
  function dureesPermises(m) {
    if (!m) return [5];
    if (m.duree.valeurs && m.duree.valeurs.length) return m.duree.valeurs;
    var l = []; for (var d = Math.ceil(m.duree.min || 1); d <= Math.min(m.duree.max || 10, 15); d++) l.push(d); return l;
  }

  // ---------- Lecture des tables (Lili seule ; écriture par la fonction « video ») ----------
  function chargerProjets() {
    if (X.demo) { demo(); return Promise.resolve(); }
    return X.db.from("video_projets").select("*").order("modifie_le", { ascending: false }).limit(200).then(function (r) {
      if (r.error) throw r.error; R.projets = r.data || [];
    });
  }
  function chargerProjet(id) {
    if (X.demo) { demo(); return Promise.resolve(); }
    return Promise.all([
      X.db.from("video_projets").select("*").eq("id", id).maybeSingle(),
      X.db.from("video_plans").select("*").eq("projet_id", id).order("ordre"),
      X.db.from("video_rendus").select("*").eq("projet_id", id).order("cree_le", { ascending: false }).limit(20)
    ]).then(function (t) {
      var p = t[0].data;
      R.projets = (R.projets || []).filter(function (x) { return x.id !== id; }); if (p) R.projets.unshift(p);
      R.plans[id] = t[1].data || []; R.rendus[id] = t[2].data || [];
      if (p && !R.modeles[p.espace_id]) return X.db.from("video_modeles").select("*").eq("espace_id", p.espace_id).maybeSingle().then(function (r) { R.modeles[p.espace_id] = (r.data && r.data.modele) || {}; });
    });
  }
  function projet(id) { return (R.projets || []).filter(function (p) { return p.id === id; })[0] || null; }
  function enCours(id) {
    return (R.plans[id] || []).some(function (x) { return EN_COURS.indexOf(x.statut) >= 0; }) || (R.rendus[id] || []).some(function (x) { return ["en-file", "en-cours", "rapatriement"].indexOf(x.statut) >= 0; });
  }
  // Adresse d'un fichier de la médiathèque, même s'il vient d'arriver (pas encore dans S.medias)
  function url(mediaId) {
    if (!mediaId) return Promise.resolve(null);
    var m = St.media(mediaId), u = m && St.urlMedia(m, false);
    if (u) return Promise.resolve(u);
    if (R.urls[mediaId]) return Promise.resolve(R.urls[mediaId]);
    if (X.demo) return Promise.resolve(null);
    return X.db.from("medias").select("chemin").eq("id", mediaId).maybeSingle().then(function (r) {
      if (!r.data) return null;
      return X.db.storage.from("medias").createSignedUrl(r.data.chemin, 3600).then(function (s) { R.urls[mediaId] = s.data && s.data.signedUrl; setTimeout(function () { delete R.urls[mediaId]; }, 50 * 60000); return R.urls[mediaId]; });
    });
  }
  function media(mediaId, genre, classe) {
    var n = el(genre === "video" ? "video" : "img", genre === "video" ? { class: classe, controls: true, playsinline: true, preload: "metadata" } : { class: classe, alt: "", loading: "lazy" });
    url(mediaId).then(function (u) { if (u) n.src = u; });
    return n;
  }

  // ---------- Relève : tant qu'un plan ou un montage tourne, on regarde toutes les 5 s ----------
  function suivre(id) {
    clearTimeout(R.minuteur);
    if (!id || !enCours(id) || X.demo) return;
    R.minuteur = setTimeout(function () {
      if (S.route.nom !== "reels" || (S.route.query || {}).projet !== id) return;
      appel({ action: "relever", projet_id: id }).catch(function () {}).then(function () { return chargerProjet(id); })
        .then(function () { return appel({ action: "etat", projet_id: id }).then(function (e) { R.etat = e; }, function () {}); })
        .then(function () { peindre(); suivre(id); }).catch(function () { suivre(id); });
    }, 5000);
  }
  // Redessine la page sans couper une saisie en cours
  function peindre() {
    if (!R.racine) return;
    var a = document.activeElement;
    if (a && R.racine.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { a.addEventListener("blur", function () { setTimeout(peindre, 50); }, { once: true }); return; }
    var id = (S.route.query || {}).projet || "";
    var y = window.scrollY;
    R.racine.replaceChildren(id ? vueProjet(id) : accueil());
    window.scrollTo(0, y);
  }
  function occupe(cle, promesse) {
    R.occupe[cle] = true; peindre();
    return promesse.then(function (x) { delete R.occupe[cle]; return x; }, function (e) { delete R.occupe[cle]; peindre(); throw e; });
  }
  // Confirmation d'un lancement payant : coût calculé par le serveur, dépenses et plafonds
  function confirmer(p, quoi, ids, titre, lancer) {
    var corps = { action: "estimer", projet_id: p.id, quoi: quoi }; if (ids) corps.plan_ids = ids;
    appel(corps).then(function (e) {
      var d = e.depenses, pf = e.plafonds;
      St.fenetre({
        titre: titre,
        sous: e.cout > 0 ? "Coût estimé : " + dollars(e.cout) + "." : "Gratuit (montage d'essai avec filigrane).",
        corps: [
          el("p", { class: "rv-note", text: "Déjà dépensé : " + dollars(d.reel) + " pour ce Reel (plafond " + dollars(pf.reel) + "), " + dollars(d.jour) + " aujourd'hui (plafond " + dollars(pf.jour) + "), " + dollars(d.mois) + " ce mois-ci (plafond " + dollars(pf.mois) + ")." }),
          e.bloque ? el("p", { class: "rv-alerte", text: e.bloque }) : null,
          el("p", { class: "rv-note", text: "Un essai qui échoue chez le fournisseur peut être facturé quand même : il reste compté." })
        ],
        actions: e.bloque ? [{ texte: "Fermer" }] : [{ texte: "Annuler" }, { texte: e.cout > 0 ? "Lancer (" + dollars(e.cout) + ")" : "Lancer", principal: true, action: function (f) { f(); lancer(); } }]
      });
    }).catch(erreur);
  }

  // ======================================================================
  // Accueil : nouveau Reel et liste
  // ======================================================================
  function champ(libelle, n, aide) { return el("label", { class: "rv-champ" }, [el("span", { class: "rv-libelle", text: libelle }), n, aide ? el("small", { text: aide }) : null]); }
  function choix(options, valeur, onchange) {
    return el("select", { onchange: onchange }, Object.keys(options).map(function (k) { return el("option", { value: k, selected: String(k) === String(valeur), text: options[k] }); }));
  }
  function etatServices() {
    var e = R.etat; if (!e) return null;
    var manque = [];
    if (!e.pret.fal) manque.push("fal.ai (génération des clips)");
    if (!e.pret.shotstack) manque.push("Shotstack (montage)");
    if (!e.pret.claude) manque.push("Claude (storyboard)");
    return el("div", { class: "rv-services" }, [
      el("p", { text: "Dépensé : " + dollars(e.depenses.jour) + " aujourd'hui sur " + dollars(e.plafonds.jour) + ", " + dollars(e.depenses.mois) + " ce mois-ci sur " + dollars(e.plafonds.mois) + " (plafond par Reel : " + dollars(e.plafonds.reel) + ")." }),
      manque.length ? el("p", { class: "rv-alerte", text: (X.demo ? "Démonstration : " : "Pas encore relié : ") + manque.join(", ") + "." }) : null,
      e.actif === false ? el("p", { class: "rv-alerte", text: "Les Reels IA sont éteints (Réglages › Agents)." }) : null
    ]);
  }
  function accueil() {
    var f = R.form || (R.form = { espace: "", sujet: "", duree: 15, nb_plans: 3, son: true, ton: "", cta: "", details: "" });
    var espaces = St.espacesActifs();
    if (!f.espace && espaces[0]) f.espace = espaces[0].id;
    var page = el("div", { class: "vue-reels pile" });
    page.appendChild(St.entete("Laboratoire", "Reels IA", "Écrivez ce que vous voulez : le studio écrit les plans, l'IA les tourne et le Reel se monte tout seul aux couleurs de la cliente. Vous corrigez ensuite en écrivant, puis vous passez en version finale. Rien n'est publié.",
      [aide(), boutonBudget()]));
    if (St.laboActif() && St.laboOnglets) page.appendChild(St.laboOnglets("reels"));
    if (St.reelsAide) St.reelsAide.premiereFois();
    page.appendChild(etatServices() || el("p", { class: "rv-note", text: "Lecture des réglages…" }));
    var maj = function (k) { return function (ev) { var t = ev.target; f[k] = t.type === "checkbox" ? t.checked : t.value; }; };
    var cout = function () { return arrondi(prixImage() * f.nb_plans); };
    var coutFinal = function () { return arrondi(prixClip({ mode: "final", brief: { son: f.son } }, { duree: +f.duree / Math.max(1, +f.nb_plans) }) * f.nb_plans); };
    var estim = el("p", { class: "rv-note" });
    var bouton = el("button", { class: "btn-plein", type: "submit" });
    var recal = function () {
      var c = cout();
      estim.textContent = "Brouillon : environ " + dollars(c) + " (une image par plan, animée d'un léger mouvement, avec les textes et la musique ; montage d'essai gratuit avec filigrane). Version finale, quand le brouillon vous plaît : environ " + dollars(coutFinal()) + " (chaque image devient une vraie vidéo).";
      bouton.disabled = !!R.occupe.creer;
      bouton.textContent = R.occupe.creer ? "Le studio écrit les plans et lance les clips…" : "Créer le brouillon (environ " + dollars(c) + ")";
    };
    var avec = function (k) { return function (ev) { maj(k)(ev); recal(); }; };
    var sujet = el("textarea", { rows: 5, required: true, "data-aide": "ecrire", placeholder: "Ex. : un Reel de Noël pour le centre commercial : des familles qui se promènent sous les illuminations, des enfants émerveillés devant les vitrines, ambiance chaleureuse, et à la fin « Rendez-vous samedi dès 10 h ».", oninput: maj("sujet") }, [f.sujet]);
    var dicter = St.laboratoire && St.laboratoire.micro ? St.laboratoire.micro(sujet, function (v) { f.sujet = v; }) : null;
    // « Transformer mon prompt » (10/12/2026, demande d'Antonin) : l'IA en fait une consigne de réalisateur (Sonnet, environ 1 centime)
    var pro = St.laboReformuler ? St.laboReformuler(sujet, function (v) { f.sujet = v; }, function () { return { espace: f.espace, duree: +f.duree, plans: +f.nb_plans }; }, { genre: "reel", libelle: "Transformer mon prompt" }) : null;
    recal();
    page.appendChild(St.bloc("Nouveau Reel", null, el("form", { class: "rv-form", onsubmit: function (ev) { ev.preventDefault(); creerBrouillon(); } }, [
      champ("Cliente", choix(espaces.reduce(function (o, e) { o[e.id] = e.nom; return o; }, {}), f.espace, maj("espace"))),
      el("label", { class: "rv-champ" }, [el("span", { class: "rv-libelle", text: "Ce que vous voulez" }), sujet, dicter || pro ? el("div", { class: "rv-actions" }, [dicter, pro]) : null]),
      el("div", { class: "rv-ligne" }, [
        champ("Durée", choix({ 10: "10 s", 15: "15 s", 20: "20 s", 30: "30 s", 45: "45 s", 60: "60 s" }, f.duree, function (ev) { maj("duree")(ev); f.nb_plans = Math.max(2, Math.min(8, Math.round(+f.duree / 5))); var np = ev.target.closest("form").querySelector("[data-plans]"); if (np) np.value = String(f.nb_plans); recal(); })),
        champ("Nombre de plans", (function () { var c = choix({ 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7", 8: "8" }, f.nb_plans, avec("nb_plans")); c.setAttribute("data-plans", ""); return c; })()),
        el("label", { class: "rv-case" }, [el("input", { type: "checkbox", checked: f.son, onchange: avec("son") }), " Son d'ambiance des clips"])
      ]),
      el("details", { class: "rv-plus" }, [el("summary", { text: "Précisions (facultatif)" }),
        el("div", { class: "pile" }, [
          champ("Ton", el("input", { type: "text", value: f.ton, placeholder: "chaleureux, dynamique…", oninput: maj("ton") })),
          champ("Phrase de fin (carton final)", el("input", { type: "text", value: f.cta, placeholder: "Ex. : Rendez-vous samedi dès 10 h", oninput: maj("cta") })),
          champ("Autres précisions", el("textarea", { rows: 2, placeholder: "Lieu, produits, couleurs, ce qu'il faut éviter…", oninput: maj("details") }, [f.details]))
        ])
      ]),
      estim,
      el("div", { class: "rv-actions" }, [bouton])
    ])));
    page.appendChild(blocPrix());
    var liste = (R.projets || []).filter(function (p) { return St.espace(p.espace_id); });
    page.appendChild(St.bloc("Mes Reels", liste.length, liste.length ? el("div", { class: "rv-liste" }, liste.map(function (p) {
      return el("a", { class: "rv-carte", href: lien(p.id) }, [
        el("strong", { text: p.titre || (p.brief || {}).sujet || "Reel sans titre" }),
        el("span", { text: espaceNom(p.espace_id) + " · " + (p.mode === "final" ? "Version finale" : "Brouillon") }),
        el("span", { class: "rv-pastille rv-" + p.statut, text: ETATS_PROJET[p.statut] || p.statut }),
        el("span", { class: "rv-cout", text: "Dépensé : " + dollars(p.cout_total) })
      ]);
    })) : St.vide("Aucun Reel pour l'instant.")));
    return page;
  }
  // « Combien ça coûte ? » (10/12/2026, demande d'Antonin : avertir du prix dans le studio)
  function blocPrix() {
    var img = prixImage(), parSeconde = (prixClip({ mode: "final", brief: { son: true } }, { duree: 5 }) / 5) || 0.06;
    var ligne = function (a, b) { return el("tr", {}, [el("td", { text: a }), el("td", { class: "rv-cout", text: b })]); };
    return el("details", { class: "rv-prix", open: !localStorage.getItem("studio-reels-prix-vu"), ontoggle: function (ev) { if (!ev.currentTarget.open) try { localStorage.setItem("studio-reels-prix-vu", "1"); } catch (e) { /* stockage refusé */ } } }, [
      el("summary", { text: "Combien ça coûte ? À lire avant de vous lancer" }),
      el("div", { class: "pile" }, [
        el("p", { text: "La vidéo faite par l'IA se paie à la seconde : c'est ce qu'il y a de plus cher dans le studio (une légende ou une retouche photo coûtent quelques centimes). Tous les prix sont des estimations, affichés avant chaque lancement." }),
        el("table", { class: "rv-tarifs" }, [el("tbody", {}, [
          ligne("Brouillon (une image fixe animée par plan)", "environ " + dollars(img * 5) + " pour 5 plans"),
          ligne("Correction d'un texte, de la musique ou de la fin", "quelques centimes"),
          ligne("Correction qui change une image du brouillon", dollars(img) + " l'image"),
          ligne("Version finale (vraies vidéos en haute qualité)", dollars(parSeconde) + " par seconde, environ " + dollars(parSeconde * 30) + " pour 30 s"),
          ligne("Un plan refait en version finale", "environ " + dollars(parSeconde * 5) + " (5 s)"),
          ligne("Montage d'essai (avec filigrane)", "gratuit"),
          el("tr", { class: "rv-total" }, [el("td", { text: "Un Reel de 30 s, du brouillon à la version finale" }), el("td", { class: "rv-cout", text: "environ " + dollars(img * 5 + parSeconde * 30) })])
        ])]),
        el("p", { class: "rv-note", text: "Pour dépenser moins : validez tout au stade du brouillon (les corrections y coûtent presque rien), ne passez en version finale qu'une fois. Les vidéos filmées par Lili ou la cliente, montées dans le Laboratoire, ne coûtent presque rien : gardez l'IA pour les plans impossibles à filmer." }),
        el("p", { class: "rv-note", text: "Garde-fous : " + dollars((R.etat || {}).plafonds ? R.etat.plafonds.reel : 5) + " au plus par Reel, " + dollars((R.etat || {}).plafonds ? R.etat.plafonds.jour : 10) + " par jour, et le budget du mois en haut à droite (" + ((R.etat || {}).plafonds ? R.etat.plafonds.mois : 20) + " $). Au-delà, plus rien ne part. Un essai qui échoue chez le fournisseur peut être facturé quand même." })
      ])
    ]);
  }
  function creerBrouillon() {
    var f = R.form;
    if (!String(f.sujet || "").trim()) { St.signaler("Écrivez ce que vous voulez dans ce Reel.", true); return; }
    if (X.demo) { St.signaler("En démonstration, rien n'est créé ni envoyé.", true); return; }
    var brief = { sujet: f.sujet, ton: f.ton, duree: +f.duree, nb_plans: +f.nb_plans, son: !!f.son, cta: f.cta, details: f.details };
    occupe("creer", appel({ action: "brouillon", espace_id: f.espace, brief: brief })).then(function (r) {
      if (r.erreurs && r.erreurs.length) St.signaler(r.erreurs[0], true);
      else St.signaler("C'est parti : " + (r.lances || 0) + " images en fabrication (" + dollars(r.cout) + "). Le brouillon se monte tout seul, comptez une à deux minutes.");
      R.form = null; R.projets = null; location.hash = lien(r.projet.id);
    }).catch(erreur);
  }

  // ======================================================================
  // Un Reel : storyboard, plans, montage
  // ======================================================================
  function vueProjet(id) {
    var p = projet(id);
    if (!p) return el("div", { class: "vue-reels pile" }, [St.entete("Reels IA", "Reel introuvable", "Ce Reel n'existe plus."), el("a", { class: "btn-texte", href: "#reels", text: "Revenir aux Reels" })]);
    var plans = R.plans[id] || [], rendus = R.rendus[id] || [], b = p.brief || {};
    var page = el("div", { class: "vue-reels pile" });
    page.appendChild(St.entete(espaceNom(p.espace_id), p.titre || "Reel sans titre", b.sujet || "", [
      aide(),
      boutonBudget(),
      el("a", { class: "btn-texte", href: "#reels", text: "Tous les Reels" }),
      el("button", { class: "btn-texte danger", type: "button", onclick: function () { supprimerProjet(p); }, text: "Supprimer" })
    ]));
    page.appendChild(vueSimple(p, plans, rendus));
    var avance = el("div", { class: "pile" });
    page.appendChild(el("details", { class: "rv-avance", open: !!R.avance[id], ontoggle: function (ev) { R.avance[id] = ev.currentTarget.open; } }, [el("summary", { text: "Réglages avancés : les plans un par un, le montage" }), avance]));
    var racine = page; page = avance;
    // Bandeau : version, coût, erreurs
    page.appendChild(el("div", { class: "rv-bandeau" }, [
      el("div", { class: "rv-segments", role: "group", "aria-label": "Version" }, [["brouillon", "Brouillon"], ["final", "Version finale"]].map(function (m) {
        return el("button", { type: "button", class: p.mode === m[0] ? "actif" : "", "aria-pressed": p.mode === m[0] ? "true" : "false", text: m[1], onclick: function () { changerMode(p, m[0]); } });
      })),
      p.mode === "final" ? choix({ standard: "768p", haute: "2K" }, b.qualite === "haute" ? "haute" : "standard", function (ev) { modifier(p, { brief: { qualite: ev.target.value } }); }) : null,
      el("span", { class: "rv-cout", text: "Dépensé pour ce Reel : " + dollars(p.cout_total) }),
      el("span", { class: "rv-pastille rv-" + p.statut, text: ETATS_PROJET[p.statut] || p.statut })
    ]));
    if (p.mode !== "final") page.appendChild(el("p", { class: "rv-note", text: "Brouillon : petite résolution et modèle économique pour vérifier les idées. Quand les plans vous plaisent, passez en version finale et relancez-les." }));
    if (p.erreur) page.appendChild(el("p", { class: "rv-alerte", text: p.erreur }));

    // Plans
    var aFaire = plans.filter(function (x) { return x.statut !== "fini" && EN_COURS.indexOf(x.statut) < 0; });
    var total = aFaire.reduce(function (s, x) { return s + prixClip(p, x); }, 0);
    var sansImage = plans.filter(function (x) { return !x.image_media_id && EN_COURS.indexOf(x.statut) < 0; });
    var duree = plans.reduce(function (s, x) { return s + dureePour(modeleDe(x.modele, p.mode), x.duree); }, 0);
    page.appendChild(St.bloc("Les plans", plans.length, el("div", { class: "pile" }, [
      el("p", { class: "rv-note", text: plans.length ? "Durée totale : " + Math.round(duree) + " s, plus le carton final. Modifiez les textes : ils sont gardés en quittant le champ. Conseil : générez d'abord les images de départ (" + dollars(prixImage()) + " l'image), puis animez seulement celles qui vous plaisent." : "Pas encore de plan." }),
      el("div", { class: "rv-actions" }, [
        el("button", { class: "btn-texte", type: "button", disabled: !!R.occupe.storyboard, onclick: function () { reecrire(p); }, text: R.occupe.storyboard ? "Claude écrit…" : plans.length ? "Réécrire les plans avec Claude" : "Écrire les plans avec Claude" }),
        el("button", { class: "btn-texte", type: "button", onclick: function () { modifier(p, { plans: [{ prompt: "", duree: 5 }] }); }, text: "Ajouter un plan" }),
        sansImage.length ? el("button", { class: "btn-texte", type: "button", onclick: function () { confirmer(p, "images", null, "Générer " + sansImage.length + " image(s) de départ", function () { lancer(p, "image", null); }); }, text: "Générer les images de départ (" + dollars(prixImage() * sansImage.length) + ")" }) : null,
        aFaire.length ? el("button", { class: "btn-plein", type: "button", onclick: function () { confirmer(p, "clips", null, "Générer " + aFaire.length + " plan(s)", function () { lancer(p, "lancer", null); }); }, text: "Générer les " + aFaire.length + " plan(s) (" + dollars(total) + ")" }) : null
      ]),
      el("div", { class: "rv-plans" }, plans.map(function (pl) { return cartePlan(p, pl); }))
    ])));

    // Montage
    var prets = plans.filter(function (x) { return (x.statut === "fini" && x.media_id) || x.image_media_id; }).map(function (x) { return Object.assign({}, x, { media_id: x.statut === "fini" && x.media_id ? x.media_id : x.image_media_id }); });
    page.appendChild(St.bloc("Le montage", null, el("div", { class: "pile" }, [
      el("p", { class: "rv-note", text: prets.length ? prets.length + " plan(s) prêt(s) sur " + plans.length + ". Le montage ajoute les sous-titres, le logo, la musique choisie plus haut et le carton final aux couleurs de la cliente." : "Le montage se fait quand au moins un plan est prêt." }),
      el("div", { class: "rv-actions" }, [
        el("button", { class: "btn-texte", type: "button", onclick: function () { editerModele(p); }, text: "Couleurs, logo et carton final" }),
        el("button", { class: "btn-plein", type: "button", disabled: !prets.length || !!R.occupe.monter, onclick: function () {
          confirmer(p, "montage", null, "Monter le Reel", function () { monter(p); });
        }, text: R.occupe.monter ? "Envoi…" : "Monter le Reel" + (p.mode !== "final" ? " (essai gratuit, filigrane)" : "") })
      ]),
      rendus.length ? el("div", { class: "rv-rendus" }, rendus.map(function (r) { return carteRendu(p, r); })) : null
    ])));
    suivre(id);
    return racine;
  }

  // Jauges de dépense pendant la création (10/12/2026, demande d'Antonin) : ce Reel sur son plafond, puis le mois
  function jauge(libelle, v, max, detail) {
    var part = max > 0 ? Math.min(1, v / max) : 1;
    return el("div", { class: "rv-jauge" + (part >= 1 ? " plein" : part >= 0.8 ? " haut" : "") }, [
      el("div", { class: "rv-jauge-tete" }, [el("span", { text: libelle }), el("b", { text: dollars(v) + " / " + dollars(max) })]),
      el("div", { class: "rv-jauge-barre", role: "progressbar", "aria-label": libelle, "aria-valuemin": "0", "aria-valuemax": String(max), "aria-valuenow": String(arrondi(v)) }, [el("span", { style: "width:" + Math.round(part * 100) + "%" })]),
      detail ? el("small", { text: detail }) : null
    ]);
  }
  function jauges(p, enCoursIci) {
    var e = R.etat || {}, pf = e.plafonds || { reel: 5, mois: 20 }, d = e.depenses || {};
    var reel = +p.cout_total || 0, reste = Math.max(0, pf.reel - reel);
    var fq = function (q) { return (R.plans[p.id] || []).reduce(function (t, x) { return t + prixClip({ mode: "final", brief: Object.assign({}, p.brief || {}, { qualite: q }) }, x); }, 0); };
    var final = p.mode !== "final" ? fq("haute") : 0, finalStd = p.mode !== "final" ? fq("standard") : 0;
    return el("div", { class: "rv-jauges", "data-aide": "jauges" }, [
      jauge("Ce Reel", reel, pf.reel, (enCoursIci ? "Mise à jour en direct pendant la fabrication. " : "") + "Reste " + dollars(reste) + " sur ce Reel" + (final ? " ; la version finale coûterait environ " + dollars(final) + " en 2K ou " + dollars(finalStd) + " en 768p" + (final > reste + 1e-9 ? (finalStd > reste + 1e-9 ? " : relevez le plafond par Reel avant" : " : le 2K dépasse le plafond par Reel") : "") : "") + "."),
      jauge("Ce mois-ci (tous les Reels)", +d.mois || 0, pf.mois, null)
    ]);
  }

  // ---------- Budget Reels du mois (10/12/2026, demande d'Antonin : « 20 $ max », en haut à droite) ----------
  var MONTANTS = [10, 15, 20, 25, 30, 40, 50];
  function reglageAgents() { var r = (S.reglages || []).filter(function (x) { return x.cle === "agents"; })[0]; return (r && r.valeur) || {}; }
  // Bouton « Aide » : fenêtre des étapes animées (reels-aide.js)
  function aide() { return St.reelsAide ? St.reelsAide.bouton() : null; }
  function boutonBudget() {
    var e = R.etat, pf = e ? e.plafonds.mois : 20, d = e ? e.depenses.mois : null, part = d == null ? 0 : pf > 0 ? Math.min(1, d / pf) : 1;
    return el("button", { type: "button", class: "rv-budget" + (part >= 1 ? " plein" : part >= 0.8 ? " haut" : ""), title: "Budget des Reels pour le mois : un clic pour le changer", "aria-haspopup": "dialog",
      onclick: function (ev) { ouvrirBudget(ev.currentTarget); } }, [el("span", { class: "rv-budget-libelle", text: "Budget Reels" }), el("b", { text: (d == null ? "…" : dollars(d).replace(" $", "")) + " / " + pf + " $" }),
      el("span", { class: "rv-budget-jauge", "aria-hidden": "true" }, [el("span", { style: "width:" + Math.round(part * 100) + "%" })])]);
  }
  function fermerBudget() { var m = document.getElementById("menu-reels"); if (m) m.remove(); document.removeEventListener("click", fermerDehors, true); }
  function fermerDehors(ev) { var m = document.getElementById("menu-reels"); if (m && !m.contains(ev.target) && !ev.target.closest(".rv-budget")) fermerBudget(); }
  function ouvrirBudget(b) {
    if (document.getElementById("menu-reels")) { fermerBudget(); return; }
    var e = R.etat, pf = e ? e.plafonds.mois : 20;
    var champ = el("input", { type: "number", min: "0", max: "1000", step: "1", value: String(pf), "aria-label": "Autre montant en dollars", class: "budget-champ" });
    var m = el("div", { class: "menu-ia", id: "menu-reels", role: "dialog", "aria-label": "Budget Reels du mois" }, [
      el("b", { class: "menu-ia-titre", text: "Budget Reels du mois" }),
      el("p", { class: "menu-ia-phrase", text: e ? dollars(e.depenses.mois) + " dépensés sur " + pf + " $. Au-delà, plus rien ne part jusqu'au 1er du mois. Compte à part du budget IA de Claude." : "Lecture…" }),
      el("div", { class: "menu-ia-montants" }, MONTANTS.map(function (v) {
        return el("button", { type: "button", class: "menu-ia-montant" + (v === pf ? " actif" : ""), "aria-pressed": v === pf ? "true" : "false", text: v + " $", onclick: function () { fermerBudget(); reglerBudget(v); } });
      })),
      el("form", { class: "menu-ia-autre", onsubmit: function (ev) { ev.preventDefault(); fermerBudget(); reglerBudget(champ.value); } }, [el("span", { text: "Autre :" }), champ, el("span", { text: "$" }), el("button", { type: "submit", class: "btn-texte petit", text: "OK" })])
    ]);
    document.body.appendChild(m);
    var r = b.getBoundingClientRect();
    m.style.top = Math.round(r.bottom + 6) + "px";
    m.style.left = Math.max(8, Math.round(Math.min(window.innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth))) + "px";
    setTimeout(function () { document.addEventListener("click", fermerDehors, true); }, 0);
    window.addEventListener("hashchange", fermerBudget, { once: true });
  }
  function reglerBudget(v) {
    v = Math.max(0, Math.min(1000, Math.round(+v || 0)));
    if (X.demo) { if (R.etat) R.etat.plafonds.mois = v; St.signaler("Démonstration : budget Reels " + v + " $ (rien n'est enregistré)."); peindre(); return; }
    var a = Object.assign({}, reglageAgents()); a.video = Object.assign({}, a.video || {}, { plafond_mois: v });
    St.enregistrer("reglages", { cle: "agents", valeur: a, modifie_le: new Date().toISOString() })
      .then(function () { if (R.etat) R.etat.plafonds.mois = v; St.signaler("Budget Reels du mois : " + v + " $"); peindre(); }).catch(erreur);
  }

  // ---------- Le mode simple : où en est le Reel, le résultat, la correction écrite, la version finale ----------
  function vueSimple(p, plans, rendus) {
    var b = p.brief || {}, id = p.id;
    var dernier = rendus.filter(function (r) { return r.statut === "fini" && r.media_id; })[0] || null;
    var rendEnCours = rendus.filter(function (r) { return ["en-file", "en-cours", "rapatriement"].indexOf(r.statut) >= 0; })[0] || null;
    var esquisse = p.mode !== "final" && b.esquisse === true;
    var faits = plans.filter(function (x) { return esquisse ? !!x.image_media_id : x.statut === "fini"; }).length, tournent = plans.filter(function (x) { return EN_COURS.indexOf(x.statut) >= 0; }).length;
    var bloc = el("div", { class: "rv-simple" });
    // Où en est-on ?
    var etape = tournent ? (esquisse ? "Fabrication des images : " + faits + " sur " + plans.length + " prêtes. Le brouillon se montera tout seul à la fin (une à deux minutes)." : "Fabrication des vidéos : " + faits + " sur " + plans.length + " prêtes. Le Reel se montera tout seul à la fin (en général 3 à 6 minutes).")
      : rendEnCours || p.statut === "montage" ? "Montage en cours : le Reel arrive en une à deux minutes."
      : p.statut === "livre" ? (p.mode === "final" ? "Version finale prête." : esquisse ? "Brouillon prêt : des images fixes pour juger l'histoire, les textes et la musique. Corrigez en écrivant, puis passez en version finale pour en faire de vraies vidéos." : "Brouillon prêt. Corrigez en écrivant, ou passez en version finale.")
      : !plans.length ? "Pas encore de plans." : "";
    var gauche = el("div", { class: "rv-ecran", "data-aide": "brouillon" }, [
      dernier ? media(dernier.media_id, "video", "rv-final") : el("div", { class: "rv-attente" }, [el("span", { class: tournent || rendEnCours ? "rv-roue" : "" }), el("p", { text: tournent || rendEnCours ? "Votre Reel se prépare…" : "Le Reel apparaîtra ici." })]),
      dernier ? el("p", { class: "rv-note", text: (dernier.environnement === "v1" ? "Montage final" : "Montage d'essai (filigrane)") + (St.ilya ? ", " + St.ilya(dernier.cree_le) : "") + "." }) : null
    ]);
    var droite = el("div", { class: "rv-pilote pile" });
    droite.appendChild(el("div", { class: "rv-bandeau" }, [
      el("span", { class: "rv-pastille rv-" + p.statut, text: ETATS_PROJET[p.statut] || p.statut }),
      el("span", { text: p.mode === "final" ? "Version finale" : "Brouillon" })
    ]));
    droite.appendChild(jauges(p, tournent || rendEnCours));
    if (etape) droite.appendChild(el("p", { class: "rv-etape", text: etape }));
    // Erreur : un bouton « Réessayer » sur place (10/12/2026, retour d'Antonin : il fallait ouvrir les réglages avancés).
    // Brouillon : refait les images manquantes ; finale : relance les plans en échec ; sinon remonte le Reel.
    if (p.erreur) {
      var manquent = plans.filter(function (x) { return EN_COURS.indexOf(x.statut) < 0 && (esquisse ? !x.image_media_id : x.statut !== "fini"); });
      var prixR = manquent.reduce(function (t, x) { return t + (esquisse ? prixImage() : prixClip(p, x)); }, 0);
      droite.appendChild(el("div", { class: "rv-erreur" }, [
        el("p", { class: "rv-alerte", text: p.erreur }),
        tournent || rendEnCours || p.statut === "montage" ? null : el("button", { class: "btn-plein", type: "button", onclick: function (ev) {
          ev.currentTarget.disabled = true;
          if (manquent.length) lancer(p, esquisse ? "image" : "lancer", manquent.map(function (x) { return x.id; })); else monter(p);
        }, text: manquent.length ? "Réessayer (" + manquent.length + (esquisse ? " image" : " plan") + (manquent.length > 1 ? "s" : "") + ", environ " + dollars(prixR) + ")" : "Réessayer le montage" })
      ]));
    }
    // La correction écrite
    var occupeIci = tournent || rendEnCours || p.statut === "montage" || R.occupe.corriger;
    var zone = el("textarea", { rows: 3, "data-aide": "corriger", placeholder: "Ex. : le texte de la fin doit dire « Ouvert dimanche ». Mets une musique plus douce. Refais le 2e plan avec des enfants qui rient.", oninput: function (ev) { R.correction[id] = ev.target.value; } }, [R.correction[id] || ""]);
    var dicter = St.laboratoire && St.laboratoire.micro ? St.laboratoire.micro(zone, function (v) { R.correction[id] = v; }) : null;
    droite.appendChild(el("form", { class: "rv-corriger pile", onsubmit: function (ev) { ev.preventDefault(); corriger(p, zone.value); } }, [
      el("span", { class: "rv-libelle", text: "Corriger en écrivant" }),
      zone,
      el("p", { class: "rv-note", text: "Seul ce qui change est refait : un texte ou une musique coûtent quelques centimes, " + (esquisse ? "une image refaite " + dollars(prixImage()) : "un plan refait environ " + dollars(prixClip(p, { duree: 5 }))) + "." }),
      el("div", { class: "rv-actions" }, [
        el("button", { class: "btn-plein", type: "submit", disabled: !!occupeIci, text: R.occupe.corriger ? "Le studio applique la correction…" : "Corriger" }),
        dicter
      ])
    ]));
    // Musique
    var mus = choixMusiqueSimple(p, !!occupeIci); if (mus) mus.setAttribute("data-aide", "musique"); droite.appendChild(mus);
    // Version finale, table de montage, téléchargement
    var actions = [];
    // Deux boutons (10/12/2026, choix d'Antonin) : Standard 768p ou Haute qualité 2K, prix de chacun sur le bouton
    var prixQ = function (q) { return plans.reduce(function (t, x) { return t + prixClip({ mode: "final", brief: Object.assign({}, b, { qualite: q }) }, x); }, 0); };
    if (p.mode !== "final") {
      actions.push(el("button", { class: "btn-plein", type: "button", "data-aide": "finale", disabled: !!occupeIci || !plans.length, onclick: function () { finaliser(p, "haute"); }, text: "Version finale 2K (environ " + dollars(prixQ("haute")) + ")" }));
      actions.push(el("button", { class: "btn-texte rv-standard", type: "button", disabled: !!occupeIci || !plans.length, onclick: function () { finaliser(p, "standard"); }, text: "Standard 768p (environ " + dollars(prixQ("standard")) + ")" }));
    }
    actions.push(el("button", { class: "btn-texte", type: "button", "data-aide": "table", disabled: !faits || !!tournent, onclick: function () { versTable(p, plans); }, text: "Ouvrir dans la table de montage" }));
    if (dernier) actions.push(el("button", { class: "btn-texte", type: "button", onclick: function () { telechargerRendu(p, dernier); }, text: "Télécharger le MP4" }));
    droite.appendChild(el("div", { class: "rv-actions" }, actions));
    // Ce qui a été demandé
    var hist = (b.corrections || []).slice().reverse();
    if (hist.length) droite.appendChild(el("details", { class: "rv-plus" }, [el("summary", { text: "Vos corrections (" + hist.length + ")" }), el("ul", { class: "rv-historique" }, hist.map(function (c) {
      return el("li", {}, [el("q", { text: c.texte }), c.reponse ? el("p", { class: "rv-note", text: c.reponse }) : null]);
    }))]));
    bloc.appendChild(gauche); bloc.appendChild(droite);
    return bloc;
  }
  function telechargerRendu(p, r) { url(r.media_id).then(function (u) { if (!u) return; var a = el("a", { href: u, download: (p.titre || "reel") + ".mp4", target: "_blank", rel: "noopener" }); document.body.appendChild(a); a.click(); a.remove(); }); }
  // Musiques : morceaux libres de droits du studio et sons déposés par Lili (dossier « Musiques »)
  function listeMusiques() {
    var o = { aucune: "Sans musique (son des clips)" }, Mu = St.laboMusique;
    ((Mu && Mu.liste) || []).filter(function (x) { return x.vrai; }).forEach(function (x) { o[x.id] = x.nom; });
    (S.medias || []).filter(function (m) { return /^audio\//.test(m.mime || "") && m.dossier === "Musiques" && !m.corbeille_le; }).forEach(function (m) { o["media:" + m.id] = (m.nom_fichier || "Son").replace(/\.[a-z0-9]+$/i, "") + " (vos sons)"; });
    return o;
  }
  function choixMusiqueSimple(p, bloque) {
    var v = (p.brief || {}).musique || "aucune", o = listeMusiques();
    if (!o[v]) o[v] = "Musique choisie";
    var sel = choix(o, v, function (ev) {
      var nv = ev.target.value;
      if (X.demo) { St.signaler("En démonstration, rien n'est enregistré.", true); return; }
      appel({ action: "modifier", projet_id: p.id, brief: { musique: nv } })
        .then(function () { return (R.plans[p.id] || []).some(function (x) { return x.statut === "fini"; }) ? appel({ action: "monter", projet_id: p.id, musique: nv }) : null; })
        .then(function (r) { if (r) St.signaler("Musique changée : le Reel se remonte (" + (r.cout > 0 ? dollars(r.cout) : "gratuit") + ")."); return recharger(p.id); })
        .catch(function (e) { erreur(e); recharger(p.id); });
    });
    sel.disabled = bloque;
    var ecouter = St.laboMusique && /^[a-z0-9-]+$/.test(v) && v !== "aucune" ? el("button", { class: "btn-texte", type: "button", onclick: function () { St.laboMusique.enEcoute() === v ? St.laboMusique.taire() : St.laboMusique.ecouter(v); }, text: "Écouter" }) : null;
    return el("div", { class: "rv-ligne" }, [el("label", { class: "rv-champ" }, [el("span", { class: "rv-libelle", text: "Musique" }), sel]), ecouter]);
  }
  function corriger(p, texte) {
    texte = String(texte || "").trim();
    if (!texte) { St.signaler("Écrivez ce qu'il faut changer.", true); return; }
    if (X.demo) { St.signaler("En démonstration, rien n'est envoyé.", true); return; }
    occupe("corriger", appel({ action: "corriger", projet_id: p.id, texte: texte })).then(function (r) {
      R.correction[p.id] = "";
      St.signaler((r.reponse || "Correction appliquée.") + (r.refaits ? " " + r.refaits + " plan(s) refait(s)." : " Rien à refaire : le Reel se remonte.") + " Coût : " + dollars(r.cout) + ".");
      return recharger(p.id);
    }).catch(function (e) { erreur(e); recharger(p.id); });
  }
  // Version finale : Standard (768p) ou Haute qualité (2K), au choix à chaque Reel (10/12/2026, demande d'Antonin :
  // « ce n'est pas de la full qualité »). Les deux prix sont demandés au serveur avant le clic.
  function finaliser(p, voulue) {
    if (X.demo) { St.signaler("En démonstration, rien n'est envoyé.", true); return; }
    Promise.all(["standard", "haute"].map(function (q) { return appel({ action: "finaliser", projet_id: p.id, simuler: true, qualite: q }); })).then(function (e) {
      var choix = voulue === "standard" ? "standard" : "haute";
      var bouton;
      var carte = function (q, titre, phrase, c) {
        return el("label", { class: "rv-qualite" }, [
          el("input", { type: "radio", name: "rv-qualite", value: q, checked: choix === q, onchange: function () { choix = q; bouton.textContent = "Lancer (" + dollars(q === "haute" ? e[1].cout : e[0].cout) + ")"; } }),
          el("span", { class: "pile" }, [el("b", { text: titre + " · " + dollars(c) }), el("span", { class: "rv-note", text: phrase })])
        ]);
      };
      var f = St.fenetre({ titre: "Passer en version finale", sous: "Chaque image du brouillon devient une vraie vidéo. Le Reel se remonte tout seul à la fin.", corps: [
        el("div", { class: "pile rv-qualites" }, [
          carte("haute", "Haute qualité (2K)", "Image très nette, idéale pour Instagram. Environ 0,13 $ la seconde.", e[1].cout),
          carte("standard", "Standard (768p)", "Correct sur un téléphone, un peu moins net. Environ 0,06 $ la seconde.", e[0].cout)
        ]),
        e[0].filigrane ? el("p", { class: "rv-alerte", text: "Le montage portera encore le filigrane de Shotstack tant que la clé « Production » n'est pas enregistrée." }) : null,
        el("p", { class: "rv-note", text: "Un essai qui échoue chez le fournisseur peut être facturé quand même." })
      ], actions: [{ texte: "Annuler" }, { texte: "Lancer", principal: true, action: function (fermer) { fermer();
        appel({ action: "finaliser", projet_id: p.id, qualite: choix }).then(function (r) { St.signaler("Version finale lancée en " + (choix === "haute" ? "2K" : "768p") + " : " + (r.lances || 0) + " plans (" + dollars(r.cout) + "). Le Reel se monte tout seul à la fin."); return recharger(p.id); }).catch(function (x) { erreur(x); recharger(p.id); });
      } }] });
      bouton = f.querySelector(".fenetre-actions .btn-plein");
      if (bouton) bouton.textContent = "Lancer (" + dollars(choix === "haute" ? e[1].cout : e[0].cout) + ")";
    }).catch(erreur);
  }
  // Le Reel dans la table de montage du Laboratoire : un projet « reel » dont les plans sont les clips IA
  function versTable(p, plans) {
    var deja = (S.laboProjets || []).filter(function (x) { return ((x.options || {}).reel_ia || "") === p.id && !x.corbeille_le; })[0];
    var prets = plans.filter(function (x) { return x.statut === "fini" && x.media_id; });
    if (X.demo) { St.signaler("En démonstration, rien n'est enregistré.", true); return; }
    var ouvrir = function (lp) { St.aller("laboratoire?projet=" + lp.id); };
    var faire = function () {
      var manquants = prets.filter(function (x) { return !St.media(x.media_id); });
      return (manquants.length && St.charger ? Promise.resolve(St.charger(["medias"])) : Promise.resolve()).then(function () {
        var dispo = prets.filter(function (x) { return St.media(x.media_id); });
        if (!dispo.length) throw new Error("Les clips ne sont pas encore dans la médiathèque : réessayez dans un instant.");
        var t = 0, durees = {}, textes = [], plansR = dispo.map(function (x, i) {
          var m = St.media(x.media_id), video = m.type === "video", d = video ? (+m.duree || +x.duree || 5) : (+x.duree || 5); if (video) durees[m.id] = d;
          if (x.texte_ecran) textes.push({ de: Math.round(t * 100) / 100, a: Math.round((t + d) * 100) / 100, texte: x.texte_ecran, style: "sous-titre", position: "bas", animation: "monte" });
          t += d;
          return { media: m.id, debut: 0, fin: d, vitesse: 1, mouvement: video ? "fixe" : ["zoom-avant", "vers-la-gauche", "zoom-arriere", "vers-la-droite"][i % 4], transition: i ? "fondu" : "coupe", effet: "aucun", son: video };
        });
        var c = (p.brief || {}).carton || {};
        if (c.titre) textes.push({ de: Math.max(0, t - 2.5), a: t, texte: "*" + c.titre + "*" + (c.sous_titre ? "\n" + c.sous_titre : ""), style: "carton", position: "centre", animation: "pop" });
        var mu = (p.brief || {}).musique, Mu = St.laboMusique;
        var recette = { type: "reel", titre: p.titre || "Reel IA", format: "9:16", plans: plansR, textes: textes,
          look: { exposition: 0, contraste: 0, saturation: 0, chaleur: 0, vignette: 0, grain: 0 }, habillage: { bandes: false, progression: false },
          musique: mu && mu !== "aucune" && Mu ? { piste: { id: mu, debut: Mu.decalage(mu), volume: 60, fondu: true, bpm: Mu.bpm(mu) } } : {},
          legende: "", hashtags: [], explication: "Reel fabriqué par les Reels IA, à retoucher à la main.", conseils: [], manque: [] };
        var o = { format: "9:16", durees: durees, reel_ia: p.id };
        if (St.laboratoire && St.laboratoire.normaliser) recette = St.laboratoire.normaliser(recette, durees);
        var ligne = { titre: (p.titre || "Reel IA") + " (table de montage)", recette: recette, media_ids: dispo.map(function (x) { return x.media_id; }), options: o, modifie_le: new Date().toISOString() };
        return deja ? St.maj("labo_projets", deja.id, ligne).then(function () { return deja; })
          : St.creer("labo_projets", Object.assign({ espace_id: p.espace_id, type: "reel", consigne: (p.brief || {}).sujet || "", echanges: [] }, ligne));
      }).then(ouvrir).catch(erreur);
    };
    if (deja) St.fenetre({ titre: "Ce Reel est déjà dans la table de montage", sous: "Vous pouvez reprendre là où vous en étiez, ou repartir de la dernière version (vos retouches à la main seront remplacées).",
      actions: [{ texte: "Reprendre", principal: true, action: function (f) { f(); ouvrir(deja); } }, { texte: "Repartir de la dernière version", action: function (f) { f(); faire(); } }] });
    else faire();
  }

  function cartePlan(p, pl) {
    var m = modeleDe(pl.modele, p.mode), tourne = EN_COURS.indexOf(pl.statut) >= 0;
    var garder = function (k) { return function (ev) { var o = { id: pl.id }; o[k] = ev.target.value; if (String(pl[k] == null ? "" : pl[k]) !== String(o[k])) { pl[k] = o[k]; modifier(p, { plans: [o] }, true); } }; };
    var modeles = ((R.catalogue || {}).videos || []).reduce(function (o, x) { o[x.id] = x.nom + (x.usage === "brouillon" ? " (brouillon)" : ""); return o; }, { "": "Par défaut (" + (modeleDe(null, p.mode) || {}).nom + ")" });
    var prix = prixClip(p, pl);
    return el("article", { class: "rv-plan rv-" + pl.statut }, [
      el("header", {}, [el("strong", { text: "Plan " + pl.ordre }), el("span", { class: "rv-pastille rv-" + pl.statut, text: ETATS[pl.statut] || pl.statut }), pl.cout > 0 ? el("span", { class: "rv-cout", text: dollars(pl.cout) }) : null]),
      el("div", { class: "rv-visuel" }, [
        pl.media_id ? media(pl.media_id, "video", "rv-clip") : pl.image_media_id ? media(pl.image_media_id, "image", "rv-image") : el("div", { class: "rv-vide", text: tourne ? "En cours…" : "Pas encore d'image" })
      ]),
      pl.media_id && pl.image_media_id ? el("p", { class: "rv-note", text: "Parti de l'image de départ." }) : null,
      pl.erreur ? el("p", { class: "rv-alerte", text: pl.erreur }) : null,
      champ("Ce qu'on voit (consigne pour l'IA)", el("textarea", { rows: 4, disabled: tourne, onchange: garder("prompt") }, [pl.prompt || ""])),
      champ("Texte à l'écran", el("input", { type: "text", value: pl.texte_ecran || "", disabled: tourne, maxlength: 160, onchange: garder("texte_ecran") })),
      el("div", { class: "rv-ligne" }, [
        champ("Durée", choix(dureesPermises(m).reduce(function (o, d) { o[d] = d + " s"; return o; }, {}), dureePour(m, pl.duree), garder("duree"))),
        champ("Modèle", choix(modeles, pl.modele || "", function (ev) { pl.modele = ev.target.value || null; modifier(p, { plans: [{ id: pl.id, modele: pl.modele }] }); }))
      ]),
      el("details", { class: "rv-plus" }, [el("summary", { text: "Image de départ" }),
        champ("Description de l'image", el("textarea", { rows: 2, disabled: tourne, onchange: garder("prompt_image") }, [pl.prompt_image || ""])),
        el("div", { class: "rv-actions" }, [
          el("button", { class: "btn-texte", type: "button", disabled: tourne, onclick: function () { confirmer(p, "images", [pl.id], "Générer l'image du plan " + pl.ordre, function () { lancer(p, "image", [pl.id]); }); }, text: "Générer l'image (" + dollars(prixImage()) + ")" }),
          el("button", { class: "btn-texte", type: "button", disabled: tourne, onclick: function () { choisirImage(p, pl); }, text: "Choisir dans la médiathèque" }),
          pl.image_media_id ? el("button", { class: "btn-texte", type: "button", disabled: tourne, onclick: function () { modifier(p, { plans: [{ id: pl.id, image_media_id: null }] }); }, text: "Retirer l'image" }) : null
        ])
      ]),
      el("div", { class: "rv-actions" }, tourne ? [
        el("button", { class: "btn-texte", type: "button", onclick: function () { annuler(p, pl); }, text: "Annuler" })
      ] : [
        el("button", { class: pl.statut === "fini" ? "btn-texte" : "btn-plein", type: "button", onclick: function () {
          var action = pl.statut === "fini" || pl.statut === "echec" || pl.statut === "annule" ? "regenerer" : "lancer";
          confirmer(p, "clips", [pl.id], (action === "regenerer" ? "Régénérer" : "Générer") + " le plan " + pl.ordre, function () { action === "regenerer" ? regenerer(p, pl) : lancer(p, "lancer", [pl.id]); });
        }, text: (pl.statut === "fini" ? "Régénérer ce plan" : "Générer ce plan") + " (" + dollars(prix) + ")" }),
        el("button", { class: "btn-texte danger", type: "button", onclick: function () { modifier(p, { supprimer: [pl.id] }); }, text: "Retirer le plan" })
      ])
    ]);
  }
  function carteRendu(p, r) {
    return el("article", { class: "rv-rendu" }, [
      el("header", {}, [el("strong", { text: r.environnement === "v1" ? "Montage final" : "Montage d'essai (filigrane)" }), el("span", { class: "rv-pastille rv-" + r.statut, text: ETATS_RENDU[r.statut] || r.statut }),
        el("span", { class: "rv-note", text: St.ilya ? St.ilya(r.cree_le) : "" }), r.cout > 0 ? el("span", { class: "rv-cout", text: dollars(r.cout) }) : null]),
      r.erreur ? el("p", { class: "rv-alerte", text: r.erreur }) : null,
      r.media_id ? media(r.media_id, "video", "rv-final") : null,
      r.media_id ? el("div", { class: "rv-actions" }, [
        el("button", { class: "btn-texte", type: "button", onclick: function () { url(r.media_id).then(function (u) { if (!u) return; var a = el("a", { href: u, download: (p.titre || "reel") + ".mp4", target: "_blank", rel: "noopener" }); document.body.appendChild(a); a.click(); a.remove(); }); }, text: "Télécharger le MP4" }),
        el("a", { class: "btn-texte", href: "#" + ((St.espace(p.espace_id) || {}).slug || "") + "/mediatheque?dossier=" + encodeURIComponent("Reels IA"), text: "Voir dans la médiathèque" })
      ]) : null
    ]);
  }
  // ---------- Actions ----------
  function recharger(id) { return chargerProjet(id).then(peindre); }
  function modifier(p, corps, silencieux) {
    if (X.demo) { St.signaler("En démonstration, rien n'est enregistré.", true); return; }
    var c = Object.assign({ action: "modifier", projet_id: p.id }, corps);
    appel(c).then(function () { return silencieux ? chargerProjet(p.id) : recharger(p.id); }).catch(function (e) { erreur(e); recharger(p.id); });
  }
  function changerMode(p, mode) {
    if (p.mode === mode) return;
    modifier(p, { mode: mode });
    if (mode === "final") St.signaler("Version finale : relancez les plans pour les avoir en haute qualité.");
  }
  function reecrire(p) {
    var go = function () { occupe("storyboard", appel({ action: "storyboard", projet_id: p.id })).then(function () { return recharger(p.id); }).catch(erreur); };
    if (!(R.plans[p.id] || []).length) return go();
    St.fenetre({ titre: "Réécrire les plans ?", sous: "Les plans pas encore générés sont remplacés. Ceux qui ont déjà un clip restent.", actions: [{ texte: "Annuler" }, { texte: "Réécrire", principal: true, action: function (f) { f(); go(); } }] });
  }
  function lancer(p, action, ids) {
    var c = { action: action, projet_id: p.id }; if (ids) c.plan_ids = ids;
    appel(c).then(function (r) {
      if (r.erreurs && r.erreurs.length) St.signaler(r.erreurs[0], true);
      else St.signaler((r.lances || 0) + " envoi(s), " + dollars(r.cout) + ". Les résultats arrivent dans quelques minutes.");
      return recharger(p.id);
    }).catch(function (e) { erreur(e); recharger(p.id); });
  }
  function regenerer(p, pl) {
    appel({ action: "regenerer", plan_id: pl.id }).then(function (r) { St.signaler("Plan " + pl.ordre + " relancé (" + dollars(r.cout) + ")."); return recharger(p.id); }).catch(function (e) { erreur(e); recharger(p.id); });
  }
  function annuler(p, pl) { appel({ action: "annuler", plan_id: pl.id }).then(function () { return recharger(p.id); }).catch(erreur); }
  function monter(p) {
    occupe("monter", appel({ action: "monter", projet_id: p.id })).then(function (r) {
      St.signaler("Montage envoyé" + (r.cout > 0 ? " (" + dollars(r.cout) + ")" : "") + " : il arrive en général en une à deux minutes.");
      return recharger(p.id);
    }).catch(erreur);
  }
  function supprimerProjet(p) {
    St.fenetre({ titre: "Supprimer ce Reel ?", sous: "Les clips et montages déjà faits restent dans la médiathèque (dossier « Reels IA »). Les dépenses restent comptées.",
      actions: [{ texte: "Annuler" }, { texte: "Supprimer", principal: true, action: function (f) { f(); appel({ action: "supprimer", projet_id: p.id }).then(function () { R.projets = null; location.hash = "#reels"; }).catch(erreur); } }] });
  }
  function choisirImage(p, pl) {
    if (!St.choisirVisuels) return;
    St.choisirVisuels(p.espace_id, pl.image_media_id ? [pl.image_media_id] : [], function (ids) {
      var id = (ids || []).filter(function (x) { var m = St.media(x); return m && m.type === "image"; })[0];
      if (id) modifier(p, { plans: [{ id: pl.id, image_media_id: id }] });
      else if ((ids || []).length) St.signaler("Choisissez une photo (pas une vidéo).", true);
    }, "Image de départ du plan " + pl.ordre);
  }

  // ---------- Modèle de montage de la marque (couleurs, police, logo, sous-titres, carton) ----------
  function editerModele(p) {
    var e = St.espace(p.espace_id) || {}, m = JSON.parse(JSON.stringify(R.modeles[p.espace_id] || {}));
    var d = { couleur: e.couleur || "#A9553A", texte: "#FFFFFF", police: { famille: "Roboto", media_id: null }, sous_titres: { actif: true, position: "bas", taille: 62, majuscules: false, fond: true, animation: "fadeIn" },
      logo: { actif: true, position: "haut-droite", taille: 190 }, carton: { actif: true, titre: e.nom || "", sous_titre: "", duree: 2.5, fond: e.couleur || "#A9553A", couleur_texte: "#FFFFFF" }, transitions: true, volume_clips: 1, volume_musique: 0.6 };
    ["sous_titres", "logo", "carton", "police"].forEach(function (k) { m[k] = Object.assign({}, d[k], m[k] || {}); });
    m = Object.assign({}, d, m);
    var polices = (S.medias || []).filter(function (x) { return x.espace_id === p.espace_id && /\.(ttf|otf)$/i.test(x.nom_fichier || ""); });
    var poser = function (chemin, conv) { return function (ev) { var t = ev.target, v = t.type === "checkbox" ? t.checked : conv ? conv(t.value) : t.value, o = m, k = chemin.split("."); for (var i = 0; i < k.length - 1; i++) o = o[k[i]]; o[k[k.length - 1]] = v; }; };
    var num = function (v) { return +v; };
    var cases = function (lib, ch, val) { return el("label", { class: "rv-case" }, [el("input", { type: "checkbox", checked: !!val, onchange: poser(ch) }), " " + lib]); };
    St.fenetre({ titre: "Montage aux couleurs de " + (e.nom || "la cliente"), sous: "Gardé pour tous les Reels de cette cliente.", classe: "rv-fenetre", corps: [
      el("div", { class: "rv-ligne" }, [
        champ("Couleur principale", el("input", { type: "color", value: m.couleur, onchange: poser("couleur") })),
        champ("Couleur du texte", el("input", { type: "color", value: m.texte, onchange: poser("texte") })),
        champ("Police", choix(polices.reduce(function (o, x) { o[x.id] = x.nom_fichier; return o; }, { "": "Roboto (par défaut)" }), m.police.media_id || "", function (ev) { m.police.media_id = ev.target.value || null; m.police.famille = ev.target.value ? (St.media(ev.target.value) || {}).nom_fichier.replace(/\.[a-z]+$/i, "") : "Roboto"; }),
          "Pour une autre police, déposez son fichier .ttf ou .otf dans la médiathèque de la cliente.")
      ]),
      el("h3", { text: "Sous-titres" }),
      el("div", { class: "rv-ligne" }, [cases("Afficher", "sous_titres.actif", m.sous_titres.actif), cases("Fond coloré", "sous_titres.fond", m.sous_titres.fond), cases("Majuscules", "sous_titres.majuscules", m.sous_titres.majuscules)]),
      el("div", { class: "rv-ligne" }, [
        champ("Place", choix({ haut: "En haut", milieu: "Au milieu", bas: "En bas" }, m.sous_titres.position, poser("sous_titres.position"))),
        champ("Taille", el("input", { type: "number", min: 28, max: 120, value: m.sous_titres.taille, onchange: poser("sous_titres.taille", num) })),
        champ("Animation", choix(ANIMATIONS, m.sous_titres.animation, poser("sous_titres.animation")))
      ]),
      el("h3", { text: "Logo" }),
      el("div", { class: "rv-ligne" }, [cases("Afficher le logo de la fiche", "logo.actif", m.logo.actif),
        champ("Place", choix({ "haut-droite": "En haut à droite", "haut-gauche": "En haut à gauche" }, m.logo.position, poser("logo.position"))),
        champ("Taille", el("input", { type: "number", min: 80, max: 400, value: m.logo.taille, onchange: poser("logo.taille", num) }))]),
      el("h3", { text: "Carton final" }),
      el("div", { class: "rv-ligne" }, [cases("Afficher", "carton.actif", m.carton.actif),
        champ("Durée (s)", el("input", { type: "number", min: 1, max: 6, step: 0.5, value: m.carton.duree, onchange: poser("carton.duree", num) })),
        champ("Fond", el("input", { type: "color", value: m.carton.fond, onchange: poser("carton.fond") })),
        champ("Texte", el("input", { type: "color", value: m.carton.couleur_texte, onchange: poser("carton.couleur_texte") }))]),
      champ("Titre par défaut", el("input", { type: "text", value: m.carton.titre, maxlength: 80, onchange: poser("carton.titre") }), "Le titre proposé par Claude pour un Reel l'emporte."),
      champ("Sous-titre par défaut", el("input", { type: "text", value: m.carton.sous_titre, maxlength: 120, onchange: poser("carton.sous_titre") })),
      el("h3", { text: "Son et enchaînements" }),
      el("div", { class: "rv-ligne" }, [cases("Fondus entre les plans", "transitions", m.transitions),
        champ("Son des clips", el("input", { type: "range", min: 0, max: 1, step: 0.1, value: m.volume_clips, onchange: poser("volume_clips", num) })),
        champ("Musique", el("input", { type: "range", min: 0, max: 1, step: 0.1, value: m.volume_musique, onchange: poser("volume_musique", num) }))])
    ], actions: [{ texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (f) {
      if (X.demo) { f(); St.signaler("En démonstration, rien n'est enregistré.", true); return; }
      X.db.from("video_modeles").upsert({ espace_id: p.espace_id, modele: m }, { onConflict: "espace_id" }).then(function (r) {
        if (r.error) throw r.error; R.modeles[p.espace_id] = m; f(); St.signaler("Modèle de montage enregistré.");
      }).catch(erreur);
    } }] });
  }

  // ---------- Démonstration : un Reel fictif, sans appel ----------
  function demo() {
    if (R.demo) return;
    var e = St.espacesActifs()[0]; if (!e) { R.projets = []; return; }
    var id = "demo-reel";
    R.projets = [{ id: id, espace_id: e.id, titre: "Les nouveautés de la semaine", mode: "brouillon", statut: "storyboard", cout_total: 0.06, brief: { sujet: "Trois nouveautés de la boutique, ambiance chaleureuse.", duree: 15, nb_plans: 3, son: true } }];
    R.plans[id] = [
      { id: "d1", projet_id: id, ordre: 1, statut: "fini", prompt: "Slow dolly-in on a cozy boutique window at dusk, warm fairy lights, vertical 9:16, photorealistic.", texte_ecran: "Nouveautés de la semaine", duree: 5, cout: 0.05 },
      { id: "d2", projet_id: id, ordre: 2, statut: "a-faire", prompt: "Close-up of hands wrapping a gift with kraft paper and red ribbon, soft daylight, shallow depth of field.", texte_ecran: "Emballage offert", duree: 5, cout: 0 },
      { id: "d3", projet_id: id, ordre: 3, statut: "echec", erreur: "Exemple d'erreur : délai dépassé (16 min).", prompt: "A smiling shop owner hands a bag across the counter, warm light.", texte_ecran: "", duree: 5, cout: 0.01 }
    ];
    R.rendus[id] = [];
    R.demo = true;
  }

  // ---------- Entrée ----------
  V.reels = function (r) {
    var id = (r.query || {}).projet || "", cle = "reels|" + id;
    if (R.racine && R.cle === cle) {
      // Page déjà construite (le studio redessine souvent) : on relit les données en arrière-plan, 10 s au plus souvent
      if (!X.demo && Date.now() - (R.lu || 0) > 10000) { R.lu = Date.now(); (id ? chargerProjet(id) : chargerProjets()).then(peindre).catch(function () {}); }
      return R.racine;
    }
    R.cle = cle; R.lu = Date.now(); R.racine = el("div", { class: "rv-racine" }, [el("p", { class: "rv-note", text: "Chargement…" })]);
    clearTimeout(R.minuteur);
    chargerCatalogue().catch(function (e) { R.catalogue = R.catalogue || { defauts: {}, videos: [], images: [] }; erreur(e); })
      .then(function () { return id ? chargerProjet(id) : chargerProjets(); })
      .then(peindre).catch(function (e) { erreur(e); peindre(); });
    return R.racine;
  };
  St.reels = { prixClip: prixClip, dureePour: dureePour };
})(window.Studio);

/* Studio vidéo Reels (10/12/2026, demande d'Antonin) : #reels et #reels?projet=<id>. Lili seule.
   Un brief -> un storyboard écrit par Claude (ou à la main) -> une image de départ par plan (facultative, 0,03 $) ->
   un clip IA par plan (fal.ai) -> le montage aux couleurs de la cliente (Shotstack) -> MP4 rangé dans la médiathèque
   (dossier « Reels IA », Lili seule). Tout appel payant passe par la fonction « video », qui vérifie les plafonds
   (par Reel, par jour, par mois) et note le coût ; la page ne fait que lire les tables video_* et écrire le modèle de
   montage de la marque (video_modeles). Coût estimé affiché avant chaque lancement, coût réel après.
   Brouillon par défaut : modèle le moins cher, petite résolution, montage Shotstack « stage » (gratuit, filigrane).
   « Version finale » : MiniMax H3 en 768P (ou 2K en qualité haute), montage sans filigrane si SHOTSTACK_ENV = v1.
   Voir docs/studio-video.md. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V, X = St.X;
  var EN_COURS = ["image", "en-file", "en-cours", "rapatriement"];
  var ETATS = { "a-faire": "À générer", image: "Image en cours", "en-file": "En file d'attente", "en-cours": "En cours", rapatriement: "Rangement", fini: "Prêt", echec: "Échec", annule: "Annulé" };
  var ETATS_PROJET = { brief: "Brief", storyboard: "Storyboard", generation: "Génération en cours", "plans-prets": "Plans prêts", montage: "Montage en cours", livre: "Livré", erreur: "Erreur" };
  var ETATS_RENDU = { "en-file": "En file d'attente", "en-cours": "Montage en cours", rapatriement: "Rangement", fini: "Prêt", echec: "Échec" };
  var ANIMATIONS = { aucune: "Aucune", fadeIn: "Fondu", slideIn: "Glisse", typewriter: "Machine à écrire", ascend: "Monte", shift: "Décalé" };
  var R = { racine: null, cle: null, etat: null, catalogue: null, projets: null, plans: {}, rendus: {}, modeles: {}, urls: {}, minuteur: null, occupe: {}, form: null, demo: null };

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
      R.etat = { pret: { fal: false, shotstack: false, claude: false }, actif: true, plafonds: { reel: 3, jour: 10, mois: 40 }, depenses: { reel: 0, jour: 0, mois: 0 }, shotstack_final: "stage" };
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
      appel({ action: "relever", projet_id: id }).catch(function () {}).then(function () { return chargerProjet(id); }).then(function () { peindre(); suivre(id); }).catch(function () { suivre(id); });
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
    var f = R.form || (R.form = { espace: "", sujet: "", ton: "", duree: 30, nb_plans: 5, son: true, cta: "", details: "", mode: "brouillon", qualite: "standard" });
    var espaces = St.espacesActifs();
    if (!f.espace && espaces[0]) f.espace = espaces[0].id;
    var page = el("div", { class: "vue-reels pile" });
    page.appendChild(St.entete("Laboratoire", "Reels IA", "Décrivez le Reel : Claude écrit les plans, l'IA tourne chaque plan, puis le studio monte le tout aux couleurs de la cliente. Commencez en brouillon (bien moins cher), puis passez en version finale quand les plans vous plaisent. Rien n'est publié.",
      St.laboActif() ? [el("a", { class: "btn-texte", href: "#laboratoire", text: "Laboratoire" })] : null));
    page.appendChild(etatServices() || el("p", { class: "rv-note", text: "Lecture des réglages…" }));
    var maj = function (k) { return function (ev) { var t = ev.target; f[k] = t.type === "checkbox" ? t.checked : t.value; }; };
    var cout = function () {
      var m = modeleDe(null, f.mode); if (!m) return "";
      var p = { mode: f.mode, brief: { son: f.son, qualite: f.qualite } }, par = prixClip(p, { duree: +f.duree / Math.max(1, +f.nb_plans) });
      return "Environ " + dollars(par * f.nb_plans) + " pour les clips (" + m.nom + "), plus " + dollars(prixImage() * f.nb_plans) + " si vous générez les images de départ.";
    };
    var estim = el("p", { class: "rv-note", text: cout() });
    var recal = function (k) { return function (ev) { maj(k)(ev); estim.textContent = cout(); }; };
    page.appendChild(St.bloc("Nouveau Reel", null, el("form", { class: "rv-form", onsubmit: function (ev) { ev.preventDefault(); creer(true); } }, [
      champ("Cliente", choix(espaces.reduce(function (o, e) { o[e.id] = e.nom; return o; }, {}), f.espace, maj("espace"))),
      champ("Sujet du Reel", el("textarea", { rows: 4, required: true, placeholder: "Ex. : les nouveautés de Noël du centre commercial, ambiance chaleureuse, familles qui se promènent", oninput: maj("sujet") }, [f.sujet])),
      el("div", { class: "rv-ligne" }, [
        champ("Ton", el("input", { type: "text", value: f.ton, placeholder: "chaleureux, dynamique…", oninput: maj("ton") })),
        champ("Durée", choix({ 15: "15 s", 30: "30 s", 45: "45 s", 60: "60 s" }, f.duree, recal("duree"))),
        champ("Plans", choix({ 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7", 8: "8" }, f.nb_plans, recal("nb_plans")))
      ]),
      champ("Appel à l'action (carton final)", el("input", { type: "text", value: f.cta, placeholder: "Ex. : Rendez-vous samedi dès 10 h", oninput: maj("cta") })),
      champ("Précisions (facultatif)", el("textarea", { rows: 2, placeholder: "Lieu, produits, couleurs, ce qu'il faut éviter…", oninput: maj("details") }, [f.details])),
      el("div", { class: "rv-ligne" }, [
        champ("Version", choix({ brouillon: "Brouillon (essai bon marché)", final: "Finale (qualité maximale)" }, f.mode, recal("mode"))),
        f.mode === "final" ? champ("Qualité", choix({ standard: "Haute définition (768p)", haute: "Très haute (2K, deux fois plus cher)" }, f.qualite, recal("qualite"))) : null,
        el("label", { class: "rv-case" }, [el("input", { type: "checkbox", checked: f.son, onchange: recal("son") }), " Son d'ambiance généré"])
      ]),
      estim,
      el("div", { class: "rv-actions" }, [
        el("button", { class: "btn-plein", type: "submit", disabled: !!R.occupe.creer, text: R.occupe.creer ? "Claude écrit les plans…" : "Créer et écrire les plans avec Claude" }),
        el("button", { class: "btn-texte", type: "button", onclick: function () { creer(false); }, text: "Créer et écrire les plans moi-même" })
      ])
    ])));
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
  function creer(avecClaude) {
    var f = R.form;
    if (!String(f.sujet || "").trim()) { St.signaler("Écrivez le sujet du Reel.", true); return; }
    var brief = { sujet: f.sujet, ton: f.ton, duree: +f.duree, nb_plans: +f.nb_plans, son: !!f.son, cta: f.cta, details: f.details, qualite: f.qualite };
    if (X.demo) { St.signaler("En démonstration, rien n'est créé.", true); return; }
    occupe("creer", appel({ action: "creer", espace_id: f.espace, brief: brief, mode: f.mode }).then(function (r) {
      var id = r.projet.id;
      return (avecClaude ? appel({ action: "storyboard", projet_id: id }).catch(function (e) { erreur(e); }) : Promise.resolve()).then(function () {
        R.form = null; R.projets = null; location.hash = lien(id);
      });
    })).catch(erreur);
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
      el("a", { class: "btn-texte", href: "#reels", text: "Tous les Reels" }),
      el("button", { class: "btn-texte danger", type: "button", onclick: function () { supprimerProjet(p); }, text: "Supprimer" })
    ]));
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
    var prets = plans.filter(function (x) { return x.statut === "fini" && x.media_id; });
    page.appendChild(St.bloc("Le montage", null, el("div", { class: "pile" }, [
      el("p", { class: "rv-note", text: prets.length ? prets.length + " plan(s) prêt(s) sur " + plans.length + ". Le montage ajoute les sous-titres, le logo, la musique et le carton final aux couleurs de la cliente." : "Le montage se fait quand au moins un plan est prêt." }),
      el("div", { class: "rv-actions" }, [
        el("button", { class: "btn-texte", type: "button", onclick: function () { editerModele(p); }, text: "Couleurs, logo et carton final" }),
        choixMusique(p),
        el("button", { class: "btn-plein", type: "button", disabled: !prets.length || !!R.occupe.monter, onclick: function () {
          confirmer(p, "montage", null, "Monter le Reel", function () { monter(p); });
        }, text: R.occupe.monter ? "Envoi…" : "Monter le Reel" + (p.mode !== "final" ? " (essai gratuit, filigrane)" : "") })
      ]),
      rendus.length ? el("div", { class: "rv-rendus" }, rendus.map(function (r) { return carteRendu(p, r); })) : null
    ])));
    suivre(id);
    return page;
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
  function choixMusique(p) {
    var sons = (S.medias || []).filter(function (m) { return /^audio\//.test(m.mime || "") && !m.corbeille_le; });
    var o = { "": "Sans musique" }; sons.forEach(function (m) { o[m.id] = (m.nom_fichier || "Son").replace(/\.[a-z0-9]+$/i, ""); });
    var v = (p.brief || {}).musique_media_id || "";
    return el("label", { class: "rv-champ rv-court" }, [el("span", { class: "rv-libelle", text: "Musique" }), choix(o, v, function (ev) { p.brief = Object.assign({}, p.brief, { musique_media_id: ev.target.value || null }); })]);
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
    occupe("monter", appel({ action: "monter", projet_id: p.id, musique_media_id: (p.brief || {}).musique_media_id || null })).then(function (r) {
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

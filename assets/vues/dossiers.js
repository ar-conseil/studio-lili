/* Dossiers de la médiathèque (09/12/2026, demande d'Antonin : « créer des dossiers en fonction des sujets dans la
   médiathèque et donner la possibilité de créer des dossiers à la main »).
   Un dossier n'est que le texte `medias.dossier` : ranger un fichier ne le copie pas, ne le déplace pas dans le stockage
   et n'efface rien. Un dossier encore vide (créé à la main) est gardé dans reglages « mediatheque ».dossiers
   {espace_id: [noms]} : pas de nouvelle table. Le classement par sujet se fait par règles dans le navigateur, sans IA
   (donc sans coût) : il propose, Lili coche, renomme, puis applique ; le dernier classement peut être annulé. */
(function () {
  "use strict";
  var St = window.Studio, el = St.el, S = St.S;

  // ---------------------------------------------------------------- dossiers vides (réglage de Lili)
  function reglage() { return (((S.reglages || []).filter(function (r) { return r.cle === "mediatheque"; })[0] || {}).valeur) || {}; }
  function ecrire(v) {
    var r = (S.reglages || []).filter(function (x) { return x.cle === "mediatheque"; })[0], val = Object.assign({}, r && r.valeur, v);
    if (St.X.demo) { if (r) r.valeur = val; else S.reglages.push({ cle: "mediatheque", valeur: val }); return Promise.resolve(); }
    return St.enregistrer("reglages", { cle: "mediatheque", valeur: val, modifie_le: new Date().toISOString() });
  }
  // Dossiers créés à la main pour un client (ou tous les clients si espace vide)
  function vides(espaceId) {
    var d = reglage().dossiers || {}, l = [];
    Object.keys(d).forEach(function (k) { if (!espaceId || k === espaceId) l = l.concat(d[k] || []); });
    return Array.from(new Set(l));
  }
  function retenirDossier(espaceId, nom) {
    var d = Object.assign({}, reglage().dossiers || {}), l = (d[espaceId] || []).slice();
    if (l.indexOf(nom) < 0) l.push(nom);
    d[espaceId] = l; return ecrire({ dossiers: d });
  }
  function oublierDossier(espaceId, nom) {
    var d = Object.assign({}, reglage().dossiers || {});
    Object.keys(d).forEach(function (k) { if (!espaceId || k === espaceId) d[k] = (d[k] || []).filter(function (x) { return x !== nom; }); });
    return ecrire({ dossiers: d });
  }
  var propre = function (t) { return String(t || "").replace(/[\/\\]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80); };

  // ---------------------------------------------------------------- ranger (changer le dossier de plusieurs fichiers)
  // Une demande à la base par paquet de 200 fichiers ; l'écran change tout de suite, et revient en arrière si la base refuse.
  var dernier = null;   // dernier rangement, pour « Annuler » : {id: ancien dossier}
  function ranger(ids, nom, garderPourAnnuler) {
    var val = propre(nom) || null, voulu = {}; ids.forEach(function (id) { voulu[id] = true; });
    var lignes = S.medias.filter(function (m) { return voulu[m.id] && (m.dossier || null) !== val; });
    var avant = {}; lignes.forEach(function (m) { avant[m.id] = m.dossier || null; m.dossier = val; });
    if (garderPourAnnuler !== false) dernier = Object.assign(garderPourAnnuler || {}, avant);
    if (St.X.demo || !lignes.length) return Promise.resolve(lignes.length);
    var paquets = []; for (var i = 0; i < lignes.length; i += 200) paquets.push(lignes.slice(i, i + 200).map(function (m) { return m.id; }));
    var faits = 0;
    return paquets.reduce(function (p, ids2) {
      return p.then(function () {
        return St.X.db.from("medias").update({ dossier: val }).in("id", ids2).select("id").then(function (r) {
          var ok = {}; (r.data || []).forEach(function (x) { ok[x.id] = true; }); faits += (r.data || []).length;
          var refuses = ids2.filter(function (id) { return !ok[id]; });
          if (r.error || refuses.length) {
            refuses.concat(r.error ? ids2 : []).forEach(function (id) { var m = St.media(id); if (m && id in avant) m.dossier = avant[id]; });
            throw r.error || new Error(refuses.length + " fichier(s) refusé(s) par la base");
          }
        });
      });
    }, Promise.resolve()).then(function () { return faits; }, function (e) { St.signaler("Rangement incomplet : " + e.message, true); St.dessiner(false); throw e; });
  }
  function annulerDernier() {
    if (!dernier) return Promise.resolve(0);
    var d = dernier, parDossier = {}; dernier = null;
    Object.keys(d).forEach(function (id) { var k = d[id] || ""; (parDossier[k] = parDossier[k] || []).push(id); });
    return Object.keys(parDossier).reduce(function (p, k) { return p.then(function (n) { return ranger(parDossier[k], k, false).then(function (x) { return n + x; }); }); }, Promise.resolve(0));
  }

  // Liste des dossiers connus (d'un client, ou de tous), pour les propositions de saisie
  function dossiersConnus(espaceId) {
    var l = S.medias.filter(function (m) { return !m.corbeille_le && m.dossier && (!espaceId || m.espace_id === espaceId); }).map(function (m) { return m.dossier; });
    return Array.from(new Set(l.concat(vides(espaceId)))).sort(function (a, b) { return a.localeCompare(b, "fr"); });
  }
  function listeDossiers(id, espaceId) {
    return el("datalist", { id: id }, dossiersConnus(espaceId).map(function (d) { return el("option", { value: d }); }));
  }

  // ---------------------------------------------------------------- fenêtres
  function choixClient(espaceId) {
    return el("select", { "aria-label": "Client" }, [el("option", { value: "", text: "Choisir le client…" })]
      .concat(St.espacesActifs().map(function (e) { return el("option", { value: e.id, selected: e.id === espaceId, text: e.nom }); })));
  }
  // Nouveau dossier (vide) : il apparaît tout de suite dans les puces du client, on y dépose ou on y range ensuite
  function nouveau(espaceId, apres) {
    var nom = el("input", { type: "text", placeholder: "Ex. : Noël 2026, Jeu concours, Salon du mariage", "aria-label": "Nom du dossier", maxlength: "80" });
    var client = espaceId ? null : choixClient("");
    St.fenetre({ titre: "Nouveau dossier", sous: "Il reste vide jusqu'à ce que vous y déposiez ou rangiez des fichiers.",
      corps: [client ? el("label", { class: "champ" }, [el("span", { text: "Client" }), client]) : null, el("label", { class: "champ" }, [el("span", { text: "Nom" }), nom])],
      actions: [{ texte: "Annuler" }, { texte: "Créer le dossier", principal: true, action: function (f) {
        var n = propre(nom.value), e = espaceId || (client && client.value);
        if (!e) { St.signaler("Choisissez le client.", true); return; }
        if (!n) { St.signaler("Donnez un nom au dossier.", true); nom.focus(); return; }
        retenirDossier(e, n).then(function () { f(); St.signaler("Dossier « " + n + " » créé"); if (apres) apres(n, e); });
      } }] });
  }
  // Ranger des fichiers choisis dans un dossier existant ou nouveau
  function fenetreRanger(ids, espaceId, apres) {
    var champ = el("input", { type: "text", placeholder: "Nom du dossier (existant ou nouveau)", "aria-label": "Dossier", list: "liste-dossiers-ranger", maxlength: "80" });
    var connus = dossiersConnus(espaceId).slice(0, 40);
    St.fenetre({ titre: "Ranger " + ids.length + " fichier" + (ids.length > 1 ? "s" : ""), sous: "Seul le dossier change : rien n'est copié ni effacé.",
      corps: [el("label", { class: "champ" }, [el("span", { text: "Dossier" }), champ]), listeDossiers("liste-dossiers-ranger", espaceId),
        connus.length ? el("div", { class: "dos-puces" }, connus.map(function (d) { return el("button", { type: "button", class: "puce", text: d, onclick: function () { champ.value = d; champ.focus(); } }); })) : null],
      actions: [{ texte: "Annuler" }, { texte: "Sans dossier", action: function (f) { faire("", f); } }, { texte: "Ranger", principal: true, action: function (f) {
        if (!propre(champ.value)) { St.signaler("Écrivez ou choisissez un dossier.", true); champ.focus(); return; }
        faire(champ.value, f);
      } }] });
    function faire(nom, f) {
      ranger(ids, nom).then(function (n) {
        f(); St.signaler(n ? n + " fichier" + (n > 1 ? "s rangés" : " rangé") + (propre(nom) ? " dans « " + propre(nom) + " »" : " hors dossier") : "Déjà dans ce dossier");
        if (apres) apres(propre(nom));
      }, function () {});
    }
  }
  // Renommer un dossier = changer le dossier de tous ses fichiers (du client choisi, ou de tous les clients)
  function renommer(nom, espaceId, apres) {
    var champ = el("input", { type: "text", value: nom, "aria-label": "Nouveau nom", maxlength: "80" });
    var ids = S.medias.filter(function (m) { return !m.corbeille_le && m.dossier === nom && (!espaceId || m.espace_id === espaceId); }).map(function (m) { return m.id; });
    St.fenetre({ titre: "Renommer le dossier", sous: ids.length + " fichier" + (ids.length > 1 ? "s" : "") + (espaceId ? "" : ", tous clients confondus") + ". Si le nom existe déjà, les deux dossiers sont réunis.",
      corps: [el("label", { class: "champ" }, [el("span", { text: "Nouveau nom" }), champ])],
      actions: [{ texte: "Annuler" }, { texte: "Renommer", principal: true, action: function (f) {
        var n = propre(champ.value); if (!n) { champ.focus(); return; }
        if (n === nom) { f(); return; }
        var vide = vides(espaceId).indexOf(nom) >= 0;
        ranger(ids, n).then(function () { return vide ? oublierDossier(espaceId, nom).then(function () { return espaceId ? retenirDossier(espaceId, n) : null; }) : null; })
          .then(function () { f(); St.signaler("Dossier renommé en « " + n + " »"); if (apres) apres(n); }, function () {});
      } }] });
  }

  // ---------------------------------------------------------------- classement par sujet (règles, sans IA)
  var norm = function (t) { return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
  // Sujets connus : nom du dossier proposé, mots cherchés (sans accents ; un mot entier ou une expression)
  var SUJETS = [
    ["Noël", ["noel", "christmas", "xmas", "sapin", "pere noel", "avent", "marche de noel", "calendrier de l avent"]],
    ["Jeu concours", ["jeu concours", "concours", "giveaway", "tirage au sort", "a gagner", "gagnant", "gagnante", "jeu gratuit"]],
    ["Salon du mariage", ["salon du mariage", "mariage", "mariee", "maries", "wedding"]],
    ["Saint-Valentin", ["saint valentin", "st valentin", "valentin", "valentine"]],
    ["Halloween", ["halloween"]],
    ["Pâques", ["paques", "chasse aux oeufs", "easter"]],
    ["Fête des mères", ["fete des meres", "fete des mamans"]],
    ["Fête des pères", ["fete des peres", "fete des papas"]],
    ["Black Friday", ["black friday", "cyber monday"]],
    ["Soldes et promotions", ["soldes", "promo", "promos", "promotion", "promotions", "remise", "reduction", "bon plan", "vente privee"]],
    ["Rentrée", ["rentree", "back to school"]],
    ["Été", ["summer", "plage", "estival", "estivale", "vacances d ete", "barbecue"]],
    ["Nouvel an", ["nouvel an", "reveillon", "bonne annee", "voeux", "galette", "epiphanie"]],
    ["Chandeleur", ["chandeleur", "crepes"]],
    ["Fête de la musique", ["fete de la musique"]],
    ["Braderie", ["braderie"]],
    ["Carnaval", ["carnaval", "mardi gras"]],
    ["Anniversaire", ["anniversaire", "birthday", "bougies"]],
    ["Inauguration et ouverture", ["inauguration", "ouverture", "grande ouverture", "nouveau magasin", "reouverture"]],
    ["Événements", ["evenement", "evenements", "soiree", "atelier", "salon", "festival", "spectacle", "animation", "animations"]],
    ["Équipe et coulisses", ["equipe", "coulisses", "backstage", "team", "collaborateur", "collaboratrice", "recrutement"]],
    ["Portraits", ["portrait", "portraits", "shooting"]],
    ["Avis et témoignages", ["avis", "temoignage", "temoignages", "retour client", "retours clients"]],
    ["Nouveautés et produits", ["nouveaute", "nouveautes", "nouvelle collection", "collection", "arrivage", "nouveau produit", "produit", "produits"]]
  ].map(function (s) {
    var mots = s[1].map(function (m) { return m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[^a-z0-9]+"); });
    return { nom: s[0], re: new RegExp("(?:^|[^a-z0-9])(?:" + mots.join("|") + ")(?=$|[^a-z0-9])") };
  });
  // « Été 2024 » écrit dans un nom de dossier ou de fichier
  var ETE = /(?:^|[^a-z0-9])ete[^a-z0-9]*(?:19|20)\d\d/;
  // Dossiers qu'on peut vider sans regret : rangés par défaut ; les autres seulement si Lili coche « déjà rangés »
  var GENERIQUES = ["", "sans dossier", "notion", "recu par mail", "depose par le client", "messages", "idees", "photos", "images", "videos", "divers", "vrac", "autres", "a trier", "nouveau dossier", "import", "drive", "camera roll", "pellicule"];
  // Dossiers qui servent ailleurs : jamais touchés
  var PROTEGES = ["musiques", "bruitages", "laboratoire", "portraits", "signature"];
  var VIDES = ("avec pour dans sur sous chez entre votre notre leurs cette celle ceux elles ils nous vous mais plus moins tres tout toute tous toutes " +
    "faire fait comme aussi encore deja avoir etre sont etait sera seront quand alors apres avant depuis pendant jour jours semaine mois annee " +
    "story stories reel reels post posts carrousel video photo photos image images visuel visuels publication idee nouvelle nouveau nouvelles " +
    "instagram facebook linkedin tiktok pinterest google lundi mardi mercredi jeudi vendredi samedi dimanche janvier fevrier mars avril juin " +
    "juillet aout septembre octobre novembre decembre").split(" ");

  function anneeDe(m, pubs) {
    for (var i = 0; i < pubs.length; i++) if (pubs[i].date_prevue) return String(pubs[i].date_prevue).slice(0, 4);
    var y = String(m.nom_fichier || "").match(/((?:19|20)\d\d)[-_.]?[01]\d[-_.]?[0-3]\d/); if (y) return y[1];
    var d = String(m.dossier || "").match(/(?:^|\D)((?:19|20)\d\d)(?!\d)/); if (d) return d[1];
    var n = String(m.nom_fichier || "").match(/(?:^|[^0-9])((?:19|20)\d\d)(?![0-9])/); if (n) return n[1];
    return "";
  }
  // medias : fichiers de la vue (client, genre) ; o.tout : aussi les fichiers déjà rangés dans un vrai dossier
  function proposer(medias, o) {
    o = o || {};
    var pubsDe = {};
    S.pubMedias.forEach(function (x) { var p = St.publication(x.publication_id); if (p && !p.corbeille_le) (pubsDe[x.media_id] = pubsDe[x.media_id] || []).push(p); });
    var candidats = medias.filter(function (m) {
      var d = norm(m.dossier || "").trim();
      if ((m.mime || "").indexOf("audio/") === 0 || PROTEGES.indexOf(d) >= 0) return false;
      return o.tout || GENERIQUES.indexOf(d) >= 0;
    });
    var groupes = {}, restes = [];
    function ajouter(cle, nom, m, devine) {
      var g = groupes[cle] = groupes[cle] || { nom: nom, ids: [], depuis: {}, devine: !!devine };
      g.ids.push(m.id); var d = m.dossier || "Sans dossier"; g.depuis[d] = (g.depuis[d] || 0) + 1;
    }
    candidats.forEach(function (m) {
      var pubs = pubsDe[m.id] || [];
      // Sources pondérées : étiquettes et titres comptent plus qu'une légende (qui parle souvent d'autre chose)
      var sources = [[(m.etiquettes || []).join(" "), 3], [String(m.nom_fichier || "").replace(/\.[a-z0-9]+$/i, ""), 2], [m.dossier, 2]];
      pubs.forEach(function (p) { sources.push([p.titre, 3], [(p.hashtags || []).join(" "), 2], [p.legende, 1]); });
      sources = sources.map(function (s) { return [norm(s[0]).replace(/[_#.\-]+/g, " "), s[1]]; });
      var meilleur = null, score = 0;
      SUJETS.forEach(function (s) {
        var n = 0; sources.forEach(function (x) { if (x[0] && s.re.test(x[0])) n += x[1]; });
        if (n > score) { score = n; meilleur = s.nom; }
      });
      if (!meilleur || score < 2) { if (sources.slice(0, 3).some(function (x) { return ETE.test(x[0]); })) { meilleur = "Été"; score = 2; } }
      if (meilleur && score >= 2) {
        var an = anneeDe(m, pubs), nom = meilleur + (an ? " " + an : "");
        if ((m.dossier || "") !== nom) ajouter(nom, nom, m);
      } else if (pubs.length) restes.push({ m: m, pubs: pubs });
    });
    // Sans sujet connu : un mot qui revient dans les titres des publications d'au moins 3 fichiers (à vérifier par Lili)
    var compte = {}, motsDe = {};
    restes.forEach(function (r) {
      var mots = {}; r.pubs.forEach(function (p) { norm(p.titre).split(/[^a-z0-9]+/).forEach(function (w) { if (w.length >= 5 && VIDES.indexOf(w) < 0 && !/^\d+$/.test(w)) mots[w] = true; }); });
      motsDe[r.m.id] = Object.keys(mots); motsDe[r.m.id].forEach(function (w) { compte[w] = (compte[w] || 0) + 1; });
    });
    restes.forEach(function (r) {
      var w = motsDe[r.m.id].filter(function (x) { return compte[x] >= 3; }).sort(function (a, b) { return compte[b] - compte[a] || a.localeCompare(b); })[0];
      if (!w) return;
      // Le mot tel qu'il est écrit dans un titre (avec ses accents)
      var vrai = w; r.pubs.some(function (p) { var t = String(p.titre || "").split(/[^0-9A-Za-zÀ-ÿ]+/).filter(function (x) { return norm(x) === w; })[0]; if (t) { vrai = t; return true; } return false; });
      var nom = vrai.charAt(0).toUpperCase() + vrai.slice(1).toLowerCase();
      if ((r.m.dossier || "") !== nom) ajouter("~" + nom, nom, r.m, true);
    });
    return Object.keys(groupes).map(function (k) { return groupes[k]; })
      .sort(function (a, b) { return (a.devine - b.devine) || b.ids.length - a.ids.length || a.nom.localeCompare(b.nom, "fr"); });
  }

  function fenetreProposer(medias, apres) {
    var tout = false, groupes = [], liste = el("div", { class: "dos-propositions" }), resume = el("p", { class: "aide" });
    var caseTout = el("input", { type: "checkbox", onchange: function (ev) { tout = ev.target.checked; calculer(); } });
    var d = St.fenetre({ titre: "Classer par sujet", classe: "large dos-fenetre",
      sous: "Le studio lit les noms des fichiers, leurs mots-clés et les publications où ils servent, puis propose des dossiers. Rien ne bouge avant « Ranger ». Sans IA, donc sans coût.",
      corps: [el("label", { class: "case" }, [caseTout, el("span", { text: "Regrouper aussi les fichiers déjà rangés dans un dossier (sinon seulement ceux sans dossier ou dans un dossier fourre-tout comme Notion ou Reçu par mail)" })]), resume, liste],
      actions: [{ texte: "Fermer" }, { texte: "Ranger les fichiers cochés", principal: true, action: function (f) { appliquer(f); } }] });
    var bouton = d.querySelector(".fenetre-actions .btn-plein");
    function calculer() {
      groupes = proposer(medias, { tout: tout }); groupes.forEach(function (g) { g.coche = !g.devine; });
      liste.textContent = "";
      if (!groupes.length) { resume.textContent = tout ? "Aucun sujet trouvé dans ces fichiers." : "Aucun sujet trouvé dans les fichiers sans dossier. Cochez la case ci-dessus pour regrouper aussi les dossiers existants."; maj(); return; }
      groupes.forEach(function (g) {
        var c = el("input", { type: "checkbox", checked: g.coche, "aria-label": "Ranger dans " + g.nom, onchange: function (ev) { g.coche = ev.target.checked; ligne.classList.toggle("non", !g.coche); maj(); } });
        var nom = el("input", { type: "text", value: g.nom, "aria-label": "Nom du dossier", maxlength: "80", oninput: function (ev) { g.nom = ev.target.value; } });
        var depuis = Object.keys(g.depuis).sort(function (a, b) { return g.depuis[b] - g.depuis[a]; }).slice(0, 3).map(function (k) { return k + " (" + g.depuis[k] + ")"; }).join(", ");
        var mini = el("div", { class: "dos-mini" }, g.ids.slice(0, 6).map(function (id) { var m = St.media(id); return m ? (m.type === "document" ? St.vignette(m) : St.image(m)) : null; }));
        var ligne = el("div", { class: "dos-ligne" + (g.coche ? "" : " non") }, [c, el("div", { class: "dos-infos" }, [nom,
          el("small", { text: g.ids.length + " fichier" + (g.ids.length > 1 ? "s" : "") + " · aujourd'hui dans : " + depuis + (g.devine ? " · mot qui revient souvent, à vérifier" : "") })]), mini]);
        liste.appendChild(ligne);
      });
      maj();
    }
    function maj() {
      var n = 0, k = 0; groupes.forEach(function (g) { if (g.coche) { n += g.ids.length; k++; } });
      if (groupes.length) resume.textContent = groupes.length + " dossier" + (groupes.length > 1 ? "s proposés" : " proposé") + ". Décochez ce qui ne vous va pas, changez un nom si besoin. Seul le dossier des fichiers change : rien n'est copié ni effacé.";
      if (bouton) { bouton.disabled = !n; bouton.textContent = n ? "Ranger " + n + " fichier" + (n > 1 ? "s" : "") + " dans " + k + " dossier" + (k > 1 ? "s" : "") : "Rien de coché"; }
    }
    function appliquer(f) {
      var choisis = groupes.filter(function (g) { return g.coche && propre(g.nom); }); if (!choisis.length) return;
      if (bouton) { bouton.disabled = true; bouton.textContent = "Rangement…"; }
      var annul = {}, total = 0;
      choisis.reduce(function (p, g) { return p.then(function () { return ranger(g.ids, g.nom, annul).then(function (n) { total += n; }); }); }, Promise.resolve())
        .then(function () { dernier = annul; f(); St.signaler(total + " fichier" + (total > 1 ? "s rangés" : " rangé") + " dans " + choisis.length + " dossier" + (choisis.length > 1 ? "s" : "") + ". « Annuler le classement » remet tout comme avant."); if (apres) apres(); },
          function () { dernier = annul; f(); if (apres) apres(); });
    }
    calculer();
  }

  St.medDossiers = { vides: vides, nouveau: nouveau, ranger: ranger, fenetreRanger: fenetreRanger, renommer: renommer, proposer: proposer, fenetreProposer: fenetreProposer,
    oublier: oublierDossier, connus: dossiersConnus, liste: listeDossiers, peutAnnuler: function () { return !!dernier && Object.keys(dernier).length > 0; }, annuler: annulerDernier };
})();

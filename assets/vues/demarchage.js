/* Démarchage (10/12/2026, demande d'Antonin après la perte de deux clientes ; stratégie dans le document « Stratégie de
   démarchage de Lili Rouzier »). Lili seule. Remplace la page Prospects (même table « prospects »).
   #demarchage?vue=aujourdhui|suivi|tous|refus&q=&canal=
   Le studio prépare (message relu, diagnostic offert) et range ; il n'envoie jamais rien : Lili copie le message et
   l'envoie elle-même depuis Instagram, Messenger, LinkedIn, sa boîte ou son téléphone, puis clique « J'ai envoyé » (relance
   programmée à J+3, J+10, J+21, puis « Pas maintenant » pour 3 mois). Aucun robot sur Instagram, Facebook ni LinkedIn.
   RGPD : coordonnées professionnelles publiques, origine notée (« Trouvé où »), étape « Ne plus contacter » = liste des
   refus, vérifiée avant chaque ajout et chaque message préparé. Classes dm-*. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V, A = St.aides;
  var ETAPES = [["a-contacter", "À contacter"], ["contact", "Contacté"], ["premier-echange", "En discussion"], ["rendez-vous", "Rendez-vous"], ["proposition", "Proposition"], ["signe", "Signé"], ["pas-maintenant", "Pas maintenant"]];
  var FINS = [["perdu", "Perdu"], ["ne-plus-contacter", "Ne plus contacter"]];
  var NOMS = {}; ETAPES.concat(FINS).forEach(function (x) { NOMS[x[0]] = x[1]; });
  var CANAUX = [["instagram", "Instagram"], ["facebook", "Facebook"], ["linkedin", "LinkedIn"], ["email", "E-mail"], ["telephone", "Téléphone"], ["terrain", "Terrain"], ["google", "Google Maps"],
    ["recommandation", "Recommandation"], ["partenaire", "Partenaire"], ["reseau", "Réseau d'affaires"], ["site", "Demande reçue"]];
  var NOM_CANAL = {}; CANAUX.forEach(function (x) { NOM_CANAL[x[0]] = x[1]; });
  var TEINTES = { instagram: "#8E5B6B", facebook: "#4A5F94", linkedin: "#3F5F8A", email: "#5B6B8E", telephone: "#6A7B4F", terrain: "#A9553A", google: "#2F6D5E", recommandation: "#8A6A2F", partenaire: "#6B5B8E", reseau: "#7A5A4A", site: "#4A6A7A" };
  var RELANCES = [3, 7, 11];          // jours entre deux prises de contact : J+3, J+10, J+21
  var OBJECTIF = 40, PAR_JOUR = 10;   // prises de contact nouvelles par semaine ; nouveaux prospects proposés par jour
  var FINIS = ["signe", "perdu", "ne-plus-contacter"];
  var M = { prepare: {} };

  var auj = function () { return St.iso(new Date()); };
  var plus = function (j) { return St.iso(St.ajouterJours(new Date(), j)); };
  var tous = function () { return S.prospects || []; };
  var actif = function (p) { return FINIS.indexOf(p.etape) < 0; };
  var refuse = function (p) { return p.etape === "ne-plus-contacter"; };
  var histo = function (p) { return Array.isArray(p.historique) ? p.historique : []; };
  var court = function (d) { return d ? St.fmt(new Date(d + "T12:00:00"), { day: "numeric", month: "short" }) : ""; };
  var sansAccent = function (s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
  var pseudo = function (s) { return String(s || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, ""); };

  // ---------- Chiffres ----------
  function contactsSemaine() {
    var l = St.iso(St.lundi(new Date()));
    return tous().reduce(function (n, p) { return n + histo(p).filter(function (h) { return h.type === "envoi" && h.le >= l; }).length; }, 0);
  }
  function relancesDuJour() { return tous().filter(function (p) { return actif(p) && p.etape !== "a-contacter" && p.prochaine_action_le && p.prochaine_action_le <= auj(); }); }
  St.demarchageAFaire = function () { return relancesDuJour().length; };
  function parCanal() {
    var t = {};
    tous().forEach(function (p) {
      if (!(p.contacts > 0) && ["premier-echange", "rendez-vous", "proposition", "signe"].indexOf(p.etape) < 0) return;
      var c = p.canal || "autre", x = t[c] = t[c] || { contacts: 0, reponses: 0, rdv: 0 };
      x.contacts++;
      if (["premier-echange", "rendez-vous", "proposition", "signe"].indexOf(p.etape) >= 0 || histo(p).some(function (h) { return h.type === "etape" && ["premier-echange", "rendez-vous", "proposition", "signe"].indexOf(h.vers) >= 0; })) x.reponses++;
      if (["rendez-vous", "proposition", "signe"].indexOf(p.etape) >= 0 || histo(p).some(function (h) { return h.type === "etape" && h.vers === "rendez-vous"; })) x.rdv++;
    });
    return t;
  }

  // ---------- Écritures ----------
  function noter(p, entree, champs) {
    var h = histo(p).concat([Object.assign({ le: auj() }, entree)]).slice(-60);
    return St.maj("prospects", p.id, Object.assign({ historique: h }, champs || {}));
  }
  function changerEtape(p, etape) {
    if (p.etape === etape) return Promise.resolve();
    var champs = { etape: etape };
    if (etape === "pas-maintenant") { champs.prochaine_action = "Recontacter"; champs.prochaine_action_le = plus(90); }
    if (etape === "rendez-vous" && !p.prochaine_action) champs.prochaine_action = "Rendez-vous (diagnostic offert)";
    return noter(p, { type: "etape", de: p.etape, vers: etape, texte: "Étape : " + (NOMS[etape] || etape) }, champs);
  }
  function envoye(p, canal) {
    var n = (p.contacts || 0) + 1, champs = { contacts: n, dernier_contact_le: auj(), message: null };
    if (p.etape === "a-contacter" || p.etape === "pas-maintenant") champs.etape = "contact";
    if (n <= RELANCES.length) { champs.prochaine_action = n === RELANCES.length ? "Dernière relance" : "Relance " + n; champs.prochaine_action_le = plus(RELANCES[n - 1]); }
    else { champs.etape = "pas-maintenant"; champs.prochaine_action = "Recontacter"; champs.prochaine_action_le = plus(90); }
    return noter(p, { type: "envoi", canal: canal || p.canal || null, texte: (n === 1 ? "Premier contact" : "Relance " + (n - 1)) + " envoyé par Lili" + (canal || p.canal ? " (" + (NOM_CANAL[canal || p.canal] || canal || p.canal) + ")" : "") }, champs)
      .then(function () { St.signaler(n > RELANCES.length ? "Noté. Dernière relance faite : à recontacter dans 3 mois" : "Noté. Relance prévue le " + court(champs.prochaine_action_le)); St.dessiner(false); });
  }
  function messageDemo(p) {
    var relance = (p.contacts || 0) > 0;
    return relance
      ? "Bonjour" + (p.contact ? " " + p.contact.split(" ")[0] : "") + ", je reviens vers vous après mon premier message. En pensant à " + p.nom + ", j'ai eu une idée pour la Saint-Valentin : une série de trois stories, avec une offre à montrer en boutique. Je vous l'envoie en quelques lignes ?"
      : "Bonjour" + (p.contact ? " " + p.contact.split(" ")[0] : "") + ", je suis Lili, community manager dans la métropole lilloise. " + (p.accroche ? "J'ai remarqué ceci : " + p.accroche.replace(/\.$/, "").toLowerCase() + ". " : "") + "J'ai deux ou trois idées simples pour que " + p.nom + " touche plus de monde. Je vous propose un diagnostic offert de 20 minutes, chez vous ou en visio. Cela vous dirait ?";
  }
  function preparer(p, quoi, apres) {
    if (refuse(p)) { St.signaler("Ce prospect a demandé à ne plus être contacté", true); return; }
    M.prepare[p.id + quoi] = true; St.dessiner(false);
    var fin = function () { delete M.prepare[p.id + quoi]; };
    var demande = St.X.demo
      ? new Promise(function (r) { setTimeout(function () { r({ texte: quoi === "diagnostic" ? diagnosticDemo(p) : messageDemo(p) }); }, 700); })
      : St.appel("demarchage", { action: quoi, id: p.id, canal: p.canal || "instagram" });
    demande.then(function (r) {
      fin(); var champs = {}; champs[quoi] = r.texte;
      return St.maj("prospects", p.id, champs).then(function () { St.dessiner(false); if (apres) apres(r.texte); });
    }, function (e) { fin(); St.signaler(e.message, true); St.dessiner(false); });
  }
  function diagnosticDemo(p) {
    return "Ce qui marche déjà\n" + (p.accroche || "[à vérifier sur Instagram : ce qui plaît déjà]") +
      "\n\nTrois choses à changer\n1. Publier à un rythme régulier, deux fois par semaine au moins.\n2. Montrer les visages de l'équipe et les coulisses.\n3. [à vérifier sur Instagram : la bio et les stories à la une]" +
      "\n\nUne idée offerte\nUne série « Avant / après » chaque mardi, avec le prénom de la cliente et son accord." +
      "\n\nCe que je propose\nUn accompagnement mensuel sur Instagram, à définir ensemble après ce rendez-vous.";
  }
  // Page Facebook -> conversation Messenger de la page (m.me/<page>) ; une adresse sans nom de page s'ouvre telle quelle
  function messenger(l) {
    var m = /facebook\.com\/(?!profile\.php|pages\/|people\/|groups\/)([A-Za-z0-9.\-]+)\/?$/i.exec(l || "");
    return m ? "https://m.me/" + m[1] : l;
  }
  var RESEAUX = [["instagram", "Instagram"], ["facebook", "Facebook"], ["linkedin", "LinkedIn"], ["email", "E-mail"]];
  // Puces des réseaux où ce prospect a un compte : changer de puce change le canal et prépare le message pour ce réseau
  function puceCanaux(p) {
    var dispo = RESEAUX.filter(function (x) { return x[0] === "email" ? p.email : p[x[0]]; });
    if (dispo.length < 2 && (!dispo.length || dispo[0][0] === p.canal)) return el("span", { class: "dm-canal", text: NOM_CANAL[p.canal] || "Sans canal" });
    return el("span", { class: "dm-reseaux", role: "group", "aria-label": "Message pour" }, dispo.map(function (x) {
      return el("button", { type: "button", class: "dm-reseau" + (x[0] === p.canal ? " actif" : ""), "aria-pressed": x[0] === p.canal ? "true" : "false", text: x[1],
        onclick: function () { if (x[0] === p.canal) return; St.maj("prospects", p.id, { canal: x[0] }).then(function () { p.canal = x[0]; preparer(p, "message"); }); } });
    }));
  }
  function copier(t) {
    if (!t) return Promise.resolve();
    return (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { St.signaler("Message copié : collez-le, relisez-le, envoyez-le"); }, function () { St.signaler("Copie impossible : sélectionnez le texte", true); });
  }
  function boutonEnvoi(p, texte) {
    var c = p.canal, lien = null, nom = "Copier le message";
    if (c === "instagram" && p.instagram) { lien = "https://www.instagram.com/" + encodeURIComponent(pseudo(p.instagram)) + "/"; nom = "Copier et ouvrir Instagram"; }
    else if (c === "facebook" && p.facebook) { lien = messenger(p.facebook); nom = "Copier et ouvrir Messenger"; }
    else if (c === "linkedin" && p.linkedin) { lien = p.linkedin; nom = "Copier et ouvrir LinkedIn"; }
    else if (c === "google" && p.fiche_google) { lien = p.fiche_google; nom = "Copier et ouvrir la fiche"; }
    else if (c === "telephone" && p.telephone) { lien = "tel:" + p.telephone.replace(/\s/g, ""); nom = "Copier et appeler"; }
    if (c === "email" && p.email && St.ecrireMail) {
      return el("button", { type: "button", class: "btn-plein dm-envoi", onclick: function () {
        var l = texte().split("\n"), objet = /^objet\s*:/i.test(l[0] || "") ? l.shift().replace(/^objet\s*:\s*/i, "") : "";
        St.ecrireMail({ a: p.email, objet: objet, html: A.echapper(l.join("\n").trim()).replace(/\n/g, "<br>") });
        St.signaler("Relisez le mail puis envoyez-le vous-même");
      } }, [St.icone("mail"), "Relire dans Mails"]);
    }
    return el("button", { type: "button", class: "btn-plein dm-envoi", onclick: function () { copier(texte()).then(function () { if (lien) window.open(lien, "_blank", "noopener"); }); } }, [St.icone("copier"), nom]);
  }

  // ---------- Morceaux ----------
  function initiales(p) { return el("span", { class: "dm-ini", style: { background: TEINTES[p.canal] || "#6F665E" }, "aria-hidden": "true", text: St.initiales(p.nom || "?") }); }
  function etat(p) {
    var d = p.prochaine_action_le, a = auj();
    if (refuse(p)) return el("span", { class: "dm-puce ko", text: "Ne plus contacter" });
    if (p.etape === "a-contacter") return el("span", { class: "dm-puce", text: "À contacter" });
    if (d && d < a) return el("span", { class: "dm-puce ko", text: (p.prochaine_action || "Relance") + " en retard (" + court(d) + ")" });
    if (d && d === a) return el("span", { class: "dm-puce att", text: (p.prochaine_action || "Relance") + " aujourd'hui" });
    return el("span", { class: "dm-puce", text: NOMS[p.etape] + (d ? " · " + court(d) : "") });
  }
  function brouillon(p) {
    var zone = el("textarea", { rows: 4, class: "dm-texte", "aria-label": "Message préparé pour " + p.nom, "data-auto": "1" }, [p.message || ""]);
    zone.addEventListener("change", function () { St.maj("prospects", p.id, { message: zone.value.trim() || null }); });
    var lire = function () { return zone.value.trim(); };
    return el("div", { class: "dm-brouillon" }, [
      el("div", { class: "dm-brouillon-haut" }, [el("span", { text: "Message préparé, à relire" }), puceCanaux(p)]),
      zone,
      el("div", { class: "rangee" }, [boutonEnvoi(p, lire),
        el("button", { type: "button", class: "btn-texte", disabled: !!M.prepare[p.id + "message"], onclick: function () { preparer(p, "message"); } }, [St.icone("fleche"), M.prepare[p.id + "message"] ? "Préparation…" : "Refaire"]),
        el("button", { type: "button", class: "btn-texte", onclick: function () { envoye(p); } }, [St.icone("valider"), "J'ai envoyé"]),
        el("span", { class: "aside dm-rien", text: "Rien ne part tout seul : c'est vous qui envoyez." })])
    ]);
  }
  function carte(p) {
    var prep = M.prepare[p.id + "message"];
    var action = p.message ? null : p.canal === "terrain" || p.canal === "telephone"
      ? el("button", { type: "button", class: "btn-texte dm-btn", disabled: !!prep, onclick: function () { preparer(p, "message"); } }, [prep ? "Préparation…" : p.canal === "terrain" ? "Préparer la visite" : "Préparer l'appel"])
      : el("button", { type: "button", class: "btn-plein dm-btn", disabled: !!prep, onclick: function () { preparer(p, "message"); } }, [prep ? "Préparation…" : "Préparer le message"]);
    return el("article", { class: "dm-carte" + (p.message ? " ouvert" : "") }, [
      initiales(p),
      el("div", { class: "dm-corps" }, [
        el("button", { type: "button", class: "dm-nom", onclick: function () { ouvrir(p); }, text: p.nom }),
        el("div", { class: "dm-ligne" }, [el("span", { text: [p.metier, p.ville].filter(Boolean).join(" · ") }), p.canal ? el("span", { class: "dm-canal", text: NOM_CANAL[p.canal] }) : null, etat(p),
          p.priorite === "A" ? el("span", { class: "dm-prio", title: "Priorité A", text: "A" }) : null]),
        p.accroche ? el("p", { class: "dm-accroche", text: "« " + p.accroche + " »" }) : null
      ]),
      el("div", { class: "dm-droite" }, [action, p.dernier_contact_le ? el("span", { class: "aside", text: "contacté le " + court(p.dernier_contact_le) }) : null]),
      p.message ? brouillon(p) : null
    ]);
  }
  function semaine() {
    var n = contactsSemaine(), rel = relancesDuJour(), retard = rel.filter(function (p) { return p.prochaine_action_le < auj(); }).length;
    var contactes = tous().filter(function (p) { return p.contacts > 0; }), rep = contactes.filter(function (p) { return ["premier-echange", "rendez-vous", "proposition", "signe"].indexOf(p.etape) >= 0; }).length;
    var rdv = tous().filter(function (p) { return p.etape === "rendez-vous"; }).length;
    var case_ = function (titre, grand, petit, jauge) { return el("div", {}, [el("small", { text: titre }), el("b", {}, [grand, petit ? el("em", { text: " " + petit }) : null]), jauge != null ? el("div", { class: "dm-jauge" }, [el("i", { style: { width: Math.min(100, jauge) + "%" } })]) : null]); };
    return el("div", { class: "dm-semaine" }, [
      case_("Nouveaux contacts cette semaine", String(n), "/ " + OBJECTIF, n / OBJECTIF * 100),
      case_("Ont répondu", String(rep), contactes.length ? Math.round(rep / contactes.length * 100) + " %" : ""),
      case_("Rendez-vous à venir", String(rdv)),
      case_("Relances du jour", String(rel.length), retard ? "dont " + retard + " en retard" : "")
    ]);
  }
  function blocCanaux() {
    var t = parCanal(), cles = Object.keys(t).sort(function (a, b) { return t[b].rdv - t[a].rdv || t[b].reponses - t[a].reponses || t[b].contacts - t[a].contacts; });
    return el("section", { class: "dm-bloc" }, [el("h2", { text: "Ce qui marche" }),
      cles.length ? el("table", { class: "dm-table" }, [el("thead", {}, [el("tr", {}, [el("th", { text: "Canal" }), el("th", { class: "n", text: "Contactés" }), el("th", { class: "n", text: "Réponses" }), el("th", { class: "n", text: "Rendez-vous" })])]),
        el("tbody", {}, cles.map(function (c) { return el("tr", {}, [el("td", { text: NOM_CANAL[c] || "Sans canal" }), el("td", { class: "n", text: String(t[c].contacts) }), el("td", { class: "n", text: String(t[c].reponses) }), el("td", { class: "n", text: String(t[c].rdv) })]); }))])
        : el("p", { class: "aside", text: "Les chiffres apparaîtront après les premiers « J'ai envoyé »." }),
      el("p", { class: "aside", text: "Comptés par le studio d'après vos clics, sans estimation." })]);
  }
  function blocRdv() {
    var l = tous().filter(function (p) { return p.etape === "rendez-vous"; }).sort(function (a, b) { return String(a.prochaine_action_le || "9").localeCompare(String(b.prochaine_action_le || "9")); });
    return el("section", { class: "dm-bloc" }, [el("h2", { text: "Rendez-vous" }),
      l.length ? el("div", {}, l.map(function (p) { return el("button", { type: "button", class: "dm-rdv", onclick: function () { ouvrir(p); } }, [el("span", { class: "dm-date", text: p.prochaine_action_le ? court(p.prochaine_action_le) : "à caler" }), el("span", { text: p.nom + (p.diagnostic ? " · diagnostic prêt" : " · diagnostic à préparer") })]); }))
        : el("p", { class: "aside", text: "Aucun rendez-vous pour l'instant." })]);
  }
  function blocLien() {
    var champ = el("input", { type: "url", placeholder: "https://…", "aria-label": "Lien du prospect" });
    return el("section", { class: "dm-bloc" }, [el("h2", { text: "Ajouter depuis un lien" }),
      el("p", { class: "aside", text: "Collez le lien d'un site, d'un compte Instagram, d'une page Facebook ou LinkedIn ou d'une fiche Google : la fiche est préremplie, vous la complétez." }),
      el("form", { class: "rangee dm-lien", onsubmit: function (ev) { ev.preventDefault(); depuisLien(champ.value.trim()); } }, [champ, el("button", { type: "submit", class: "btn-plein", text: "Ajouter" })])]);
  }
  function depuisLien(l) {
    if (!/^https?:\/\/\S+$/i.test(l)) { St.signaler("Collez une adresse qui commence par https://", true); return; }
    var p = { canal: "instagram" };
    if (/instagram\.com\//i.test(l)) { p.instagram = "@" + pseudo(l); p.nom = pseudo(l); p.canal = "instagram"; }
    else if (/(facebook\.com|fb\.com|m\.me)\//i.test(l)) { p.facebook = l.replace(/^http:/i, "https:"); p.canal = "facebook"; }
    else if (/linkedin\.com\//i.test(l)) { p.linkedin = l.replace(/^http:/i, "https:"); p.canal = "linkedin"; }
    else if (/google\.[a-z.]+\/maps|maps\.app\.goo\.gl|g\.page/i.test(l)) { p.fiche_google = l; p.canal = "google"; }
    else { p.site = l; p.canal = "email"; }
    var titre = St.X.demo || !p.site ? Promise.resolve({}) : Promise.race([St.appel("apercu-lien", { lien: l }), new Promise(function (r) { setTimeout(function () { r({}); }, 8000); })]).catch(function () { return {}; });
    titre.then(function (a) { p.nom = p.nom || (a.titre || "").split(/[|–-]/)[0].trim() || (a.site || ""); p.accroche = a.resume || null; p.source = "Lien collé : " + l.replace(/^https?:\/\//, "").slice(0, 80); editer(p); });
  }

  // ---------- Pages ----------
  function aujourdhui() {
    var rel = relancesDuJour().sort(function (a, b) { return String(a.prochaine_action_le).localeCompare(String(b.prochaine_action_le)); });
    var ordre = { A: 0, B: 1, C: 2 };
    var neufs = tous().filter(function (p) { return p.etape === "a-contacter"; }).sort(function (a, b) { return (ordre[a.priorite] || 1) - (ordre[b.priorite] || 1) || String(a.cree_le).localeCompare(String(b.cree_le)); });
    var prepares = neufs.filter(function (p) { return p.message; }), reste = neufs.filter(function (p) { return !p.message; });
    var liste = rel.concat(prepares).concat(reste.slice(0, Math.max(0, PAR_JOUR - rel.length - prepares.length)));
    return el("div", { class: "dm-deux" }, [
      el("div", { class: "dm-liste" }, [el("h2", { class: "dm-sous", text: "À faire aujourd'hui · " + liste.length }),
        liste.length ? el("div", { class: "dm-cartes" }, liste.map(carte)) : St.vide(tous().length ? "Rien à faire aujourd'hui : toutes les relances sont à jour." : "Aucun prospect pour l'instant. Ajoutez-en un, collez un lien ou importez une liste.",
          el("button", { type: "button", class: "btn-plein", onclick: function () { editer(); } }, [St.icone("plus"), "Nouveau prospect"])),
        neufs.length > liste.length - rel.length ? el("p", { class: "aside", text: (neufs.length - (liste.length - rel.length)) + " autres prospects à contacter attendent les jours suivants (" + PAR_JOUR + " par jour au plus, relances comprises)." }) : null]),
      el("aside", { class: "dm-cote" }, [blocCanaux(), blocRdv(), blocLien()])
    ]);
  }
  function suivi() {
    var l = tous().filter(function (p) { return !refuse(p) && p.etape !== "perdu"; });
    var cols = A.colonnes(ETAPES, l, "etape", function (p) {
      var retard = actif(p) && p.etape !== "a-contacter" && p.prochaine_action_le && p.prochaine_action_le < auj();
      return el("button", { type: "button", class: "carte-colonne" + (retard ? " retard" : ""), onclick: function () { ouvrir(p); } }, [el("b", { text: p.nom }),
        el("small", {}, [p.canal ? el("span", { class: "dm-canal", text: NOM_CANAL[p.canal] }) : null, p.ville || null]),
        p.prochaine_action ? el("span", { class: "extrait", text: p.prochaine_action + (p.prochaine_action_le ? " · " + court(p.prochaine_action_le) : "") }) : null,
        p.montant_mensuel ? el("span", { class: "extrait", text: A.euros(p.montant_mensuel) + " HT / mois" }) : null]);
    }, function (id, etape) { var p = tous().filter(function (x) { return x.id === id; })[0]; if (p) changerEtape(p, etape).then(function () { if (etape === "signe" && !p.espace_id) signe(p); St.dessiner(false); }); });
    return el("div", { class: "dm-suivi" }, [cols, el("p", { class: "aside", text: "Glissez une carte d'une colonne à l'autre. « Signé » propose de créer l'espace de la cliente." })]);
  }
  function liste(r, refus) {
    var q = sansAccent(r.query.q), canal = r.query.canal || "";
    var l = tous().filter(function (p) { return refus ? FINIS.slice(1).indexOf(p.etape) >= 0 : !refuse(p); })
      .filter(function (p) { return !canal || p.canal === canal; })
      .filter(function (p) { return !q || q.split(/\s+/).every(function (m) { return sansAccent([p.nom, p.metier, p.ville, p.contact, p.instagram, p.accroche, p.notes].join(" ")).indexOf(m) >= 0; }); })
      .sort(function (a, b) { return String(a.nom).localeCompare(String(b.nom), "fr"); });
    var champ = el("input", { type: "search", value: r.query.q || "", placeholder: "Rechercher un nom, une ville, un métier", "aria-label": "Rechercher un prospect" });
    champ.addEventListener("input", function () { var q2 = Object.assign({}, r.query, { q: champ.value }); if (!champ.value) delete q2.q; history.replaceState(null, "", "#demarchage?" + new URLSearchParams(q2)); r.query = q2; clearTimeout(M.minuteur); M.minuteur = setTimeout(function () { St.dessiner(false); setTimeout(function () { var c = document.querySelector(".dm-filtres input"); if (c) { c.focus(); c.setSelectionRange(c.value.length, c.value.length); } }, 0); }, 250); });
    var filtre = A.choix([["", "Tous les canaux"]].concat(CANAUX), canal, { nom: "Canal" });
    filtre.addEventListener("change", function () { var q2 = Object.assign({}, r.query, { canal: filtre.value }); if (!filtre.value) delete q2.canal; St.aller("demarchage?" + new URLSearchParams(q2)); });
    return el("div", { class: "dm-tous" }, [
      refus ? el("p", { class: "aside", text: "Ces personnes ont refusé ou ne sont plus à solliciter. Le studio refuse de préparer un message pour elles et vous prévient si vous les ajoutez à nouveau. On efface un prospect 3 ans après son dernier contact." }) : null,
      el("div", { class: "rangee dm-filtres" }, [champ, filtre]),
      l.length ? el("div", { class: "dm-table-defile" }, [el("table", { class: "dm-table" }, [
        el("thead", {}, [el("tr", {}, ["Nom", "Métier", "Ville", "Canal", "Priorité", "Étape", "Prochaine action"].map(function (t) { return el("th", { text: t }); }))]),
        el("tbody", {}, l.map(function (p) { return el("tr", { class: "dm-clic", tabindex: "0", onclick: function () { ouvrir(p); }, onkeydown: function (ev) { if (ev.key === "Enter") ouvrir(p); } }, [
          el("td", {}, [el("b", { text: p.nom })]), el("td", { text: p.metier || "" }), el("td", { text: p.ville || "" }), el("td", { text: NOM_CANAL[p.canal] || "" }), el("td", { text: p.priorite || "" }),
          el("td", { text: NOMS[p.etape] || p.etape }), el("td", { text: p.prochaine_action ? p.prochaine_action + (p.prochaine_action_le ? " · " + court(p.prochaine_action_le) : "") : "" })]); }))])])
        : St.vide(refus ? "Personne dans cette liste." : "Aucun prospect ne correspond.")
    ]);
  }

  V.demarchage = function (r) {
    var vue = ["aujourdhui", "suivi", "tous", "refus"].indexOf(r.query.vue) >= 0 ? r.query.vue : "aujourdhui";
    var enCours = tous().filter(function (p) { return actif(p) && p.etape !== "a-contacter"; }), potentiel = enCours.reduce(function (s, p) { return s + (+p.montant_mensuel || 0); }, 0);
    var nRefus = tous().filter(function (p) { return FINIS.slice(1).indexOf(p.etape) >= 0; }).length;
    var onglet = function (v, t) { return el("a", { href: "#demarchage" + (v === "aujourdhui" ? "" : "?vue=" + v), class: "dm-onglet" + (vue === v ? " actif" : ""), "aria-current": vue === v ? "page" : null, text: t }); };
    return el("div", { class: "vue-demarchage" }, [
      St.entete(null, "Démarchage", tous().length + " prospects · " + enCours.length + " en cours" + (potentiel ? " · " + A.euros(potentiel) + " HT par mois en discussion" : "") + ".",
        [el("button", { type: "button", class: "btn-texte", onclick: importer }, [St.icone("brief"), "Importer une liste"]),
          el("button", { type: "button", class: "btn-plein", onclick: function () { editer(); } }, [St.icone("plus"), "Nouveau prospect"])]),
      el("nav", { class: "dm-onglets", "aria-label": "Vues du démarchage" }, [onglet("aujourdhui", "Aujourd'hui"), onglet("suivi", "Suivi"), onglet("tous", "Tous les prospects · " + tous().filter(function (p) { return !refuse(p); }).length), onglet("refus", "Ne plus contacter · " + nRefus)]),
      vue === "aujourdhui" ? semaine() : null,
      vue === "aujourdhui" ? aujourdhui() : vue === "suivi" ? suivi() : liste(r, vue === "refus")
    ]);
  };
  V.prospects = function () { history.replaceState(null, "", "#demarchage?vue=suivi"); S.route.query = { vue: "suivi" }; return V.demarchage(S.route); };

  // ---------- Fiche d'un prospect ----------
  function doublon(p) {
    var n = sansAccent(p.nom), i = pseudo(p.instagram).toLowerCase(), m = String(p.email || "").toLowerCase();
    return tous().filter(function (x) { return x.id !== p.id && ((n && sansAccent(x.nom) === n) || (i && pseudo(x.instagram).toLowerCase() === i) || (m && String(x.email || "").toLowerCase() === m)); })[0];
  }
  function ouvrir(p) { editer(p); }
  function editer(p) {
    p = p || {};
    var neuf = !p.id, T = A.texte, champ = A.champ;
    var nom = T(p.nom, { aide: "Nom du commerce ou de la marque" }), contact = T(p.contact, { aide: "Prénom, fonction" }), metier = T(p.metier, { aide: "Institut de beauté, restaurant…" }), ville = T(p.ville, { aide: "Marcq-en-Barœul" });
    var canal = A.choix([["", "Choisir"]].concat(CANAUX), p.canal || "", { nom: "Canal" }), prio = A.choix([["A", "A : à contacter d'abord"], ["B", "B"], ["C", "C"]], p.priorite || "B", { nom: "Priorité" });
    var insta = T(p.instagram, { aide: "@compte" }), facebook = T(p.facebook, { type: "url", aide: "https://www.facebook.com/…" }), linkedin = T(p.linkedin, { type: "url", aide: "https://www.linkedin.com/…" }), site = T(p.site, { type: "url", aide: "https://…" }), fiche = T(p.fiche_google, { type: "url", aide: "Lien de la fiche Google" });
    var email = T(p.email, { type: "email", aide: "Adresse professionnelle publique" }), tel = T(p.telephone, { attrs: { inputmode: "tel" }, aide: "Numéro du commerce" });
    var source = T(p.source, { aide: "Site, fiche Google, recommandation de…" }), accroche = T(p.accroche, { lignes: 2, aide: "Le détail vrai qui servira d'accroche" }), notes = T(p.notes, { lignes: 2 });
    var action = T(p.prochaine_action, { aide: "Relance, rendez-vous…" }), le = el("input", { type: "date", value: p.prochaine_action_le || "", "aria-label": "Prochaine action le" });
    var montant = T(p.montant_mensuel, { type: "number", attrs: { min: 0, step: "10" } });
    var lire = function () {
      var v = function (x) { return x.value.trim() || null; };
      var o = { nom: nom.value.trim(), contact: v(contact), metier: v(metier), ville: v(ville), canal: canal.value || null, priorite: prio.value, instagram: insta.value.trim() ? "@" + pseudo(insta.value) : null,
        facebook: v(facebook), linkedin: v(linkedin), site: v(site), fiche_google: v(fiche), email: v(email), telephone: v(tel), source: v(source), accroche: v(accroche), notes: v(notes),
        prochaine_action: v(action), prochaine_action_le: le.value || null, montant_mensuel: montant.value ? +montant.value : null };
      if (o.facebook && !/^https:\/\/([a-z]+\.)?(facebook\.com|fb\.com|m\.me)\//i.test(o.facebook)) o.facebook = null;
      if (o.linkedin && !/^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(o.linkedin)) o.linkedin = null;
      ["site", "fiche_google"].forEach(function (k) { if (o[k] && !/^https?:\/\/\S+$/i.test(o[k])) o[k] = null; });
      return o;
    };
    var sauver = function () {
      if (!nom.value.trim()) { nom.focus(); return null; }
      var o = lire(), d = doublon(Object.assign({ id: p.id }, o));
      if (d && refuse(d)) { St.signaler(d.nom + " a demandé à ne plus être contacté : prospect non ajouté.", true); return null; }
      if (neuf && d && !confirm(d.nom + " est déjà dans vos prospects (" + (NOMS[d.etape] || d.etape) + "). L'ajouter quand même ?")) return null;
      return neuf ? St.creer("prospects", Object.assign({ etape: "a-contacter", historique: [{ le: auj(), type: "ajout", texte: "Ajouté" + (o.source ? " (" + o.source + ")" : "") }] }, o)) : St.maj("prospects", p.id, o);
    };
    var etapes = neuf ? null : el("div", { class: "dm-etapes", role: "group", "aria-label": "Étape" }, ETAPES.map(function (et) {
      var rang = ETAPES.map(function (x) { return x[0]; }), ici = p.etape === et[0], fait = rang.indexOf(p.etape) > rang.indexOf(et[0]) && rang.indexOf(et[0]) >= 0 && p.etape !== "pas-maintenant";
      return el("button", { type: "button", class: (ici ? "ici" : fait ? "fait" : ""), "aria-pressed": ici ? "true" : "false", text: et[1], onclick: function () {
        var s = sauver(); if (!s) return; s.then(function () { var x = tous().filter(function (y) { return y.id === p.id; })[0] || p; return changerEtape(x, et[0]); }).then(function () { document.querySelector("dialog[open]").close(); if (et[0] === "signe" && !p.espace_id) signe(p); St.dessiner(false); });
      } });
    }));
    var prep = function (quoi) {
      var s = sauver(); if (!s) return;
      s.then(function () { var x = tous().filter(function (y) { return y.id === p.id; })[0] || p; document.querySelector("dialog[open]").close(); preparer(x, quoi, function () { ouvrir(tous().filter(function (y) { return y.id === p.id; })[0]); }); });
    };
    var blocMessage = neuf || refuse(p) ? null : el("section", { class: "dm-fiche-bloc" }, [el("h3", { text: "Message préparé" }),
      p.message ? el("div", {}, [el("p", { class: "dm-pre", text: p.message }), el("div", { class: "rangee" }, [el("button", { type: "button", class: "btn-texte", onclick: function () { copier(p.message); } }, [St.icone("copier"), "Copier"]),
        el("button", { type: "button", class: "btn-texte", onclick: function () { prep("message"); } }, [St.icone("fleche"), "Refaire"]),
        el("button", { type: "button", class: "btn-texte", onclick: function () { document.querySelector("dialog[open]").close(); envoye(p); } }, [St.icone("valider"), "J'ai envoyé"])])])
        : el("button", { type: "button", class: "btn-texte", onclick: function () { prep("message"); } }, [St.icone("plus"), "Préparer le message (" + (NOM_CANAL[p.canal] || "Instagram") + ")"])]);
    var blocDiag = neuf || refuse(p) ? null : el("section", { class: "dm-fiche-bloc" }, [el("h3", { text: "Diagnostic offert" }),
      el("p", { class: "aside", text: "Préparé d'après la fiche et le site du prospect. L'IA ne voit ni Instagram ni la fiche Google : complétez les [à vérifier]." }),
      p.diagnostic ? el("div", {}, [el("p", { class: "dm-pre", text: p.diagnostic }), el("div", { class: "rangee" }, [
        el("button", { type: "button", class: "btn-texte", onclick: function () { A.imprimer("Diagnostic · " + p.nom, "<h1>" + A.echapper(p.nom) + "</h1><p style=\"color:#6F665E\">Diagnostic offert par Lili Rouzier, community manager · lilirouzier.com</p>" + A.echapper(p.diagnostic).split(/\n{2,}/).map(function (b) { var l = b.split("\n"); return "<h2 style=\"font-size:17px;margin-top:18px\">" + l[0] + "</h2><p>" + l.slice(1).join("<br>") + "</p>"; }).join("")); } }, [St.icone("brief"), "Imprimer ou PDF"]),
        el("button", { type: "button", class: "btn-texte", onclick: function () { copier(p.diagnostic); } }, [St.icone("copier"), "Copier"]),
        el("button", { type: "button", class: "btn-texte", onclick: function () { prep("diagnostic"); } }, [St.icone("fleche"), "Refaire"])])])
        : el("button", { type: "button", class: "btn-texte", onclick: function () { prep("diagnostic"); } }, [St.icone("plus"), "Préparer le diagnostic"])]);
    var historique = neuf || !histo(p).length ? null : el("section", { class: "dm-fiche-bloc" }, [el("h3", { text: "Historique" }),
      el("div", { class: "dm-fil" }, histo(p).slice().reverse().slice(0, 20).map(function (h) { return el("div", {}, [el("span", { class: "dm-date", text: court(h.le) }), el("span", { text: h.texte || "" })]); }))]);
    St.fenetre({ titre: neuf ? "Nouveau prospect" : p.nom, sous: neuf ? "Coordonnées professionnelles publiques seulement. Notez d'où elles viennent." : [NOMS[p.etape], p.contacts ? p.contacts + " prise" + (p.contacts > 1 ? "s" : "") + " de contact" : null].filter(Boolean).join(" · "), classe: "large dm-fiche", corps: [
      etapes,
      el("div", { class: "deux-colonnes" }, [champ("Nom", nom), champ("Interlocuteur", contact)]),
      el("div", { class: "deux-colonnes" }, [champ("Métier", metier), champ("Ville", ville)]),
      el("div", { class: "deux-colonnes" }, [champ("Canal", canal), champ("Priorité", prio)]),
      champ("Accroche", accroche),
      el("div", { class: "deux-colonnes" }, [champ("Instagram", insta), champ("Facebook", facebook)]),
      el("div", { class: "deux-colonnes" }, [champ("LinkedIn", linkedin), champ("Site", site)]),
      champ("Fiche Google", fiche),
      el("div", { class: "deux-colonnes" }, [champ("E-mail", email), champ("Téléphone", tel)]),
      el("div", { class: "deux-colonnes" }, [champ("Trouvé où", source, "Obligatoire pour la CNIL si vous lui écrivez"), champ("Montant mensuel HT visé", montant)]),
      el("div", { class: "deux-colonnes" }, [champ("Prochaine action", action), champ("Le", le)]),
      champ("Notes", notes),
      blocMessage, blocDiag, historique,
      neuf ? null : el("div", { class: "actions-ligne" }, [
        el("button", { type: "button", class: "btn-texte", onclick: function () { var s = sauver(); if (s) s.then(function (x) { document.querySelector("dialog[open]").close(); A.editerPiece("devis", { prospect_id: p.id, espace_id: p.espace_id || null, objet: "Accompagnement réseaux sociaux", lignes: [{ libelle: "Gestion des réseaux sociaux (mensuel)", quantite: 1, prix_ht: (x && x.montant_mensuel) || p.montant_mensuel || 0, tva: 20 }] }); }); } }, [St.icone("euro"), "Préparer un devis"]),
        !p.espace_id ? el("button", { type: "button", class: "btn-texte", onclick: function () { var s = sauver(); if (s) s.then(function () { document.querySelector("dialog[open]").close(); signe(tous().filter(function (y) { return y.id === p.id; })[0] || p); }); } }, [St.icone("plus"), "Signé : créer son espace"]) : null,
        p.etape !== "pas-maintenant" && actif(p) ? el("button", { type: "button", class: "btn-texte", onclick: function () { document.querySelector("dialog[open]").close(); changerEtape(p, "pas-maintenant").then(function () { St.dessiner(false); }); } }, [St.icone("horloge"), "Pas maintenant (3 mois)"]) : null,
        !refuse(p) ? el("button", { type: "button", class: "btn-texte danger", onclick: function () { document.querySelector("dialog[open]").close(); A.confirmer("Ne plus contacter " + p.nom + " ?", "Le message préparé et les relances sont effacés. Le studio refusera de préparer un message pour ce prospect.", "Ne plus contacter", function () { changerEtape(p, "ne-plus-contacter").then(function () { St.dessiner(false); }); }, true); } }, [St.icone("fermer"), "Ne plus contacter"])
          : el("button", { type: "button", class: "btn-texte", onclick: function () { document.querySelector("dialog[open]").close(); changerEtape(p, "a-contacter").then(function () { St.dessiner(false); }); } }, ["Retirer de la liste des refus"])
      ])
    ], actions: [neuf ? null : { texte: "Supprimer", danger: true, action: function (fermer) { fermer(); A.confirmer("Supprimer " + p.nom + " ?", refuse(p) ? "Attention : sans cette ligne, le studio ne saura plus que ce prospect a refusé d'être contacté." : "Le prospect et son historique seront définitivement effacés.", "Supprimer", function () { St.supprimer("prospects", { id: p.id }).then(function () { St.dessiner(false); }); }, true); } },
      { texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) { var s = sauver(); if (s) s.then(function () { fermer(); St.dessiner(false); }); } }].filter(Boolean) });
  }
  function signe(p) {
    if (!St.prospectSigne) return;
    A.confirmer(p.nom + " a signé ?", "Le studio crée son espace de cliente (nom, facturation) ; vous pourrez ensuite l'inviter.", "Créer son espace", function () { St.prospectSigne(p); });
  }

  // ---------- Import d'une liste (CSV : tableur, export) ----------
  var COLONNES = { nom: "nom", entreprise: "nom", commerce: "nom", metier: "metier", "métier": "metier", activite: "metier", ville: "ville", canal: "canal", priorite: "priorite", "priorité": "priorite",
    instagram: "instagram", facebook: "facebook", "page facebook": "facebook", linkedin: "linkedin", site: "site", "site web": "site", fiche_google: "fiche_google", "fiche google": "fiche_google", google: "fiche_google", email: "email", "e-mail": "email", mail: "email",
    telephone: "telephone", "téléphone": "telephone", tel: "telephone", contact: "contact", interlocuteur: "contact", source: "source", "trouvé où": "source", accroche: "accroche", notes: "notes", note: "notes" };
  function lireCsv(texte) {
    var sep = (texte.split("\n")[0].match(/;/g) || []).length >= (texte.split("\n")[0].match(/,/g) || []).length ? ";" : ",";
    var lignes = [], l = [], c = "", g = false;
    for (var i = 0; i < texte.length; i++) {
      var ch = texte[i];
      if (g) { if (ch === '"' && texte[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') g = false; else c += ch; continue; }
      if (ch === '"') g = true; else if (ch === sep) { l.push(c); c = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && texte[i + 1] === "\n") i++; l.push(c); c = ""; if (l.some(function (x) { return x.trim(); })) lignes.push(l); l = []; } else c += ch;
    }
    l.push(c); if (l.some(function (x) { return x.trim(); })) lignes.push(l);
    if (!lignes.length) return [];
    var tete = lignes[0].map(function (h) { return COLONNES[sansAccent(h).replace(/\s+/g, " ")] || COLONNES[h.trim().toLowerCase()] || null; });
    return lignes.slice(1).map(function (r) { var o = {}; tete.forEach(function (k, j) { if (k && r[j] != null && String(r[j]).trim()) o[k] = String(r[j]).trim(); }); return o; }).filter(function (o) { return o.nom; });
  }
  function importer() {
    var zone = el("textarea", { rows: 8, placeholder: "nom;metier;ville;canal;priorite;instagram;site;telephone;source;accroche", "aria-label": "Liste à coller" });
    var fichier = el("input", { type: "file", accept: ".csv,text/csv,text/plain", "aria-label": "Fichier CSV" });
    fichier.addEventListener("change", function () { var f = fichier.files[0]; if (f) f.text().then(function (t) { zone.value = t; }); });
    St.fenetre({ titre: "Importer une liste", sous: "Un fichier CSV (export d'un tableur) ou un tableau collé. Première ligne : les noms des colonnes. Les doublons et les refus sont ignorés.", classe: "large", corps: [fichier, zone,
      el("p", { class: "aside", text: "Colonnes reconnues : nom, métier, ville, canal (instagram, facebook, linkedin, email, telephone, terrain, google, recommandation, partenaire, reseau), priorité (A, B, C), instagram, facebook, linkedin, site, fiche google, email, téléphone, contact, source, accroche, notes." })],
      actions: [{ texte: "Annuler" }, { texte: "Importer", principal: true, action: function (fermer) {
        var lignes = lireCsv(zone.value.replace(/\t/g, ";")), ajouts = [], ignores = 0;
        lignes.forEach(function (o) {
          if (o.canal) o.canal = CANAUX.map(function (x) { return x[0]; }).indexOf(sansAccent(o.canal)) >= 0 ? sansAccent(o.canal) : null;
          o.priorite = ["A", "B", "C"].indexOf(String(o.priorite || "").toUpperCase()) >= 0 ? String(o.priorite).toUpperCase() : "B";
          if (o.instagram) o.instagram = "@" + pseudo(o.instagram);
          ["site", "fiche_google"].forEach(function (k) { if (o[k] && !/^https?:\/\/\S+$/i.test(o[k])) o[k] = /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(o[k]) && k === "site" ? "https://" + o[k] : null; });
          if (o.facebook) { o.facebook = o.facebook.replace(/^http:/i, "https:"); if (!/^https:\/\//i.test(o.facebook)) o.facebook = "https://" + o.facebook; if (!/^https:\/\/([a-z]+\.)?(facebook\.com|fb\.com|m\.me)\//i.test(o.facebook)) o.facebook = null; }
          if (o.linkedin && !/^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(o.linkedin)) o.linkedin = null;
          if (doublon(o) || ajouts.some(function (x) { return sansAccent(x.nom) === sansAccent(o.nom); })) { ignores++; return; }
          ajouts.push(Object.assign({ etape: "a-contacter", historique: [{ le: auj(), type: "ajout", texte: "Importé" + (o.source ? " (" + o.source + ")" : "") }] }, o));
        });
        if (!ajouts.length) { St.signaler(lignes.length ? "Rien à importer : tout est déjà là ou refusé." : "Aucune ligne lisible : vérifiez la première ligne (noms des colonnes).", true); return; }
        fermer();
        ajouts.reduce(function (pr, o) { return pr.then(function () { return St.creer("prospects", o); }); }, Promise.resolve())
          .then(function () { St.signaler(ajouts.length + " prospect" + (ajouts.length > 1 ? "s" : "") + " importé" + (ajouts.length > 1 ? "s" : "") + (ignores ? ", " + ignores + " ignoré" + (ignores > 1 ? "s" : "") + " (doublons ou refus)" : "")); St.dessiner(false); },
            function (e) { St.signaler("Import interrompu : " + e.message, true); St.dessiner(false); });
      } }] });
  }
  St.editerProspect = function (x) { editer(x); };   // recherche, liens des autres pages
  St.lireCsvProspects = lireCsv;   // pour vérifier l'import sans écran
})(window.Studio);

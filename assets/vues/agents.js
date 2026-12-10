/* Les agents de Lili (04/12/2026, plan des besoins de Lili, étapes 3 et 4).
   Onglet « Agents et dépenses IA » de Réglages (#reglages?onglet=agents ; ancienne adresse #agents redirigée) : les légendes préparées la nuit (à reprendre, refaire ou écarter), chaque agent (ce qu'il fait, quand,
   son dernier passage, le couper ou le lancer tout de suite) et le journal de leurs passages.
   Bloc « Vos agents » d'Aujourd'hui (St.blocAgents) et encadré de la fiche d'une étiquette (St.blocProposition).
   Règle : un agent prépare, Lili décide. Rien n'est envoyé, validé ni publié par un agent. Lili seule. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;
  var AGENTS = [
    { id: "legendes", nom: "Les légendes", quand: "Chaque nuit, vers 3 h", fait: "Prépare la légende de chaque étiquette (publication, story, événement Facebook, photo de couverture) des 10 prochains jours qui n'en a pas encore, dans le ton de chaque cliente, et choisit dans sa médiathèque la photo qui convient quand il n'y a pas encore de visuel.", icone: "plume", lancer: function () { return St.appel("legendes", { action: "passage" }); }, reglage: ["agents", "legendes"] },
    { id: "calendrier", nom: "Le calendrier", quand: "Chaque lundi, tôt le matin", fait: "Regarde le rythme habituel de chaque cliente et ce qui est déjà prévu sur les 3 semaines suivantes, puis propose les publications qui manquent : date, heure, format, légende et photo de sa médiathèque. Elles arrivent en idées, invisibles pour la cliente.", icone: "calendrier", lancer: function () { return St.appel("legendes", { action: "planifier" }); }, reglage: ["agents", "calendrier"] },
    { id: "veille", nom: "La veille", quand: "Toutes les deux semaines, la nuit", fait: "Cherche sur le web, pour chaque cliente, des liens récents en rapport avec ses sujets (son métier, sa ville, ses concurrents, les tendances des réseaux, l'actualité du Super Daily) et note pour chacun l'idée à reprendre. Ils arrivent dans la rubrique Veille de la cliente, invisibles pour elle.", icone: "oeil", lancer: function () { return St.appel("veille", { action: "passage" }); }, reglage: ["agents", "veille"] },
    { id: "actus", nom: "Les actus des réseaux", quand: "Chaque semaine, la nuit", fait: "Lit les derniers épisodes du Super Daily (l'actualité des réseaux sociaux) et cherche les tendances du moment sur Instagram, TikTok et les autres réseaux : nouveautés des plateformes, formats, sons, sujets qui marchent. Pour chacune, ce que vous pouvez en faire et les clientes à qui elle irait. À relire dans Idées de l'IA, puis gardées dans Actualités.", icone: "etincelle", lancer: function () { return St.appel("veille", { action: "actus" }); }, reglage: ["agents", "actus"], lien: "#actualites", passages: "veille" },
    { id: "reponses", nom: "Les réponses", quand: "Toutes les 15 minutes", fait: "Relève les commentaires et messages privés reçus sur Instagram et Facebook par chaque cliente, et prépare une réponse dans le ton de sa marque. Vous relisez et envoyez d'un clic ; rien ne part sans vous.", icone: "commentaire", lancer: function () { return St.appel("reponses", { action: "passage" }); }, reglage: ["agents", "reponses"], lien: "#reponses" },
    { id: "laboratoire", nom: "Le Laboratoire", quand: "À votre demande", fait: "Monte vos réels et retouche vos photos à partir de votre consigne et de la médiathèque de la cliente : choix des plans, rythme, accroche, textes à l'écran, lumière, cadrage par réseau, légende. Vous corrigez puis vous exportez ; rien n'est publié sans vous.", icone: "fiole", lien: "#laboratoire", reglage: ["agents", "laboratoire"] },
    { id: "retouche", nom: "La retouche par IA", quand: "À votre demande", fait: "Dans le Laboratoire, outil « Retouche IA » : vous écrivez ce qu'il faut changer (retirer un objet, changer le fond, éclairer un visage) et l'IA redessine la photo, avec ChatGPT (environ 0,09 $) ou MAI-Image de Microsoft (environ 0,05 $). Le résultat est rangé dans la médiathèque, l'original ne bouge pas. 4 $ par mois au plus, dans le budget IA du studio. La photo part chez OpenAI ou chez fal.ai le temps de la retouche.", icone: "mediatheque", lien: "#laboratoire", reglage: ["agents", "retouche"] },
    { id: "semaine", nom: "Les semaines programmées", quand: "À votre demande", fait: "Dans le Laboratoire, vous donnez un thème : il prépare une semaine complète pour une cliente (stories chaque jour, publications du fil) avec légendes, contenu et photos de sa médiathèque, ou un plan de campagne d'un thème par semaine. Tout arrive en idées, invisibles pour la cliente, jusqu'à ce que vous gardiez la semaine.", icone: "calendrier", lien: "#laboratoire", reglage: ["agents", "laboratoire"] },
    { id: "tri-mails", nom: "Le tri des mails", quand: "Toutes les 15 minutes", fait: "Range vos nouveaux mails avec des libellés (Clientes, Factures, Administratif, Réseaux sociaux). Ils restent dans la boîte de réception ; les publicités vont à la corbeille de Gmail (30 jours).", icone: "etiquette", lancer: function () { return St.appel("tri-mails", { action: "trier" }); }, reglage: ["tri_mails"] },
    { id: "statistiques", nom: "Les statistiques", quand: "Toutes les heures", fait: "Relève les chiffres Instagram et Facebook de chaque cliente, et prépare le rapport du mois le 1er (il reste privé tant que vous ne le partagez pas).", icone: "rapports", lancer: function () { return St.appel("statistiques", { action: "actualiser" }); }, lien: "#statistiques" },
    { id: "brief-du-jour", nom: "Le brief du jour", quand: "Chaque matin, vers 6 h", fait: "Résume votre journée : publications, commentaires, tâches.", icone: "soleil", lancer: function () { return St.appel("brief-du-jour", {}); } },
    { id: "rappels-compta", nom: "Les rappels URSSAF et TVA", quand: "Chaque matin, vers 7 h", fait: "Vous prévient 7 jours puis 1 jour avant chaque déclaration, avec le montant estimé.", icone: "euro", lien: "#compta" },
    { id: "corbeille", nom: "La corbeille", quand: "Chaque nuit, vers 4 h", fait: "Efface pour de bon les publications et les fichiers mis à la corbeille il y a plus de 30 jours, comme le promet la page de confidentialité. Un fichier encore utilisé par une publication est gardé.", icone: "corbeille" }
  ];
  function reglage(cle) { return ((S.reglages.filter(function (r) { return r.cle === cle; })[0] || {}).valeur) || {}; }
  function actif(a) {
    if (!a.reglage) return true;
    var v = reglage(a.reglage[0]); if (a.reglage[1]) v = v[a.reglage[1]] || {};
    return v.actif !== false;
  }
  function basculer(a, on) {
    if (a.id === "tri-mails" && St.basculerTriMails) return St.basculerTriMails(on).then(function () { St.dessiner(false); });
    var v = Object.assign({}, reglage(a.reglage[0])); v[a.reglage[1]] = Object.assign({}, v[a.reglage[1]] || {}, { actif: on });
    return St.enregistrer("reglages", { cle: a.reglage[0], valeur: v, modifie_le: new Date().toISOString() })
      .then(function () { St.signaler(on ? a.nom + " : en route" : a.nom + " : coupé"); St.dessiner(false); });
  }
  // Les actus des réseaux sont notées sous l'agent « veille » avec details.actus
  function estActus(x) { return x.agent === "veille" && !!(x.details && x.details.actus) && !(x.details.clientes > 0); }
  function passagesDe(id) { return (S.passages || []).filter(function (x) { return id === "actus" ? estActus(x) : x.agent === id && !(id === "veille" && estActus(x)); }).sort(function (a, b) { return String(b.debut).localeCompare(String(a.debut)); }); }
  // Une proposition sert encore si elle apporte une légende à une étiquette qui n'en a pas, ou des visuels à une étiquette sans visuel
  function utile(x) {
    var p = St.publication(x.publication_id);
    if (x.statut !== "proposee" || !p || p.corbeille_le) return false;
    return (x.texte && !String(p.legende || "").trim()) || ((x.media_ids || []).some(St.media) && !St.mediasDe(p.id).length) || (x.script && !String(p.script || "").trim());
  }
  // Formats qui ont un contenu à créer (texte des visuels, déroulé, texte de la story), comme dans la fonction « legendes »
  var AVEC_CONTENU = ["carrousel", "reel", "video", "story", "post"];
  function libelleContenu(format) { return { carrousel: "Texte des visuels", reel: "Déroulé du reel", video: "Déroulé de la vidéo", story: "Texte et sticker de la story" }[format] || "Texte sur le visuel"; }
  St.libelleContenu = libelleContenu;
  St.propositionUtile = utile;
  function aRelire() {
    return (S.propositions || []).filter(utile)
      .sort(function (a, b) { var pa = St.publication(a.publication_id), pb = St.publication(b.publication_id); return String(pa.date_prevue || "").localeCompare(String(pb.date_prevue || "")); });
  }
  // Publications proposées par l'agent du calendrier, pas encore gardées ni écartées
  function proposeesCalendrier() {
    return S.publications.filter(function (p) { return !p.corbeille_le && p.statut === "idee" && (p.etiquettes || []).indexOf("agent-calendrier") >= 0 && St.espace(p.espace_id); })
      .sort(function (a, b) { return String(a.date_prevue || "").localeCompare(String(b.date_prevue || "")); });
  }
  St.proposeesCalendrier = proposeesCalendrier;
  function garderPub(p) {
    return St.maj("publications", p.id, { etiquettes: (p.etiquettes || []).filter(function (x) { return x !== "agent-calendrier"; }), statut: "en-creation" })
      .then(function () { St.signaler("Gardée : elle passe en création"); St.dessiner(false); });
  }
  function ecarterPub(p) {
    return St.maj("publications", p.id, { corbeille_le: new Date().toISOString() }).then(function () { St.signaler("Mise à la corbeille (30 jours)"); St.dessiner(false); });
  }
  function cartePub(p) {
    var e = St.espace(p.espace_id) || {}, ms = St.mediasDe(p.id);
    return el("article", { class: "prop-carte cal-carte", style: { "--c": e.couleur || "#1E1A17", "--cf": St.foncee(e.couleur || "#1E1A17") } }, [
      el("header", { class: "prop-tete" }, [St.logoEspace(e, "petit"), el("a", { href: "#p/" + p.id }, [el("b", { text: p.titre || "Sans titre" }),
        el("small", { text: [e.nom, St.FORMATS[p.format] || p.format, (p.reseaux || []).map(function (r) { return (St.RESEAUX[r] || {}).nom || r; }).join(", "), p.date_prevue ? St.quand(p.date_prevue) + " à " + St.hm(p.date_prevue) : null].filter(Boolean).join(" · ") })])]),
      ms.length ? el("div", { class: "prop-vignettes" }, ms.slice(0, 4).map(function (m) { return el("span", { class: "prop-vignette" }, [St.image(m, {})]); })) : null,
      p.legende ? el("p", { class: "agent-legende", text: p.legende }) : null,
      el("footer", { class: "prop-actions" }, [
        el("button", { type: "button", class: "btn-plein petit", onclick: function () { garderPub(p); } }, [St.icone("valider"), "Garder"]),
        el("button", { type: "button", class: "btn-texte petit", onclick: function () { St.modifierIdee(p); } }, [St.icone("crayon"), "Modifier"]),
        el("a", { class: "btn-texte petit", href: "#p/" + p.id, text: "Fiche complète" }),
        el("button", { type: "button", class: "btn-texte petit", text: "Écarter", onclick: function () { ecarterPub(p); } })])]);
  }
  // ---------- Idées proposées par l'IA : tout se modifie avant de les garder (09/12/2026, demande d'Antonin) ----------
  // Idée de l'IA = publication encore en « idée » créée par l'agent du calendrier, une semaine programmée, le Laboratoire
  // ou l'assistant (outil creer_brouillon, étiquette « assistant », ajoutée le 10/12/2026 : ses brouillons échappaient au tri).
  var ORIGINES = { "agent-calendrier": "l'agent du calendrier", "agent-semaine": "une semaine programmée du Laboratoire", "laboratoire": "le Laboratoire", "assistant": "l'assistant" };
  function origineIdee(p) { var t = (p.etiquettes || []).filter(function (x) { return ORIGINES[x]; })[0]; return p.statut === "idee" && !p.corbeille_le && t ? ORIGINES[t] : null; }
  St.ideeAgent = origineIdee;
  function garderIdee(p) {
    return St.maj("publications", p.id, { statut: "en-creation", etiquettes: (p.etiquettes || []).filter(function (x) { return x !== "agent-calendrier" && x !== "agent-semaine" && x !== "assistant"; }) })
      .then(function () { St.signaler("Gardée : elle passe en création"); });
  }
  St.garderIdee = garderIdee;
  // Fenêtre « Modifier » : titre, jour et heure, format, réseaux, visuels, légende, contenu, hashtags.
  // Rien n'est enregistré avant « Enregistrer » ; « Enregistrer et garder » la passe aussi en création.
  St.modifierIdee = function (p, apres) {
    apres = apres || function () { St.dessiner(false); };
    var e = St.espace(p.espace_id) || {};
    var titre = el("input", { type: "text", value: p.titre || "", maxlength: 140, "aria-label": "Titre" });
    var jour = el("input", { type: "date", value: p.date_prevue ? St.iso(p.date_prevue) : "", "aria-label": "Jour" });
    var heure = el("input", { type: "time", step: 300, value: p.date_prevue ? St.hm(p.date_prevue) : "", "aria-label": "Heure" });
    var format = el("select", { "aria-label": "Format" }, Object.keys(St.FORMATS).map(function (x) { return el("option", { value: x, selected: p.format === x, text: St.FORMATS[x] }); }));
    var reseaux = (p.reseaux || []).slice();
    var choixReseaux = el("div", { class: "choix-multiples", role: "group", "aria-label": "Réseaux" }, Object.keys(St.RESEAUX).map(function (x) {
      var b = el("button", { type: "button", class: "choix r-" + x, "aria-pressed": reseaux.indexOf(x) >= 0 ? "true" : "false", onclick: function () {
        var k = reseaux.indexOf(x); if (k >= 0) { if (reseaux.length === 1) return St.signaler("Gardez au moins un réseau.", true); reseaux.splice(k, 1); } else reseaux.push(x);
        b.setAttribute("aria-pressed", reseaux.indexOf(x) >= 0 ? "true" : "false");
      } }, [(St.RESEAUX[x] || {}).nom || x]);
      return b;
    }));
    var legende = el("textarea", { rows: 6, "aria-label": "Légende", placeholder: "La légende, telle qu'elle sera publiée…" }); legende.value = p.legende || "";
    var contenu = el("textarea", { rows: 4, "aria-label": "Contenu", placeholder: "Texte des visuels, déroulé, texte et sticker de la story…" }); contenu.value = p.script || "";
    var titreContenu = el("h4", { text: libelleContenu(p.format) });
    var blocContenu = el("div", { class: "idee-partie" }, [titreContenu, contenu]);
    function majContenu() { titreContenu.textContent = libelleContenu(format.value); blocContenu.hidden = AVEC_CONTENU.indexOf(format.value) < 0 && !contenu.value.trim(); }
    format.addEventListener("change", majContenu); majContenu();
    var tags = el("input", { type: "text", "aria-label": "Hashtags", placeholder: "#lille #coulisses", value: (p.hashtags || []).map(function (h) { return "#" + h; }).join(" ") });
    var visuels = St.mediasDe(p.id).map(function (m) { return m.id; }), avant = visuels.join(",");
    var zoneVisuels = el("div", { class: "idee-visuels" });
    function peindreVisuels() {
      zoneVisuels.textContent = "";
      zoneVisuels.appendChild(el("div", { class: "prop-vignettes" }, visuels.filter(St.media).map(function (id, i) {
        return el("span", { class: "prop-vignette idee-vignette" }, [St.image(St.media(id), {}),
          el("button", { type: "button", class: "idee-retirer", "aria-label": "Retirer ce visuel", title: "Retirer ce visuel", onclick: function () { visuels.splice(i, 1); peindreVisuels(); } }, [St.icone("fermer")])]);
      })));
      if (!visuels.length) zoneVisuels.appendChild(el("p", { class: "aide", text: "Pas de visuel pour l'instant." }));
      zoneVisuels.appendChild(el("button", { type: "button", class: "btn-texte petit", onclick: function () {
        St.choisirVisuels(p.espace_id, visuels, function (ids) { visuels = ids.slice(); peindreVisuels(); }, "Visuels de « " + (titre.value || "l'idée") + " »");
      } }, [St.icone("mediatheque"), visuels.length ? "Changer les visuels" : "Choisir dans la médiathèque"]));
    }
    peindreVisuels();
    function champs() {
      var c = {}, t = titre.value.trim(), lg = legende.value, sc = contenu.value;
      if (t !== (p.titre || "")) c.titre = t;
      if (format.value !== p.format) c.format = format.value;
      if (reseaux.join(",") !== (p.reseaux || []).join(",")) c.reseaux = reseaux.slice();
      if (lg !== (p.legende || "")) c.legende = lg;
      if (sc !== (p.script || "")) c.script = sc;
      var h = tags.value.split(/[\s,]+/).map(function (x) { return x.replace(/^#/, ""); }).filter(Boolean);
      if (h.join(" ") !== (p.hashtags || []).join(" ")) c.hashtags = h;
      var d = null;
      if (jour.value) { var hh = heure.value || ((e.heures_defaut || {})[reseaux[0]] || St.HEURES[format.value === "story" ? "story" : reseaux[0]] || "12:30"); d = new Date(jour.value + "T" + hh + ":00").toISOString(); }
      if (d !== (p.date_prevue ? new Date(p.date_prevue).toISOString() : null)) c.date_prevue = d;
      return c;
    }
    function enregistrer(f, garder) {
      var c = champs();
      return (Object.keys(c).length ? St.maj("publications", p.id, c) : Promise.resolve())
        .then(function () { return visuels.join(",") !== avant ? St.lierMedias(p, visuels) : null; })
        .then(function () { return garder ? garderIdee(p) : St.signaler("Modifications enregistrées"); })
        .then(function () { f(); apres(); }, function (x) { St.signaler("Non enregistré : " + ((x && x.message) || x), true); });
    }
    var orig = origineIdee(p);
    St.fenetre({ titre: "Modifier l'idée", classe: "large idee-fenetre", sous: (e.nom ? e.nom + ". " : "") + (orig ? "Proposée par " + orig + ". " : "") + "Changez tout ce qui ne vous plaît pas ; rien n'est visible par la cliente tant que vous ne la gardez pas.",
      corps: [
        el("label", { class: "idee-champ" }, [el("span", { text: "Titre" }), titre]),
        el("div", { class: "idee-ligne" }, [
          el("label", { class: "idee-champ" }, [el("span", { text: "Jour" }), jour]),
          el("label", { class: "idee-champ" }, [el("span", { text: "Heure" }), heure]),
          el("label", { class: "idee-champ" }, [el("span", { text: "Format" }), format])]),
        el("div", { class: "idee-champ" }, [el("span", { text: "Réseaux" }), choixReseaux]),
        el("div", { class: "idee-champ" }, [el("span", { text: "Visuels" }), zoneVisuels]),
        el("label", { class: "idee-champ" }, [el("span", { text: "Légende" }), legende]),
        blocContenu,
        el("label", { class: "idee-champ" }, [el("span", { text: "Hashtags" }), tags]),
        el("p", { class: "aide" }, ["Pour poser du texte ou des stickers sur les visuels, recadrer ou ajouter une note : ", el("a", { href: "#p/" + p.id, onclick: function () { var d = document.querySelector("dialog.idee-fenetre"); if (d) d.close(); }, text: "ouvrir la fiche complète" }), "."])],
      actions: [{ texte: "Annuler" },
        orig ? { texte: "Enregistrer", action: function (f) { enregistrer(f, false); } } : null,
        { texte: orig ? "Enregistrer et garder" : "Enregistrer", principal: true, action: function (f) { enregistrer(f, !!orig); } }].filter(Boolean) });
  };
  // Bandeau en tête de la fiche d'une idée de l'IA (publication.js)
  St.bandeauIdee = function (p, apres) {
    var orig = St.estLili && St.estLili() ? origineIdee(p) : null; if (!orig) return null;
    return el("div", { class: "idee-bandeau" }, [
      el("p", {}, [el("b", { text: "Idée proposée par " + orig + "." }), " Tout se modifie ici : titre, date, réseaux, format, visuels, légende, contenu, hashtags. Rien n'est visible par la cliente tant que vous ne la gardez pas."]),
      el("div", { class: "rangee" }, [
        el("button", { type: "button", class: "btn-plein petit", onclick: function () { garderIdee(p).then(apres); } }, [St.icone("valider"), "Garder"]),
        el("button", { type: "button", class: "btn-texte petit", text: "Écarter", onclick: function () {
          if (!confirm("Mettre cette idée à la corbeille (30 jours) ?")) return;
          St.maj("publications", p.id, { corbeille_le: new Date().toISOString() }).then(function () { St.signaler("Mise à la corbeille (30 jours)"); if (St.revenir) St.revenir(); else history.back(); });
        } })])]);
  };

  function propositionDe(pid) { return (S.propositions || []).filter(function (x) { return x.publication_id === pid && x.statut === "proposee"; })[0] || null; }

  // ---------- Gestes sur une proposition ----------
  function utiliser(x, texte, visuels, apres, contenu, tags) {
    var p = St.publication(x.publication_id); if (!p) return;
    var t = x.texte ? String(texte != null ? texte : x.texte).trim() : "";
    var c = x.script ? String(contenu != null ? contenu : x.script).trim() : "";
    if (t && String(p.legende || "").trim() && !confirm("Cette étiquette a déjà une légende. La remplacer par celle de l'agent ?")) return;
    if (c && String(p.script || "").trim() && !confirm("Cette étiquette a déjà un contenu. Le remplacer par celui de l'agent ?")) return;
    if (visuels.length && St.mediasDe(p.id).length && !confirm("Cette étiquette a déjà des visuels. Les remplacer par ceux de l'agent ?")) return;
    var h = tags != null ? String(tags).split(/[\s,]+/).map(function (y) { return y.replace(/^#/, ""); }).filter(Boolean) : (x.hashtags || []);
    var champs = {}; if (t) { champs.legende = t; if (!(p.hashtags || []).length && h.length) champs.hashtags = h.slice(); }
    if (c) champs.script = c;
    return (Object.keys(champs).length ? St.maj("publications", p.id, champs) : Promise.resolve())
      .then(function () { return visuels.length && St.lierMedias ? St.lierMedias(p, visuels) : null; })
      .then(function () { return St.maj("propositions_legende", x.id, { statut: "retenue", traitee_le: new Date().toISOString() }); })
      .then(function () { var quoi = [t ? "légende" : null, c ? "contenu" : null, visuels.length ? "visuels" : null].filter(Boolean); St.signaler((quoi.length ? quoi.join(", ").replace(/^./, function (l) { return l.toUpperCase(); }) + " repris" : "Rien à reprendre") + " : relisez l'étiquette"); (apres || function () { St.dessiner(false); })(); });
  }
  function ecarter(x, apres) {
    return St.maj("propositions_legende", x.id, { statut: "ecartee", traitee_le: new Date().toISOString() }).then(function () { St.signaler("Proposition écartée"); (apres || function () { St.dessiner(false); })(); });
  }
  // Lien externe ou texte collé par Lili (10/12/2026, demandes d'Antonin) : l'agent lit la page, ou le texte, et écrit
  // la légende d'après lui. Un seul champ : une adresse sans espace = un lien, le reste = un texte.
  // Gardé le temps de la session, par étiquette, pour le retrouver après « Refaire ».
  var liensCartes = {};
  function estLien(v) { v = String(v || "").trim(); return !!v && !/\s/.test(v) && (/^https?:\/\//i.test(v) || /^[\w-]+(\.[\w-]+)+(\/|$)/.test(v)); }
  function lienValide(v) {
    v = String(v || "").trim(); if (!v) return "";
    if (!/^https?:\/\//i.test(v)) v = "https://" + v;
    try { var u = new URL(v); return /\./.test(u.hostname) ? u.toString() : null; } catch (e) { return null; }
  }
  // Ce que le champ donne à l'agent : {lien}, {texte}, {} (vide) ou {erreur}
  function sourceDe(v) {
    v = String(v || "").trim(); if (!v) return {};
    if (estLien(v)) { var l = lienValide(v); return l ? { lien: l } : { erreur: "Ce lien n'est pas une adresse de page web valable" }; }
    if (v.length < 30) return { erreur: "Texte trop court : collez le texte de l'annonce, de l'article ou du message" };
    return { texte: v.slice(0, 12000) };
  }
  // Consigne de Lili pour l'IA (10/12/2026, demande d'Antonin : « préciser à l'IA là où je veux en venir ») :
  // second champ, facultatif, sous le lien ou texte ; gardé le temps de la session, par étiquette.
  var consignesCartes = {};
  function champConsigne(pid) {
    var c = el("textarea", { class: "prop-lien-champ prop-consigne-champ", rows: "1", "aria-label": "Votre consigne pour l'IA",
      placeholder: "Votre consigne pour l'IA (facultatif) : angle, ton, longueur, ce qu'il faut mettre en avant…" });
    c.value = consignesCartes[pid] || "";
    function maj() { consignesCartes[pid] = c.value.trim(); c.style.height = "auto"; c.style.height = Math.min(220, c.scrollHeight) + "px"; }
    c.addEventListener("input", maj); setTimeout(maj, 0);
    return c;
  }
  function ligneConsigne(champ) { return el("label", { class: "prop-lien-ligne prop-consigne-ligne" }, [St.icone("plume"), champ.consigne]); }
  function rienASuivre(champ) { return !champ.value.trim() && !(champ.consigne && champ.consigne.value.trim()); }
  var LIBELLES = { vide: "Rédiger la légende", lien: "Rédiger la légende d'après ce lien", texte: "Rédiger la légende d'après ce texte" };
  function champLien(pid, bouton, aussi) {
    var champ = el("textarea", { class: "prop-lien-champ", rows: "1", autocomplete: "off", spellcheck: "false", "aria-label": "Lien ou texte pour l'agent",
      placeholder: "Coller un lien (article, actualité, site de la cliente) ou un texte" });
    champ.value = liensCartes[pid] || "";
    function maj() {
      var v = champ.value.trim(); liensCartes[pid] = v;
      champ.style.height = "auto"; champ.style.height = Math.min(220, champ.scrollHeight) + "px";
      champ.classList.toggle("texte", !!v && !estLien(v));
      if (bouton) bouton.lastChild.textContent = !v ? bouton.dataset.sansLien : estLien(v) ? bouton.dataset.avecLien : bouton.dataset.avecTexte;
      (aussi || []).forEach(function (b) { b.lastChild.textContent = !v ? LIBELLES.vide : estLien(v) ? LIBELLES.lien : LIBELLES.texte; });
    }
    champ.addEventListener("input", maj);
    champ.addEventListener("keydown", function (ev) {
      // Entrée envoie un lien ; dans un texte, Entrée va à la ligne et Cmd / Ctrl + Entrée envoie
      if (ev.key === "Enter" && bouton && (ev.metaKey || ev.ctrlKey || estLien(champ.value))) { ev.preventDefault(); bouton.click(); }
    });
    setTimeout(maj, 0);
    champ.majLibelles = maj;
    champ.consigne = champConsigne(pid);
    champ.consigne.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && bouton && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); bouton.click(); } });
    champ.dataset.pid = pid;
    return champ;
  }
  // Liens utiles de la cliente (rubrique « Liens utiles », 10/12/2026) : un clic colle l'adresse dans le champ
  function pucesLiens(champ) {
    var p = St.publication(champ.dataset.pid), ls = p && St.liensUtiles ? St.liensUtiles(p.espace_id) : [];
    if (!ls.length) return null;
    return el("div", { class: "lu-puces" }, [el("span", { text: "Liens utiles :" })].concat(ls.slice(0, 8).map(function (l) {
      return el("button", { type: "button", class: "lu-puce", title: l.adresse + (l.note ? "\n" + l.note : ""), text: l.titre, onclick: function () {
        champ.value = l.adresse; champ.dispatchEvent(new Event("input")); champ.focus();
      } });
    })));
  }
  function blocLien(champ, agir) {
    var go = el("button", { type: "button", class: "btn-plein petit", onclick: function (ev) {
      if (rienASuivre(champ)) { St.signaler("Collez d'abord un lien ou un texte, ou écrivez votre consigne", true); champ.focus(); return; }
      agir(ev.currentTarget);
    } }, [St.icone("etincelle"), el("span", { text: LIBELLES.vide })]);
    if (champ.majLibelles) { champ.addEventListener("input", function () { majGo(); }); }
    function majGo() { var v = champ.value.trim(); go.lastChild.textContent = !v ? LIBELLES.vide : estLien(v) ? LIBELLES.lien : LIBELLES.texte; }
    setTimeout(majGo, 0);
    return el("div", { class: "prop-lien" }, [el("div", { class: "prop-lien-rang" }, [el("label", { class: "prop-lien-ligne" }, [St.icone("lien"), champ]), go]), pucesLiens(champ), ligneConsigne(champ),
      el("small", { class: "aside", text: "Collez un lien : l'agent lit la page. Ou collez un texte (annonce, règlement, message de la cliente). Il en reprend les informations utiles (modalités, dates, lots, lieu) dans le ton de la cliente. Dans le second champ, dites-lui où vous voulez en venir, ou ce qu'il faut corriger dans sa proposition (« plus court », « sans le prix »…) : il suit votre consigne en priorité. Vous relisez avant tout usage." })]);
  }
  function refaire(pid, bouton, apres, saisie, precedente) {
    var src = sourceDe(saisie);
    if (src.erreur) { St.signaler(src.erreur, true); return Promise.resolve(); }
    var lien = src.lien || null, texte = src.texte || null, consigne = (consignesCartes[pid] || "").trim().slice(0, 1500) || null;
    if (bouton) { bouton.disabled = true; bouton.classList.add("tourne"); }
    var fin = function () { if (bouton) { bouton.disabled = false; bouton.classList.remove("tourne"); } };
    if (St.X.demo) {
      var p = St.publication(pid), ancienne = propositionDe(pid);
      if (ancienne) ancienne.statut = "ecartee";
      var vis = St.mediasDe(pid).length ? [] : imagesDemo(p, Date.now());
      S.propositions.push({ id: St.uuid(), publication_id: pid, espace_id: p.espace_id, texte: lien || texte || consigne ? legendeDemoLien(p, lien) + (consigne ? "\n\n(Démonstration : en ligne, l'agent suit votre consigne : « " + consigne.slice(0, 80) + " ».)" : "") : String(p.legende || "").trim() ? null : legendeDemo(p, Date.now()), hashtags: ancienne ? ancienne.hashtags : [],
        script: AVEC_CONTENU.indexOf(p.format) >= 0 && !String(p.script || "").trim() ? contenuDemo(p) : null,
        media_ids: vis, media_raison: vis.length ? "Lumière douce et sujet au centre : elle colle au titre de l'étiquette." : null, statut: "proposee", cree_le: new Date().toISOString() });
      return new Promise(function (r) { setTimeout(r, 500); }).then(function () { fin(); St.signaler("Nouvelle proposition (démonstration)"); (apres || function () { St.dessiner(false); })(); });
    }
    var corps = { action: "proposer", publication_id: pid }; if (lien) corps.lien = lien; if (texte) corps.texte = texte; if (consigne) corps.consigne = consigne; if (consigne && precedente && String(precedente).trim()) corps.precedente = String(precedente).trim().slice(0, 4000);
    return St.appel("legendes", corps).then(function () { return St.charger(["propositions_legende", "agents_passages"]); })
      .then(function () { St.signaler((lien ? "Nouvelle proposition prête, d'après la page" : texte ? "Nouvelle proposition prête, d'après le texte" : "Nouvelle proposition prête") + (consigne ? ", selon votre consigne" : "")); }, function (e) { St.signaler(e.message, true); }).then(function () { fin(); (apres || function () { St.dessiner(false); })(); });
  }

  // Une carte de proposition (page Agents et fiche de l'étiquette)
  function carte(x, o) {
    o = o || {};
    var p = St.publication(x.publication_id) || {}, e = St.espace(p.espace_id) || {};
    var zone = x.texte ? el("textarea", { rows: Math.min(12, Math.max(4, Math.ceil(x.texte.length / 70) + x.texte.split("\n").length)), "aria-label": "Légende proposée" }) : null;
    if (zone) zone.value = x.texte;
    // Visuels proposés : un clic retire ou remet une photo dans le choix
    // Un clic retire ou remet une photo ; « Choisir d'autres photos » ouvre la médiathèque de la cliente
    var choisis = (x.media_ids || []).filter(St.media), garde = choisis.slice();
    var vignettes = el("div", { class: "prop-vignettes" });
    function peindreVignettes() {
      vignettes.textContent = "";
      choisis.forEach(function (id) {
        var b = el("button", { type: "button", class: "prop-vignette", "aria-pressed": garde.indexOf(id) >= 0 ? "true" : "false", title: "Retirer ou remettre cette photo", onclick: function () {
          var i = garde.indexOf(id); if (i >= 0) garde.splice(i, 1); else garde.splice(choisis.indexOf(id), 0, id);
          b.setAttribute("aria-pressed", garde.indexOf(id) >= 0 ? "true" : "false");
        } }, [St.image(St.media(id), {})]);
        vignettes.appendChild(b);
      });
    }
    peindreVignettes();
    var visuels = choisis.length && !St.mediasDe(p.id).length ? el("div", { class: "prop-visuels" }, [vignettes,
      x.media_raison ? el("p", { class: "prop-raison", text: x.media_raison }) : null,
      St.choisirVisuels ? el("button", { type: "button", class: "btn-texte petit", onclick: function () {
        St.choisirVisuels(p.espace_id, garde, function (ids) { garde = ids.slice(); choisis = ids.slice(); peindreVignettes(); }, "Visuels de « " + (p.titre || "l'étiquette") + " »");
      } }, [St.icone("mediatheque"), "Choisir d'autres photos"]) : null]) : null;
    var champTags = zone ? el("input", { type: "text", class: "prop-tags-champ", "aria-label": "Hashtags proposés", placeholder: "#hashtags (facultatif)", value: (x.hashtags || []).map(function (h) { return "#" + h; }).join(" ") }) : null;
    var zoneContenu = x.script && !String(p.script || "").trim() ? el("textarea", { rows: Math.min(12, Math.max(4, x.script.split("\n").length + 1)), "aria-label": libelleContenu(p.format) }) : null;
    if (zoneContenu) zoneContenu.value = x.script;
    var nbParts = [zone, zoneContenu, visuels].filter(Boolean).length;
    var libelle = nbParts > 1 ? "Utiliser" : zone ? "Utiliser cette légende" : zoneContenu ? "Utiliser ce contenu" : "Utiliser ces visuels";
    var lienCarte = null;
    var refaireBtn = el("button", { type: "button", class: "btn-texte petit mx-actualiser", title: "Demander une autre proposition", "data-sans-lien": "Refaire", "data-avec-lien": "Refaire avec ce lien", "data-avec-texte": "Refaire avec ce texte",
      onclick: function (ev) { refaire(p.id, ev.currentTarget, o.apres, lienCarte ? lienCarte.value : null, zone ? zone.value : null); } }, [St.icone("rafraichir"), el("span", { text: "Refaire" })]);
    if (o.fiche) lienCarte = champLien(p.id, refaireBtn);
    return el("article", { class: "prop-carte", style: { "--c": e.couleur || "#1E1A17", "--cf": St.foncee(e.couleur || "#1E1A17") } }, [
      o.fiche ? null : el("header", { class: "prop-tete" }, [St.logoEspace(e, "petit"), el("a", { href: "#p/" + p.id }, [el("b", { text: p.titre || "Sans titre" }),
        el("small", { text: [e.nom, St.FORMATS[p.format] || p.format, (p.reseaux || []).map(function (r) { return (St.RESEAUX[r] || {}).nom || r; }).join(", "), p.date_prevue ? St.quand(p.date_prevue) + " à " + St.hm(p.date_prevue) : null].filter(Boolean).join(" · ") })])]),
      x.idee ? el("p", { class: "prop-idee" }, [el("b", { text: "Idée : " }), x.idee]) : null,
      visuels,
      zoneContenu ? el("div", { class: "prop-partie" }, [el("h4", { text: libelleContenu(p.format) }), zoneContenu]) : null,
      zone ? (zoneContenu ? el("div", { class: "prop-partie" }, [el("h4", { text: "Légende" }), zone]) : zone) : null,
      champTags,
      lienCarte ? blocLien(lienCarte, function (b) { refaire(p.id, b, o.apres, lienCarte.value, zone ? zone.value : null); }) : null,
      el("footer", { class: "prop-actions" }, [
        el("button", { type: "button", class: "btn-plein petit", onclick: function () { utiliser(x, zone ? zone.value : null, visuels ? garde.slice() : [], o.apres, zoneContenu ? zoneContenu.value : null, champTags ? champTags.value : null); } }, [St.icone("valider"), libelle]),
        refaireBtn,
        el("button", { type: "button", class: "btn-texte petit", text: "Écarter", onclick: function () { ecarter(x, o.apres); } }),
        el("small", { class: "aside", text: "Proposée " + St.ilya(x.cree_le) })])]);
  }

  // Encadré de la fiche d'une étiquette (publication.js)
  St.blocProposition = function (p, apres) {
    if (!St.estLili || !St.estLili()) return null;
    var x = propositionDe(p.id);
    if (x && utile(x)) return el("section", { class: "groupe prop-fiche" }, [el("h3", {}, [St.icone("plume"), " Préparée par votre agent"]), carte(x, { fiche: true, apres: apres })]);
    var manque = [!String(p.legende || "").trim() ? "la légende" : null, AVEC_CONTENU.indexOf(p.format) >= 0 && !String(p.script || "").trim() ? "le " + libelleContenu(p.format).replace(/^./, function (l) { return l.toLowerCase(); }) : null,
      !St.mediasDe(p.id).length ? "les photos de la médiathèque" : null].filter(Boolean);
    // Rien ne manque (ou étiquette déjà avancée) : seulement la ligne du lien, pour récrire la légende d'après une page
    // (10/12/2026, retour d'Antonin : le champ disparaissait une fois la proposition utilisée).
    if (!manque.length || ["idee", "en-creation"].indexOf(p.statut) < 0) {
      if (p.statut === "publie") return null;
      var lienSeul = null;
      var recrire = el("button", { type: "button", class: "btn-plein petit", "data-sans-lien": "Rédiger la légende d'après un lien ou un texte", "data-avec-lien": "Rédiger la légende d'après ce lien", "data-avec-texte": "Rédiger la légende d'après ce texte",
        onclick: function (ev) {
          if (rienASuivre(lienSeul)) { St.signaler("Collez d'abord un lien ou un texte, ou écrivez votre consigne", true); lienSeul.focus(); return; }
          refaire(p.id, ev.currentTarget, apres, lienSeul.value);
        } }, [St.icone("etincelle"), el("span", { text: "Rédiger la légende d'après un lien ou un texte" })]);
      lienSeul = champLien(p.id, recrire);
      return el("div", { class: "prop-demander" }, [el("label", { class: "prop-lien-ligne" }, [St.icone("lien"), lienSeul]), recrire, pucesLiens(lienSeul), ligneConsigne(lienSeul),
        el("small", { class: "aside", text: "Collez le lien d'un article, d'une actualité ou du site de la cliente, ou directement un texte (annonce, règlement, message) : l'agent en tire une nouvelle légende. Dans le second champ, précisez où vous voulez en venir (facultatif). La légende actuelle ne change que si vous cliquez sur « Utiliser »." })]);
    }
    var lienDem = null;
    var prep = el("button", { type: "button", class: "btn-plein petit", "data-sans-lien": "Préparer avec l'agent", "data-avec-lien": "Préparer d'après ce lien", "data-avec-texte": "Préparer d'après ce texte",
      onclick: function (ev) { refaire(p.id, ev.currentTarget, apres, lienDem.value); } }, [St.icone("etincelle"), el("span", { text: "Préparer avec l'agent" })]);
    lienDem = champLien(p.id, prep);
    return el("div", { class: "prop-demander" }, [el("label", { class: "prop-lien-ligne" }, [St.icone("lien"), lienDem]), prep, pucesLiens(lienDem), ligneConsigne(lienDem),
      el("small", { class: "aside", text: "À partir du titre, l'agent prépare " + manque.join(", ").replace(/, ([^,]*)$/, " et $1") + ", dans le ton de la cliente. Avec un lien, il lit aussi la page (article, actualité, site) ; avec un texte collé, il s'en sert de la même façon ; avec votre consigne, il la suit en priorité. Vous relisez avant ; rien n'est envoyé." })]);
  };

  // Bloc d'Aujourd'hui
  St.blocAgents = function () {
    var cal = proposeesCalendrier(), props = aRelire(), lignes = AGENTS.map(function (a) { var d = passagesDe(a.id)[0]; return d ? { a: a, d: d } : null; }).filter(Boolean)
      .sort(function (u, v) { return String(v.d.debut).localeCompare(String(u.d.debut)); }).slice(0, 4);
    var vl = St.veilleProposee ? St.veilleProposee() : [], na = St.actusProposees ? St.actusProposees().length : 0;
    if (!props.length && !lignes.length && !cal.length && !vl.length && !na) return null;
    return St.bloc("Vos agents", null, el("div", {}, [
      na ? el("a", { class: "agents-relire", href: "#idees" }, [St.icone("etincelle"), el("span", {}, [el("b", { text: na + " actu" + (na > 1 ? "s" : "") + " des réseaux à relire" }),
        el("small", { text: "Le Super Daily et les tendances du moment" })]), St.icone("fleche", "prio-fleche")]) : null,
      vl.length ? el("a", { class: "agents-relire", href: "#idees" }, [St.icone("oeil"), el("span", {}, [el("b", { text: vl.length + " lien" + (vl.length > 1 ? "s" : "") + " de veille à relire" }),
        el("small", { text: Array.from(new Set(vl.map(function (v) { return (St.espace(v.espace_id) || {}).nom; }))).filter(Boolean).join(", ") })]), St.icone("fleche", "prio-fleche")]) : null,
      cal.length ? el("a", { class: "agents-relire", href: "#idees" }, [St.icone("calendrier"), el("span", {}, [el("b", { text: cal.length + " publication" + (cal.length > 1 ? "s" : "") + " proposée" + (cal.length > 1 ? "s" : "") + " pour le calendrier" }),
        el("small", { text: Array.from(new Set(cal.map(function (p) { return (St.espace(p.espace_id) || {}).nom; }))).filter(Boolean).join(", ") })]), St.icone("fleche", "prio-fleche")]) : null,
      props.length ? el("a", { class: "agents-relire", href: "#idees" }, [St.icone("plume"), el("span", {}, [el("b", { text: props.length + " proposition" + (props.length > 1 ? "s" : "") + " à relire" }),
        el("small", { text: Array.from(new Set(props.map(function (x) { return (St.espace(x.espace_id) || {}).nom; }))).filter(Boolean).join(", ") })]), St.icone("fleche", "prio-fleche")]) : null,
      lignes.length ? el("ul", { class: "agents-lignes" }, lignes.map(function (l) {
        return el("li", { class: l.d.erreur ? "erreur" : "" }, [St.icone(l.a.icone), el("span", {}, [el("b", { text: l.a.nom }), el("small", { text: (l.d.resume || "") + " · " + St.ilya(l.d.fin || l.d.debut) })])]);
      })) : null]), { classe: "bloc-agents", lien: [props.length || cal.length || vl.length ? "#idees" : "#reglages?onglet=agents", "Tout voir"] });
  };

  // ======================================================================
  // Page
  // ======================================================================
  // Dépenses d'IA du mois (table ia_depenses, écrite par les fonctions à chaque appel à Claude) et plafond du mois :
  // au-delà, les agents s'arrêtent jusqu'au 1er (audit du 07/12/2026). Lu à l'ouverture de la page, sans temps réel.
  var NOMS_IA = { reformuler: "Consignes reformulées", "tri-mails": "Tri des mails", "brief-du-jour": "Résumé du matin", reponses: "Réponses", legendes: "Légendes", calendrier: "Calendrier",
    statistiques: "Rapport du mois", veille: "Veille", semaine: "Semaines programmées", assistant: "Assistant", laboratoire: "Laboratoire", retouche: "Retouches par IA" };
  var budgetIa = null, budgetLu = 0;
  function lireBudget() {
    if (St.X.demo) { budgetIa = { total: 3.42, parAgent: { legendes: 0.61, veille: 1.12, reponses: 0.18, laboratoire: 1.31, "tri-mails": 0.03, "brief-du-jour": 0.02, assistant: 0.15 } }; return; }
    if (Date.now() - budgetLu < 60000) return;
    budgetLu = Date.now();
    var d = new Date(), debut = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
    St.X.db.from("ia_depenses").select("agent, cout").gte("cree_le", debut).limit(20000).then(function (r) {
      if (r.error) { budgetIa = false; return; }   // table pas encore créée : bloc masqué
      var t = 0, pa = {};
      (r.data || []).forEach(function (x) { var c = +x.cout || 0; t += c; pa[x.agent] = (pa[x.agent] || 0) + c; });
      budgetIa = { total: t, parAgent: pa };
      if (location.hash.indexOf("#reglages?onglet=agents") === 0) St.dessiner(false);
      majBoutonIa();
    });
  }
  function plafondIa() { var p = +((reglage("agents").ia || {}).plafond); return isFinite(p) && p >= 0 && (reglage("agents").ia || {}).plafond != null ? p : 20; }
  function reglerPlafond(v) {
    v = Math.max(0, Math.min(200, Math.round(+v || 0)));
    var r = Object.assign({}, reglage("agents")); r.ia = Object.assign({}, r.ia || {}, { plafond: v });
    return St.enregistrer("reglages", { cle: "agents", valeur: r, modifie_le: new Date().toISOString() }).then(function () { St.signaler("Plafond IA du mois : " + v + " $"); St.dessiner(false); });
  }

  // Bouton « IA » de la barre du haut (07/12/2026, demande d'Antonin : changer le plafond en un clic, de partout).
  // Affiche la dépense du mois sur le plafond ; un clic ouvre un petit menu de montants, un clic dessus enregistre.
  var MONTANTS_IA = [10, 15, 20, 25, 30, 40, 50];
  function texteBoutonIa() {
    var p = plafondIa(), t = budgetIa ? budgetIa.total : null;
    return t == null ? "IA · " + p + " $" : "IA · " + t.toFixed(2).replace(".", ",") + " / " + p + " $";
  }
  function etatBoutonIa(b) {
    var p = plafondIa(), t = budgetIa ? budgetIa.total : 0;
    b.classList.toggle("haut", p > 0 && t >= p * 0.8 && t < p); b.classList.toggle("plein", !!budgetIa && t >= p);
  }
  function majBoutonIa() {
    var b = document.getElementById("barre-ia"); if (!b) return;
    b.querySelector(".barre-ia-texte").textContent = texteBoutonIa(); etatBoutonIa(b);
  }
  function fermerMenuIa() { var m = document.getElementById("menu-ia"); if (m) m.remove(); document.removeEventListener("pointerdown", dehorsIa, true); document.removeEventListener("keydown", echapIa, true); }
  function dehorsIa(ev) { if (!ev.target.closest("#menu-ia, #barre-ia")) fermerMenuIa(); }
  function echapIa(ev) { if (ev.key === "Escape") { ev.stopPropagation(); fermerMenuIa(); var b = document.getElementById("barre-ia"); if (b) b.focus(); } }
  function ouvrirMenuIa(b) {
    if (document.getElementById("menu-ia")) { fermerMenuIa(); return; }
    lireBudget();
    var p = plafondIa(), t = budgetIa ? budgetIa.total : null, part = t == null ? 0 : p > 0 ? Math.min(1, t / p) : 1;
    var champ = el("input", { type: "number", min: "0", max: "200", step: "1", value: String(p), "aria-label": "Autre montant en dollars", class: "budget-champ" });
    var m = el("div", { class: "menu-ia", id: "menu-ia", role: "dialog", "aria-label": "Plafond IA du mois" }, [
      el("b", { class: "menu-ia-titre", text: "Plafond IA du mois" }),
      el("p", { class: "menu-ia-phrase", text: t == null ? "Dépense du mois en cours de lecture…" : t.toFixed(2).replace(".", ",") + " $ dépensés sur " + p + " $" }),
      el("div", { class: "budget-jauge" + (part >= 1 ? " plein" : part >= 0.8 ? " haut" : ""), "aria-hidden": "true" }, [el("span", { style: "width:" + Math.round(part * 100) + "%" })]),
      el("div", { class: "menu-ia-montants" }, MONTANTS_IA.map(function (v) {
        return el("button", { type: "button", class: "menu-ia-montant" + (v === p ? " actif" : ""), "aria-pressed": v === p ? "true" : "false", text: v + " $", onclick: function () { fermerMenuIa(); reglerPlafond(v); } });
      })),
      el("form", { class: "menu-ia-autre", onsubmit: function (ev) { ev.preventDefault(); fermerMenuIa(); reglerPlafond(champ.value); } }, [el("span", { text: "Autre :" }), champ, el("span", { text: "$" }), el("button", { type: "submit", class: "btn-texte petit", text: "OK" })]),
      el("a", { class: "btn-texte petit", href: "#reglages?onglet=agents", onclick: fermerMenuIa, text: "Détail par agent" })]);
    document.body.appendChild(m);
    var r = b.getBoundingClientRect();
    m.style.top = Math.round(r.bottom + 8) + "px"; m.style.right = Math.max(8, Math.round(innerWidth - r.right)) + "px";
    document.addEventListener("pointerdown", dehorsIa, true); document.addEventListener("keydown", echapIa, true);
    var actif = m.querySelector(".menu-ia-montant.actif") || m.querySelector(".menu-ia-montant"); if (actif) actif.focus();
  }
  St.boutonIa = function () {
    fermerMenuIa(); lireBudget();
    var b = el("button", { type: "button", class: "barre-ia", id: "barre-ia", "aria-haspopup": "dialog", title: "Plafond IA du mois : un clic pour le changer",
      onclick: function (ev) { ouvrirMenuIa(ev.currentTarget); } }, [St.icone("etincelle"), el("span", { class: "barre-ia-texte", text: texteBoutonIa() })]);
    etatBoutonIa(b);
    return b;
  };

  function blocBudget() {
    lireBudget();
    if (!budgetIa) return el("span");
    var p = plafondIa(), t = budgetIa.total, part = p > 0 ? Math.min(1, t / p) : 1;
    var lignes = Object.keys(budgetIa.parAgent).sort(function (a, b) { return budgetIa.parAgent[b] - budgetIa.parAgent[a]; }).filter(function (k) { return budgetIa.parAgent[k] >= 0.005; });
    var champ = el("input", { type: "number", min: "0", max: "200", step: "1", value: String(p), "aria-label": "Plafond du mois en dollars", class: "budget-champ" });
    return St.bloc("Budget IA du mois", null, el("div", { class: "budget-ia" }, [
      el("p", {}, [el("b", { text: t.toFixed(2).replace(".", ",") + " $" }), " dépensés sur " + p + " $ ce mois-ci" + (t >= p ? " : plafond atteint, les agents reprennent le 1er du mois." : t >= p * 0.8 ? " : seuls le tri des mails, le résumé du matin, les réponses et l'assistant continuent, pour tenir jusqu'à la fin du mois." : ".")]),
      el("div", { class: "budget-jauge" + (part >= 1 ? " plein" : part >= 0.8 ? " haut" : ""), role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(p), "aria-valuenow": t.toFixed(2) }, [el("span", { style: "width:" + Math.round(part * 100) + "%" })]),
      lignes.length ? el("ul", { class: "budget-detail" }, lignes.map(function (k) { return el("li", {}, [el("span", { text: NOMS_IA[k] || k }), el("b", { text: budgetIa.parAgent[k].toFixed(2).replace(".", ",") + " $" })]); })) : null,
      el("p", { class: "aside" }, ["Montants estimés d'après les tarifs d'Anthropic. Les agents de la nuit (légendes, calendrier, veille) dépensent au rythme du mois, et tous les agents sauf le tri des mails, le résumé, les réponses et l'assistant s'arrêtent à 80 % : le quotidien a toujours de quoi tourner. Plafond du mois : ", champ, " $ ",
        el("button", { type: "button", class: "btn-texte petit", text: "Enregistrer", onclick: function () { reglerPlafond(champ.value); } })])]), { classe: "bloc-budget" });
  }

  // Page « Idées de l'IA » (#idees, 09/12/2026, demande d'Antonin : les propositions et la veille à relire ne sont pas
  // des réglages). Lien du menu de gauche avec le nombre à relire (St.ideesARelire) ; Réglages garde interrupteurs et dépenses.
  St.ideesARelire = function () { return aRelire().length + proposeesCalendrier().length + (St.veilleProposee ? St.veilleProposee().length : 0) + (St.actusProposees ? St.actusProposees().length : 0); };
  V.idees = function () {
    var page = el("div", { class: "vue-agents pile" });
    page.appendChild(el("p", { class: "phrase" }, ["Ce que vos agents ont préparé : légendes, publications pour le calendrier, liens de veille. Rien n'est envoyé, validé ni publié sans vous. Pour couper un agent : ",
      el("a", { href: "#reglages?onglet=agents", text: "Réglages › Agents et dépenses IA" }), "."]));
    var props = aRelire();
    page.appendChild(St.bloc("Propositions à relire", props.length, props.length ? el("div", { class: "prop-liste" }, props.map(function (x) { return carte(x); }))
      : St.vide("Rien à relire. Chaque nuit, l'agent prépare légendes et visuels pour les étiquettes des 10 prochains jours qui n'en ont pas."), { classe: "bloc-props" }));

    var cal = proposeesCalendrier();
    if (cal.length) page.appendChild(St.bloc("Proposées pour le calendrier", cal.length, el("div", {}, [
      el("p", { class: "aside", text: "Garder la fait passer en création ; Écarter la met à la corbeille. Tant que vous n'avez rien fait, elle reste une idée invisible pour la cliente." }),
      el("div", { class: "prop-liste" }, cal.map(cartePub))]), { classe: "bloc-props" }));

    var vl = St.veilleProposee ? St.veilleProposee() : [];
    if (vl.length) {
      var parCliente = {}; vl.forEach(function (v) { (parCliente[v.espace_id] = parCliente[v.espace_id] || []).push(v); });
      page.appendChild(St.bloc("Veille à relire", vl.length, el("div", {}, [
        el("p", { class: "aside", text: "Des liens récents trouvés pour vos clientes, avec l'idée à reprendre. Gardez, faites-en une publication ou écartez, dans la rubrique Veille de chacune." }),
        el("div", { class: "veille-clientes" }, Object.keys(parCliente).map(function (id) {
          var e = St.espace(id), l = parCliente[id];
          return el("a", { class: "agents-relire", href: "#" + e.slug + "/veille" }, [el("span", { class: "pastille-client", style: "--c:" + (e.couleur || "#1E1A17") }),
            el("span", {}, [el("b", { text: e.nom + " : " + l.length + " lien" + (l.length > 1 ? "s" : "") }), el("small", { text: l.slice(0, 2).map(function (v) { return v.titre || v.compte; }).join(" · ") })]), St.icone("fleche", "prio-fleche")]);
        }))]), { classe: "bloc-props" }));
    }

    var na = St.actusProposees ? St.actusProposees().length : 0;
    if (na) page.appendChild(St.bloc("Actus des réseaux", na, el("div", {}, [
      el("p", { class: "aside" }, ["Nouveautés des plateformes et tendances du moment, tirées du Super Daily et du web, avec ce que vous pouvez en faire. Ce que vous gardez rejoint ", el("a", { href: "#actualites", text: "Actualités" }), "."]),
      St.listeActusProposees()]), { classe: "bloc-props" }));

    return page;
  };

  // Onglet « Agents et dépenses IA » de Réglages (#reglages?onglet=agents, appelé par reglages.js) ; plus de lien dans
  // le menu depuis le 07/12/2026 : c'est une page de réglage, pas du quotidien.
  V.agents = function () {
    var page = el("div", { class: "vue-agents pile" });
    page.appendChild(el("p", { class: "phrase" }, ["Vos agents préparent le travail pendant que vous n'êtes pas là. Ici, vous les coupez ou les remettez en route et vous suivez leurs dépenses. Ce qu'ils proposent est à relire dans ", el("a", { href: "#idees", text: "Idées de l'IA" }), "."]));
    page.appendChild(blocBudget());

    page.appendChild(el("section", { class: "agents-cartes" }, AGENTS.map(function (a) {
      var d = passagesDe(a.id)[0], on = actif(a);
      var lancer = a.lancer ? el("button", { type: "button", class: "btn-texte petit mx-actualiser", onclick: function (ev) {
        var b = ev.currentTarget; b.disabled = true; b.classList.add("tourne");
        (St.X.demo ? new Promise(function (r) { setTimeout(r, 600); }) : a.lancer()).then(function () { return St.X.demo ? null : St.charger(["agents_passages", "propositions_legende", "publications", "publication_medias", "veille", "echanges"]); })
          .then(function () { St.signaler(a.nom + " : passage terminé"); }, function (e) { St.signaler(e.message, true); }).then(function () { St.dessiner(false); });
      } }, [St.icone("rafraichir"), "Lancer maintenant"]) : null;
      return el("article", { class: "agent-carte" + (on ? "" : " coupe") }, [
        el("header", {}, [el("span", { class: "agent-icone" }, [St.icone(a.icone)]), el("span", {}, [el("b", { text: a.nom }), el("small", { text: on ? a.quand : "Coupé" })]),
          a.reglage ? el("label", { class: "interrupteur", title: on ? "Couper cet agent" : "Remettre en route" }, [el("input", { type: "checkbox", checked: on, "aria-label": "Agent en route : " + a.nom, onchange: function (ev) { basculer(a, ev.target.checked); } }), el("span")]) : null]),
        el("p", { text: a.fait }),
        el("p", { class: "agent-dernier" + (d && d.erreur ? " erreur" : "") }, d ? [el("b", { text: "Dernier passage " + St.ilya(d.fin || d.debut) + " : " }), d.resume || "", d.erreur ? el("small", { text: " · Problème : " + d.erreur }) : null]
          : [el("span", { class: "aside", text: "Pas encore de passage." })]),
        el("footer", {}, [lancer, a.lien ? el("a", { class: "btn-texte petit", href: a.lien, text: "Voir" }) : null])]);
    })));

    var journal = (S.passages || []).slice().sort(function (a, b) { return String(b.debut).localeCompare(String(a.debut)); }).slice(0, 30);
    page.appendChild(St.bloc("Journal des agents", journal.length, journal.length ? el("ul", { class: "agents-journal" }, journal.map(function (x) {
      var a = AGENTS.filter(function (y) { return y.id === (estActus(x) ? "actus" : x.agent); })[0] || { nom: x.agent, icone: "etincelle" };
      return el("li", { class: x.erreur ? "erreur" : "" }, [el("time", { text: St.fmt(x.debut, { weekday: "short", day: "numeric", month: "short" }) + " " + St.hm(x.debut) }), el("b", { text: a.nom }),
        el("span", {}, [x.resume || "", x.erreur ? el("small", { text: " · " + x.erreur }) : null])]);
    })) : St.vide("Le journal se remplit au premier passage des agents.")));
    return page;
  };

  // ======================================================================
  // Démonstration : propositions et passages fictifs
  // ======================================================================
  function imagesDemo(p, graine) {
    var ims = S.medias.filter(function (m) { return m.espace_id === p.espace_id && m.type === "image" && !m.corbeille_le; });
    if (!ims.length) return [];
    var n = p.format === "carrousel" ? Math.min(3, ims.length) : 1, d = Math.abs(Math.floor(graine / 1000)) % ims.length;
    return Array.from({ length: n }, function (_, i) { return ims[(d + i) % ims.length].id; });
  }
  function contenuDemo(p) {
    var t = p.titre || "Notre nouveauté";
    if (p.format === "carrousel") return "Visuel 1 : " + t + " (accroche en grand)\nVisuel 2 : ce que c'est, en une phrase\nVisuel 3 : le détail qui donne envie\nVisuel 4 : [à compléter : prix ou date]\nVisuel 5 : « Enregistrez ce post et venez nous voir »";
    if (p.format === "reel" || p.format === "video") return "0-2 s : plan serré, texte à l'écran « " + t + " »\n2-6 s : les mains au travail, plan large\n6-10 s : le résultat, lumière douce\nFin : logo et « On vous attend »\nSon : musique douce tendance";
    if (p.format === "story") return "Texte : « " + t + " »\nSticker : sondage « Vous aimez ? Oui / Carrément »";
    return "Texte sur le visuel : « " + t + " »";
  }
  function legendeDemo(p, graine) {
    var e = St.espace(p.espace_id) || {}, v = [
      "Nouvelle semaine, nouvelles envies chez " + e.nom + ". " + (p.titre || "") + " : on vous attend en boutique dès samedi.\n\nVous venez nous voir ? Dites-le en commentaire.",
      (p.titre || "Notre nouveauté") + ", c'est maintenant. Un moment simple, préparé avec soin par toute l'équipe de " + e.nom + ".\n\n[à compléter : horaires ou prix]",
      "On vous montre les coulisses : " + (p.titre || "ce qui se prépare").toLowerCase() + ". Rendez-vous " + (p.date_prevue ? St.fmt(p.date_prevue, { weekday: "long" }) : "très vite") + " pour découvrir la suite."];
    return v[Math.abs(Math.floor(graine / 1000)) % v.length];
  }
  function legendeDemoLien(p, lien) {
    var e = St.espace(p.espace_id) || {}, site = ""; try { if (lien) site = new URL(lien).hostname.replace(/^www\./, ""); } catch (x) { site = "la page"; }
    return (p.titre || "Notre actualité") + (site ? " : tout est expliqué sur " + site + "." : " : c'est le moment d'en profiter.") + " Pour participer, il suffit de suivre les étapes indiquées, jusqu'à la date limite.\n\n"
      + "Rendez-vous chez " + (e.nom || "nous") + " pour tenter votre chance. (Démonstration : en ligne, l'agent reprend les vraies informations de la page.)";
  }
  St.demoAgents = function () {
    if (!St.X.demo || (S.passages || []).length) return;
    var maint = Date.now(), nuit = new Date(); nuit.setHours(3, 4, 0, 0); if (nuit.getTime() > maint) nuit.setDate(nuit.getDate() - 1);
    var cand = S.publications.filter(function (p) { return !p.corbeille_le && ["idee", "en-creation"].indexOf(p.statut) >= 0 && p.date_prevue && new Date(p.date_prevue).getTime() > maint && new Date(p.date_prevue).getTime() < maint + 10 * 86400000; });
    cand.slice(0, 4).forEach(function (p, i) {
      if (String(p.legende || "").trim()) p.legende = "";
      var vis = St.mediasDe(p.id).length ? [] : imagesDemo(p, i * 1000 + 2000);
      S.propositions.push({ id: "prop-demo-" + i, publication_id: p.id, espace_id: p.espace_id, texte: legendeDemo(p, i * 1000), script: AVEC_CONTENU.indexOf(p.format) >= 0 && !String(p.script || "").trim() ? contenuDemo(p) : null, hashtags: i % 2 ? [] : ["fleuriste", "lille", "faitmain"].slice(0, 2 + (i % 2)),
        idee: i === 1 ? "Montrer l'avant / après en deux visuels" : null, media_ids: vis, media_raison: vis.length ? "Pas encore utilisée, et le sujet correspond au titre de l'étiquette." : null, statut: "proposee", cree_le: nuit.toISOString() });
    });
    // Deux publications proposées par l'agent du calendrier (démonstration)
    var actives = S.espaces.filter(function (e) { return e.statut === "actif"; }).slice(0, 2);
    actives.forEach(function (e, i) {
      var d = new Date(maint + (9 + i * 4) * 86400000); d.setHours(i ? 18 : 12, i ? 0 : 30, 0, 0);
      var p = { id: "cal-demo-" + i, espace_id: e.id, titre: i ? "Coulisses de la semaine" : "Nouveauté du mois en carrousel", reseaux: (e.reseaux || ["instagram"]).slice(0, 1), format: i ? "reel" : "carrousel",
        date_prevue: d.toISOString(), legende: legendeDemo({ espace_id: e.id, titre: i ? "Coulisses de la semaine" : "Nouveauté du mois", date_prevue: d.toISOString() }, i * 1000 + 1000), hashtags: [], mentions: [],
        statut: "idee", visibilite: "interne", etiquettes: ["agent-calendrier"], etapes: [], version_courante: 0, cree_le: new Date(maint).toISOString() };
      S.publications.push(p);
      imagesDemo(p, i * 3000).forEach(function (mid, r) { S.pubMedias.push({ publication_id: p.id, media_id: mid, rang: r }); });
    });
    var h = function (heures) { return new Date(maint - heures * 3600000).toISOString(); };
    var noms = Array.from(new Set(cand.slice(0, 4).map(function (p) { return (St.espace(p.espace_id) || {}).nom; })));
    S.passages = [
      { id: 1, agent: "legendes", debut: nuit.toISOString(), fin: nuit.toISOString(), resume: Math.min(4, cand.length) + " propositions (" + noms.join(", ") + ")" },
      { id: 9, agent: "veille", debut: h(22), fin: h(22), resume: (S.veille || []).filter(function (v) { return v.source === "agent"; }).length + " liens de veille proposés (" + Array.from(new Set((S.veille || []).filter(function (v) { return v.source === "agent"; }).map(function (v) { return (St.espace(v.espace_id) || {}).nom; }))).filter(Boolean).join(", ") + ")" },
      { id: 8, agent: "calendrier", debut: h(30), fin: h(30), resume: actives.length + " publications proposées au calendrier (" + actives.map(function (e) { return e.nom; }).join(", ") + ")" },
      { id: 2, agent: "tri-mails", debut: h(0.2), fin: h(0.2), resume: "3 mails rangés" },
      { id: 3, agent: "statistiques", debut: h(1), fin: h(1), resume: "4 comptes relevés" },
      { id: 4, agent: "brief-du-jour", debut: h(4), fin: h(4), resume: "Brief du jour rédigé" },
      { id: 5, agent: "rappels-compta", debut: h(3), fin: h(3), resume: "Rien à rappeler aujourd'hui" },
      { id: 6, agent: "tri-mails", debut: h(2.5), fin: h(2.5), resume: "1 mail rangé" },
      { id: 7, agent: "legendes", debut: h(27), fin: h(27), resume: "2 légendes proposées (Café Lumière)" }];
  };
})(window.Studio);

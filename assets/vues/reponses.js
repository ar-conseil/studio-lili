/* L'agent des réponses (04/12/2026, demande d'Antonin).
   Page #reponses?etat=a-faire|envoyees|ignorees&type=commentaire|message&client=<slug> : les commentaires et messages
   privés reçus sur Instagram et Facebook par les clientes, avec la réponse préparée par l'agent dans le ton de chaque
   marque. Lili relit, corrige, puis « Envoyer » : c'est la fonction « reponses » qui envoie, seulement sur ce clic.
   Messages privés : Meta autorise la réponse dans les 24 h qui suivent le dernier message de la personne, jusqu'à
   7 jours avec la fonction « Human Agent » une fois accordée par Meta (HUMAN_AGENT) ; au-delà, « Copier » puis réponse
   depuis l'application. Lili seule. Rien d'automatique. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;
  var H24 = 24 * 3600000;
  // Fonction « Human Agent » de Meta (réponse jusqu'à 7 jours) : pas encore accordée à l'appli (05/12/2026, erreur #100).
  // Passer à true quand Meta l'aura validée, en même temps que HUMAN_AGENT dans supabase/functions/reponses.
  var HUMAN_AGENT = false, DELAI = HUMAN_AGENT ? 7 * H24 : H24;
  var CATEGORIES = { merci: "Merci", question: "Question", horaires: "Horaires", prix: "Prix", reservation: "Réservation", plainte: "Mécontent", spam: "Indésirable", autre: "Autre" };
  var A_FAIRE = ["a-traiter", "proposee", "erreur"];
  var choisis = {}, zones = {};   // sélection pour l'envoi groupé (gardée entre deux dessins), zones de texte affichées

  // Lili a traité dans Meta Business Suite tout ce qui est arrivé avant le 9 décembre 2026 (demande d'Antonin) :
  // ces échanges ne sont plus montrés. Ils restent en base et s'effacent seuls après 90 jours.
  var DEPUIS = new Date(2026, 11, 9);
  function echanges() { demo(); return (S.echanges || []).filter(function (x) { return St.espace(x.espace_id) && (St.X.demo || !x.recu_le || new Date(x.recu_le) >= DEPUIS); }); }
  St.reponsesAFaire = function () { return echanges().filter(function (x) { return A_FAIRE.indexOf(x.statut) >= 0; }).length; };
  function trop24(x) { return x.type === "message" && Date.now() - new Date(x.recu_le).getTime() > DELAI; }
  function resteMessage(x) { return x.type === "message" ? DELAI - (Date.now() - new Date(x.recu_le).getTime()) : null; }

  function copier(texte) {
    var fait = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(texte) : Promise.reject();
    return fait.then(function () { St.signaler("Réponse copiée"); }, function () { St.signaler("Copie impossible : sélectionnez le texte à la main", true); });
  }
  function ouvrirSurReseau(x) {
    if (x.type === "commentaire") return (x.contexte || {}).lien || null;
    return x.reseau === "instagram" ? "https://www.instagram.com/direct/inbox/" : "https://business.facebook.com/latest/inbox/all";
  }

  // ---------- Gestes ----------
  function envoyer(x, texte, bouton) {
    texte = String(texte || "").trim();
    if (!texte) return St.signaler("La réponse est vide", true);
    if (/\[à compléter/i.test(texte)) return St.signaler("Il reste un [à compléter] : remplissez-le avant d'envoyer", true);
    var ou = x.type === "commentaire" ? "sous le commentaire de " + (x.auteur_nom || "cette personne") + " sur " + St.RESEAUX[x.reseau].nom + ". Tout le monde la verra."
      : "en message privé à " + (x.auteur_nom || "cette personne") + " sur " + St.RESEAUX[x.reseau].nom + ".";
    if (!confirm("Envoyer cette réponse " + ou)) return;
    bouton.disabled = true;
    var fini = function () { bouton.disabled = false; St.dessiner(false); };
    if (St.X.demo) {
      return new Promise(function (r) { setTimeout(r, 400); }).then(function () {
        Object.assign(x, { statut: "envoyee", reponse: texte, envoyee_le: new Date().toISOString(), erreur: null });
        St.signaler("Réponse envoyée (démonstration : rien n'est parti)"); fini();
      });
    }
    return St.appel("reponses", { action: "envoyer", id: x.id, texte: texte })
      .then(function () { St.signaler("Réponse envoyée"); }, function (e) { x.erreur = e.message; St.signaler(e.message, true); })
      .then(function () { return St.charger(["echanges"]); }).then(fini, fini);
  }
  // « J'aime » de la Page (commentaire Facebook) ou cœur (message privé Instagram) : ce que Meta permet (10/12/2026)
  function peutAimer(x) { return (x.type === "commentaire" && x.reseau === "facebook") || (x.type === "message" && x.reseau === "instagram"); }
  function boutonAimer(x) {
    if (!peutAimer(x)) return null;
    var fait = !!x.aime_le, coeur = x.type === "message";
    return el("button", { type: "button", class: "btn-texte petit rep-aime" + (fait ? " actif" : ""), "aria-pressed": fait ? "true" : "false",
      title: fait ? "Retirer" : (coeur ? "Mettre un cœur sur ce message (la personne le voit)" : "Aimer ce commentaire au nom de la Page (tout le monde le voit)"),
      onclick: function (ev) { aimer(x, ev.currentTarget); } }, [St.icone("coeur"), coeur ? (fait ? "Cœur mis" : "Cœur") : (fait ? "Aimé" : "J'aime")]);
  }
  function aimer(x, bouton) {
    var retirer = !!x.aime_le;
    bouton.disabled = true;
    var fini = function () { bouton.disabled = false; St.dessiner(false); };
    if (St.X.demo) return new Promise(function (r) { setTimeout(r, 300); }).then(function () {
      x.aime_le = retirer ? null : new Date().toISOString(); St.signaler((retirer ? "Retiré" : "C'est fait") + " (démonstration : rien n'est parti)"); fini(); });
    return St.appel("reponses", { action: "aimer", id: x.id, retirer: retirer })
      .then(function () { x.aime_le = retirer ? null : new Date().toISOString(); St.signaler(retirer ? "Retiré" : (x.type === "message" ? "Cœur envoyé" : "Commentaire aimé")); },
        function (e) { St.signaler(e.message, true); })
      .then(function () { return St.charger(["echanges"]); }).then(fini, fini);
  }
  function ignorer(x) {
    return St.maj("echanges", x.id, { statut: "ignoree" }).then(function () { St.signaler("Mis de côté"); St.dessiner(false); });
  }
  function reprendre(x) {
    return St.maj("echanges", x.id, { statut: "proposee" }).then(function () { St.signaler("Remis dans « À faire »"); St.dessiner(false); });
  }
  function refaire(x, bouton) {
    bouton.disabled = true; bouton.classList.add("tourne");
    var fin = function () { bouton.disabled = false; bouton.classList.remove("tourne"); St.dessiner(false); };
    if (St.X.demo) return new Promise(function (r) { setTimeout(r, 500); }).then(function () { x.reponse = autreDemo(x); x.reponse_agent = true; St.signaler("Nouvelle proposition (démonstration)"); fin(); });
    return St.appel("reponses", { action: "proposer", id: x.id }).then(function () { return St.charger(["echanges"]); })
      .then(function () { St.signaler("Nouvelle proposition prête"); }, function (e) { St.signaler(e.message, true); }).then(fin);
  }
  // ---------- Envoi groupé : les réponses de l'IA des échanges cochés ----------
  function texteDe(x) { var z = zones[x.id]; return String(z ? z.value : x.reponse || "").trim(); }
  function pret(x) {
    var t = texteDe(x);
    return A_FAIRE.indexOf(x.statut) >= 0 && x.statut !== "a-traiter" && !trop24(x) && t && !/\[à compléter/i.test(t);
  }
  function envoyerGroupe(xs, bouton) {
    xs = xs.filter(pret);
    if (!xs.length) return St.signaler("Aucune réponse prête parmi la sélection", true);
    var nc = xs.filter(function (x) { return x.type === "commentaire"; }).length, nm = xs.length - nc;
    var quoi = [nc ? nc + (nc > 1 ? " réponses sous des commentaires (tout le monde les verra)" : " réponse sous un commentaire (tout le monde la verra)") : null,
      nm ? nm + (nm > 1 ? " messages privés" : " message privé") : null].filter(Boolean).join(" et ");
    if (!confirm("Envoyer " + quoi + ", telles que l'IA les a préparées (avec vos corrections) ?")) return;
    bouton.disabled = true;
    var ok = 0, ko = [];
    var un = function (x) {
      var texte = texteDe(x);
      if (St.X.demo) return new Promise(function (r) { setTimeout(r, 250); }).then(function () { Object.assign(x, { statut: "envoyee", reponse: texte, envoyee_le: new Date().toISOString(), erreur: null }); ok++; });
      return St.appel("reponses", { action: "envoyer", id: x.id, texte: texte }).then(function () { ok++; }, function (e) { x.erreur = e.message; ko.push((x.auteur_nom || "?") + " : " + e.message); });
    };
    // L'un après l'autre : Meta n'aime pas les rafales, et une erreur n'arrête pas les suivantes
    return xs.reduce(function (p, x) { return p.then(function () { St.signaler("Envoi " + (ok + ko.length + 1) + " sur " + xs.length + "…"); return un(x); }); }, Promise.resolve())
      .then(function () { return St.X.demo ? null : St.charger(["echanges"]); })
      .then(function () {
        xs.forEach(function (x) { delete choisis[x.id]; });
        if (ko.length) St.signaler(ok + " envoyée" + (ok > 1 ? "s" : "") + ", " + ko.length + " refusée" + (ko.length > 1 ? "s" : "") + " : " + ko.join(" ; "), true);
        else St.signaler(ok + (ok > 1 ? " réponses envoyées" : " réponse envoyée") + (St.X.demo ? " (démonstration : rien n'est parti)" : ""));
        bouton.disabled = false; St.dessiner(false);
      });
  }

  function enregistrerTexte(x, zone) {
    var v = zone.value.trim();
    if (v === String(x.reponse || "").trim()) return;
    St.maj("echanges", x.id, { reponse: v, reponse_agent: false });
  }

  // ---------- Photos, vidéos et autres pièces jointes ----------
  // Adresses du CDN de Meta : valables quelques jours (rafraîchies à chaque relevé tant que c'est à faire). Sinon, lien
  // vers la conversation dans l'application.
  // Adresses écrites dans un message rendues cliquables (10/12/2026 : liens des réponses automatiques de la Page)
  function avecLiens(texte) {
    return String(texte || "").split(/(https?:\/\/[^\s<>"]+)/).map(function (bout, i) {
      if (i % 2 === 0) return bout;
      var url = bout.replace(/[.,;:!?)»]+$/, ""), reste = bout.slice(url.length);
      return [el("a", { href: url, target: "_blank", rel: "noopener", text: url }), reste];
    }).flat().filter(function (b) { return b !== ""; });
  }
  function hote(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }

  function blocMedias(x, liste) {
    var ms = (liste || (x.contexte || {}).medias || []).filter(function (m) { return m && (m.url || m.apercu); });
    if (!ms.length) return null;
    var lien = ouvrirSurReseau(x);
    var expire = function (n) {
      var a = el("a", { class: "rep-media-expire", href: lien, target: "_blank", rel: "noopener", text: "Aperçu expiré : voir sur " + St.RESEAUX[x.reseau].nom });
      n.replaceWith(a);
    };
    return el("div", { class: "rep-medias" }, ms.map(function (m) {
      if (m.type === "image" || m.type === "autocollant") {
        var im = el("img", { src: m.apercu || m.url, alt: m.type === "autocollant" ? "Autocollant" : "Photo envoyée", loading: "lazy", referrerpolicy: "no-referrer" });
        var a = el("a", { class: "rep-media" + (m.type === "autocollant" ? " autocollant" : ""), href: m.url || m.apercu, target: "_blank", rel: "noopener", title: "Ouvrir en grand" }, [im]);
        im.onerror = function () { expire(a); };
        return a;
      }
      if (m.type === "video" && m.url) {
        var v = el("video", { src: m.url, poster: m.apercu || null, controls: true, preload: "metadata", playsinline: true, referrerpolicy: "no-referrer" });
        v.onerror = function () { expire(box); };
        var box = el("div", { class: "rep-media video" }, [v]);
        return box;
      }
      if (m.type === "audio") return el("audio", { class: "rep-audio", src: m.url, controls: true, preload: "none" });
      var nom = m.nom || { video: "Vidéo", story: "Story", partage: "Publication ou lien partagé", fichier: "Fichier joint" }[m.type] || "Pièce jointe";
      var site = m.type === "partage" && m.url ? hote(m.url) : "";
      return el("a", { class: "rep-media-lien", href: m.url || lien, target: "_blank", rel: "noopener", title: m.url || "" }, [St.icone("lien"), el("span", {}, [nom, site && site !== nom ? el("small", { text: " · " + site }) : null])]);
    }));
  }

  // ---------- Une carte ----------
  function carte(x) {
    var e = St.espace(x.espace_id) || {}, c = x.contexte || {}, fait = A_FAIRE.indexOf(x.statut) < 0, tard = trop24(x) && !fait;
    var zone = el("textarea", { rows: Math.min(8, Math.max(3, Math.ceil(String(x.reponse || "").length / 60) + 1)), "aria-label": "Réponse", "data-auto": "1",
      placeholder: x.statut === "a-traiter" ? "L'agent prépare une réponse…" : "Écrivez votre réponse", onchange: function () { enregistrerTexte(x, zone); var c = coche && coche.querySelector("input"); if (c) c.disabled = !pret(x); } });
    zone.value = x.reponse || "";
    if (fait) zone.readOnly = true; else zones[x.id] = zone;
    var coche = fait ? null : el("label", { class: "rep-coche", title: pret(x) ? "Sélectionner pour l'envoi groupé" : "Pas encore prête : réponse vide, [à compléter] ou trop ancienne" }, [
      el("input", { type: "checkbox", checked: choisis[x.id] ? true : null, disabled: pret(x) ? null : true, "aria-label": "Sélectionner",
        onchange: function (ev) { if (ev.currentTarget.checked) choisis[x.id] = true; else delete choisis[x.id]; St.dessiner(false); } })]);
    var lien = ouvrirSurReseau(x);
    var fil = (c.avant || []).length ? el("ol", { class: "rep-fil" }, c.avant.map(function (m) { return el("li", { class: m.de === "marque" ? "marque" : "" }, [m.de === "marque" ? e.nom + " : " : ""].concat((m.medias || []).length && /^\[/.test(m.texte || "") ? [] : avecLiens(m.texte || "…"), [blocMedias(x, m.medias || [])])); })) : null;
    var contexte = x.type === "commentaire"
      ? (c.legende || c.image ? el("a", { class: "rep-contexte", href: c.lien || null, target: "_blank", rel: "noopener" }, [
          c.image ? el("img", { src: c.image, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : null,
          el("span", {}, [el("small", { text: "Sous la publication" + (c.date ? " du " + St.fmt(c.date, { day: "numeric", month: "short" }) : "") }), el("span", { class: "rep-legende", text: c.legende || "(sans légende)" })])]) : null)
      : fil;
    var actions = fait ? [
      x.statut === "envoyee" ? el("span", { class: "rep-etat ok" }, [St.icone("valider"), "Envoyée " + St.ilya(x.envoyee_le || x.modifie_le)]) : null,
      x.statut === "deja-repondu" ? el("span", { class: "rep-etat" }, [St.icone("lu"), "Répondu depuis l'application"]) : null,
      x.statut === "ignoree" ? el("button", { type: "button", class: "btn-texte petit", text: "Remettre à faire", onclick: function () { reprendre(x); } }) : null,
      boutonAimer(x),
      lien ? el("a", { class: "btn-texte petit", href: lien, target: "_blank", rel: "noopener", text: "Voir sur " + St.RESEAUX[x.reseau].nom }) : null
    ] : [
      tard ? el("button", { type: "button", class: "btn-plein petit", onclick: function () { copier(zone.value).then(function () { if (lien) window.open(lien, "_blank", "noopener"); }); } }, [St.icone("copier"), "Copier et ouvrir " + St.RESEAUX[x.reseau].nom])
        : el("button", { type: "button", class: "btn-plein petit", disabled: x.statut === "a-traiter" && !zone.value ? true : null, onclick: function (ev) { envoyer(x, zone.value, ev.currentTarget); } }, [St.icone("envoyer"), "Envoyer"]),
      el("button", { type: "button", class: "btn-texte petit mx-actualiser", title: "Demander une autre proposition", onclick: function (ev) { refaire(x, ev.currentTarget); } }, [St.icone("rafraichir"), "Refaire"]),
      tard ? null : el("button", { type: "button", class: "btn-texte petit", title: "Copier la réponse", onclick: function () { copier(zone.value); } }, [St.icone("copier"), "Copier"]),
      boutonAimer(x),
      el("button", { type: "button", class: "btn-texte petit", text: x.categorie === "spam" ? "Ne pas répondre" : "Ignorer", onclick: function () { ignorer(x); } })
    ];
    return el("article", { class: "prop-carte rep-carte" + (fait ? " fait" : ""), style: { "--c": e.couleur || "#1E1A17", "--cf": St.foncee(e.couleur || "#1E1A17") } }, [
      el("header", { class: "prop-tete" }, [coche, St.logoEspace(e, "petit"), el("span", { class: "rep-qui" }, [
        el("b", { text: x.auteur_nom || "Quelqu'un" }),
        el("small", { text: [e.nom, St.RESEAUX[x.reseau].nom + (x.type === "message" ? ", message privé" : ", commentaire"), St.ilya(x.recu_le)].join(" · ") })]),
        x.categorie ? el("span", { class: "rep-cat c-" + x.categorie, text: CATEGORIES[x.categorie] || x.categorie }) : null]),
      contexte,
      x.type === "commentaire" ? fil : null,
      el("blockquote", { class: "rep-recu" }, avecLiens(x.texte || "…")),
      blocMedias(x),
      x.conseil && !fait ? el("p", { class: "rep-conseil" }, [St.icone("etincelle"), x.conseil]) : null,
      tard ? el("p", { class: "rep-conseil" }, [St.icone("horloge"), "Plus de " + (HUMAN_AGENT ? "7 jours" : "24 h") + " depuis son message : Meta ne laisse plus répondre depuis le studio. Copiez la réponse et envoyez-la depuis l'application."])
        : (!fait && resteMessage(x) !== null && resteMessage(x) < 6 * 3600000 ? el("p", { class: "rep-conseil" }, [St.icone("horloge"), "Plus que " + Math.max(1, Math.round(resteMessage(x) / 3600000)) + " h pour répondre depuis le studio (Meta ferme ensuite la conversation aux outils)."]) : null),
      x.erreur && !fait && !(tard && /HUMAN_AGENT/.test(x.erreur)) ? el("p", { class: "rep-erreur", text: "Pas envoyé : " + x.erreur }) : null,
      el("div", { class: "prop-partie" }, [el("h4", { text: fait ? "Réponse" : x.reponse_agent && x.reponse ? "Réponse préparée par l'agent" : "Votre réponse" }), zone]),
      el("footer", { class: "prop-actions" }, actions)]);
  }

  // ---------- Page ----------
  V.reponses = function (r) {
    var q = r.query || {}, etat = q.etat || "a-faire", type = q.type || "", ec = q.client ? St.espaceSlug(q.client) : null;
    var tous = echanges();
    var parEtat = { "a-faire": function (x) { return A_FAIRE.indexOf(x.statut) >= 0; }, envoyees: function (x) { return x.statut === "envoyee" || x.statut === "deja-repondu"; }, ignorees: function (x) { return x.statut === "ignoree"; } };
    var filtre = function (x, sauf) {
      return (sauf === "etat" || parEtat[etat](x)) && (sauf === "type" || !type || x.type === type) && (sauf === "client" || !ec || x.espace_id === ec.id);
    };
    var adr = function (o) { var p = Object.assign({ etat: etat, type: type, client: ec ? ec.slug : "" }, o), s = new URLSearchParams(); Object.keys(p).forEach(function (k) { if (p[k] && !(k === "etat" && p[k] === "a-faire")) s.set(k, p[k]); }); var t = s.toString(); return "#reponses" + (t ? "?" + t : ""); };
    var puce = function (texte, href, actif, n) { return el("a", { class: "puce" + (actif ? " active" : ""), href: href }, [texte, n != null ? el("span", { text: String(n) }) : null]); };
    var page = el("div", { class: "vue-reponses pile" });
    var lancer = el("button", { type: "button", class: "btn-texte petit mx-actualiser", onclick: function (ev) {
      var b = ev.currentTarget; b.disabled = true; b.classList.add("tourne");
      (St.X.demo ? new Promise(function (res) { setTimeout(res, 600); }) : St.appel("reponses", { action: "passage" }).then(function (r) { return St.charger(["echanges", "agents_passages"]).then(function () { return r || {}; }); }))
        .then(function (r) {
          var pb = (r && r.problemes) || [];
          if (pb.length) St.signaler("Relevé incomplet : " + pb.join(" ; "), true);
          else St.signaler(r && r.nouveaux ? r.nouveaux + (r.nouveaux > 1 ? " nouveaux échanges relevés" : " nouvel échange relevé") : "Relevé fait : rien de nouveau");
        }, function (e) { St.signaler(e.message, true); }).then(function () { St.dessiner(false); });
    } }, [St.icone("rafraichir"), "Relever maintenant"]);
    page.appendChild(St.entete(null, "Réponses", "Les commentaires et messages privés de vos clientes, avec la réponse préparée par votre agent dans le ton de chaque marque. Rien ne part sans votre clic.", [lancer]));

    var relies = (S.metaComptes || []).filter(function (c) { return c.espace_id; });
    if (!St.X.demo && !relies.length) page.appendChild(el("p", { class: "rep-avertir" }, ["Aucun compte Instagram ou Facebook n'est encore associé à une cliente. ",
      el("a", { href: "#reglages?onglet=reseaux", text: "Réglages › Réseaux sociaux" }), " : reliez Facebook et Instagram, puis associez chaque compte à sa cliente."]));

    var espacesAvec = St.espacesActifs().filter(function (e) { return tous.some(function (x) { return x.espace_id === e.id; }); });
    page.appendChild(el("div", { class: "barre-filtres" }, [
      el("div", { class: "puces-filtre" }, [
        puce("À faire", adr({ etat: "a-faire" }), etat === "a-faire", tous.filter(function (x) { return parEtat["a-faire"](x) && filtre(x, "etat"); }).length),
        puce("Répondus", adr({ etat: "envoyees" }), etat === "envoyees", null),
        puce("Mis de côté", adr({ etat: "ignorees" }), etat === "ignorees", null)]),
      el("div", { class: "puces-filtre" }, [
        puce("Tout", adr({ type: "" }), !type), puce("Commentaires", adr({ type: "commentaire" }), type === "commentaire"), puce("Messages privés", adr({ type: "message" }), type === "message")])]));
    if (espacesAvec.length > 1) page.appendChild(el("div", { class: "puces-filtre" }, [puce("Toutes les clientes", adr({ client: "" }), !ec)].concat(espacesAvec.map(function (e) {
      return puce(e.nom, adr({ client: e.slug }), ec && ec.id === e.id, tous.filter(function (x) { return x.espace_id === e.id && filtre(x, "client"); }).length || null);
    }))));

    var liste = tous.filter(function (x) { return filtre(x); }).sort(function (a, b) {
      // À faire : les messages privés d'abord (fenêtre de 24 h), puis du plus récent au plus ancien
      if (etat === "a-faire" && a.type !== b.type) return a.type === "message" ? -1 : 1;
      return String(etat === "a-faire" ? b.recu_le : (b.envoyee_le || b.modifie_le || b.recu_le)).localeCompare(String(etat === "a-faire" ? a.recu_le : (a.envoyee_le || a.modifie_le || a.recu_le)));
    }).slice(0, 120);
    if (etat === "a-faire" && liste.length) {
      zones = {};
      var cartes = liste.map(carte);   // remplit zones, pour juger ce qui est prêt
      var prets = liste.filter(pret), sel = prets.filter(function (x) { return choisis[x.id]; });
      Object.keys(choisis).forEach(function (id) { if (!prets.some(function (x) { return x.id === id; })) delete choisis[id]; });
      var tout = sel.length === prets.length && prets.length > 0;
      page.appendChild(el("div", { class: "rep-groupe" }, [
        el("label", { class: "rep-coche" }, [el("input", { type: "checkbox", checked: tout ? true : null, disabled: prets.length ? null : true,
          onchange: function () { prets.forEach(function (x) { if (tout) delete choisis[x.id]; else choisis[x.id] = true; }); St.dessiner(false); } }),
          el("span", { text: prets.length ? (tout ? "Tout décocher" : "Tout sélectionner (" + prets.length + " prête" + (prets.length > 1 ? "s" : "") + ")") : "Aucune réponse prête pour l'instant" })]),
        el("button", { type: "button", class: "btn-plein petit", disabled: sel.length ? null : true, onclick: function (ev) { envoyerGroupe(sel, ev.currentTarget); } },
          [St.icone("etincelle"), sel.length ? "Répondre avec l'IA (" + sel.length + ")" : "Répondre avec l'IA"]),
        el("small", { text: "Cochez les commentaires ou messages : leurs réponses préparées partent en un clic. Celles avec un [à compléter] restent à finir à la main." })]));
      page.appendChild(el("div", { class: "prop-liste rep-liste" }, cartes));
    } else page.appendChild(liste.length ? el("div", { class: "prop-liste rep-liste" }, liste.map(carte))
      : St.vide(etat === "a-faire" ? "Rien à répondre pour le moment. L'agent relève les commentaires et messages toutes les 15 minutes." : "Rien ici pour le moment."));
    return page;
  };

  // ======================================================================
  // Démonstration : échanges fictifs (marques de démonstration)
  // ======================================================================
  function autreDemo(x) {
    var e = St.espace(x.espace_id) || {};
    return x.type === "message" ? "Bonjour et merci pour votre message ! Je regarde ça avec l'équipe de " + e.nom + " et je reviens vers vous dans la journée."
      : "Merci beaucoup, ça nous fait très plaisir ! À très vite chez " + e.nom + ".";
  }
  function demo() {
    if (!St.X.demo || S.echanges) return;
    var t = function (h) { return new Date(Date.now() - h * 3600000).toISOString(); };
    var E = {}; S.espaces.forEach(function (e) { E[e.slug] = e.id; });
    var img = function (slug) { var m = S.medias.filter(function (x) { return x.espace_id === E[slug] && x.type === "image"; })[0]; return m ? St.urlMedia(m, true) : null; };
    var L = [
      { espace_id: E["maison-ondine"], reseau: "instagram", type: "commentaire", auteur_nom: "claire.dmt", texte: "Sublime ce bouquet ! Vous livrez sur Roubaix ?", recu_le: t(1.2), categorie: "question",
        reponse: "Merci Claire ! Oui, nous livrons sur Roubaix [à compléter : jours et frais de livraison]. Le plus simple : nous écrire en message privé avec la date souhaitée.", conseil: "Vérifiez les jours et frais de livraison avant d'envoyer.",
        contexte: { legende: "Les tulipes sont arrivées. Jaunes, blanches, perroquet : venez choisir les vôtres.", image: img("maison-ondine"), lien: "https://www.instagram.com/", date: t(20) } },
      { espace_id: E["maison-ondine"], reseau: "instagram", type: "message", auteur_nom: "julien_r", texte: "Bonjour, je voudrais commander un bouquet pour samedi, budget 40 €, c'est possible ?", recu_le: t(3), categorie: "reservation",
        reponse: "Bonjour Julien, avec plaisir ! Pour 40 €, nous pouvons composer un joli bouquet de saison. Vous préférez des couleurs douces ou vives ? Et vous passez le chercher ou on le livre ?",
        contexte: { avant: [], medias: img("maison-ondine") ? [{ type: "image", url: img("maison-ondine"), apercu: img("maison-ondine") }] : [] } },
      { espace_id: E["cafe-lumiere"], reseau: "facebook", type: "commentaire", auteur_nom: "Martine Lefebvre", texte: "Vous êtes ouverts le dimanche matin ?", recu_le: t(5), categorie: "horaires",
        reponse: "Bonjour Martine ! [à compléter : horaires du dimanche]. On vous garde une place au soleil.", conseil: "Les horaires du dimanche ne sont pas dans le brief : à compléter.",
        contexte: { legende: "Nouveau : le brunch du week-end, avec pain maison et confiture de saison.", image: img("cafe-lumiere"), lien: "https://www.facebook.com/", date: t(30) } },
      { espace_id: E["cafe-lumiere"], reseau: "instagram", type: "commentaire", auteur_nom: "promo.followers.247", texte: "Envie de 10k abonnés ? Écris-nous en DM", recu_le: t(6), categorie: "spam", reponse: null,
        conseil: "Message indésirable : mieux vaut ne pas répondre (vous pouvez le masquer depuis Instagram).", contexte: { legende: "Le latte du mois : noisette et cannelle.", image: img("cafe-lumiere"), lien: "https://www.instagram.com/", date: t(28) } },
      { espace_id: E["studio-ecrin"], reseau: "instagram", type: "commentaire", auteur_nom: "ines.nails", texte: "Trop belle cette couleur, c'est quelle référence ?", recu_le: t(9), categorie: "question",
        reponse: "Merci Inès ! C'est notre [à compléter : nom de la teinte]. Elle est disponible en salon, on vous la pose quand vous voulez.",
        contexte: { legende: "Le bordeaux, la couleur de la saison.", image: img("studio-ecrin"), lien: "https://www.instagram.com/", date: t(40) } },
      { espace_id: E["studio-ecrin"], reseau: "facebook", type: "message", auteur_nom: "Sophie Martin", texte: "Bonjour, ma pose a sauté au bout de 3 jours, je suis déçue.", recu_le: t(30), categorie: "plainte",
        reponse: "Bonjour Sophie, merci de nous l'avoir dit, et désolées pour ce désagrément. Pouvez-vous nous dire quand vous êtes disponible ? Nous regardons ça ensemble au salon.", conseil: "Sujet délicat : relisez bien le ton avant d'envoyer.",
        contexte: { avant: [{ de: "marque", texte: "Merci pour votre visite, à bientôt !" }] } },
      { espace_id: E["atelier-sable"], reseau: "instagram", type: "commentaire", auteur_nom: "marie.ceram", texte: "Magnifique", recu_le: t(26), categorie: "merci", reponse: "Merci Marie !", statut: "envoyee", envoyee_le: t(25),
        contexte: { legende: "Sortie du four : la série « Dune ».", image: img("atelier-sable"), lien: "https://www.instagram.com/", date: t(48) } }
    ];
    S.echanges = L.filter(function (x) { return x.espace_id; }).map(function (x, i) {
      return Object.assign({ id: "rep-demo-" + i, compte_id: null, meta_id: "demo-" + i, statut: "proposee", reponse_agent: true, cree_le: x.recu_le, modifie_le: x.recu_le }, x);
    });
    if (S.passages && !S.passages.some(function (p) { return p.agent === "reponses"; }))
      S.passages.push({ id: 99, agent: "reponses", debut: t(0.3), fin: t(0.3), resume: "2 nouveaux commentaires ou messages, 2 réponses préparées" });
  }
})(window.Studio);

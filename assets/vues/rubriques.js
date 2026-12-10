/* Étape 7 : les rubriques de chaque client (équipe et invitations, brief, messages, rapports, veille, partenariats,
   temps et facturation, notes internes), les pages Tâches, Prospects et Réglages, l'assistant (touche /) et le brief du jour.
   Côté client, seuls le brief, les rapports et les messages sont ouverts (#brief, #rapports, #messages), et seulement
   ce que Lili a partagé : en ligne, les règles de la base filtrent ; en démonstration, la même règle est imitée ici. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V, MARQUE = window.MARQUE || {};
  var euros = function (n) { return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(+n || 0); };
  var nombre = function (n) { return n == null || n === "" ? "—" : new Intl.NumberFormat("fr-FR").format(n); };
  var maintenant = function () { return new Date().toISOString(); };
  function champ(libelle, saisie, aide) { return el("label", { class: "champ" }, [el("span", { text: libelle }), saisie, aide ? el("small", { text: aide }) : null]); }
  function texte(valeur, o) { o = o || {}; return el(o.lignes ? "textarea" : "input", Object.assign({ type: o.lignes ? null : (o.type || "text"), rows: o.lignes || null, value: o.lignes ? null : (valeur == null ? "" : valeur), placeholder: o.aide || null }, o.attrs || {}), o.lignes && valeur ? [String(valeur)] : []); }
  function choix(options, valeur, o) {
    return el("select", Object.assign({ "aria-label": (o && o.nom) || null }, (o && o.attrs) || {}), options.map(function (x) { return el("option", { value: x[0], selected: String(x[0]) === String(valeur == null ? "" : valeur), text: x[1] }); }));
  }
  function confirmer(titre, sous, bouton, action, danger) {
    St.fenetre({ titre: titre, sous: sous, actions: [{ texte: "Annuler" }, { texte: bouton, principal: true, action: function (fermer) { fermer(); action(); } }], classe: danger ? "danger" : "" });
  }
  // Ce que voit la personne : Lili tout ; un client (en démonstration) seulement ce qui est partagé dans son espace
  function du(liste, e) {
    return liste.filter(function (x) { return x.espace_id === e.id && (St.estLili() || !St.X.demo || x.visibilite === "partage" || x.visibilite == null); });
  }
  function enteteClient(titre, phrase) { return St.estLili() ? null : St.entete(null, titre, phrase); }
  function basculePartage(table, lignes, apres) {
    var partage = lignes.length && lignes.every(function (l) { return l.visibilite === "partage"; });
    return el("button", { type: "button", class: "bascule" + (partage ? " active" : ""), "aria-pressed": partage ? "true" : "false",
      title: partage ? "Le client le voit. Cliquer pour le rendre interne." : "Seule Lili le voit. Cliquer pour le partager avec le client.",
      onclick: function () {
        Promise.all(lignes.map(function (l) { return St.maj(table, l.id, { visibilite: partage ? "interne" : "partage" }); }))
          .then(function () { St.signaler(partage ? "Redevenu interne" : "Partagé avec le client"); (apres || St.dessiner)(false); });
      } }, [St.icone(partage ? "oeil" : "cadenas"), partage ? "Partagé avec le client" : "Interne"]);
  }
  function echapper(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  // Une page imprimable (rapport, facture, devis) : nouvelle fenêtre, puis « Enregistrer en PDF » dans la boîte d'impression
  function imprimer(titre, corps) {
    var w = window.open("", "_blank"); if (!w) { St.signaler("La fenêtre d'impression a été bloquée par le navigateur", true); return; }
    w.document.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>' + echapper(titre) + '</title>' +
      '<link rel="stylesheet" href="' + new URL("assets/polices/polices.css", location.href).href + '">' +
      '<style>@page{size:A4;margin:16mm}body{font:13px/1.5 Geist,system-ui,sans-serif;color:#1E1A17;margin:0}h1,h2{font-family:"Bodoni Moda",Georgia,serif;font-weight:500;margin:0}' +
      'h1{font-size:30px}h2{font-size:18px;margin:22px 0 8px}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid #E7E0D5;vertical-align:top}' +
      'th{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#6F665E;font-weight:600}.n{text-align:right;font-family:"Geist Mono",monospace;white-space:nowrap}' +
      '.deux{display:flex;justify-content:space-between;gap:30px;margin:18px 0}.petit{color:#5F574F;font-size:12px}.filet{height:3px;background:#A9553A;width:46px;margin:10px 0 18px}' +
      '.totaux{margin-left:auto;width:280px}.totaux td{border:0;padding:4px 6px}.totaux tr:last-child td{font-weight:600;border-top:1px solid #1E1A17;padding-top:8px}' +
      'q{font-family:"Bodoni Moda",Georgia,serif;font-style:italic;font-size:15px}.brouillon{position:fixed;top:40%;left:0;right:0;text-align:center;font:600 60px Geist;color:rgba(169,85,58,.12);transform:rotate(-18deg)}' +
      '</style></head><body>' + corps + '<script>document.fonts.ready.then(function(){setTimeout(function(){print()},150)})<\/script></body></html>');
    w.document.close();
  }
  function entreprise() { return ((S.reglages.filter(function (r) { return r.cle === "entreprise"; })[0] || {}).valeur) || {}; }

  // ======================================================================
  // Équipe de l'espace : les personnes invitées (clients, photographe…) et l'invitation par lien
  // ======================================================================
  V.rub_equipe = function (r, e) {
    var ms = S.membres.filter(function (m) { return m.espace_id === e.id; });
    var liste = ms.length ? el("ul", { class: "equipe" }, ms.map(function (m) {
      var p = St.personne(m.personne_id) || {};
      return el("li", {}, [
        el("span", { class: "avatar", style: { "--c": e.couleur }, text: St.initiales(p.nom || p.email) }),
        el("span", { class: "equipe-texte" }, [el("b", { text: p.nom || p.email || "Sans nom" }), el("small", { text: [p.email, m.fonction].filter(Boolean).join(" · ") })]),
        el("span", { class: "etiquette", text: m.role === "invite" ? "Invité" : "Client" }),
        el("button", { type: "button", class: "btn-texte", title: "Renvoyer un lien de connexion", onclick: function () { envoyerInvitation(e, { email: p.email, nom: p.nom, role: m.role, fonction: m.fonction }); } }, ["Renvoyer un lien"]),
        el("button", { type: "button", class: "btn-icone", "aria-label": "Retirer " + (p.nom || "") + " de l'espace", onclick: function () {
          confirmer("Retirer " + (p.nom || "cette personne") + " ?", "Son compte reste, mais elle ne voit plus l'espace " + e.nom + ".", "Retirer", function () {
            (St.X.demo ? St.supprimer("membres", { espace_id: e.id, personne_id: m.personne_id }) : St.appel("inviter", { retirer: true, espace_id: e.id, personne_id: m.personne_id }).then(St.charger))
              .then(function () { St.signaler("Retiré de l'espace"); St.dessiner(false); }, function (x) { St.signaler(x.message, true); });
          });
        } }, [St.icone("fermer")])
      ]);
    })) : St.vide("Personne n'est encore invité dans cet espace.");
    return el("div", { class: "rubrique-etroite" }, [
      el("div", { class: "barre-outils" }, [el("p", { class: "phrase", text: "Chaque personne invitée reçoit un lien pour choisir son mot de passe. Un client voit son espace et ce que vous partagez ; un invité, seulement ce qui lui est partagé." }),
        el("button", { type: "button", class: "btn-plein", onclick: function () { inviter(e); } }, [St.icone("plus"), "Inviter"])]),
      liste
    ]);
  };
  function inviter(e) {
    var nom = texte("", { aide: "Prénom et nom" }), email = texte("", { type: "email", aide: "adresse@exemple.fr" }), fonction = texte("", { aide: "Responsable marketing, photographe…" });
    var role = choix([["client", "Client : voit son espace et ce qui est partagé"], ["invite", "Invité : seulement ce qui lui est partagé"]], "client", { nom: "Rôle" });
    St.fenetre({ titre: "Inviter dans " + e.nom, sous: "Un lien de connexion part depuis votre boîte Gmail si elle est reliée ; sinon, vous le copiez et l'envoyez vous-même.",
      corps: [champ("Nom", nom), champ("E-mail", email), champ("Fonction", fonction), champ("Rôle", role)],
      actions: [{ texte: "Annuler" }, { texte: "Inviter", principal: true, action: function (fermer) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) { email.focus(); return; }
        fermer(); envoyerInvitation(e, { email: email.value.trim(), nom: nom.value.trim(), role: role.value, fonction: fonction.value.trim() });
      } }] });
  }
  function envoyerInvitation(e, o) {
    if (St.X.demo) {
      var deja = S.personnes.filter(function (p) { return p.email === o.email; })[0], id = deja ? deja.id : St.uuid();
      if (!deja) S.personnes.push({ id: id, nom: o.nom || o.email.split("@")[0], email: o.email, role: o.role });
      if (!S.membres.some(function (m) { return m.espace_id === e.id && m.personne_id === id; })) S.membres.push({ espace_id: e.id, personne_id: id, role: o.role, fonction: o.fonction || null });
      St.signaler("Démonstration : invitation simulée, rien n'est envoyé"); St.dessiner(false); return;
    }
    St.signaler("Invitation en cours…");
    St.appel("inviter", { espace_id: e.id, email: o.email, nom: o.nom, role: o.role, fonction: o.fonction }).then(function (res) {
      return St.charger().then(function () {
        St.dessiner(false);
        if (res.envoye) St.signaler("Invitation envoyée à " + o.email);
        else montrerLien(res.lien, o.email);
      });
    }).catch(function (x) { St.signaler("Invitation impossible : " + x.message, true); });
  }
  function montrerLien(lien, email) {
    var champLien = el("input", { type: "text", readonly: true, value: lien, onfocus: function (ev) { ev.target.select(); } });
    St.fenetre({ titre: "Lien d'invitation", sous: "La boîte Gmail n'est pas encore reliée (page Mails) : envoyez ce lien à " + email + " vous-même. Il est valable 24 heures et ne sert qu'une fois.",
      corps: [champLien], actions: [{ texte: "Fermer" }, { texte: "Copier le lien", principal: true, action: function (fermer) {
        navigator.clipboard.writeText(lien).then(function () { St.signaler("Lien copié"); fermer(); }, function () { champLien.select(); });
      } }] });
  }

  // ======================================================================
  // Brief et ligne éditoriale : Lili le tient, le client le lit (une fois partagé)
  // ======================================================================
  var CHAMPS_BRIEF = [["cible", "Cible", "Qui la marque veut toucher : âge, lieu, habitudes"], ["ton", "Ton", "Comment la marque parle : chaleureux, expert, drôle…"],
    ["objectifs", "Objectifs", "Ce que l'on cherche ce trimestre : notoriété, réservations, recrutement…"]];
  function briefDe(e) { return S.briefs.filter(function (b) { return b.espace_id === e.id; })[0] || null; }
  function liste(v) { return Array.isArray(v) ? v.map(function (x) { return typeof x === "string" ? x : (x && (x.nom || x.libelle)) || ""; }).filter(Boolean) : []; }
  function prenomLili() { return ((window.MARQUE || {}).proprietaire || "Lili").split(" ")[0]; }
  // Brief de la cliente : un message « Brief : … » dans la conversation de son espace (fichiers dans sa médiathèque,
  // dossier « Briefs ») ; Lili est prévenue comme pour tout message (cloche, appareil, e-mail).
  function faireBrief(e) {
    var objet = el("input", { type: "text", maxlength: 140, placeholder: "Ex. : soirée de Noël du 19 décembre" });
    var detail = el("textarea", { rows: 6, placeholder: "Ce que vous voulez mettre en avant, le message, les infos pratiques (horaires, prix, lien)…" });
    var du = el("input", { type: "date" }), au = el("input", { type: "date" });
    var reseaux = el("input", { type: "text", maxlength: 140, placeholder: "Instagram, Facebook, stories… (facultatif)" });
    var pieces = [], liste = el("div", { class: "pieces-idee" });
    var fichier = el("input", { type: "file", multiple: true, hidden: true, accept: "image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip", onchange: function () {
      Array.prototype.slice.call(fichier.files || []).forEach(function (f) { if (pieces.length < 10) pieces.push(f); }); fichier.value = ""; peindre(); } });
    function peindre() {
      liste.textContent = "";
      pieces.forEach(function (f, i) { liste.appendChild(el("span", { class: "puce" }, [St.icone(/^image\//.test(f.type) ? "publications" : "trombone"), f.name,
        el("button", { type: "button", class: "btn-icone petit", "aria-label": "Retirer " + f.name, onclick: function () { pieces.splice(i, 1); peindre(); } }, [St.icone("fermer")])])); });
      liste.appendChild(el("button", { type: "button", class: "btn-texte", onclick: function () { fichier.click(); } }, [St.icone("trombone"), pieces.length ? "Ajouter un fichier" : "Joindre des photos ou des fichiers"]));
    }
    peindre();
    var jour = function (v) { return v ? St.fmt(new Date(v + "T12:00:00"), { weekday: "long", day: "numeric", month: "long" }) : ""; };
    St.fenetre({ titre: "Faire un brief", sous: prenomLili() + " le reçoit tout de suite et vous répond dans vos messages.", classe: "large", corps: [
      champ("Le sujet", objet), champ("Ce que vous voulez", detail),
      el("div", { class: "deux-colonnes" }, [champ("À partir du", du), champ("Jusqu'au", au, "Facultatif")]),
      champ("Où le publier", reseaux), liste, fichier
    ], actions: [{ texte: "Annuler" }, { texte: "Envoyer le brief", principal: true, action: function (fermer) {
      if (!objet.value.trim()) { objet.focus(); return; }
      if (!detail.value.trim()) { detail.focus(); return; }
      var dates = du.value ? (au.value && au.value !== du.value ? "Du " + jour(du.value) + " au " + jour(au.value) : "Le " + jour(du.value)) : "";
      var texteBrief = ["Brief : " + objet.value.trim(), dates ? "Dates : " + dates : "", reseaux.value.trim() ? "Où : " + reseaux.value.trim() : "", "", detail.value.trim()]
        .filter(function (x, i) { return x || i === 3; }).join("\n");
      St.signaler(pieces.length ? "Envoi du brief et de " + pieces.length + " fichier" + (pieces.length > 1 ? "s" : "") + "…" : "Envoi du brief…");
      Promise.all(pieces.map(function (f) { return St.televerser(f, e.id, "Briefs"); }))
        .then(function (medias) { return St.creer("messages", { espace_id: e.id, auteur_id: S.moi.id, contenu: texteBrief, pieces: medias.filter(Boolean).map(function (m) { return { media_id: m.id }; }) }); })
        .then(function () { fermer(); St.signaler("Brief envoyé à " + prenomLili()); St.dessiner(false); }, function (x) { St.signaler("Envoi impossible : " + x.message, true); });
    } }] });
    setTimeout(function () { objet.focus(); }, 50);
  }
  V.rub_brief = function (r, e) {
    var b = briefDe(e);
    if (!St.estLili()) {
      // La cliente fait un brief (09/12/2026, demande d'Antonin) : il part dans la conversation, Lili est prévenue
      var faire = el("button", { type: "button", class: "btn-plein", onclick: function () { faireBrief(e); } }, [St.icone("plus"), "Faire un brief"]);
      var envoyes = S.messages.filter(function (m) { return m.espace_id === e.id && /^Brief : /.test(m.contenu || ""); })
        .sort(function (x, y) { return String(y.cree_le).localeCompare(String(x.cree_le)); });
      var blocEnvoyes = envoyes.length ? el("section", { class: "bloc brief-lu" }, [el("h2", { text: "Vos briefs envoyés" }),
        el("ul", { class: "briefs-envoyes" }, envoyes.slice(0, 10).map(function (m) {
          return el("li", {}, [el("a", { href: "#messages", text: (m.contenu || "").split("\n")[0].replace(/^Brief : /, "") }), el("small", { text: " · " + St.ilya(m.cree_le) })]); }))]) : null;
      var tete = el("div", { class: "barre-outils" }, [el("p", { class: "phrase", text: "Une opération, un événement, une envie ? Écrivez-le ici, " + prenomLili() + " le reçoit tout de suite." }), faire]);
      if (!b || (St.X.demo && b.visibilite !== "partage")) return el("div", { class: "rubrique-etroite" }, [enteteClient("Brief"), tete, blocEnvoyes].filter(Boolean));
      var sec = function (t, contenu) { return contenu ? el("section", { class: "bloc brief-lu" }, [el("h2", { text: t }), contenu]) : null; };
      var puces = function (l, cls) { return l.length ? el("ul", { class: "puces-mots " + (cls || "") }, l.map(function (x) { return el("li", { text: x }); })) : null; };
      return el("div", { class: "rubrique-etroite" }, [enteteClient("Brief", "Ce qui guide chaque publication de " + e.nom + "."), tete, blocEnvoyes,
        el("div", { class: "pile" }, [sec("Cible", b.cible && el("p", { text: b.cible })), sec("Ton", b.ton && el("p", { text: b.ton })),
          sec("Piliers éditoriaux", puces(liste(b.piliers))), sec("Mots à utiliser", puces(b.mots_oui || [], "oui")), sec("Mots à éviter", puces(b.mots_non || [], "non")),
          sec("Objectifs", b.objectifs && el("p", { text: b.objectifs }))])]);
    }
    var sauver = function (champs) { return St.enregistrer("briefs", Object.assign({ espace_id: e.id, modifie_le: maintenant() }, champs)).then(function () { St.signaler("Brief enregistré"); }); };
    var zones = CHAMPS_BRIEF.map(function (c) {
      var t = texte(b && b[c[0]], { lignes: 3, aide: c[2] }); t.dataset.auto = "1"; t.addEventListener("change", function () { var o = {}; o[c[0]] = t.value.trim() || null; sauver(o); });
      return champ(c[1], t);
    });
    var enListe = function (nom, libelle, aide, json) {
      var v = b ? (json ? liste(b[nom]) : b[nom] || []) : [], t = texte(v.join("\n"), { lignes: 3, aide: aide });
      t.dataset.auto = "1";
      t.addEventListener("change", function () { var o = {}; o[nom] = t.value.split(/\n|;/).map(function (x) { return x.trim(); }).filter(Boolean); sauver(o); });
      return champ(libelle, t, "Un par ligne");
    };
    var partage = b && b.visibilite === "partage";
    return el("div", { class: "rubrique-etroite" }, [
      el("div", { class: "barre-outils" }, [el("p", { class: "phrase", text: b && b.modifie_le ? "Modifié " + St.ilya(b.modifie_le) + ". L'assistant s'appuie sur ce brief pour écrire." : "L'assistant s'appuie sur ce brief pour proposer des idées et des légendes." }),
        el("button", { type: "button", class: "bascule" + (partage ? " active" : ""), "aria-pressed": partage ? "true" : "false", onclick: function () {
          sauver({ visibilite: partage ? "interne" : "partage" }).then(function () { St.dessiner(false); });
        } }, [St.icone(partage ? "oeil" : "cadenas"), partage ? "Partagé avec le client" : "Interne"])]),
      el("div", { class: "bloc formulaire" }, zones.concat([
        enListe("piliers", "Piliers éditoriaux", "Coulisses de l'atelier\nConseils d'entretien", true),
        el("div", { class: "deux-colonnes" }, [enListe("mots_oui", "Mots à utiliser", "artisanal\nde saison"), enListe("mots_non", "Mots à éviter", "pas cher\npromo")]),
        enListe("concurrents", "Concurrents et inspirations", "@compte_voisin", true)
      ]))
    ]);
  };

  // ======================================================================
  // Messages : la conversation de l'espace (Lili et les clients)
  // ======================================================================
  // Messages : une vraie conversation sur toute la largeur. Jours séparés, bulles groupées par auteur, heure dans la
  // bulle, photos jointes (déposées dans la médiathèque du client, dossier « Messages »), Entrée pour envoyer.
  V.rub_messages = function (r, e) {
    var lili = St.estLili(), MARQUE = window.MARQUE || {}, prenomLili = (MARQUE.proprietaire || "Lili").split(" ")[0];
    var ms = S.messages.filter(function (m) { return m.espace_id === e.id; }).sort(function (a, b) { return String(a.cree_le).localeCompare(String(b.cree_le)); });
    var jourDe = function (d) { var j = St.joursEntre ? St.joursEntre(new Date(d), new Date()) : 0, x = new Date(d);
      if (St.memeJour(x, new Date())) return "Aujourd'hui"; var h = new Date(); h.setDate(h.getDate() - 1); if (St.memeJour(x, h)) return "Hier";
      return St.fmt(x, { weekday: "long", day: "numeric", month: "long" }) + (x.getFullYear() !== new Date().getFullYear() ? " " + x.getFullYear() : ""); };
    var lignes = [], dernierJour = "";
    ms.forEach(function (m, i) {
      var j = jourDe(m.cree_le); if (j !== dernierJour) { lignes.push(el("div", { class: "conv-jour" }, [el("span", { text: j.charAt(0).toUpperCase() + j.slice(1) })])); dernierJour = j; }
      var a = St.personne(m.auteur_id) || {}, moi = S.moi && m.auteur_id === S.moi.id;
      var prec = ms[i - 1], suiv = ms[i + 1];
      var memeAvant = prec && prec.auteur_id === m.auteur_id && jourDe(prec.cree_le) === j && new Date(m.cree_le) - new Date(prec.cree_le) < 10 * 60000;
      var memeApres = suiv && suiv.auteur_id === m.auteur_id && jourDe(suiv.cree_le) === j && new Date(suiv.cree_le) - new Date(m.cree_le) < 10 * 60000;
      var jointes = (m.pieces || []).map(function (p) { return p.media_id && St.media ? St.media(p.media_id) : null; }).filter(Boolean);
      var photos = jointes.filter(function (x) { return x.type !== "document"; }), docs = jointes.filter(function (x) { return x.type === "document"; });
      var bulle = el("div", { class: "conv-bulle" }, [
        !moi && !memeAvant ? el("b", { class: "conv-auteur", text: a.nom || (a.role === "proprietaire" ? prenomLili : "") }) : null,
        photos.length ? el("div", { class: "conv-photos n" + Math.min(photos.length, 3) }, photos.map(function (ph) { return el("button", { type: "button", class: "conv-photo", onclick: function () { St.ouvrirMedia(ph); } }, [St.image(ph)]); })) : null,
        docs.length ? el("div", { class: "conv-docs" }, docs.map(function (d) { return el("button", { type: "button", class: "conv-doc", onclick: function () { St.ouvrirFichier(d); } },
          [el("span", { class: "doc-ext", text: String((d.nom_fichier || d.chemin).split(".").pop()).toUpperCase().slice(0, 4) }), el("span", { text: St.nomMedia ? St.nomMedia(d) : d.nom_fichier || "Fichier" })]); })) : null,
        m.contenu ? el("p", { text: m.contenu }) : null,
        el("time", { datetime: m.cree_le, title: St.fmt(m.cree_le, { weekday: "long", day: "numeric", month: "long" }) + " à " + St.hm(m.cree_le), text: St.hm(m.cree_le) })]);
      lignes.push(el("div", { class: "conv-ligne" + (moi ? " moi" : "") + (memeAvant ? " suite" : "") + (memeApres ? " avant-suite" : "") }, [
        !moi ? (memeApres ? el("span", { class: "conv-avatar vide" }) : el("span", { class: "avatar conv-avatar", style: { "--c": a.role === "proprietaire" ? "var(--terre)" : e.couleur }, text: St.initiales(a.nom) })) : null, bulle]));
    });
    var fil = el("div", { class: "conv-fil", role: "log", "aria-live": "polite", "aria-label": "Messages" }, lignes.length ? lignes : [el("div", { class: "conv-vide" }, [St.icone("commentaire"),
      el("p", { text: lili ? "Aucun message avec " + e.nom + " pour l'instant." : "Écrivez ici à " + prenomLili + " : une question, une idée, une info pour la semaine." })])]);
    var saisie = el("textarea", { rows: 1, placeholder: lili ? "Écrire à " + e.nom + "…" : "Écrire à " + prenomLili + "…", "aria-label": "Message" });
    var ajuster = function () { saisie.style.height = "auto"; saisie.style.height = Math.min(saisie.scrollHeight, 180) + "px"; };
    saisie.addEventListener("input", ajuster);
    var enCours = false;
    var envoyer = function (pieces) {
      var t = saisie.value.trim(); if ((!t && !pieces) || enCours) return;
      enCours = true; saisie.value = ""; ajuster();
      St.creer("messages", { espace_id: e.id, auteur_id: S.moi.id, contenu: t, pieces: pieces || [] }).then(function () {
        enCours = false; St.dessiner(false); var f = document.querySelector(".conv-fil"); if (f) f.scrollTop = f.scrollHeight;
        var z = document.querySelector(".conv-saisie textarea"); if (z) z.focus();
      }, function () { enCours = false; saisie.value = t; });
    };
    saisie.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); envoyer(); } });
    var fichier = el("input", { type: "file", accept: "image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip", multiple: true, hidden: true, onchange: function () {
      var l = Array.prototype.slice.call(fichier.files || []); fichier.value = ""; if (!l.length) return;
      St.signaler("Envoi de " + (l.length > 1 ? l.length + " fichiers" : "« " + l[0].name + " »") + "…");
      Promise.all(l.slice(0, 10).map(function (f) { return St.televerser(f, e.id, "Messages"); }))
        .then(function (medias) { envoyer(medias.filter(Boolean).map(function (m) { return { media_id: m.id }; })); }, function (x) { St.signaler("Envoi impossible : " + x.message, true); });
    } });
    // En-tête : à qui l'on écrit
    var membres = S.membres.filter(function (m) { return m.espace_id === e.id && m.role === "client"; }).map(function (m) { return St.personne(m.personne_id); }).filter(Boolean);
    var tete = el("header", { class: "conv-tete" }, lili
      ? [St.logoEspace(e, "petit"), el("div", {}, [el("b", { text: e.nom }), el("small", { text: membres.length ? membres.map(function (p) { return (p.nom || p.email || "").split(" ")[0]; }).join(", ") + " · prévenu" + (membres.length > 1 ? "s" : "") + " par e-mail" : "Aucun client invité (rubrique Équipe)" })])]
      : [el("span", { class: "avatar", style: { "--c": "var(--terre)" }, text: St.initiales(MARQUE.proprietaire || "Lili") }), el("div", {}, [el("b", { text: MARQUE.proprietaire || "Lili" }), el("small", { text: (function (m) { return m.charAt(0).toUpperCase() + m.slice(1); })(MARQUE.metier || "community manager") + " · vous répond en général dans la journée" })])]);
    setTimeout(function () { fil.scrollTop = fil.scrollHeight; }, 0);
    return el("div", { class: "vue-conversation" + (lili ? " lili" : "") }, [enteteClient("Messages", null), el("section", { class: "conv" }, [tete, fil,
      el("div", { class: "conv-saisie" }, [
        el("button", { type: "button", class: "btn-icone", title: "Joindre des photos ou des fichiers (PDF, documents…)", "aria-label": "Joindre des fichiers", onclick: function () { fichier.click(); } }, [St.icone("trombone")]), fichier,
        saisie, el("button", { type: "button", class: "btn-plein conv-envoyer", "aria-label": "Envoyer", onclick: function () { envoyer(); } }, [St.icone("envoyer"), el("span", { text: "Envoyer" })])]),
      el("small", { class: "conv-aide", text: "Entrée pour envoyer · Maj + Entrée pour aller à la ligne" + (lili ? " · le client est prévenu par un e-mail groupé" : "") })])]);
  };

  // ======================================================================
  // Rapports : chiffres du mois par réseau, évolution, commentaire ; partagés quand Lili les publie
  // ======================================================================
  var deMois = function (m) { var t = NOMS_MOIS(m); return (/^[aeiouyéè]/i.test(t) ? "d'" : "de ") + t; };   // « d'octobre », « de novembre »
  var NOMS_MOIS = function (m) { return St.fmt(m + "T12:00:00", { month: "long", year: "numeric" }); };
  function courbe(valeurs, couleur) {
    var v = valeurs.filter(function (x) { return x != null; }); if (v.length < 2) return null;
    var min = Math.min.apply(null, v), max = Math.max.apply(null, v), l = 160, h = 40, pas = l / (valeurs.length - 1);
    var pts = valeurs.map(function (x, i) { return x == null ? null : [i * pas, h - 4 - (max === min ? (h - 8) / 2 : (x - min) / (max - min) * (h - 8))]; }).filter(Boolean);
    var s = '<svg viewBox="-3 0 ' + (l + 6) + ' ' + h + '" width="' + l + '" height="' + h + '" role="img" aria-label="Évolution"><polyline fill="none" stroke="' + couleur + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="' +
      pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ") + '"/><circle r="3" fill="' + couleur + '" cx="' + pts[pts.length - 1][0].toFixed(1) + '" cy="' + pts[pts.length - 1][1].toFixed(1) + '"/></svg>';
    return el("span", { class: "courbe", html: s });
  }
  function ecart(a, b, pct) {
    if (a == null || b == null) return null;
    var d = a - b; if (!d) return el("small", { class: "ecart", text: "=" });
    return el("small", { class: "ecart " + (d > 0 ? "plus" : "moins"), text: (d > 0 ? "+" : "−") + (pct ? Math.abs(d).toFixed(1).replace(".", ",") + " pt" : nombre(Math.abs(d))) });
  }
  var MESURES = [["abonnes", "Abonnés"], ["portee", "Portée"], ["impressions", "Impressions"], ["interactions", "Interactions"], ["engagement", "Engagement (%)"]];
  function anciensRapports(e) {
    var rs = du(S.rapports, e).filter(function (x) { return x.source !== "meta" && (St.estLili() || x.visibilite === "partage"); }), mois = Array.from(new Set(rs.map(function (x) { return x.mois; }))).sort().reverse();
    var reseaux = Array.from(new Set(rs.map(function (x) { return x.reseau; })));
    var val = function (m, res, k) { var x = rs.filter(function (y) { return y.mois === m && y.reseau === res; })[0]; return x ? x[k] : null; };
    var tendances = reseaux.length ? el("div", { class: "tendances" }, reseaux.map(function (res) {
      var serie = mois.filter(function (m) { return val(m, res, "abonnes") != null; }).slice(0, 12).reverse().map(function (m) { return val(m, res, "abonnes"); });
      var dernier = serie[serie.length - 1], avant = serie[serie.length - 2];
      return el("div", { class: "bloc tendance" }, [el("span", { class: "surtitre", text: "Abonnés " + ((St.RESEAUX[res] || {}).nom || res) }), el("b", { text: nombre(dernier) }),
        ecart(dernier, avant), courbe(serie, St.foncee(e.couleur) || "#1E1A17")]);
    })) : null;
    var cartes = mois.map(function (m, i) {
      var lignes = rs.filter(function (x) { return x.mois === m; }), prec = mois[i + 1], com = (lignes.filter(function (x) { return x.commentaire; })[0] || {}).commentaire;
      return el("section", { class: "bloc rapport" }, [
        el("header", {}, [el("h2", { text: NOMS_MOIS(m) }), St.estLili() ? basculePartage("rapports", lignes) : null,
          el("button", { type: "button", class: "btn-texte", onclick: function () { imprimerRapport(e, m, lignes, prec ? rs.filter(function (x) { return x.mois === prec; }) : []); } }, [St.icone("imprimer"), "PDF"]),
          null]),
        el("div", { class: "table-defile" }, [el("table", { class: "table-chiffres" }, [
          el("thead", {}, [el("tr", {}, [el("th", { text: "Réseau" })].concat(MESURES.map(function (k) { return el("th", { class: "n", text: k[1] }); })))]),
          el("tbody", {}, lignes.map(function (x) {
            return el("tr", {}, [el("td", { text: (St.RESEAUX[x.reseau] || {}).nom || x.reseau })].concat(MESURES.map(function (k) {
              var v = x[k[0]];
              return el("td", { class: "n" }, [k[0] === "engagement" ? (v == null ? "—" : String(v).replace(".", ",") + " %") : nombre(v), prec ? ecart(v, val(prec, x.reseau, k[0]), k[0] === "engagement") : null]);
            })));
          }))
        ])]),
        com ? el("q", { class: "commentaire-rapport", text: com }) : null
      ]);
    });
    return { tendances: tendances, cartes: cartes };
  }

  // Rapports (04/12/2026) : le 1er du mois, l'agent prépare le rapport PDF de chaque cliente (chiffres des
  // statistiques, mot de Lili proposé par Claude). Lili relit, regarde le PDF, puis « Envoyer à la cliente » :
  // chiffres figés, la cliente est prévenue par e-mail et télécharge son PDF ici. La saisie à la main est retirée ;
  // les anciens chiffres saisis restent visibles plus bas.
  V.rub_rapports = function (r, e) {
    var lili = St.estLili(), MARQUE = window.MARQUE || {}, prenom = (MARQUE.proprietaire || "Lili").split(" ")[0];
    var rms = (S.rapportsMois || []).filter(function (x) { return x.espace_id === e.id && (lili || x.visibilite === "partage"); })
      .sort(function (a, b) { return String(b.mois).localeCompare(String(a.mois)); });
    var chiffresDu = function (m) { return S.rapports.filter(function (x) { return x.espace_id === e.id && x.mois === m && x.source === "meta"; }); };
    var cartes = rms.map(function (x) {
      var envoye = x.visibilite === "partage", lignes = chiffresDu(x.mois), somme = function (k) { return lignes.reduce(function (t, l) { return l[k] == null ? t : (t || 0) + +l[k]; }, null); };
      var resume = lignes.length ? [[somme("abonnes"), "abonnés"], [somme("portee"), "de portée"], [somme("interactions"), "interactions"]].filter(function (c) { return c[0] != null; })
        .map(function (c) { return nombre(c[0]) + " " + c[1]; }).join(" · ") : null;
      var mot = lili ? texte(x.mot || "", { lignes: 5, aide: "Votre mot pour la cliente : ce qui a marché, la suite…" }) : null;
      if (mot) { mot.maxLength = 1500; mot.setAttribute("data-auto", ""); mot.addEventListener("change", function () {
        var v = mot.value.trim() || null; if (v === (x.mot || null)) return;
        St.maj("rapports_mois", x.id, { mot: v, mot_agent: false }).then(function () { St.signaler("Mot enregistré"); });
      }); }
      return el("section", { class: "bloc rapport-mois" + (envoye ? " envoye" : "") }, [
        el("header", {}, [el("div", {}, [el("h2", { text: "Rapport " + deMois(x.mois) }),
          el("p", { class: "aside", text: lili ? (envoye ? "Envoyé à " + e.nom + " le " + St.fmt(x.envoye_le, { day: "numeric", month: "long" }) : "Préparé par votre agent " + St.ilya(x.prepare_le) + " · seule vous le voyez")
            : "Envoyé par " + prenom + " le " + St.fmt(x.envoye_le, { day: "numeric", month: "long", year: "numeric" }) })]),
          el("div", { class: "actions-ligne" }, [
            el("button", { type: "button", class: lili && !envoye ? "btn-texte" : "btn-plein", onclick: function () { St.rapportMois.imprimer(e, x); } }, [St.icone("imprimer"), lili ? "Voir le PDF" : "Télécharger le PDF"]),
            lili && !envoye ? el("button", { type: "button", class: "btn-plein", onclick: function () { envoyerRapport(e, x, mot); } }, [St.icone("envoyer"), "Envoyer à la cliente"]) : null])]),
        resume ? el("p", { class: "rapport-resume", text: resume }) : null,
        lili ? champ("Le mot de " + prenom + (x.mot_agent ? " (proposé par votre agent, à relire)" : ""), mot) : x.mot ? el("q", { class: "commentaire-rapport", text: x.mot }) : null
      ]);
    });
    var anciens = anciensRapports(e), aCacher = lili ? anciens.cartes.length : 0;
    return el("div", {}, [enteteClient("Rapports", "Chaque mois, le rapport de vos réseaux sociaux, à télécharger en PDF."),
      lili ? el("div", { class: "barre-outils" }, [el("p", { class: "phrase", text: "Le 1er de chaque mois, votre agent prépare le rapport du mois écoulé à partir des statistiques, aux couleurs de " + e.nom + ". Relisez le mot, regardez le PDF, puis envoyez-le." }),
        el("button", { type: "button", class: "btn-texte", onclick: function () { preparerRapport(e); } }, [St.icone("etincelle"), "Préparer un rapport"])]) : null,
      cartes.length ? el("div", { class: "pile" }, cartes) : St.vide(lili ? "Aucun rapport préparé pour " + e.nom + " pour l'instant. Le prochain arrive le 1er du mois." : prenom + " ne vous a pas encore envoyé de rapport."),
      anciens.cartes.length ? (lili ? el("details", { class: "anciens-rapports" }, [el("summary", { text: "Chiffres saisis à la main avant les rapports automatiques (" + aCacher + " mois)" }), anciens.tendances, el("div", { class: "pile" }, anciens.cartes)])
        : el("div", { class: "pile" }, [el("h2", { class: "titre-section", text: "Chiffres des mois précédents" }), anciens.tendances].concat(anciens.cartes))) : null]);
  };
  function envoyerRapport(e, x, mot) {
    var membres = S.membres.filter(function (m) { return m.espace_id === e.id && m.role === "client"; });
    St.fenetre({ titre: "Envoyer le rapport à " + e.nom + " ?", sous: membres.length
      ? "Les chiffres sont figés tels qu'ils sont aujourd'hui. " + (membres.length > 1 ? "Les " + membres.length + " personnes de " + e.nom + " reçoivent" : e.nom + " reçoit") + " un e-mail depuis votre boîte et télécharge le PDF dans son espace."
      : "Personne n'est encore invité dans l'espace de " + e.nom + " : le rapport sera prêt dans son espace, mais aucun e-mail ne partira. Invitez la cliente dans la rubrique Équipe.",
      actions: [{ texte: "Annuler" }, { texte: "Envoyer", principal: true, action: function (fermer) {
        var bouton = document.querySelector("dialog .fenetre-actions .btn-plein"); if (bouton) { bouton.disabled = true; bouton.textContent = "Envoi…"; }
        var m = mot ? mot.value.trim() || null : x.mot;
        St.rapportMois.figer(e, x).then(function (donnees) {
          return St.maj("rapports_mois", x.id, { mot: m, mot_agent: m === x.mot ? x.mot_agent : false, donnees: donnees, visibilite: "partage" });
        }).then(function () {
          // Les chiffres du mois par réseau suivent (bloc « Ce mois-ci » de l'accueil de la cliente)
          return Promise.all(S.rapports.filter(function (l) { return l.espace_id === e.id && l.mois === x.mois && l.visibilite !== "partage"; }).map(function (l) { return St.maj("rapports", l.id, { visibilite: "partage" }); }));
        }).then(function () { fermer(); St.signaler("Rapport envoyé à " + e.nom); St.dessiner(false); }, function () { fermer(); });
      } }] });
  }
  function preparerRapport(e) {
    var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1);
    var options = Array.from({ length: 12 }, function (_, i) { var x = new Date(d); x.setMonth(d.getMonth() - i + 1); return [St.iso(x), NOMS_MOIS(St.iso(x)) + (i === 0 ? " (en cours)" : "")]; });
    var mois = choix(options, St.iso(d), { nom: "Mois" });
    St.fenetre({ titre: "Préparer un rapport", sous: "Votre agent relit les statistiques de " + e.nom + " pour ce mois et vous propose un mot. Rien n'est envoyé.", corps: [champ("Mois", mois)],
      actions: [{ texte: "Annuler" }, { texte: "Préparer", principal: true, action: function (fermer) {
        var m = mois.value, existant = (S.rapportsMois || []).filter(function (x) { return x.espace_id === e.id && x.mois === m; })[0];
        if (existant) { fermer(); St.signaler("Le rapport " + deMois(m) + " existe déjà"); return; }
        var bouton = document.querySelector("dialog .fenetre-actions .btn-plein"); if (bouton) { bouton.disabled = true; bouton.textContent = "Votre agent prépare…"; }
        var fait = St.X.demo ? St.creer("rapports_mois", { espace_id: e.id, mois: m, mot: "Mot de démonstration : en vrai, votre agent l'écrit à partir des chiffres du mois.", mot_agent: true, visibilite: "interne", prepare_le: new Date().toISOString() })
          : St.appel("statistiques", { action: "rapport", espace_id: e.id, mois: m }).then(function (rep) {
            var existe = function () { return (S.rapportsMois || []).some(function (x) { return x.espace_id === e.id && x.mois === m; }); };
            return St.charger(["rapports_mois", "rapports"]).then(function () {
              // Sans chiffres pour ce mois (comptes pas encore associés), un rapport vide à remplir de votre mot
              if (!existe()) return St.creer("rapports_mois", { espace_id: e.id, mois: m, visibilite: "interne" });
              if (rep && rep.erreurs && rep.erreurs.length) St.signaler("Le mot n'a pas pu être proposé : écrivez-le vous-même", true);
            });
          });
        fait.then(function () { fermer(); St.dessiner(false); }, function () { fermer(); });
      } }] });
  }
  function imprimerRapport(e, m, lignes, prec) {
    var v = function (res, k) { var x = prec.filter(function (y) { return y.reseau === res; })[0]; return x ? x[k] : null; };
    var com = (lignes.filter(function (x) { return x.commentaire; })[0] || {}).commentaire;
    imprimer("Rapport " + e.nom + " " + NOMS_MOIS(m),
      '<p class="petit">' + echapper(e.nom) + ' · ' + echapper(MARQUE.proprietaire || "") + '</p><h1>Rapport de ' + echapper(NOMS_MOIS(m)) + '</h1><div class="filet"></div>' +
      '<table><thead><tr><th>Réseau</th>' + MESURES.map(function (k) { return '<th class="n">' + k[1] + '</th>'; }).join("") + '</tr></thead><tbody>' +
      lignes.map(function (x) {
        return '<tr><td>' + echapper((St.RESEAUX[x.reseau] || {}).nom || x.reseau) + '</td>' + MESURES.map(function (k) {
          var a = x[k[0]], b = v(x.reseau, k[0]), d = a != null && b != null ? a - b : null;
          return '<td class="n">' + (a == null ? "—" : k[0] === "engagement" ? String(a).replace(".", ",") + " %" : nombre(a)) + (d ? '<br><span class="petit">' + (d > 0 ? "+" : "−") + (k[0] === "engagement" ? Math.abs(d).toFixed(1).replace(".", ",") + " pt" : nombre(Math.abs(d))) + '</span>' : "") + '</td>';
        }).join("") + '</tr>';
      }).join("") + '</tbody></table>' + (com ? '<h2>Le mot de Lili</h2><q>' + echapper(com) + '</q>' : ""));
  }

  // ======================================================================
  // Veille : comptes et publications repérés, transformables en idée de publication
  // ======================================================================
  // L'agent de veille (fonction « veille ») propose toutes les deux semaines des liens récents en rapport avec la cliente :
  // statut « proposee », toujours internes. Lili les garde, en fait une publication ou les écarte (gardés pour que
  // l'agent ne les repropose pas). Avant la migration 20261205110000, les lignes n'ont ni statut ni source : gardées.
  var CATEGORIES_VEILLE = { secteur: "Son métier", local: "Près de chez elle", tendance: "Tendance", concurrent: "Concurrents", inspiration: "Inspiration", evenement: "À venir" };
  function statutVeille(v) { return v.statut || "gardee"; }
  St.veilleProposee = function (espaceId) {
    return S.veille.filter(function (v) { return v.statut === "proposee" && v.espace_id && (!espaceId || v.espace_id === espaceId) && St.espace(v.espace_id); });
  };
  // Actus des réseaux (09/12/2026) : liens SANS cliente proposés chaque semaine par l'agent de veille (Le Super Daily et
  // tendances des réseaux). À relire dans Idées de l'IA et en tête d'Actualités ; gardés, ils rejoignent Actualités.
  St.actusProposees = function () {
    return S.veille.filter(function (v) { return v.statut === "proposee" && !v.espace_id; }).sort(function (a, b) { return String(b.cree_le).localeCompare(String(a.cree_le)); });
  };
  St.listeActusProposees = function () {
    var LIB = { secteur: "Nouveauté des réseaux", tendance: "Tendance", evenement: "À venir" };
    return el("ul", { class: "veille-props" }, St.actusProposees().map(function (v) {
      return el("li", { class: "veille-prop" }, [
        el("div", { class: "veille-prop-haut" }, [v.categorie ? el("span", { class: "veille-cat cat-" + v.categorie, text: LIB[v.categorie] || CATEGORIES_VEILLE[v.categorie] || v.categorie }) : null,
          el("small", { text: (v.compte || "") + " · trouvé " + St.ilya(v.cree_le) })]),
        el("b", { class: "veille-titre", text: v.titre || v.compte || "Lien" }),
        v.resume ? el("p", { class: "veille-resume", text: v.resume }) : null,
        v.idee ? el("p", { class: "veille-idee" }, [el("b", { text: "L'idée : " }), v.idee]) : null,
        lienVeille(v, 70),
        el("div", { class: "actions-ligne" }, [
          el("button", { type: "button", class: "btn-plein petit", onclick: function () { traiterVeille(v, "gardee"); } }, [St.icone("valider"), "Garder"]),
          el("button", { type: "button", class: "btn-texte petit", onclick: function () { traiterVeille(v, "ecartee"); } }, ["Écarter"])])]);
    }));
  };
  function traiterVeille(v, statut) {
    return St.maj("veille", v.id, { statut: statut, traitee_le: new Date().toISOString() }).then(function () {
      St.signaler(statut === "gardee" ? (v.espace_id ? "Gardé dans la veille" : "Gardé dans Actualités") : "Écarté : l'agent ne le proposera plus"); St.dessiner(false); });
  }
  function lienVeille(v, n) {
    return v.lien && /^https?:\/\//.test(v.lien) ? el("a", { class: "lien-externe", href: v.lien, target: "_blank", rel: "noopener noreferrer", text: v.lien.replace(/^https?:\/\/(www\.)?/, "").slice(0, n || 60) }) : null;
  }
  function chercherVeille(e, b) {
    b.disabled = true; b.classList.add("tourne"); var lib = b.lastChild, avant = lib.textContent; lib.textContent = "Recherche en cours (deux à trois minutes)…";
    var fini = function () { b.disabled = false; b.classList.remove("tourne"); lib.textContent = avant; };
    if (St.X.demo) { setTimeout(function () { fini(); St.signaler("En démonstration, rien n'est cherché"); }, 900); return; }
    St.appel("veille", { action: "cliente", espace_id: e.id }).then(function (r) {
      return St.charger(["veille", "agents_passages"]).then(function () {
        fini(); St.signaler(r && r.crees ? r.crees + " lien" + (r.crees > 1 ? "s" : "") + " proposé" + (r.crees > 1 ? "s" : "") : r && r.erreurs ? "La recherche n'a pas abouti : réessayez plus tard" : "Rien de neuf trouvé cette fois", !(r && r.crees) && !!(r && r.erreurs));
        St.dessiner(false); });
    }, function (x) { fini(); St.signaler(x.message, true); });
  }
  V.rub_veille = function (r, e) {
    var tous = S.veille.filter(function (x) { return x.espace_id === e.id; }).sort(function (a, b) { return String(b.cree_le).localeCompare(String(a.cree_le)); });
    var props = tous.filter(function (v) { return statutVeille(v) === "proposee"; }), vs = tous.filter(function (v) { return statutVeille(v) === "gardee"; });
    var compte = texte("", { aide: "@compte ou nom" }), lien = texte("", { type: "url", aide: "https://…" }), note = texte("", { lignes: 2, aide: "Ce qui est intéressant, l'idée à reprendre" });
    var ajout = el("form", { class: "bloc formulaire ajout-veille", onsubmit: function (ev) {
      ev.preventDefault(); if (!compte.value.trim() && !lien.value.trim()) { compte.focus(); return; }
      St.creer("veille", { espace_id: e.id, compte: compte.value.trim() || null, lien: lien.value.trim() || null, note: note.value.trim() || null, visibilite: "interne" }).then(function () { St.dessiner(false); });
    } }, [el("div", { class: "deux-colonnes" }, [champ("Compte", compte), champ("Lien", lien)]), champ("Note", note), el("div", {}, [el("button", { type: "submit", class: "btn-plein", text: "Ajouter à la veille" })])]);
    var agent = el("section", { class: "bloc veille-agent" }, [
      el("header", { class: "veille-agent-tete" }, [el("span", { class: "agent-icone" }, [St.icone("oeil")]),
        el("div", {}, [el("b", { text: "Votre agent de veille" }),
          el("small", { text: "Chaque semaine, il cherche pour " + e.nom + " des liens récents : son métier, sa ville, ses concurrents, les tendances des réseaux, avec l'idée à reprendre. Ils restent entre vous : la cliente ne les voit pas." })]),
        el("button", { type: "button", class: "btn-texte petit mx-actualiser", onclick: function (ev) { chercherVeille(e, ev.currentTarget); } }, [St.icone("rafraichir"), el("span", { text: "Chercher maintenant" })])]),
      props.length ? el("ul", { class: "veille-props" }, props.map(function (v) {
        return el("li", { class: "veille-prop" }, [
          el("div", { class: "veille-prop-haut" }, [v.categorie ? el("span", { class: "veille-cat cat-" + v.categorie, text: CATEGORIES_VEILLE[v.categorie] || v.categorie }) : null,
            el("small", { text: (v.compte || "") + " · trouvé " + St.ilya(v.cree_le) })]),
          el("b", { class: "veille-titre", text: v.titre || v.compte || "Lien" }),
          v.resume ? el("p", { class: "veille-resume", text: v.resume }) : null,
          v.idee ? el("p", { class: "veille-idee" }, [el("b", { text: "L'idée : " }), v.idee]) : null,
          lienVeille(v, 70),
          el("div", { class: "actions-ligne" }, [
            el("button", { type: "button", class: "btn-plein petit", onclick: function () { traiterVeille(v, "gardee"); } }, [St.icone("valider"), "Garder"]),
            el("button", { type: "button", class: "btn-texte petit", onclick: function () { St.maj("veille", v.id, { statut: "gardee", traitee_le: new Date().toISOString() }).then(function () { versPublication(e, v); }); } }, [St.icone("plus"), "En faire une publication"]),
            el("button", { type: "button", class: "btn-texte petit", onclick: function () { traiterVeille(v, "ecartee"); } }, ["Écarter"])])]);
      })) : el("p", { class: "aside", text: "Rien à relire pour l'instant." })]);
    return el("div", { class: "rubrique-etroite pile" }, [agent, ajout, vs.length ? el("ul", { class: "liste-veille" }, vs.map(function (v) {
      var p = v.publication_id && St.publication(v.publication_id);
      return el("li", { class: "bloc" }, [
        el("div", {}, [v.titre ? el("b", { class: "veille-titre", text: v.titre }) : null, el(v.titre ? "small" : "b", { text: v.compte || "Repérage" }), el("small", { text: " · " + (v.source === "agent" ? "trouvé par l'agent " : "") + St.ilya(v.cree_le) }),
          v.resume ? el("p", { class: "veille-resume", text: v.resume }) : null,
          v.idee ? el("p", { class: "veille-idee" }, [el("b", { text: "L'idée : " }), v.idee]) : null,
          lienVeille(v, 60),
          v.note ? el("p", { text: v.note }) : null]),
        el("div", { class: "actions-ligne" }, [
          p ? el("a", { class: "btn-texte", href: "#p/" + p.id, text: "Voir la publication" }) : el("button", { type: "button", class: "btn-texte", onclick: function () { versPublication(e, v); } }, [St.icone("plus"), "En faire une publication"]),
          el("button", { type: "button", class: "btn-icone", "aria-label": "Supprimer", onclick: function () { confirmer("Supprimer ce repérage ?", "Il disparaît de la veille.", "Supprimer", function () { St.supprimer("veille", { id: v.id }).then(function () { St.dessiner(false); }); }); } }, [St.icone("corbeille")])
        ])
      ]);
    })) : St.vide("Rien de gardé en veille pour " + e.nom + ".")]);
  };
  // ======================================================================
  // Actualités (#actualites, Lili seule) : tous ses liens repérés au même endroit, généraux ou pour une cliente.
  // Même table que la veille ; un lien sans cliente (espace_id nul) n'est lisible que par Lili.
  // ======================================================================
  V.actualites = function (r) {
    var q = r.query || {}, filtre = q.client || "";
    var clientes = S.espaces.filter(function (e) { return e.statut !== "archive"; });
    var tous = S.veille.filter(function (v) { return statutVeille(v) === "gardee"; }).sort(function (a, b) { return String(b.cree_le).localeCompare(String(a.cree_le)); });
    var vs = tous.filter(function (v) { return !filtre || (filtre === "general" ? !v.espace_id : v.espace_id === filtre); });
    // Un lien partagé depuis le téléphone (partage.html) arrive prérempli : rien n'est gardé sans « Garder ce lien »
    var partage = q.partage ? { lien: q.lien || "", note: [q.titre, q.note].filter(Boolean).join("\n") } : null;
    var lien = texte(partage ? partage.lien : "", { aide: "Collez le lien (article, publication, vidéo…)", attrs: { inputmode: "url", autocomplete: "off" } }), note = texte(partage ? partage.note : "", { lignes: 2, aide: "Pourquoi c'est intéressant (facultatif)" });
    var pour = choix([["", "Pour moi, sans cliente"]].concat(clientes.map(function (e) { return [e.id, e.nom]; })), filtre && filtre !== "general" ? filtre : "");
    var garder = el("button", { type: "submit", class: "btn-plein", text: "Garder ce lien" });
    var ajout = el("form", { class: "bloc formulaire ajout-veille" + (partage ? " partage" : ""), onsubmit: function (ev) {
      ev.preventDefault(); var l = lien.value.trim(); if (!l && !note.value.trim()) { lien.focus(); return; }
      if (l && !/^https?:\/\//.test(l)) l = "https://" + l;
      garder.disabled = true; garder.textContent = l ? "Lecture de la page…" : "Garder ce lien";
      // Titre et résumé de la page (fonction apercu-lien) ; sans réponse en 8 s, le lien est gardé tel quel
      var apercu = !l ? Promise.resolve({}) : St.X.demo ? Promise.resolve({ titre: "Article d'exemple (démonstration)", site: l.replace(/^https?:\/\/(www\.)?/, "").split("/")[0] })
        : Promise.race([St.appel("apercu-lien", { lien: l }), new Promise(function (r) { setTimeout(function () { r({}); }, 8000); })]).catch(function () { return {}; });
      apercu.then(function (a) {
        a = a || {};
        return St.creer("veille", { espace_id: pour.value || null, lien: l || null, compte: l ? (a.site || l.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]) : null,
          titre: a.titre || null, resume: a.resume || null, note: note.value.trim() || null, visibilite: "interne" });
      }).then(function () { if (partage) { St.signaler("Lien gardé"); location.hash = "#actualites"; } else St.dessiner(false); });
    } }, [partage ? el("p", { class: "aside", text: "Lien reçu depuis votre téléphone : vérifiez, choisissez pour qui, puis gardez-le." }) : null,
      champ("Lien", lien), el("div", { class: "deux-colonnes" }, [champ("Note", note), champ("Pour", pour)]), el("div", {}, [garder])]);
    var filtres = el("div", { class: "filtres-actus" }, [["", "Tout"], ["general", "Pour moi"]].concat(clientes.filter(function (e) { return tous.some(function (v) { return v.espace_id === e.id; }); }).map(function (e) { return [e.id, e.nom]; }))
      .map(function (f) { return el("a", { class: "puce" + (filtre === f[0] ? " active" : ""), href: "#actualites" + (f[0] ? "?client=" + f[0] : ""), text: f[1] }); }));
    var actus = (!filtre || filtre === "general") && St.actusProposees().length ? el("section", { class: "bloc veille-agent" }, [
      el("header", { class: "veille-agent-tete" }, [el("span", { class: "agent-icone" }, [St.icone("oeil")]),
        el("div", {}, [el("b", { text: "Les actus des réseaux à relire" }),
          el("small", { text: "Chaque semaine, votre agent lit Le Super Daily et cherche les tendances du moment sur Instagram, TikTok et les autres réseaux. Gardez ce qui vous sert : il rejoint la liste ci-dessous." })])]),
      St.listeActusProposees()]) : null;
    return el("div", { class: "vue-actualites pile" }, [St.entete(null, "Actualités", "Les liens à garder : tendances, actualités du métier, idées pour vos clientes."),
      el("div", { class: "rubrique-etroite pile" }, [actus, ajout, filtres, vs.length ? el("ul", { class: "liste-veille" }, vs.map(function (v) {
        var e = v.espace_id && St.espace(v.espace_id), p = v.publication_id && St.publication(v.publication_id);
        return el("li", { class: "bloc" }, [
          el("div", {}, [v.titre ? el("b", { class: "veille-titre", text: v.titre }) : null, el(v.titre ? "small" : "b", { text: v.compte || "Lien" }), el("small", { text: " · " + (e ? e.nom : "pour moi") + " · " + St.ilya(v.cree_le) }),
            v.resume ? el("p", { class: "veille-resume", text: v.resume }) : null,
            v.lien && /^https?:\/\//.test(v.lien) ? el("a", { class: "lien-externe", href: v.lien, target: "_blank", rel: "noopener noreferrer", text: v.lien.replace(/^https?:\/\/(www\.)?/, "").slice(0, 70) }) : null,
            v.note ? el("p", { text: v.note }) : null]),
          el("div", { class: "actions-ligne" }, [
            p ? el("a", { class: "btn-texte", href: "#p/" + p.id, text: "Voir la publication" }) : e ? el("button", { type: "button", class: "btn-texte", onclick: function () { versPublication(e, v); } }, [St.icone("plus"), "En faire une publication"]) : null,
            el("button", { type: "button", class: "btn-icone", "aria-label": "Supprimer", onclick: function () { confirmer("Supprimer ce lien ?", "Il disparaît des actualités.", "Supprimer", function () { St.supprimer("veille", { id: v.id }).then(function () { St.dessiner(false); }); }); } }, [St.icone("corbeille")])])]);
      })) : St.vide(filtre ? "Aucun lien ici pour l'instant." : "Aucun lien gardé pour l'instant. Collez-en un ci-dessus.")])]);
  };
  function versPublication(e, v) {
    St.creer("publications", { espace_id: e.id, titre: (v.note || v.idee || v.titre || ("Inspiration : " + (v.compte || ""))).split("\n")[0].slice(0, 100), legende: "", statut: "idee", visibilite: "interne",
      reseaux: (e.reseaux || []).slice(0, 1).concat((e.reseaux || []).length ? [] : ["instagram"]), format: "post", hashtags: [], mentions: [], etapes: [], etiquettes: ["veille"] }).then(function (p) {
      St.creer("notes_internes", { espace_id: e.id, publication_id: p.id, contenu: "Vu en veille : " + [v.titre, v.compte, v.lien, v.resume, v.idee ? "Idée : " + v.idee : null, v.note].filter(Boolean).join(" · ") });
      return St.maj("veille", v.id, { publication_id: p.id }).then(function () { St.aller("p/" + p.id); });
    });
  }

  // ======================================================================
  // Partenariats : influenceurs, marques amies, échanges
  // ======================================================================
  var ETAPES_PART = [["repere", "Repéré"], ["contacte", "Contacté"], ["en-discussion", "En discussion"], ["accord", "Accord"], ["realise", "Réalisé"], ["refuse", "Refusé"]];
  V.rub_partenariats = function (r, e) {
    var ps = S.partenaires.filter(function (x) { return x.espace_id === e.id; });
    return el("div", {}, [
      el("div", { class: "barre-outils" }, [el("p", { class: "phrase", text: "Influenceurs, commerces voisins, marques amies : qui l'on contacte et ce que l'on échange." }),
        el("button", { type: "button", class: "btn-plein", onclick: function () { editerPartenaire(e); } }, [St.icone("plus"), "Nouveau partenaire"])]),
      colonnes(ETAPES_PART, ps, "statut", function (x) {
        return el("button", { type: "button", class: "carte-colonne", onclick: function () { editerPartenaire(e, x); } }, [el("b", { text: x.nom }),
          el("small", { text: [x.compte, x.reseau && (St.RESEAUX[x.reseau] || {}).nom, x.audience ? nombre(x.audience) + " abonnés" : null].filter(Boolean).join(" · ") }),
          x.contreparties ? el("span", { class: "extrait", text: x.contreparties }) : null]);
      }, function (id, statut) { St.maj("partenaires", id, { statut: statut }).then(function () { St.dessiner(false); }); })
    ]);
  };
  function editerPartenaire(e, x) {
    x = x || {};
    var nom = texte(x.nom), compte = texte(x.compte, { aide: "@compte" }), reseau = choix([["", "Réseau"]].concat(Object.keys(St.RESEAUX).map(function (k) { return [k, St.RESEAUX[k].nom]; })), x.reseau, { nom: "Réseau" });
    var audience = texte(x.audience, { type: "number", attrs: { min: 0 } }), contact = texte(x.contact, { aide: "e-mail, téléphone" }), contre = texte(x.contreparties, { lignes: 2, aide: "Produits offerts, visibilité croisée…" });
    var statut = choix(ETAPES_PART, x.statut || "repere", { nom: "Étape" });
    St.fenetre({ titre: x.id ? x.nom : "Nouveau partenaire", sous: e.nom, corps: [champ("Nom", nom), el("div", { class: "deux-colonnes" }, [champ("Compte", compte), champ("Réseau", reseau)]),
      el("div", { class: "deux-colonnes" }, [champ("Audience", audience), champ("Étape", statut)]), champ("Contact", contact), champ("Contreparties", contre)],
      actions: [x.id ? { texte: "Supprimer", danger: true, action: function (fermer) { fermer(); confirmer("Supprimer " + x.nom + " ?", "Le partenaire disparaît de la liste.", "Supprimer", function () { St.supprimer("partenaires", { id: x.id }).then(function () { St.dessiner(false); }); }); } } : null,
        { texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
          if (!nom.value.trim()) { nom.focus(); return; }
          var champs = { nom: nom.value.trim(), compte: compte.value.trim() || null, reseau: reseau.value || null, audience: audience.value ? +audience.value : null, contact: contact.value.trim() || null, contreparties: contre.value.trim() || null, statut: statut.value };
          (x.id ? St.maj("partenaires", x.id, champs) : St.creer("partenaires", Object.assign({ espace_id: e.id, visibilite: "interne", echanges: [], publications: [] }, champs))).then(function () { fermer(); St.dessiner(false); });
        } }].filter(Boolean) });
  }

  // Colonnes à glisser (partenariats, tâches, prospects) ; sur téléphone, la fiche de chaque carte permet de changer d'étape
  // renommer (facultatif) : function (etape, nouveauNom) ; le titre devient cliquable, avec un petit crayon
  function titreColonne(et, renommer) {
    if (!renommer) return [el("h2", { text: et[1] })];
    var h2 = el("h2", {}, [el("button", { type: "button", class: "col-titre", title: "Renommer la colonne", text: et[1], onclick: editer })]);
    var crayon = el("button", { type: "button", class: "col-crayon", "aria-label": "Renommer la colonne « " + et[1] + " »", title: "Renommer", onclick: editer }, [St.icone("crayon")]);
    function editer() {
      var fini = false, champ = el("input", { type: "text", class: "col-champ", value: et[1], maxlength: 40, "aria-label": "Nom de la colonne" });
      var finir = function (garder) {
        if (fini) return; fini = true;
        var v = champ.value.trim();
        if (garder && v !== et[1]) renommer(et[0], v); else St.dessiner(false);
      };
      champ.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); finir(true); } else if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); finir(false); } });
      champ.addEventListener("blur", function () { finir(true); });
      h2.replaceWith(champ); crayon.remove(); champ.focus(); champ.select();
    }
    return [h2, crayon];
  }
  function colonnes(etapes, items, cle, carte, deplacer, renommer) {
    return el("div", { class: "colonnes" }, etapes.map(function (et) {
      var col = el("section", { class: "colonne", "aria-label": et[1],
        ondragover: function (ev) { ev.preventDefault(); col.classList.add("survol"); }, ondragleave: function () { col.classList.remove("survol"); },
        ondrop: function (ev) { ev.preventDefault(); col.classList.remove("survol"); var id = ev.dataTransfer.getData("text/plain"); if (id) deplacer(id, et[0]); } },
        [el("header", {}, titreColonne(et, renommer).concat([el("span", { class: "compte", text: String(items.filter(function (x) { return x[cle] === et[0]; }).length) })]))]
          .concat(items.filter(function (x) { return x[cle] === et[0]; }).map(function (x) {
            var c = carte(x); c.draggable = true; c.addEventListener("dragstart", function (ev) { ev.dataTransfer.setData("text/plain", x.id); ev.dataTransfer.effectAllowed = "move"; }); return c;
          })));
      return col;
    }));
  }

  // ======================================================================
  // Temps et facturation : temps passé face au forfait, factures (numérotées à l'émission) et devis
  // ======================================================================
  function minutesDe(t) {
    t = String(t || "").trim().toLowerCase().replace(",", ".");
    var m = /^(\d+(?:\.\d+)?)\s*h\s*(\d{1,2})?$/.exec(t); if (m) return Math.round(+m[1] * 60 + (+m[2] || 0));
    m = /^(\d+)\s*(min|mn|m)?$/.exec(t); if (m) return +m[1];
    return 0;
  }
  function duree(min) { var h = Math.floor(min / 60), m = min % 60; return h ? h + " h" + (m ? " " + St.pad(m) : "") : m + " min"; }
  var STATUTS_FACT = { brouillon: "Brouillon", emise: "Émise", payee: "Payée", annulee: "Annulée", envoye: "Envoyé", accepte: "Accepté", refuse: "Refusé" };
  function totaux(lignes) {
    var ht = 0, tva = 0;
    (lignes || []).forEach(function (l) { var x = (+l.quantite || 0) * (+l.prix_ht || 0); ht += x; tva += x * (+l.tva || 0) / 100; });
    ht = Math.round(ht * 100) / 100; tva = Math.round(tva * 100) / 100;
    return { total_ht: ht, total_tva: tva, total_ttc: Math.round((ht + tva) * 100) / 100 };
  }
  V.rub_facturation = function (r, e) {
    var pr = St.prive(e.id), debut = St.iso(new Date()).slice(0, 8) + "01";
    var ts = S.temps.filter(function (t) { return t.espace_id === e.id; }).sort(function (a, b) { return String(b.jour).localeCompare(String(a.jour)); });
    var duMois = ts.filter(function (t) { return t.jour >= debut; }).reduce(function (s, t) { return s + t.minutes; }, 0), prevu = (+pr.heures_forfait || 0) * 60;
    var part = prevu ? Math.min(100, Math.round(duMois / prevu * 100)) : 0;
    var jour = el("input", { type: "date", value: St.iso(new Date()), "aria-label": "Jour" }), dureeI = texte("", { aide: "1h30, 45…", attrs: { "aria-label": "Durée", inputmode: "text" } }), note = texte("", { aide: "Ce qui a été fait", attrs: { "aria-label": "Note" } });
    var temps = el("section", { class: "bloc" }, [
      el("header", {}, [el("h2", { text: "Temps passé" }), el("span", { class: "compte", text: duree(duMois) + (prevu ? " sur " + duree(prevu) : "") })]),
      prevu ? el("div", { class: "jauge" + (duMois > prevu ? " depasse" : ""), role: "progressbar", "aria-valuenow": part, "aria-valuemin": 0, "aria-valuemax": 100 }, [el("i", { style: { width: part + "%" } })]) : el("p", { class: "aide", text: "Aucun forfait d'heures renseigné pour ce client." }),
      el("form", { class: "saisie-temps", onsubmit: function (ev) {
        ev.preventDefault(); var mn = minutesDe(dureeI.value); if (!mn) { dureeI.focus(); return; }
        St.creer("temps", { espace_id: e.id, jour: jour.value || St.iso(new Date()), minutes: mn, note: note.value.trim() || null }).then(function () { St.dessiner(false); });
      } }, [jour, dureeI, note, el("button", { type: "submit", class: "btn-plein", text: "Ajouter" })]),
      ts.length ? el("ul", { class: "liste-temps" }, ts.slice(0, 12).map(function (t) {
        return el("li", {}, [el("span", { class: "mono", text: St.fmt(t.jour + "T12:00:00", { day: "numeric", month: "short" }) }), el("span", { text: t.note || "" }), el("b", { class: "mono", text: duree(t.minutes) }),
          el("button", { type: "button", class: "btn-icone", "aria-label": "Supprimer", onclick: function () { St.supprimer("temps", { id: t.id }).then(function () { St.dessiner(false); }); } }, [St.icone("fermer")])]);
      })) : null
    ]);
    var fs = S.factures.filter(function (f) { return f.espace_id === e.id; }).sort(function (a, b) { return (b.numero || 1e9) - (a.numero || 1e9) || String(b.cree_le).localeCompare(String(a.cree_le)); });
    var ds = S.devis.filter(function (d) { return d.espace_id === e.id; }).sort(function (a, b) { return String(b.cree_le).localeCompare(String(a.cree_le)); });
    return el("div", { class: "pile" }, [temps,
      el("section", { class: "bloc" }, [el("header", {}, [el("h2", { text: "Factures" }), el("span", { class: "compte", text: String(fs.length) }),
        el("button", { type: "button", class: "btn-texte bloc-lien", onclick: function () { editerPiece("factures", { espace_id: e.id }); } }, [St.icone("plus"), "Nouvelle facture"])]),
        fs.length ? tablePieces("factures", fs) : St.vide("Aucune facture pour " + e.nom + ".")]),
      el("section", { class: "bloc" }, [el("header", {}, [el("h2", { text: "Devis" }), el("span", { class: "compte", text: String(ds.length) }),
        el("button", { type: "button", class: "btn-texte bloc-lien", onclick: function () { editerPiece("devis", { espace_id: e.id }); } }, [St.icone("plus"), "Nouveau devis"])]),
        ds.length ? tablePieces("devis", ds) : St.vide("Aucun devis.")])
    ]);
  };
  function tablePieces(table, pieces) {
    var fact = table === "factures";
    return el("div", { class: "table-defile" }, [el("table", { class: "table-chiffres pieces" }, [
      el("thead", {}, [el("tr", {}, [el("th", { text: "N°" }), el("th", { text: "Objet" }), el("th", { text: "Date" }), el("th", { class: "n", text: "TTC" }), el("th", { text: "État" }), el("th", { text: "" })])]),
      el("tbody", {}, pieces.map(function (f) {
        var actions = [];
        if (f.statut === "brouillon") actions.push(el("button", { type: "button", class: "btn-texte", text: "Modifier", onclick: function () { editerPiece(table, f); } }));
        if (fact && f.statut === "brouillon") actions.push(el("button", { type: "button", class: "btn-texte", text: "Émettre", onclick: function () { emettre(f); } }));
        if (fact && f.statut === "emise") actions.push(el("button", { type: "button", class: "btn-texte", text: "Payée", onclick: function () { St.maj("factures", f.id, { statut: "payee", payee_le: St.iso(new Date()) }).then(function () { St.dessiner(false); }); } }));
        if (!fact && f.statut === "brouillon") actions.push(el("button", { type: "button", class: "btn-texte", text: f.espace_id ? "Envoyer à signer" : "Marquer envoyé", onclick: function () {
          var go = function () { St.maj("devis", f.id, { statut: "envoye", date_devis: f.date_devis || St.iso(new Date()) }).then(function () { St.signaler(f.espace_id ? "Devis envoyé : le client le signe dans son espace" : "Devis marqué envoyé"); St.dessiner(false); }); };
          if (!f.espace_id) return go();
          confirmer("Envoyer ce devis au client ?", "Il le voit dans son espace (rubrique Devis), est prévenu, et peut le signer en ligne. Le devis ne se modifie plus ensuite.", "Envoyer", go);
        } }));
        if (!fact && f.statut === "envoye") { actions.push(el("button", { type: "button", class: "btn-texte", text: "Accepté", onclick: function () { St.maj("devis", f.id, { statut: "accepte" }).then(function () { St.dessiner(false); }); } })); actions.push(el("button", { type: "button", class: "btn-texte", text: "Refusé", onclick: function () { St.maj("devis", f.id, { statut: "refuse" }).then(function () { St.dessiner(false); }); } })); }
        actions.push(f.pdf_path ? el("button", { type: "button", class: "btn-texte", onclick: function () { ouvrirPdf(f.pdf_path); } }, [St.icone("imprimer"), "PDF"])
          : el("button", { type: "button", class: "btn-texte", title: "Le PDF, prêt à envoyer ou à imprimer", onclick: function () { if (St.ouvrirPdfPiece) St.ouvrirPdfPiece(table, f); else imprimerPiece(table, f); } }, [St.icone("imprimer"), "PDF"]));
        if (f.statut !== "brouillon" && St.envoyerPieceParMail) actions.push(el("button", { type: "button", class: "btn-icone petit", title: "Envoyer par mail, PDF joint", "aria-label": "Envoyer par mail", onclick: function () { St.envoyerPieceParMail(table, f); } }, [St.icone("mail")]));
        var d = fact ? f.date_facture : f.date_devis, sg = !fact && S.signaturesDevis.filter(function (x) { return x.devis_id === f.id; })[0];
        return el("tr", {}, [el("td", { class: "mono", text: f.numero ? String(f.numero) : "—" }), el("td", { text: [f.objet, f.periode].filter(Boolean).join(" · ") || "Sans objet" }),
          el("td", { class: "mono", text: d ? St.fmt(d + "T12:00:00", { day: "numeric", month: "short", year: "numeric" }) : "—" }), el("td", { class: "n", text: euros(f.total_ttc) }),
          el("td", {}, [fact && (f.statut === "emise" || f.statut === "payee")
            ? el("button", { type: "button", class: "etat-piece e-" + f.statut + " etat-modifiable", title: "Changer l'état (si vous vous êtes trompée)", onclick: function () { changerEtatFacture(f); } },
                [STATUTS_FACT[f.statut] || f.statut, f.statut === "payee" && f.payee_le ? el("small", { text: " le " + St.fmt(f.payee_le + "T12:00:00", { day: "numeric", month: "short" }) }) : null])
            : el("span", { class: "etat-piece e-" + f.statut, text: sg ? "Signé" : STATUTS_FACT[f.statut] || f.statut }),
            sg ? el("small", { class: "aide", text: " " + St.fmt(sg.signe_le, { day: "numeric", month: "short" }) + " par " + sg.nom_signataire }) : null]), el("td", { class: "actions-ligne" }, actions)]);
      }))
    ])]);
  }
  // Corriger l'état d'une facture émise : payée (et quand) ou en attente de paiement. Le numéro reste : une facture
  // émise ne redevient jamais un brouillon (pour l'annuler, il faut un avoir).
  function changerEtatFacture(f) {
    var payee = el("input", { type: "radio", name: "etat-facture", checked: f.statut === "payee" }), attente = el("input", { type: "radio", name: "etat-facture", checked: f.statut !== "payee" });
    var jour = el("input", { type: "date", value: f.payee_le || St.iso(new Date()), "aria-label": "Payée le" });
    var majJour = function () { jour.disabled = !payee.checked; }; payee.onchange = attente.onchange = majJour; majJour();
    var ops = (S.banqueOps || []).filter(function (o) { return o.facture_id === f.id; });
    St.fenetre({ titre: "État de la facture " + (f.numero || ""), sous: (f.objet || "") + " · " + euros(f.total_ttc) + ". Le numéro ne change pas.", corps: [
      el("label", { class: "case-option" }, [attente, el("span", {}, [el("b", { text: "Émise, en attente de paiement" }), el("small", { text: "Elle revient dans « À encaisser » (Comptabilité) et sort du chiffre encaissé." + (ops.length ? " Le virement rapproché est détaché." : "") })])]),
      el("label", { class: "case-option" }, [payee, el("span", {}, [el("b", { text: "Payée" }), el("small", { text: "La date compte pour la déclaration URSSAF et la TVA du mois." })])]),
      champ("Payée le", jour)],
      actions: [{ texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
        if (payee.checked && !jour.value) { jour.focus(); return; }
        var champs = payee.checked ? { statut: "payee", payee_le: jour.value } : { statut: "emise", payee_le: null, viree: false };
        St.maj("factures", f.id, champs).then(function () {
          if (payee.checked || !ops.length) return;
          return Promise.all(ops.map(function (o) { return St.maj("banque_operations", o.id, { facture_id: null }); }));
        }).then(function () { fermer(); St.signaler(payee.checked ? "Facture " + (f.numero || "") + " payée le " + St.fmt(jour.value + "T12:00:00", { day: "numeric", month: "long" }) : "Facture " + (f.numero || "") + " remise en attente de paiement"); St.dessiner(false); });
      } }] });
  }
  function ouvrirPdf(chemin) {
    if (St.X.demo) { St.signaler("Démonstration : pas de PDF", true); return; }
    var w = window.open("", "_blank");
    St.X.db.storage.from("livrables").createSignedUrl(chemin, 600).then(function (r) {
      if (r.error || !r.data) { if (w) w.close(); St.signaler("PDF introuvable", true); return; }
      if (w) w.location = r.data.signedUrl; else location.href = r.data.signedUrl;
    });
  }
  function emettre(f) {
    confirmer("Émettre la facture ?", "Elle reçoit le numéro suivant et ne se modifie plus ensuite. Rien n'est envoyé au client : vous l'envoyez vous-même.", "Émettre", function () {
      var auj = new Date(), ech = new Date(auj); ech.setDate(ech.getDate() + 30);
      St.maj("factures", f.id, { statut: "emise", date_facture: St.iso(auj), echeance: f.echeance || St.iso(ech) }).then(function (x) { St.signaler("Facture n° " + ((x && x.numero) || "") + " émise"); St.dessiner(false); });
    });
  }
  // Fiche d'une facture ou d'un devis : client, objet, lignes (quantité, prix HT, TVA par ligne : 20 % par défaut)
  function editerPiece(table, base) {
    var fact = table === "factures", f = Object.assign({}, base), e = f.espace_id && St.espace(f.espace_id), pr = e ? St.prive(e.id) : {};
    var lignes = (f.lignes && f.lignes.length ? f.lignes : [{ libelle: fact ? "Gestion des réseaux sociaux" + (e ? " · " + e.nom : "") : "Accompagnement réseaux sociaux (mensuel)", quantite: 1, prix_ht: pr.forfait_mensuel_ht || 0, tva: 20 }]).map(function (l) { return Object.assign({}, l); });
    var client = choix([["", f.prospect_id ? "Prospect : " + ((S.prospects.filter(function (p) { return p.id === f.prospect_id; })[0] || {}).nom || "") : "Choisir un client"]].concat(S.espaces.map(function (x) { return [x.id, x.nom]; })), f.espace_id || "", { nom: "Client" });
    var objet = texte(f.objet, { aide: fact ? "Community management" : "Proposition d'accompagnement" });
    var mois = St.fmt(new Date(), { month: "long", year: "numeric" });
    var periode = texte(f.periode || (fact ? mois.charAt(0).toUpperCase() + mois.slice(1) : ""), { aide: "Novembre 2026" });
    var reference = texte(f.reference, { aide: "Bon de commande, n° de dossier… (facultatif)" });
    var jours = +(((S.reglages.filter(function (x) { return x.cle === "devis"; })[0] || {}).valeur || {}).validite) || 30;
    var valable = el("input", { type: "date", value: f.valable_jusque || St.iso(St.ajouterJours(new Date(), jours)), "aria-label": "Valable jusqu'au" });
    var zone = el("div", { class: "lignes-piece" }), tot = el("div", { class: "totaux-piece" });
    var majTotaux = function () { var t = totaux(lignes); tot.textContent = ""; [["Total HT", t.total_ht], ["TVA", t.total_tva], ["Total TTC", t.total_ttc]].forEach(function (x) { tot.appendChild(el("span", { text: x[0] })); tot.appendChild(el("b", { class: "mono", text: euros(x[1]) })); }); };
    var rendre = function () {
      zone.textContent = "";
      zone.appendChild(el("div", { class: "ligne-piece tete" }, [el("small", { text: "Désignation" }), el("small", { text: "Qté" }), el("small", { text: "Prix HT" }), el("small", { text: "TVA" }), el("span")]));
      lignes.forEach(function (l, i) {
        zone.appendChild(el("div", { class: "ligne-piece" }, [
          el("input", { type: "text", value: l.libelle || "", "aria-label": "Désignation", oninput: function (ev) { l.libelle = ev.target.value; } }),
          el("input", { type: "number", step: "0.25", min: 0, value: l.quantite, "aria-label": "Quantité", oninput: function (ev) { l.quantite = +ev.target.value; majTotaux(); } }),
          el("input", { type: "number", step: "0.01", min: 0, value: l.prix_ht, "aria-label": "Prix HT", oninput: function (ev) { l.prix_ht = +ev.target.value; majTotaux(); } }),
          choix([[20, "20 %"], [10, "10 %"], [5.5, "5,5 %"], [0, "0 %"]], l.tva, { nom: "TVA", attrs: { onchange: function (ev) { l.tva = +ev.target.value; majTotaux(); } } }),
          el("button", { type: "button", class: "btn-icone", "aria-label": "Retirer la ligne", onclick: function () { lignes.splice(i, 1); rendre(); } }, [St.icone("fermer")])
        ]));
      });
      zone.appendChild(el("button", { type: "button", class: "btn-texte", onclick: function () { lignes.push({ libelle: "", quantite: 1, prix_ht: 0, tva: 20 }); rendre(); } }, [St.icone("plus"), "Ajouter une ligne"]));
      majTotaux();
    };
    rendre();
    St.fenetre({ titre: f.id ? (fact ? "Modifier la facture" : "Modifier le devis") : (fact ? "Nouvelle facture" : "Nouveau devis"), classe: "large",
      sous: fact ? "Enregistrée en brouillon : le numéro est attribué à l'émission." : "Le numéro (D" + new Date().getFullYear() + "-…) est attribué quand il est envoyé.",
      corps: [el("div", { class: "deux-colonnes" }, [champ("Client", client), champ("Objet", objet)]), el("div", { class: "deux-colonnes" }, [fact ? champ("Période", periode) : champ("Valable jusqu'au", valable), champ("Référence du client", reference)]), zone, tot],
      actions: [f.id ? { texte: "Supprimer le brouillon", danger: true, action: function (fermer) { fermer(); confirmer("Supprimer ce brouillon ?", "Il n'a pas de numéro : rien ne se perd dans la suite des factures.", "Supprimer", function () { St.supprimer(table, { id: f.id }).then(function () { St.dessiner(false); }); }); } } : null,
        { texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
          var champs = Object.assign({ espace_id: client.value || null, objet: objet.value.trim() || (fact ? "Community management" : "Proposition"), lignes: lignes.filter(function (l) { return l.libelle || l.prix_ht; }) }, totaux(lignes));
          if (fact) champs.periode = periode.value.trim() || null; else champs.valable_jusque = valable.value || null;
          champs.reference = reference.value.trim() || null;
          if (!champs.espace_id && !f.prospect_id) { client.focus(); return; }
          (f.id ? St.maj(table, f.id, champs) : St.creer(table, Object.assign({ statut: "brouillon", prospect_id: f.prospect_id || null }, champs))).then(function () { fermer(); St.signaler(fact ? "Facture enregistrée en brouillon" : "Devis enregistré"); St.dessiner(false); });
        } }].filter(Boolean) });
  }
  function imprimerPiece(table, f) {
    var sg = table === "devis" && S.signaturesDevis.filter(function (x) { return x.devis_id === f.id; })[0];
    var fact = table === "factures", ent = entreprise(), e = f.espace_id && St.espace(f.espace_id), pr = e ? St.prive(e.id) : {}, pp = f.prospect_id && S.prospects.filter(function (p) { return p.id === f.prospect_id; })[0];
    var dest = e ? { nom: pr.raison_sociale || e.nom, adresse: pr.adresse, siret: pr.siret, email: pr.email_facturation } : pp ? { nom: pp.nom, adresse: "", email: pp.email } : {};
    var brouillon = f.statut === "brouillon", titre = (fact ? "Facture" : "Devis") + (f.numero ? " n° " + f.numero : brouillon ? " (brouillon)" : "");
    var d = fact ? f.date_facture : f.date_devis, ligne = function (t) { return t ? echapper(t).replace(/\n/g, "<br>") + "<br>" : ""; };
    if (!ent.nom && St.estLili()) St.signaler("Pensez à remplir l'identité de l'entreprise dans Réglages", true);
    imprimer(titre + " · " + (dest.nom || ""),
      (brouillon ? '<div class="brouillon">BROUILLON</div>' : "") +
      '<div class="deux"><div><h1>' + echapper(ent.nom || MARQUE.proprietaire || "") + '</h1><div class="filet"></div><p class="petit">' + ligne(ent.activite) + ligne(ent.adresse) +
      (ent.siret ? "SIRET " + echapper(ent.siret) + "<br>" : "") + (ent.tva_intra ? "TVA intracommunautaire " + echapper(ent.tva_intra) + "<br>" : "") + ligne(ent.email) + ligne(ent.telephone) + '</p></div>' +
      '<div style="text-align:right"><h2 style="margin-top:6px">' + echapper(titre) + '</h2><p class="petit">' + (d ? "Date : " + St.fmt(d + "T12:00:00", { day: "numeric", month: "long", year: "numeric" }) + "<br>" : "") +
      (fact && f.echeance ? "Échéance : " + St.fmt(f.echeance + "T12:00:00", { day: "numeric", month: "long", year: "numeric" }) + "<br>" : "") +
      (!fact && f.valable_jusque ? "Valable jusqu'au " + St.fmt(f.valable_jusque + "T12:00:00", { day: "numeric", month: "long", year: "numeric" }) : "") + '</p>' +
      '<p style="margin-top:18px"><b>' + echapper(dest.nom || "") + '</b><br><span class="petit">' + ligne(dest.adresse) + (dest.siret ? "SIRET " + echapper(dest.siret) + "<br>" : "") + ligne(dest.email) + '</span></p></div></div>' +
      '<p><b>Objet :</b> ' + echapper(f.objet || "") + (f.periode ? " · " + echapper(f.periode) : "") + '</p>' +
      '<table><thead><tr><th>Désignation</th><th class="n">Qté</th><th class="n">Prix HT</th><th class="n">TVA</th><th class="n">Total HT</th></tr></thead><tbody>' +
      (f.lignes || []).map(function (l) { return '<tr><td>' + echapper(l.libelle) + '</td><td class="n">' + String(l.quantite).replace(".", ",") + '</td><td class="n">' + euros(l.prix_ht) + '</td><td class="n">' + String(l.tva).replace(".", ",") + ' %</td><td class="n">' + euros((+l.quantite || 0) * (+l.prix_ht || 0)) + '</td></tr>'; }).join("") +
      '</tbody></table><table class="totaux"><tr><td>Total HT</td><td class="n">' + euros(f.total_ht) + '</td></tr><tr><td>TVA</td><td class="n">' + euros(f.total_tva) + '</td></tr><tr><td>Total TTC</td><td class="n">' + euros(f.total_ttc) + '</td></tr></table>' +
      '<p class="petit" style="margin-top:28px">' + ligne(ent.conditions || "Paiement à 30 jours par virement.") + (ent.iban_affiche ? "IBAN : " + echapper(ent.iban_affiche) + "<br>" : "") +
      (fact ? "Pénalités de retard : trois fois le taux d'intérêt légal. Indemnité forfaitaire pour frais de recouvrement : 40 €. Pas d'escompte pour paiement anticipé." : (sg ? "" : "Bon pour accord : date et signature du client.")) + '</p>' +
      (sg ? '<div style="margin-top:18px;border:1px solid #E7E0D5;border-radius:12px;padding:14px 16px;max-width:420px"><p class="petit" style="margin:0 0 6px"><b>Bon pour accord</b>, signé électroniquement par ' + echapper(sg.nom_signataire) +
        ' le ' + St.fmt(sg.signe_le, { day: "numeric", month: "long", year: "numeric" }) + ' à ' + St.hm(sg.signe_le) + '</p><img src="' + sg.signature + '" alt="Signature" style="max-width:260px;max-height:110px;display:block">' +
        '<p class="petit" style="margin:8px 0 0;font-size:10.5px;color:#8B8178;word-break:break-all">Signature électronique' +
        (sg.email_verifie ? ' avec code à usage unique envoyé à ' + echapper(sg.email_verifie) + (sg.code_verifie_le ? ' et saisi le ' + St.fmt(sg.code_verifie_le, { day: "numeric", month: "long", year: "numeric" }) + ' à ' + St.hm(sg.code_verifie_le) : '') : ' simple') +
        (sg.ip ? ', adresse IP ' + echapper(sg.ip) : '') + '. Empreinte SHA-256 du devis signé : ' + echapper(sg.empreinte) + '</p></div>' : ''));
  }


  // ======================================================================
  // Liens utiles d'une cliente (10/12/2026, demande d'Antonin) : site, billetterie, règlement, dossier partagé…
  // Un titre, l'adresse et une note. Lili seule (jamais visible de la cliente). Les agents IA (légendes, lien ou texte
  // collé, calendrier) les reçoivent avec le brief ; dans la fiche d'une publication, un clic les colle dans le champ.
  // ======================================================================
  St.liensUtiles = function (espaceId) {
    return (S.liens || []).filter(function (l) { return l.espace_id === espaceId; })
      .sort(function (a, b) { return (a.ordre || 0) - (b.ordre || 0) || String(a.cree_le).localeCompare(String(b.cree_le)); });
  };
  function domaine(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } }
  function adresseValide(v) {
    v = String(v || "").trim(); if (!v || /\s/.test(v)) return null;
    if (!/^https?:\/\//i.test(v)) v = "https://" + v;
    try { var u = new URL(v); return /\./.test(u.hostname) ? u.toString() : null; } catch (e) { return null; }
  }
  V.rub_liens = function (r, e) {
    var ls = St.liensUtiles(e.id);
    var ranger = function (i, d) {
      var j = i + d; if (j < 0 || j >= ls.length) return;
      var t = ls.slice(); t.splice(j, 0, t.splice(i, 1)[0]);
      Promise.all(t.map(function (l, k) { return l.ordre === k ? null : St.maj("liens_utiles", l.id, { ordre: k }); })).then(function () { St.dessiner(false); });
    };
    return el("div", { class: "rubrique-etroite lu-page" }, [
      el("div", { class: "barre-outils" }, [el("p", { class: "phrase", text: "Les adresses à garder sous la main pour " + e.nom + " : site, billetterie, règlement, dossier partagé. Les agents IA s'en servent aussi pour rédiger. Jamais visible de la cliente." }),
        el("button", { type: "button", class: "btn-plein", onclick: function () { editerLien(e); } }, [St.icone("plus"), "Ajouter un lien"])]),
      ls.length ? el("ul", { class: "lu-liste" }, ls.map(function (l, i) {
        return el("li", { class: "lu-carte" }, [
          el("span", { class: "lu-pastille", "aria-hidden": "true", text: (domaine(l.adresse)[0] || "?").toUpperCase() }),
          el("div", { class: "lu-texte" }, [
            el("a", { class: "lu-titre", href: l.adresse, target: "_blank", rel: "noopener noreferrer" }, [el("b", { text: l.titre }), St.icone("fleche", "lu-fleche")]),
            el("small", { class: "lu-domaine", text: domaine(l.adresse) }),
            l.note ? el("p", { class: "lu-note", text: l.note }) : null]),
          el("div", { class: "lu-actions" }, [
            el("button", { type: "button", class: "btn-texte petit", text: "Copier", title: "Copier l'adresse", onclick: function () {
              (navigator.clipboard ? navigator.clipboard.writeText(l.adresse) : Promise.reject()).then(function () { St.signaler("Adresse copiée"); }, function () { St.signaler("Copie impossible : sélectionnez l'adresse à la main", true); });
            } }),
            el("button", { type: "button", class: "btn-icone petit", "aria-label": "Monter " + l.titre, disabled: i === 0, onclick: function () { ranger(i, -1); } }, ["↑"]),
            el("button", { type: "button", class: "btn-icone petit", "aria-label": "Descendre " + l.titre, disabled: i === ls.length - 1, onclick: function () { ranger(i, 1); } }, ["↓"]),
            el("button", { type: "button", class: "btn-icone petit", "aria-label": "Modifier " + l.titre, onclick: function () { editerLien(e, l); } }, [St.icone("crayon")])])]);
      })) : St.vide("Aucun lien pour " + e.nom + ". Ajoutez le site, la billetterie, un règlement ou un dossier partagé.")
    ]);
  };
  function editerLien(e, x) {
    x = x || {};
    var titre = texte(x.titre, { aide: "Billetterie, règlement du jeu, site…", attrs: { maxlength: 200 } });
    var adresse = texte(x.adresse, { aide: "https://…", attrs: { inputmode: "url", maxlength: 2000, autocomplete: "off", spellcheck: "false" } });
    var note = texte(x.note, { lignes: 4, aide: "Ce qu'il faut retenir : dates, conditions, à qui s'adresser…", attrs: { maxlength: 4000 } });
    adresse.addEventListener("change", function () { var u = adresseValide(adresse.value); if (u && !titre.value.trim()) titre.value = domaine(u); });
    St.fenetre({ titre: x.id ? x.titre : "Nouveau lien utile", sous: e.nom,
      corps: [champ("Adresse", adresse), champ("Titre", titre), champ("Note", note, "Facultatif. Les agents IA la lisent aussi : écrivez-y les informations sûres.")],
      actions: [x.id ? { texte: "Supprimer", danger: true, action: function (fermer) { fermer(); confirmer("Supprimer « " + x.titre + " » ?", "Le lien disparaît de la liste.", "Supprimer", function () { St.supprimer("liens_utiles", { id: x.id }).then(function () { St.dessiner(false); }); }); } } : null,
        { texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
          var u = adresseValide(adresse.value);
          if (!u) { St.signaler("Cette adresse n'est pas une adresse web valable", true); adresse.focus(); return; }
          var champs = { titre: (titre.value.trim() || domaine(u)).slice(0, 200), adresse: u, note: note.value.trim() || null };
          (x.id ? St.maj("liens_utiles", x.id, champs) : St.creer("liens_utiles", Object.assign({ espace_id: e.id, ordre: St.liensUtiles(e.id).length }, champs))).then(function () { fermer(); St.dessiner(false); });
        } }].filter(Boolean) });
  }

  // ======================================================================
  // Notes internes : ce que Lili garde pour elle sur un client (jamais visible du client)
  // ======================================================================
  V.rub_notes = function (r, e) {
    var ns = S.notes.filter(function (n) { return n.espace_id === e.id; }).sort(function (a, b) { return String(b.cree_le).localeCompare(String(a.cree_le)); });
    var saisie = texte("", { lignes: 3, aide: "Une préférence, un point d'attention, une info du dernier rendez-vous" });
    return el("div", { class: "rubrique-etroite" }, [
      el("form", { class: "bloc formulaire", onsubmit: function (ev) { ev.preventDefault(); if (!saisie.value.trim()) return; St.creer("notes_internes", { espace_id: e.id, contenu: saisie.value.trim() }).then(function () { St.dessiner(false); }); } },
        [champ("Nouvelle note", saisie, "Jamais visible du client."), el("div", {}, [el("button", { type: "submit", class: "btn-plein", text: "Ajouter" })])]),
      ns.length ? el("ul", { class: "liste-notes" }, ns.map(function (n) {
        var p = n.publication_id && St.publication(n.publication_id);
        return el("li", { class: "bloc" }, [el("p", { text: n.contenu }), el("small", {}, [St.ilya(n.cree_le), p ? el("a", { href: "#p/" + p.id, text: " · " + (p.titre || "Publication") }) : null]),
          el("button", { type: "button", class: "btn-icone", "aria-label": "Supprimer la note", onclick: function () { confirmer("Supprimer cette note ?", "Elle sera définitivement effacée.", "Supprimer", function () { St.supprimer("notes_internes", { id: n.id }).then(function () { St.dessiner(false); }); }); } }, [St.icone("corbeille")])]);
      })) : St.vide("Aucune note sur " + e.nom + ".")
    ]);
  };

  // ======================================================================
  // Fiche d'un client : tout ce qui le décrit, modifiable par Lili (bouton « Fiche », page Clients)
  //  · identité : nom, métier, état, couleur, logo, photo de couverture ;
  //  · réseaux : réseaux suivis, heure de publication par défaut de chacun, comptes affichés dans les aperçus ;
  //  · facturation (interne, jamais visible du client) : raison sociale, SIRET, adresse, e-mail, contrat, forfait.
  // ======================================================================
  function televerserImage(e, f, prefixe) {
    var chemin = e.id + "/" + prefixe + "-" + St.uuid().slice(0, 8) + "." + ((f.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4));
    if (St.X.demo) return Promise.resolve({ chemin: null, url: URL.createObjectURL(f) });
    return St.X.db.storage.from("medias").upload(chemin, f, { contentType: f.type }).then(function (r) { if (r.error) throw r.error; return { chemin: chemin }; });
  }
  function apercuImage(url, classe) { return url ? el("img", { class: "fiche-image " + (classe || ""), src: url, alt: "" }) : el("span", { class: "fiche-image vide " + (classe || ""), text: "Aucune" }); }
  // Une cliente archivée ne suit plus la synchro Notion (ni dans un sens ni dans l'autre) : ses bases Notion sont
  // décochées (« Reprise »), une fois par session ou à l'archivage. Rien n'est effacé, ni dans le studio ni dans Notion.
  var notionArchivesFait = false;
  St.arreterNotionArchives = function (forcer) {
    if ((notionArchivesFait && !forcer) || St.X.demo || !St.estLili()) return;
    notionArchivesFait = true;
    (S.notionBases || []).filter(function (b) { return b.suivie && St.archivee(b.espace_id); })
      .forEach(function (b) { St.maj("notion_bases", b.id, { suivie: false }).catch(function () {}); });
  };
  St.editerEspace = function (e) {
    var pr = St.prive(e.id);
    var nom = texte(e.nom), metier = texte(e.metier || "", { aide: "Fleuriste, café, cabinet d'avocats…" });
    var couleur = el("input", { type: "color", value: e.couleur || "#1E1A17", "aria-label": "Couleur" });
    var statut = choix([["actif", "Actif"], ["pause", "En pause"], ["archive", "Archivé (masqué du studio)"]], e.statut || "actif", { nom: "État" });
    // Ordre des onglets du menu de la cliente (elle peut aussi les glisser elle-même dans son espace)
    var ONGLETS = [["accueil", "Accueil ou planning"], ["planning", "Planning (accueil classique)"], ["calendrier", "Calendrier éditorial"], ["publications", "Publications"], ["mediatheque", "Médiathèque"], ["brief", "Brief"],
      ["rapports", "Rapports"], ["statistiques", "Statistiques (si ouvertes)"], ["messages", "Messages"], ["devis", "Devis"], ["factures", "Factures"], ["valider", "À valider (si validation)"]];
    var ordreMenu = ONGLETS.map(function (x) { return x[0]; }), rangM = function (k) { var i = (e.menu_client || []).indexOf(k); return i < 0 ? 100 + ONGLETS.map(function (x) { return x[0]; }).indexOf(k) : i; };
    ordreMenu.sort(function (a, b) { return rangM(a) - rangM(b); });
    var listeMenu = "menu_client" in e || St.X.demo ? el("ol", { class: "ordre-menu" }) : null;
    var peindreMenu = function () {
      listeMenu.textContent = "";
      ordreMenu.forEach(function (k, i) {
        var nomO = (ONGLETS.filter(function (x) { return x[0] === k; })[0] || [k, k])[1];
        var bouger = function (d) { return function () { var j = i + d; if (j < 0 || j >= ordreMenu.length) return; ordreMenu.splice(i, 1); ordreMenu.splice(j, 0, k); peindreMenu(); }; };
        listeMenu.appendChild(el("li", {}, [el("span", { text: nomO }),
          el("button", { type: "button", class: "btn-icone petit", "aria-label": "Monter " + nomO, disabled: i === 0, onclick: bouger(-1) }, ["↑"]),
          el("button", { type: "button", class: "btn-icone petit", "aria-label": "Descendre " + nomO, disabled: i === ordreMenu.length - 1, onclick: bouger(1) }, ["↓"])]));
      });
    };
    if (listeMenu) peindreMenu();
    var vueClient = choix([["classique", "Accueil classique (validation, calendrier)"], ["planning", "Planning façon Notion (tableau, Kanban, galerie)"]], e.vue_client || "classique", { nom: "Espace du client" });
    var logo = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/svg+xml", "aria-label": "Logo" });
    var couv = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", "aria-label": "Photo de couverture" });
    var oterLogo = false, oterCouv = false;
    // Couverture reprise de la Page Facebook (09/12/2026) : allumée par défaut, coupée dès que Lili dépose la sienne
    var couvFb = el("input", { type: "checkbox", checked: e.couverture_facebook !== false });
    couv.addEventListener("change", function () { if (couv.files && couv.files[0]) couvFb.checked = false; });
    var zoneLogo = el("div", { class: "fiche-media" }, [apercuImage(St.urlEspace(e, "logo_path"), "carre"), logo,
      e.logo_path || e.logo_url ? el("button", { type: "button", class: "btn-texte petit", text: "Retirer", onclick: function (ev) { oterLogo = true; ev.target.closest(".fiche-media").querySelector(".fiche-image").replaceWith(apercuImage(null, "carre")); ev.target.remove(); } }) : null]);
    var zoneCouv = el("div", { class: "fiche-media" }, [apercuImage(St.urlEspace(e, "couverture_path"), "large"), couv,
      e.couverture_path || e.couverture_url ? el("button", { type: "button", class: "btn-texte petit", text: "Retirer", onclick: function (ev) { oterCouv = true; ev.target.closest(".fiche-media").querySelector(".fiche-image").replaceWith(apercuImage(null, "large")); ev.target.remove(); } }) : null]);

    // Réseaux suivis et heure de publication par défaut de chacun
    var heures = e.heures_defaut || {};
    var lignesReseaux = Object.keys(St.RESEAUX).map(function (k) {
      var coche = el("input", { type: "checkbox", value: k, checked: (e.reseaux || []).indexOf(k) >= 0 });
      var heure = el("input", { type: "time", value: heures[k] || "", "aria-label": "Heure par défaut sur " + St.RESEAUX[k].nom, title: "Vide : heure habituelle du studio (" + (St.HEURES[k] || St.HEURES.post || "12:30") + ")" });
      return { k: k, coche: coche, heure: heure, el: el("div", { class: "fiche-reseau" }, [el("label", { class: "case" }, [coche, St.RESEAUX[k].nom]), heure]) };
    });

    // Comptes affichés dans les aperçus (un réseau peut en avoir plusieurs : la page et le profil du dirigeant)
    var comptes = St.comptesDe(e.id).map(function (c) { return Object.assign({}, c); }), supprimes = [];
    var listeComptes = el("div", { class: "fiche-comptes" });
    function peindreComptes() {
      listeComptes.textContent = "";
      if (!comptes.length) listeComptes.appendChild(el("p", { class: "aide", text: "Aucun compte : les aperçus utilisent le nom de la marque." }));
      comptes.forEach(function (c, n) {
        var res = choix(Object.keys(St.RESEAUX).map(function (k) { return [k, St.RESEAUX[k].nom]; }), c.reseau, { nom: "Réseau du compte" });
        var nomC = texte(c.nom_affiche || "", { aide: "Nom affiché" }), ident = texte(c.identifiant || "", { aide: "@identifiant" });
        res.addEventListener("change", function () { c.reseau = res.value; });
        nomC.addEventListener("input", function () { c.nom_affiche = nomC.value; });
        ident.addEventListener("input", function () { c.identifiant = ident.value; });
        listeComptes.appendChild(el("div", { class: "fiche-compte" }, [res, nomC, ident,
          el("button", { type: "button", class: "btn-icone", "aria-label": "Retirer ce compte", onclick: function () { if (c.id && !c.nouveau) supprimes.push(c.id); comptes.splice(n, 1); peindreComptes(); } }, [St.icone("corbeille")])]));
      });
    }
    peindreComptes();
    var ajouterCompte = el("button", { type: "button", class: "btn-texte petit", onclick: function () {
      var r0 = lignesReseaux.filter(function (x) { return x.coche.checked; })[0];
      comptes.push({ id: St.uuid(), nouveau: true, espace_id: e.id, reseau: r0 ? r0.k : "instagram", nom_affiche: e.nom, identifiant: "", rang: comptes.length }); peindreComptes();
    } }, [St.icone("plus"), "Ajouter un compte"]);

    var p = { raison_sociale: texte(pr.raison_sociale), adresse: texte(pr.adresse, { lignes: 2 }), siret: texte(pr.siret), tva_intra: texte(pr.tva_intra, { aide: "FR…" }), email_facturation: texte(pr.email_facturation, { type: "email" }),
      type_contrat: texte(pr.type_contrat, { aide: "Forfait mensuel, ponctuel, à la prestation…" }),
      forfait_mensuel_ht: texte(pr.forfait_mensuel_ht, { type: "number", attrs: { min: 0, step: "10" } }), heures_forfait: texte(pr.heures_forfait, { type: "number", attrs: { min: 0, step: "0.5" } }),
      note_interne: texte(pr.note_interne, { lignes: 3, aide: "Ce qu'il faut savoir sur ce client (jamais visible de lui)" }) };
    var factureAuto = el("input", { type: "checkbox", checked: !!pr.facture_auto });
    var sansValid = el("input", { type: "checkbox", checked: !!(St.sansValidation && St.sansValidation(e.id)) });
    var factureLibelle = texte(pr.facture_libelle, { aide: "Prestation social media & community manager" });

    St.fenetre({ titre: "Fiche de " + e.nom, classe: "large", sous: "Adresse de son espace : #" + e.slug + ". La couleur, le logo et la couverture habillent son espace ; la facturation reste entre vous et le studio.", corps: [
      el("h3", { class: "titre-fiche", text: "Identité" }),
      el("div", { class: "deux-colonnes" }, [champ("Nom", nom), champ("Métier", metier)]),
      el("div", { class: "deux-colonnes" }, [champ("État", statut, "« Archivé » le retire du studio ; il reste dans la page Clients"), champ("Couleur de la marque", couleur)]),
      champ("Ce que le client voit en arrivant", vueClient, "« Planning façon Notion » : pour les clients habitués à Notion. Aperçu : rubrique « Planning (vue client) »."),
      listeMenu ? el("div", { class: "champ" }, [el("span", { text: "Ordre du menu de son espace" }), listeMenu, el("small", { text: "La cliente peut aussi glisser ses onglets dans son menu ; devis et factures n'apparaissent que s'il y en a." })]) : null,
      St.reglerValidation ? el("label", { class: "case" }, [sansValid, el("span", { text: "Pas de validation par le client : Lili marque elle-même les publications « validées », rien ne lui est envoyé à valider ni relancé" })]) : null,
      el("div", { class: "deux-colonnes" }, [champ("Logo", zoneLogo, "PNG ou JPG carré"), champ("Photo de couverture", zoneCouv, "Paysage, sur les cartes et en tête de son espace")]),
      el("label", { class: "case-option" }, [couvFb, el("span", {}, [el("b", { text: "Reprendre la couverture de sa page Facebook" }), el("small", { text: "Mise à jour toute seule quand la cliente change sa photo de couverture sur Facebook. Déposer votre propre photo décoche cette case." })])]),
      el("h3", { class: "titre-fiche", text: "Réseaux et heures de publication" }),
      el("p", { class: "aide", text: "Cochez les réseaux suivis. L'heure sert de proposition pour chaque nouvelle publication (vide : heure habituelle)." }),
      el("div", { class: "fiche-reseaux" }, lignesReseaux.map(function (x) { return x.el; })),
      el("h3", { class: "titre-fiche", text: "Comptes affichés dans les aperçus" }),
      listeComptes, ajouterCompte,
      el("h3", { class: "titre-fiche", text: "Facturation (interne)" }),
      el("div", { class: "deux-colonnes" }, [champ("Raison sociale", p.raison_sociale), champ("SIRET", p.siret)]),
      el("div", { class: "deux-colonnes" }, [champ("Adresse", p.adresse), champ("TVA intracommunautaire", p.tva_intra)]),
      el("div", { class: "deux-colonnes" }, [champ("E-mail de facturation", p.email_facturation), champ("Type de contrat", p.type_contrat)]),
      el("div", { class: "deux-colonnes" }, [champ("Forfait mensuel HT (€)", p.forfait_mensuel_ht), champ("Heures prévues par mois", p.heures_forfait)]),
      el("label", { class: "case-option" }, [factureAuto, el("span", {}, [el("b", { text: "Facture automatique en fin de mois" }), el("small", { text: "Le dernier jour du mois, un brouillon au montant du forfait est préparé dans Comptabilité ; vous l'envoyez en un clic." })])]),
      champ("Libellé de la facture automatique", factureLibelle),
      champ("Note interne", p.note_interne)],
      actions: [{ texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
        if (!nom.value.trim()) { nom.focus(); return; }
        var cochés = lignesReseaux.filter(function (x) { return x.coche.checked; });
        var h = {}; cochés.forEach(function (x) { if (x.heure.value) h[x.k] = x.heure.value; });
        var champs = { nom: nom.value.trim(), metier: metier.value.trim() || null, couleur: couleur.value, statut: statut.value, vue_client: vueClient.value,
          reseaux: cochés.map(function (x) { return x.k; }), heures_defaut: h, modifie_le: new Date().toISOString() };
        if ("menu_client" in e || St.X.demo) champs.menu_client = ordreMenu.slice();   // colonne présente seulement après la migration du 15/12
        if (oterLogo) { champs.logo_path = null; e.logo_url = null; }
        if (oterCouv) { champs.couverture_path = null; e.couverture_url = null; }
        var reprendreCouv = couvFb.checked && (e.couverture_facebook === false || !e.couverture_path || oterCouv);
        if ("couverture_facebook" in e || St.X.demo) champs.couverture_facebook = couvFb.checked;   // colonne présente seulement après la migration du 20/12
        var prive = { espace_id: e.id }; Object.keys(p).forEach(function (k) { var v = String(p[k].value).trim(); prive[k] = v === "" ? null : (/forfait|heures/.test(k) ? +v : v); }); prive.facture_auto = factureAuto.checked; prive.facture_libelle = factureLibelle.value.trim() || null;
        var envois = [];
        [[logo, "logo", "logo_path", "logo_url"], [couv, "couverture", "couverture_path", "couverture_url"]].forEach(function (x) {
          var fichier = x[0].files && x[0].files[0]; if (!fichier) return;
          envois.push(televerserImage(e, fichier, x[1]).then(function (r) { if (r.chemin) champs[x[2]] = r.chemin; else e[x[3]] = r.url; }));
        });
        var comptesValides = comptes.filter(function (c) { return String(c.nom_affiche || "").trim(); });
        Promise.all(envois).then(function () {
          return Promise.all([St.maj("espaces", e.id, champs), St.enregistrer("espaces_prive", prive), St.reglerValidation ? St.reglerValidation(e.id, sansValid.checked) : null]).then(function (r) { if (champs.statut === "archive") St.arreterNotionArchives(true); return r; });
        }).then(function () {
          // Comptes : retirés, ajoutés, modifiés (dans l'ordre affiché)
          return Promise.all(supprimes.map(function (id) { return St.supprimer("comptes", { id: id }); }).concat(comptesValides.map(function (c, n) {
            var ligne = { espace_id: e.id, reseau: c.reseau, nom_affiche: c.nom_affiche.trim(), identifiant: String(c.identifiant || "").trim().replace(/^@/, "") || null, rang: n };
            return c.nouveau ? St.creer("comptes", Object.assign({ id: c.id }, ligne)) : St.maj("comptes", c.id, ligne);
          })));
        }).then(function () {
          // Case cochée à l'instant : la couverture de Facebook est reprise tout de suite (sinon au prochain relevé horaire)
          if (!reprendreCouv || St.X.demo || !("couverture_facebook" in e)) return null;
          return St.appel("statistiques", { action: "couverture", espace_id: e.id }).catch(function () { return null; });
        }).then(function () { return St.X.demo ? null : St.charger(); })
          .then(function () { fermer(); St.signaler("Fiche de " + champs.nom + " enregistrée"); St.dessiner(false); }, function (x) { St.signaler("Non enregistré : " + (x && x.message || x), true); });
      } }] });
  };

  // ======================================================================
  // Nouveau client : Lili crée l'espace d'une marque elle-même (barre latérale « + », Aujourd'hui, Prospects)
  // o = { nom, raison_sociale, email_facturation, forfait_mensuel_ht, apres(espace) } pour partir d'un prospect
  // ======================================================================
  function slugLibre(nom) {
    var base = String(nom || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "client", slug = base, i = 2;
    while (St.espaceSlug(slug) || (St.RESERVES || []).indexOf(slug) >= 0) slug = base + "-" + i++;
    return slug;
  }
  St.nouveauClient = function (o) {
    o = o || {};
    var nom = texte(o.nom, { aide: "Le nom de la marque, tel que le client le verra" });
    var adresse = el("small", { class: "aide-adresse" });
    var majAdresse = function () { adresse.textContent = nom.value.trim() ? "Adresse de son espace : #" + slugLibre(nom.value) : ""; };
    nom.addEventListener("input", majAdresse); majAdresse();
    var couleur = el("input", { type: "color", value: "#A9553A", "aria-label": "Couleur de la marque" });
    var logo = el("input", { type: "file", accept: "image/*", "aria-label": "Logo" });
    var res = el("div", { class: "cases" }, Object.keys(St.RESEAUX).map(function (k) { return el("label", { class: "case" }, [el("input", { type: "checkbox", value: k, checked: k === "instagram" }), St.RESEAUX[k].nom]); }));
    var p = { raison_sociale: texte(o.raison_sociale || ""), email_facturation: texte(o.email_facturation || "", { type: "email" }),
      forfait_mensuel_ht: texte(o.forfait_mensuel_ht == null ? "" : o.forfait_mensuel_ht, { type: "number", attrs: { min: 0, step: "10" } }) };
    var inviter = el("input", { type: "checkbox", checked: true });
    St.fenetre({ titre: "Nouveau client", classe: "large", sous: "Son espace est créé vide et privé : rien n'est visible du client tant que vous ne l'invitez pas et ne partagez rien.", corps: [
      el("label", { class: "champ" }, [el("span", { text: "Nom de la marque" }), nom, adresse]),
      el("div", { class: "deux-colonnes" }, [champ("Couleur de la marque", couleur, "Elle habille son espace et ses pastilles"), champ("Logo (facultatif)", logo, "PNG ou JPG carré")]),
      champ("Réseaux", res),
      el("h3", { class: "titre-fiche", text: "Facturation (interne, jamais visible du client)" }),
      el("div", { class: "deux-colonnes" }, [champ("Raison sociale", p.raison_sociale), champ("E-mail de facturation", p.email_facturation)]),
      champ("Forfait mensuel HT (€)", p.forfait_mensuel_ht, "Facultatif ; le reste (adresse, SIRET…) se complète dans sa fiche"),
      el("label", { class: "case" }, [inviter, "Ensuite, inviter le client dans son espace"])],
      actions: [{ texte: "Annuler" }, { texte: "Créer le client", principal: true, action: function (fermer) {
        var n = nom.value.trim();
        if (!n) { nom.focus(); return; }
        var doublon = S.espaces.filter(function (x) { return x.nom.trim().toLowerCase() === n.toLowerCase(); })[0];
        if (doublon && !confirm("Un client « " + doublon.nom + " » existe déjà" + (doublon.statut === "archive" ? " (archivé)" : "") + ". Créer quand même un second espace ?")) return;
        var id = St.uuid(), slug = slugLibre(n), reseaux = Array.from(res.querySelectorAll("input:checked")).map(function (x) { return x.value; });
        var espace = { id: id, slug: slug, nom: n, statut: "actif", couleur: couleur.value, reseaux: reseaux.length ? reseaux : ["instagram"], heures_defaut: {},
          ordre: S.espaces.reduce(function (m, x) { return Math.max(m, x.ordre || 0); }, 0) + 1 };
        var prive = { espace_id: id }; Object.keys(p).forEach(function (k) { var v = String(p[k].value).trim(); prive[k] = v === "" ? null : (k === "forfait_mensuel_ht" ? +v : v); });
        var f = logo.files && logo.files[0];
        St.creer("espaces", espace).then(function (e) {
          var etapes = [St.enregistrer("espaces_prive", prive)];
          if (f) {
            var chemin = id + "/logo-" + St.uuid().slice(0, 8) + "." + ((f.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4));
            etapes.push(St.X.demo ? Promise.resolve().then(function () { e.logo_url = URL.createObjectURL(f); })
              : St.X.db.storage.from("medias").upload(chemin, f, { contentType: f.type }).then(function (r) { if (r.error) throw r.error; return St.maj("espaces", id, { logo_path: chemin }); }));
          }
          return Promise.all(etapes).then(function () { return o.apres ? o.apres(e) : null; })
            .then(function () { return St.X.demo ? null : St.charger(); })
            .then(function () { fermer(); St.signaler(n + " : espace créé"); St.aller(slug + (inviter.checked ? "/equipe" : "")); });
        }).catch(function (x) { St.signaler("Client non créé : " + (x && x.message || x), true); });
      } }] });
    setTimeout(function () { nom.focus(); }, 50);
  };

  // ======================================================================
  // Page Clients (#clients) : tous les clients, actifs, en pause ou archivés ; recherche, ordre de la barre latérale,
  // accès direct à chaque fiche et à chaque espace. ?etat=actif|pause|archive|tous
  // ======================================================================
  // Idées d'une cliente archivée (09/12/2026, demande d'Antonin : « supprime les idées du camp Maréchal ») : à la corbeille
  // d'un clic, après confirmation (30 jours pour revenir en arrière). Ses bases Notion ne sont plus suivies : rien ne part vers Notion.
  function boutonIdeesArchivees(e) {
    var idees = ((S.archives || {}).publications || []).concat(S.publications).filter(function (p) { return p.espace_id === e.id && p.statut === "idee" && !p.corbeille_le; });
    if (!idees.length) return null;
    return el("button", { type: "button", class: "btn-texte", onclick: function () {
      if (!confirm("Mettre à la corbeille les " + idees.length + " idée" + (idees.length > 1 ? "s" : "") + " de « " + e.nom + " » ? Elles restent 30 jours dans la corbeille.")) return;
      var quand = new Date().toISOString(), ids = idees.map(function (p) { return p.id; });
      var poser = function () { idees.forEach(function (p) { p.corbeille_le = quand; }); St.signaler(ids.length + " idée" + (ids.length > 1 ? "s" : "") + " à la corbeille (30 jours)"); St.dessiner(false); };
      if (St.X.demo) return poser();
      var paquets = []; for (var i = 0; i < ids.length; i += 200) paquets.push(ids.slice(i, i + 200));
      Promise.all(paquets.map(function (l) { return St.X.db.from("publications").update({ corbeille_le: quand }).in("id", l).select("id"); }))
        .then(function (rs) { var err = rs.filter(function (r) { return r.error; })[0]; if (err) throw err.error; poser(); })
        .catch(function (er) { St.signaler("Corbeille refusée : " + (er.message || er)); });
    } }, [St.icone("corbeille"), "Idées à la corbeille (" + idees.length + ")"]);
  }
  var ETATS_CLIENT = [["en-cours", "En cours"], ["actif", "Actifs"], ["pause", "En pause"], ["archive", "Archivés"], ["tous", "Tous"]];
  V.clients = function (r) {
    var etat = (r.query && r.query.etat) || "en-cours";
    var garder = function (e) { return etat === "tous" || (etat === "en-cours" ? e.statut !== "archive" : e.statut === etat); };
    var tous = S.espaces.slice().sort(function (a, b) { return ((a.statut === "archive") - (b.statut === "archive")) || ((a.ordre || 0) - (b.ordre || 0)) || a.nom.localeCompare(b.nom, "fr"); });
    var liste = tous.filter(garder), actifs = St.espacesActifs();
    var compte = function (k) { return tous.filter(function (e) { return k === "tous" || (k === "en-cours" ? e.statut !== "archive" : e.statut === k); }).length; };
    var recherche = el("input", { type: "search", class: "recherche-clients", placeholder: "Rechercher un client", "aria-label": "Rechercher un client" });
    var deplacer = function (e, sens) {
      var i = actifs.indexOf(e), autre = actifs[i + sens]; if (!autre) return;
      // On renumérote tout l'ordre visible, pour un résultat stable même si des ordres étaient égaux
      var ordre = actifs.slice(); ordre[i] = autre; ordre[i + sens] = e;
      Promise.all(ordre.map(function (x, n) { return x.ordre === n + 1 ? null : St.maj("espaces", x.id, { ordre: n + 1 }); })).then(function () { St.dessiner(false); }, function () {});
    };
    var lignes = liste.map(function (e) {
      var pr = St.prive(e.id), av = St.avance(e.id), i = actifs.indexOf(e);
      var membres = S.membres.filter(function (m) { return m.espace_id === e.id && m.role === "client"; }).length;
      var ligne = el("article", { class: "ligne-client" + (e.statut === "archive" ? " archive" : ""), style: { "--c": e.couleur, "--cf": St.foncee(e.couleur) }, "data-nom": (e.nom + " " + (e.metier || "") + " " + (pr.raison_sociale || "")).toLowerCase() }, [
        St.logoEspace(e),
        el("div", { class: "ligne-client-texte" }, [
          el("a", { href: "#" + e.slug, class: "ligne-client-nom", text: e.nom }),
          el("small", { text: [e.metier, (e.reseaux || []).map(function (x) { return (St.RESEAUX[x] || {}).nom; }).join(", ")].filter(Boolean).join(" · ") || "Réseaux à préciser" })]),
        el("div", { class: "ligne-client-infos" }, [
          e.statut === "actif" ? el("span", { class: "avance a-" + av.niveau, text: av.texte }) : el("span", { class: "etat-client e-" + e.statut, text: e.statut === "pause" ? "En pause" : "Archivé" }),
          el("small", { text: (membres ? membres + " personne" + (membres > 1 ? "s" : "") + " invitée" + (membres > 1 ? "s" : "") : "Personne d'invité") + (pr.forfait_mensuel_ht ? " · " + euros(pr.forfait_mensuel_ht) + " HT / mois" : "") })]),
        el("div", { class: "ligne-client-actions" }, [
          i >= 0 ? el("button", { type: "button", class: "btn-icone", "aria-label": "Monter " + e.nom, title: "Monter dans la barre latérale", disabled: i === 0, onclick: function () { deplacer(e, -1); } }, [St.icone("haut")]) : null,
          i >= 0 ? el("button", { type: "button", class: "btn-icone", "aria-label": "Descendre " + e.nom, title: "Descendre dans la barre latérale", disabled: i === actifs.length - 1, onclick: function () { deplacer(e, 1); } }, [St.icone("bas")]) : null,
          e.statut === "archive" ? boutonIdeesArchivees(e) : null,
          el("button", { type: "button", class: "btn-texte", onclick: function () { St.editerEspace(e); } }, [St.icone("reglages"), "Fiche"]),
          el("a", { class: "btn-texte", href: "#" + e.slug + "/equipe" }, [St.icone("personnes"), "Équipe"])])
      ]);
      return ligne;
    });
    var vide = St.vide(etat === "archive" ? "Aucun client archivé." : "Aucun client ici.");
    recherche.addEventListener("input", function () {
      var q = recherche.value.trim().toLowerCase(), n = 0;
      lignes.forEach(function (l) { var ok = !q || l.dataset.nom.indexOf(q) >= 0; l.hidden = !ok; if (ok) n++; });
      vide.hidden = n > 0;
    });
    vide.hidden = lignes.length > 0;
    return el("div", { class: "vue-clients" }, [
      St.entete(null, "Clients", compte("en-cours") + " en cours" + (compte("archive") ? ", " + compte("archive") + " archivé" + (compte("archive") > 1 ? "s" : "") : "") + ". Les flèches rangent la barre latérale.",
        [el("button", { type: "button", class: "btn-plein", onclick: function () { St.nouveauClient(); } }, [St.icone("plus"), "Nouveau client"])]),
      el("div", { class: "barre-filtres" }, [
        el("nav", { class: "onglets-reglages onglets-clients", "aria-label": "État des clients" }, ETATS_CLIENT.map(function (x) {
          return el("a", { href: "#clients" + (x[0] === "en-cours" ? "" : "?etat=" + x[0]), class: etat === x[0] ? "actif" : "", "aria-current": etat === x[0] ? "page" : null, text: x[1] + " (" + compte(x[0]) + ")" });
        })), recherche]),
      el("div", { class: "liste-clients" }, lignes.concat([vide]))
    ]);
  };

  St.aides = { champ: champ, texte: texte, choix: choix, confirmer: confirmer, imprimer: imprimer, echapper: echapper, euros: euros, entreprise: entreprise, totaux: totaux, imprimerPiece: function (t, f) { imprimerPiece(t, f); }, tablePieces: tablePieces, editerPiece: editerPiece };

  // Résumés des tuiles de la page client
  St.resumes = {
    brief: function (e) { var b = briefDe(e); return b ? (b.visibilite === "partage" ? "Partagé · " : "Interne · ") + liste(b.piliers).length + " piliers" : "À rédiger"; },
    messages: function (e) { var ms = S.messages.filter(function (m) { return m.espace_id === e.id; }).sort(function (a, b) { return String(b.cree_le).localeCompare(String(a.cree_le)); }); return ms[0] ? "Dernier " + St.ilya(ms[0].cree_le) : "Aucun message"; },
    rapports: function (e) { var m = (S.rapportsMois || []).filter(function (x) { return x.espace_id === e.id && (St.estLili() || x.visibilite === "partage"); }).map(function (x) { return x.mois; }).sort().pop(); return m ? "Dernier : " + NOMS_MOIS(m) : "Aucun chiffre"; },
    veille: function (e) { var n = S.veille.filter(function (x) { return x.espace_id === e.id && statutVeille(x) === "gardee"; }).length, p = St.veilleProposee(e.id).length; return n + " repérage" + (n > 1 ? "s" : "") + (p ? " · " + p + " à relire" : ""); },
    partenariats: function (e) { var n = S.partenaires.filter(function (x) { return x.espace_id === e.id; }).length; return n + " partenaire" + (n > 1 ? "s" : ""); },
    facturation: function (e) { var debut = St.iso(new Date()).slice(0, 8) + "01", mn = S.temps.filter(function (t) { return t.espace_id === e.id && t.jour >= debut; }).reduce(function (s, t) { return s + t.minutes; }, 0), pr = St.prive(e.id); return duree(mn) + (pr.heures_forfait ? " sur " + pr.heures_forfait + " h ce mois" : " ce mois"); },
    notes: function (e) { var n = S.notes.filter(function (x) { return x.espace_id === e.id; }).length; return n + " note" + (n > 1 ? "s" : ""); },
    equipe: function (e) { var n = S.membres.filter(function (m) { return m.espace_id === e.id; }).length; return n ? n + " personne" + (n > 1 ? "s" : "") + " invitée" + (n > 1 ? "s" : "") : "Inviter le client"; }
  };

  // ======================================================================
  // Tâches : colonnes à glisser
  // ======================================================================
  var ETAPES_TACHE = [["a-faire", "À faire"], ["en-cours", "En cours"], ["en-revision", "En relecture"], ["fait", "Fait"]];
  // Noms des colonnes choisis par Lili, pour tout le studio : reglages « taches ».colonnes {statut: nom}.
  // Seul le nom affiché change : le statut enregistré (a-faire, en-cours…) reste le même, Notion compris.
  function reglageTaches() { return (((S.reglages || []).filter(function (r) { return r.cle === "taches"; })[0] || {}).valeur) || {}; }
  function etapesTache() {
    var noms = reglageTaches().colonnes || {};
    return ETAPES_TACHE.map(function (et) { var n = String(noms[et[0]] || "").trim(); return [et[0], n || et[1]]; });
  }
  St.etapesTache = etapesTache;
  function renommerColonneTache(statut, nom) {
    var r = (S.reglages || []).filter(function (x) { return x.cle === "taches"; })[0], val = Object.assign({}, r && r.valeur);
    val.colonnes = Object.assign({}, val.colonnes);
    if (nom) val.colonnes[statut] = nom; else delete val.colonnes[statut];
    var fin = function () { St.signaler(nom ? "Colonne renommée" : "Nom d'origine remis"); St.dessiner(false); };
    if (St.X.demo) { if (r) r.valeur = val; else S.reglages.push({ cle: "taches", valeur: val }); fin(); return; }
    St.enregistrer("reglages", { cle: "taches", valeur: val, modifie_le: new Date().toISOString() }).then(fin, function () { St.dessiner(false); });
  }
  V.taches = function (r) {
    // Les tâches dont l'échéance est passée sont cachées (rien n'est effacé) ; « Voir les anciennes tâches » les remontre.
    var q = r.query || {}, cl = q.client || "", anciennes = q.anciennes === "1", il14 = St.iso(St.ajouterJours(new Date(), -14)), auj = St.iso(new Date());
    var passee = function (t) { return !!(t.echeance && t.echeance < auj); };
    var duClient = S.taches.filter(function (t) { return (cl ? t.espace_id === cl : !St.archivee(t.espace_id)) && (t.statut !== "fait" || !t.fait_le || t.fait_le.slice(0, 10) >= il14 || passee(t)); });
    var nbAnciennes = duClient.filter(passee).length;
    var ts = duClient.filter(function (t) { return anciennes ? passee(t) : !passee(t); })
      .sort(function (a, b) { return String(a.echeance || "9").localeCompare(String(b.echeance || "9")) * (anciennes ? -1 : 1); });
    var adresse = function (c, a) { var p = []; if (c) p.push("client=" + c); if (a) p.push("anciennes=1"); return "taches" + (p.length ? "?" + p.join("&") : ""); };
    var filtre = el("select", { class: "choix-client", "aria-label": "Client", onchange: function (ev) { St.aller(adresse(ev.target.value, anciennes)); } },
      [el("option", { value: "", text: "Tous les clients" })].concat(St.espacesActifs().map(function (e) { return el("option", { value: e.id, selected: e.id === cl, text: e.nom }); })));
    var bascule = (anciennes || nbAnciennes) ? el("button", { type: "button", class: "btn-texte", onclick: function () { St.aller(adresse(cl, !anciennes)); } },
      [anciennes ? "Revenir aux tâches à venir" : "Voir les anciennes tâches (" + nbAnciennes + ")"]) : null;
    return el("div", { class: "vue-taches" }, [
      St.entete(null, anciennes ? "Anciennes tâches" : "Tâches", anciennes ? "Tâches dont l'échéance est passée, de la plus récente à la plus ancienne. Elles ne sont pas effacées." : "Glissez une carte pour changer son étape. Cliquez sur le titre d'une colonne pour le renommer.",
        [bascule, filtre, el("button", { type: "button", class: "btn-plein", onclick: function () { editerTache({ espace_id: cl || null }); } }, [St.icone("plus"), "Nouvelle tâche"])].filter(Boolean)),
      colonnes(etapesTache(), ts, "statut", function (t) {
        var e = t.espace_id && St.espace(t.espace_id);
        return el("button", { type: "button", class: "carte-colonne p-" + t.priorite + (t.statut !== "fait" && t.echeance && t.echeance < auj ? " retard" : ""), onclick: function () { editerTache(t); } }, [
          el("b", { text: t.titre }),
          el("small", {}, [e ? el("i", { class: "pastille-client", style: { "--c": e.couleur } }) : null, e ? e.nom : "Général", t.echeance ? " · " + St.quand(t.echeance + "T12:00:00") : ""])]);
      }, function (id, statut) { St.maj("taches", id, { statut: statut, fait_le: statut === "fait" ? maintenant() : null }).then(function () { St.dessiner(false); }); },
      St.estLili() ? renommerColonneTache : null)
    ]);
  };
  // ======================================================================
  // Rendez-vous de Lili (réunion client, shooting, appel…) : créés ici, depuis le calendrier ou par l'assistant
  // ======================================================================
  var deuxChiffres = function (n) { return String(n).padStart(2, "0"); };
  var heureDe = function (d) { d = new Date(d); return deuxChiffres(d.getHours()) + ":" + deuxChiffres(d.getMinutes()); };
  St.rdvDu = function (jour) { return (S.rdv || []).filter(function (r) { return St.memeJour(r.debut, jour); }).sort(function (a, b) { return String(a.debut).localeCompare(String(b.debut)); }); };
  St.libelleRdv = function (r) { return heureDe(r.debut) + (r.fin ? "–" + heureDe(r.fin) : ""); };
  St.editerRdv = function (r, depart) {
    r = r || {};
    var d0 = r.debut ? new Date(r.debut) : (function () { var x = depart ? new Date(depart) : new Date(); x.setHours(depart ? 10 : Math.min(18, new Date().getHours() + 1), 0, 0, 0); return x; })();
    var f0 = r.fin ? new Date(r.fin) : new Date(d0.getTime() + 3600000);
    var titre = texte(r.titre, { aide: "Point mensuel, shooting, appel…" }), lieu = texte(r.lieu, { aide: "Adresse, visio, téléphone" }), notes = texte(r.notes, { lignes: 3 });
    var date = el("input", { type: "date", value: St.iso(d0), "aria-label": "Date" }), debut = el("input", { type: "time", value: heureDe(d0), "aria-label": "Début" }), fin = el("input", { type: "time", value: heureDe(f0), "aria-label": "Fin" });
    var cl = choix([["", "Aucun client"]].concat(St.espacesActifs().map(function (e) { return [e.id, e.nom]; })), r.espace_id || "", { nom: "Client" });
    var partage = el("input", { type: "checkbox", checked: !!r.partage });
    St.fenetre({ titre: r.id ? "Rendez-vous" : "Nouveau rendez-vous", sous: "Dans votre agenda. Le client ne le voit que si vous cochez la case.", corps: [champ("Titre", titre),
      el("div", { class: "deux-colonnes" }, [champ("Date", date), champ("Client", cl)]),
      el("div", { class: "deux-colonnes" }, [champ("Début", debut), champ("Fin", fin)]), champ("Lieu", lieu),
      el("label", { class: "case-option" }, [partage, el("span", {}, [el("b", { text: "Visible par le client" }), el("small", { text: "Titre, date, heure et lieu sur l'accueil de son espace. Les notes restent pour vous." })])]),
      champ("Notes (pour vous seule)", notes)],
      actions: [r.id ? { texte: "Supprimer", danger: true, action: function (fermer) { fermer(); confirmer("Supprimer « " + r.titre + " » ?", "Le rendez-vous sera définitivement effacé de l'agenda.", "Supprimer", function () { St.supprimer("rendez_vous", { id: r.id }).then(function () { St.dessiner(false); }); }); } } : null,
        { texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
          if (!titre.value.trim()) { titre.focus(); return; }
          if (!date.value || !debut.value) { date.focus(); return; }
          var dd = new Date(date.value + "T" + debut.value), ff = fin.value ? new Date(date.value + "T" + fin.value) : null;
          if (ff && ff < dd) ff = new Date(dd.getTime() + 3600000);
          var champs = { titre: titre.value.trim(), debut: dd.toISOString(), fin: ff ? ff.toISOString() : null, lieu: lieu.value.trim() || null, notes: notes.value.trim() || null, espace_id: cl.value || null, partage: partage.checked && !!cl.value };
          (r.id ? St.maj("rendez_vous", r.id, champs) : St.creer("rendez_vous", champs)).then(function () { fermer(); St.signaler("Rendez-vous enregistré"); St.dessiner(false); }, function () {});
        } }].filter(Boolean) });
    setTimeout(function () { titre.focus(); }, 50);
  };

  St.editerTache = function (x) { return editerTache(x); };
  function editerTache(t) {
    t = t || {};
    var titre = texte(t.titre, { aide: "Ce qu'il faut faire" }), notes = texte(t.notes, { lignes: 3 }), ech = el("input", { type: "date", value: t.echeance || "", "aria-label": "Échéance" });
    var cl = choix([["", "Général (sans client)"]].concat(St.espacesActifs().map(function (e) { return [e.id, e.nom]; })), t.espace_id || "", { nom: "Client" });
    var prio = choix([["haute", "Haute"], ["moyenne", "Moyenne"], ["basse", "Basse"]], t.priorite || "moyenne", { nom: "Priorité" }), statut = choix(etapesTache(), t.statut || "a-faire", { nom: "Étape" });
    St.fenetre({ titre: t.id ? "Tâche" : "Nouvelle tâche", corps: [champ("Titre", titre), el("div", { class: "deux-colonnes" }, [champ("Client", cl), champ("Échéance", ech)]),
      el("div", { class: "deux-colonnes" }, [champ("Priorité", prio), champ("Étape", statut)]), champ("Notes", notes)],
      actions: [t.id ? { texte: "Supprimer", danger: true, action: function (fermer) { fermer(); confirmer("Supprimer « " + t.titre + " » ?", "La tâche sera définitivement effacée.", "Supprimer", function () { St.supprimer("taches", { id: t.id }).then(function () { St.dessiner(false); }); }); } } : null,
        { texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
          if (!titre.value.trim()) { titre.focus(); return; }
          var champs = { titre: titre.value.trim(), notes: notes.value.trim() || null, echeance: ech.value || null, espace_id: cl.value || null, priorite: prio.value, statut: statut.value,
            fait_le: statut.value === "fait" ? (t.fait_le || maintenant()) : null };
          (t.id ? St.maj("taches", t.id, champs) : St.creer("taches", champs)).then(function () { fermer(); St.dessiner(false); });
        } }].filter(Boolean) });
  }

  // ======================================================================
  // Prospects : du premier contact à la signature (qui crée l'espace du nouveau client)
  // ======================================================================
  var ETAPES_PROSPECT = [["contact", "Premier contact"], ["premier-echange", "Échange"], ["proposition", "Proposition"], ["signe", "Signé"], ["perdu", "Perdu"]];
  V.prospects = function () {
    var ps = S.prospects, enCours = ps.filter(function (p) { return ["contact", "premier-echange", "proposition"].indexOf(p.etape) >= 0; });
    var potentiel = enCours.reduce(function (s, p) { return s + (+p.montant_mensuel || 0); }, 0);
    return el("div", { class: "vue-prospects" }, [
      St.entete(null, "Prospects", enCours.length + " en cours" + (potentiel ? ", " + euros(potentiel) + " HT par mois en jeu" : "") + ".",
        [el("button", { type: "button", class: "btn-plein", onclick: function () { editerProspect(); } }, [St.icone("plus"), "Nouveau prospect"])]),
      colonnes(ETAPES_PROSPECT, ps, "etape", function (p) {
        var retard = p.prochaine_action_le && p.prochaine_action_le < St.iso(new Date());
        return el("button", { type: "button", class: "carte-colonne" + (retard ? " retard" : ""), onclick: function () { editerProspect(p); } }, [el("b", { text: p.nom }),
          el("small", { text: [p.contact, p.montant_mensuel ? euros(p.montant_mensuel) + " / mois" : null].filter(Boolean).join(" · ") }),
          p.prochaine_action ? el("span", { class: "extrait", text: p.prochaine_action + (p.prochaine_action_le ? " · " + St.quand(p.prochaine_action_le + "T12:00:00") : "") }) : null,
          p.espace_id && St.espace(p.espace_id) ? el("span", { class: "etiquette", text: "Espace créé" }) : null]);
      }, function (id, etape) { St.maj("prospects", id, { etape: etape }).then(function () { St.dessiner(false); }); })
    ]);
  };
  St.editerProspect = function (x) { return editerProspect(x); };
  function editerProspect(p) {
    p = p || {};
    var nom = texte(p.nom, { aide: "Nom de la marque" }), contact = texte(p.contact, { aide: "Prénom Nom" }), email = texte(p.email, { type: "email" }), tel = texte(p.telephone, { attrs: { inputmode: "tel" } });
    var source = texte(p.source, { aide: "Bouche-à-oreille, Instagram…" }), montant = texte(p.montant_mensuel, { type: "number", attrs: { min: 0, step: "10" } });
    var etape = choix(ETAPES_PROSPECT, p.etape || "contact", { nom: "Étape" }), action = texte(p.prochaine_action, { aide: "Relancer, envoyer la proposition…" });
    var le = el("input", { type: "date", value: p.prochaine_action_le || "", "aria-label": "Pour le" }), notes = texte(p.notes, { lignes: 3 });
    var devis = p.id ? S.devis.filter(function (d) { return d.prospect_id === p.id; }) : [];
    var lire = function () { return { nom: nom.value.trim(), contact: contact.value.trim() || null, email: email.value.trim() || null, telephone: tel.value.trim() || null, source: source.value.trim() || null,
      montant_mensuel: montant.value ? +montant.value : null, etape: etape.value, prochaine_action: action.value.trim() || null, prochaine_action_le: le.value || null, notes: notes.value.trim() || null }; };
    var sauver = function () { if (!nom.value.trim()) { nom.focus(); return null; } return p.id ? St.maj("prospects", p.id, lire()) : St.creer("prospects", lire()); };
    St.fenetre({ titre: p.id ? p.nom : "Nouveau prospect", classe: "large", corps: [
      el("div", { class: "deux-colonnes" }, [champ("Marque", nom), champ("Étape", etape)]), el("div", { class: "deux-colonnes" }, [champ("Contact", contact), champ("E-mail", email)]),
      el("div", { class: "deux-colonnes" }, [champ("Téléphone", tel), champ("Source", source)]), el("div", { class: "deux-colonnes" }, [champ("Montant mensuel HT", montant), champ("Prochaine action le", le)]),
      champ("Prochaine action", action), champ("Notes", notes),
      devis.length ? el("p", { class: "aide", text: "Devis : " + devis.map(function (d) { return (d.numero || "brouillon") + " (" + euros(d.total_ttc) + ", " + (STATUTS_FACT[d.statut] || d.statut).toLowerCase() + ")"; }).join(", ") }) : null,
      el("div", { class: "actions-ligne" }, [
        el("button", { type: "button", class: "btn-texte", onclick: function () { var s = sauver(); if (s) s.then(function (x) { document.querySelector("dialog[open]").close(); editerPiece("devis", { prospect_id: x.id, espace_id: x.espace_id || null, objet: "Accompagnement réseaux sociaux", lignes: [{ libelle: "Gestion des réseaux sociaux (mensuel)", quantite: 1, prix_ht: x.montant_mensuel || 0, tva: 20 }] }); }); } }, [St.icone("euro"), "Préparer un devis"]),
        !p.espace_id ? el("button", { type: "button", class: "btn-texte", onclick: function () { var s = sauver(); if (s) s.then(function (x) { document.querySelector("dialog[open]").close(); creerEspace(x); }); } }, [St.icone("plus"), "Signé : créer son espace"]) : null
      ])],
      actions: [p.id ? { texte: "Supprimer", danger: true, action: function (fermer) { fermer(); confirmer("Supprimer " + p.nom + " ?", "Le prospect sera définitivement effacé.", "Supprimer", function () { St.supprimer("prospects", { id: p.id }).then(function () { St.dessiner(false); }); }); } } : null,
        { texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) { var s = sauver(); if (s) s.then(function () { fermer(); St.dessiner(false); }); } }].filter(Boolean) });
  }
  function creerEspace(p) {
    St.nouveauClient({ nom: p.nom, raison_sociale: p.nom, email_facturation: p.email, forfait_mensuel_ht: p.montant_mensuel,
      apres: function (e) { return St.maj("prospects", p.id, { espace_id: e.id, etape: "signe" }); } });
  }


  // L'assistant vit dans la fenêtre de recherche du haut (assets/vues/recherche.js, touche / ou ⌘K).

  // ======================================================================
  // Le brief du jour (Aujourd'hui) : préparé à 6 h par la fonction serveur, ou à la demande
  // ======================================================================
  function briefLocal() {
    var actifs = St.espacesActifs().map(function (e) { return e.id; });
    var pubs = St.publicationsVisibles().filter(function (p) { return actifs.indexOf(p.espace_id) >= 0; }), auj = new Date();
    var duJour = pubs.filter(function (p) { return p.date_prevue && St.memeJour(p.date_prevue, auj); });
    var modifs = pubs.filter(function (p) { return p.statut === "modifs-demandees"; }), attente = pubs.filter(function (p) { return p.statut === "a-valider"; });
    var courts = St.espacesActifs().filter(function (e) { var a = St.avance(e.id); return a.jours != null && a.jours <= 2; });
    var rdvs = (S.rdv || []).filter(function (r) { return St.memeJour(r.debut, auj); }).sort(function (a, b) { return String(a.debut).localeCompare(String(b.debut)); });
    return [rdvs.length ? "Aujourd'hui : " + rdvs.slice(0, 2).map(function (r) { return r.titre + " à " + St.hm(r.debut); }).join(", ") + "." : null,
      modifs.length ? "À reprendre d'abord : " + modifs.map(function (p) { return "« " + (p.titre || "Sans titre") + " » (" + (St.espace(p.espace_id) || {}).nom + ")"; }).join(", ") + "." : null,
      duJour.length ? duJour.length + " publication" + (duJour.length > 1 ? "s" : "") + " aujourd'hui, pour " + Array.from(new Set(duJour.map(function (p) { return (St.espace(p.espace_id) || {}).nom; }))).join(", ") + "." : "Aucune publication aujourd'hui.",
      attente.length ? attente.length + " publication" + (attente.length > 1 ? "s attendent" : " attend") + " une réponse des clients." : null,
      courts.length ? "Programmation courte chez " + courts.map(function (e) { return e.nom; }).join(", ") + " : à remplir cette semaine." : null].filter(Boolean).slice(0, 5).join("\n");
  }
  // o.enTete : en haut d'Aujourd'hui (mode simple), sous « Bonjour Lili »
  St.blocBriefDuJour = function (o) {
    o = o || {};
    var b = S.briefsJour.filter(function (x) { return x.jour === St.iso(new Date()); })[0], contenu = b ? b.contenu : St.X.demo ? briefLocal() : "";
    var sources = (b && b.donnees && b.donnees.sources) || null;
    var bouton = el("button", { type: "button", class: "btn-texte bloc-lien", onclick: function () {
      if (St.X.demo) { St.signaler("Démonstration : le résumé est calculé sur place"); return; }
      bouton.disabled = true; bouton.textContent = "Préparation…";
      St.appel("brief-du-jour", {}).then(function () { return St.charger(); }).then(function () { St.dessiner(false); }, function (x) { St.signaler(x.message, true); bouton.disabled = false; bouton.textContent = "Actualiser"; });
    } }, ["Actualiser"]);
    // L'agenda Google n'est lu que si Lili a donné ce droit en reliant sa boîte (même autorisation que Gmail)
    var agenda = sources && sources.gmail && sources.agenda_google === false && St.relierGmail
      ? el("p", { class: "aide brief-agenda" }, ["Votre agenda Google n'est pas encore lu. ", el("button", { type: "button", class: "btn-texte petit", text: "Le relier", onclick: function () { St.relierGmail(); } })]) : null;
    return el("section", { class: "bloc brief-du-jour" + (o.enTete ? " brief-en-tete" : "") }, [
      el("header", {}, [el("h2", { text: o.enTete ? "Votre journée en bref" : "Brief du jour" }), bouton]),
      contenu ? el("div", { class: "brief-texte" }, contenu.split("\n").filter(Boolean).map(function (l) { return el("p", { text: l.replace(/^[-•]\s*/, "") }); }))
        : St.vide("Le résumé de ce matin n'est pas encore prêt. Il arrive chaque jour vers 6 h, ou tout de suite avec « Actualiser »."),
      b ? el("small", { class: "aide", text: "Préparé " + St.ilya(b.cree_le) + (b.par_ia ? " par " + (MARQUE.assistant || "l'assistant") : "") + (sources ? " · lu : " + ["le studio", sources.gmail ? "vos mails" : null, sources.agenda_google ? "votre agenda Google" : null].filter(Boolean).join(", ") : "") }) : null,
      agenda
    ]);
  };
})(window.Studio);

/* WhatsApp de Lili (10/12/2026, demande d'Antonin : « un onglet WhatsApp dans le dashboard de Lili »).
   Page #whatsapp?c=<numéro>&voir=toutes|non-lues|clientes|archivees&q=… (Lili seule, chargée après sa connexion).
   Son numéro WhatsApp Business est relié à l'API officielle de Meta en « coexistence » : elle garde l'application sur
   son téléphone, ce qu'elle y écrit arrive ici aussi, et l'historique des 6 derniers mois est repris une fois.
   Envoi : seulement sur son clic, et seulement dans les 24 h qui suivent le dernier message de la personne (règle de
   WhatsApp ; au-delà, « Écrire depuis WhatsApp » ouvre la conversation sur son téléphone ou WhatsApp Web).
   Pas de groupes (WhatsApp ne les transmet pas). Fonction serveur : supabase/functions/whatsapp. Classes wa-*. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;
  var H24 = 24 * 3600000;
  var M = { fils: {}, cles: {}, urls: {}, brouillons: {}, envoi: {}, canal: null, lusEnvoyes: {} };

  // ---------- Données ----------
  function contacts() { demo(); return (S.waContacts || []).slice(); }
  function liaisonActive() { demo(); var l = (S.waLiaison || [])[0]; return l && l.etat === "relie" ? l : null; }
  St.whatsappNonLus = function () { return contacts().filter(function (c) { return !c.archive; }).reduce(function (n, c) { return n + (c.non_lus || 0); }, 0); };
  function nomDe(c) { return c.alias || c.nom || c.profil || numeroLisible(c.wa_id); }
  function numeroLisible(wa) {
    wa = String(wa || "");
    if (/^33\d{9}$/.test(wa)) return "+33 " + wa.slice(2, 3) + " " + wa.slice(3).replace(/(\d{2})(?=\d)/g, "$1 ");
    return "+" + wa;
  }
  function fenetreOuverte(c) { return !!(c && c.dernier_recu_le && Date.now() - new Date(c.dernier_recu_le).getTime() < H24); }
  function resteFenetre(c) { return c && c.dernier_recu_le ? H24 - (Date.now() - new Date(c.dernier_recu_le).getTime()) : 0; }
  function heure(d) { var x = new Date(d); return St.memeJour(x, new Date()) ? St.fmt(x, { hour: "2-digit", minute: "2-digit" }) : Date.now() - x.getTime() < 6 * 86400000 ? St.fmt(x, { weekday: "short" }) : St.fmt(x, { day: "numeric", month: "short" }); }

  // Messages d'une conversation : lus à la demande, relus quand le contact ou un message bouge
  function cleDe(c) { return (c.dernier_le || "") + "|" + (M.perime && M.perime[c.wa_id] ? M.perime[c.wa_id] : ""); }
  function fil(c) {
    if (St.X.demo) return M.fils[c.wa_id] || [];
    var cle = cleDe(c);
    if (M.cles[c.wa_id] !== cle) {
      M.cles[c.wa_id] = cle;
      St.X.db.from("whatsapp_messages").select("*").eq("wa_id", c.wa_id).order("envoye_le", { ascending: false }).limit(400).then(function (r) {
        if (r.error) { St.signaler("Messages illisibles : " + r.error.message, true); return; }
        M.fils[c.wa_id] = (r.data || []).reverse();
        signerFichiers(M.fils[c.wa_id]).then(redessiner);
      });
    }
    return M.fils[c.wa_id] || null;
  }
  function signerFichiers(liste) {
    var chemins = liste.map(function (m) { return m.media && m.media.chemin; }).filter(function (ch) { return ch && !M.urls[ch]; });
    if (!chemins.length || St.X.demo) return Promise.resolve();
    return St.X.db.storage.from("medias").createSignedUrls(chemins, 3600).then(function (r) {
      (r.data || []).forEach(function (x, i) { if (x.signedUrl) M.urls[chemins[i]] = x.signedUrl; });
    }, function () {});
  }
  // Redessiner sans perdre ce que Lili tape (le brouillon est gardé par conversation)
  function redessiner() {
    if (!St.X.demarre || St.S.route.nom !== "whatsapp") return;
    var a = document.activeElement;
    if (St.enSaisie() && !a.closest(".wa-saisie")) return;
    M.refocus = !!(a && a.classList.contains("wa-zone"));
    St.dessiner(false);
  }
  function ecouter() {
    if (M.canal || St.X.demo || !St.X.db) return;
    M.perime = {};
    M.canal = St.X.db.channel("studio-whatsapp").on("postgres_changes", { event: "*", schema: "public", table: "whatsapp_messages" }, function (ev) {
      var wa = (ev.new && ev.new.wa_id) || (ev.old && ev.old.wa_id); if (!wa) return;
      M.perime[wa] = Date.now();
      clearTimeout(M.attente); M.attente = setTimeout(redessiner, 300);
    }).subscribe();
  }

  // ---------- Gestes ----------
  function envoyer(c, zone, bouton) {
    var texte = zone.value.trim();
    if (!texte) return;
    if (/\[à compléter/i.test(texte)) return St.signaler("Il reste un [à compléter] : remplissez-le avant d'envoyer", true);
    bouton.disabled = true;
    var fin = function () { bouton.disabled = false; };
    if (St.X.demo) {
      (M.fils[c.wa_id] = M.fils[c.wa_id] || []).push({ id: "demo-" + Date.now(), wa_message_id: "demo-" + Date.now(), wa_id: c.wa_id, sens: "envoye", origine: "studio", type: "text", texte: texte, statut: "envoye", envoye_le: new Date().toISOString() });
      Object.assign(c, { dernier_le: new Date().toISOString(), dernier_texte: "Vous : " + texte, non_lus: 0 });
      M.brouillons[c.wa_id] = ""; St.signaler("Message envoyé (démonstration : rien n'est parti)"); fin(); St.dessiner(false); return;
    }
    St.appel("whatsapp", { action: "envoyer", wa_id: c.wa_id, texte: texte }).then(function () {
      M.brouillons[c.wa_id] = ""; zone.value = ""; M.perime[c.wa_id] = Date.now(); St.dessiner(false);
    }, function (e) { St.signaler(e.message, true); }).then(fin);
  }
  function proposer(c, zone, bouton) {
    bouton.disabled = true; bouton.classList.add("tourne");
    var fin = function () { bouton.disabled = false; bouton.classList.remove("tourne"); };
    var mettre = function (t) {
      var avant = zone.value; zone.value = t; M.brouillons[c.wa_id] = t; zone.dispatchEvent(new Event("input")); zone.focus();
      if (avant.trim()) St.signaler("Proposition de l'IA à la place de votre brouillon (Cmd+Z pour revenir)");
    };
    if (St.X.demo) return setTimeout(function () { mettre("Bonjour ! Oui, c'est noté. Je vous envoie les visuels de la semaine demain matin pour que vous puissiez les regarder. [à compléter : heure du rendez-vous]"); fin(); }, 500);
    St.appel("whatsapp", { action: "proposer", wa_id: c.wa_id }).then(function (r) { mettre(r.texte || ""); }, function (e) { St.signaler(e.message, true); }).then(fin);
  }
  function joindre(c) {
    var inp = el("input", { type: "file", accept: "image/jpeg,image/png,video/mp4,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip" });
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      if (f.size > 100 * 1024 * 1024) return St.signaler("Fichier trop lourd pour WhatsApp (100 Mo au plus)", true);
      var legende = el("textarea", { rows: 3, placeholder: "Message avec le fichier (facultatif)" });
      St.fenetre({ titre: "Envoyer « " + f.name + " »", sous: "À " + nomDe(c) + " sur WhatsApp.", corps: [legende], actions: [
        { texte: "Annuler" },
        { texte: "Envoyer", principal: true, action: function (fermer) {
          fermer();
          if (St.X.demo) { (M.fils[c.wa_id] = M.fils[c.wa_id] || []).push({ id: "demo-f" + Date.now(), wa_id: c.wa_id, sens: "envoye", origine: "studio", type: "document", texte: legende.value || null, media: { nom: f.name }, statut: "envoye", envoye_le: new Date().toISOString() }); St.signaler("Fichier envoyé (démonstration : rien n'est parti)"); return St.dessiner(false); }
          var ext = (/\.([a-z0-9]{1,5})$/i.exec(f.name) || [, "bin"])[1].toLowerCase();
          var chemin = "whatsapp/" + c.wa_id + "/envoi-" + St.uuid() + "." + ext;
          St.signaler("Envoi de « " + f.name + " »…");
          St.X.db.storage.from("medias").upload(chemin, f, { contentType: f.type || "application/octet-stream" }).then(function (r) {
            if (r.error) throw new Error(r.error.message);
            return St.appel("whatsapp", { action: "fichier", wa_id: c.wa_id, chemin: chemin, nom: f.name, mime: f.type, legende: legende.value });
          }).then(function () { St.signaler("Fichier envoyé"); M.perime[c.wa_id] = Date.now(); St.dessiner(false); }, function (e) { St.signaler("Pas envoyé : " + e.message, true); });
        } }] });
    };
    inp.click();
  }
  function marquerLu(c) {
    if (!c.non_lus || M.lusEnvoyes[c.wa_id] === c.dernier_le) return;
    M.lusEnvoyes[c.wa_id] = c.dernier_le;
    if (St.X.demo) { c.non_lus = 0; return; }
    St.appel("whatsapp", { action: "lu", wa_id: c.wa_id }).then(function () { c.non_lus = 0; St.dessiner(false); }, function () {});
  }
  function rattacher(c) {
    var choix = el("select", { "aria-label": "Cliente" }, [el("option", { value: "", text: "Aucune cliente" })].concat(St.espacesActifs().map(function (e) {
      return el("option", { value: e.id, text: e.nom, selected: c.espace_id === e.id ? true : null });
    })));
    var alias = el("input", { type: "text", value: c.alias || "", placeholder: c.nom || c.profil || numeroLisible(c.wa_id), maxlength: 80 });
    St.fenetre({ titre: "Ce contact", sous: numeroLisible(c.wa_id) + (c.profil ? " · « " + c.profil + " » dans WhatsApp" : ""), corps: [
      el("label", { class: "champ" }, [el("span", { text: "Nom dans le studio" }), alias]),
      el("label", { class: "champ" }, [el("span", { text: "Cliente" }), choix]),
      el("p", { class: "fenetre-sous", text: "Rattachée à une cliente, la conversation apparaît sous son nom, et l'IA connaît la marque quand elle propose une réponse." })],
      actions: [{ texte: "Annuler" }, { texte: "Enregistrer", principal: true, action: function (fermer) {
        St.maj("whatsapp_contacts", c.wa_id, { alias: alias.value.trim() || null, espace_id: choix.value || null, modifie_le: new Date().toISOString() }).then(function () { fermer(); St.dessiner(false); }, function () {});
      } }] });
  }
  function basculer(c, champ, msg) {
    var v = {}; v[champ] = !c[champ]; v.modifie_le = new Date().toISOString();
    St.maj("whatsapp_contacts", c.wa_id, v).then(function () { St.signaler(msg(v[champ])); St.dessiner(false); }, function () {});
  }
  function chargerFichier(m, bouton) {
    bouton.disabled = true; bouton.textContent = "Chargement…";
    St.appel("whatsapp", { action: "media", id: m.id }).then(function () { M.perime[m.wa_id] = Date.now(); St.dessiner(false); }, function (e) { St.signaler(e.message, true); bouton.disabled = false; bouton.textContent = "Réessayer"; });
  }

  // ---------- Bulles ----------
  var COCHES = { envoye: "Envoyé", distribue: "Distribué", lu: "Lu", echec: "Non distribué" };
  function contenu(m) {
    var md = m.media || {}, url = md.chemin ? M.urls[md.chemin] || (St.X.demo ? md.url : null) : (St.X.demo ? md.url : null);
    var parts = [];
    if (md.lieu) parts.push(el("a", { class: "wa-lieu", href: "https://www.openstreetmap.org/?mlat=" + md.lieu.lat + "&mlon=" + md.lieu.lng + "#map=17/" + md.lieu.lat + "/" + md.lieu.lng, target: "_blank", rel: "noopener" }, [St.icone("lien"), "Voir la position"]));
    else if (m.type === "image" || m.type === "sticker") parts.push(url ? el("a", { class: "conv-photo wa-image" + (m.type === "sticker" ? " autocollant" : ""), href: url, target: "_blank", rel: "noopener" }, [el("img", { src: url, alt: m.type === "sticker" ? "Autocollant" : "Photo", loading: "lazy" })]) : attente(m, m.type === "sticker" ? "Autocollant" : "Photo"));
    else if (m.type === "video") parts.push(url ? el("video", { class: "wa-video", src: url, controls: true, preload: "metadata", playsinline: true }) : attente(m, "Vidéo"));
    else if (m.type === "audio") parts.push(url ? el("audio", { class: "wa-audio", src: url, controls: true, preload: "none" }) : attente(m, md.voix ? "Message vocal" : "Son"));
    else if (m.type === "document" || (m.type === "media" && md.nom)) parts.push(url ? el("a", { class: "conv-doc", href: url, target: "_blank", rel: "noopener", download: md.nom || "" }, [St.icone("brief"), el("span", { text: md.nom || "Document" })]) : attente(m, md.nom || "Document"));
    else if (m.type === "media") parts.push(el("span", { class: "wa-attente", text: "Fichier en cours de reprise…" }));
    if (m.texte) parts.push(el("p", { text: m.texte }));
    return parts;
  }
  function attente(m, nom) {
    var md = m.media || {};
    if (md.trop_gros) return el("span", { class: "wa-attente", text: nom + " trop lourd pour le studio : voir sur le téléphone" });
    if (!md.id) return el("span", { class: "wa-attente", text: nom });
    return el("span", { class: "wa-attente" }, [nom + (md.erreur ? " (pas encore récupéré)" : ""), " ", el("button", { type: "button", class: "btn-texte petit", text: "Charger", onclick: function (ev) { chargerFichier(m, ev.currentTarget); } })]);
  }
  function bulles(c, liste) {
    var reactions = {};
    liste.filter(function (m) { return m.type === "reaction" && m.reponse_a; }).forEach(function (m) { if (m.texte) reactions[m.reponse_a] = m.texte; else delete reactions[m.reponse_a]; });
    var parId = {}; liste.forEach(function (m) { parId[m.wa_message_id] = m; });
    var visibles = liste.filter(function (m) { return m.type !== "reaction"; });
    var out = [], jour = null;
    visibles.forEach(function (m, i) {
      var d = new Date(m.envoye_le), j = St.iso(d);
      if (j !== jour) { jour = j; out.push(el("div", { class: "conv-jour" }, [el("span", { text: St.memeJour(d, new Date()) ? "Aujourd'hui" : St.fmt(d, { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }) })])); }
      var moi = m.sens === "envoye", av = visibles[i - 1], ap = visibles[i + 1];
      var suite = av && av.sens === m.sens && St.iso(new Date(av.envoye_le)) === j, avantSuite = ap && ap.sens === m.sens && St.iso(new Date(ap.envoye_le)) === j;
      var cite = m.reponse_a && parId[m.reponse_a];
      out.push(el("div", { class: "conv-ligne wa-ligne" + (moi ? " moi" : "") + (suite ? " suite" : "") + (avantSuite ? " avant-suite" : "") }, [
        el("div", { class: "conv-bulle" + (m.statut === "echec" ? " wa-echec" : "") }, [
          cite ? el("blockquote", { class: "wa-cite", text: (cite.sens === "envoye" ? "Vous : " : "") + (cite.texte || "[" + cite.type + "]") }) : null
        ].concat(contenu(m)).concat([
          el("time", { datetime: m.envoye_le, title: St.fmt(m.envoye_le, { dateStyle: "full", timeStyle: "short" }) + (m.origine === "telephone" ? " · depuis le téléphone" : m.origine === "studio" ? " · depuis le studio" : "") }, [
            St.fmt(m.envoye_le, { hour: "2-digit", minute: "2-digit" }),
            moi ? el("span", { class: "wa-coche s-" + m.statut, title: COCHES[m.statut] || "", text: m.statut === "lu" || m.statut === "distribue" ? " ✓✓" : m.statut === "echec" ? " !" : " ✓" }) : null]),
          m.statut === "echec" && m.erreur ? el("small", { class: "wa-erreur", text: m.erreur }) : null,
          reactions[m.wa_message_id] ? el("span", { class: "wa-reaction", text: reactions[m.wa_message_id] }) : null]))]));
    });
    return out;
  }

  // ---------- Colonnes ----------
  function ligneContact(c, actif, adr) {
    var e = c.espace_id ? St.espace(c.espace_id) : null;
    return el("a", { class: "wa-contact" + (actif ? " actif" : "") + (c.non_lus ? " non-lu" : ""), href: adr({ c: c.wa_id }), "aria-current": actif ? "true" : null }, [
      e ? St.logoEspace(e, "petit") : el("span", { class: "avatar wa-avatar", text: St.initiales(nomDe(c)) }),
      el("span", { class: "wa-contact-texte" }, [
        el("span", { class: "wa-contact-haut" }, [el("b", { text: nomDe(c) }), c.epingle ? St.icone("etoile", "wa-epingle") : null, el("time", { text: c.dernier_le ? heure(c.dernier_le) : "" })]),
        el("span", { class: "wa-contact-bas" }, [e ? el("i", { class: "wa-puce", style: { "--c": e.couleur || "#1E1A17" }, text: e.nom }) : null, el("span", { class: "wa-extrait", text: c.dernier_texte || "" }),
          c.non_lus ? el("span", { class: "wa-badge", text: String(c.non_lus) }) : null])])]);
  }
  function conversation(c, adr, l) {
    var e = c.espace_id ? St.espace(c.espace_id) : null, liste = fil(c), ouverte = fenetreOuverte(c);
    marquerLu(c);
    var zone = el("textarea", { rows: 1, placeholder: ouverte ? "Écrire un message" : "", "aria-label": "Message", class: "wa-zone",
      oninput: function () { M.brouillons[c.wa_id] = zone.value; zone.style.height = "auto"; zone.style.height = Math.min(180, zone.scrollHeight) + "px"; },
      onkeydown: function (ev) { if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); envoyer(c, zone, bouton); } } });
    zone.value = M.brouillons[c.wa_id] || "";
    var bouton = el("button", { type: "button", class: "conv-envoyer", title: "Envoyer (Cmd+Entrée)", onclick: function () { envoyer(c, zone, bouton); } }, [St.icone("envoyer"), el("span", { text: "Envoyer" })]);
    var reste = resteFenetre(c);
    var saisie = ouverte && l ? el("div", { class: "wa-saisie" }, [
      reste < 3 * 3600000 ? el("p", { class: "wa-avertir" }, [St.icone("horloge"), "Plus que " + Math.max(1, Math.round(reste / 3600000)) + " h pour lui répondre depuis le studio (règle de WhatsApp). Ensuite : depuis votre téléphone."]) : null,
      el("div", { class: "conv-saisie" }, [
        el("button", { type: "button", class: "btn-icone", title: "Joindre une photo, une vidéo ou un document", "aria-label": "Joindre un fichier", onclick: function () { joindre(c); } }, [St.icone("trombone")]),
        zone,
        el("button", { type: "button", class: "btn-texte petit mx-actualiser", title: "Proposer une réponse avec l'IA (rien ne part sans votre clic)", onclick: function (ev) { proposer(c, zone, ev.currentTarget); } }, [St.icone("etincelle"), el("span", { text: "Proposer" })]),
        bouton])])
      : el("div", { class: "wa-ferme" }, [
        el("p", { text: !l ? "WhatsApp n'est pas relié au studio : vous pouvez lire, pas envoyer." : c.dernier_recu_le ? "Son dernier message date de plus de 24 h : WhatsApp ne laisse écrire depuis le studio qu'avec un modèle payant. Écrivez-lui depuis votre téléphone, c'est gratuit." : "Cette personne ne vous a pas encore écrit : la première écriture se fait depuis votre téléphone." }),
        el("a", { class: "btn-plein petit", href: "https://wa.me/" + c.wa_id + (zone.value.trim() ? "?text=" + encodeURIComponent(zone.value.trim()) : ""), target: "_blank", rel: "noopener" }, [St.icone("whatsapp"), "Écrire depuis WhatsApp"])]);
    var fils = el("div", { class: "conv-fil wa-fil" }, liste === null ? [el("p", { class: "conv-vide", text: "Chargement des messages…" })]
      : liste.length ? bulles(c, liste) : [el("div", { class: "conv-vide" }, [St.icone("whatsapp"), el("p", { text: "Aucun message pour l'instant." })])]);
    requestAnimationFrame(function () {
      fils.scrollTop = fils.scrollHeight;
      if (M.refocus) { M.refocus = false; zone.focus(); zone.setSelectionRange(zone.value.length, zone.value.length); }
    });
    return el("section", { class: "wa-conv", style: { "--cf": e ? St.foncee(e.couleur || "#1E1A17") : "#1F7A5A" } }, [
      el("header", { class: "conv-tete wa-tete" }, [
        el("a", { class: "btn-icone wa-retour", href: adr({ c: "" }), "aria-label": "Toutes les conversations" }, [St.icone("retour")]),
        e ? St.logoEspace(e, "petit") : el("span", { class: "avatar wa-avatar", text: St.initiales(nomDe(c)) }),
        el("button", { type: "button", class: "wa-qui", title: "Nom et cliente", onclick: function () { rattacher(c); } }, [el("b", { text: nomDe(c) }),
          el("small", { text: [numeroLisible(c.wa_id), e ? e.nom : "Rattacher à une cliente"].join(" · ") })]),
        el("div", { class: "wa-tete-actions" }, [
          el("button", { type: "button", class: "btn-texte petit", text: c.epingle ? "Détacher" : "Épingler", onclick: function () { basculer(c, "epingle", function (v) { return v ? "Conversation épinglée en haut" : "Conversation détachée"; }); } }),
          el("button", { type: "button", class: "btn-texte petit", text: c.archive ? "Désarchiver" : "Archiver", onclick: function () { basculer(c, "archive", function (v) { return v ? "Conversation archivée (elle revient au prochain message)" : "Conversation désarchivée"; }); } }),
          el("a", { class: "btn-texte petit", href: "https://wa.me/" + c.wa_id, target: "_blank", rel: "noopener", title: "Ouvrir la conversation dans WhatsApp" }, [St.icone("externe"), "WhatsApp"])])]),
      fils, saisie]);
  }

  // ---------- Liaison (premier passage) ----------
  function liaisonPage() {
    var ap = (S.metaApplication || [])[0] || {}, l = (S.waLiaison || [])[0];
    var config = el("input", { type: "text", inputmode: "numeric", value: ap.config_whatsapp || "", placeholder: "Identifiant de configuration (chiffres)", "aria-label": "Identifiant de configuration WhatsApp" });
    var garder = el("button", { type: "button", class: "btn-texte petit", text: "Enregistrer", onclick: function () {
      garder.disabled = true;
      St.appel("whatsapp", { action: "config", config_id: config.value.trim() }).then(function () { ap.config_whatsapp = config.value.trim(); St.signaler("Configuration enregistrée"); St.dessiner(false); }, function (e) { St.signaler(e.message, true); }).then(function () { garder.disabled = false; });
    } });
    var pretMeta = !!ap.app_id, pretConfig = !!ap.config_whatsapp;
    var etape = function (fait, titre, texte, plus) { return el("li", { class: fait ? "fait" : "" }, [el("b", { text: titre }), el("p", { text: texte })].concat(plus || [])); };
    return el("div", { class: "wa-relier" }, [
      St.entete(null, "WhatsApp", "Vos conversations WhatsApp dans le studio, à côté de vos mails. Vous gardez l'application sur votre téléphone, avec le même numéro."),
      l && l.etat === "coupe" ? el("p", { class: "rep-avertir", text: l.derniere_erreur || "WhatsApp a été délié du studio. Reliez-le à nouveau ci-dessous." }) : null,
      el("ol", { class: "etapes-liaison wa-etapes" }, [
        etape(false, "WhatsApp Business sur votre téléphone", "Le studio se relie à l'application WhatsApp Business (verte avec un B), version à jour, utilisée depuis au moins 7 jours. Si vous êtes encore sur WhatsApp classique : installez WhatsApp Business, il reprend vos conversations."),
        etape(pretMeta, "Application Meta du studio", pretMeta ? "Déjà reliée (Réglages › Réseaux sociaux)." : "Collez d'abord les identifiants de l'application Meta dans Réglages › Réseaux sociaux.", pretMeta ? [] : [el("a", { class: "btn-texte petit", href: "#reglages?onglet=reseaux", text: "Ouvrir les réglages" })]),
        etape(pretConfig, "Configuration « WhatsApp »", "Dans l'application Meta : ajouter le produit WhatsApp, puis Facebook Login for Business › Configurations › Créer, variante « WhatsApp Embedded Signup ». Collez ici l'identifiant obtenu.", [el("div", { class: "wa-config" }, [config, garder])]),
        etape(false, "Relier votre numéro", "Une fenêtre de Meta s'ouvre : choisissez « Connecter votre application WhatsApp Business », entrez votre numéro, puis scannez le QR code avec WhatsApp Business (Paramètres › Appareils connectés). Acceptez de partager l'historique : vos 6 derniers mois de conversations arrivent ici.", [
          el("a", { class: "btn-plein" + (pretMeta && pretConfig ? "" : " desactive"), href: pretMeta && pretConfig ? "whatsapp-relier.html" : null, "aria-disabled": pretMeta && pretConfig ? null : "true" }, [St.icone("whatsapp"), "Relier mon WhatsApp"])])]),
      el("div", { class: "carte wa-regles" }, [el("h3", { text: "Bon à savoir" }), el("ul", {}, [
        el("li", { text: "Rien ne part sans votre clic. L'IA peut proposer une réponse, vous la relisez." }),
        el("li", { text: "Depuis le studio, vous répondez dans les 24 h qui suivent le dernier message de la personne : gratuit jusqu'à 1 000 messages par mois, quelques centimes au-delà. Après 24 h, on écrit depuis le téléphone (gratuit)." }),
        el("li", { text: "Les groupes, les messages éphémères et « vue unique » ne passent pas par le studio : ils restent sur le téléphone." }),
        el("li", { text: "Ouvrez WhatsApp Business sur votre téléphone au moins une fois tous les 13 jours, sinon la liaison s'arrête." }),
        el("li", { text: "Pour que les envois continuent au-delà des messages offerts, Meta demande une carte bancaire dans WhatsApp Manager (business.facebook.com/wa/manage)." })])])]);
  }
  function menuNumero(l) {
    var b = el("button", { type: "button", class: "btn-icone", "aria-label": "Réglages WhatsApp", title: "Réglages WhatsApp" }, [St.icone("reglages")]);
    b.onclick = function () {
      var h = l.historique || {};
      St.fenetre({ titre: "WhatsApp " + (l.numero || ""), sous: (l.nom ? l.nom + " · " : "") + "relié le " + St.fmt(l.relie_le, { day: "numeric", month: "long", year: "numeric" }), fermerDehors: true, corps: [
        el("p", { text: h.refuse ? "Le partage de l'historique a été refusé dans le téléphone : seules les nouvelles conversations arrivent." : h.progres != null ? "Reprise de l'historique : " + h.progres + " %." : "Reprise de l'historique : en attente de WhatsApp." }),
        l.derniere_erreur ? el("p", { class: "rep-erreur", text: l.derniere_erreur }) : null,
        el("p", { class: "fenetre-sous", text: "Pour arrêter complètement : dans WhatsApp Business sur le téléphone, Paramètres › Compte › Plateforme Business › Déconnecter." })],
        actions: [
          { texte: "Délier du studio", danger: true, action: function (fermer) {
            if (!confirm("Le studio ne recevra plus vos messages WhatsApp et ne pourra plus en envoyer. Les conversations déjà là restent. Continuer ?")) return;
            St.appel("whatsapp", { action: "delier" }).then(function () { fermer(); St.signaler("WhatsApp délié du studio"); return St.charger(["whatsapp_liaison"]); }).then(function () { St.dessiner(false); }, function (e) { St.signaler(e.message, true); });
          } },
          { texte: "Reprendre l'historique", action: function (fermer) {
            St.appel("whatsapp", { action: "synchro" }).then(function () { fermer(); St.signaler("Reprise demandée à WhatsApp"); }, function (e) { St.signaler(e.message + " (possible seulement dans les 24 h après la liaison)", true); });
          } },
          { texte: "Fermer", principal: true, action: function (fermer) { fermer(); } }] });
    };
    return b;
  }

  // ---------- Page ----------
  V.whatsapp = function (r) {
    var q = r.query || {}, voir = q.voir || "toutes", recherche = (q.q || "").trim(), l = liaisonActive();
    var tous = contacts();
    if (!l && !tous.length) return liaisonPage();
    ecouter();
    var adr = function (o) { var p = Object.assign({ c: q.c || "", voir: voir, q: recherche }, o), s = new URLSearchParams(); Object.keys(p).forEach(function (k) { if (p[k] && !(k === "voir" && p[k] === "toutes")) s.set(k, p[k]); }); var t = s.toString(); return "#whatsapp" + (t ? "?" + t : ""); };
    var sansAccent = function (t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
    var mots = sansAccent(recherche).split(/\s+/).filter(Boolean);
    var filtres = {
      toutes: function (c) { return !c.archive; }, "non-lues": function (c) { return !c.archive && c.non_lus > 0; },
      clientes: function (c) { return !c.archive && c.espace_id; }, archivees: function (c) { return c.archive; } };
    var liste = tous.filter(filtres[voir] || filtres.toutes).filter(function (c) {
      if (!mots.length) return true;
      var e = c.espace_id ? St.espace(c.espace_id) : null, t = sansAccent([nomDe(c), c.nom, c.profil, c.wa_id, e && e.nom, c.dernier_texte].join(" "));
      return mots.every(function (m) { return t.indexOf(m) >= 0; });
    }).sort(function (a, b) { return (b.epingle ? 1 : 0) - (a.epingle ? 1 : 0) || String(b.dernier_le || "").localeCompare(String(a.dernier_le || "")); });
    var choisi = q.c ? tous.filter(function (c) { return c.wa_id === q.c; })[0] : null;
    var champ = el("input", { type: "search", class: "wa-recherche", placeholder: "Rechercher un nom, un numéro, une cliente", value: recherche, "aria-label": "Rechercher",
      oninput: function () { clearTimeout(M.tape); M.tape = setTimeout(function () { history.replaceState(null, "", adr({ q: champ.value.trim() })); (St.S.route.query = St.S.route.query || {}).q = champ.value.trim(); St.dessiner(false); var z = document.querySelector(".wa-recherche"); if (z) { z.focus(); z.setSelectionRange(z.value.length, z.value.length); } }, 250); } });
    var puce = function (t, k, n) { return el("a", { class: "puce" + (voir === k ? " active" : ""), href: adr({ voir: k }) }, [t, n ? el("span", { text: String(n) }) : null]); };
    var colonne = el("aside", { class: "wa-liste" }, [
      el("div", { class: "wa-liste-tete" }, [el("h1", { class: "titre-page", text: "WhatsApp" }), l ? el("small", { text: l.numero || "" }) : el("a", { class: "btn-texte petit", href: "#whatsapp?relier=1", text: "Relier" }), l ? menuNumero(l) : null]),
      champ,
      el("div", { class: "puces-filtre wa-puces" }, [puce("Toutes", "toutes"), puce("Non lues", "non-lues", tous.filter(filtres["non-lues"]).length), puce("Clientes", "clientes"), puce("Archivées", "archivees")]),
      el("nav", { class: "wa-contacts", "aria-label": "Conversations" }, liste.length ? liste.slice(0, 300).map(function (c) { return ligneContact(c, choisi && choisi.wa_id === c.wa_id, adr); })
        : [el("p", { class: "wa-rien", text: mots.length ? "Aucune conversation ne correspond." : voir === "toutes" ? "Les conversations arrivent ici dès qu'un message est reçu ou envoyé." : "Rien ici." })])]);
    if (q.relier) return liaisonPage();
    return el("div", { class: "vue-wa" + (choisi ? " wa-ouverte" : "") }, [colonne,
      choisi ? conversation(choisi, adr, l) : el("section", { class: "wa-conv wa-accueil" }, [el("div", { class: "conv-vide" }, [St.icone("whatsapp"),
        el("p", { text: "Choisissez une conversation." }), el("small", { text: "Ce que vous écrivez depuis votre téléphone apparaît aussi ici. Rien ne part du studio sans votre clic." })])])]);
  };

  // ======================================================================
  // Démonstration : conversations fictives (marques de démonstration)
  // ======================================================================
  function demo() {
    if (!St.X.demo || S.waContacts) return;
    var t = function (h) { return new Date(Date.now() - h * 3600000).toISOString(); };
    var E = {}; S.espaces.forEach(function (e) { E[e.slug] = e.id; });
    S.waLiaison = [{ id: true, numero: "+33 6 00 00 00 00", nom: "Studio (démonstration)", etat: "relie", historique: { progres: 100 }, relie_le: t(24 * 12) }];
    var C = [
      { wa_id: "33600000011", nom: "Camille (Maison Ondine)", espace_id: E["maison-ondine"] || null, non_lus: 2, msgs: [
        ["r", 26, "Bonjour Lili ! Les photos des tulipes sont superbes."], ["e", 25.5, "Merci Camille ! Je les programme pour jeudi midi, ça vous va ?", "lu"],
        ["r", 1.4, "Parfait pour jeudi. Par contre on a une livraison de roses samedi, tu pourrais faire une story ?"], ["r", 1.3, "Je t'envoie une photo du stock demain matin"]] },
      { wa_id: "33600000012", nom: "Julien (Café Lumière)", espace_id: E["cafe-lumiere"] || null, non_lus: 0, msgs: [
        ["r", 5, "Hello, le brunch de dimanche est complet, on peut l'annoncer ?"], ["e", 4.5, "Bonne nouvelle ! Je prépare une story « Complet » pour ce soir.", "lu", "telephone"]] },
      { wa_id: "33600000013", nom: "Inès (Studio Écrin)", espace_id: E["studio-ecrin"] || null, non_lus: 0, msgs: [
        ["r", 50, "Coucou ! Tu as reçu les photos du nouveau salon ?"], ["e", 49, "Oui, elles sont dans la médiathèque. Je fais la sélection ce soir.", "lu"]] },
      { wa_id: "33600000014", profil: "Paul Martin", non_lus: 1, msgs: [["r", 0.6, "Bonjour, je vous contacte de la part de Camille pour la gestion de nos réseaux. Vous auriez un moment cette semaine ?"]] }
    ];
    var img = S.medias.filter(function (x) { return x.type === "image"; })[0];
    S.waContacts = C.map(function (c) {
      var msgs = c.msgs.map(function (m, i) { return { id: c.wa_id + "-" + i, wa_message_id: c.wa_id + "-" + i, wa_id: c.wa_id, sens: m[0] === "r" ? "recu" : "envoye", origine: m[0] === "r" ? "contact" : (m[4] || "studio"), type: "text", texte: m[2], statut: m[3] || "recu", envoye_le: t(m[1]) }; });
      if (c.wa_id === "33600000011" && img) msgs.splice(1, 0, { id: "img-demo", wa_message_id: "img-demo", wa_id: c.wa_id, sens: "recu", origine: "contact", type: "image", media: { url: St.urlMedia(img, true) }, texte: null, statut: "recu", envoye_le: t(25.9) });
      if (c.wa_id === "33600000011") msgs.push({ id: "rea-demo", wa_message_id: "rea-demo", wa_id: c.wa_id, sens: "recu", origine: "contact", type: "reaction", texte: "♥", reponse_a: c.wa_id + "-1", envoye_le: t(25) });
      M.fils[c.wa_id] = msgs;
      var der = msgs.filter(function (m) { return m.type !== "reaction"; }).slice(-1)[0], recu = msgs.filter(function (m) { return m.sens === "recu" && m.type !== "reaction"; }).slice(-1)[0];
      return { wa_id: c.wa_id, nom: c.nom || null, profil: c.profil || null, alias: null, espace_id: c.espace_id || null, non_lus: c.non_lus, archive: false, epingle: false,
        dernier_le: der.envoye_le, dernier_recu_le: recu ? recu.envoye_le : null, dernier_texte: (der.sens === "envoye" ? "Vous : " : "") + (der.texte || "Photo") };
    });
  }
})(window.Studio);

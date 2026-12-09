/* Envoi groupé en validation et relances (04/12/2026, « tout automatiser et prévoir les posts à l'avance ») :
   - St.envoiGroupe(espace?) : toutes les publications prêtes d'une cliente (ou de toutes) sur 7, 14 ou 30 jours,
     cochées d'office, envoyées « à valider » d'un seul clic. La base fige une version par publication et la fonction
     notifier regroupe le tout dans un seul e-mail par cliente, depuis la boîte de Lili.
   - St.relancer(espace) : un message prérempli, modifiable, dans la conversation de la cliente (rubrique Messages),
     qui liste ce qui attend sa validation. Il part seulement sur le clic de Lili.
   - St.pretesAEnvoyer(espaceId, jours), St.aRelancer() : pour les priorités d'Aujourd'hui.
   Rien de nouveau côté base : mêmes droits que « Envoyer au client » et que l'envoi d'un message. Lili seule. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S;
  var ATTENTE_RELANCE = 3;   // jours sans réponse avant de proposer une relance

  function prete(p) { return !!((St.mediasDe(p.id) || []).length || String(p.legende || "").trim()); }
  function aVenir(p, jours) {
    if (!p.date_prevue) return false;
    var d = new Date(p.date_prevue), debut = St.debutJour(new Date());
    return d >= debut && d < St.ajouterJours(debut, jours + 1);
  }
  // Clientes sans validation (05/12/2026, Camp Rouzier - Maréchal) ; depuis le 09/12/2026 (demande d'Antonin : « pour
  // chaque client pas besoin de validation, Lili sera autonome »), c'est la règle pour TOUTES les clientes, nouvelles
  // comprises : Lili passe elle-même ses publications en « validée » ; ni envoi à valider, ni relance. Commentaires et
  // messages avec les clientes restent. Exception possible par la case de la fiche : liste reglages « validation ».avec.
  function reglage() { return ((S.reglages || []).filter(function (r) { return r.cle === "validation"; })[0] || {}).valeur || {}; }
  St.sansValidation = function (espaceId) { return (reglage().avec || []).indexOf(espaceId) < 0; };
  St.reglerValidation = function (espaceId, sans) {
    if (St.sansValidation(espaceId) === !!sans) return Promise.resolve();
    var l = (reglage().avec || []).filter(function (x) { return x !== espaceId; }); if (!sans) l.push(espaceId);
    var r = (S.reglages || []).filter(function (x) { return x.cle === "validation"; })[0], v = Object.assign({}, r && r.valeur, { avec: l });
    if (St.X.demo) { if (r) r.valeur = v; else S.reglages.push({ cle: "validation", valeur: v }); return Promise.resolve(); }
    return St.enregistrer("reglages", { cle: "validation", valeur: v, modifie_le: new Date().toISOString() });
  };
  St.validationQuelquePart = function () { return (reglage().avec || []).length > 0; };
  function candidates(espaceId, jours) {
    return S.publications.filter(function (p) {
      var e = St.espace(p.espace_id);
      return !p.corbeille_le && e && e.statut !== "archive" && !St.sansValidation(e.id) && (!espaceId || p.espace_id === espaceId)
        && ["en-creation", "modifs-demandees"].indexOf(p.statut) >= 0 && aVenir(p, jours);
    }).sort(function (a, b) { return String(a.date_prevue).localeCompare(String(b.date_prevue)); });
  }
  // Les clientes qui ont au moins un membre « client » : sinon personne ne recevrait rien
  function aDesClients(espaceId) { return (S.membres || []).some(function (m) { return m.espace_id === espaceId && m.role === "client"; }); }

  St.pretesAEnvoyer = function (espaceId, jours) { return candidates(espaceId, jours || 7).filter(prete); };

  St.aRelancer = function () {
    var limite = Date.now() - ATTENTE_RELANCE * 86400000, parEspace = {};
    S.publications.forEach(function (p) {
      var e = St.espace(p.espace_id);
      if (p.corbeille_le || !e || e.statut === "archive" || St.sansValidation(e.id) || p.statut !== "a-valider" || !p.envoye_le || new Date(p.envoye_le) > limite) return;
      (parEspace[p.espace_id] = parEspace[p.espace_id] || []).push(p);
    });
    return Object.keys(parEspace).map(function (id) { return { espace: St.espace(id), pubs: parEspace[id] }; }).filter(function (x) {
      // Déjà relancée (ou un message de Lili) depuis moins de 3 jours : on n'insiste pas
      return !S.messages.some(function (m) { var a = St.personne(m.auteur_id); return m.espace_id === x.espace.id && a && a.role === "proprietaire" && new Date(m.cree_le) > limite; });
    });
  };

  function ligne(p, coche, onchange) {
    var ms = St.mediasDe(p.id) || [], ok = prete(p);
    var box = el("input", { type: "checkbox", checked: ok && coche, disabled: !ok, onchange: onchange });
    box._pub = p;
    return el("li", { class: "eg-ligne" + (ok ? "" : " pas-prete") }, [
      el("label", { class: "eg-case" }, [box,
        el("span", { class: "eg-vignette" }, [ms[0] ? St.image(ms[0]) : el("i", { text: (St.FORMATS[p.format] || "") })]),
        el("span", { class: "eg-texte" }, [el("b", { text: p.titre || "Sans titre" }),
          el("small", { text: St.fmt(p.date_prevue, { weekday: "short", day: "numeric", month: "short" }) + " à " + St.hm(p.date_prevue) + " · " + (St.FORMATS[p.format] || p.format)
            + (ok ? (p.statut === "modifs-demandees" ? " · modifications faites" : "") : " · ni visuel ni légende") })])]),
      el("a", { class: "eg-ouvrir", href: "#p/" + p.id, title: "Ouvrir la publication", "aria-label": "Ouvrir la publication" }, [St.icone("oeil")])]);
  }

  St.envoiGroupe = function (espace, jours) {
    jours = jours || 7;
    var zone = el("div", { class: "eg" }), bouton, f;
    var cases = function () { return Array.prototype.slice.call(zone.querySelectorAll("input[type=checkbox]")); };
    var majBouton = function () {
      var n = cases().filter(function (c) { return c.checked; }).length;
      if (bouton) { bouton.textContent = n ? "Envoyer " + n + " publication" + (n > 1 ? "s" : "") : "Rien à envoyer"; bouton.disabled = !n; }
    };
    var dessiner = function () {
      zone.textContent = "";
      zone.appendChild(el("div", { class: "puces-filtre" }, [[7, "7 jours"], [14, "14 jours"], [30, "30 jours"]].map(function (v) {
        return el("button", { type: "button", class: "puce" + (v[0] === jours ? " active" : ""), text: v[1], onclick: function () { jours = v[0]; dessiner(); } });
      })));
      var ps = candidates(espace && espace.id, jours), groupes = {};
      ps.forEach(function (p) { (groupes[p.espace_id] = groupes[p.espace_id] || []).push(p); });
      var ids = Object.keys(groupes);
      if (!ids.length) zone.appendChild(el("p", { class: "eg-vide", text: "Rien en création dans les " + jours + " prochains jours." + (jours < 30 ? " Essayez une période plus longue." : "") }));
      ids.forEach(function (id) {
        var e = St.espace(id), sans = !aDesClients(id);
        zone.appendChild(el("section", { class: "eg-groupe", style: { "--c": e.couleur } }, [
          espace ? null : el("h3", {}, [St.logoEspace(e, "petit"), el("span", { text: e.nom })]),
          sans ? el("p", { class: "eg-alerte", text: "Personne n'est encore invité dans cet espace : invitez la cliente (rubrique Équipe) pour qu'elle reçoive l'e-mail." }) : null,
          el("ul", { class: "eg-liste" }, groupes[id].map(function (p) { return ligne(p, true, majBouton); }))]));
      });
      majBouton();
    };
    f = St.fenetre({ classe: "envoi-groupe", titre: espace ? "Envoyer à " + espace.nom + " pour validation" : "Envoyer pour validation",
      sous: "Les publications cochées partent « à valider ». La cliente reçoit un seul e-mail qui les regroupe, depuis votre boîte, une dizaine de minutes après.",
      corps: [zone],
      actions: [{ texte: "Annuler" }, { texte: "Envoyer", principal: true, action: function (fermer) {
        var choisies = cases().filter(function (c) { return c.checked; }).map(function (c) { return c._pub; });
        if (!choisies.length) return;
        bouton.disabled = true; bouton.textContent = "Envoi…";
        var ok = 0, chaine = Promise.resolve();
        choisies.forEach(function (p) { chaine = chaine.then(function () { return St.maj("publications", p.id, { statut: "a-valider" }).then(function () { ok++; }, function () {}); }); });
        chaine.then(function () {
          fermer();
          St.signaler(ok === choisies.length ? ok + " publication" + (ok > 1 ? "s envoyées" : " envoyée") + " pour validation"
            : ok + " sur " + choisies.length + " envoyées : les autres n'ont pas pu partir", ok !== choisies.length);
          St.dessiner(false);
        });
      } }] });
    bouton = f.querySelector(".fenetre-actions .btn-plein");
    dessiner();
    return f;
  };

  St.relancer = function (espace) {
    var x = St.aRelancer().filter(function (r) { return r.espace.id === espace.id; })[0];
    var pubs = x ? x.pubs : S.publications.filter(function (p) { return p.espace_id === espace.id && p.statut === "a-valider" && !p.corbeille_le; });
    pubs = pubs.slice().sort(function (a, b) { return String(a.date_prevue || "9").localeCompare(String(b.date_prevue || "9")); });
    var adresse = location.origin + location.pathname.replace(/index\.html$/, "") + "#valider";
    var texte = "Bonjour, petit rappel : " + (pubs.length > 1 ? pubs.length + " publications attendent" : "une publication attend") + " votre validation.\n"
      + pubs.map(function (p) { return "- " + (p.titre || "Sans titre") + (p.date_prevue ? " (prévue le " + St.fmt(p.date_prevue, { weekday: "long", day: "numeric", month: "long" }) + ")" : ""); }).join("\n")
      + "\nVous pouvez " + (pubs.length > 1 ? "les" : "la") + " valider ou me demander une modification ici : " + adresse + "\nMerci !";
    var champ = el("textarea", { rows: Math.min(12, pubs.length + 5), class: "eg-message", "aria-label": "Message de relance" });
    champ.value = texte;
    var f = St.fenetre({ classe: "envoi-groupe", titre: "Relancer " + espace.nom,
      sous: "Ce message part dans la conversation de la cliente (rubrique Messages) et elle le reçoit par e-mail. Modifiez-le comme vous voulez.",
      corps: [champ],
      actions: [{ texte: "Annuler" }, { texte: "Envoyer la relance", principal: true, action: function (fermer) {
        var t = champ.value.trim(); if (!t) return;
        St.creer("messages", { espace_id: espace.id, auteur_id: S.moi.id, contenu: t, pieces: [] }).then(function () { fermer(); St.signaler("Relance envoyée à " + espace.nom); St.dessiner(false); });
      } }] });
    setTimeout(function () { champ.setSelectionRange(0, 0); champ.scrollTop = 0; }, 60);   // le message se lit depuis le début
    return f;
  };
})(window.Studio);

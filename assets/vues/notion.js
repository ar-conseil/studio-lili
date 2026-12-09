/* Réglages › Notion (09/12/2026, demande d'Antonin : « Lili utilise encore Notion, lie son Notion », « avec une option
   dans les réglages pour l'arrêter »). Ce que Lili écrit dans Notion arrive dans le studio ; second interrupteur
   (notion_liaison.vers_notion, éteint par défaut) : ce qu'elle change dans le studio repart dans Notion, le studio
   gagnant en cas de conflit. La clé d'intégration part au serveur (fonction « notion ») et n'en revient jamais.
   Interrupteur : notion_liaison.actif (toutes les 15 minutes). « Voir ce qui changerait » : aperçu sans rien écrire.
   Photos et vidéos sans doublon (empreinte du contenu, voir la fonction). Lili rattache chaque base à sa cliente. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S;
  var GENRES = { calendrier: "Calendrier éditorial", factures: "Factures", clients: "Clients (facturation)", taches: "Tâches (Deadlines)", absences: "Absences", autre: "Non reprise" };
  var RESEAUX = [["", "Réseau habituel de la cliente"], ["instagram", "Instagram"], ["facebook", "Facebook"], ["linkedin", "LinkedIn"]];
  var apercu = null;   // dernier aperçu demandé (gardé jusqu'au rechargement de la page)

  function liaison() { return (S.notionLiaison || [])[0] || null; }
  function recharger() { return St.charger(["notion_liaison", "notion_bases"]).then(function () { St.dessiner(false); }); }
  function carte(ic, titre, phrase, corps) {
    return el("section", { class: "bloc carte-reglage" }, [el("header", { class: "carte-reglage-tete" }, [el("span", { class: "pastille-ic" }, [St.icone(ic)]),
      el("div", {}, [el("h2", { text: titre }), phrase ? el("p", { class: "phrase", text: phrase }) : null])]), el("div", { class: "carte-reglage-corps" }, corps || [])]);
  }
  function resumeChiffres(compte) {
    var l = Object.keys(compte || {}).filter(function (k) { return compte[k] && ["bases", "inacheve", "lignes"].indexOf(k) < 0; });
    return l.length ? l.map(function (k) { return compte[k] + " " + k; }).join(" · ") : "rien de nouveau";
  }
  function tableChangements(lignes) {
    if (!lignes || !lignes.length) return el("p", { class: "aide", text: "Aucun changement : le studio est à jour." });
    return el("div", { class: "notion-changements" }, [el("table", { class: "table-simple" }, [
      el("thead", {}, [el("tr", {}, ["Quoi", "Cliente", "Élément", "Détail"].map(function (t) { return el("th", { text: t }); }))]),
      el("tbody", {}, lignes.map(function (c) { return el("tr", {}, [el("td", { text: c.quoi }), el("td", { text: c.client || "" }), el("td", { text: c.titre || "" }), el("td", { text: c.detail || "" })]); }))])]);
  }

  St.ongletNotion = function () {
    var li = liaison(), relie = !!(li && li.espace_notion && (li.derniere_synchro || li.modifie_le));
    var blocs = [];
    var champ = el("input", { type: "password", autocomplete: "off", placeholder: relie ? "Clé déjà enregistrée (coller une nouvelle clé pour la changer)" : "Clé de l'intégration (commence par ntn_)", "aria-label": "Clé Notion" });
    var relier = function () {
      if (St.X.demo) return St.signaler("Démonstration : la liaison se fait sur le vrai studio", true);
      St.signaler("Vérification auprès de Notion…");
      St.appel("notion", { action: "relier", cle: champ.value.trim() }).then(function (r) { St.signaler("Notion relié (" + r.espace + ") : " + r.bases + " bases trouvées"); return recharger(); }, function (e) { St.signaler(e.message, true); });
    };
    var b = function (t) { return el("b", { text: t }); };
    blocs.push(carte("lien", relie ? "Notion relié" : "Relier votre Notion",
      relie ? "Espace « " + li.espace_notion + " ». Ce que vous écrivez dans Notion arrive dans le studio ; le studio n'écrit jamais dans Notion."
        : "Tant que vous travaillez dans Notion, le studio peut reprendre tout seul vos calendriers, légendes, visuels, tâches et factures. Une seule fois, sur ordinateur (5 minutes) :", [
      relie ? null : el("ol", { class: "etapes-liaison" }, [
        el("li", {}, [el("span", {}, ["Ouvrez ", el("a", { href: "https://www.notion.so/profile/integrations", target: "_blank", rel: "noopener", text: "notion.so/profile/integrations" }), " avec votre compte Notion, puis « Nouvelle intégration »."])]),
        el("li", {}, [el("span", {}, ["Nom : ", b("Studio Lili"), ", espace de travail : le vôtre, type ", b("Interne"), ". Enregistrez."])]),
        el("li", {}, [el("span", {}, ["Onglet « Capacités » : laissez seulement ", b("Lire le contenu"), " (décochez « Mettre à jour » et « Insérer »). Enregistrez."])]),
        el("li", {}, [el("span", {}, ["Onglet « Accès » : ajoutez la page ", b("Mon espace CM"), " (toutes les pages dessous sont comprises)."])]),
        el("li", {}, [el("span", {}, ["Onglet « Configuration » : copiez la ", b("clé secrète d'intégration interne"), " (« Afficher »), collez-la ci-dessous, puis « Relier »."])])]),
      el("div", { class: "pile-serree" }, [champ]),
      el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [
        el("button", { type: "button", class: relie ? "btn-texte" : "btn-plein", onclick: relier }, [St.icone("lien"), relie ? "Changer la clé" : "Relier"]),
        relie ? el("button", { type: "button", class: "btn-texte", onclick: function () {
          if (!confirm("Délier Notion ? La synchronisation s'arrête ; ce qui a déjà été repris reste dans le studio.")) return;
          St.appel("notion", { action: "delier" }).then(function () { St.signaler("Notion délié"); return recharger(); }, function (e) { St.signaler(e.message, true); });
        } }, [St.icone("fermer"), "Délier"]) : null]),
      el("p", { class: "aide", text: "La clé est vérifiée auprès de Notion puis gardée sur le serveur : elle ne s'affiche plus jamais ici. Pour renvoyer les changements du studio dans Notion, l'intégration doit aussi pouvoir modifier et insérer du contenu." })]));

    if (relie) {
      var inter = el("input", { type: "checkbox", checked: !!li.actif, onchange: function () {
        St.maj("notion_liaison", true, { actif: inter.checked }).then(function () { St.signaler(inter.checked ? "Synchronisation automatique allumée (toutes les 15 minutes)" : "Synchronisation arrêtée"); St.dessiner(false); });
      } });
      var versN = el("input", { type: "checkbox", checked: !!li.vers_notion, onchange: function () {
        if (versN.checked && !confirm("Renvoyer dans Notion ce que vous changez dans le studio ?\n\nTitre, date, légende, voix off, format, statut et photos ajoutées partiront dans la page Notion, et une publication créée dans le studio sera créée dans Notion. Si la même case change des deux côtés entre deux passages, le studio gagne.")) { versN.checked = false; return; }
        St.maj("notion_liaison", true, { vers_notion: versN.checked }).then(function () { St.signaler(versN.checked ? "Les changements du studio partiront aussi dans Notion" : "Plus rien n'est renvoyé vers Notion"); St.dessiner(false); });
      } });
      var r = li.resume || {};
      var voir = function () {
        St.signaler("Lecture de Notion, cela prend une minute…");
        St.appel("notion", { action: "apercu" }).then(function (x) { apercu = x; St.dessiner(false); }, function (e) { St.signaler(e.message, true); });
      };
      var maintenant = function () {
        St.signaler("Synchronisation en cours…");
        St.appel("notion", { action: "synchro" }).then(function (x) { apercu = null; St.signaler("Synchronisé : " + resumeChiffres(x.compte) + (x.inacheve ? " (la suite au prochain passage)" : "")); return St.charger(); }).then(function () { St.dessiner(false); }, function (e) { St.signaler(e.message, true); });
      };
      blocs.push(carte("rafraichir", "Synchronisation", "Toutes les 15 minutes, seul ce qui a changé dans Notion est repris. Une correction faite dans le studio n'est pas écrasée tant que la même case n'a pas changé dans Notion.", [
        el("label", { class: "case" }, [inter, el("span", { text: "Synchronisation automatique depuis Notion" })]),
        el("label", { class: "case" }, [versN, el("span", { text: "Renvoyer aussi les changements du studio vers Notion" })]),
        el("p", { class: "aide", text: li.vers_notion ? "Allumé : titre, date, légende, voix off, format, statut et photos ajoutées dans le studio repartent dans Notion à chaque passage ; une publication créée dans le studio est créée dans le calendrier Notion de la cliente ; une publication mise à la corbeille du studio part à la corbeille de Notion (30 jours pour la récupérer). Une photo retirée dans le studio reste dans Notion. En cas de conflit, le studio gagne." : "Éteint : rien n'est écrit dans Notion." }),
        li.derniere_erreur ? el("p", { class: "alerte-texte", text: "Dernière erreur : " + li.derniere_erreur }) : null,
        li.derniere_synchro ? el("p", { class: "aide", text: "Dernier passage " + St.ilya(li.derniere_synchro) + " : " + resumeChiffres(r) + (r.inacheve ? " (la suite au prochain passage)" : "") }) : el("p", { class: "aide", text: "Pas encore de passage. Commencez par « Voir ce qui changerait »." }),
        el("p", { class: "aide", text: "Photos et vidéos : comparées à celles déjà dans le studio par leur contenu exact ; une photo déjà présente est seulement rattachée, jamais copiée une seconde fois." }),
        el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [
          el("button", { type: "button", class: "btn-texte", onclick: voir }, [St.icone("oeil"), "Voir ce qui changerait"]),
          el("button", { type: "button", class: "btn-plein", onclick: maintenant }, [St.icone("rafraichir"), "Synchroniser maintenant"])]),
        apercu ? el("div", { class: "pile-serree" }, [el("p", { class: "phrase", text: "Aperçu (rien n'a été écrit) : " + resumeChiffres(apercu.compte) }), tableChangements(apercu.changements)])
          : r.lignes && r.lignes.length ? el("details", {}, [el("summary", { text: "Détail du dernier passage" }), tableChangements(r.lignes)]) : null]));

      var bases = (S.notionBases || []).slice().sort(function (a, b) { return (a.genre + (a.chemin || "")).localeCompare(b.genre + (b.chemin || "")); });
      if (bases.length) blocs.push(carte("colonnes", "Bases de Notion", "Ce que devient chaque base dans le studio. Rattachez un calendrier à sa cliente si le studio ne l'a pas reconnue.", [
        el("ul", { class: "liste-notion-bases" }, bases.map(function (x) {
          var cliente = el("select", { "aria-label": "Cliente de " + x.titre, onchange: function () { St.maj("notion_bases", x.id, { espace_id: cliente.value || null }).then(function () { St.signaler("Base rattachée"); }); } },
            [el("option", { value: "", text: "Aucune cliente" })].concat(St.espacesActifs().map(function (e) { return el("option", { value: e.id, selected: e.id === x.espace_id, text: e.nom }); })));
          var reseau = el("select", { "aria-label": "Réseau de " + x.titre, onchange: function () { St.maj("notion_bases", x.id, { reseau: reseau.value || null }); } },
            RESEAUX.map(function (r) { return el("option", { value: r[0], selected: (x.reseau || "") === r[0], text: r[1] }); }));
          var suivie = el("input", { type: "checkbox", checked: !!x.suivie, disabled: x.genre === "autre", onchange: function () { St.maj("notion_bases", x.id, { suivie: suivie.checked }); } });
          return el("li", {}, [
            el("span", { class: "notion-base-nom" }, [el("b", { text: x.titre || "Sans titre" }), el("small", { text: [GENRES[x.genre] || x.genre, x.chemin, x.lignes != null ? x.lignes + " lignes" : null].filter(Boolean).join(" · ") })]),
            x.genre === "calendrier" || x.genre === "absences" ? cliente : null, x.genre === "calendrier" ? reseau : null,
            el("label", { class: "case" }, [suivie, el("span", { text: "Reprise" })])]);
        }))]));
    }
    return el("div", { class: "pile" }, blocs);
  };
})(window.Studio);

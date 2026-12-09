/* Programmation (04/12/2026, plan des besoins de Lili, étape 6) : un seul endroit pour tout ce qui doit partir sur
   les réseaux dans les prochains jours, toutes clientes confondues. Page #programmation?jours=7|14|30&voir=a-faire|tout
   Pour chaque étiquette : son état réseau par réseau (programmée, à programmer, compte à associer, à publier à la main
   pour LinkedIn, TikTok, Pinterest, Google), et « Programmer » qui ouvre la même confirmation que la fiche.
   Rien ne part sans le clic de Lili. Lili seule. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;
  var PERIODES = [[7, "7 jours"], [14, "14 jours"], [30, "30 jours"]];
  var VUES = [["a-faire", "À programmer"], ["tout", "Tout"]];

  function aFaire(p) { return (St.etatDiffusion ? St.etatDiffusion(p) : []).some(function (x) { return x.etat === "a-programmer" || x.etat === "erreur" || x.etat === "sans-compte"; }); }

  V.programmation = function (r) {
    var q = (r && r.query) || {}, n = [7, 14, 30].indexOf(+q.jours) >= 0 ? +q.jours : 14, voir = q.voir === "tout" ? "tout" : "a-faire";
    var maint = new Date(), fin = St.ajouterJours(St.debutJour(maint), n + 1);
    var toutes = S.publications.filter(function (p) { return !p.corbeille_le && p.date_prevue && new Date(p.date_prevue) >= St.debutJour(maint) && new Date(p.date_prevue) < fin && p.statut !== "publie" && St.espace(p.espace_id) && !St.archivee(p.espace_id); })
      .sort(function (a, b) { return String(a.date_prevue).localeCompare(String(b.date_prevue)); });
    var etats = {}; toutes.forEach(function (p) { etats[p.id] = St.etatDiffusion ? St.etatDiffusion(p) : []; });
    var compte = function (etat) { return toutes.filter(function (p) { return etats[p.id].some(function (x) { return x.etat === etat; }); }).length; };
    var liste = voir === "tout" ? toutes : toutes.filter(aFaire);
    var lien = function (o) { var x = Object.assign({ jours: n, voir: voir }, o); return "#programmation?jours=" + x.jours + "&voir=" + x.voir; };

    var page = el("div", { class: "vue-programmation pile" });
    page.appendChild(St.entete(null, "Programmation", "Tout ce qui doit partir sur les réseaux, pour toutes vos clientes, au même endroit. Rien ne part sans votre clic.",
      St.envoiGroupe && St.validationQuelquePart && St.validationQuelquePart() ? [el("button", { type: "button", class: "btn-texte", onclick: function () { St.envoiGroupe(null, n); } }, [St.icone("envoyer"), "Envoyer à valider"])] : null));
    page.appendChild(el("div", { class: "stat-barre" }, [
      el("div", { class: "puces-filtre" }, VUES.map(function (v) { return el("a", { class: "puce" + (v[0] === voir ? " active" : ""), href: lien({ voir: v[0] }), text: v[1] }); })),
      el("div", { class: "puces-filtre" }, PERIODES.map(function (v) { return el("a", { class: "puce" + (v[0] === n ? " active" : ""), href: lien({ jours: v[0] }), text: v[1] }); }))]));
    page.appendChild(el("div", { class: "chiffres" }, [
      el("div", { class: "chiffre" }, [el("span", { text: "À programmer" }), el("b", { text: String(compte("a-programmer")) }), el("small", { text: "Instagram et Facebook" })]),
      el("div", { class: "chiffre" }, [el("span", { text: "Programmées" }), el("b", { text: String(compte("programmee")) }), el("small", { text: "partiront toutes seules" })]),
      el("div", { class: "chiffre" }, [el("span", { text: "À la main" }), el("b", { text: String(compte("main")) }), el("small", { text: "LinkedIn, TikTok, Pinterest, Google" })]),
      el("div", { class: "chiffre" }, [el("span", { text: "À régler" }), el("b", { text: String(compte("erreur") + compte("sans-compte")) }), el("small", { text: "erreur ou compte à associer" })])]));

    if (!liste.length) {
      page.appendChild(St.vide(voir === "tout" ? "Rien de prévu dans les " + n + " prochains jours." : "Tout est programmé pour les " + n + " prochains jours.",
        voir === "tout" ? null : el("a", { class: "btn-texte", href: lien({ voir: "tout" }), text: "Voir tout ce qui est prévu" })));
      return page;
    }
    var jours = {};
    liste.forEach(function (p) { var k = St.iso(p.date_prevue); (jours[k] = jours[k] || []).push(p); });
    Object.keys(jours).sort().forEach(function (k) {
      var d = new Date(k + "T12:00:00");
      page.appendChild(St.bloc(St.memeJour(d, maint) ? "Aujourd'hui" : St.fmt(d, { weekday: "long", day: "numeric", month: "long" }), jours[k].length, el("ul", { class: "prog-liste" }, jours[k].map(function (p) {
        var e = St.espace(p.espace_id) || {}, es = etats[p.id], possible = es.some(function (x) { return x.possible; });
        var valide = ["valide", "programme"].indexOf(p.statut) >= 0;
        var sansCompte = es.some(function (x) { return x.etat === "sans-compte"; }), erreur = es.some(function (x) { return x.etat === "erreur"; });
        // Une seule forme de bouton pour toutes les lignes, toujours dans la même colonne
        var action = possible ? el("button", { type: "button", class: "prog-bouton" + (valide ? " pret" : ""), title: valide ? "Programmer la publication" : "Pas encore validée par la cliente", onclick: function () { St.programmerDiffusion(p); } }, [St.icone("horloge"), el("span", { text: "Programmer" })])
          : sansCompte ? el("a", { class: "prog-bouton", href: "#reglages?onglet=reseaux" }, [St.icone("lien"), el("span", { text: "Associer le compte" })])
          : el("a", { class: "prog-bouton", href: "#p/" + p.id }, [St.icone(erreur ? "alerte" : "oeil"), el("span", { text: erreur ? "Voir l'erreur" : "Ouvrir" })]);
        return el("li", { class: "prog-ligne" }, [
          el("time", { text: St.hm(p.date_prevue).replace(":", " h ") }),
          el("a", { class: "prog-quoi", href: "#p/" + p.id }, [St.logoEspace(e, "petit"), el("span", {}, [el("b", { text: p.titre || "Sans titre" }),
            el("small", { text: e.nom + " · " + (St.FORMATS[p.format] || p.format) })])]),
          el("span", { class: "prog-statut" }, [St.pastilleStatut(p.statut)]),
          el("ul", { class: "prog-reseaux" }, es.map(function (x) {
            return el("li", { class: "prog-etat e-" + x.etat, title: x.texte }, [St.pastillesReseaux ? St.pastillesReseaux([x.reseau]) : null, el("span", { text: x.texte }),
              x.lien ? el("a", { href: x.lien, target: "_blank", rel: "noopener", text: "voir" }) : null]);
          })),
          el("span", { class: "prog-action" }, [action])]);
      })), { classe: "bloc-prog" }));
    });
    return page;
  };
})(window.Studio);

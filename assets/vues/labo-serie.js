/* Laboratoire, séries de stories (07/12/2026, demande d'Antonin après une comparaison avec Claude : Lili avait donné une
   capture d'exemple, quatre vidéos et le lien d'une actualité, et attendait une story par vidéo dans le style de l'exemple).
   Une série = plusieurs projets « reel » du Laboratoire (un par story : table de montage, export, médiathèque et
   publication marchent donc tels quels), reliés par options.serie = { id, rang, total, nom, charte, notes }.
   L'agent (fonction « laboratoire », type « serie ») voit les médias, les exemples d'inspiration de Lili (jamais montés)
   et le texte de la page donnée en lien ; il rend { charte, stories: [{ media, debut, fin, titre, texte, place, x, y, zoom }] }.
   Ici : le lancement, la page de la série (toutes les stories côte à côte, textes modifiables sur place, style commun
   changé d'un geste) et l'export de toutes les stories à la suite.
   St.laboSerie = { lancer(b, redessiner), vue(id), cle(id), membres(id), versReel(story, charte, durees), groupes(projets) }. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, Lb = St.laboratoire, L = Lb.etat, borne = Lb.borne;
  var A = { moteurs: [], id: "", export: null };
  var hex = /^#[0-9a-f]{6}$/i;
  function uid() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function membres(id) {
    return (S.laboProjets || []).filter(function (p) { return p.options && p.options.serie && p.options.serie.id === id && p.recette && St.espace(p.espace_id); })
      .sort(function (a, b) { return (a.options.serie.rang || 0) - (b.options.serie.rang || 0); });
  }
  function cle(id) { return membres(id).map(function (p) { return p.id; }).join(",") + "|" + (A.export ? "x" : ""); }
  // Dans « Vos créations » : une seule carte par série
  function groupes(liste) {
    var vus = {};
    return liste.filter(function (p) { var s = p.options && p.options.serie; if (!s) return true; if (vus[s.id]) return false; vus[s.id] = 1; return true; });
  }
  // Une story rendue par l'agent -> un montage du Laboratoire (un plan, un bloc d'étiquettes)
  function versReel(st, charte, durees) {
    var m = St.media(st.media); if (!m) return null;
    var video = m.type === "video", d = (durees || {})[m.id] || 0, debut = video ? borne(st.debut, 0, Math.max(0, (d || 600) - 1), 0) : 0;
    var fin = video ? borne(st.fin, debut + 1, Math.min(d || 600, debut + 15), Math.min(d || 6, debut + 15)) : 5;
    var titre = String(st.titre || "").replace(/\s+/g, " ").trim().slice(0, 24), texte = String(st.texte || "").trim().slice(0, 160), c = charte || {};
    var tx = { de: 0, a: Math.round((fin - debut) * 100) / 100, texte: (titre ? titre + "\n" : "") + texte, style: "liste", position: st.place === "haut" ? "haut" : st.place === "bas" ? "bas" : "centre", animation: "monte", taille: borne(c.taille, .6, 1.6, 1) };
    if (hex.test(c.accent || "")) tx.accent = c.accent;
    if (hex.test(c.fond || "")) tx.fond = c.fond;
    if (hex.test(c.couleur_titre || "")) tx.couleur = c.couleur_titre;
    return { type: "reel", format: "9:16", titre: ((titre ? titre + " · " : "") + texte.replace(/\n/g, " ")).slice(0, 100),
      plans: [{ media: m.id, debut: debut, fin: fin, vitesse: 1, mouvement: video ? "fixe" : "zoom-avant", x: borne(st.x, 0, 1, .5), y: borne(st.y, 0, 1, .5), zoom: borne(st.zoom, 1, 3, 1), transition: "coupe", effet: "aucun", rampe: "aucune", bruit: "", son: true, note: String(st.note || "") }],
      textes: titre || texte ? [tx] : [], look: {}, habillage: {}, musique: { volume_origine: 100 }, couverture: { temps: Math.min(1, (fin - debut) / 2), texte: "" }, legende: "", hashtags: [], explication: "", conseils: [], manque: [] };
  }
  // Démonstration : une série fabriquée sur place, sans agent
  function serieDemo(b, vus) {
    var n = vus.length, phrases = ["Le marché de Noël\nouvre ce samedi dès 10h", "Atelier couronnes\nde 14h à 17h, sur place", "Chocolat chaud offert\npour les enfants", "Nocturne vendredi\njusqu'à 21h", "Emballage cadeau\ngratuit en boutique", "On vous attend\ntout le week-end"];
    return { titre: (n > 1 ? n - 1 : n) + " raisons de venir ce week-end", charte: { accent: "#FF5A00", fond: "#ffffff", couleur_titre: "#ffffff", taille: 1 },
      stories: vus.map(function (x, i) { return { media: x.id, debut: 0, fin: x.duree || 5, titre: i === 0 && n > 2 ? (n - 1) + " RAISONS" : "#" + (n > 2 ? i : i + 1), texte: i === 0 && n > 2 ? "de venir nous voir\nce week-end" : phrases[(i - (n > 2 ? 1 : 0)) % phrases.length], place: "milieu", x: .5, y: .5, zoom: 1, note: "" }; }),
      explication: "Démonstration : une story par média, dans le même style, avec des textes d'exemple. Avec l'agent, les textes viennent de votre consigne, de la page donnée en lien et de ce que montrent les vidéos.", conseils: ["Ajoutez le sticker de lien vers la page de l'actualité sur la première story."], manque: [] };
  }
  function lancer(b, redessiner) {
    var medias = b.medias.map(St.media).filter(Boolean), etape = function (t) { L.travail.serie = t; redessiner(); };
    if (!medias.length) return St.signaler("Choisissez au moins une vidéo ou une photo : une story sera faite pour chacune.", true);
    var consigne = b.consigne.trim(), lien = String(b.lien || "").trim(), inspis = (b.inspis || []).map(function (i) { return { data: i.data }; }), vus = [], durees = {};
    etape("Je regarde vos médias…");
    return medias.reduce(function (pr, m, i) { return pr.then(function () { etape("Je regarde vos médias… " + (i + 1) + " sur " + medias.length); return Lb.extraire(m, 6); }).then(function (x) { vus.push(x); if (x.duree) durees[x.id] = x.duree; }); }, Promise.resolve()).then(function () {
      etape(inspis.length ? "J'étudie votre exemple et je prépare les stories…" : "Je prépare les stories…");
      return St.X.demo ? new Promise(function (ok) { setTimeout(ok, 900); }).then(function () { return { recette: serieDemo(b, vus) }; })
        : St.appel("laboratoire", { action: "monter", type: "serie", espace_id: b.espace, consigne: consigne, options: { lien: lien || null, durees: durees }, medias: vus, inspirations: inspis });
    }).then(function (rep) {
      var r = rep.recette || {}, id = uid(), charte = r.charte || {};
      var stories = (r.stories || []).map(function (st) { return { st: st, reel: versReel(st, charte, durees) }; }).filter(function (x) { return x.reel; });
      if (!stories.length) throw new Error("L'agent n'a rien pu préparer avec ces médias.");
      if (rep.mois) L.budget = rep.mois;
      var notes = { explication: String(r.explication || ""), conseils: (r.conseils || []).slice(0, 4), manque: (r.manque || []).slice(0, 6) }, quand = new Date().toISOString();
      return stories.reduce(function (pr, x, i) {
        return pr.then(function () {
          return St.creer("labo_projets", { espace_id: b.espace, type: "reel", titre: x.reel.titre, consigne: consigne, media_ids: [x.reel.plans[0].media], recette: Lb.normaliser(x.reel, durees),
            options: { format: "9:16", durees: durees, lien: lien || undefined, serie: { id: id, rang: i, total: stories.length, nom: String(r.titre || "Série de stories").slice(0, 100), charte: charte, notes: i ? undefined : notes } },
            echanges: consigne ? [{ de: "lili", texte: consigne, le: quand }] : [], modifie_le: quand });
        });
      }, Promise.resolve()).then(function () {
        delete L.travail.serie; b.medias = []; b.consigne = ""; b.inspis = []; b.lien = "";
        St.signaler(stories.length + (stories.length > 1 ? " stories prêtes" : " story prête")); St.aller("laboratoire?serie=" + id);
      });
    }).catch(function (e) { delete L.travail.serie; St.signaler(e.message || "La série n'a pas pu être préparée.", true); redessiner(); });
  }

  function liberer() { A.moteurs.forEach(function (x) { try { x.m.detruire(); } catch (e) { /* déjà détruit */ } }); A.moteurs = []; A.id = ""; }
  function bloc(p) { return (p.recette.textes || []).filter(function (t) { return t.style === "liste"; })[0] || (p.recette.textes || [])[0] || null; }
  function redessinerTous() { A.moteurs.forEach(function (x) { if (!x.m.etat.joue) x.m.dessiner(); }); }

  function vue(id) {
    liberer(); A.id = id;
    var ps = membres(id);
    if (!ps.length) return el("div", { class: "vue-labo pile" }, [St.entete(null, "Laboratoire", "Cette série n'existe plus."), el("a", { class: "btn-texte", href: "#laboratoire", text: "Revenir au Laboratoire" })]);
    var e = St.espace(ps[0].espace_id) || {}, s0 = ps[0].options.serie, couleur = St.foncee(e.couleur || "#A9553A"), notes = (ps.filter(function (p) { return p.options.serie.notes; })[0] || ps[0]).options.serie.notes || {};
    var page = el("div", { class: "vue-labo pile", style: { "--c": e.couleur || "#A9553A" } });
    page.appendChild(St.entete(e.nom + " · série de stories", s0.nom || "Série de stories", ps[0].consigne ? "« " + ps[0].consigne + " »" : null, [
      el("a", { class: "btn-texte", href: "#laboratoire" }, [St.icone("gauche"), "Laboratoire"]),
      el("button", { type: "button", class: "btn-texte danger", text: "Supprimer la série", onclick: function () {
        if (!confirm("Supprimer les " + ps.length + " stories de cette série ? Les vidéos déjà rangées dans la médiathèque y restent.")) return;
        ps.reduce(function (pr, p) { return pr.then(function () { return St.supprimer("labo_projets", { id: p.id }); }); }, Promise.resolve()).then(function () { St.signaler("Série supprimée"); St.aller("laboratoire"); }, function () {});
      } })]));
    if (notes.explication || (notes.manque || []).length) page.appendChild(el("section", { class: "ls-notes" }, [
      notes.explication ? el("p", { text: notes.explication }) : null,
      (notes.manque || []).length ? el("p", { class: "aide alerte", text: "À compléter : " + notes.manque.join(" ; ") }) : null,
      (notes.conseils || []).length ? el("p", { class: "aide", text: "Conseils : " + notes.conseils.join(" ; ") }) : null]));

    // Le style commun : un geste change toutes les stories
    var t0 = bloc(ps[0]) || {}, tous = function (f) { ps.forEach(function (p) { var t = bloc(p); if (t) { f(t); Lb.garder(p); } }); redessinerTous(); peindre(); };
    var teinte = el("input", { type: "color", "aria-label": "Couleur des étiquettes", value: hex.test(t0.accent || "") ? t0.accent : couleur, oninput: function () { tous(function (t) { t.accent = teinte.value; }); } });
    var place = el("select", { "aria-label": "Place du texte", onchange: function () { tous(function (t) { t.position = place.value; delete t.px; delete t.py; }); } }, [["haut", "En haut"], ["centre", "Au milieu"], ["bas", "En bas"]].map(function (o) { return el("option", { value: o[0], selected: (t0.position || "centre") === o[0], text: o[1] }); }));
    var taille = function (d) { tous(function (t) { t.taille = Math.round(borne((t.taille || 1) + d, .6, 1.8, 1) * 100) / 100; }); };
    page.appendChild(el("section", { class: "ls-style" }, [el("b", { text: "Style de toute la série" }),
      el("label", {}, ["Couleur", teinte]), el("label", {}, ["Place", place]),
      el("span", { class: "ls-taille" }, ["Taille", el("button", { type: "button", class: "puce", "aria-label": "Plus petit", text: "A−", onclick: function () { taille(-.08); } }), el("button", { type: "button", class: "puce", "aria-label": "Plus grand", text: "A+", onclick: function () { taille(.08); } })])]));

    var grille = el("div", { class: "ls-grille" });
    ps.forEach(function (p, i) {
      p.recette = Lb.normaliser(p.recette, (p.options || {}).durees);
      var toile = el("canvas", { class: "ls-toile" }), m = Lb.creerMoteur(p.recette, toile, { couleur: couleur }), t = bloc(p), total = Lb.dureeTotale(p.recette);
      A.moteurs.push({ m: m, p: p });
      m.prets.then(function () { if (A.id !== id) return; m.aller(Math.min(1.2, total / 2)); m.dessiner(); });
      var lire = el("button", { type: "button", class: "ls-lire", "aria-label": "Lire cette story", onclick: function () {
        if (m.etat.joue) { m.arreter(); lire.classList.remove("joue"); return; }
        A.moteurs.forEach(function (x) { if (x.m !== m && x.m.etat.joue) x.m.arreter(); }); page.querySelectorAll(".ls-lire.joue").forEach(function (n) { n.classList.remove("joue"); });
        m.aller(0); m.jouer(); lire.classList.add("joue");
      } }, [St.icone("lecture")]);
      var parts = String((t || {}).texte || "").split("\n"), titre = el("input", { type: "text", class: "ls-titre", "aria-label": "Titre de la story " + (i + 1), "data-auto": "1", maxlength: 24, value: parts[0] || "" });
      var corps = el("textarea", { class: "ls-texte", rows: 3, "aria-label": "Texte de la story " + (i + 1), "data-auto": "1", maxlength: 160 }); corps.value = parts.slice(1).join("\n");
      var ecrit = function () { if (!t) { t = { de: 0, a: total, texte: "", style: "liste", position: place.value, animation: "monte", accent: teinte.value }; p.recette.textes.push(t); } t.texte = titre.value.trim() + "\n" + corps.value.replace(/\s+$/, ""); p.recette.titre = (titre.value.trim() + " " + corps.value.replace(/\s+/g, " ").trim()).trim().slice(0, 100); var avait = !!L.resultats[p.id]; Lb.garder(p); if (avait) peindre(); if (!m.etat.joue) { m.aller(Math.min(1.2, total / 2)); m.dessiner(); } };
      titre.oninput = ecrit; corps.oninput = ecrit;
      grille.appendChild(el("article", { class: "ls-carte" }, [
        el("div", { class: "ls-ecran" }, [toile, lire, el("span", { class: "ls-rang", text: (i + 1) + " / " + ps.length }), el("span", { class: "ls-duree", text: Lb.sec(total) })]),
        titre, corps,
        el("div", { class: "ls-actions" }, [
          el("a", { class: "btn-texte petit", href: "#laboratoire?projet=" + p.id, title: "Découper, déplacer le texte, ajouter une musique" }, [St.icone("crayon"), "Table de montage"]),
          el("button", { type: "button", class: "btn-texte petit danger", text: "Retirer", onclick: function () { if (confirm("Retirer cette story de la série ?")) St.supprimer("labo_projets", { id: p.id }).then(function () { L.cle = null; Lb.rafraichir(); }, function () {}); } })])]));
    });
    page.appendChild(grille);

    // Sortie : toutes les stories à la suite (l'export dure le temps de chaque vidéo)
    var zone = el("section", { class: "labo-sortie ls-sortie" });
    var peindre = function () {
      zone.textContent = "";
      var prets = ps.filter(function (p) { return L.resultats[p.id]; }), dureeTout = ps.reduce(function (n, p) { return n + Lb.dureeTotale(p.recette); }, 0);
      if (A.export) { zone.appendChild(el("b", { text: "Export de la story " + A.export.i + " sur " + ps.length + " : gardez cette page affichée" })); zone.appendChild(el("div", { class: "labo-export-barre" }, [el("i", { style: { width: Math.round((A.export.i - 1) / ps.length * 100) + "%" } })])); return; }
      if (prets.length < ps.length) {
        zone.appendChild(el("button", { type: "button", class: "btn-plein grand", onclick: exporterTout }, [St.icone("telecharger"), prets.length ? "Exporter les stories modifiées" : "Exporter les " + ps.length + " stories"]));
        zone.appendChild(el("p", { class: "aide", text: "Une vidéo par story, prête pour Instagram. L'export dure le temps des vidéos (" + Lb.sec(dureeTout) + " en tout)." }));
      }
      if (prets.length) {
        if (prets.length === ps.length) zone.appendChild(el("b", { text: "Vos " + ps.length + " stories sont prêtes" }));
        if (prets.some(function (p) { return !L.resultats[p.id].mp4; })) zone.appendChild(el("p", { class: "aide alerte", text: "Ce navigateur a enregistré en WebM. Instagram demande du MP4 : exportez depuis Chrome ou Safari." }));
        zone.appendChild(el("div", { class: "rangee" }, [
          el("button", { type: "button", class: "btn-plein", onclick: function () { prets.forEach(function (p, i) { setTimeout(function () { Lb.telecharger(L.resultats[p.id].blob, L.resultats[p.id].nom); }, i * 400); }); } }, [St.icone("telecharger"), "Tout télécharger"]),
          el("button", { type: "button", class: "btn-texte", text: "Tout ranger dans la médiathèque", onclick: function (ev) {
            ev.currentTarget.disabled = true;
            prets.reduce(function (pr, p) { return pr.then(function () { var r = L.resultats[p.id]; return Lb.ranger(p, r.blob, r.nom).then(function (m) { return St.maj("labo_projets", p.id, { resultat_media_id: m.id }); }); }); }, Promise.resolve())
              .then(function () { St.signaler("Rangées dans la médiathèque, dossier Laboratoire (Lili seule)"); }, function (x) { St.signaler("Non rangées : " + x.message, true); });
          } })]));
      }
    };
    function exporterTout() {
      if (document.hidden) return St.signaler("Gardez cette page affichée pendant l'export.", true);
      var file = A.moteurs.filter(function (x) { return !L.resultats[x.p.id]; });
      St.X.glisse = true;
      file.reduce(function (pr, x) {
        return pr.then(function () {
          A.export = { i: ps.indexOf(x.p) + 1 }; peindre();
          A.moteurs.forEach(function (y) { if (y.m.etat.joue) y.m.arreter(); });
          return x.m.prets.then(function () { return x.m.exporter(); }).then(function (blob) {
            var ext = /mp4/.test(blob.type) ? "mp4" : "webm", rang = ps.indexOf(x.p) + 1;
            L.resultats[x.p.id] = { blob: blob, url: URL.createObjectURL(blob), nom: "story-" + rang + "-" + Lb.nomFichier(x.p, ext), mp4: ext === "mp4" };
          });
        });
      }, Promise.resolve()).then(function () { St.signaler("Stories prêtes"); }, function (e) { if (e.message !== "Export annulé") St.signaler(e.message, true); })
        .then(function () { A.export = null; St.X.glisse = false; L.annulerExport = null; if (A.id === id) { peindre(); A.moteurs.forEach(function (x) { x.m.aller(Math.min(1.2, Lb.dureeTotale(x.p.recette) / 2)); x.m.dessiner(); }); } });
    }
    peindre();
    page.appendChild(zone);
    return page;
  }
  window.addEventListener("hashchange", function () { if (!/^#laboratoire\?serie=/.test(location.hash) && A.moteurs.length) { if (A.export && L.annulerExport) L.annulerExport(); liberer(); L.cle = null; } });
  St.laboSerie = { lancer: lancer, vue: vue, cle: cle, membres: membres, versReel: versReel, groupes: groupes };
})(window.Studio);

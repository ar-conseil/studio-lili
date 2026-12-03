/* Rapport des statistiques en PDF, aux couleurs de la cliente (04/12/2026, demande d'Antonin).
   Bouton « Rapport PDF » de la rubrique Statistiques d'une cliente : période choisie en haut (7 jours à 1 an), réseau,
   mot de Lili facultatif. Le rapport est une page A4 dessinée en HTML (couverture à la couleur et au logo de la
   cliente, l'essentiel en chiffres avec phrases de bilan, évolution, meilleures publications, formats, public et
   meilleurs moments), imprimée par le navigateur : « Enregistrer au format PDF ». Rien n'est envoyé à la cliente :
   Lili garde le fichier et l'envoie elle-même. St.rapportStatsHtml(e, n, res, mot) rend le HTML (vérifications). */
(function (St) {
  "use strict";
  var el = St.el, S = St.S;
  var MOIS = { day: "numeric", month: "long", year: "numeric" };

  function echap(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function rgb(hex) { var h = /^#[0-9a-f]{6}$/i.test(hex || "") ? hex : "#1E1A17"; return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function teinte(hex, a) { return "rgba(" + rgb(hex).join(",") + "," + a + ")"; }
  function absolue(chemin) { return new URL(chemin, location.href).href; }

  // ---------- Fenêtre de choix ----------
  function ouvrir(e, n, res) {
    var X = St.stats; if (!X) return;
    var reseaux = Array.from(new Set(X.comptesDe(e.id).map(function (c) { return c.reseau; })));
    var choixPeriode = el("select", { "aria-label": "Période" }, X.PERIODES.map(function (p) { return el("option", { value: p[0], selected: p[0] === n, text: p[1] }); }));
    var choixReseau = reseaux.length > 1 ? el("select", { "aria-label": "Réseau" }, [["tous", "Tous les réseaux"]].concat(reseaux.map(function (r) { return [r, (St.RESEAUX[r] || {}).nom || r]; }))
      .map(function (r) { return el("option", { value: r[0], selected: r[0] === res, text: r[1] }); })) : null;
    var mot = el("textarea", { rows: 4, maxlength: 700, placeholder: "Votre mot pour la cliente : ce qui a bien marché, ce que vous proposez pour la suite… (facultatif)" });
    St.fenetre({ titre: "Rapport en PDF", sous: e.nom + " · aux couleurs de la cliente",
      corps: [el("label", { class: "champ" }, [el("span", { text: "Période" }), choixPeriode]), choixReseau ? el("label", { class: "champ" }, [el("span", { text: "Réseau" }), choixReseau]) : null,
        el("label", { class: "champ" }, [el("span", { text: "Le mot de " + (window.MARQUE || {}).proprietaire }), mot]),
        el("p", { class: "aside", text: "La fenêtre d'impression s'ouvre : choisissez « Enregistrer au format PDF ». Rien n'est envoyé à la cliente." })].filter(Boolean),
      actions: [{ texte: "Annuler" }, { texte: "Créer le PDF", principal: true, action: function (f) {
        var nn = +choixPeriode.value, rr = choixReseau ? choixReseau.value : res; f();
        imprimer(rendre(e, nn, rr, mot.value.trim()), nomFichier(e, nn));
      } }] });
  }
  function nomFichier(e, n) {
    var X = St.stats, js = X.joursPeriode(n), d = new Date(js[js.length - 1] + "T12:00:00");
    return "Rapport " + e.nom + " - " + (n >= 28 && n <= 31 ? St.fmt(d, { month: "long", year: "numeric" }) : n + " jours au " + St.fmt(d, { day: "numeric", month: "long", year: "numeric" }));
  }

  // ---------- Impression dans un cadre caché ----------
  function imprimer(html, titre) {
    var cadre = document.createElement("iframe");
    cadre.setAttribute("aria-hidden", "true");
    cadre.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;";
    document.body.appendChild(cadre);
    var doc = cadre.contentDocument; doc.open(); doc.write(html); doc.close();
    var avant = document.title;
    var images = Array.prototype.slice.call(doc.images).map(function (i) { return i.complete ? null : new Promise(function (ok) { i.onload = i.onerror = ok; }); }).filter(Boolean);
    var delai = new Promise(function (ok) { setTimeout(ok, 8000); });
    St.signaler("Préparation du rapport…");
    Promise.race([Promise.all(images.concat([doc.fonts ? doc.fonts.ready : null])), delai]).then(function () {
      doc.title = titre; document.title = titre;     // Chrome et Safari proposent ce nom de fichier
      setTimeout(function () {
        cadre.contentWindow.focus(); cadre.contentWindow.print();
        setTimeout(function () { document.title = avant; cadre.remove(); }, 1500);
      }, 150);
    });
  }

  // ---------- Dessins ----------
  function courbe(series, jours, o) {
    var L = 560, H = o.h || 170, g = 40, toutes = [].concat.apply([], series.map(function (s) { return s.valeurs; })).filter(function (v) { return v != null; });
    if (toutes.length < 2) return '<p class="vide">Pas encore assez de jours relevés pour tracer la courbe.</p>';
    var min = o.depuisZero ? 0 : Math.min.apply(null, toutes), max = Math.max.apply(null, toutes); if (max === min) { max += 1; min = Math.max(0, min - 1); }
    var x = function (i) { return g + i * (L - g - 6) / Math.max(1, jours.length - 1); }, y = function (v) { return H - 20 - (v - min) / (max - min) * (H - 34); };
    var N = St.stats.nombre, svg = '<svg viewBox="0 0 ' + L + " " + H + '" class="courbe">';
    [0, 0.5, 1].forEach(function (t) { var v = min + (max - min) * t, yy = y(v).toFixed(1); svg += '<line x1="' + g + '" x2="' + (L - 6) + '" y1="' + yy + '" y2="' + yy + '" stroke="#E7E0D5" stroke-width="0.8"/><text x="' + (g - 6) + '" y="' + (+yy + 3.5) + '" text-anchor="end">' + N(v) + "</text>"; });
    [0, Math.floor((jours.length - 1) / 2), jours.length - 1].forEach(function (i, k) { svg += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="' + ["start", "middle", "end"][k] + '">' + St.fmt(jours[i] + "T12:00:00", { day: "numeric", month: "short" }) + "</text>"; });
    series.forEach(function (s, k) {
      var pts = s.valeurs.map(function (v, i) { return v == null ? null : [x(i), y(v)]; }).filter(Boolean); if (pts.length < 2) return;
      var ligne = pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
      if (!k) svg += '<polygon points="' + pts[0][0].toFixed(1) + "," + (H - 20) + " " + ligne + " " + pts[pts.length - 1][0].toFixed(1) + "," + (H - 20) + '" fill="' + teinte(s.couleur, 0.10) + '"/>';
      svg += '<polyline points="' + ligne + '" fill="none" stroke="' + s.couleur + '" stroke-width="' + (k ? 1.3 : 2) + '"' + (k ? ' stroke-dasharray="4 3"' : "") + ' stroke-linejoin="round" stroke-linecap="round"/>';
    });
    svg += "</svg>";
    if (series.length > 1) svg += '<p class="legende">' + series.map(function (s, k) { return '<span><i style="background:' + s.couleur + (k ? ";opacity:.6" : "") + '"></i>' + echap(s.nom) + "</span>"; }).join("") + "</p>";
    return svg;
  }
  function barres(lignes, couleur) {
    var max = Math.max.apply(null, lignes.map(function (l) { return l[1]; }).concat([1])), total = lignes.reduce(function (s, l) { return s + l[1]; }, 0) || 1;
    return '<ul class="barres">' + lignes.map(function (l) {
      return "<li><span>" + echap(l[0]) + '</span><i><b style="width:' + (l[1] / max * 100).toFixed(1) + "%;background:" + couleur + '"></b></i><em>' + St.stats.pourcent(l[1] / total * 100) + "</em></li>";
    }).join("") + "</ul>";
  }
  function ecart(v, avant) {
    if (v == null || avant == null || !avant) return "";
    var d = (v - avant) / Math.abs(avant) * 100, s = Math.abs(d) < 0.5 ? "stable" : (d > 0 ? "+" : "−") + (Math.abs(d) >= 10 ? Math.round(Math.abs(d)) : (Math.round(Math.abs(d) * 10) / 10).toString().replace(".", ",")) + " %";
    return '<em class="' + (Math.abs(d) < 0.5 ? "" : d > 0 ? "hausse" : "baisse") + '">' + s + "</em>";
  }

  // ---------- Le rapport ----------
  function rendre(e, n, res, mot, o) {
    o = o || {};
    var X = St.stats, N = X.nombre, P = X.pourcent, M = window.MARQUE || {};
    var comptes = X.comptesDe(e.id, res), ids = comptes.map(function (c) { return c.id; }), igs = comptes.filter(function (c) { return c.reseau === "instagram"; }).map(function (c) { return c.id; });
    var b = X.bilan(ids, n), a = X.bilan(ids, n, n), js = b.jours, debut = js[0], fin = js[js.length - 1];
    var couleur = St.foncee(e.couleur) || "#1E1A17", vive = /^#[0-9a-f]{6}$/i.test(e.couleur || "") ? e.couleur : couleur;
    var logo = St.urlEspace ? St.urlEspace(e, "logo_path") : null;
    var nomMois = o.mois ? St.fmt(o.mois + "T12:00:00", { month: "long", year: "numeric" }) : null;
    var periode = nomMois ? nomMois.charAt(0).toUpperCase() + nomMois.slice(1) : "du " + St.fmt(debut + "T12:00:00", { day: "numeric", month: "long" }) + " au " + St.fmt(fin + "T12:00:00", MOIS);
    var libelle = o.mois ? "Rapport du mois" : (X.PERIODES.filter(function (p) { return p[0] === n; })[0] || [0, n + " jours"])[1];
    var precedent = o.mois ? "au mois précédent" : "aux " + libelle + " précédents";
    var reseauxTxt = Array.from(new Set(comptes.map(function (c) { return c.reseau === "facebook" ? "Facebook" : "Instagram"; }))).join(" et ");
    var dansPeriode = function (m) { var j = m.publie_le ? St.iso(new Date(m.publie_le)) : ""; return ids.indexOf(m.compte_id) >= 0 && j >= debut && j <= fin; };
    var pubs = X.T.medias.filter(function (m) { return dansPeriode(m) && m.genre !== "story"; })
      .sort(function (x, y) { return (X.valeurDe(y, "total_interactions") || 0) - (X.valeurDe(x, "total_interactions") || 0); });
    var stories = X.T.medias.filter(function (m) { return dansPeriode(m) && m.genre === "story"; });

    // Formats
    var formats = ["post", "carrousel", "reel", "video"].map(function (g) {
      var ms = pubs.filter(function (m) { return m.genre === g; }); if (!ms.length) return null;
      var tot = function (k) { return ms.reduce(function (s, m) { return s + (X.valeurDe(m, k) || 0); }, 0); };
      return { nom: X.GENRES[g], nb: ms.length, portee: tot("reach") / ms.length, vues: tot("views") / ms.length, inter: tot("total_interactions") / ms.length, eng: tot("reach") ? tot("total_interactions") / tot("reach") * 100 : null };
    }).filter(Boolean);
    var meilleurFormat = formats.length > 1 ? formats.slice().sort(function (x, y) { return y.inter - x.inter; })[0] : null;

    // Phrases de bilan, écrites à partir des chiffres seulement
    var phrases = [];
    if (b.abonnes != null) phrases.push("La communauté compte <b>" + N(b.abonnes) + " abonnés</b>" + (b.net ? ", soit " + (b.net > 0 ? "+" : "") + N(b.net) + " sur la période" : "") + ".");
    if (b.reach != null) phrases.push("Les contenus ont touché <b>" + N(b.reach) + " comptes</b>" + (a.reach ? " (" + (b.reach >= a.reach ? "+" : "−") + Math.round(Math.abs(b.reach - a.reach) / a.reach * 100) + " % par rapport " + precedent + ")" : "") + ".");
    if (b.publications) phrases.push(b.publications + " publication" + (b.publications > 1 ? "s" : "") + (stories.length ? " et " + stories.length + " stor" + (stories.length > 1 ? "ies" : "y") : "") + " sur la période, pour <b>" + N(b.interactions != null ? b.interactions : 0) + " interactions</b>" + (b.engagement != null ? " et un taux d'engagement de " + P(b.engagement) : "") + ".");
    if (meilleurFormat) phrases.push("Le format qui a le mieux marché : <b>" + meilleurFormat.nom.toLowerCase() + "</b>, avec " + N(meilleurFormat.inter) + " interactions en moyenne par publication.");
    if (pubs[0]) phrases.push("La publication la plus forte, le " + St.fmt(pubs[0].publie_le, { day: "numeric", month: "long" }) + ", a réuni <b>" + N(X.valeurDe(pubs[0], "total_interactions")) + " interactions</b>.");

    var pages = [];
    // 1. Couverture
    pages.push('<section class="page couverture">' +
      '<div class="couv-haut"><span class="couv-logo">' + (logo ? '<img src="' + echap(logo) + '" alt="">' : "<b>" + echap((e.nom || "?").split(/\s+/).map(function (m) { return m[0]; }).join("").slice(0, 2).toUpperCase()) + "</b>") + "</span></div>" +
      '<div class="couv-titre"><p class="sur">Rapport des réseaux sociaux</p><h1>' + echap(e.nom) + "</h1><p>" + echap(periode) + "</p>" +
      '<p class="couv-reseaux">' + echap(reseauxTxt) + (comptes.length ? " · " + comptes.map(function (c) { return echap(c.identifiant ? "@" + c.identifiant : c.nom || ""); }).filter(Boolean).join(", ") : "") + "</p></div>" +
      '<div class="couv-bas"><img src="' + absolue(M.logoClair || M.logo || "") + '" alt=""><span>Préparé par ' + echap(M.proprietaire) + ", " + echap(M.metier) + "<br>le " + St.fmt(o.le ? new Date(o.le) : new Date(), MOIS) + "</span></div></section>");

    // 2. L'essentiel
    var tuiles = [["Abonnés", b.abonnes, a.abonnes, N, (b.net >= 0 ? "+" : "") + N(b.net) + " sur la période"], ["Portée", b.reach, a.reach, N, "comptes touchés"], ["Vues", b.views, a.views, N, "affichages des contenus"],
      ["Interactions", b.interactions, a.interactions, N, "j'aime, commentaires, partages…"], ["Engagement", b.engagement, a.engagement, P, "interactions / portée"], ["Publications", b.publications, a.publications, N, "hors stories"]];
    if (b.clics) tuiles.push(["Clics sur le lien", b.clics, a.clics, N, "lien de la bio, boutons"]);
    pages.push('<section class="page"><header><p class="sur">' + echap(libelle) + " · " + echap(periode) + "</p><h2>L'essentiel</h2></header>" +
      '<div class="tuiles' + (tuiles.length > 6 ? " quatre" : "") + '">' + tuiles.map(function (t) { return '<div class="tuile"><span>' + t[0] + "</span><b>" + t[3](t[1]) + "</b><small>" + echap(t[4]) + "</small>" + (t[2] != null ? '<small class="comp">' + ecart(t[1], t[2]) + " vs période précédente</small>" : "") + "</div>"; }).join("") + "</div>" +
      (phrases.length ? '<div class="bilan"><h3>En bref</h3>' + phrases.map(function (p) { return "<p>" + p + "</p>"; }).join("") + "</div>" : "") +
      (mot ? '<div class="mot"><h3>Le mot de ' + echap(M.proprietaire) + "</h3><p>" + echap(mot).replace(/\n/g, "<br>") + '</p><img src="' + absolue("assets/marque/signature-manuscrite.png") + '" alt=""></div>' : "") + "</section>");

    // 3. Évolution (+ détail par compte)
    var lignesComptes = comptes.length > 1 ? comptes.map(function (c) {
      var x = X.bilan([c.id], n), y = X.bilan([c.id], n, n);
      return "<tr><td>" + echap((c.reseau === "facebook" ? "Facebook" : "Instagram") + (c.identifiant ? " · @" + c.identifiant : c.nom ? " · " + c.nom : "")) + '</td><td class="n">' + N(x.abonnes) + '</td><td class="n">' + (x.net > 0 ? "+" : "") + N(x.net) + '</td><td class="n">' + N(x.reach) + " " + ecart(x.reach, y.reach) + '</td><td class="n">' + N(x.interactions) + '</td><td class="n">' + P(x.engagement) + "</td></tr>";
    }).join("") : "";
    pages.push('<section class="page"><header><p class="sur">' + echap(periode) + "</p><h2>Évolution</h2></header>" +
      '<div class="bloc"><h3>Abonnés</h3><p class="aside">Gagnés ' + N(X.somme(X.serie(ids, "gagnes", js)) || 0) + " · perdus " + N(X.somme(X.serie(ids, "perdus", js)) || 0) + "</p>" + courbe([{ nom: "Abonnés", valeurs: b.serieAbonnes, couleur: couleur }], js, {}) + "</div>" +
      '<div class="bloc"><h3>Portée et vues, par jour</h3>' + courbe([{ nom: "Portée", valeurs: X.serie(ids, "reach", js), couleur: couleur }, { nom: "Vues", valeurs: X.serie(ids, "views", js), couleur: "#6B625A" }], js, { depuisZero: true }) + "</div>" +
      (lignesComptes ? '<div class="bloc"><h3>Par compte</h3><table><thead><tr><th>Compte</th><th class="n">Abonnés</th><th class="n">Gagnés</th><th class="n">Portée</th><th class="n">Interactions</th><th class="n">Engagement</th></tr></thead><tbody>' + lignesComptes + "</tbody></table></div>" : "") + "</section>");

    // 4. Meilleures publications
    if (pubs.length) {
      pages.push('<section class="page"><header><p class="sur">' + pubs.length + " publication" + (pubs.length > 1 ? "s" : "") + " sur la période, classées par interactions</p><h2>Meilleures publications</h2></header>" +
        '<div class="pubs">' + pubs.slice(0, 6).map(function (m, i) {
          var v = m.valeurs || {};
          return '<article class="pub"><div class="pub-image">' + (m.apercu ? '<img src="' + echap(m.apercu) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : "") + '<span class="rang">' + (i + 1) + "</span><em>" + echap((m.reseau === "facebook" ? "Facebook · " : "") + (X.GENRES[m.genre] || "")) + "</em></div>" +
            '<p class="pub-date">' + St.fmt(m.publie_le, { weekday: "long", day: "numeric", month: "long" }) + "</p>" +
            '<p class="pub-chiffre"><b>' + N(X.valeurDe(m, "total_interactions")) + "</b> interactions</p>" +
            '<p class="pub-detail">' + [v.reach != null ? N(v.reach) + " de portée" : null, v.likes != null ? N(v.likes) + " j'aime" : null, v.comments != null ? N(v.comments) + " commentaires" : null, v.saved != null ? N(v.saved) + " enregistrements" : null, v.shares != null ? N(v.shares) + " partages" : null, X.engagementDe(m) != null ? P(X.engagementDe(m)) + " d'engagement" : null].filter(Boolean).join(" · ") + "</p>" +
            (m.legende ? '<p class="pub-legende">' + echap(m.legende.slice(0, 140)) + (m.legende.length > 140 ? "…" : "") + "</p>" : "") + "</article>";
        }).join("") + "</div></section>");
    }

    // 5. Formats, public, meilleurs moments
    var au = X.T.audience.filter(function (x) { return igs.indexOf(x.compte_id) >= 0; }).map(function (x) { return x.valeurs || {}; });
    var fusion = function (cle) { var o = {}; au.forEach(function (x) { Object.keys(x[cle] || {}).forEach(function (k) { if (!/_total$/.test(k)) o[k] = (o[k] || 0) + (+x[cle][k] || 0); }); }); return o; };
    var age = fusion("age"), genre = fusion("gender"), villes = fusion("city"), totalG = (genre.f || 0) + (genre.m || 0) + (genre.u || 0);
    var grille = au.length ? X.grilleMoments(au) : null;
    var maj = function (t) { return String(t).replace(/(^|[\s,'-])([a-zà-ÿ])/g, function (_, x, l) { return x + l.toUpperCase(); }); };
    if (formats.length || Object.keys(age).length || grille) {
      var html = '<section class="page"><header><p class="sur">' + echap(periode) + "</p><h2>Formats et public</h2></header>";
      if (formats.length) html += '<div class="bloc"><h3>Par format</h3><p class="aside">moyennes par publication</p><table><thead><tr><th>Format</th><th class="n">Nombre</th><th class="n">Portée</th><th class="n">Vues</th><th class="n">Interactions</th><th class="n">Engagement</th></tr></thead><tbody>' +
        formats.map(function (f) { return "<tr><td>" + f.nom + '</td><td class="n">' + f.nb + '</td><td class="n">' + N(f.portee) + '</td><td class="n">' + N(f.vues) + '</td><td class="n">' + N(f.inter) + '</td><td class="n">' + P(f.eng) + "</td></tr>"; }).join("") + "</tbody></table></div>";
      if (Object.keys(age).length) {
        var villesTop = Object.keys(villes).map(function (k) { return [maj(k.split(",")[0]), villes[k]]; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 5);
        html += '<div class="deux"><div class="bloc"><h3>Âge</h3>' + (totalG ? '<p class="aside">Femmes ' + P((genre.f || 0) / totalG * 100) + " · Hommes " + P((genre.m || 0) / totalG * 100) + "</p>" : "") +
          barres(Object.keys(age).sort().map(function (k) { return [k + " ans", age[k]]; }), couleur) + "</div>" +
          '<div class="bloc"><h3>Villes</h3>' + barres(villesTop, couleur) + "</div></div>";
      }
      if (grille) {
        html += '<div class="bloc"><h3>Meilleurs moments pour publier</h3><p class="aside">quand les abonnés sont en ligne, heure de Paris</p><div class="moments"><span></span>' +
          [0, 3, 6, 9, 12, 15, 18, 21].map(function (h) { return '<small style="grid-column:span 3">' + h + " h</small>"; }).join("") +
          grille.lignes.map(function (l) { return "<small>" + l.jour + "</small>" + l.valeurs.map(function (v) { return '<i style="background:' + couleur + ";opacity:" + (0.06 + 0.94 * v / grille.max).toFixed(2) + '"></i>'; }).join(""); }).join("") + "</div>" +
          '<p class="conseil">Les meilleurs créneaux : <b>' + grille.meilleurs.map(function (m) { return m[1] + " " + m[2] + " h"; }).join(", ") + "</b>.</p></div>";
      }
      pages.push(html + "</section>");
    }

    // Pieds de page numérotés (sauf la couverture)
    var total = pages.length;
    pages = pages.map(function (p, i) { return i ? p.replace(/<\/section>$/, '<footer><span>' + echap(e.nom) + " · " + echap(periode) + "</span><span>" + echap(M.proprietaire) + " · " + (i + 1) + " / " + total + "</span></footer></section>") : p; });

    var css = "@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#fff}body{font:10pt/1.5 Geist,system-ui,sans-serif;color:#1E1A17;-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
      ".page{position:relative;width:210mm;height:297mm;padding:20mm 17mm 22mm;overflow:hidden;page-break-after:always;break-after:page;background:#fff}.page:last-child{page-break-after:auto;break-after:auto}" +
      "h1,h2,h3{font-family:'Bodoni Moda',Didot,Georgia,serif;font-weight:500;margin:0;letter-spacing:-.01em}h2{font-size:30pt;line-height:1.05;color:" + couleur + "}h3{font-size:13pt;margin-bottom:2mm}" +
      ".sur{margin:0 0 2mm;font:500 8.5pt 'Geist Mono',monospace;color:#6F665E;text-transform:uppercase;letter-spacing:.06em}.page>header{margin-bottom:9mm;padding-bottom:5mm;border-bottom:1.4pt solid " + couleur + "}" +
      ".aside{margin:-1mm 0 3mm;color:#6F665E;font-size:9pt}.vide{color:#6F665E}" +
      ".couverture{background:" + couleur + ";color:#fff;display:flex;flex-direction:column;justify-content:space-between;padding:22mm 20mm}" +
      ".couverture::before{content:'';position:absolute;right:-60mm;top:-40mm;width:190mm;height:190mm;border-radius:50%;background:" + teinte(vive === couleur ? "#ffffff" : vive, vive === couleur ? 0.07 : 0.35) + "}" +
      ".couv-logo{position:relative;display:grid;place-items:center;width:38mm;height:38mm;border-radius:50%;background:#fff;overflow:hidden;box-shadow:0 0 0 3mm " + teinte("#ffffff", 0.18) + "}.couv-logo img{width:78%;height:78%;object-fit:contain}.couv-logo b{font:500 26pt 'Bodoni Moda',serif;color:" + couleur + "}" +
      ".couv-titre{position:relative}.couv-titre .sur{color:" + teinte("#ffffff", 0.75) + ";font-size:10pt}.couv-titre h1{font-size:50pt;line-height:1;margin:4mm 0 6mm}.couv-titre p{margin:0;font-size:13pt}.couv-reseaux{margin-top:3mm!important;font-size:10pt!important;opacity:.8}" +
      ".couv-bas{position:relative;display:flex;align-items:center;gap:6mm;padding-top:7mm;border-top:.8pt solid " + teinte("#ffffff", 0.4) + ";font-size:9.5pt;line-height:1.45}.couv-bas img{height:13mm}" +
      ".tuiles{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm}.tuiles.quatre{grid-template-columns:repeat(4,1fr);gap:3mm}.tuiles.quatre .tuile{padding:4mm}.tuiles.quatre .tuile b{font-size:20pt}.tuile{display:grid;align-content:start;gap:.6mm;padding:5mm;border-radius:4mm;background:" + teinte(couleur, 0.06) + ";border:.6pt solid " + teinte(couleur, 0.18) + "}" +
      ".tuile span{font-size:9pt;color:#5F574F}.tuile b{font:500 24pt/1.1 'Bodoni Moda',serif;color:" + couleur + "}.tuile small{font-size:8pt;color:#6F665E}.comp em{font-style:normal;font-weight:600}" +
      "em.hausse{color:#2F7A4B;font-style:normal}em.baisse{color:#B3261E;font-style:normal}" +
      ".bilan{margin-top:8mm}.bilan p{margin:0 0 2.2mm;font-size:11pt;padding-left:5mm;border-left:1.2pt solid " + teinte(couleur, 0.5) + "}.bilan b{color:" + couleur + "}" +
      ".mot{position:relative;margin-top:8mm;padding:6mm 7mm;border-radius:4mm;background:#FBF8F3;border:.6pt solid #E7E0D5}.mot p{margin:0;font:italic 11.5pt/1.6 'Bodoni Moda',serif}.mot img{display:block;height:13mm;margin:3mm 0 0 auto}" +
      ".bloc{margin-bottom:8mm;break-inside:avoid}.courbe{display:block;width:100%;height:auto}.courbe text{font:7.5px 'Geist Mono',monospace;fill:#6F665E}.legende{margin:1mm 0 0;font-size:8.5pt;color:#5F574F;display:flex;gap:5mm}.legende i{display:inline-block;width:3mm;height:3mm;border-radius:1mm;margin-right:1.5mm;vertical-align:-.3mm}" +
      "table{width:100%;border-collapse:collapse;font-size:9pt}th{font-weight:500;color:#6F665E;text-align:left;padding:1.8mm 2mm;border-bottom:.8pt solid " + couleur + "}td{padding:2mm;border-bottom:.5pt solid #E7E0D5}.n{text-align:right;font-family:'Geist Mono',monospace;white-space:nowrap}td.n em{font-size:7.5pt}" +
      ".pubs{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm 5mm}.pub{break-inside:avoid}.pub-image{position:relative;aspect-ratio:4/5;border-radius:3mm;overflow:hidden;background:" + teinte(couleur, 0.08) + "}.pub-image img{width:100%;height:100%;object-fit:cover;display:block}" +
      ".rang{position:absolute;top:2.5mm;left:2.5mm;display:grid;place-items:center;width:7mm;height:7mm;border-radius:50%;background:" + couleur + ";color:#fff;font:600 9pt Geist,sans-serif}.pub-image em{position:absolute;left:2.5mm;bottom:2.5mm;font:500 7.5pt 'Geist Mono',monospace;font-style:normal;background:rgba(30,26,23,.72);color:#fff;padding:.5mm 2mm;border-radius:1.5mm}" +
      ".pub p{margin:0}.pub-date{margin-top:2mm!important;font:8pt 'Geist Mono',monospace;color:#6F665E}.pub-chiffre{font-size:9pt;color:#5F574F}.pub-chiffre b{font:500 16pt 'Bodoni Moda',serif;color:" + couleur + "}.pub-detail{font-size:8pt;color:#5F574F;line-height:1.4}.pub-legende{margin-top:1.5mm!important;font:italic 8.5pt/1.4 'Bodoni Moda',serif;color:#5F574F}" +
      ".deux{display:grid;grid-template-columns:1fr 1fr;gap:8mm}.barres{list-style:none;margin:0;padding:0;display:grid;gap:1.6mm}.barres li{display:grid;grid-template-columns:24mm 1fr 13mm;gap:2mm;align-items:center;font-size:8.5pt}.barres i{height:2.6mm;border-radius:2mm;background:#F4EFE7;overflow:hidden}.barres i b{display:block;height:100%;border-radius:2mm}.barres em{font-style:normal;text-align:right;font-family:'Geist Mono',monospace;color:#5F574F}" +
      ".moments{display:grid;grid-template-columns:9mm repeat(24,1fr);gap:.5mm;align-items:center}.moments small{font:7pt 'Geist Mono',monospace;color:#6F665E}.moments i{display:block;height:4.2mm;border-radius:.8mm}.conseil{margin:3mm 0 0;font-size:10pt}.conseil b{color:" + couleur + "}" +
      ".page>footer{position:absolute;left:17mm;right:17mm;bottom:10mm;display:flex;justify-content:space-between;padding-top:3mm;border-top:.5pt solid #E7E0D5;font:7.5pt 'Geist Mono',monospace;color:#6F665E}";
    return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>' + echap(nomFichier(e, n)) + '</title><link rel="stylesheet" href="' + absolue("assets/polices/polices.css") + '"><style>' + css + "</style></head><body>" + pages.join("") + "</body></html>";
  }

  // ---------- Rapport du mois (rubrique Rapports) : préparé par l'agent, envoyé par Lili ----------
  // r : ligne de rapports_mois. Chiffres figés (r.donnees) s'il a été envoyé, sinon ceux du moment (Lili).
  function bornesMois(mois) { var d = new Date(mois + "T12:00:00"), f = new Date(d.getFullYear(), d.getMonth() + 1, 0, 12); return { fin: St.iso(f), n: f.getDate() }; }
  function htmlMois(e, r) {
    var b = r.donnees ? { fin: r.donnees.fin, n: r.donnees.n } : bornesMois(r.mois);
    return St.stats.avec({ fin: b.fin, donnees: r.donnees || null }, function () { return rendre(e, b.n, "tous", r.mot || "", { mois: r.mois, le: r.envoye_le || null }); });
  }
  function nomMois(e, r) { return "Rapport " + e.nom + " - " + St.fmt(r.mois + "T12:00:00", { month: "long", year: "numeric" }); }
  St.rapportMois = {
    bornes: bornesMois,
    html: htmlMois,
    // Lili : les chiffres du moment (relus si besoin) ; cliente : ceux qu'elle a reçus
    imprimer: function (e, r) {
      var pret = r.donnees || !(St.estLili() || St.X.demo) ? Promise.resolve() : St.stats.charger();
      return pret.then(function () { imprimer(htmlMois(e, r), nomMois(e, r)); });
    },
    figer: function (e, r) {
      var b = bornesMois(r.mois);
      return St.stats.charger().then(function () { return Object.assign(St.stats.instantane(e.id, b.fin, b.n), { mois: r.mois }); });
    }
  };

  St.rapportStatsPdf = ouvrir;
  St.rapportStatsHtml = rendre;
})(window.Studio);

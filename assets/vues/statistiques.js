/* Statistiques Instagram et Facebook de toutes les clientes (03/12/2026), relevées toutes les heures chez Meta par la
   fonction « statistiques » et mises à jour en direct (temps réel Supabase).
   Pages : #statistiques?periode=7|30|90|180|365 (toutes les clientes ; onglets par cliente : &client=<slug>) et #<slug>/statistiques?periode&reseau (une cliente :
   chiffres clés comparés à la période d'avant, évolution, meilleures publications, formats, stories, public, meilleurs
   moments pour publier, concurrents, rapport du mois). Lili ; la cliente lit les mêmes chiffres de ses comptes (sans
   concurrents ni boutons de Lili) si Lili lui a ouvert ses statistiques (Réglages › Espace des clientes).
   En démonstration (?demo), chiffres fictifs calculés ici. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;
  var T = { charge: false, pret: false, chargeLe: 0, jours: [], medias: [], audience: [], concurrents: [], etat: {}, ecoute: null };
  var PERIODES = [[7, "7 jours"], [30, "30 jours"], [90, "90 jours"], [180, "6 mois"], [365, "1 an"]];
  var GENRES = { post: "Photo", carrousel: "Carrousel", reel: "Reel", video: "Vidéo", story: "Story" };
  var TRIS = [["total_interactions", "Interactions"], ["reach", "Portée"], ["views", "Vues"], ["saved", "Enregistrements"], ["shares", "Partages"], ["engagement", "Engagement"]];

  // ---------- Petits outils ----------
  var nf = new Intl.NumberFormat("fr-FR");
  function nombre(v) { if (v == null || isNaN(v)) return "—"; return Math.abs(v) >= 1e6 ? (Math.round(v / 1e5) / 10).toString().replace(".", ",") + " M" : Math.abs(v) >= 10000 ? (Math.round(v / 100) / 10).toString().replace(".", ",") + " k" : nf.format(Math.round(v)); }
  function pourcent(v) { return v == null || isNaN(v) ? "—" : (Math.round(v * 10) / 10).toString().replace(".", ",") + " %"; }
  function jourIso(d) { return St.iso(d); }
  function moins(jour, n) { var d = new Date(jour + "T12:00:00"); d.setDate(d.getDate() - n); return jourIso(d); }
  function ecart(a, b) {
    if (a == null || b == null || !b) return null;
    var p = (a - b) / Math.abs(b) * 100; if (!isFinite(p)) return null;
    return el("small", { class: "ecart " + (p > 0.5 ? "plus" : p < -0.5 ? "moins" : ""), title: "Par rapport à la période d'avant", text: (p > 0 ? "+" : "") + (Math.round(p * 10) / 10).toString().replace(".", ",") + " %" });
  }
  function comptesDe(espaceId, reseau) { return S.metaComptes.filter(function (c) { return c.espace_id && (!espaceId || c.espace_id === espaceId) && (!reseau || reseau === "tous" || c.reseau === reseau); }); }
  function periodeDe(r) { var p = +((r && r.query && r.query.periode) || 30); return [7, 30, 90, 180, 365].indexOf(p) >= 0 ? p : 30; }
  function engagementDe(m) { var v = m.valeurs || {}; return v.reach ? (+(v.total_interactions || 0)) / v.reach * 100 : null; }

  // ---------- Lecture des chiffres ----------
  function charger(force) {
    // Un relevé demandé pendant une lecture en cours (temps réel, « Actualiser ») est relu juste après :
    // sinon la page gardait les chiffres et le message d'erreur d'avant jusqu'au rechargement.
    if (T.charge) return force ? (T.suite = T.suite || T.encours.then(function () { T.suite = null; return charger(true); })) : T.encours;
    if (T.pret && !force && Date.now() - T.chargeLe < 5 * 60000) return Promise.resolve();
    if (St.X.demo) { demo(); T.pret = true; T.chargeLe = Date.now(); return Promise.resolve(); }
    T.charge = true;
    // Cliente (statistiques ouvertes par Lili) : ses comptes viennent de mes_comptes_stats(), sans jeton ni erreur
    // de Meta ; pas de concurrents (le travail de veille de Lili). La base ne lui rend que ses propres chiffres.
    var cliente = !St.estLili();
    var db = St.X.db, debut = moins(jourIso(new Date()), 740), debutPubs = moins(jourIso(new Date()), 740);
    return T.encours = Promise.all([
      db.from("stats_jours").select("compte_id, jour, valeurs").gte("jour", debut).order("jour").limit(30000),
      db.from("stats_medias").select("*").gte("publie_le", debutPubs).order("publie_le", { ascending: false }).limit(8000),
      db.from("stats_audience").select("*"),
      cliente ? Promise.resolve({ data: [] }) : db.from("stats_concurrents").select("*").order("cree_le"),
      cliente ? db.rpc("mes_comptes_stats") : db.from("meta_comptes").select("id, stats_le, stats_erreur, rattrapage_jour, rattrapage_fini")
    ]).then(function (r) {
      T.jours = r[0].data || []; T.medias = r[1].data || []; T.audience = r[2].data || []; T.concurrents = r[3].data || [];
      if (cliente) S.metaComptes = r[4].data || [];
      T.etat = {}; (r[4].data || []).forEach(function (c) { T.etat[c.id] = c; });
      T.pret = true; T.chargeLe = Date.now(); ecouter();
    }).catch(function () { T.pret = true; }).then(function () { T.charge = false; });
  }
  // Temps réel : chaque relevé de la fonction (toutes les heures, ou « Actualiser ») redessine la page ouverte
  function ecouter() {
    if (T.ecoute || !St.X.db || !St.X.db.channel) return;
    var attente = null;
    T.ecoute = St.X.db.channel("studio-statistiques")
      .on("postgres_changes", { event: "*", schema: "public", table: "stats_jours" }, recharger)
      .on("postgres_changes", { event: "*", schema: "public", table: "stats_medias" }, recharger).subscribe();
    function recharger() { clearTimeout(attente); attente = setTimeout(function () { charger(true).then(redessiner); }, 4000); }
  }
  function surPage() { return S.route && (S.route.nom === "statistiques" || (S.route.nom === "client" && /\/statistiques/.test(location.hash))); }
  function redessiner() { if (surPage() && !St.enSaisie()) St.dessiner(false); }
  setInterval(function () { if (surPage() && !document.hidden) charger(true).then(redessiner); }, 10 * 60000);

  // Série par jour (somme des comptes ; abonnés : dernière valeur connue de chaque compte)
  function serie(ids, cle, jours) {
    var par = {}; T.jours.forEach(function (j) { if (ids.indexOf(j.compte_id) >= 0) (par[j.compte_id] = par[j.compte_id] || {})[j.jour] = j.valeurs || {}; });
    if (cle === "abonnes") {
      return jours.map(function (jour) {
        var total = null;
        ids.forEach(function (id) {
          var p = par[id] || {}, v = null, ks = Object.keys(p).filter(function (k) { return k <= jour && p[k].abonnes != null; }).sort();
          if (ks.length) v = +p[ks[ks.length - 1]].abonnes;
          if (v != null) total = (total || 0) + v;
        });
        return total;
      });
    }
    return jours.map(function (jour) { var t = null; ids.forEach(function (id) { var v = ((par[id] || {})[jour] || {})[cle]; if (v != null && !isNaN(v)) t = (t || 0) + (+v); }); return t; });
  }
  // T.fin : dernier jour d'un rapport du mois (avec()) ; sinon aujourd'hui
  function joursPeriode(n, decalage) { var fin = moins(T.fin || jourIso(new Date()), decalage || 0); return Array.from({ length: n }, function (_, i) { return moins(fin, n - 1 - i); }); }
  function somme(a) { return a.reduce(function (s, v) { return v == null ? s : (s || 0) + v; }, null); }
  function dernier(a) { for (var i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; }
  // Rapport d'un mois : calculs arrêtés au dernier jour du mois (o.fin), sur les chiffres en mémoire ou sur ceux
  // figés à l'envoi (o.donnees : ce que lit la cliente, qui n'a pas accès aux tables des statistiques).
  function avec(o, fn) {
    var avant = { fin: T.fin, jours: T.jours, medias: T.medias, audience: T.audience, comptes: S.metaComptes };
    T.fin = o.fin || null;
    if (o.donnees) { T.jours = o.donnees.jours || []; T.medias = o.donnees.medias || []; T.audience = o.donnees.audience || []; S.metaComptes = o.donnees.comptes || []; }
    try { return fn(); } finally { T.fin = avant.fin; T.jours = avant.jours; T.medias = avant.medias; T.audience = avant.audience; S.metaComptes = avant.comptes; }
  }
  // Les chiffres d'un mois d'une cliente, figés pour elle : le mois, le mois d'avant (comparaisons) et de quoi
  // retrouver le nombre d'abonnés du premier jour.
  function instantane(espaceId, fin, n) {
    var comptes = comptesDe(espaceId), ids = comptes.map(function (c) { return c.id; }), depuis = moins(fin, 3 * n), debutPubs = moins(fin, 2 * n);
    return { fin: fin, n: n,
      comptes: comptes.map(function (c) { return { id: c.id, espace_id: c.espace_id, reseau: c.reseau, nom: c.nom, identifiant: c.identifiant }; }),
      jours: T.jours.filter(function (j) { return ids.indexOf(j.compte_id) >= 0 && j.jour >= depuis && j.jour <= fin; }),
      medias: T.medias.filter(function (m) { var j = m.publie_le ? jourIso(new Date(m.publie_le)) : ""; return ids.indexOf(m.compte_id) >= 0 && j > debutPubs && j <= fin; })
        .map(function (m) { return { id: m.id, compte_id: m.compte_id, reseau: m.reseau, genre: m.genre, publie_le: m.publie_le, legende: m.legende ? String(m.legende).slice(0, 300) : null, apercu: m.apercu, valeurs: m.valeurs }; }),
      audience: T.audience.filter(function (a) { return ids.indexOf(a.compte_id) >= 0; }).map(function (a) { return { compte_id: a.compte_id, valeurs: a.valeurs }; }) };
  }
  function bilan(ids, n, decalage) {
    var js = joursPeriode(n, decalage), ab = serie(ids, "abonnes", js);
    var pubs = T.medias.filter(function (m) { return ids.indexOf(m.compte_id) >= 0 && m.genre !== "story" && m.publie_le && St.iso(new Date(m.publie_le)) >= js[0] && St.iso(new Date(m.publie_le)) <= js[js.length - 1]; });
    var rp = pubs.reduce(function (s, m) { return s + (+(m.valeurs || {}).reach || 0); }, 0), ip = pubs.reduce(function (s, m) { return s + (+(m.valeurs || {}).total_interactions || 0); }, 0);
    var reach = somme(serie(ids, "reach", js)), inter = somme(serie(ids, "total_interactions", js));
    return { abonnes: dernier(ab), net: (somme(serie(ids, "gagnes", js)) || 0) - (somme(serie(ids, "perdus", js)) || 0), reach: reach, views: somme(serie(ids, "views", js)),
      interactions: inter, engagement: rp ? ip / rp * 100 : reach ? (inter || 0) / reach * 100 : null, clics: somme(serie(ids, "profile_links_taps", js)), publications: pubs.length, serieAbonnes: ab, jours: js };
  }

  // ---------- Dessins ----------
  function graphe(series, jours, o) {
    o = o || {};
    var L = 640, H = 190, g = 34, toutes = [].concat.apply([], series.map(function (s) { return s.valeurs; })).filter(function (v) { return v != null; });
    if (toutes.length < 2) return el("p", { class: "aside", text: "Pas encore assez de jours relevés pour tracer une courbe." });
    var min = o.depuisZero ? 0 : Math.min.apply(null, toutes), max = Math.max.apply(null, toutes); if (max === min) max = min + 1;
    var x = function (i) { return g + i * (L - g - 8) / Math.max(1, jours.length - 1); }, y = function (v) { return H - 22 - (v - min) / (max - min) * (H - 40); };
    var svg = '<svg viewBox="0 0 ' + L + ' ' + H + '" class="graphe" role="img" aria-label="' + (o.titre || "Évolution") + '">';
    [0, 0.5, 1].forEach(function (t) { var v = min + (max - min) * t, yy = y(v).toFixed(1); svg += '<line x1="' + g + '" x2="' + (L - 8) + '" y1="' + yy + '" y2="' + yy + '" class="graphe-grille"/><text x="' + (g - 6) + '" y="' + (+yy + 4) + '" text-anchor="end" class="graphe-texte">' + nombre(v) + "</text>"; });
    [0, Math.floor((jours.length - 1) / 2), jours.length - 1].forEach(function (i) { svg += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle" class="graphe-texte">' + St.fmt(jours[i] + "T12:00:00", { day: "numeric", month: "short" }) + "</text>"; });
    series.forEach(function (s, k) {
      var pts = s.valeurs.map(function (v, i) { return v == null ? null : [x(i), y(v)]; }).filter(Boolean); if (pts.length < 2) return;
      var ligne = pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
      if (k === 0) svg += '<polygon points="' + pts[0][0].toFixed(1) + "," + (H - 22) + " " + ligne + " " + pts[pts.length - 1][0].toFixed(1) + "," + (H - 22) + '" fill="' + s.couleur + '" opacity=".08"/>';
      svg += '<polyline fill="none" stroke="' + s.couleur + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"' + (k ? ' stroke-dasharray="5 4"' : "") + ' points="' + ligne + '"/>';
    });
    svg += "</svg>";
    return el("div", { class: "graphe-zone" }, [el("div", { html: svg }), series.length > 1 ? el("p", { class: "graphe-legende" }, series.map(function (s, k) { return el("span", {}, [el("i", { style: { background: s.couleur, opacity: k ? 0.7 : 1 } }), s.nom]); })) : null]);
  }
  function courbeMini(valeurs, couleur) {
    var v = valeurs.filter(function (x) { return x != null; }); if (v.length < 2) return null;
    var min = Math.min.apply(null, v), max = Math.max.apply(null, v), l = 110, h = 32, pas = l / (valeurs.length - 1);
    var pts = valeurs.map(function (x, i) { return x == null ? null : (i * pas).toFixed(1) + "," + (h - 3 - (max === min ? (h - 6) / 2 : (x - min) / (max - min) * (h - 6))).toFixed(1); }).filter(Boolean).join(" ");
    return el("span", { class: "courbe", html: '<svg viewBox="0 0 ' + l + " " + h + '" width="' + l + '" height="' + h + '" aria-hidden="true"><polyline fill="none" stroke="' + couleur + '" stroke-width="1.8" stroke-linejoin="round" points="' + pts + '"/></svg>' });
  }
  function barres(lignes, couleur) {
    var max = Math.max.apply(null, lignes.map(function (l) { return l[1]; }).concat([1]));
    return el("ul", { class: "barres" }, lignes.map(function (l) {
      return el("li", {}, [el("span", { class: "barres-nom", text: l[0] }), el("span", { class: "barres-piste" }, [el("i", { style: { width: Math.max(2, l[1] / max * 100) + "%", background: couleur } })]), el("b", { text: l[2] || nombre(l[1]) })]);
    }));
  }
  function tuile(nom, valeur, avant, aide, fmt) {
    return el("div", { class: "chiffre stat-tuile" }, [el("span", { text: nom }), el("b", { text: (fmt || nombre)(valeur) }), el("small", {}, [aide || "", ecart(valeur, avant)])]);
  }
  function apercu(m) {
    return m.apercu ? el("img", { src: m.apercu, alt: "", loading: "lazy", referrerpolicy: "no-referrer", onerror: function (ev) { ev.target.replaceWith(el("span", { class: "stat-sans-image", text: GENRES[m.genre] || "" })); } })
      : el("span", { class: "stat-sans-image", text: (m.legende || GENRES[m.genre] || "").slice(0, 60) });
  }
  function carteMedia(m, cle) {
    var v = m.valeurs || {}, eng = engagementDe(m);
    return el("a", { class: "stat-media", href: m.lien || "#", target: "_blank", rel: "noopener", title: "Voir le détail",
      onclick: function (ev) { if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); ouvrirMedia(m); } }, [
      el("span", { class: "stat-media-image" }, [apercu(m), el("em", { text: (m.reseau === "facebook" ? "Facebook · " : "") + (GENRES[m.genre] || m.genre) })]),
      el("span", { class: "stat-media-date", text: m.publie_le ? St.fmt(m.publie_le, { day: "numeric", month: "short" }) : "" }),
      el("span", { class: "stat-media-chiffres" }, [
        el("span", {}, [el("b", { text: cle === "engagement" ? pourcent(eng) : nombre(v[cle] != null ? v[cle] : v.total_interactions) }), el("small", { text: (TRIS.filter(function (t) { return t[0] === cle; })[0] || [0, "Interactions"])[1] })]),
        el("span", { class: "stat-media-detail", text: [v.reach != null ? nombre(v.reach) + " portée" : null, v.likes != null ? nombre(v.likes) + " j'aime" : null, v.comments != null ? nombre(v.comments) + " comm." : null,
          v.saved != null ? nombre(v.saved) + " enreg." : null, v.shares != null ? nombre(v.shares) + " partages" : null].filter(Boolean).join(" · ") })])
    ]);
  }
  // ---------- Fiche d'une publication (clic sur une carte) ----------
  // Tout ce que Meta donne sur la publication, comparé à la moyenne du même compte (90 jours, même famille :
  // stories entre elles, publications entre elles), son rang sur la période et la part de ses abonnés touchés.
  var METRIQUES = [["reach", "Portée", "comptes touchés"], ["views", "Vues", "affichages, revues comprises"], ["total_interactions", "Interactions", "j'aime, commentaires, enregistrements, partages"],
    ["engagement", "Engagement", "interactions / portée"], ["likes", "J'aime"], ["comments", "Commentaires"], ["saved", "Enregistrements"], ["shares", "Partages"],
    ["profile_visits", "Visites du profil", "depuis cette publication"], ["follows", "Nouveaux abonnés", "venus de cette publication"],
    ["ig_reels_avg_watch_time", "Visionnage moyen", "par vue"], ["replies", "Réponses", "messages reçus"]];
  function valeurDe(m, k) { if (k === "engagement") return engagementDe(m); var v = (m.valeurs || {})[k]; return v == null || isNaN(v) ? null : +v; }
  function formatDe(k, v) { return k === "engagement" ? pourcent(v) : k === "ig_reels_avg_watch_time" ? (v == null ? "—" : (Math.round(v / 100) / 10).toString().replace(".", ",") + " s") : nombre(v); }
  function abonnesAu(compteId, jour) {
    var l = T.jours.filter(function (j) { return j.compte_id === compteId && j.jour <= jour && (j.valeurs || {}).abonnes != null; });
    return l.length ? +l[l.length - 1].valeurs.abonnes : null;
  }
  function ouvrirMedia(m) {
    var story = m.genre === "story", e = St.espace(m.espace_id), compte = S.metaComptes.filter(function (c) { return c.id === m.compte_id; })[0] || {};
    var debut = moins(jourIso(new Date()), 90), jourPub = m.publie_le ? St.iso(new Date(m.publie_le)) : null;
    var pairs = T.medias.filter(function (x) { return x.compte_id === m.compte_id && (x.genre === "story") === story && x.publie_le && St.iso(new Date(x.publie_le)) >= debut; });
    var moyenne = function (k) { var l = pairs.map(function (x) { return valeurDe(x, k); }).filter(function (v) { return v != null; }); return l.length > 1 ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : null; };
    var compare = function (v, moy) {
      if (v == null || moy == null || !moy) return null;
      var d = (v - moy) / moy * 100, txt = Math.abs(d) < 5 ? "dans la moyenne" : (d > 0 ? "+" : "−") + Math.round(Math.abs(d)) + " % par rapport à la moyenne";
      return el("em", { class: "fiche-ecart " + (Math.abs(d) < 5 ? "" : d > 0 ? "hausse" : "baisse"), text: txt });
    };
    var tuiles = METRIQUES.filter(function (k) { return valeurDe(m, k[0]) != null; }).map(function (k) {
      var v = valeurDe(m, k[0]);
      return el("div", { class: "fiche-tuile" }, [el("span", { text: k[1] }), el("b", { text: formatDe(k[0], v) }), compare(v, moyenne(k[0])), k[2] ? el("small", { text: k[2] }) : null]);
    });
    // Rang parmi les publications du compte sur 90 jours, par interactions
    var faits = [];
    if (!story && pairs.length > 2) {
      var tries = pairs.slice().sort(function (a, b) { return (valeurDe(b, "total_interactions") || 0) - (valeurDe(a, "total_interactions") || 0); });
      var rang = tries.indexOf(m) + 1;
      if (rang) faits.push(rang === 1 ? "La publication la plus forte du compte sur les 90 derniers jours." : rang + "e publication sur " + tries.length + " ces 90 derniers jours, par interactions.");
    }
    var ab = jourPub ? abonnesAu(m.compte_id, jourPub) : null, portee = valeurDe(m, "reach");
    if (ab && portee != null) faits.push("Portée égale à " + pourcent(portee / ab * 100) + " des " + nombre(ab) + " abonnés du jour de publication" + (portee > ab ? " : elle a touché au-delà de la communauté." : "."));
    var v = m.valeurs || {}, nv = v.navigation || {};
    var repartition = [["J'aime", v.likes], ["Commentaires", v.comments], ["Enregistrements", v.saved], ["Partages", v.shares]].filter(function (x) { return x[1] != null && x[1] > 0; });
    var navigation = [["Passées à la suivante", nv.tap_forward], ["Revenues en arrière", nv.tap_back], ["Sorties", nv.tap_exit], ["Glissées au compte suivant", nv.swipe_forward]].filter(function (x) { return x[1] != null; });
    var couleur = (e && St.foncee(e.couleur)) || "#1E1A17";
    var pub = m.lien ? (S.publications || []).filter(function (p) { return p.lien_en_ligne && p.lien_en_ligne === m.lien; })[0] : null;
    var reseau = m.reseau === "facebook" ? "Facebook" : "Instagram";
    St.fenetre({ classe: "large fiche-media", fermerDehors: true, titre: (GENRES[m.genre] || "Publication") + " du " + (m.publie_le ? St.fmt(m.publie_le, { day: "numeric", month: "long", year: "numeric" }) : "—"),
      sous: [e ? e.nom : null, reseau + (compte.identifiant ? " · @" + compte.identifiant : compte.nom ? " · " + compte.nom : ""), m.publie_le ? St.fmt(m.publie_le, { weekday: "long" }) + " à " + St.hm(m.publie_le).replace(":", " h ") : null].filter(Boolean).join(" · "),
      corps: [el("div", { class: "fiche-media-grille", style: { "--c": couleur } }, [
        el("div", { class: "fiche-media-image" + (story ? " story" : "") }, [apercu(m)]),
        el("div", { class: "fiche-media-infos" }, [
          el("div", { class: "fiche-tuiles" }, tuiles.length ? tuiles : [el("p", { class: "aside", text: "Meta n'a pas encore donné de chiffres pour cette publication." })]),
          faits.length ? el("ul", { class: "fiche-faits" }, faits.map(function (f) { return el("li", { text: f }); })) : null,
          repartition.length ? el("div", {}, [el("h3", { text: "Répartition des interactions" }), barres(repartition, couleur)]) : null,
          navigation.length ? el("div", {}, [el("h3", { text: "Comment la story a été regardée" }), barres(navigation, couleur)]) : null,
          m.legende ? el("div", {}, [el("h3", { text: "Légende" }), el("p", { class: "fiche-legende", text: m.legende || "" })]) : null,
          el("p", { class: "aside", text: "Moyennes calculées sur " + pairs.length + " " + (story ? "stories" : "publications") + " du même compte (90 derniers jours). Chiffres relevés chez Meta" + (m.maj_le ? " le " + St.fmt(m.maj_le, { day: "numeric", month: "short" }) + " à " + St.hm(m.maj_le) : "") + "." })])])],
      actions: [pub ? { texte: "Ouvrir dans le studio", action: function (f) { f(); location.hash = "#p/" + pub.id; } } : null,
        m.lien && m.lien !== "#" ? { texte: "Voir sur " + reseau, action: function () { window.open(m.lien, "_blank", "noopener"); } } : null,
        { texte: "Fermer", principal: true, action: function (f) { f(); } }].filter(Boolean) });
  }
  St.ouvrirStatMedia = ouvrirMedia;

  function enTete(titre, phrase) { return el("header", { class: "stat-entete" }, [el("h2", { text: titre }), phrase ? el("p", { class: "aside", text: phrase }) : null]); }
  function puces(liste, actif, lien) {
    return el("div", { class: "puces-filtre stat-puces" }, liste.map(function (p) { return el("a", { class: "puce" + (String(p[0]) === String(actif) ? " active" : ""), href: lien(p[0]), text: p[1] }); }));
  }
  function dernierReleve(ids) {
    var d = ids.map(function (id) { return (T.etat[id] || {}).stats_le; }).filter(Boolean).sort().pop();
    var err = ids.map(function (id) { return (T.etat[id] || {}).stats_erreur; }).filter(Boolean)[0];
    // Historique repris chez Meta : en cours tant qu'un compte n'a pas fini (quelques semaines de plus à chaque heure)
    var enCours = ids.filter(function (id) { var x = T.etat[id] || {}; return x.stats_le && !x.rattrapage_fini; });
    var depuis = enCours.map(function (id) { return T.etat[id].rattrapage_jour; }).filter(Boolean).sort().pop();
    var histo = enCours.length ? " · Récupération de l'historique en cours" + (depuis ? " (jusqu'au " + St.fmt(new Date(depuis + "T12:00:00"), { day: "numeric", month: "long", year: "numeric" }) + " pour l'instant)" : "") : "";
    return [(d ? "Dernier relevé " + St.ilya(d) : St.X.demo ? "Chiffres de démonstration" : "Premier relevé dans moins d'une heure") + histo, err ? el("span", { class: "alerte-texte", text: " · Meta : " + err }) : null];
  }
  function actualiser(espaceId) {
    return function (ev) {
      var b = ev.currentTarget; b.disabled = true; b.classList.add("tourne");
      var p = St.X.demo ? new Promise(function (r) { setTimeout(r, 600); }) : St.appel("statistiques", { action: "actualiser", espace_id: espaceId || null });
      Promise.resolve(p).then(function () { return charger(true); }).then(function () { St.signaler("Statistiques à jour"); }, function (e) { St.signaler(e.message, true); }).then(function () { St.dessiner(false); });
    };
  }
  function attente() { return el("p", { class: "aside", text: "Lecture des statistiques…" }); }
  function sansCompte(espace) {
    return St.vide(espace ? "Aucun compte Instagram ou Facebook n'est associé à " + espace.nom + "." : "Aucun compte Instagram ou Facebook n'est encore associé à vos clientes.",
      el("a", { class: "btn-plein", href: "#reglages?onglet=reseaux", text: "Relier Instagram et Facebook" }));
  }

  // ======================================================================
  // Toutes les clientes
  // ======================================================================
  // Onglets « Toutes les clientes » + une par cliente (comme la page Réponses) : #statistiques?client=<slug>
  function ongletsClientes(clientes, actif, n) {
    if (clientes.length < 2) return null;
    return el("div", { class: "puces-filtre stat-clientes", role: "tablist", "aria-label": "Clientes" }, [
      el("a", { class: "puce" + (actif ? "" : " active"), href: "#statistiques?periode=" + n, text: "Toutes les clientes" })].concat(clientes.map(function (e) {
      return el("a", { class: "puce" + (actif && actif.id === e.id ? " active" : ""), href: "#statistiques?client=" + e.slug + "&periode=" + n, text: e.nom });
    })));
  }
  V.statistiques = function (r) {
    var n = periodeDe(r), page = el("div", { class: "stat-page" });
    var comptes = comptesDe(null), ids = comptes.map(function (c) { return c.id; });
    var clientes = St.espacesActifs().filter(function (e) { return comptesDe(e.id).length; });
    var choisie = r.query && r.query.client ? clientes.filter(function (e) { return e.slug === r.query.client; })[0] : null;
    if (choisie) {
      page.appendChild(St.entete(null, "Statistiques", "Instagram et Facebook de " + choisie.nom + ", relevés toutes les heures."));
      page.appendChild(ongletsClientes(clientes, choisie, n));
      page.appendChild(V.rub_statistiques(r, choisie, { global: true }));
      return page;
    }
    page.appendChild(St.entete(null, "Statistiques", "Instagram et Facebook de toutes vos clientes, relevés toutes les heures.",
      comptes.length ? [el("button", { type: "button", class: "btn-texte mx-actualiser", title: "Relever tout de suite", onclick: actualiser(null) }, [St.icone("rafraichir"), "Actualiser"])] : null));
    if (!comptes.length) { page.appendChild(sansCompte()); return page; }
    page.appendChild(ongletsClientes(clientes, null, n));
    if (!T.pret) { charger().then(redessiner); page.appendChild(attente()); return page; }
    charger().then(function () { if (Date.now() - T.chargeLe < 1000) redessiner(); });
    page.appendChild(el("div", { class: "stat-barre" }, [puces(PERIODES, n, function (p) { return "#statistiques?periode=" + p; }), el("small", { class: "aside" }, dernierReleve(ids))]));
    var b = bilan(ids, n), a = bilan(ids, n, n);
    page.appendChild(el("div", { class: "chiffres stat-tuiles" }, [
      tuile("Abonnés", b.abonnes, a.abonnes, (b.net >= 0 ? "+" : "") + nombre(b.net) + " sur la période"), tuile("Portée", b.reach, a.reach, "comptes touchés"),
      tuile("Vues", b.views, a.views), tuile("Interactions", b.interactions, a.interactions), tuile("Engagement", b.engagement, a.engagement, "interactions / portée", pourcent)]));
    page.appendChild(el("section", { class: "bloc" }, [el("header", {}, [el("h2", { text: "Par cliente" })]), el("div", { class: "table-defile" }, [el("table", { class: "table-chiffres stat-table" }, [
      el("thead", {}, [el("tr", {}, ["Cliente", "Abonnés", "Gagnés", "Portée", "Vues", "Interactions", "Engagement", "Évolution"].map(function (t, i) { return el("th", { class: i ? "n" : "", text: t }); }))]),
      el("tbody", {}, clientes.map(function (e) {
        var cids = comptesDe(e.id).map(function (c) { return c.id; }), x = bilan(cids, n), y = bilan(cids, n, n);
        return el("tr", { class: "cliquable", onclick: function () { location.hash = "#statistiques?client=" + e.slug + "&periode=" + n; } }, [
          el("td", {}, [el("a", { class: "stat-cliente", href: "#statistiques?client=" + e.slug + "&periode=" + n }, [St.logoEspace(e, "petit"), el("span", { text: e.nom }), St.pastillesReseaux ? St.pastillesReseaux(comptesDe(e.id).map(function (c) { return c.reseau; })) : null])]),
          el("td", { class: "n" }, [nombre(x.abonnes)]), el("td", { class: "n" }, [(x.net > 0 ? "+" : "") + nombre(x.net)]),
          el("td", { class: "n" }, [nombre(x.reach), ecart(x.reach, y.reach)]), el("td", { class: "n" }, [nombre(x.views), ecart(x.views, y.views)]),
          el("td", { class: "n" }, [nombre(x.interactions), ecart(x.interactions, y.interactions)]), el("td", { class: "n" }, [pourcent(x.engagement)]),
          el("td", { class: "n" }, [courbeMini(x.serieAbonnes, St.foncee(e.couleur) || "#1E1A17")])]);
      }))])])]));
    var debut = joursPeriode(n)[0];
    var top = T.medias.filter(function (m) { return ids.indexOf(m.compte_id) >= 0 && m.genre !== "story" && m.publie_le && St.iso(new Date(m.publie_le)) >= debut; })
      .sort(function (x, y) { return (+(y.valeurs || {}).total_interactions || 0) - (+(x.valeurs || {}).total_interactions || 0); }).slice(0, 8);
    if (top.length) page.appendChild(el("section", { class: "bloc" }, [el("header", {}, [el("h2", { text: "Meilleures publications" }), el("small", { class: "aside", text: "toutes clientes, par interactions" })]),
      el("div", { class: "stat-medias" }, top.map(function (m) { var e = St.espace(m.espace_id); var c = carteMedia(m, "total_interactions"); if (e) c.insertBefore(el("span", { class: "stat-media-cliente", style: { "--c": St.foncee(e.couleur) }, text: e.nom }), c.firstChild); return c; }))]));
    return page;
  };

  // ======================================================================
  // Une cliente
  // ======================================================================
  // Vue par la cliente (#statistiques, interrupteur de Lili) : mêmes chiffres, sans Actualiser, ni rapport à
  // préparer, ni concurrents.
  // o.global : affichée dans la page Statistiques, sous les onglets des clientes (#statistiques?client=<slug>)
  V.rub_statistiques = function (r, e, o) {
    var global = !!(o && o.global);
    var lili = St.estLili(), n = periodeDe(r), res = (r.query && r.query.reseau) || "tous", zone = el("div", { class: "stat-page" });
    if (!lili) zone.appendChild(St.entete(null, "Statistiques", "Instagram et Facebook de " + e.nom + ", relevés toutes les heures."));
    if (!lili && !T.pret) { charger().then(redessiner); zone.appendChild(attente()); return zone; }
    var tous = comptesDe(e.id), reseaux = Array.from(new Set(tous.map(function (c) { return c.reseau; })));
    if (!tous.length) { zone.appendChild(lili ? sansCompte(e) : St.vide("Vos statistiques arrivent bientôt : " + ((window.MARQUE || {}).proprietaire || "votre community manager") + " relie vos comptes Instagram et Facebook.")); return zone; }
    if (!T.pret) { charger().then(redessiner); zone.appendChild(attente()); return zone; }
    charger();
    var comptes = comptesDe(e.id, res), ids = comptes.map(function (c) { return c.id; }), igs = comptes.filter(function (c) { return c.reseau === "instagram"; }).map(function (c) { return c.id; });
    var couleur = St.foncee(e.couleur) || "#1E1A17", lien = function (o) { var q = Object.assign({ periode: n, reseau: res }, o); return (global ? "#statistiques?client=" + e.slug + "&" : lili ? "#" + e.slug + "/statistiques?" : "#statistiques?") + "periode=" + q.periode + (q.reseau !== "tous" ? "&reseau=" + q.reseau : ""); };
    zone.appendChild(el("div", { class: "stat-barre" }, [
      puces(PERIODES, n, function (p) { return lien({ periode: p }); }),
      reseaux.length > 1 ? puces([["tous", "Tous les réseaux"]].concat(reseaux.map(function (x) { return [x, (St.RESEAUX[x] || {}).nom || x]; })), res, function (x) { return lien({ reseau: x }); }) : null,
      el("span", { class: "espace" }),
      el("small", { class: "aside" }, dernierReleve(ids)),
      lili ? el("button", { type: "button", class: "btn-texte mx-actualiser", onclick: actualiser(e.id) }, [St.icone("rafraichir"), "Actualiser"]) : null,
      lili ? el("button", { type: "button", class: "btn-texte", title: "Rapport aux couleurs de la cliente, sur la période choisie", onclick: function () { if (St.rapportStatsPdf) St.rapportStatsPdf(e, n, res); } }, [St.icone("imprimer"), "Rapport PDF"]) : null,
      lili ? el("button", { type: "button", class: "btn-texte", title: "Prépare le rapport du mois dernier dans Rapports (interne tant que vous ne le partagez pas)", onclick: function (ev) { rapportDuMois(e, ev.currentTarget); } }, [St.icone("rapports"), "Rapport du mois"]) : null]));

    // Chiffres clés
    var b = bilan(ids, n), a = bilan(ids, n, n);
    zone.appendChild(el("div", { class: "chiffres stat-tuiles" }, [
      tuile("Abonnés", b.abonnes, a.abonnes, (b.net >= 0 ? "+" : "") + nombre(b.net) + " sur la période"), tuile("Portée", b.reach, a.reach, "comptes touchés"), tuile("Vues", b.views, a.views),
      tuile("Interactions", b.interactions, a.interactions), tuile("Engagement", b.engagement, a.engagement, "interactions / portée", pourcent),
      tuile("Clics sur le lien", b.clics, a.clics, "lien de la bio, boutons"), tuile("Publications", b.publications, a.publications, "sur la période")]));

    // Évolution
    var js = b.jours;
    zone.appendChild(el("div", { class: "stat-deux" }, [
      el("section", { class: "bloc" }, [enTete("Abonnés", "Gagnés " + nombre(somme(serie(ids, "gagnes", js)) || 0) + " · perdus " + nombre(somme(serie(ids, "perdus", js)) || 0)), graphe([{ nom: "Abonnés", valeurs: b.serieAbonnes, couleur: couleur }], js, { titre: "Abonnés" })]),
      el("section", { class: "bloc" }, [enTete("Portée et vues", "par jour"), graphe([{ nom: "Portée", valeurs: serie(ids, "reach", js), couleur: couleur }, { nom: "Vues", valeurs: serie(ids, "views", js), couleur: "#6B625A" }], js, { titre: "Portée et vues", depuisZero: true })])]));

    // Meilleures publications
    var tri = (r.query && r.query.tri) || "total_interactions"; if (!TRIS.some(function (t) { return t[0] === tri; })) tri = "total_interactions";
    var pubs = T.medias.filter(function (m) { return ids.indexOf(m.compte_id) >= 0 && m.genre !== "story" && m.publie_le && St.iso(new Date(m.publie_le)) >= js[0]; });
    var val = function (m) { return tri === "engagement" ? (engagementDe(m) || 0) : (+(m.valeurs || {})[tri] || 0); };
    var choixTri = el("select", { "aria-label": "Classer par", onchange: function (ev) { location.hash = lien({}) + "&tri=" + ev.target.value; } }, TRIS.map(function (t) { return el("option", { value: t[0], selected: t[0] === tri, text: "Classer par : " + t[1] }); }));
    zone.appendChild(el("section", { class: "bloc" }, [el("header", {}, [el("h2", { text: "Meilleures publications" }), el("small", { class: "aside", text: pubs.length + " sur la période" }), el("span", { class: "espace" }), choixTri]),
      pubs.length ? el("div", { class: "stat-medias" }, pubs.sort(function (x, y) { return val(y) - val(x); }).slice(0, 12).map(function (m) { return carteMedia(m, tri); })) : el("p", { class: "aside", text: "Aucune publication sur la période." })]));

    // Par format
    var formats = ["post", "carrousel", "reel", "video", "story"].map(function (g) {
      var ms = T.medias.filter(function (m) { return ids.indexOf(m.compte_id) >= 0 && m.genre === g && m.publie_le && St.iso(new Date(m.publie_le)) >= js[0]; });
      if (!ms.length) return null;
      var moy = function (k) { return ms.reduce(function (s, m) { return s + (+(m.valeurs || {})[k] || 0); }, 0) / ms.length; };
      var r_ = ms.reduce(function (s, m) { return s + (+(m.valeurs || {}).reach || 0); }, 0), i_ = ms.reduce(function (s, m) { return s + (+(m.valeurs || {}).total_interactions || 0); }, 0);
      return [GENRES[g], ms.length, moy("reach"), moy("views"), moy("total_interactions"), r_ ? i_ / r_ * 100 : null];
    }).filter(Boolean);
    var stories = T.medias.filter(function (m) { return ids.indexOf(m.compte_id) >= 0 && m.genre === "story" && m.publie_le && St.iso(new Date(m.publie_le)) >= moins(jourIso(new Date()), 13); });
    zone.appendChild(el("div", { class: "stat-deux" }, [
      el("section", { class: "bloc" }, [enTete("Par format", "moyennes par publication"), formats.length ? el("div", { class: "table-defile" }, [el("table", { class: "table-chiffres" }, [
        el("thead", {}, [el("tr", {}, ["Format", "Nombre", "Portée", "Vues", "Interactions", "Engagement"].map(function (t, i) { return el("th", { class: i ? "n" : "", text: t }); }))]),
        el("tbody", {}, formats.map(function (f) { return el("tr", {}, [el("td", { text: f[0] }), el("td", { class: "n", text: String(f[1]) }), el("td", { class: "n", text: nombre(f[2]) }), el("td", { class: "n", text: nombre(f[3]) }), el("td", { class: "n", text: nombre(f[4]) }), el("td", { class: "n", text: pourcent(f[5]) })]); }))])])
        : el("p", { class: "aside", text: "Rien sur la période." })]),
      el("section", { class: "bloc" }, [enTete("Stories", "14 derniers jours (Instagram ne les garde que 24 h : le studio les relève toutes les heures)"), stories.length ? el("ul", { class: "stat-stories" }, stories.slice(0, 12).map(function (s) {
        var v = s.valeurs || {}, nv = v.navigation || {};
        return el("li", {}, [el("a", { class: "stat-story-image", href: s.lien || "#", target: "_blank", rel: "noopener", title: "Voir le détail", onclick: function (ev) { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); ouvrirMedia(s); } }, [apercu(s)]), el("div", {}, [el("b", { text: St.fmt(s.publie_le, { weekday: "short", day: "numeric", month: "short" }) + " " + St.hm(s.publie_le) }),
          el("small", { text: [nombre(v.views != null ? v.views : v.reach) + " vues", v.replies != null ? nombre(v.replies) + " réponses" : null, nv.tap_exit != null ? nombre(nv.tap_exit) + " sorties" : null, nv.tap_forward != null ? nombre(nv.tap_forward) + " passages" : null].filter(Boolean).join(" · ") })])]);
      })) : el("p", { class: "aside", text: "Aucune story relevée ces 14 derniers jours." })])]));

    // Public et meilleurs moments (Instagram)
    var au = T.audience.filter(function (x) { return igs.indexOf(x.compte_id) >= 0; }).map(function (x) { return x.valeurs || {}; });
    if (au.length) {
      var fusion = function (cle) { var o = {}; au.forEach(function (a) { Object.keys(a[cle] || {}).forEach(function (k) { if (!/_total$/.test(k)) o[k] = (o[k] || 0) + (+a[cle][k] || 0); }); }); return o; };
      var tri_ = function (o, nb) { return Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, nb); };
      var majuscule = function (t) { return String(t).replace(/(^|[\s,'-])([a-zà-ÿ])/g, function (_, a, l) { return a + l.toUpperCase(); }); };
      var age = fusion("age"), genre = fusion("gender"), villes = fusion("city"), pays = fusion("country"), totalG = (genre.f || 0) + (genre.m || 0) + (genre.u || 0);
      var noms = new Intl.DisplayNames(["fr"], { type: "region" });
      zone.appendChild(el("div", { class: "stat-deux" }, [
        el("section", { class: "bloc" }, [enTete("Public", totalG ? "Femmes " + pourcent((genre.f || 0) / totalG * 100) + " · Hommes " + pourcent((genre.m || 0) / totalG * 100) : "Instagram donne le public à partir de 100 abonnés"),
          Object.keys(age).length ? barres(Object.keys(age).sort().map(function (k) { return [k + " ans", age[k]]; }), couleur) : null,
          el("div", { class: "stat-deux petit" }, [
            el("div", {}, [el("h3", { text: "Villes" }), barres(tri_(villes, 6).map(function (x) { return [majuscule(x[0].split(",")[0]), x[1]]; }), couleur)]),
            el("div", {}, [el("h3", { text: "Pays" }), barres(tri_(pays, 6).map(function (x) { var nom = x[0]; try { nom = noms.of(x[0].toUpperCase()) || x[0]; } catch (z) { /* code inconnu */ } return [nom, x[1]]; }), couleur)])])]),
        el("section", { class: "bloc" }, [enTete("Meilleurs moments pour publier", "quand les abonnés sont en ligne (heure de Paris)"), moments(au, couleur)])]));
    }

    // Concurrents
    if (lili) zone.appendChild(concurrentsBloc(e, igs, n));
    return zone;
  };

  function moments(au, couleur) {
    var grille = {}, max = 0, JOURS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
    au.forEach(function (a) { Object.keys(a.semaine || {}).forEach(function (j) { Object.keys(a.semaine[j]).forEach(function (h) { var k = j + "-" + h; grille[k] = (grille[k] || 0) + (+a.semaine[j][h] || 0); max = Math.max(max, grille[k]); }); }); });
    if (!max) return el("p", { class: "aside", text: "Le studio apprend les heures d'activité jour après jour : revenez dans une semaine." });
    // Meta donne les heures en heure du Pacifique : décalage vers Paris (9 h ou 8 h selon la saison)
    var dec = (function () { var d = new Date(), p = +new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" }).format(d), f = +new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "numeric", hourCycle: "h23" }).format(d); return (f - p + 24) % 24; })();
    var meilleurs = [];
    var table = el("div", { class: "stat-moments", role: "img", "aria-label": "Activité des abonnés par jour et par heure" }, [el("span")].concat([0, 3, 6, 9, 12, 15, 18, 21].map(function (h) { return el("small", { class: "stat-moments-h", style: { "grid-column": "span 3" }, text: h + " h" }); })));
    [1, 2, 3, 4, 5, 6, 0].forEach(function (j, ligne) {
      table.appendChild(el("small", { text: JOURS[ligne] }));
      for (var h = 0; h < 24; h++) {
        var hp = (h - dec + 24) % 24, jp = hp > h ? (j + 6) % 7 : j, v = grille[jp + "-" + hp] || 0;
        meilleurs.push([v, JOURS[ligne], h]);
        table.appendChild(el("i", { title: JOURS[ligne] + " " + h + " h : " + nombre(v) + " abonnés en ligne", style: { background: couleur, opacity: (0.06 + 0.94 * v / max).toFixed(2) } }));
      }
    });
    meilleurs.sort(function (a, b) { return b[0] - a[0]; });
    return el("div", {}, [table, el("p", { class: "aside", text: "Les meilleurs créneaux : " + meilleurs.slice(0, 3).map(function (m) { return m[1] + " " + m[2] + " h"; }).join(", ") + "." })]);
  }

  function concurrentsBloc(e, igs, n) {
    var liste = T.concurrents.filter(function (k) { return k.espace_id === e.id; });
    var moi = bilan(igs, 30), moiNom = (S.metaComptes.filter(function (c) { return igs.indexOf(c.id) >= 0; })[0] || {}).identifiant;
    var mp = T.medias.filter(function (m) { return igs.indexOf(m.compte_id) >= 0 && m.genre !== "story"; }).slice(0, 12);
    var moyMoi = mp.length ? mp.reduce(function (s, m) { return s + (+(m.valeurs || {}).likes || 0); }, 0) / mp.length : null;
    var champ = el("input", { type: "text", placeholder: "@compte Instagram", "aria-label": "Compte Instagram à suivre", autocomplete: "off", autocapitalize: "none", spellcheck: "false" });
    var ajouter = function (ev) {
      ev.preventDefault(); var id = champ.value.trim().replace(/^@/, "").toLowerCase();
      if (!/^[a-z0-9._]{1,30}$/.test(id)) return St.signaler("Nom de compte Instagram invalide", true);
      if (St.X.demo) { T.concurrents.push(concurrentDemo(e.id, id, liste.length + 7)); St.dessiner(false); return; }
      var b = ev.target.querySelector("button"); if (b) b.disabled = true;
      St.appel("statistiques", { action: "concurrent", espace_id: e.id, identifiant: id }).then(function () { return charger(true); }).then(function () { St.signaler("@" + id + " ajouté"); }, function (er) { St.signaler(er.message, true); return charger(true); }).then(function () { St.dessiner(false); });
    };
    var ligne = function (nom, v, hist, retirer, erreur) {
      var h = hist || [], avant = h.filter(function (x) { return x.jour <= moins(jourIso(new Date()), 30); }).pop();
      return el("tr", {}, [el("td", {}, [el("b", { text: nom }), erreur ? el("small", { class: "alerte-texte", text: " " + erreur }) : null]), el("td", { class: "n", text: nombre(v.abonnes) }),
        el("td", { class: "n" }, [avant && v.abonnes != null ? (v.abonnes - avant.abonnes >= 0 ? "+" : "") + nombre(v.abonnes - avant.abonnes) : "—"]),
        el("td", { class: "n", text: v.par_semaine != null ? String(v.par_semaine).replace(".", ",") : "—" }), el("td", { class: "n", text: nombre(v.jaime_moyen) }), el("td", { class: "n", text: nombre(v.commentaires_moyen) }),
        el("td", { class: "n", text: pourcent(v.engagement) }), el("td", {}, [retirer || null])]);
    };
    return el("section", { class: "bloc" }, [el("header", {}, [el("h2", { text: "Concurrents" }), el("small", { class: "aside", text: "comptes Instagram professionnels publics, relevés chaque jour" })]),
      el("div", { class: "table-defile" }, [el("table", { class: "table-chiffres" }, [
        el("thead", {}, [el("tr", {}, ["Compte", "Abonnés", "Sur 30 jours", "Publications / sem.", "J'aime moyens", "Commentaires moyens", "Engagement", ""].map(function (t, i) { return el("th", { class: i && i < 7 ? "n" : "", text: t }); }))]),
        el("tbody", {}, [igs.length ? ligne((moiNom ? "@" + moiNom : e.nom) + " (cliente)", { abonnes: moi.abonnes, jaime_moyen: moyMoi, engagement: moi.engagement, par_semaine: Math.round(moi.publications / 30 * 7 * 10) / 10 }, null) : null]
          .concat(liste.map(function (k) {
            return ligne("@" + k.identifiant + (k.nom ? " · " + k.nom : ""), k.valeurs || {}, k.historique, el("button", { type: "button", class: "btn-icone petit", title: "Ne plus suivre", "aria-label": "Ne plus suivre @" + k.identifiant, onclick: function () {
              (St.X.demo ? Promise.resolve() : St.X.db.from("stats_concurrents").delete().eq("id", k.id)).then(function () { T.concurrents = T.concurrents.filter(function (x) { return x.id !== k.id; }); St.dessiner(false); });
            } }, [St.icone("fermer")]), k.erreur);
          })))])]),
      el("form", { class: "stat-ajout", onsubmit: ajouter }, [champ, el("button", { type: "submit", class: "btn-texte" }, [St.icone("plus"), "Suivre ce compte"])])]);
  }

  function rapportDuMois(e, b) {
    var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); var mois = St.iso(d);
    b.disabled = true;
    if (St.X.demo) {
      var cids = comptesDe(e.id);
      cids.forEach(function (c) {
        var ids = [c.id], js = []; for (var x = new Date(d); x.getMonth() === d.getMonth(); x.setDate(x.getDate() + 1)) js.push(St.iso(x));
        var ab = serie(ids, "abonnes", js), r_ = somme(serie(ids, "reach", js)), v_ = somme(serie(ids, "views", js)), i_ = somme(serie(ids, "total_interactions", js));
        var ex = S.rapports.filter(function (y) { return y.espace_id === e.id && y.mois === mois && y.reseau === c.reseau; })[0], ligne = { abonnes: dernier(ab), portee: r_, impressions: v_, interactions: i_, engagement: r_ ? Math.round(i_ / r_ * 1000) / 10 : null, source: "meta" };
        if (ex) Object.assign(ex, ligne); else S.rapports.push(Object.assign({ id: St.uuid(), espace_id: e.id, mois: mois, reseau: c.reseau, visibilite: "interne", meilleures: [] }, ligne));
      });
      St.signaler("Rapport de " + St.fmt(mois + "T12:00:00", { month: "long" }) + " prêt (démonstration)"); location.hash = "#" + e.slug + "/rapports"; return;
    }
    St.appel("statistiques", { action: "rapport", espace_id: e.id, mois: mois }).then(function (r) {
      return St.charger(["rapports"]).then(function () { St.signaler(r.rapports ? "Rapport du mois prêt : relisez-le, puis partagez-le" : "Pas assez de chiffres relevés le mois dernier"); if (r.rapports) location.hash = "#" + e.slug + "/rapports"; });
    }).catch(function (er) { St.signaler(er.message, true); }).then(function () { b.disabled = false; });
  }

  // Grille des heures d'activité (heure de Paris) : lignes lun. -> dim., 24 heures ; pour le rapport en PDF
  function grilleMoments(au) {
    var grille = {}, max = 0, JOURS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."], lignes = [], meilleurs = [];
    au.forEach(function (a) { Object.keys(a.semaine || {}).forEach(function (j) { Object.keys(a.semaine[j]).forEach(function (h) { var k = j + "-" + h; grille[k] = (grille[k] || 0) + (+a.semaine[j][h] || 0); max = Math.max(max, grille[k]); }); }); });
    if (!max) return null;
    var d = new Date(), pp = +new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" }).format(d), ff = +new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "numeric", hourCycle: "h23" }).format(d), dec = (ff - pp + 24) % 24;
    [1, 2, 3, 4, 5, 6, 0].forEach(function (j, ligne) {
      var v24 = [];
      for (var h = 0; h < 24; h++) { var hp = (h - dec + 24) % 24, jp = hp > h ? (j + 6) % 7 : j, v = grille[jp + "-" + hp] || 0; v24.push(v); meilleurs.push([v, JOURS[ligne], h]); }
      lignes.push({ jour: JOURS[ligne], valeurs: v24 });
    });
    meilleurs.sort(function (a, b) { return b[0] - a[0]; });
    return { lignes: lignes, max: max, meilleurs: meilleurs.slice(0, 3) };
  }

  // Outils partagés avec le rapport en PDF (stats-pdf.js)
  St.stats = { T: T, charger: charger, bilan: bilan, serie: serie, comptesDe: comptesDe, nombre: nombre, pourcent: pourcent, engagementDe: engagementDe, GENRES: GENRES,
    PERIODES: PERIODES, joursPeriode: joursPeriode, somme: somme, dernier: dernier, moins: moins, jourIso: jourIso, valeurDe: valeurDe, grilleMoments: grilleMoments, avec: avec, instantane: instantane };

  // Résumé dans le sommaire de la page d'une cliente
  if (St.resumes) St.resumes.statistiques = function (e) { var c = comptesDe(e.id); return c.length ? c.length + " compte" + (c.length > 1 ? "s" : "") + " relié" + (c.length > 1 ? "s" : "") : "Relier Instagram"; };

  // ======================================================================
  // Démonstration : chiffres fictifs, stables d'un affichage à l'autre
  // ======================================================================
  function hasard(graine) { var s = 0; for (var i = 0; i < graine.length; i++) s = (s * 31 + graine.charCodeAt(i)) >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function concurrentDemo(espaceId, id, k) {
    var h = hasard(id), ab = Math.round(1500 + h() * 9000), hist = [];
    for (var i = 120; i >= 0; i -= 3) hist.push({ jour: moins(jourIso(new Date()), i), abonnes: Math.round(ab * (1 - i * 0.0007)) });
    return { id: "k" + k + id, espace_id: espaceId, identifiant: id, nom: null, valeurs: { abonnes: ab, publications: Math.round(200 + h() * 600), jaime_moyen: Math.round(ab * (0.02 + h() * 0.03)), commentaires_moyen: Math.round(2 + h() * 14), engagement: Math.round((2 + h() * 3) * 10) / 10, par_semaine: Math.round((1.5 + h() * 3) * 10) / 10 }, historique: hist };
  }
  function demo() {
    if (T.pret) return;
    var auj = jourIso(new Date());
    T.jours = []; T.medias = []; T.audience = []; T.concurrents = []; T.etat = {};
    comptesDe(null).forEach(function (c, ci) {
      var h = hasard(c.id + c.reseau), base = c.reseau === "facebook" ? 600 + h() * 1500 : 1200 + h() * 6000, ab = base * 0.9;
      var images = S.medias.filter(function (m) { return m.espace_id === c.espace_id && m.type === "image" && m.url; });
      T.etat[c.id] = { stats_le: new Date(Date.now() - (8 + ci * 5) * 60000).toISOString(), rattrapage_fini: true };
      for (var i = 740; i >= 0; i--) {
        var jour = moins(auj, i), we = [0, 6].indexOf(new Date(jour + "T12:00:00").getDay()) >= 0, pic = h() < 0.06 ? 2.2 : 1;
        var reach = Math.round(base * (0.12 + h() * 0.18) * pic * (we ? 1.2 : 1)), g = Math.round(reach * (0.004 + h() * 0.006)), p = Math.round(g * (0.2 + h() * 0.3));
        ab += g - p;
        T.jours.push({ compte_id: c.id, jour: jour, valeurs: { abonnes: Math.round(ab), reach: reach, views: Math.round(reach * (1.6 + h() * 0.8)), total_interactions: Math.round(reach * (0.03 + h() * 0.05)), gagnes: g, perdus: p, profile_links_taps: Math.round(reach * 0.006 * h() * 2) } });
      }
      for (var j = 0; j < 46; j++) {
        var date = new Date(Date.now() - (j * 2.6 + h()) * 86400000), genre = c.reseau === "facebook" ? "post" : ["post", "carrousel", "reel", "reel", "carrousel"][Math.floor(h() * 5)];
        var r = Math.round(base * (0.25 + h() * 0.6) * (genre === "reel" ? 1.8 : 1)), it = Math.round(r * (0.04 + h() * 0.07)), img = images.length ? images[(j + ci) % images.length] : null;
        T.medias.push({ media_id: c.id + "-m" + j, compte_id: c.id, espace_id: c.espace_id, reseau: c.reseau, genre: genre, publie_le: date.toISOString(), lien: "#", apercu: img ? img.url : null, legende: "Publication de démonstration",
          valeurs: { reach: r, views: Math.round(r * (genre === "reel" ? 2.4 : 1.4)), likes: Math.round(it * 0.8), comments: Math.round(it * 0.06), saved: Math.round(it * 0.08), shares: Math.round(it * 0.06), total_interactions: it } });
      }
      if (c.reseau === "instagram") {
        for (var s = 0; s < 9; s++) {
          var sd = new Date(Date.now() - (s * 1.4 + 0.2) * 86400000), sv = Math.round(base * (0.05 + h() * 0.08)), simg = images.length ? images[(s * 3 + ci) % images.length] : null;
          T.medias.push({ media_id: c.id + "-s" + s, compte_id: c.id, espace_id: c.espace_id, reseau: "instagram", genre: "story", publie_le: sd.toISOString(), lien: "#", apercu: simg ? simg.url : null,
            valeurs: { reach: sv, views: Math.round(sv * 1.1), replies: Math.round(h() * 4), navigation: { tap_forward: Math.round(sv * 0.5), tap_exit: Math.round(sv * 0.08), tap_back: Math.round(sv * 0.04), swipe_forward: Math.round(sv * 0.1) } } });
        }
        var semaine = {};
        for (var d = 0; d < 7; d++) { semaine[d] = {}; for (var hh = 0; hh < 24; hh++) { var hp = (hh + 9) % 24, act = Math.exp(-Math.pow((hp - 12.5) / 2.2, 2)) * 0.7 + Math.exp(-Math.pow((hp - 20) / 1.8, 2)) + (hp < 7 ? 0 : 0.15); semaine[d][hh] = Math.round(ab * 0.2 * act * (d === 0 || d === 6 ? 1.1 : 1)); } }
        T.audience.push({ compte_id: c.id, valeurs: { age: { "13-17": 1, "18-24": Math.round(ab * 0.12), "25-34": Math.round(ab * 0.34), "35-44": Math.round(ab * 0.27), "45-54": Math.round(ab * 0.15), "55-64": Math.round(ab * 0.07), "65+": Math.round(ab * 0.03) },
          gender: { f: Math.round(ab * 0.71), m: Math.round(ab * 0.26), u: Math.round(ab * 0.03) }, city: { "lille, hauts-de-france": Math.round(ab * 0.31), "roubaix, hauts-de-france": Math.round(ab * 0.09), "villeneuve-d'ascq, hauts-de-france": Math.round(ab * 0.07), "tourcoing, hauts-de-france": Math.round(ab * 0.06), "paris, île-de-france": Math.round(ab * 0.05), "lens, hauts-de-france": Math.round(ab * 0.03) },
          country: { fr: Math.round(ab * 0.88), be: Math.round(ab * 0.07), es: Math.round(ab * 0.01) }, semaine: semaine } });
      }
    });
    St.espacesActifs().forEach(function (e, i) { if (comptesDe(e.id).length) T.concurrents.push(concurrentDemo(e.id, ["voisin.exemple", "concurrent.demo", "boutique.exemple"][i % 3], i), concurrentDemo(e.id, "autre" + (i + 1) + ".exemple", i + 10)); });
  }
})(window.Studio);

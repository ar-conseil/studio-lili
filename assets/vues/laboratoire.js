/* Le Laboratoire (04/12/2026, demande d'Antonin) : #laboratoire et #laboratoire?projet=<id>. Lili seule.
   Lili choisit une cliente, des vidéos et des photos de sa médiathèque, écrit une consigne, et l'agent de montage
   (fonction « laboratoire », Claude) rend une RECETTE : plans, cadrage, mouvements, transitions, textes à l'écran,
   réglages d'image, conseil de son, image de couverture, légende. Cette page joue la recette dans un canvas (le
   « moteur »), laisse Lili la corriger (ordre et durée des plans, textes, couleurs) et l'exporte en vidéo avec
   MediaRecorder (MP4 dans Chrome et Safari). Type « photo » : retouche et cadrage par réseau, export en JPEG.
   Le fichier exporté ne rejoint la médiathèque (« Lili seule ») et ne devient une publication (idée, interne) que
   sur le clic de Lili. Rien n'est envoyé, validé ni publié. Table labo_projets ; démonstration : montage fabriqué
   sur place, sans appel à l'agent.
   Limites connues : pas de musique ajoutée (elle se pose dans Instagram ou TikTok, licence comprise), l'agent n'entend
   pas les vidéos (pas de sous-titres dictés), pas d'effacement d'objet ni de changement de fond. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;
  var FORMATS = { "9:16": [1080, 1920, "Vertical : réel, story, TikTok"], "4:5": [1080, 1350, "Portrait : fil Instagram, Facebook, LinkedIn"], "1:1": [1080, 1080, "Carré"], "16:9": [1920, 1080, "Horizontal : YouTube, site"] };
  var STYLES = { accroche: "Accroche", "sous-titre": "Sous-titre", titre: "Titre", etiquette: "Étiquette", appel: "Appel à l'action" };
  var POSITIONS = { haut: "En haut", centre: "Au centre", bas: "En bas" };
  var MOUVEMENTS = { fixe: "Fixe", "zoom-avant": "Zoom avant", "zoom-arriere": "Zoom arrière", "vers-la-gauche": "Vers la gauche", "vers-la-droite": "Vers la droite", "vers-le-haut": "Vers le haut", "vers-le-bas": "Vers le bas" };
  var TRANSITIONS = { coupe: "Coupe", fondu: "Fondu", glisse: "Glisse", zoom: "Zoom", flash: "Flash" };
  var REGLAGES = [["exposition", "Lumière"], ["contraste", "Contraste"], ["saturation", "Couleurs"], ["chaleur", "Chaleur"], ["vignette", "Vignette"], ["grain", "Grain"]];
  var IDEES = {
    reel: ["Un réel dynamique de 15 secondes, avec une accroche forte dès la première image.", "Les coulisses, rythme posé, 20 secondes, sous-titres pour regarder sans le son.",
      "Un avant / après de 10 secondes qui tourne en boucle.", "Une story verticale de 3 écrans pour annoncer la nouveauté de la semaine."],
    photo: ["Lumière naturelle, un peu plus chaud, cadré pour le fil Instagram.", "Une série cohérente pour un carrousel, même rendu sur toutes les photos.",
      "Une couverture de réel avec un titre court.", "Version story verticale, sujet bien centré."]
  };
  // État de la page (gardé entre deux dessins du studio pour ne pas couper une lecture ou un export)
  var L = { brouillon: { type: "reel", espace: "", medias: [], consigne: "", format: "", duree: "" }, racine: null, cle: null, moteur: null,
    extraits: {}, resultats: {}, travail: {}, budget: null, attentes: {} };

  function borne(v, a, b, d) { v = +v; return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; }
  function arr(v) { return Math.round(v * 10) / 10; }
  function sec(s) { return String(arr(s)).replace(".", ",") + " s"; }
  function chrono(s) { s = Math.max(0, s); return Math.floor(s / 60) + ":" + St.pad(Math.floor(s % 60)); }
  function projets() { if (!S.laboProjets) S.laboProjets = []; demo(); return S.laboProjets.filter(function (p) { return St.espace(p.espace_id); }); }
  function projet(id) { return projets().filter(function (p) { return p.id === id; })[0] || null; }
  function urlPleine(m) { return St.X.demo && m.url ? m.url : (St.urlMedia(m, false) || m.url || ""); }
  function urlLegere(m) { return St.urlMedia(m, true) || urlPleine(m); }
  function nomMedia(m) { return m.nom_fichier || (m.type === "video" ? "Vidéo" : "Photo"); }
  function dims(format) { return FORMATS[format] || FORMATS["9:16"]; }

  // ======================================================================
  // Dessin : un média dans un cadre, les réglages d'image, les textes
  // ======================================================================
  // Rectangle à prélever dans la source pour remplir un cadre W x H autour du sujet (x, y en fractions), zoom >= 1
  function cadre(sl, sh, W, H, x, y, zoom, glisse) {
    var l = Math.min(sl, sh * W / H) / Math.max(1, zoom), h = l * H / W;
    var cx = x * sl - l / 2 + (glisse ? glisse[0] * l : 0), cy = y * sh - h / 2 + (glisse ? glisse[1] * h : 0);
    return [Math.max(0, Math.min(sl - l, cx)), Math.max(0, Math.min(sh - h, cy)), l, h];
  }
  function filtre(look, nb) {
    look = look || {};
    return "brightness(" + (1 + (look.exposition || 0) / 250).toFixed(3) + ") contrast(" + (1 + (look.contraste || 0) / 200).toFixed(3) + ") saturate(" + Math.max(0, 1 + (look.saturation || 0) / 100).toFixed(3) + ")" + (nb ? " grayscale(1)" : "");
  }
  var bruit = null;
  function motifBruit(ctx) {
    if (!bruit) {
      bruit = document.createElement("canvas"); bruit.width = bruit.height = 192;
      var x = bruit.getContext("2d"), d = x.createImageData(192, 192);
      for (var i = 0; i < d.data.length; i += 4) { var v = 96 + Math.floor(Math.random() * 64); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      x.putImageData(d, 0, 0);
    }
    return ctx.createPattern(bruit, "repeat");
  }
  // Chaleur, vignette et grain : posés par-dessus l'image déjà dessinée
  function finitions(ctx, W, H, look) {
    look = look || {};
    var c = look.chaleur || 0;
    ctx.save();
    if (c) { ctx.globalCompositeOperation = "soft-light"; ctx.fillStyle = c > 0 ? "rgba(255,140,30," + (c / 100 * .38).toFixed(3) + ")" : "rgba(40,120,255," + (-c / 100 * .38).toFixed(3) + ")"; ctx.fillRect(0, 0, W, H); }
    if (look.vignette > 0) {
      ctx.globalCompositeOperation = "source-over";
      var g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.hypot(W, H) / 2);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0," + (look.vignette / 100 * .7).toFixed(3) + ")");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (look.grain > 0) { ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = Math.min(.5, look.grain / 100 * .5); ctx.fillStyle = motifBruit(ctx); ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }
  function couper(ctx, texte, largeur) {
    var lignes = [];
    String(texte || "").split(/\n/).forEach(function (bloc) {
      var mots = bloc.split(/\s+/).filter(Boolean), l = "";
      mots.forEach(function (m) { var essai = l ? l + " " + m : m; if (l && ctx.measureText(essai).width > largeur) { lignes.push(l); l = m; } else l = essai; });
      if (l) lignes.push(l);
    });
    return lignes.slice(0, 4);
  }
  function arrondi(ctx, x, y, l, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, l, h, r); else ctx.rect(x, y, l, h); }
  // Un texte à l'écran. « p » : avancement de 0 à 1 dans sa durée ; « duree » en secondes ; marges de sécurité des réseaux.
  function tracerTexte(ctx, W, H, tx, p, duree, couleur) {
    var style = STYLES[tx.style] ? tx.style : "sous-titre", vertical = H > W * 1.5;
    var taille = W * ({ accroche: .088, "sous-titre": .05, titre: .1, etiquette: .037, appel: .05 })[style];
    var police = style === "titre" ? "italic 500 " + taille + "px 'Bodoni Moda', Georgia, serif" : (style === "accroche" ? "700 " : "600 ") + taille + "px Geist, system-ui, sans-serif";
    ctx.save(); ctx.font = police; ctx.textBaseline = "middle"; ctx.textAlign = "center";
    var lignes = couper(ctx, tx.texte, W * (vertical ? .76 : .84)), inter = taille * (style === "sous-titre" || style === "appel" || style === "etiquette" ? 1.55 : 1.16), haut = lignes.length * inter;
    if (!lignes.length) { ctx.restore(); return; }
    // Haut, centre, bas : hors des zones couvertes par l'interface (nom du compte en haut, légende et boutons en bas)
    var y0 = tx.position === "haut" ? H * (vertical ? .15 : .08) : tx.position === "centre" ? H * .47 - haut / 2 : H * (vertical ? .76 : .9) - haut;
    var t = p * duree, entree = Math.min(1, t / .28), sortie = Math.min(1, (duree - t) / .2), alpha = Math.max(0, Math.min(entree, sortie));
    var doux = 1 - Math.pow(1 - entree, 3), anim = tx.animation || "apparait";
    if (anim === "monte") y0 += (1 - doux) * taille * .7;
    var total = lignes.join(" ").split(" ").length, vus = anim === "mot-a-mot" ? Math.floor(Math.min(1, t / Math.max(.3, Math.min(duree * .65, total * .28))) * total + .999) : total, compte = 0;
    var signes = anim === "machine" ? Math.floor(Math.min(1, t / Math.max(.3, Math.min(duree * .6, lignes.join("").length * .045))) * lignes.join("").length + .999) : Infinity, ecrits = 0;
    ctx.globalAlpha = anim === "mot-a-mot" || anim === "machine" ? Math.min(1, sortie) : alpha;
    lignes.forEach(function (ligne, i) {
      var y = y0 + inter * i + inter / 2, lg = ctx.measureText(ligne).width, visible = ligne;
      if (anim === "mot-a-mot") { var ms = ligne.split(" "), reste = Math.max(0, vus - compte); compte += ms.length; visible = ms.slice(0, reste).join(" "); }
      if (anim === "machine") { var r2 = Math.max(0, signes - ecrits); ecrits += ligne.length; visible = ligne.slice(0, r2); }
      if (!visible) return;
      var gauche = W / 2 - lg / 2;
      if (style === "sous-titre" || style === "etiquette" || style === "appel") {
        var px = taille * .5, lv = anim === "mot-a-mot" || anim === "machine" ? ctx.measureText(visible).width : lg;
        ctx.fillStyle = style === "sous-titre" ? "rgba(0,0,0,.66)" : style === "appel" ? (couleur || "#A9553A") : "rgba(251,248,243,.94)";
        arrondi(ctx, gauche - px, y - inter * .46, lv + px * 2, inter * .92, style === "sous-titre" ? taille * .28 : inter); ctx.fill();
        ctx.fillStyle = style === "etiquette" ? "#1E1A17" : "#fff";
      } else {
        ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = taille * .28; ctx.shadowOffsetY = taille * .04; ctx.fillStyle = "#fff";
        if (style === "accroche") { ctx.lineWidth = taille * .09; ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineJoin = "round"; ctx.textAlign = "left"; ctx.strokeText(visible, gauche, y); ctx.textAlign = "center"; }
      }
      ctx.textAlign = "left"; ctx.fillText(visible, gauche, y); ctx.textAlign = "center"; ctx.shadowColor = "transparent";
    });
    ctx.restore();
  }

  // ======================================================================
  // La recette : remise d'aplomb (durées réelles des médias, bornes), durée totale
  // ======================================================================
  function regler(look) { var r = {}; REGLAGES.forEach(function (k) { r[k[0]] = Math.round(borne((look || {})[k[0]], k[0] === "vignette" || k[0] === "grain" ? 0 : -100, 100, 0)); }); return r; }
  function normaliser(r, durees) {
    r = r || {}; durees = durees || {};
    if (r.type === "photo") {
      r.photos = (r.photos || []).filter(function (p) { return p && St.media(p.media); }).map(function (p) {
        return { media: p.media, format: FORMATS[p.format] || p.format === "original" ? p.format : "4:5", x: borne(p.x, 0, 1, .5), y: borne(p.y, 0, 1, .5), zoom: borne(p.zoom, 1, 3, 1), reglages: regler(p.reglages),
          noir_blanc: !!p.noir_blanc, texte: String(p.texte || "").slice(0, 160), style: STYLES[p.style] ? p.style : "titre", position: POSITIONS[p.position] ? p.position : "bas", note: String(p.note || "").slice(0, 300) };
      });
    } else {
      r.type = "reel"; r.format = FORMATS[r.format] ? r.format : "9:16";
      r.plans = (r.plans || []).filter(function (p) { return p && St.media(p.media); }).map(function (p) {
        var m = St.media(p.media), video = m.type === "video", d = durees[m.id], debut = 0, fin;
        if (video) { debut = borne(p.debut, 0, d ? Math.max(0, d - .4) : 3600, 0); fin = borne(p.fin, debut + .4, d || 3600, debut + 2); }
        else fin = borne((+p.fin || 0) - (+p.debut || 0), .4, 10, 1.8);
        return { media: m.id, debut: arr(debut), fin: arr(fin), vitesse: video ? borne(p.vitesse, .5, 2, 1) : 1, mouvement: MOUVEMENTS[p.mouvement] ? p.mouvement : (video ? "fixe" : "zoom-avant"),
          x: borne(p.x, 0, 1, .5), y: borne(p.y, 0, 1, .5), zoom: borne(p.zoom, 1, 3, 1), transition: TRANSITIONS[p.transition] ? p.transition : "coupe", son: video && p.son !== false, note: String(p.note || "").slice(0, 200) };
      });
      var total = dureeTotale(r);
      r.textes = (r.textes || []).filter(function (t) { return t && String(t.texte || "").trim(); }).map(function (t) {
        var de = borne(t.de, 0, Math.max(0, total - .5), 0), a = borne(t.a, de + .5, Math.max(de + .5, total), Math.min(total, de + 2));
        return { de: arr(de), a: arr(a), texte: String(t.texte).slice(0, 160), style: STYLES[t.style] ? t.style : "sous-titre", position: POSITIONS[t.position] ? t.position : "bas", animation: t.animation || "apparait" };
      }).sort(function (a, b) { return a.de - b.de; });
      r.look = regler(r.look);
      var mu = r.musique || {}; r.musique = { ambiance: String(mu.ambiance || ""), tempo: String(mu.tempo || ""), idees: (mu.idees || []).map(String).slice(0, 4), conseil: String(mu.conseil || "") };
      r.couverture = { temps: arr(borne((r.couverture || {}).temps, 0, total, 0)), texte: String((r.couverture || {}).texte || "").slice(0, 80) };
    }
    r.titre = String(r.titre || "").slice(0, 120); r.legende = String(r.legende || ""); r.explication = String(r.explication || "");
    ["hashtags", "conseils", "manque"].forEach(function (k) { r[k] = (Array.isArray(r[k]) ? r[k] : []).map(function (x) { return String(x).replace(/^#/, "").trim(); }).filter(Boolean).slice(0, 12); });
    return r;
  }
  function dureePlan(p) { return Math.max(.2, (p.fin - p.debut) / (p.vitesse || 1)); }
  function dureeTotale(r) { return (r.plans || []).reduce(function (s, p) { return s + dureePlan(p); }, 0); }

  // ======================================================================
  // Le moteur : joue une recette dans un canvas, et l'enregistre en vidéo
  // ======================================================================
  function chargerImage(src) {
    return new Promise(function (ok, ko) { var i = new Image(); i.crossOrigin = "anonymous"; i.onload = function () { ok(i); }; i.onerror = function () { ko(new Error("Image illisible")); }; i.src = src; });
  }
  function creerMoteur(recette, toile, o) {
    o = o || {};
    var d = dims(recette.format), W = toile.width = d[0], H = toile.height = d[1], ctx = toile.getContext("2d");
    var plans = [], total = 0, etat = { t: 0, joue: false, muet: true, boucle: true, courant: -1, export: false }, raf = 0, avant = 0, finis = false, audio = null, morts = false;
    recette.plans.forEach(function (p) {
      var m = St.media(p.media), x = { p: p, m: m, debut: total, duree: dureePlan(p), video: m.type === "video", src: null };
      total += x.duree; plans.push(x);
    });
    var prets = Promise.all(plans.map(function (x) {
      if (!x.video) return chargerImage(urlPleine(x.m)).catch(function () { return chargerImage(urlLegere(x.m)); }).then(function (i) { x.src = i; }, function () { x.src = null; });
      return new Promise(function (ok) {
        var v = document.createElement("video"); v.crossOrigin = "anonymous"; v.playsInline = true; v.muted = true; v.preload = "auto";
        var fini = function () { ok(); }; v.addEventListener("loadeddata", fini, { once: true }); v.addEventListener("error", fini, { once: true }); setTimeout(fini, 12000);
        v.addEventListener("seeked", function () { if (!etat.joue && !morts) dessiner(); });
        v.src = urlPleine(x.m); x.src = v; v.currentTime = x.p.debut || 0;
      });
    })).then(function () { if (!morts) dessiner(); });

    function indexA(t) { for (var i = plans.length - 1; i >= 0; i--) if (t >= plans[i].debut) return i; return 0; }
    function tracerPlan(x, local) {
      var s = x.src, sl = s ? (x.video ? s.videoWidth : s.naturalWidth) : 0, sh = s ? (x.video ? s.videoHeight : s.naturalHeight) : 0;
      if (!sl || !sh) { ctx.fillStyle = "#1E1A17"; ctx.fillRect(0, 0, W, H); return; }
      var k = Math.max(0, Math.min(1, local / x.duree)), p = x.p, z = p.zoom, g = null, mv = p.mouvement;
      if (mv === "zoom-avant") z *= 1 + .09 * k; else if (mv === "zoom-arriere") z *= 1.09 - .09 * k;
      else if (mv !== "fixe") { z *= 1.1; var a = (k - .5) * .09; g = mv === "vers-la-gauche" ? [-a, 0] : mv === "vers-la-droite" ? [a, 0] : mv === "vers-le-haut" ? [0, -a] : [0, a]; }
      var c = cadre(sl, sh, W, H, p.x, p.y, z, g);
      ctx.filter = filtre(recette.look); ctx.drawImage(s, c[0], c[1], c[2], c[3], 0, 0, W, H); ctx.filter = "none";
    }
    function dessiner() {
      if (!plans.length) return;
      var t = Math.min(etat.t, total - .001), i = indexA(t), x = plans[i], local = t - x.debut, tr = x.p.transition, dT = Math.min(.32, x.duree / 2);
      ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      if (i > 0 && tr !== "coupe" && local < dT) {
        var k = local / dT, e = 1 - Math.pow(1 - k, 3), pr = plans[i - 1];
        if (tr === "fondu") { tracerPlan(pr, pr.duree); ctx.globalAlpha = k; tracerPlan(x, local); }
        else if (tr === "glisse") { ctx.save(); ctx.translate(-W * e, 0); tracerPlan(pr, pr.duree); ctx.restore(); ctx.save(); ctx.translate(W * (1 - e), 0); tracerPlan(x, local); ctx.restore(); }
        else if (tr === "zoom") { tracerPlan(pr, pr.duree); ctx.globalAlpha = k; var z = 1.28 - .28 * e; ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2); tracerPlan(x, local); }
        else { tracerPlan(x, local); ctx.globalAlpha = (1 - k) * .85; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); }
      } else tracerPlan(x, local);
      ctx.restore();
      finitions(ctx, W, H, recette.look);
      (recette.textes || []).forEach(function (tx) { if (t >= tx.de && t < tx.a) tracerTexte(ctx, W, H, tx, (t - tx.de) / (tx.a - tx.de), tx.a - tx.de, o.couleur); });
      if (o.surTemps) o.surTemps(t, total, i);
    }
    function entrer(i) {
      etat.courant = i;
      plans.forEach(function (x, j) { if (x.video && j !== i && !x.src.paused) x.src.pause(); });
      var x = plans[i]; if (!x || !x.video) return;
      var v = x.src, cible = x.p.debut + (etat.t - x.debut) * (x.p.vitesse || 1);
      // Déjà lancée en avance (voir « boucle ») : on la laisse filer, sinon on la cale sur sa première image
      if (v.paused || Math.abs(v.currentTime - cible) > .3) { if (Math.abs(v.currentTime - cible) > .06) v.currentTime = cible; }
      else etat.t = Math.max(etat.t, x.debut);
      v.playbackRate = x.p.vitesse || 1; v.muted = etat.muet || !x.p.son; v.volume = 1;
      if (etat.joue) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () { /* lecture refusée : l'image reste fixe */ }); }
    }
    function boucle(maintenant) {
      if (!etat.joue || morts) return;
      var dt = Math.min(.1, (maintenant - avant) / 1000); avant = maintenant;
      var i = indexA(etat.t), x = plans[i];
      if (i !== etat.courant) entrer(i);
      if (x.video) {
        var v = x.src;
        // La vidéo donne l'heure : si elle charge, le montage attend (aucune image sautée à l'export)
        if (v.readyState >= 2 && !v.seeking) {
          if (v.paused && !v.ended) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
          var tv = x.debut + Math.max(0, v.currentTime - x.p.debut) / (x.p.vitesse || 1);
          etat.t = v.ended || v.error ? etat.t + dt : Math.max(etat.t, Math.min(tv, etat.t + .25));
          if (v.currentTime >= x.p.fin - .02 || v.ended) etat.t = Math.max(etat.t, x.debut + x.duree);
        } else if (v.error || v.readyState === 0 && v.networkState === 3) etat.t += dt;
      } else etat.t += dt;
      // La vidéo du plan suivant est calée d'avance un peu avant sa première image, puis lancée sans le son juste
      // avant la coupe : elle tourne déjà quand son plan commence (pas d'image figée au raccord)
      var s = plans[i + 1], reste = x.debut + x.duree - etat.t;
      if (s && s.video && reste < 1.4 && s.src.paused && !s.src.seeking) {
        var elan = Math.min(.3, s.p.debut), depart = s.p.debut - elan;
        if (reste > elan + .08) { if (Math.abs(s.src.currentTime - depart) > .06) s.src.currentTime = depart; }
        else if (s.src.readyState >= 2) { s.src.muted = true; s.src.playbackRate = s.p.vitesse || 1; var pr2 = s.src.play(); if (pr2 && pr2.catch) pr2.catch(function () {}); }
      }
      if (etat.t >= total) {
        if (etat.boucle && !etat.export) { etat.t = 0; etat.courant = -1; }
        else { etat.t = total; dessiner(); arreter(); if (o.surFin) o.surFin(); if (finis) finis(); return; }
      }
      dessiner();
      raf = requestAnimationFrame(boucle);
    }
    function jouer() { if (etat.joue || !plans.length) return; if (etat.t >= total - .05) etat.t = 0; etat.joue = true; etat.courant = -1; avant = performance.now(); raf = requestAnimationFrame(boucle); if (o.surEtat) o.surEtat(etat); }
    function arreter() { etat.joue = false; cancelAnimationFrame(raf); plans.forEach(function (x) { if (x.video && !x.src.paused) x.src.pause(); }); if (o.surEtat) o.surEtat(etat); }
    function aller(t) {
      etat.t = Math.max(0, Math.min(total - .01, t)); etat.courant = -1;
      var x = plans[indexA(etat.t)];
      if (x && x.video) { var c = x.p.debut + (etat.t - x.debut) * (x.p.vitesse || 1); if (Math.abs(x.src.currentTime - c) > .04) x.src.currentTime = c; }
      if (etat.joue) entrer(indexA(etat.t)); else dessiner();
    }
    function muet(v) { etat.muet = v; var x = plans[etat.courant]; if (x && x.video) x.src.muted = v || !x.p.son; if (o.surEtat) o.surEtat(etat); }
    // Enregistre le montage du début à la fin, à vitesse réelle : l'image du canvas, le son d'origine des plans qui le gardent
    function exporter() {
      var type = typeEnregistrement();
      if (!type || !toile.captureStream) return Promise.reject(new Error("Ce navigateur ne sait pas enregistrer une vidéo. Utilisez Chrome sur votre ordinateur."));
      arreter();
      return prets.then(function () {
        return new Promise(function (ok, ko) {
          var flux = toile.captureStream(30), sonores = plans.filter(function (x) { return x.video && x.p.son; });
          try {
            var AC = window.AudioContext || window.webkitAudioContext;
            if (AC && sonores.length) {
              audio = audio || { ctx: new AC(), noeuds: [] };
              if (audio.ctx.state === "suspended") audio.ctx.resume();
              var dest = audio.ctx.createMediaStreamDestination();
              sonores.forEach(function (x) { if (!x.noeud) { x.noeud = audio.ctx.createMediaElementSource(x.src); x.noeud.connect(audio.ctx.destination); } x.noeud.connect(dest); });
              dest.stream.getAudioTracks().forEach(function (p) { flux.addTrack(p); });
            }
          } catch (e) { console.warn("Son non enregistré : " + e.message); }
          var rec, morceaux = [];
          try { rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: W * H > 1500000 ? 10000000 : 7000000, audioBitsPerSecond: 160000 }); } catch (e) { return ko(new Error("Enregistrement impossible : " + e.message)); }
          rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) morceaux.push(ev.data); };
          rec.onerror = function (ev) { etat.export = false; ko(new Error("Enregistrement interrompu" + (ev.error ? " : " + ev.error.message : ""))); };
          rec.onstop = function () { etat.export = false; etat.muet = true; flux.getTracks().forEach(function (p) { p.stop(); }); ok(new Blob(morceaux, { type: type.split(";")[0] })); };
          etat.export = true; etat.muet = false; etat.t = 0; etat.courant = -1; dessiner();
          finis = function () { finis = null; setTimeout(function () { if (rec.state !== "inactive") rec.stop(); }, 180); };
          L.annulerExport = function () { finis = null; arreter(); etat.export = false; if (rec.state !== "inactive") { rec.onstop = function () { flux.getTracks().forEach(function (p) { p.stop(); }); }; rec.stop(); } ko(new Error("Export annulé")); };
          rec.start(250); jouer();
        });
      });
    }
    function detruire() {
      morts = true; arreter();
      plans.forEach(function (x) { if (x.video && x.src) { x.src.removeAttribute("src"); x.src.load(); } });
      if (audio) { try { audio.ctx.close(); } catch (e) { /* déjà fermé */ } }
    }
    // Image fixe du montage à un instant donné (couverture)
    function image(t) {
      return prets.then(function () {
        return new Promise(function (ok) {
          arreter(); aller(t);
          var x = plans[indexA(etat.t)], rendre = function () { dessiner(); toile.toBlob(function (b) { ok(b); }, "image/jpeg", .92); };
          if (x && x.video && x.src.seeking) x.src.addEventListener("seeked", function () { setTimeout(rendre, 60); }, { once: true }); else setTimeout(rendre, 60);
        });
      });
    }
    return { etat: etat, total: total, plans: plans, prets: prets, dessiner: dessiner, jouer: jouer, arreter: arreter, aller: aller, muet: muet, exporter: exporter, detruire: detruire, image: image };
  }
  function typeEnregistrement() {
    if (!window.MediaRecorder) return null;
    return ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
      .filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0] || null;
  }
  // Une photo retouchée : canvas au format demandé (largeur 1440 au plus)
  function rendrePhoto(ph, img, couleur, sansRetouche) {
    var sl = img.naturalWidth, sh = img.naturalHeight, f = FORMATS[ph.format], W, H;
    if (f) { W = Math.min(1440, f[0] >= 1920 ? 1920 : 1440); H = Math.round(W * f[1] / f[0]); } else { W = Math.min(1440, sl); H = Math.round(W * sh / sl); }
    var t = document.createElement("canvas"); t.width = W; t.height = H;
    var ctx = t.getContext("2d"), c = cadre(sl, sh, W, H, ph.x, ph.y, ph.zoom);
    ctx.imageSmoothingQuality = "high";
    if (!sansRetouche) ctx.filter = filtre(ph.reglages, ph.noir_blanc);
    ctx.drawImage(img, c[0], c[1], c[2], c[3], 0, 0, W, H); ctx.filter = "none";
    if (!sansRetouche) { finitions(ctx, W, H, ph.reglages); if (ph.texte) tracerTexte(ctx, W, H, { texte: ph.texte, style: ph.style, position: ph.position }, .5, 10, couleur); }
    return t;
  }

  // ======================================================================
  // Ce que l'agent regarde : quelques images de chaque vidéo, une vignette de chaque photo
  // ======================================================================
  function versBase64(toile, q) { return toile.toDataURL("image/jpeg", q).split(",")[1]; }
  function reduire(src, sl, sh, max) {
    var k = Math.min(1, max / Math.max(sl, sh)), t = document.createElement("canvas"); t.width = Math.max(2, Math.round(sl * k)); t.height = Math.max(2, Math.round(sh * k));
    t.getContext("2d").drawImage(src, 0, 0, t.width, t.height); return t;
  }
  function extraire(m, nb) {
    var cle = m.id + ":" + nb; if (L.extraits[cle]) return Promise.resolve(L.extraits[cle]);
    var fini = function (x) { L.extraits[cle] = x; return x; };
    if (m.type !== "video") return chargerImage(urlLegere(m)).catch(function () { return chargerImage(urlPleine(m)); }).then(function (i) {
      return fini({ id: m.id, type: "image", nom: nomMedia(m), duree: null, largeur: m.largeur || i.naturalWidth, hauteur: m.hauteur || i.naturalHeight, images: [{ t: 0, data: versBase64(reduire(i, i.naturalWidth, i.naturalHeight, 512), .7) }] });
    });
    return new Promise(function (ok, ko) {
      var v = document.createElement("video"), images = [], instants = [], k = 0, garde = setTimeout(function () { ko(new Error("Vidéo trop longue à ouvrir : " + nomMedia(m))); }, 45000);
      v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.preload = "auto";
      v.addEventListener("error", function () { clearTimeout(garde); ko(new Error("Vidéo illisible dans ce navigateur : " + nomMedia(m))); });
      v.addEventListener("loadedmetadata", function () {
        var d = isFinite(v.duration) ? v.duration : 0, n = Math.max(2, Math.min(nb, Math.ceil(d / 1.2)));
        if (!d) instants.push(.05); else for (var i = 0; i < n; i++) instants.push(Math.min(Math.max(0, d - .05), (i + .5) * d / n));
        v.currentTime = instants[0];
      });
      v.addEventListener("seeked", function () {
        try { images.push({ t: arr(instants[k]), data: versBase64(reduire(v, v.videoWidth, v.videoHeight, 384), .62) }); } catch (e) { clearTimeout(garde); return ko(new Error("Vidéo protégée : " + nomMedia(m))); }
        if (++k < instants.length) v.currentTime = instants[k];
        else { clearTimeout(garde); var r = { id: m.id, type: "video", nom: nomMedia(m), duree: isFinite(v.duration) && v.duration ? arr(v.duration) : 0, largeur: v.videoWidth, hauteur: v.videoHeight, images: images }; v.removeAttribute("src"); v.load(); ok(fini(r)); }
      });
      v.src = urlPleine(m);
    });
  }
  function regarder(medias, suivi) {
    var videos = medias.filter(function (m) { return m.type === "video"; }).length, photos = medias.length - videos;
    var nb = videos ? Math.max(3, Math.min(12, Math.floor((46 - photos) / videos))) : 0, sortie = [];
    return medias.reduce(function (p, m, i) {
      return p.then(function () { if (suivi) suivi(i + 1, medias.length); return extraire(m, nb); }).then(function (x) { sortie.push(x); });
    }, Promise.resolve()).then(function () { return sortie; });
  }

  // ======================================================================
  // Demander à l'agent (ou fabriquer un montage sur place en démonstration)
  // ======================================================================
  function reglageLabo() { return (((S.reglages || []).filter(function (r) { return r.cle === "agents"; })[0] || {}).valeur || {}).laboratoire || {}; }
  function demander(p, demande) {
    var medias = (p.media_ids || []).map(St.media).filter(Boolean);
    if (!medias.length) return Promise.reject(new Error("Choisissez au moins une photo ou une vidéo."));
    var etape = function (t) { L.travail[p.id] = t; rafraichir(); };
    etape("Je regarde vos médias…");
    return regarder(medias, function (i, n) { etape("Je regarde vos médias… " + i + " sur " + n); }).then(function (vus) {
      var durees = {}; vus.forEach(function (x) { if (x.duree) durees[x.id] = x.duree; });
      p.options = Object.assign({}, p.options, { durees: durees });
      etape(p.type === "photo" ? "Je prépare la retouche…" : "Je monte la vidéo…");
      var echanges = (p.echanges || []).concat(demande ? [{ de: "lili", texte: demande, le: new Date().toISOString() }] : []);
      var appel = St.X.demo ? new Promise(function (r) { setTimeout(r, 1100); }).then(function () { return { recette: recetteDemo(p, vus, demande), cout: 0 }; })
        : St.appel("laboratoire", { action: "monter", type: p.type, espace_id: p.espace_id, consigne: p.consigne, options: p.options, medias: vus, recette: demande ? p.recette : null, echanges: demande ? echanges : [] });
      return appel.then(function (rep) {
        var r = normaliser(Object.assign(rep.recette, { type: p.type }), durees);
        if (!(r.plans || r.photos || []).length) throw new Error("L'agent n'a rien pu monter avec ces médias.");
        if (rep.mois) L.budget = rep.mois;
        echanges.push({ de: "agent", texte: r.explication || "Voici le montage.", le: new Date().toISOString() });
        delete L.resultats[p.id];
        return St.maj("labo_projets", p.id, { recette: r, echanges: echanges.slice(-20), titre: p.titre || r.titre, options: p.options });
      });
    }).then(function () { delete L.travail[p.id]; L.cle = null; rafraichir(); }, function (e) {
      delete L.travail[p.id]; L.cle = null; rafraichir();
      St.signaler(/not found|failed to send|404|non-2xx/i.test(e.message) ? "L'agent du Laboratoire n'est pas encore en ligne côté serveur." : e.message, true);
    });
  }
  // Démonstration : un montage plausible fabriqué sans IA à partir des médias choisis
  function recetteDemo(p, vus, demande) {
    var e = St.espace(p.espace_id) || {}, voulu = +((p.options || {}).duree) || +((String(p.consigne).match(/(\d+)\s*(s\b|sec)/i) || [])[1]) || 0;
    if (p.type === "photo") return { type: "photo", titre: "Retouche pour " + e.nom, photos: vus.map(function (x, i) {
      return { media: x.id, format: (p.options || {}).format || "4:5", x: .5, y: .45, zoom: 1.05, reglages: { exposition: 8, contraste: 10, saturation: 6, chaleur: 12, vignette: 8, grain: 0 }, noir_blanc: false,
        texte: i === 0 && /titre|couverture/i.test(p.consigne) ? "La nouveauté de la semaine" : "", style: "titre", position: "bas", note: "Lumière redressée, un peu plus chaud, sujet recentré." };
    }), legende: "", hashtags: [], explication: "Démonstration : j'ai recadré chaque photo au format portrait du fil, réchauffé légèrement la lumière et gardé le même rendu sur toute la série. En ligne, l'agent regarde vraiment chaque image.", conseils: ["Publiez la série en carrousel, la plus forte en premier."], manque: [] };
    var mv = ["zoom-avant", "vers-la-droite", "zoom-arriere", "vers-la-gauche"], plans = [], n = 0;
    var cible = voulu || Math.max(8, Math.min(20, vus.length * 2));
    while (dureeTotale({ plans: plans }) < cible - .5 && n < 24) {
      var x = vus[n % vus.length], tour = Math.floor(n / vus.length);
      if (x.type === "video") { var seg = Math.min(2.2, Math.max(.8, x.duree / 3)), deb = Math.min(Math.max(0, x.duree - seg), tour * seg * 1.3 + (n ? x.duree * .2 : 0)); plans.push({ media: x.id, debut: deb, fin: deb + seg, vitesse: 1, mouvement: "fixe", x: .5, y: .5, zoom: 1, transition: "coupe", son: true, note: "" }); }
      else plans.push({ media: x.id, debut: 0, fin: n === 0 ? 2.2 : [1.4, 1.7, 1.2, 1.9][n % 4], vitesse: 1, mouvement: mv[n % 4], x: .5, y: .45, zoom: 1 + tour * .15, transition: n && n % 3 === 0 ? "fondu" : "coupe", son: false, note: "" });
      n++;
    }
    var tot = dureeTotale({ plans: plans }), refait = demande ? " Vous avez demandé : « " + demande + " » ; en ligne, l'agent ne changera que cela." : "";
    return { type: "reel", titre: "Réel pour " + e.nom, format: (p.options || {}).format || "9:16", plans: plans,
      textes: [{ de: 0, a: Math.min(2.4, tot), texte: demande && /accroche/i.test(demande) ? "Vous ne devinerez jamais la suite" : "Ce qui vous attend cette semaine", style: "accroche", position: "centre", animation: "mot-a-mot" },
        { de: Math.min(tot - 1, 2.8), a: Math.min(tot, 5.6), texte: "Fait main, chez " + e.nom, style: "sous-titre", position: "bas", animation: "monte" },
        { de: Math.max(0, tot - 2.6), a: tot, texte: "Enregistrez pour plus tard", style: "appel", position: "bas", animation: "apparait" }],
      look: { exposition: 4, contraste: 10, saturation: 8, chaleur: 10, vignette: 10, grain: 0 },
      musique: { ambiance: "Lumineuse et entraînante, sans paroles", tempo: "Autour de 110 battements par minute", idees: ["Audio tendance « acoustic upbeat » dans Instagram", "Piano léger et claquements de doigts"], conseil: "Posez la musique dans Instagram au moment de publier : les coupes tombent sur un temps régulier." },
      couverture: { temps: .6, texte: "Cette semaine" }, legende: "Ce qui vous attend cette semaine chez " + e.nom + ".\n\nOn vous montre tout, et on vous attend en boutique.\n\nEnregistrez pour ne rien oublier.", hashtags: ["faitmain", "lille", "commercelocal"],
      explication: "Démonstration : le plan le plus lisible ouvre la vidéo avec l'accroche, les suivants s'enchaînent sur un rythme court et la fin invite à enregistrer." + refait + " En ligne, l'agent regarde vraiment vos images pour choisir les plans.",
      conseils: ["Publiez en fin de journée, quand votre public est en ligne.", "Épinglez un premier commentaire avec l'adresse et les horaires."], manque: [] };
  }
  function demo() {
    if (!St.X.demo || L.demoFait) return; L.demoFait = true;
    var e = St.espacesActifs()[0]; if (!e) return;
    var ms = S.medias.filter(function (m) { return m.espace_id === e.id && m.type === "image"; }).slice(0, 4); if (ms.length < 2) return;
    var p = { id: "labo-demo-1", espace_id: e.id, type: "reel", titre: "", consigne: "Un réel de 10 secondes pour annoncer les bouquets de la semaine, lumineux, avec une accroche.", media_ids: ms.map(function (m) { return m.id; }), options: { format: "9:16" },
      echanges: [], cree_le: new Date(Date.now() - 86400000).toISOString(), modifie_le: new Date(Date.now() - 86400000).toISOString() };
    p.recette = normaliser(recetteDemo(p, ms.map(function (m) { return { id: m.id, type: "image" }; })), {});
    p.titre = p.recette.titre; p.echanges = [{ de: "lili", texte: p.consigne, le: p.cree_le }, { de: "agent", texte: p.recette.explication, le: p.cree_le }];
    S.laboProjets.push(p);
  }

  // ======================================================================
  // Gestes sur un projet
  // ======================================================================
  var minuteurs = {};
  function garder(p, tout) {   // enregistre la recette corrigée à la main (regroupé), et refait le lecteur si le montage a changé
    var avait = !!L.resultats[p.id]; delete L.resultats[p.id];
    if (avait && !tout) majSortie(p);
    clearTimeout(minuteurs[p.id]); minuteurs[p.id] = setTimeout(function () { St.maj("labo_projets", p.id, { recette: p.recette }).catch(function () { /* déjà signalé */ }); }, 700);
    if (tout) { L.cle = null; rafraichir(); }
  }
  function telecharger(blob, nom) {
    var u = URL.createObjectURL(blob), a = el("a", { href: u, download: nom }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
  }
  function nomFichier(p, ext) { return (String((p.recette || {}).titre || p.titre || "laboratoire").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 60) || "laboratoire") + "." + ext; }
  function ranger(p, blob, nom) {
    return St.televerser(new File([blob], nom, { type: blob.type }), p.espace_id, "Laboratoire", { visibilite: "interne" });
  }
  function exporter(p, bouton) {
    var m = L.moteur; if (!m) return;
    if (document.hidden) return St.signaler("Gardez cette page affichée pendant l'export.", true);
    L.travail[p.id] = "export"; St.X.glisse = true;   // pas de redessin du studio pendant l'enregistrement
    majSortie(p);
    m.exporter().then(function (blob) {
      var ext = /mp4/.test(blob.type) ? "mp4" : "webm";
      L.resultats[p.id] = { blob: blob, url: URL.createObjectURL(blob), nom: nomFichier(p, ext), mp4: ext === "mp4" };
      St.signaler("Vidéo prête");
    }, function (e) { if (e.message !== "Export annulé") St.signaler(e.message, true); }).then(function () { delete L.travail[p.id]; St.X.glisse = false; L.annulerExport = null; majSortie(p); });
  }
  function majSortie(p) { if (L.zoneSortie && L.zoneSortie.isConnected && p.type === "reel") { L.zoneSortie.textContent = ""; L.zoneSortie.appendChild(sortie(p)); } }
  function majExport(p, part) { var b = L.racine && L.racine.querySelector(".labo-export-barre i"); if (b) b.style.width = Math.round(part * 100) + "%"; }
  function versPublication(p) {
    var r = p.recette, e = St.espace(p.espace_id) || {}, res = L.resultats[p.id];
    var suite = function (ids) {
      var script = p.type === "reel" ? ["Monté au Laboratoire (" + sec(dureeTotale(r)) + ", " + r.format + ")."].concat(r.musique.ambiance ? ["Son conseillé : " + r.musique.ambiance + (r.musique.tempo ? " (" + r.musique.tempo + ")" : "") + "."] : [])
        .concat((r.textes || []).map(function (t) { return sec(t.de) + " : « " + t.texte + " »"; })).join("\n") : "";
      return St.creer("publications", { espace_id: p.espace_id, titre: r.titre || p.titre || "Création du Laboratoire", reseaux: (e.reseaux && e.reseaux.length ? e.reseaux.slice(0, 1) : ["instagram"]),
        format: p.type === "reel" ? "reel" : ids.length > 1 ? "carrousel" : "post", statut: "idee", visibilite: "interne", date_prevue: null, legende: r.legende || "", hashtags: r.hashtags || [], mentions: [], etapes: [], etiquettes: ["laboratoire"], script: script })
        .then(function (pub) { return Promise.resolve(St.lierMedias(pub, ids)).then(function () { return St.maj("labo_projets", p.id, { publication_id: pub.id }).catch(function () {}); }).then(function () { St.signaler("Publication créée, en idée : elle reste invisible pour la cliente"); St.aller("p/" + pub.id); }); });
    };
    if (p.type === "reel") {
      if (p.resultat_media_id && St.media(p.resultat_media_id) && !res) return suite([p.resultat_media_id]);
      if (!res) return St.signaler("Exportez d'abord la vidéo.", true);
      return ranger(p, res.blob, res.nom).then(function (m) { return St.maj("labo_projets", p.id, { resultat_media_id: m.id }).then(function () { return suite([m.id]); }); }).catch(function (x) { St.signaler("Non rangé : " + x.message, true); });
    }
    return photosFinies(p).then(function (fs) {
      return fs.reduce(function (pr, f) { return pr.then(function (ids) { return ranger(p, f.blob, f.nom).then(function (m) { return ids.concat([m.id]); }); }); }, Promise.resolve([]));
    }).then(suite).catch(function (x) { St.signaler("Non rangé : " + x.message, true); });
  }
  function photosFinies(p) {
    var couleur = St.foncee((St.espace(p.espace_id) || {}).couleur || "#A9553A");
    return Promise.all(p.recette.photos.map(function (ph, i) {
      var m = St.media(ph.media);
      return chargerImage(urlPleine(m)).catch(function () { return chargerImage(urlLegere(m)); }).then(function (img) {
        return new Promise(function (ok) { rendrePhoto(ph, img, couleur).toBlob(function (b) { ok({ blob: b, nom: nomFichier(p, "jpg").replace(/\.jpg$/, "-" + (i + 1) + ".jpg") }); }, "image/jpeg", .92); });
      });
    }));
  }
  function supprimerProjet(p) {
    if (!confirm("Supprimer cette création du Laboratoire ? Les fichiers déjà rangés dans la médiathèque y restent.")) return;
    St.supprimer("labo_projets", { id: p.id }).then(function () { St.signaler("Création supprimée"); if (S.route.query.projet === p.id) St.aller("laboratoire"); else { L.cle = null; rafraichir(); } }, function () {});
  }

  // ======================================================================
  // Choisir des médias dans la médiathèque de la cliente
  // ======================================================================
  function vignette(m) {
    if (m.type === "video") return el("span", { class: "labo-vig video" }, [el("video", { src: urlPleine(m) + "#t=0.1", muted: true, playsinline: true, preload: "metadata" }), St.icone("lecture")]);
    return el("span", { class: "labo-vig" }, [el("img", { src: urlLegere(m), alt: "", loading: "lazy" })]);
  }
  function choisirMedias(espaceId, type, deja) {
    return new Promise(function (ok) {
      var sel = {}, genre = "", zone = el("div", { class: "doc-choix labo-choix" }), puces = el("div", { class: "puces-filtre" }), compte = el("p", { class: "aide" });
      (deja || []).forEach(function (id) { sel[id] = true; });
      var tous = function () { return S.medias.filter(function (m) { return m.espace_id === espaceId && !m.corbeille_le && (m.type === "image" || (m.type === "video" && type === "reel")); }).sort(function (a, b) { return String(b.cree_le || "").localeCompare(String(a.cree_le || "")); }); };
      var peindre = function () {
        var l = tous(); puces.textContent = ""; zone.textContent = "";
        if (type === "reel") [["", "Tout"], ["video", "Vidéos"], ["image", "Photos"]].forEach(function (g) {
          var n = l.filter(function (m) { return !g[0] || m.type === g[0]; }).length;
          puces.appendChild(el("button", { type: "button", class: "puce" + (genre === g[0] ? " active" : ""), onclick: function () { genre = g[0]; peindre(); } }, [g[1], el("span", { text: String(n) })]));
        });
        l = l.filter(function (m) { return !genre || m.type === genre; }).slice(0, 200);
        if (!l.length) zone.appendChild(el("p", { class: "aide", text: "Rien dans la médiathèque de cette cliente pour l'instant. Utilisez « Importer »." }));
        l.forEach(function (m) {
          zone.appendChild(el("button", { type: "button", class: "doc-choix-el" + (sel[m.id] ? " choisi" : ""), "aria-pressed": sel[m.id] ? "true" : "false", onclick: function () { if (sel[m.id]) delete sel[m.id]; else sel[m.id] = true; peindre(); } },
            [vignette(m), el("small", { text: (m.dossier ? m.dossier + " · " : "") + nomMedia(m) })]));
        });
        var n = Object.keys(sel).length; compte.textContent = n ? n + (n > 1 ? " médias choisis" : " média choisi") : "Cliquez sur les médias à utiliser.";
      };
      peindre();
      St.fenetre({ titre: "Médiathèque de " + ((St.espace(espaceId) || {}).nom || ""), classe: "large", corps: [puces, zone, compte],
        actions: [{ texte: "Annuler" }, { texte: "Utiliser ces médias", principal: true, action: function (fermer) { fermer(); ok(tous().filter(function (m) { return sel[m.id]; }).map(function (m) { return m.id; })); } }] });
    });
  }

  // ======================================================================
  // Page d'accueil du Laboratoire : la consigne, puis les créations
  // ======================================================================
  function accueil() {
    var b = L.brouillon, actifs = St.espacesActifs();
    if (!b.espace || !St.espace(b.espace)) b.espace = (actifs[0] || {}).id || "";
    b.medias = b.medias.filter(function (id) { var m = St.media(id); return m && m.espace_id === b.espace; });
    var page = el("div", { class: "vue-labo pile" });
    page.appendChild(St.entete(null, "Laboratoire", "Écrivez ce que vous voulez : l'agent monte le réel ou retouche les photos à partir de la médiathèque de la cliente. Vous corrigez, puis vous exportez. Rien n'est publié sans vous."));
    var redessiner = function () { L.cle = null; rafraichir(); };
    var consigne = el("textarea", { rows: 4, "aria-label": "Votre consigne", "data-auto": "1", placeholder: b.type === "reel" ? "Par exemple : un réel de 15 secondes sur l'arrivée des pivoines, dynamique, avec une accroche et un appel à venir en boutique samedi." : "Par exemple : lumière naturelle, un peu plus chaud, cadré pour le fil Instagram, même rendu sur toute la série.",
      oninput: function () { b.consigne = consigne.value; } });
    consigne.value = b.consigne;
    var importer = el("input", { type: "file", multiple: true, hidden: true, accept: b.type === "reel" ? "video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp" : "image/jpeg,image/png,image/webp",
      onchange: function () {
        var fs = Array.prototype.slice.call(importer.files || []); if (!fs.length) return;
        St.signaler("Import de " + fs.length + (fs.length > 1 ? " fichiers…" : " fichier…"));
        fs.reduce(function (p, f) { return p.then(function () { return St.televerser(f, b.espace, "Laboratoire", { visibilite: "interne" }).then(function (m) { b.medias.push(m.id); }); }); }, Promise.resolve())
          .then(function () { St.signaler("Importé dans la médiathèque (Lili seule)"); }, function (e) { St.signaler("Import impossible : " + e.message, true); }).then(redessiner);
      } });
    var bande = el("div", { class: "labo-bande" }, b.medias.map(function (id, i) {
      var m = St.media(id);
      return el("span", { class: "labo-pris" }, [vignette(m), el("b", { text: String(i + 1) }), el("button", { type: "button", "aria-label": "Retirer", title: "Retirer", onclick: function () { b.medias.splice(i, 1); redessiner(); } }, [St.icone("fermer")])]);
    }).concat([
      el("button", { type: "button", class: "labo-ajout", onclick: function () { choisirMedias(b.espace, b.type, b.medias).then(function (ids) { b.medias = ids; redessiner(); }); } }, [St.icone("mediatheque"), "Choisir dans la médiathèque"]),
      el("button", { type: "button", class: "labo-ajout", onclick: function () { importer.click(); } }, [St.icone("plus"), "Importer depuis l'ordinateur"]), importer]));
    var champ = function (nom, c) { return el("label", { class: "labo-champ" }, [el("span", { text: nom }), c]); };
    var cliente = el("select", { onchange: function () { b.espace = cliente.value; b.medias = []; redessiner(); } }, actifs.map(function (e) { return el("option", { value: e.id, selected: e.id === b.espace, text: e.nom }); }));
    var format = el("select", { onchange: function () { b.format = format.value; } }, [el("option", { value: "", text: "Au choix de l'agent" })].concat(Object.keys(FORMATS).map(function (k) { return el("option", { value: k, selected: b.format === k, text: k + " · " + FORMATS[k][2] }); })));
    var duree = el("select", { onchange: function () { b.duree = duree.value; } }, [["", "Au choix de l'agent"], ["8", "Très court, 8 s"], ["15", "15 s"], ["30", "30 s"], ["60", "1 min"]].map(function (d) { return el("option", { value: d[0], selected: b.duree === d[0], text: d[1] }); }));
    var lancer = el("button", { type: "button", class: "btn-plein grand", onclick: function () {
      if (!b.espace) return St.signaler("Choisissez une cliente.", true);
      if (!b.medias.length) return St.signaler("Choisissez au moins une photo ou une vidéo.", true);
      lancer.disabled = true;
      var o = {}; if (b.format) o.format = b.format; if (b.duree && b.type === "reel") o.duree = +b.duree;
      St.creer("labo_projets", { espace_id: b.espace, type: b.type, titre: "", consigne: b.consigne.trim(), media_ids: b.medias.slice(), options: o, echanges: b.consigne.trim() ? [{ de: "lili", texte: b.consigne.trim(), le: new Date().toISOString() }] : [], modifie_le: new Date().toISOString() })
        .then(function (p) { L.brouillon = { type: b.type, espace: b.espace, medias: [], consigne: "", format: "", duree: "" }; St.aller("laboratoire?projet=" + p.id); demander(p, null); }, function () { lancer.disabled = false; });
    } }, [St.icone("etincelle"), b.type === "reel" ? "Monter la vidéo" : "Retoucher les photos"]);
    page.appendChild(el("section", { class: "labo-compo" }, [
      el("div", { class: "labo-types", role: "tablist" }, [["reel", "Monter un réel", "lecture"], ["photo", "Retoucher des photos", "publications"]].map(function (t) {
        return el("button", { type: "button", role: "tab", "aria-selected": b.type === t[0] ? "true" : "false", class: "labo-type" + (b.type === t[0] ? " actif" : ""), onclick: function () { b.type = t[0]; b.medias = b.medias.filter(function (id) { return t[0] === "reel" || St.media(id).type === "image"; }); redessiner(); } }, [St.icone(t[2]), t[1]]);
      })),
      el("div", { class: "labo-rangee" }, [champ("Cliente", cliente), champ("Format", format), b.type === "reel" ? champ("Durée", duree) : null]),
      el("div", {}, [el("p", { class: "labo-etiquette", text: b.type === "reel" ? "Vidéos et photos à monter" : "Photos à retoucher" }), bande]),
      el("div", {}, [el("p", { class: "labo-etiquette", text: "Votre consigne" }), consigne,
        el("div", { class: "labo-idees" }, IDEES[b.type].map(function (t) { return el("button", { type: "button", class: "puce", text: t, onclick: function () { b.consigne = t; consigne.value = t; consigne.focus(); } }); }))]),
      el("div", { class: "labo-lancer" }, [lancer, budget()])
    ]));
    var liste = projets().slice().sort(function (a, c) { return String(c.modifie_le || c.cree_le || "").localeCompare(String(a.modifie_le || a.cree_le || "")); });
    page.appendChild(St.bloc("Vos créations", liste.length || null, liste.length ? el("div", { class: "labo-grille" }, liste.map(function (p) {
      var e = St.espace(p.espace_id) || {}, m = St.media((p.media_ids || [])[0]), r = p.recette;
      return el("a", { class: "labo-carte", href: "#laboratoire?projet=" + p.id, style: { "--c": e.couleur || "#A9553A" } }, [
        el("span", { class: "labo-carte-visuel" }, [m ? vignette(m) : null, el("span", { class: "labo-carte-type", text: p.type === "photo" ? "Photos" : r ? sec(dureeTotale(r)) : "Réel" })]),
        el("b", { text: (r && r.titre) || p.titre || (L.travail[p.id] ? "En préparation…" : "Sans titre") }), el("small", { text: e.nom + " · " + St.ilya(p.modifie_le || p.cree_le) })]);
    })) : St.vide("Vos montages et retouches apparaîtront ici.")));
    page.appendChild(el("details", { class: "labo-savoir" }, [el("summary", { text: "Ce que le Laboratoire sait faire, et ce qu'il ne fait pas" }),
      el("div", { class: "labo-savoir-corps" }, [
        el("div", {}, [el("h3", { text: "Il sait" }), el("ul", {}, ["Choisir les meilleurs passages de vos vidéos et les monter au bon rythme.", "Recadrer en vertical, portrait ou carré autour du sujet.", "Écrire l'accroche des trois premières secondes et les textes à l'écran, dans les marges des réseaux.",
          "Harmoniser la lumière et les couleurs, sans effet voyant.", "Faire vivre des photos dans une vidéo (mouvements lents).", "Proposer l'image de couverture, la légende, les hashtags et le type de son.", "Retoucher et recadrer des photos pour chaque réseau."].map(function (t) { return el("li", { text: t }); }))]),
        el("div", {}, [el("h3", { text: "Il ne fait pas" }), el("ul", {}, ["Ajouter une musique du commerce : elle se pose dans Instagram ou TikTok au moment de publier, c'est là que les droits sont compris. Il vous dit laquelle chercher.",
          "Écouter les vidéos : pour sous-titrer quelqu'un qui parle, donnez-lui le texte dans la consigne.", "Effacer un objet, changer un fond ou lisser une peau.", "Publier : il prépare, vous décidez."].map(function (t) { return el("li", { text: t }); }))])])]));
    return page;
  }
  function budget() {
    if (St.X.demo) return el("p", { class: "aide", text: "Démonstration : le montage est fabriqué sur place, sans agent, et rien n'est enregistré." });
    var plafond = borne(reglageLabo().plafond, 0, 50, 6), bu = L.budget;
    if (!bu && !L.attentes.budget) { L.attentes.budget = true; St.appel("laboratoire", { action: "budget" }).then(function (x) { L.budget = x; var p = L.racine && L.racine.querySelector(".labo-budget"); if (p) p.replaceWith(budget()); }, function () { /* fonction pas encore en ligne */ }); }
    var changer = el("button", { type: "button", class: "btn-texte petit", text: "Modifier", onclick: function () {
      var v = prompt("Budget du Laboratoire par mois, en dollars (un montage coûte environ 0,15 $, une retouche 0,05 $) :", String(plafond)); if (v == null) return;
      v = Math.round(borne(String(v).replace(",", "."), 0, 50, plafond) * 100) / 100;
      var reg = Object.assign({}, ((S.reglages.filter(function (r) { return r.cle === "agents"; })[0] || {}).valeur) || {}); reg.laboratoire = Object.assign({}, reg.laboratoire || {}, { plafond: v });
      St.enregistrer("reglages", { cle: "agents", valeur: reg, modifie_le: new Date().toISOString() }).then(function () { if (L.budget) L.budget.plafond = v; St.signaler("Budget du Laboratoire : " + v + " $ par mois"); L.cle = null; rafraichir(); }, function () {});
    } });
    return el("p", { class: "aide labo-budget" }, [bu ? "Ce mois-ci : " + bu.demandes + (bu.demandes > 1 ? " demandes" : " demande") + ", environ " + String(bu.depense.toFixed(2)).replace(".", ",") + " $ sur " + plafond + " $. " : "Budget : " + plafond + " $ par mois, un montage coûte environ 0,15 $. ", changer]);
  }

  // ======================================================================
  // Page d'un projet : le lecteur, les corrections, l'agent
  // ======================================================================
  function champNombre(v, pas, min, max, sur) {
    var i = el("input", { type: "number", class: "labo-nombre", step: String(pas), min: String(min), max: String(max), "data-auto": "1", onchange: function () { sur(borne(i.value, min, max, v)); } });
    i.value = String(v); return i;
  }
  function choix(liste, v, sur, label) {
    var s = el("select", { "aria-label": label, onchange: function () { sur(s.value); } }, Object.keys(liste).map(function (k) { return el("option", { value: k, selected: k === v, text: liste[k] }); })); return s;
  }
  function curseurs(look, sur) {
    return el("div", { class: "labo-curseurs" }, REGLAGES.map(function (k) {
      var bas = k[0] === "vignette" || k[0] === "grain" ? 0 : -100, val = el("output", { text: String(look[k[0]] || 0) });
      var c = el("input", { type: "range", min: String(bas), max: "100", step: "1", "aria-label": k[1], oninput: function () { look[k[0]] = +c.value; val.textContent = c.value; sur(false); }, onchange: function () { sur(true); } });
      c.value = String(look[k[0]] || 0);
      return el("label", {}, [el("span", { text: k[1] }), c, val]);
    }));
  }
  function panneauAgent(p) {
    var r = p.recette, e = St.espace(p.espace_id) || {}, blocs = [];
    blocs.push(el("section", { class: "labo-carte-agent" }, [el("h3", {}, [St.icone("etincelle"), "Ce que l'agent a fait"]), el("p", { text: r.explication || "Voici le résultat." }),
      r.manque.length ? el("div", { class: "labo-manque" }, [el("b", { text: "Il manque" }), el("ul", {}, r.manque.map(function (t) { return el("li", { text: t }); }))]) : null]));
    if (p.type === "reel" && (r.musique.ambiance || r.musique.conseil)) blocs.push(el("section", { class: "labo-info" }, [el("h3", { text: "Le son à poser au moment de publier" }),
      el("p", { text: [r.musique.ambiance, r.musique.tempo].filter(Boolean).join(" · ") }), r.musique.idees.length ? el("ul", {}, r.musique.idees.map(function (t) { return el("li", { text: t }); })) : null,
      r.musique.conseil ? el("p", { class: "aside", text: r.musique.conseil }) : null]));
    if (p.type === "reel") blocs.push(el("section", { class: "labo-info" }, [el("h3", { text: "Image de couverture" }),
      el("p", { text: "À " + sec(r.couverture.temps) + (r.couverture.texte ? ", avec le titre « " + r.couverture.texte + " »" : "") + "." }),
      el("div", { class: "rangee" }, [el("button", { type: "button", class: "btn-texte petit", text: "Voir", onclick: function () { if (L.moteur) { L.moteur.arreter(); L.moteur.aller(r.couverture.temps); } } }),
        el("button", { type: "button", class: "btn-texte petit", text: "Télécharger l'image", onclick: function () { if (L.moteur) L.moteur.image(r.couverture.temps).then(function (b) { if (b) telecharger(b, nomFichier(p, "jpg").replace(/\.jpg$/, "-couverture.jpg")); }); } })])]));
    if (r.legende) {
      var zone = el("textarea", { rows: Math.min(9, Math.max(3, r.legende.split("\n").length + 1)), "aria-label": "Légende proposée", "data-auto": "1", onchange: function () { r.legende = zone.value; garder(p); } }); zone.value = r.legende;
      blocs.push(el("section", { class: "labo-info" }, [el("h3", { text: "Légende proposée" }), zone, r.hashtags.length ? el("p", { class: "labo-hashtags", text: r.hashtags.map(function (h) { return "#" + h; }).join(" ") }) : null,
        el("button", { type: "button", class: "btn-texte petit", onclick: function () { var t = zone.value + (r.hashtags.length ? "\n\n" + r.hashtags.map(function (h) { return "#" + h; }).join(" ") : ""); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { St.signaler("Légende copiée"); }, function () { St.signaler("Copie impossible", true); }); } }, [St.icone("copier"), "Copier"])]));
    }
    if (r.conseils.length) blocs.push(el("section", { class: "labo-info" }, [el("h3", { text: "Conseils" }), el("ul", {}, r.conseils.map(function (t) { return el("li", { text: t }); }))]));
    // Demander un changement
    var demande = el("textarea", { rows: 2, "aria-label": "Demander un changement", "data-auto": "1", placeholder: p.type === "reel" ? "Demander un changement : plus court, une autre accroche, commencer par le gros plan…" : "Demander un changement : plus lumineux, en noir et blanc, format story…" });
    var envoyer = el("button", { type: "button", class: "btn-plein", onclick: function () { var t = demande.value.trim(); if (!t) return St.signaler("Écrivez ce qu'il faut changer.", true); demander(p, t); } }, [St.icone("etincelle"), "Refaire avec l'agent"]);
    var fil = (p.echanges || []).slice(0, -1).filter(function (x) { return x.de === "lili"; }).slice(-4);
    blocs.push(el("section", { class: "labo-demande" }, [
      fil.length ? el("ol", { class: "labo-fil" }, fil.map(function (x) { return el("li", { text: x.texte }); })) : null,
      demande, el("div", { class: "rangee fin" }, [envoyer])]));
    blocs.push(el("p", { class: "aide", text: "Cliente : " + e.nom + ". Rien n'est envoyé ni publié : l'agent prépare, vous décidez." }));
    return el("aside", { class: "labo-panneau pile" }, blocs);
  }
  function sortie(p) {
    var res = L.resultats[p.id], deja = p.resultat_media_id && St.media(p.resultat_media_id);
    if (L.travail[p.id] === "export") return el("section", { class: "labo-sortie" }, [el("b", { text: "Export en cours : gardez cette page affichée" }), el("div", { class: "labo-export-barre" }, [el("i")]),
      el("button", { type: "button", class: "btn-texte petit", text: "Annuler", onclick: function () { if (L.annulerExport) L.annulerExport(); } })]);
    if (!res) return el("section", { class: "labo-sortie" }, [
      el("button", { type: "button", class: "btn-plein grand", onclick: function (ev) { exporter(p, ev.currentTarget); } }, [St.icone("telecharger"), "Exporter la vidéo"]),
      el("p", { class: "aide", text: "L'export dure le temps de la vidéo (" + sec(dureeTotale(p.recette)) + ")." + (deja ? " Une version est déjà rangée dans la médiathèque." : "") }),
      deja ? el("button", { type: "button", class: "btn-texte", text: "En faire une publication", onclick: function () { versPublication(p); } }) : null]);
    return el("section", { class: "labo-sortie" }, [
      el("b", { text: "Votre vidéo est prête" }),
      el("video", { class: "labo-resultat", src: res.url, controls: true, playsinline: true, loop: true }),
      res.mp4 ? null : el("p", { class: "aide alerte", text: "Ce navigateur a enregistré en WebM. Instagram demande du MP4 : exportez depuis Chrome ou Safari." }),
      el("div", { class: "rangee" }, [
        el("button", { type: "button", class: "btn-plein", onclick: function () { telecharger(res.blob, res.nom); } }, [St.icone("telecharger"), "Télécharger"]),
        el("button", { type: "button", class: "btn-texte", text: "Ranger dans la médiathèque", onclick: function (ev) { ev.currentTarget.disabled = true; ranger(p, res.blob, res.nom).then(function (m) { return St.maj("labo_projets", p.id, { resultat_media_id: m.id }); }).then(function () { St.signaler("Rangée dans la médiathèque, dossier Laboratoire (Lili seule)"); }, function (x) { St.signaler("Non rangée : " + x.message, true); }); } }),
        el("button", { type: "button", class: "btn-texte", text: "En faire une publication", onclick: function () { versPublication(p); } }),
        el("button", { type: "button", class: "btn-texte", text: "Refaire l'export", onclick: function () { delete L.resultats[p.id]; majSortie(p); } })])]);
  }
  function vueReel(p) {
    var r = p.recette, e = St.espace(p.espace_id) || {}, total = dureeTotale(r), d = dims(r.format);
    var toile = el("canvas", { class: "labo-toile", "aria-label": "Aperçu du montage" });
    var temps = el("span", { class: "labo-temps", text: "0:00 / " + chrono(total) }), tete = el("i", { class: "labo-tete" });
    var lecture = el("button", { type: "button", class: "btn-icone labo-lecture", "aria-label": "Lire", onclick: function () { if (m.etat.joue) m.arreter(); else m.jouer(); } }, [St.icone("lecture")]);
    var son = el("button", { type: "button", class: "btn-texte petit", onclick: function () { m.muet(!m.etat.muet); } });
    var segments = [];
    var piste = el("div", { class: "labo-piste", role: "slider", "aria-label": "Position dans la vidéo", "aria-valuemin": "0", "aria-valuemax": String(Math.round(total)), tabindex: "0",
      onpointerdown: function (ev) { var b = piste.getBoundingClientRect(), viser = function (x) { m.aller(Math.max(0, Math.min(1, (x - b.left) / b.width)) * total); }; viser(ev.clientX); piste.setPointerCapture(ev.pointerId); piste.onpointermove = function (ev2) { viser(ev2.clientX); }; piste.onpointerup = function () { piste.onpointermove = null; }; },
      onkeydown: function (ev) { if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") { ev.preventDefault(); ev.stopPropagation(); m.aller(m.etat.t + (ev.key === "ArrowRight" ? .5 : -.5)); } } },
      r.plans.map(function (pl, i) { var s = el("span", { style: { "flex-grow": String(dureePlan(pl)) }, title: "Plan " + (i + 1) + " · " + sec(dureePlan(pl)) }); segments.push(s); return s; }).concat([tete]));
    var lignesPlans = [];
    if (L.moteur) L.moteur.detruire();
    var m = L.moteur = creerMoteur(r, toile, { couleur: St.foncee(e.couleur || "#A9553A"),
      surTemps: function (t, tot, i) {
        temps.textContent = chrono(t) + " / " + chrono(tot); tete.style.left = (t / tot * 100) + "%"; piste.setAttribute("aria-valuenow", String(Math.round(t)));
        lignesPlans.forEach(function (l, j) { l.classList.toggle("actif", j === i); });
        if (m && m.etat.export) majExport(p, t / tot);
      },
      surEtat: function (et) { lecture.setAttribute("aria-label", et.joue ? "Pause" : "Lire"); lecture.textContent = ""; lecture.appendChild(St.icone(et.joue ? "pause" : "lecture")); son.textContent = et.muet ? "Activer le son" : "Couper le son"; } });
    son.textContent = "Activer le son";
    var pasDeSon = !r.plans.some(function (pl) { return pl.son; });
    // Les plans : ordre, durée, mouvement, transition
    var plans = el("ol", { class: "labo-plans" }, r.plans.map(function (pl, i) {
      var med = St.media(pl.media), video = med.type === "video", dmax = (p.options && p.options.durees || {})[med.id];
      var li = el("li", { class: "labo-plan" }, [
        el("button", { type: "button", class: "labo-plan-vig", title: "Aller à ce plan", onclick: function () { m.arreter(); m.aller(m.plans[i].debut + .01); } }, [vignette(med), el("b", { text: String(i + 1) })]),
        el("div", { class: "labo-plan-corps" }, [
          el("div", { class: "labo-plan-ligne" }, video ? [el("span", { text: "De" }), champNombre(pl.debut, .1, 0, dmax || 3600, function (v) { pl.debut = arr(Math.min(v, pl.fin - .3)); garder(p, true); }),
            el("span", { text: "à" }), champNombre(pl.fin, .1, .3, dmax || 3600, function (v) { pl.fin = arr(Math.max(v, pl.debut + .3)); garder(p, true); }), el("span", { class: "aside", text: "s de la vidéo" + (dmax ? " (" + sec(dmax) + ")" : "") })]
            : [el("span", { text: "Durée" }), champNombre(pl.fin, .1, .4, 10, function (v) { pl.fin = arr(v); garder(p, true); }), el("span", { class: "aside", text: "s" })]),
          el("div", { class: "labo-plan-ligne" }, [choix(MOUVEMENTS, pl.mouvement, function (v) { pl.mouvement = v; garder(p, true); }, "Mouvement"),
            i ? choix(TRANSITIONS, pl.transition, function (v) { pl.transition = v; garder(p, true); }, "Transition avec le plan d'avant") : null,
            video ? el("label", { class: "labo-coche" }, [el("input", { type: "checkbox", checked: pl.son ? true : null, onchange: function (ev) { pl.son = ev.currentTarget.checked; garder(p, true); } }), "Son d'origine"]) : null]),
          pl.note ? el("p", { class: "aside", text: pl.note }) : null]),
        el("div", { class: "labo-plan-actions" }, [
          el("button", { type: "button", class: "btn-icone", "aria-label": "Monter ce plan", title: "Plus tôt", disabled: i ? null : true, onclick: function () { r.plans.splice(i - 1, 0, r.plans.splice(i, 1)[0]); garder(p, true); } }, [St.icone("gauche", "tourne-haut")]),
          el("button", { type: "button", class: "btn-icone", "aria-label": "Descendre ce plan", title: "Plus tard", disabled: i < r.plans.length - 1 ? null : true, onclick: function () { r.plans.splice(i + 1, 0, r.plans.splice(i, 1)[0]); garder(p, true); } }, [St.icone("droite", "tourne-haut")]),
          el("button", { type: "button", class: "btn-icone", "aria-label": "Retirer ce plan", title: "Retirer", disabled: r.plans.length > 1 ? null : true, onclick: function () { r.plans.splice(i, 1); p.recette = normaliser(r, (p.options || {}).durees); garder(p, true); } }, [St.icone("corbeille")])])]);
      lignesPlans.push(li); return li;
    }));
    // Les textes à l'écran
    var textes = el("div", { class: "labo-textes" }, r.textes.map(function (tx, i) {
      var champ = el("input", { type: "text", "aria-label": "Texte à l'écran", "data-auto": "1", maxlength: "160", oninput: function () { tx.texte = champ.value; if (!m.etat.joue) m.dessiner(); }, onchange: function () { garder(p); } }); champ.value = tx.texte;
      return el("div", { class: "labo-texte" }, [champ,
        el("div", { class: "labo-plan-ligne" }, [el("span", { text: "De" }), champNombre(tx.de, .1, 0, total, function (v) { tx.de = arr(Math.min(v, tx.a - .3)); garder(p, true); }), el("span", { text: "à" }),
          champNombre(tx.a, .1, .3, arr(total), function (v) { tx.a = arr(Math.max(v, tx.de + .3)); garder(p, true); }), el("span", { class: "aside", text: "s" }),
          choix(STYLES, tx.style, function (v) { tx.style = v; garder(p); m.dessiner(); }, "Style"), choix(POSITIONS, tx.position, function (v) { tx.position = v; garder(p); m.dessiner(); }, "Position"),
          el("button", { type: "button", class: "btn-texte petit", text: "Voir", onclick: function () { m.arreter(); m.aller((tx.de + tx.a) / 2); } }),
          el("button", { type: "button", class: "btn-icone", "aria-label": "Retirer ce texte", title: "Retirer", onclick: function () { r.textes.splice(i, 1); garder(p, true); } }, [St.icone("corbeille")])])]);
    }).concat([el("button", { type: "button", class: "btn-texte", onclick: function () { var t = Math.min(Math.max(0, total - 2), m.etat.t); r.textes.push({ de: arr(t), a: arr(Math.min(total, t + 2)), texte: "Votre texte", style: "sous-titre", position: "bas", animation: "apparait" }); garder(p, true); } }, [St.icone("plus"), "Ajouter un texte"])]));
    var format = choix(Object.keys(FORMATS).reduce(function (o, k) { o[k] = k + " · " + FORMATS[k][2]; return o; }, {}), r.format, function (v) { r.format = v; garder(p, true); }, "Format");
    return el("div", { class: "labo-atelier" }, [
      el("div", { class: "labo-scene" }, [
        el("div", { class: "labo-ecran", style: { "aspect-ratio": d[0] + " / " + d[1], "--ratio": String(d[0] / d[1]) } }, [toile]),
        el("div", { class: "labo-commandes" }, [lecture, temps, el("span", { class: "espace" }), pasDeSon ? el("span", { class: "aside", text: "Sans son d'origine" }) : son]),
        piste,
        (L.zoneSortie = el("div", {}, [sortie(p)]))]),
      el("div", { class: "labo-reglages pile" }, [
        el("section", { class: "labo-bloc" }, [el("header", {}, [el("h3", { text: "Les plans" }), el("span", { class: "compte", text: r.plans.length + " · " + sec(total) }), format]), plans]),
        el("section", { class: "labo-bloc" }, [el("header", {}, [el("h3", { text: "Les textes à l'écran" }), el("span", { class: "compte", text: String(r.textes.length) })]), textes]),
        el("details", { class: "labo-bloc" }, [el("summary", { text: "Lumière et couleurs" }), curseurs(r.look, function (fin) { if (!m.etat.joue) m.dessiner(); if (fin) garder(p); })])]),
      panneauAgent(p)]);
  }
  function vuePhoto(p) {
    var r = p.recette, couleur = St.foncee((St.espace(p.espace_id) || {}).couleur || "#A9553A");
    if (L.moteur) { L.moteur.detruire(); L.moteur = null; }
    var cartes = r.photos.map(function (ph, i) {
      var m = St.media(ph.media), cadreVue = el("div", { class: "labo-photo-vue" }), img = null, avant = false;
      var peindre = function () { if (!img) return; var t = rendrePhoto(ph, img, couleur, avant); t.className = "labo-photo-toile"; cadreVue.textContent = ""; cadreVue.appendChild(t); if (avant) cadreVue.appendChild(el("span", { class: "labo-avant", text: "Avant" })); };
      chargerImage(urlPleine(m)).catch(function () { return chargerImage(urlLegere(m)); }).then(function (x) { img = x; peindre(); }, function () { cadreVue.appendChild(el("p", { class: "aide", text: "Photo illisible." })); });
      var comparer = el("button", { type: "button", class: "btn-texte petit", text: "Maintenir pour voir l'avant", onpointerdown: function () { avant = true; peindre(); }, onpointerup: function () { avant = false; peindre(); }, onpointerleave: function () { if (avant) { avant = false; peindre(); } },
        onkeydown: function (ev) { if (ev.key === " " && !avant) { avant = true; peindre(); } }, onkeyup: function () { if (avant) { avant = false; peindre(); } } });
      var texte = el("input", { type: "text", placeholder: "Texte à poser sur la photo (facultatif)", "aria-label": "Texte sur la photo", "data-auto": "1", maxlength: "160", oninput: function () { ph.texte = texte.value; peindre(); }, onchange: function () { garder(p); } }); texte.value = ph.texte || "";
      var formats = Object.keys(FORMATS).reduce(function (o, k) { o[k] = k + " · " + FORMATS[k][2]; return o; }, { original: "Format d'origine" });
      var cadrer = function (cle, min, max, nom) { var c = el("input", { type: "range", min: String(min), max: String(max), step: "0.01", "aria-label": nom, oninput: function () { ph[cle] = +c.value; peindre(); }, onchange: function () { garder(p); } }); c.value = String(ph[cle]); return el("label", {}, [el("span", { text: nom }), c]); };
      return el("section", { class: "labo-photo" }, [cadreVue,
        el("div", { class: "labo-photo-reglages pile-serree" }, [
          el("div", { class: "labo-plan-ligne" }, [el("b", { text: "Photo " + (i + 1) }), choix(formats, ph.format, function (v) { ph.format = v; garder(p); peindre(); }, "Format"), comparer]),
          ph.note ? el("p", { class: "aside", text: ph.note }) : null,
          curseurs(ph.reglages, function (fin) { peindre(); if (fin) garder(p); }),
          el("div", { class: "labo-curseurs" }, [cadrer("zoom", 1, 3, "Zoom"), cadrer("x", 0, 1, "Gauche / droite"), cadrer("y", 0, 1, "Haut / bas")]),
          el("label", { class: "labo-coche" }, [el("input", { type: "checkbox", checked: ph.noir_blanc ? true : null, onchange: function (ev) { ph.noir_blanc = ev.currentTarget.checked; garder(p); peindre(); } }), "Noir et blanc"]),
          texte, el("div", { class: "labo-plan-ligne" }, [choix(STYLES, ph.style, function (v) { ph.style = v; garder(p); peindre(); }, "Style du texte"), choix(POSITIONS, ph.position, function (v) { ph.position = v; garder(p); peindre(); }, "Position du texte")]),
          el("div", { class: "rangee" }, [
            el("button", { type: "button", class: "btn-plein petit", onclick: function () { if (img) rendrePhoto(ph, img, couleur).toBlob(function (b) { telecharger(b, nomFichier(p, "jpg").replace(/\.jpg$/, "-" + (i + 1) + ".jpg")); }, "image/jpeg", .92); } }, [St.icone("telecharger"), "Télécharger"]),
            el("button", { type: "button", class: "btn-texte petit", text: "Ranger dans la médiathèque", onclick: function (ev) { if (!img) return; var b0 = ev.currentTarget; b0.disabled = true; rendrePhoto(ph, img, couleur).toBlob(function (b) { ranger(p, b, nomFichier(p, "jpg").replace(/\.jpg$/, "-" + (i + 1) + ".jpg")).then(function () { St.signaler("Rangée dans la médiathèque, dossier Laboratoire (Lili seule)"); }, function (x) { b0.disabled = false; St.signaler("Non rangée : " + x.message, true); }); }, "image/jpeg", .92); } })])])]);
    });
    return el("div", { class: "labo-atelier photos" }, [
      el("div", { class: "labo-photos pile" }, cartes.concat([el("div", { class: "rangee" }, [el("button", { type: "button", class: "btn-texte", text: "En faire une publication avec " + (r.photos.length > 1 ? "ces photos" : "cette photo"), onclick: function () { versPublication(p); } })])])),
      panneauAgent(p)]);
  }
  function vueProjet(p) {
    var e = St.espace(p.espace_id) || {}, r = p.recette, page = el("div", { class: "vue-labo pile", style: { "--c": e.couleur || "#A9553A" } });
    page.appendChild(St.entete(e.nom + " · " + (p.type === "photo" ? "retouche" : "montage"), (r && r.titre) || p.titre || "Laboratoire", p.consigne ? "« " + p.consigne + " »" : null, [
      el("a", { class: "btn-texte", href: "#laboratoire" }, [St.icone("gauche"), "Laboratoire"]),
      el("button", { type: "button", class: "btn-texte danger", text: "Supprimer", onclick: function () { supprimerProjet(p); } })]));
    var enCours = L.travail[p.id];
    if (enCours && enCours !== "export") {
      if (L.moteur) { L.moteur.detruire(); L.moteur = null; }
      page.appendChild(el("section", { class: "labo-attente", role: "status" }, [el("span", { class: "labo-pouls" }), el("b", { text: enCours }), el("p", { class: "aide", text: "Comptez 30 secondes à une minute. Vous pouvez rester ici." }),
        el("div", { class: "labo-bande" }, (p.media_ids || []).map(St.media).filter(Boolean).map(vignette))]));
      return page;
    }
    if (!r) {
      page.appendChild(el("section", { class: "labo-attente" }, [el("b", { text: "Ce projet n'a pas encore de montage." }), el("div", { class: "labo-bande" }, (p.media_ids || []).map(St.media).filter(Boolean).map(vignette)),
        el("button", { type: "button", class: "btn-plein", onclick: function () { demander(p, null); } }, [St.icone("etincelle"), "Lancer l'agent"])]));
      return page;
    }
    if (!(r.plans || r.photos || []).length) { page.appendChild(St.vide("Les médias de ce projet ne sont plus dans la médiathèque.")); return page; }
    page.appendChild(p.type === "photo" ? vuePhoto(p) : vueReel(p));
    return page;
  }

  // La page garde son lecteur tant que rien n'a changé : le studio peut se redessiner sans couper la lecture ni l'export
  function rafraichir() { if (S.route && S.route.nom === "laboratoire" && St.X.demarre) { if (L.racine && L.racine.isConnected) { var n = construire(S.route); if (n !== L.racine) { L.racine.replaceWith(n); L.racine = n; } } else St.dessiner(false); } }
  function construire(r) {
    var id = (r.query || {}).projet || "", p = id ? projet(id) : null;
    var agent = p && L.travail[p.id] && L.travail[p.id] !== "export" ? L.travail[p.id] : "";
    var cle = id + "|" + agent + "|" + (p && p.recette ? "r" : "");
    if (L.racine && L.cle === cle && p && p.recette && !agent) return L.racine;
    if (!id && L.moteur) { L.moteur.detruire(); L.moteur = null; }
    if (p && p.recette) p.recette = normaliser(p.recette, (p.options || {}).durees);
    L.cle = cle;
    return id && !p ? el("div", { class: "vue-labo pile" }, [St.entete(null, "Laboratoire", "Cette création n'existe plus."), el("a", { class: "btn-texte", href: "#laboratoire", text: "Revenir au Laboratoire" })]) : p ? vueProjet(p) : accueil();
  }
  V.laboratoire = function (r) { L.racine = construire(r); return L.racine; };
  window.addEventListener("hashchange", function () { if (L.moteur && !/^#laboratoire\?projet=/.test(location.hash)) { if (L.annulerExport) L.annulerExport(); L.moteur.detruire(); L.moteur = null; L.cle = null; } });
  document.addEventListener("visibilitychange", function () { if (document.hidden && L.moteur && L.moteur.etat.export) St.signaler("L'export s'arrête quand la page est cachée : revenez dessus.", true); });
  St.laboratoire = { normaliser: normaliser, creerMoteur: creerMoteur, rendrePhoto: rendrePhoto, dureeTotale: dureeTotale, etat: L };
})(window.Studio);

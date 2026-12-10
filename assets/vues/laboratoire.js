/* Le Laboratoire (04/12/2026, demande d'Antonin) : #laboratoire et #laboratoire?projet=<id>. Lili seule.
   Lili choisit une cliente, des vidéos et des photos de sa médiathèque, écrit une consigne, et l'agent de montage
   (fonction « laboratoire », Claude) rend une RECETTE : plans, cadrage, mouvements, transitions, textes à l'écran,
   réglages d'image, conseil de son, image de couverture, légende. Cette page joue la recette dans un canvas (le
   « moteur »), laisse Lili la corriger (ordre et durée des plans, textes, couleurs) et l'exporte en vidéo avec
   MediaRecorder (MP4 dans Chrome et Safari). Type « photo » : retouche et cadrage par réseau, export en JPEG.
   Le fichier exporté ne rejoint la médiathèque (« Lili seule ») et ne devient une publication (idée, interne) que
   sur le clic de Lili. Rien n'est envoyé, validé ni publié. Table labo_projets ; démonstration : montage fabriqué
   sur place, sans appel à l'agent.
   Depuis la version « table de montage » : labo-montage.js (pistes, découpe, textes, musique), labo-musique.js
   (boucles libres de droits fabriquées dans le navigateur, import des musiques de Lili), labo-photo.js (atelier
   photo façon story). Ce fichier garde le moteur, la recette, l'accueil et les sorties.
   Limites connues : pas de musique du commerce (elle se pose dans Instagram ou TikTok, licence comprise), l'agent
   n'entend pas les vidéos (pas de sous-titres dictés), pas d'effacement d'objet ni de changement de fond. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V;
  var FORMATS = { "9:16": [1080, 1920, "Vertical : réel, story, TikTok"], "4:5": [1080, 1350, "Portrait : fil Instagram, Facebook, LinkedIn"], "1:1": [1080, 1080, "Carré"], "16:9": [1920, 1080, "Horizontal : YouTube, site"] };
  var STYLES = { accroche: "Accroche", impact: "Impact (capitales)", "sous-titre": "Sous-titre", bulle: "Bulle blanche", surligne: "Surligné", titre: "Titre élégant", neon: "Néon",
    contour: "Contour", retro: "Rétro (ombre décalée)", minimal: "Minimal espacé", etiquette: "Étiquette", liste: "Étiquettes de story (titre + lignes)", appel: "Appel à l'action", carton: "Carton plein écran" };
  var POSITIONS = { haut: "En haut", centre: "Au centre", bas: "En bas" };
  var MOUVEMENTS = { fixe: "Fixe", "zoom-avant": "Zoom avant", "zoom-arriere": "Zoom arrière", "vers-la-gauche": "Vers la gauche", "vers-la-droite": "Vers la droite", "vers-le-haut": "Vers le haut", "vers-le-bas": "Vers le bas" };
  var ANIMATIONS = { apparait: "Apparaît", monte: "Monte", pop: "Pop (rebond)", zoom: "Zoom d'impact", "mot-a-mot": "Mot à mot", karaoke: "Karaoké (mot en cours en couleur)", lettres: "Lettre par lettre",
    machine: "Machine à écrire", "glisse-gauche": "Arrive de la gauche", "glisse-droite": "Arrive de la droite", tombe: "Tombe et rebondit", balayage: "Balayage", flou: "Sort du flou", tremble: "Tremble", vague: "Vague", pulse: "Pulse" };
  var TRANSITIONS = { coupe: "Coupe", fondu: "Fondu", "fondu-noir": "Fondu au noir", glisse: "Glisse", "pousse-haut": "Pousse vers le haut", fouette: "Fouetté rapide", zoom: "Zoom", traverse: "Traversée (zoom à travers)",
    flou: "Flou", volet: "Volet", tourne: "Rotation", flash: "Flash" };
  var EFFETS = { aucun: "Aucun", impact: "Impact (coup de zoom)", secousse: "Secousse", pulsation: "Pulsation sur le rythme", net: "Mise au point", eclat: "Éclat de lumière", glitch: "Parasites" };
  var RAMPES = { aucune: "Constante", accelere: "Accélère (lent puis rapide)", ralentit: "Ralentit (rapide puis lent)" };
  var AMBIANCES = { "": "Aucune", cine: "Cinéma (bleu canard et orangé)", dore: "Heure dorée", argentique: "Argentique (noirs doux)", froid: "Froid et net", pastel: "Pastel lumineux" };
  var RAMPE = { accelere: [.6, 1.8], ralentit: [1.8, .6] };
  var REGLAGES = [["exposition", "Lumière"], ["contraste", "Contraste"], ["saturation", "Couleurs"], ["chaleur", "Chaleur"], ["vignette", "Vignette"], ["grain", "Grain"]];
  var IDEES = {
    reel: ["Un réel dynamique de 15 secondes, avec une accroche forte dès la première image.", "Les coulisses, rythme posé, 20 secondes, sous-titres pour regarder sans le son.",
      "Un avant / après de 10 secondes qui tourne en boucle.", "Une story verticale de 3 écrans pour annoncer la nouveauté de la semaine."],
    photo: ["Lumière naturelle, un peu plus chaud, cadré pour le fil Instagram.", "Une série cohérente pour un carrousel, même rendu sur toutes les photos.",
      "Une couverture de réel avec un titre court.", "Version story verticale, sujet bien centré."],
    serie: ["Une série « 5 raisons de venir », une raison par vidéo, dans le style de mon exemple.", "Le programme du week-end, une story par temps fort, avec les vraies heures de la page en lien.",
      "Les nouveautés de la semaine, une story par produit, titre court et prix.", "Les coulisses de l'événement, une story par moment, ton chaleureux."]
  };
  // État de la page (gardé entre deux dessins du studio pour ne pas couper une lecture ou un export)
  var L = { brouillon: { type: "reel", espace: "", medias: [], consigne: "", format: "", duree: "", inspis: [], lien: "" }, racine: null, cle: null, moteur: null,
    extraits: {}, resultats: {}, travail: {}, budget: null, attentes: {} };

  function borne(v, a, b, d) { v = +v; return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; }
  function arr(v) { return Math.round(v * 10) / 10; }
  function cent(v) { return Math.round(v * 100) / 100; }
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
    var c = look.chaleur || 0, amb = look.ambiance;
    ctx.save();
    // Ambiance de couleur (étalonnage) : des voiles posés sur toute l'image
    var voile = function (mode, couleur) { ctx.globalCompositeOperation = mode; ctx.fillStyle = couleur; ctx.fillRect(0, 0, W, H); };
    if (amb === "cine") { voile("soft-light", "rgba(0,110,130,.26)"); voile("overlay", "rgba(255,150,70,.10)"); }
    else if (amb === "dore") { voile("soft-light", "rgba(255,165,55,.30)"); voile("screen", "rgba(60,25,0,.10)"); }
    else if (amb === "argentique") { voile("lighten", "rgb(34,28,36)"); voile("soft-light", "rgba(240,190,140,.16)"); }
    else if (amb === "froid") { voile("soft-light", "rgba(60,140,255,.22)"); voile("overlay", "rgba(255,255,255,.05)"); }
    else if (amb === "pastel") { voile("screen", "rgba(70,55,60,.22)"); voile("soft-light", "rgba(255,200,215,.18)"); }
    ctx.globalCompositeOperation = "source-over";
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
  if (document.fonts && document.fonts.load) { document.fonts.load("700 20px Poppins").catch(function () {}); document.fonts.load("800 20px Poppins").catch(function () {}); }
  function arrondi(ctx, x, y, l, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, l, h, r); else ctx.rect(x, y, l, h); }
  // Les styles de texte : part de la largeur, graisse (ou « bodoni »), interligne, tout en capitales
  var ST = { accroche: [.088, "700", 1.16], impact: [.104, "900", 1.1, 1], "sous-titre": [.05, "600", 1.55], bulle: [.052, "600", 1.55], surligne: [.064, "800", 1.5],
    titre: [.1, "bodoni", 1.16], neon: [.084, "700", 1.2], contour: [.108, "900", 1.12, 1], retro: [.09, "900", 1.16, 1], minimal: [.036, "500", 1.8, 1],
    etiquette: [.037, "600", 1.55], liste: [.056, "700", 1.3], appel: [.05, "600", 1.55], carton: [.092, "bodoni", 1.22] };
  var FONDS = { "sous-titre": 1, bulle: 1, surligne: 1, etiquette: 1, appel: 1 };
  function rebond(k) { k = Math.max(0, Math.min(1, k)) - 1; return 1 + 2.70158 * k * k * k + 1.70158 * k * k; }
  function chute(k) { k = Math.max(0, Math.min(1, k)); var n = 7.5625, d = 2.75; return k < 1 / d ? n * k * k : k < 2 / d ? n * (k -= 1.5 / d) * k + .75 : k < 2.5 / d ? n * (k -= 2.25 / d) * k + .9375 : n * (k -= 2.625 / d) * k + .984375; }
  // Le texte en lignes de mots. Un passage entre *étoiles* est mis en valeur (couleur d'accent).
  function composer(ctx, texte, largeur, maj) {
    var mots = [], cur = "", curF = false, fort = false, s = String(texte || "");
    var pousse = function (nl) { if (cur) mots.push({ t: maj ? cur.toUpperCase() : cur, f: curF }); cur = ""; curF = false; if (nl) mots.push(null); };
    for (var i = 0; i < s.length; i++) { var ch = s.charAt(i); if (ch === "*") fort = !fort; else if (ch === "\n") pousse(true); else if (/\s/.test(ch)) pousse(); else { cur += ch; if (fort) curF = true; } }
    pousse();
    var esp = ctx.measureText(" ").width, lignes = [], l = null;
    var ferme = function () { if (l && l.mots.length) lignes.push(l); l = null; };
    mots.forEach(function (m) {
      if (!m) return ferme();
      m.w = ctx.measureText(m.t).width;
      if (l && l.l + esp + m.w > largeur) ferme();
      if (!l) l = { mots: [], l: 0 };
      m.x = l.mots.length ? l.l + esp : 0; l.l = m.x + m.w; l.mots.push(m);
    });
    ferme();
    return lignes.slice(0, 4);
  }
  // Étiquettes de story (07/12/2026) : la première ligne est le titre (« #1 », « 5 RAISONS », « BONUS »), en blanc sur une
  // pastille de couleur ; les lignes suivantes sont écrites dans cette couleur sur des bandes claires, une par ligne,
  // alignées à gauche. « accent » = la couleur, « fond » = la couleur des bandes, « couleur » = le texte du titre.
  // Sans position choisie, le bloc part de la marge gauche, un peu sous le milieu (là où Instagram ne couvre rien).
  function tracerListe(ctx, W, H, tx, p, duree, couleur) {
    var hex = /^#[0-9a-f]{6}$/i, k = borne(tx.taille, .4, 3, 1), taille = W * ST.liste[0] * k, grand = taille * 1.62;
    var accent = hex.test(tx.accent || "") ? tx.accent : (couleur || "#A9553A"), bande = hex.test(tx.fond || "") ? tx.fond : "#ffffff", encreTitre = hex.test(tx.couleur || "") ? tx.couleur : "#ffffff";
    var brut = String(tx.texte || "").replace(/\*/g, "").split("\n"), titre = (brut.shift() || "").trim(), corps = brut.join("\n").trim();
    if (!corps && titre.length > 22) { corps = titre; titre = ""; }
    ctx.save(); ctx.textBaseline = "middle"; ctx.textAlign = "left"; if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    var police = function (px, gras) { return gras + " " + px + "px Poppins, Geist, system-ui, sans-serif"; };
    ctx.font = police(taille, "700");
    var lignes = corps ? couper(ctx, corps, W * .74 * Math.max(1, k)).map(function (l) { return { t: l, l: ctx.measureText(l).width }; }) : [];
    ctx.font = police(grand, "800");
    var lt = titre ? ctx.measureText(titre).width : 0, padT = grand * .36, hT = titre ? grand * 1.2 : 0, pad = taille * .34, hL = taille * 1.42, pas = taille * 1.3;
    var large = Math.max(lt + padT * 2, lignes.reduce(function (m, l) { return Math.max(m, l.l + pad * 2); }, 0)), haut = hT + (lignes.length ? (lignes.length - 1) * pas + hL : 0) - (titre && lignes.length ? taille * .1 : 0);
    if (!large || !haut) { ctx.restore(); return null; }
    var x0 = tx.px != null ? borne(tx.px, 0, 1, .5) * W - large / 2   : W * .06, y0 = tx.py != null ? borne(tx.py, 0, 1, .5) * H - haut / 2 : tx.position === "haut" ? H * .16 : tx.position === "bas" ? H * .74 - haut : H * .56 - haut / 2;
    x0 = Math.max(W * .02, Math.min(W * .98 - large, x0));
    var t = p * duree, sortie = Math.max(0, Math.min(1, (duree - t) / .2)), anim = ANIMATIONS[tx.animation] ? tx.animation : "monte";
    // Chaque étage (titre, puis chaque ligne) arrive un peu après le précédent
    var etage = function (i, dessin) {
      var d = anim === "apparait" ? 0 : i * .09, e = Math.max(0, Math.min(1, (t - d) / .28)), doux = 1 - Math.pow(1 - e, 3), a = sortie * Math.min(1, e * 1.6), dx = 0, dy = 0, sc = 1;
      if (duree < .6) { a = 1; doux = 1; e = 1; }
      if (anim === "pop" || anim === "zoom" || anim === "tombe") sc = rebond(e);
      else if (anim === "glisse-gauche" || anim === "balayage" || anim === "machine" || anim === "mot-a-mot") dx = -(1 - doux) * W * .25;
      else if (anim === "glisse-droite") dx = (1 - doux) * W * .25;
      else if (anim !== "apparait") dy = (1 - doux) * taille * .8;
      if (a <= 0) return;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(dx, dy); dessin(sc); ctx.restore();
    };
    var pose = function (x, y, l, h, sc, dessin) { ctx.save(); ctx.translate(x + l / 2, y + h / 2); ctx.scale(sc, sc); ctx.translate(-l / 2, -h / 2); dessin(); ctx.restore(); };
    // Les bandes d'abord, le titre par-dessus : sa pastille mord sur la première ligne, comme dans une story
    lignes.forEach(function (l, i) {
      etage(i + (titre ? 1 : 0), function (sc) {
        var y = y0 + hT - (titre ? taille * .1 : 0) + i * pas;
        pose(x0, y, l.l + pad * 2, hL, sc, function () {
          ctx.shadowColor = "rgba(0,0,0,.16)"; ctx.shadowBlur = taille * .25; ctx.shadowOffsetY = taille * .05;
          ctx.fillStyle = bande; arrondi(ctx, 0, 0, l.l + pad * 2, hL, taille * .36); ctx.fill();
          ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
          ctx.font = police(taille, "700"); ctx.fillStyle = accent; ctx.fillText(l.t, pad, hL * .53);
        });
      });
    });
    if (titre) etage(0, function (sc) {
      pose(x0, y0, lt + padT * 2, hT, sc, function () {
        ctx.fillStyle = accent; arrondi(ctx, 0, 0, lt + padT * 2, hT, hT * .42); ctx.fill();
        ctx.font = police(grand, "800"); ctx.fillStyle = encreTitre; ctx.fillText(titre, padT, hT * .54);
      });
    });
    ctx.restore();
    return [x0 / W, y0 / H, large / W, haut / H];
  }
  // Un texte à l'écran. « p » : avancement de 0 à 1 dans sa durée ; « duree » en secondes ; marges de sécurité des réseaux.
  function tracerTexte(ctx, W, H, tx, p, duree, couleur) {
    if (tx.style === "liste") return tracerListe(ctx, W, H, tx, p, duree, couleur);
    var style = STYLES[tx.style] ? tx.style : "sous-titre", S0 = ST[style], vertical = H > W * 1.5, hex = /^#[0-9a-f]{6}$/i;
    var taille = W * S0[0] * borne(tx.taille, .4, 3, 1), axe = (tx.px == null ? .5 : borne(tx.px, 0, 1, .5)) * W;
    var marque = couleur || "#A9553A", accent = hex.test(tx.accent || "") ? tx.accent : (style === "bulle" || style === "etiquette" ? marque : "#FFD84A"), encre = hex.test(tx.couleur || "") ? tx.couleur : "#fff";
    ctx.save();
    ctx.font = S0[1] === "bodoni" ? "italic 500 " + taille + "px 'Bodoni Moda', Georgia, serif" : S0[1] + " " + taille + "px Geist, system-ui, sans-serif";
    ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.lineJoin = "round";
    if ("letterSpacing" in ctx) ctx.letterSpacing = style === "minimal" ? (taille * .22).toFixed(1) + "px" : "0px";
    var lignes = composer(ctx, tx.texte, W * (vertical ? .76 : .84), S0[3]);
    if (!lignes.length) { ctx.restore(); return null; }
    var inter = taille * S0[2], haut = lignes.length * inter, large = lignes.reduce(function (mx, l) { return Math.max(mx, l.l); }, 0);
    // Haut, centre, bas : hors des zones couvertes par l'interface (nom du compte en haut, légende et boutons en bas)
    var y0 = tx.py != null ? borne(tx.py, 0, 1, .5) * H - haut / 2 : style === "carton" || tx.position === "centre" ? H * .47 - haut / 2 : tx.position === "haut" ? H * (vertical ? .15 : .08) : H * (vertical ? .76 : .9) - haut;
    var boite = [(axe - large / 2 - taille * .5) / W, (y0 - inter * .1) / H, (large + taille) / W, (haut + inter * .2) / H];
    var t = p * duree, e = Math.min(1, t / .3), sortie = Math.max(0, Math.min(1, (duree - t) / .2)), doux = 1 - Math.pow(1 - e, 3), anim = ANIMATIONS[tx.animation] ? tx.animation : "apparait";
    var nb = lignes.reduce(function (n, l) { return n + l.mots.length; }, 0), alpha = sortie, dx = 0, dy = 0, sc = 1, flou = 0, clip = 1;
    var pasMot = Math.max(.08, Math.min(.32, duree * (anim === "karaoke" ? .85 : .6) / nb)), courant = Math.floor(t / pasMot);
    if (anim === "apparait") alpha *= e;
    else if (anim === "monte") { alpha *= e; dy = (1 - doux) * taille * .7; }
    else if (anim === "pop") { sc = rebond(t / .4); alpha *= Math.min(1, t / .1); }
    else if (anim === "zoom") { sc = 1 + (1 - doux) * 1.1; alpha *= e; }
    else if (anim === "glisse-gauche" || anim === "glisse-droite") { dx = (anim === "glisse-gauche" ? -1 : 1) * (1 - doux) * W * .6; alpha *= Math.min(1, t / .12); }
    else if (anim === "tombe") { dy = -(1 - chute(t / .6)) * H * .22; alpha *= Math.min(1, t / .1); }
    else if (anim === "flou") { flou = (1 - doux) * taille * .3; alpha *= e; }
    else if (anim === "balayage") clip = 1 - Math.pow(1 - Math.min(1, t / .45), 3);
    else if (anim === "tremble") { if (t < .45) { var q = 1 - t / .45; dx = Math.sin(t * 90) * taille * .09 * q; dy = Math.cos(t * 70) * taille * .09 * q; } alpha *= Math.min(1, t / .08); }
    else if (anim === "pulse") { sc = 1 + .045 * Math.sin(t * Math.PI * 3.2); alpha *= e; }
    if (style === "carton") { ctx.globalAlpha = Math.min(1, t / .25) * sortie; ctx.fillStyle = hex.test(tx.fond || "") ? tx.fond : marque; ctx.fillRect(0, 0, W, H); }
    var cx = axe, cy = y0 + haut / 2;
    ctx.translate(cx + dx, cy + dy); ctx.scale(sc, sc); if (style === "surligne") ctx.rotate(-.025); ctx.translate(-cx, -cy);
    if (flou > .5) ctx.filter = "blur(" + flou.toFixed(1) + "px)";
    if (clip < 1) { ctx.beginPath(); ctx.rect(axe - large / 2 - taille, y0 - inter, (large + taille * 2) * clip, haut + inter * 2); ctx.clip(); }
    // Un mot (ou un morceau de mot) dans son style
    function peindre(str, x, y, fort, a) {
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * a)); ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
      if (FONDS[style]) { ctx.fillStyle = style === "surligne" ? "#1E1A17" : style === "bulle" || style === "etiquette" ? (fort ? accent : "#1E1A17") : (fort ? accent : "#fff"); ctx.fillText(str, x, y); return; }
      var plein = fort ? accent : encre;
      if (style === "impact") { ctx.lineWidth = taille * .17; ctx.strokeStyle = "#000"; ctx.strokeText(str, x, y); ctx.fillStyle = plein; ctx.fillText(str, x, y); }
      else if (style === "neon") { var lueur = fort ? "#fff" : (hex.test(tx.couleur || "") ? tx.couleur : accent); ctx.shadowColor = lueur; ctx.shadowBlur = taille * .55; ctx.fillStyle = lueur; ctx.fillText(str, x, y); ctx.shadowBlur = taille * .16; ctx.fillStyle = "#fff"; ctx.fillText(str, x, y); }
      else if (style === "contour") { if (fort) { ctx.fillStyle = accent; ctx.fillText(str, x, y); } else { ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = taille * .2; ctx.lineWidth = taille * .045; ctx.strokeStyle = encre; ctx.strokeText(str, x, y); } }
      else if (style === "retro") { ctx.fillStyle = fort ? "#fff" : accent; ctx.fillText(str, x + taille * .07, y + taille * .07); ctx.fillStyle = fort ? accent : encre; ctx.lineWidth = taille * .03; ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.strokeText(str, x, y); ctx.fillText(str, x, y); }
      else {
        if (style !== "carton") { ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = taille * .28; ctx.shadowOffsetY = taille * .04; }
        if (style === "accroche") { ctx.lineWidth = taille * .09; ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.strokeText(str, x, y); }
        ctx.fillStyle = plein; ctx.fillText(str, x, y);
      }
    }
    var gi = 0, gl = 0;
    lignes.forEach(function (ligne, i) {
      var y = y0 + inter * i + inter / 2, gauche = axe - ligne.l / 2, lv = ligne.l, gi0 = gi, gl0 = gl;
      // Largeur déjà écrite (le fond suit le texte qui arrive)
      if (anim === "mot-a-mot") { var vus = Math.max(0, Math.min(ligne.mots.length, courant + 1 - gi0)); lv = vus ? ligne.mots[vus - 1].x + ligne.mots[vus - 1].w : 0; }
      else if (anim === "machine") { var reste = Math.floor(t / .04) + 1 - gl0; lv = 0; ligne.mots.forEach(function (m) { if (reste > 0) lv = m.x + (reste >= m.t.length ? m.w : ctx.measureText(m.t.slice(0, reste)).width); reste -= m.t.length; }); }
      if (FONDS[style] && lv > 0) {
        var px = taille * .5;
        ctx.globalAlpha = alpha; ctx.shadowColor = "transparent";
        ctx.fillStyle = style === "sous-titre" ? "rgba(0,0,0,.66)" : style === "bulle" ? "#fff" : style === "surligne" ? accent : style === "appel" ? marque : "rgba(251,248,243,.94)";
        arrondi(ctx, gauche - px, y - inter * .46, lv + px * 2, inter * .92, style === "sous-titre" ? taille * .28 : style === "bulle" ? taille * .42 : style === "surligne" ? taille * .1 : inter); ctx.fill();
      }
      ligne.mots.forEach(function (m) {
        var x = gauche + m.x, fort = m.f, a = 1, k, j;
        if (anim === "mot-a-mot") { if (gi > courant) { gi++; gl += m.t.length; return; } k = rebond((t - gi * pasMot) / .16); ctx.save(); ctx.translate(x + m.w / 2, y); ctx.scale(k, k); peindre(m.t, -m.w / 2, 0, fort, 1); ctx.restore(); }
        else if (anim === "karaoke") { var ici = gi === Math.min(courant, nb - 1); a = gi > courant ? .5 : 1; if (ici) { ctx.save(); ctx.translate(x + m.w / 2, y); ctx.scale(1.1, 1.1); peindre(m.t, -m.w / 2, 0, true, e); ctx.restore(); } else peindre(m.t, x, y, fort, a * e); }
        else if (anim === "machine") { var n = Math.floor(t / .04) + 1 - gl; if (n > 0) peindre(m.t.slice(0, n), x, y, fort, 1); }
        else if (anim === "lettres" || anim === "vague") {
          for (j = 0; j < m.t.length; j++) {
            var xl = x + (j ? ctx.measureText(m.t.slice(0, j)).width : 0), kl = anim === "lettres" ? Math.max(0, Math.min(1, (t - (gl + j) * .035) / .25)) : e;
            var yl = anim === "lettres" ? (1 - (1 - Math.pow(1 - kl, 3))) * taille * .55 : Math.sin(t * 5 - (gl + j) * .55) * taille * .1;
            if (kl > 0) peindre(m.t.charAt(j), xl, y + yl, fort, kl);
          }
        }
        else peindre(m.t, x, y, fort, 1);
        gi++; gl += m.t.length;
      });
    });
    ctx.restore();
    return boite;
  }

  // ======================================================================
  // La recette : remise d'aplomb (durées réelles des médias, bornes), durée totale
  // ======================================================================
  function regler(look) { var r = {}; REGLAGES.forEach(function (k) { r[k[0]] = Math.round(borne((look || {})[k[0]], k[0] === "vignette" || k[0] === "grain" ? 0 : -100, 100, 0)); }); if ((look || {}).noir_blanc) r.noir_blanc = true; if ((look || {}).filtre) r.filtre = String(look.filtre).slice(0, 30); if (AMBIANCES[(look || {}).ambiance]) r.ambiance = look.ambiance; return r; }
  function bruitValide(id) {
    id = String(id || "").trim(); var Mu = St.laboMusique;
    if (/^media:/.test(id)) return St.media(id.slice(6)) ? id : "";
    return Mu && Mu.bruits.some(function (b) { return b.id === id; }) ? id : "";
  }
  function normaliser(r, durees) {
    r = r || {}; durees = durees || {};
    if (r.type === "photo") {
      r.photos = (r.photos || []).filter(function (p) { return p && St.media(p.media); }).map(function (p) {
        // Le texte proposé par l'agent devient un calque comme les autres (déplaçable, modifiable)
        var calques = (Array.isArray(p.calques) ? p.calques : []).filter(function (c) { return c && c.t; }).slice(0, 60), texte = String(p.texte || "").trim().slice(0, 160);
        if (texte) calques.push({ t: "texte", texte: texte, genre: p.style === "etiquette" || p.style === "appel" || p.style === "sous-titre" ? "fond" : p.style === "accroche" ? "gras" : "elegant", x: .5, y: p.position === "haut" ? .16 : p.position === "centre" ? .5 : .8, taille: 1, couleur: "#ffffff" });
        return { media: p.media, format: FORMATS[p.format] || p.format === "original" ? p.format : "4:5", x: borne(p.x, 0, 1, .5), y: borne(p.y, 0, 1, .5), zoom: borne(p.zoom, 1, 3, 1), reglages: regler(p.reglages),
          noir_blanc: !!p.noir_blanc, calques: calques, note: String(p.note || "").slice(0, 300) };
      });
    } else {
      r.type = "reel"; r.format = FORMATS[r.format] ? r.format : "9:16";
      r.plans = (r.plans || []).filter(function (p) { return p && St.media(p.media); }).map(function (p) {
        var m = St.media(p.media), video = m.type === "video", d = durees[m.id], debut = 0, fin;
        if (video) { debut = borne(p.debut, 0, d ? Math.max(0, d - .4) : 3600, 0); fin = borne(p.fin, debut + .4, d || 3600, debut + 2); }
        else fin = borne((+p.fin || 0) - (+p.debut || 0), .4, 10, 1.8);
        return { media: m.id, debut: cent(debut), fin: cent(fin), vitesse: video ? borne(p.vitesse, .5, 2, 1) : 1, mouvement: MOUVEMENTS[p.mouvement] ? p.mouvement : (video ? "fixe" : "zoom-avant"),
          x: borne(p.x, 0, 1, .5), y: borne(p.y, 0, 1, .5), zoom: borne(p.zoom, 1, 3, 1), transition: TRANSITIONS[p.transition] ? p.transition : "coupe", effet: EFFETS[p.effet] ? p.effet : "aucun", rampe: video && RAMPE[p.rampe] ? p.rampe : "aucune", bruit: bruitValide(p.bruit), son: video && p.son !== false, note: String(p.note || "").slice(0, 200) };
      });
      var total = dureeTotale(r);
      r.textes = (r.textes || []).filter(function (t) { return t && String(t.texte || "").trim(); }).map(function (t) {
        var de = borne(t.de, 0, Math.max(0, total - .5), 0), a = borne(t.a, de + .5, Math.max(de + .5, total), Math.min(total, de + 2));
        var x = { de: cent(de), a: cent(a), texte: String(t.texte).slice(0, 160), style: STYLES[t.style] ? t.style : "sous-titre", position: POSITIONS[t.position] ? t.position : "bas", animation: ANIMATIONS[t.animation] ? t.animation : "apparait" };
        if (t.px != null && t.py != null) { x.px = borne(t.px, 0, 1, .5); x.py = borne(t.py, 0, 1, .5); }
        if (t.taille && +t.taille !== 1) x.taille = borne(t.taille, .4, 3, 1);
        ["couleur", "accent", "fond"].forEach(function (k) { if (/^#[0-9a-f]{6}$/i.test(t[k] || "")) x[k] = t[k]; });
        return x;
      });
      r.look = regler(r.look);
      r.habillage = { bandes: !!(r.habillage || {}).bandes, progression: !!(r.habillage || {}).progression };
      var mu = r.musique || {}; r.musique = { ambiance: String(mu.ambiance || ""), tempo: String(mu.tempo || ""), idees: (mu.idees || []).map(String).slice(0, 4), conseil: String(mu.conseil || ""), volume_origine: Math.round(borne(mu.volume_origine, 0, 100, 100)), volume_bruits: Math.round(borne(mu.volume_bruits, 0, 100, 80)) };
      // La piste posée sur le montage : un morceau de la bibliothèque du Laboratoire, ou un fichier audio importé (« media:<id> »)
      var pi = mu.piste || (mu.bibliotheque ? { id: String(mu.bibliotheque).trim() } : null), Mu = St.laboMusique;
      if (pi && !mu.piste && Mu) { pi.debut = Mu.decalage(pi.id); pi.bpm = Mu.bpm(pi.id); if (!/^media:/.test(pi.id) && !Mu.fiche(pi.id)) pi = null; }
      if (pi && pi.id && (!/^media:/.test(pi.id) || St.media(String(pi.id).slice(6)))) r.musique.piste = { id: String(pi.id), debut: cent(borne(pi.debut, 0, 600, 0)), volume: Math.round(borne(pi.volume, 0, 100, 70)), fondu: pi.fondu !== false, bpm: Math.round(borne(pi.bpm, 0, 220, 0) * 10) / 10 };
      r.couverture = { temps: arr(borne((r.couverture || {}).temps, 0, total, 0)), texte: String((r.couverture || {}).texte || "").slice(0, 80) };
    }
    r.titre = String(r.titre || "").slice(0, 120); r.legende = String(r.legende || ""); r.explication = String(r.explication || "");
    ["hashtags", "conseils", "manque"].forEach(function (k) { r[k] = (Array.isArray(r[k]) ? r[k] : []).map(function (x) { return String(x).replace(/^#/, "").trim(); }).filter(Boolean).slice(0, 12); });
    return r;
  }
  // Rampe de vitesse : la vidéo passe de 0,6 à 1,8 fois sa vitesse (ou l'inverse) le long du plan
  function dureePlan(p) { var d = (p.fin - p.debut) / (p.vitesse || 1), r = RAMPE[p.rampe]; if (r) d *= Math.log(r[1] / r[0]) / (r[1] - r[0]); return Math.max(.2, d); }
  // Secondes de la source écoulées depuis « debut » après « local » secondes de montage, et l'inverse
  function sourceA(p, local) { var D = p.fin - p.debut, v = p.vitesse || 1, r = RAMPE[p.rampe]; if (!r || D <= 0) return local * v; return Math.max(0, Math.min(D, D * r[0] / (r[1] - r[0]) * (Math.exp(local * v * (r[1] - r[0]) / D) - 1))); }
  function localA(p, src) { var D = p.fin - p.debut, v = p.vitesse || 1, r = RAMPE[p.rampe]; if (!r || D <= 0) return src / v; return D / (v * (r[1] - r[0])) * Math.log(1 + (r[1] - r[0]) * Math.max(0, Math.min(D, src)) / (D * r[0])); }
  function tauxA(p, src) { var D = p.fin - p.debut, v = p.vitesse || 1, r = RAMPE[p.rampe]; if (!r || D <= 0) return v; return Math.max(.25, Math.min(4, v * (r[0] + (r[1] - r[0]) * Math.max(0, Math.min(1, src / D))))); }
  // Chaque coupe d'un montage rendu par l'agent est posée sur le temps de la musique le plus proche (il vise les temps,
  // le studio garantit le calage) ; les textes suivent la coupe qu'ils accompagnaient.
  function calerSurMusique(r, durees) {
    var mu = r.musique && r.musique.piste, b = mu && mu.bpm; if (!b || !(r.plans || []).length) return r;
    var temps = 60 / b, cumul = 0, avant = [0], apres = [0], ancien = 0;
    r.plans.forEach(function (pl) {
      var m = St.media(pl.media), video = m && m.type === "video", d = dureePlan(pl), eff = (pl.fin - pl.debut) / d, n = Math.max(1, Math.round((cumul + d) / temps) - Math.round(cumul / temps)), nd = Math.round(cumul / temps) * temps + n * temps - cumul;
      ancien += d;
      if (video) { var max = (durees || {})[pl.media] || 3600; while (pl.debut + nd * eff > max + .01 && nd > temps * 1.5) nd -= temps; pl.fin = cent(Math.min(max, pl.debut + nd * eff)); }
      else pl.fin = cent(Math.min(10, nd));
      cumul += dureePlan(pl); avant.push(ancien); apres.push(cumul);
    });
    var deplace = function (t) { for (var i = avant.length - 1; i >= 0; i--) if (t >= avant[i] - .001) return apres[i] + Math.min(t - avant[i], (apres[i + 1] != null ? apres[i + 1] - apres[i] : 1e9)); return t; };
    (r.textes || []).forEach(function (t) { var d = t.a - t.de; t.de = cent(deplace(t.de)); t.a = cent(Math.min(cumul, Math.max(t.de + Math.min(d, 1), deplace(t.a)))); });
    if (r.couverture) r.couverture.temps = arr(Math.min(cumul, deplace(r.couverture.temps || 0)));
    return r;
  }
  function musiquesPourAgent(espace_id) {
    var Mu = St.laboMusique; if (!Mu) return [];
    return Mu.liste.map(function (d) { return { id: d.id, nom: d.nom, ambiance: d.ambiance, bpm: d.bpm, genre: d.vrai ? "morceau" : "boucle" }; })
      .concat(Mu.biblio(espace_id).slice(0, 12).map(function (m) { return { id: "media:" + m.id, nom: Mu.nom("media:" + m.id), ambiance: "Musique déposée par Lili dans sa bibliothèque", bpm: Mu.bpm("media:" + m.id), genre: "lili" }; }));
  }
  // Le son choisi par Lili pour CE montage (formulaire du Laboratoire) : « aucune », un morceau du studio ou « media:<id> »
  function musiqueVoulue(p) {
    var v = String((p.options || {}).musique || ""), Mu = St.laboMusique;
    if (!v || !Mu) return ""; if (v === "aucune") return v;
    return (/^media:/.test(v) ? St.media(v.slice(6)) : Mu.fiche(v)) ? v : "";
  }
  // Tempo d'un son déposé, mesuré une fois (les coupes se calent dessus)
  function tempoVoulu(id) {
    var Mu = St.laboMusique; if (!id || id === "aucune" || !/^media:/.test(id) || Mu.bpm(id)) return Promise.resolve();
    return Mu.tampon(id).then(function (t) { var b = Mu.bpmDe(t); if (b) Mu.noterBpm(id, b); }, function () { /* tempo inconnu : pas de calage */ });
  }
  function imposerMusique(r, v) {
    var Mu = St.laboMusique; if (!v || !r || r.type === "photo") return r;
    r.musique = r.musique || {};
    if (v === "aucune") { delete r.musique.piste; delete r.musique.bibliotheque; return r; }
    delete r.musique.bibliotheque;
    r.musique.piste = { id: v, debut: Mu.decalage(v), volume: (r.musique.piste || {}).volume || 70, fondu: true, bpm: Mu.bpm(v) };
    return r;
  }
  function bruitagesPourAgent(espace_id) {
    var Mu = St.laboMusique; if (!Mu) return [];
    return Mu.bruits.map(function (b) { return { id: b.id, nom: b.nom }; }).concat(Mu.bruitsBiblio(espace_id).slice(0, 30).map(function (m) { return { id: "media:" + m.id, nom: Mu.nom("media:" + m.id), genre: "lili" }; }));
  }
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
    var plans = [], total = 0, reserve = {}, prets = Promise.resolve(), raf = 0, avant = 0, finis = false, morts = false;
    var etat = { t: 0, joue: false, muet: false, boucle: true, courant: -1, export: false, boites: [] };
    var son = { ctx: null, gain: null, source: null, tampon: null, cle: "", depart: null, bruits: null, tampons: {}, joues: [] };

    // Les plans : une source par plan (une vidéo citée deux fois a deux lecteurs, pour préparer le raccord). Quand la
    // recette change, « batir » garde les sources déjà chargées : pas de rechargement à chaque retouche.
    function charger(x) {
      if (!x.video) return chargerImage(urlPleine(x.m)).catch(function () { return chargerImage(urlLegere(x.m)); }).then(function (i) { x.src = i; }, function () { x.src = null; });
      return new Promise(function (ok) {
        var v = document.createElement("video"); v.crossOrigin = "anonymous"; v.playsInline = true; v.muted = true; v.preload = "auto";
        var fini = function () { ok(); }; v.addEventListener("loadeddata", fini, { once: true }); v.addEventListener("error", fini, { once: true }); setTimeout(fini, 12000);
        v.addEventListener("seeked", function () { if (!etat.joue && !morts) dessiner(); });
        v.src = urlPleine(x.m); x.src = v; v.currentTime = x.p.debut || 0;
      });
    }
    function liberer(s) { if (s && s.tagName === "VIDEO") { try { s.pause(); s.removeAttribute("src"); s.load(); } catch (e) { /* déjà libérée */ } } }
    function batir() {
      if (etat.joue) arreter();
      var vus = {}, anciens = reserve, attentes = []; reserve = {}; plans = []; total = 0;
      recette.plans.forEach(function (p) {
        var m = St.media(p.media); if (!m) return;
        var n = vus[m.id] = (vus[m.id] || 0) + 1, cle = m.id + "#" + n, x = { p: p, m: m, debut: total, duree: dureePlan(p), video: m.type === "video", src: null, cle: cle };
        total += x.duree; plans.push(x);
        if (anciens[cle]) { x.src = reserve[cle] = anciens[cle]; delete anciens[cle]; }
        else attentes.push(charger(x).then(function () { if (x.src) reserve[cle] = x.src; }));
      });
      Object.keys(anciens).forEach(function (k) { liberer(anciens[k]); });
      etat.t = Math.max(0, Math.min(etat.t, total - .01)); etat.courant = -1;
      prets = Promise.all(attentes).then(function () { if (!morts) aller(etat.t); });
      if (!attentes.length) aller(etat.t);
      return prets;
    }
    function format() { d = dims(recette.format); W = toile.width = d[0]; H = toile.height = d[1]; dessiner(); }

    function indexA(t) { for (var i = plans.length - 1; i >= 0; i--) if (t >= plans[i].debut) return i; return 0; }
    function tempsFort(t) { var mu = recette.musique && recette.musique.piste, b = mu && mu.bpm ? 60 / mu.bpm : .5; return (((t + (mu ? +mu.debut || 0 : 0)) % b) + b) % b / b; }
    function tracerPlan(x, local, flouEnPlus) {
      var s = x.src, sl = s ? (x.video ? s.videoWidth : s.naturalWidth) : 0, sh = s ? (x.video ? s.videoHeight : s.naturalHeight) : 0;
      if (!sl || !sh) { ctx.fillStyle = "#1E1A17"; ctx.fillRect(0, 0, W, H); return; }
      var k = Math.max(0, Math.min(1, local / x.duree)), p = x.p, z = p.zoom, g = null, mv = p.mouvement, ef = p.effet, fl = flouEnPlus || 0, ox = 0, oy = 0;
      if (mv === "zoom-avant") z *= 1 + .09 * k; else if (mv === "zoom-arriere") z *= 1.09 - .09 * k;
      else if (mv !== "fixe") { z *= 1.1; var a = (k - .5) * .09; g = mv === "vers-la-gauche" ? [-a, 0] : mv === "vers-la-droite" ? [a, 0] : mv === "vers-le-haut" ? [0, -a] : [0, a]; }
      // Effets : un coup de zoom à l'entrée, une secousse, une pulsation sur les temps de la musique, une mise au point
      if (ef === "impact") z *= 1 + .16 * Math.pow(1 - Math.min(1, local / .3), 3);
      else if (ef === "secousse") { z *= 1.05; if (local < .42) { var q = 1 - local / .42; ox = Math.sin(local * 95) * .018 * q; oy = Math.cos(local * 80) * .018 * q; } }
      else if (ef === "pulsation") z *= 1 + .05 * Math.pow(1 - tempsFort(x.debut + local), 3);
      else if (ef === "net") fl += Math.pow(1 - Math.min(1, local / .5), 2) * W * .022;
      if (ox || oy) g = [(g ? g[0] : 0) + ox, (g ? g[1] : 0) + oy];
      var c = cadre(sl, sh, W, H, p.x, p.y, z, g);
      ctx.filter = filtre(recette.look, recette.look && recette.look.noir_blanc) + (fl > .6 ? " blur(" + fl.toFixed(1) + "px)" : ""); ctx.drawImage(s, c[0], c[1], c[2], c[3], 0, 0, W, H); ctx.filter = "none";
    }
    function autour(z, angle, f) { ctx.save(); ctx.translate(W / 2, H / 2); if (angle) ctx.rotate(angle); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2); f(); ctx.restore(); }
    function dessiner() {
      if (!plans.length) { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); etat.boites = []; if (o.surTemps) o.surTemps(0, 0, -1); return; }
      var t = Math.min(etat.t, total - .001), i = indexA(t), x = plans[i], local = t - x.debut, tr = x.p.transition, dT = Math.min(tr === "fouette" ? .26 : tr === "fondu-noir" ? .3 : tr === "flash" ? .28 : .36, x.duree / 2);
      ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      if (i > 0 && tr !== "coupe" && local < dT) {
        var k = local / dT, e = 1 - Math.pow(1 - k, 3), pr = plans[i - 1], j;
        if (tr === "fondu") { tracerPlan(pr, pr.duree); ctx.globalAlpha = k; tracerPlan(x, local); }
        else if (tr === "fondu-noir") { tracerPlan(x, local); ctx.globalAlpha = 1 - k; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); }
        else if (tr === "glisse") { ctx.save(); ctx.translate(-W * e, 0); tracerPlan(pr, pr.duree); ctx.restore(); ctx.save(); ctx.translate(W * (1 - e), 0); tracerPlan(x, local); ctx.restore(); }
        else if (tr === "pousse-haut") { ctx.save(); ctx.translate(0, -H * e); tracerPlan(pr, pr.duree); ctx.restore(); ctx.save(); ctx.translate(0, H * (1 - e)); tracerPlan(x, local); ctx.restore(); }
        else if (tr === "fouette") {
          var e2 = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, elan = Math.sin(Math.PI * k);
          ctx.save(); ctx.translate(-W * e2, 0); tracerPlan(pr, pr.duree, W * .012 * elan); ctx.restore(); ctx.save(); ctx.translate(W * (1 - e2), 0); tracerPlan(x, local, W * .012 * elan); ctx.restore();
          ctx.globalAlpha = .3; for (j = 1; j <= 3; j++) { ctx.drawImage(toile, j * W * .03 * elan, 0); ctx.drawImage(toile, -j * W * .03 * elan, 0); }
        }
        else if (tr === "zoom") { tracerPlan(pr, pr.duree); ctx.globalAlpha = k; autour(1.28 - .28 * e, 0, function () { tracerPlan(x, local); }); }
        else if (tr === "traverse") { autour(.7 + .3 * e, 0, function () { tracerPlan(x, local); }); ctx.globalAlpha = 1 - k; autour(1 + 1.4 * e, 0, function () { tracerPlan(pr, pr.duree, W * .01 * k); }); }
        else if (tr === "flou") { var fb = (1 - Math.abs(2 * k - 1)) * W * .035; tracerPlan(pr, pr.duree, fb); ctx.globalAlpha = k; tracerPlan(x, local, fb); }
        else if (tr === "volet") { tracerPlan(pr, pr.duree); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * e, H); ctx.clip(); tracerPlan(x, local); ctx.restore(); ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fillRect(W * e - W * .004, 0, W * .004, H); }
        else if (tr === "tourne") { autour(1.5 - .5 * e, -(1 - e) * .4, function () { tracerPlan(x, local); }); ctx.globalAlpha = 1 - k; autour(1 + .6 * e, e * .4, function () { tracerPlan(pr, pr.duree); }); }
        else { tracerPlan(x, local); ctx.globalAlpha = (1 - k) * .85; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); }
      } else tracerPlan(x, local);
      ctx.restore();
      // Effets posés sur l'image finie : éclat de lumière, parasites
      var ef = x.p.effet;
      if (ef === "eclat" && local < .26) { ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = .7 * Math.pow(1 - local / .26, 2); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
      else if (ef === "glitch" && local < .32) {
        var pas = Math.floor(local * 24), force = 1 - local / .32, n;
        ctx.save();
        for (n = 0; n < 6; n++) { var hy = (Math.sin(pas * 12.9898 + n * 78.233) * 43758.5453 % 1 + 1) % 1, hx = (Math.sin(pas * 4.11 + n * 39.3) * 9631.7 % 1 + 1) % 1 - .5, bh = H * (.02 + .05 * hx * hx * 4); ctx.drawImage(toile, 0, hy * H, W, bh, hx * W * .12 * force, hy * H, W, bh); }
        ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = .35 * force; ctx.drawImage(toile, W * .012, 0); ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = .25 * force; ctx.fillStyle = "#00e5ff"; ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      // Sortie vers le noir quand le plan suivant entre par un fondu au noir
      var sv = plans[i + 1]; if (sv && sv.p.transition === "fondu-noir" && x.duree - local < .24) { ctx.save(); ctx.globalAlpha = 1 - (x.duree - local) / .24; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); ctx.restore(); }
      finitions(ctx, W, H, recette.look);
      // Habillage : bandes de cinéma, barre de progression aux couleurs de la cliente
      var hb = recette.habillage || {};
      if (hb.bandes) { var bh2 = H * .075 * Math.min(1, t / .5); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, bh2); ctx.fillRect(0, H - bh2, W, bh2); }
      if (hb.progression) { ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.fillRect(0, 0, W, H * .006); ctx.fillStyle = o.couleur || "#A9553A"; ctx.fillRect(0, 0, W * t / total, H * .006); }
      var boites = [];
      (recette.textes || []).forEach(function (tx, j2) { if (t >= tx.de && t < tx.a) { var b = tracerTexte(ctx, W, H, tx, (t - tx.de) / (tx.a - tx.de), tx.a - tx.de, o.couleur); if (b) boites.push({ i: j2, b: b }); } });
      etat.boites = boites;
      if (o.surTemps) o.surTemps(t, total, i);
    }

    // Le son : la musique passe par WebAudio (un tampon joué en boucle, calé sur le temps du montage) ; le son d'origine
    // sort du lecteur vidéo lui-même, et rejoint WebAudio seulement pour l'export.
    function contexte() {
      if (!son.ctx) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; son.ctx = new AC(); son.gain = son.ctx.createGain(); son.gain.connect(son.ctx.destination); son.bruits = son.ctx.createGain(); son.bruits.connect(son.ctx.destination); }
      if (son.ctx.state === "suspended") son.ctx.resume();
      return son.ctx;
    }
    function piste() { var mu = recette.musique && recette.musique.piste; return mu && mu.id ? mu : null; }
    function volumeOrigine() { return borne((recette.musique || {}).volume_origine, 0, 100, 100) / 100; }
    function chargerMusique() {
      var mu = piste();
      if (!mu || !o.musique) { son.tampon = null; son.cle = ""; return Promise.resolve(null); }
      if (son.cle === mu.id && son.tampon) return Promise.resolve(son.tampon);
      var cle = mu.id, c = contexte(); if (!c) return Promise.resolve(null);
      return o.musique(cle, c).then(function (b) { if (piste() && piste().id === cle) { son.cle = cle; son.tampon = b; } return b; }, function () { son.tampon = null; son.cle = ""; return null; });
    }
    function arreterMusique() { if (son.source) { try { son.source.stop(); } catch (e) { /* déjà arrêtée */ } try { son.source.disconnect(); } catch (e2) { /* déjà débranchée */ } son.source = null; } }
    // Les bruitages : chaque son est posé de façon que son moment le plus fort tombe sur l'entrée de son plan
    function aBruits() { return !!o.musique && plans.some(function (x) { return x.p.bruit; }); }
    function chargerBruits() {
      if (!aBruits()) return Promise.resolve();
      var c = contexte(), ids = []; if (!c) return Promise.resolve();
      plans.forEach(function (x) { var id = x.p.bruit; if (id && ids.indexOf(id) < 0 && !son.tampons[id]) ids.push(id); });
      return Promise.all(ids.map(function (id) { return o.musique(id, c).then(function (b) { son.tampons[id] = b; }, function () { /* son introuvable : le plan reste sans bruitage */ }); }));
    }
    function chargerSons() { return Promise.all([chargerMusique(), chargerBruits()]); }
    function arreterBruits() { son.joues.forEach(function (s) { try { s.stop(); } catch (e) { /* déjà arrêté */ } try { s.disconnect(); } catch (e2) { /* déjà débranché */ } }); son.joues = []; }
    function lancerBruits() {
      arreterBruits();
      if (!aBruits() || (etat.muet && !etat.export)) return;
      var c = contexte(), Mu = St.laboMusique; if (!c || !Mu) return;
      son.bruits.gain.value = borne((recette.musique || {}).volume_bruits, 0, 100, 80) / 100;
      plans.forEach(function (x) {
        var b = x.p.bruit && son.tampons[x.p.bruit]; if (!b) return;
        var haut = Math.min(Mu.sommet(b), 3), fin = Math.min(b.duration, haut + 4.5), depart = x.debut - haut, saut = 0;
        if (depart < etat.t) { saut = etat.t - depart; depart = etat.t; }
        if (saut >= fin - .05) return;
        var s = c.createBufferSource(), g = c.createGain(), quand = c.currentTime + (depart - etat.t);
        s.buffer = b; s.connect(g); g.connect(son.bruits);
        g.gain.setValueAtTime(1, quand); g.gain.setValueAtTime(1, quand + Math.max(0, fin - saut - .35)); g.gain.linearRampToValueAtTime(.0001, quand + fin - saut);
        s.start(quand, saut, fin - saut); son.joues.push(s);
      });
      if (!son.source) son.depart = { ctx: c.currentTime, t: etat.t };
    }
    function lancerSons() { lancerMusique(); lancerBruits(); }
    function lancerMusique() {
      arreterMusique();
      var mu = piste(); if (!mu || !son.tampon || son.cle !== mu.id || (etat.muet && !etat.export)) return;
      var c = contexte(); if (!c) return;
      var s = c.createBufferSource(), vol = borne(mu.volume, 0, 100, 70) / 100, reste = total - etat.t, ici = c.currentTime, g = son.gain.gain, fondu = mu.fondu !== false;
      s.buffer = son.tampon; s.loop = true; s.connect(son.gain);
      g.cancelScheduledValues(ici); g.setValueAtTime(fondu && etat.t < .05 ? .0001 : vol, ici);
      if (fondu && etat.t < .05) g.linearRampToValueAtTime(vol, ici + .35);
      if (fondu && reste > 1.3) { g.setValueAtTime(vol, ici + reste - .9); g.linearRampToValueAtTime(.0001, ici + reste); }
      s.start(0, (Math.max(0, +mu.debut || 0) + etat.t) % son.tampon.duration); son.source = s; son.depart = { ctx: ici, t: etat.t };
    }
    function reglerSon(v, x) { var vo = volumeOrigine(); v.muted = etat.muet || !x.p.son || vo === 0; if (v._gain) { v._gain.gain.value = vo; v.volume = 1; } else v.volume = vo; }

    function entrer(i) {
      etat.courant = i;
      plans.forEach(function (x, j) { if (x.video && j !== i && !x.src.paused) x.src.pause(); });
      var x = plans[i]; if (!x || !x.video) return;
      var v = x.src, cible = x.p.debut + sourceA(x.p, etat.t - x.debut);
      // Déjà lancée en avance (voir « boucle ») : on la laisse filer, sinon on la cale sur sa première image
      if (v.paused || Math.abs(v.currentTime - cible) > .3) { if (Math.abs(v.currentTime - cible) > .06) v.currentTime = cible; }
      else etat.t = Math.max(etat.t, x.debut);
      v.playbackRate = tauxA(x.p, cible - x.p.debut); reglerSon(v, x);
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
          var tv = x.debut + localA(x.p, Math.max(0, v.currentTime - x.p.debut));
          if (RAMPE[x.p.rampe]) { var tx2 = tauxA(x.p, v.currentTime - x.p.debut); if (Math.abs(v.playbackRate - tx2) > .02) v.playbackRate = tx2; }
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
        else if (s.src.readyState >= 2) { s.src.muted = true; s.src.playbackRate = tauxA(s.p, 0); var pr2 = s.src.play(); if (pr2 && pr2.catch) pr2.catch(function () {}); }
      }
      if (etat.t >= total) {
        if (etat.boucle && !etat.export) { etat.t = 0; etat.courant = -1; lancerSons(); }
        else { etat.t = total; dessiner(); arreter(); if (o.surFin) o.surFin(); if (finis) finis(); return; }
      }
      // La musique suit le montage : si une vidéo a fait attendre l'image, on la recale
      if ((son.source || son.joues.length) && son.depart && Math.abs(son.depart.t + (son.ctx.currentTime - son.depart.ctx) - etat.t) > .25) lancerSons();
      dessiner();
      raf = requestAnimationFrame(boucle);
    }
    function jouer() {
      if (etat.joue || !plans.length) return;
      if (etat.t >= total - .05) etat.t = 0;
      etat.joue = true; etat.courant = -1; avant = performance.now(); raf = requestAnimationFrame(boucle);
      if (!etat.muet && (piste() || aBruits())) { contexte(); chargerSons().then(function () { if (etat.joue) lancerSons(); }); }
      if (o.surEtat) o.surEtat(etat);
    }
    function arreter() { etat.joue = false; cancelAnimationFrame(raf); arreterMusique(); arreterBruits(); plans.forEach(function (x) { if (x.video && x.src && !x.src.paused) x.src.pause(); }); if (o.surEtat) o.surEtat(etat); }
    function aller(t) {
      etat.t = Math.max(0, Math.min(total - .01, t)); etat.courant = -1;
      var x = plans[indexA(etat.t)];
      if (x && x.video && x.src) { var c = x.p.debut + sourceA(x.p, etat.t - x.debut); if (Math.abs(x.src.currentTime - c) > .04) x.src.currentTime = c; }
      if (etat.joue) { entrer(indexA(etat.t)); lancerSons(); } else dessiner();
    }
    function muet(v) { etat.muet = v; var x = plans[etat.courant]; if (x && x.video) reglerSon(x.src, x); if (v) { arreterMusique(); arreterBruits(); } else if (etat.joue) { contexte(); chargerSons().then(function () { if (etat.joue) lancerSons(); }); } if (o.surEtat) o.surEtat(etat); }
    // La musique a changé (piste, volume, départ) : on la recharge et on la relance si la lecture est en cours
    function musique() { return chargerSons().then(function () { if (etat.joue) lancerSons(); else { arreterMusique(); arreterBruits(); } }); }
    // Enregistre le montage du début à la fin, à vitesse réelle : l'image du canvas, la musique, le son d'origine des plans qui le gardent
    function exporter() {
      var type = typeEnregistrement();
      if (!type || !toile.captureStream) return Promise.reject(new Error("Ce navigateur ne sait pas enregistrer une vidéo. Utilisez Chrome sur votre ordinateur."));
      arreter();
      return prets.then(chargerSons).then(function () {
        return new Promise(function (ok, ko) {
          var flux = toile.captureStream(30), sonores = volumeOrigine() > 0 ? plans.filter(function (x) { return x.video && x.p.son && x.src; }) : [], dest = null;
          try {
            var c = (sonores.length || (piste() && son.tampon) || aBruits()) ? contexte() : null;
            if (c) {
              dest = c.createMediaStreamDestination();
              sonores.forEach(function (x) { var v = x.src; if (!v._noeud) { v._noeud = c.createMediaElementSource(v); v._gain = c.createGain(); v._noeud.connect(v._gain); v._gain.connect(c.destination); } v._gain.connect(dest); });
              son.gain.connect(dest); son.bruits.connect(dest);
              dest.stream.getAudioTracks().forEach(function (p) { flux.addTrack(p); });
            }
          } catch (e) { console.warn("Son non enregistré : " + e.message); }
          var debrancher = function () { if (!dest) return; try { son.gain.disconnect(dest); } catch (e) { /* rien */ } try { son.bruits.disconnect(dest); } catch (e3) { /* rien */ } sonores.forEach(function (x) { try { x.src._gain.disconnect(dest); } catch (e) { /* rien */ } }); };
          var rec, morceaux = [];
          try { rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: W * H > 1500000 ? 10000000 : 7000000, audioBitsPerSecond: 160000 }); } catch (e) { return ko(new Error("Enregistrement impossible : " + e.message)); }
          rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) morceaux.push(ev.data); };
          rec.onerror = function (ev) { etat.export = false; debrancher(); ko(new Error("Enregistrement interrompu" + (ev.error ? " : " + ev.error.message : ""))); };
          rec.onstop = function () { etat.export = false; etat.muet = muetAvant; debrancher(); flux.getTracks().forEach(function (p) { p.stop(); }); ok(new Blob(morceaux, { type: type.split(";")[0] })); };
          var muetAvant = etat.muet;
          etat.export = true; etat.muet = false; etat.t = 0; etat.courant = -1; dessiner();
          finis = function () { finis = null; setTimeout(function () { if (rec.state !== "inactive") rec.stop(); }, 180); };
          L.annulerExport = function () { finis = null; arreter(); etat.export = false; etat.muet = muetAvant; debrancher(); if (rec.state !== "inactive") { rec.onstop = function () { flux.getTracks().forEach(function (p) { p.stop(); }); }; rec.stop(); } ko(new Error("Export annulé")); };
          rec.start(250); jouer();
        });
      });
    }
    function detruire() {
      morts = true; arreter();
      Object.keys(reserve).forEach(function (k) { liberer(reserve[k]); });
      if (son.ctx) { try { son.ctx.close(); } catch (e) { /* déjà fermé */ } }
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
    // Petite image d'un plan, pour la table de montage
    function apercu(i, h) {
      var x = plans[i], s = x && x.src, sl = s ? (x.video ? s.videoWidth : s.naturalWidth) : 0, sh = s ? (x.video ? s.videoHeight : s.naturalHeight) : 0;
      if (!sl || !sh || (x.video && s.readyState < 2)) return "";
      try { var t = document.createElement("canvas"); t.height = h || 72; t.width = Math.max(2, Math.round(t.height * sl / sh)); t.getContext("2d").drawImage(s, 0, 0, t.width, t.height); return t.toDataURL("image/jpeg", .6); } catch (e) { return ""; }
    }
    var api = { etat: etat, dessiner: dessiner, jouer: jouer, arreter: arreter, aller: aller, muet: muet, musique: musique, exporter: exporter, detruire: detruire, image: image, batir: batir, format: format, apercu: apercu, contexte: contexte };
    Object.defineProperty(api, "total", { get: function () { return total; } });
    Object.defineProperty(api, "plans", { get: function () { return plans; } });
    Object.defineProperty(api, "prets", { get: function () { return prets; } });
    batir();
    return api;
  }
  function typeEnregistrement() {
    if (!window.MediaRecorder) return null;
    return ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
      .filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0] || null;
  }
  // Une photo retouchée : canvas au format demandé (largeur 1440 au plus)
  function rendrePhoto(ph, img, couleur, sansRetouche, sansCalques) {
    var sl = img.naturalWidth, sh = img.naturalHeight, f = FORMATS[ph.format], W, H;
    if (f) { W = Math.min(1440, f[0] >= 1920 ? 1920 : 1440); H = Math.round(W * f[1] / f[0]); } else { W = Math.min(1440, sl); H = Math.round(W * sh / sl); }
    var t = document.createElement("canvas"); t.width = W; t.height = H;
    var ctx = t.getContext("2d"), c = cadre(sl, sh, W, H, ph.x, ph.y, ph.zoom);
    ctx.imageSmoothingQuality = "high";
    if (!sansRetouche) ctx.filter = filtre(ph.reglages, ph.noir_blanc || (ph.reglages || {}).noir_blanc);
    ctx.drawImage(img, c[0], c[1], c[2], c[3], 0, 0, W, H); ctx.filter = "none";
    if (!sansRetouche) { finitions(ctx, W, H, ph.reglages); if (!sansCalques && St.laboCalques) t.boites = St.laboCalques(ctx, W, H, ph.calques || [], couleur); }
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
        var d = isFinite(v.duration) ? v.duration : 0, n = Math.max(2, Math.min(nb, Math.ceil(d / .7)));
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
    var nb = videos ? Math.max(4, Math.min(24, Math.floor((92 - photos) / videos))) : 0, sortie = [];
    return medias.reduce(function (p, m, i) {
      return p.then(function () { if (suivi) suivi(i + 1, medias.length); return extraire(m, nb); }).then(function (x) { sortie.push(x); });
    }, Promise.resolve()).then(function () { return sortie; });
  }

  // ======================================================================
  // Demander à l'agent (ou fabriquer un montage sur place en démonstration)
  // ======================================================================
  function reglageLabo() { return (((S.reglages || []).filter(function (r) { return r.cle === "agents"; })[0] || {}).valeur || {}).laboratoire || {}; }
  // Laboratoire réduit à la retouche des photos (09/12/2026, demande d'Antonin : « Lili ne se servira pas du reste ») :
  // réel, série et semaines restent dans le code, revenus par reglages.agents.laboratoire.tout = true.
  function photoSeule() { return reglageLabo().tout !== true; }
  function parChatGPT() { return !!(St.retoucheChatGPT && St.retoucheChatGPT.active()); }
  // Modèle de retouche choisi (10/12/2026) : ChatGPT ou MAI-Image (Microsoft, par fal.ai), gardé dans options.moteur
  function nomIa(p) { return ((p && p.options) || {}).moteur === "mai" ? "MAI-Image" : "ChatGPT"; }
  // Retouche par ChatGPT de toutes les photos d'un projet, l'une après l'autre (labo-photo.js, fonction « retouche »)
  function retoucherProjet(p) {
    var ids = (p.media_ids || []).filter(function (id) { var m = St.media(id); return m && m.type === "image"; }), n = ids.length, faites = 0, cout = 0, erreurs = [];
    var photos = ids.map(function (id) { return { media: id, format: "original", x: .5, y: .5, zoom: 1, reglages: {}, noir_blanc: false, calques: [] }; });
    var etape = function (t) { L.travail[p.id] = t; rafraichir(); };
    var une = function (i) {
      if (i >= n) return Promise.resolve();
      etape(nomIa(p) + " retouche " + (n > 1 ? "la photo " + (i + 1) + " sur " + n : "la photo") + "…");
      var m = St.media(ids[i]);
      return chargerImage(urlPleine(m)).catch(function () { return chargerImage(urlLegere(m)); })
        .then(function (img) { return St.retoucheChatGPT(p, img, p.consigne); })
        .then(function (r) { photos[i].original = ids[i]; photos[i].media = r.m.id; faites++; cout += r.cout; }, function (e) { erreurs.push(e.message); })
        .then(function () { return une(i + 1); });
    };
    return une(0).then(function () {
      var r = { type: "photo", titre: "Retouche ChatGPT", photos: photos, legende: "", hashtags: [], explication: faites ? "Retouche faite par " + nomIa(p) + ". Pour changer encore quelque chose, ouvrez l'outil Retouche IA et écrivez une nouvelle demande." : "", conseils: [] };
      return St.maj("labo_projets", p.id, { recette: r, titre: p.titre || "Retouche " + nomIa(p) });
    }).then(function () {
      delete L.travail[p.id]; L.cle = null; rafraichir();
      if (erreurs.length) St.signaler((faites ? faites + " sur " + n + " retouchées. " : "") + erreurs[0], true);
      else St.signaler(St.X.demo ? "Démonstration : retouche imitée, rien n'est parti chez " + (nomIa(p) === "MAI-Image" ? "fal.ai." : "OpenAI.") : (n > 1 ? n + " photos retouchées" : "Photo retouchée") + " par " + nomIa(p) + (cout ? " (" + cout.toFixed(2).replace(".", ",") + " $)" : "") + ".");
    }, function (e) { delete L.travail[p.id]; L.cle = null; rafraichir(); St.signaler(e.message, true); });
  }
  // L'agent relit son propre montage : quelques images du résultat tel qu'il sort (textes posés, cadrage, lumière)
  function apercusMontage(r, couleur) {
    var toile = document.createElement("canvas"), m = creerMoteur(r, toile, { couleur: couleur }), total = dureeTotale(r), ts = [Math.min(.5, total / 2)];
    (r.textes || []).slice(0, 6).forEach(function (t) { ts.push(Math.min(total, t.de + Math.min(.9, (t.a - t.de) * .8))); });
    for (var i = 1; i <= 5; i++) ts.push(total * i / 6);
    ts = ts.map(function (t) { return Math.round(borne(t, 0, Math.max(0, total - .1), 0) * 10) / 10; }).filter(function (t, i, a) { return a.indexOf(t) === i; }).sort(function (a, b) { return a - b; }).slice(0, 12);
    var vus = [];
    var suite = ts.reduce(function (p, t) { return p.then(function () { return m.image(t); }).then(function () { vus.push({ t: t, data: versBase64(reduire(toile, toile.width, toile.height, 640), .7) }); }); }, m.prets);
    var delai = new Promise(function (ok) { setTimeout(ok, 35000); });
    return Promise.race([suite, delai]).then(function () { m.detruire(); return vus; }, function () { m.detruire(); return vus; });
  }
  // Dicter une consigne : un bouton micro qui écrit dans le champ (Chrome et Safari)
  function micro(champ, sur) {
    var Reco = window.SpeechRecognition || window.webkitSpeechRecognition, reco = null; if (!Reco) return null;
    var b = el("button", { type: "button", class: "labo-micro", "aria-label": "Dicter", title: "Dicter votre demande", onclick: function () {
      if (reco) { reco.stop(); return; }
      reco = new Reco(); reco.lang = "fr-FR"; reco.interimResults = true; reco.continuous = true; var avant = champ.value ? champ.value.replace(/\s+$/, "") + " " : "";
      reco.onresult = function (ev) { champ.value = avant + Array.from(ev.results).map(function (x) { return x[0].transcript; }).join(""); if (sur) sur(champ.value); };
      reco.onend = function () { reco = null; b.classList.remove("actif"); b.lastChild.textContent = "Dicter"; champ.focus(); };
      reco.onerror = function (ev) { if (ev.error !== "no-speech" && ev.error !== "aborted") St.signaler("Le micro n'est pas disponible : autorisez-le dans le navigateur.", true); };
      b.classList.add("actif"); b.lastChild.textContent = "J'écoute… cliquez pour arrêter"; reco.start();
    } }, [St.icone("micro"), el("span", { text: "Dicter" })]);
    return b;
  }
  // Les exemples d'inspiration (captures de Lili) partent à part : l'agent les regarde, ils ne sont jamais des médias du montage
  function inspirationsDe(p) { return (((p.options || {}).inspirations) || []).map(function (d) { return { data: d }; }); }
  function optionsAgent(p) { var o = Object.assign({}, p.options); delete o.inspirations; delete o.serie; return o; }
  function demander(p, demande) {
    var medias = (p.media_ids || []).map(St.media).filter(Boolean);
    if (!medias.length) return Promise.reject(new Error("Choisissez au moins une photo ou une vidéo."));
    var etape = function (t) { L.travail[p.id] = t; rafraichir(); };
    etape("Je regarde vos médias…");
    return regarder(medias, function (i, n) { etape("Je regarde vos médias… " + i + " sur " + n); }).then(function (vus) { return (St.laboMusique ? St.laboMusique.pret : Promise.resolve()).then(function () { return tempoVoulu(!demande && p.type === "reel" ? musiqueVoulue(p) : ""); }).then(function () { return vus; }); }).then(function (vus) {
      var musiques = musiquesPourAgent(p.espace_id), bruitages = bruitagesPourAgent(p.espace_id);
      // Lili a choisi le son de ce montage : l'agent ne reçoit que celui-là (ou aucun), et le studio le pose quoi qu'il rende
      var voulue = !demande && p.type === "reel" ? musiqueVoulue(p) : "";
      if (voulue === "aucune") musiques = [];
      else if (voulue) { var Mv = St.laboMusique; musiques = musiques.filter(function (x) { return x.id === voulue; }); if (!musiques.length) musiques = [{ id: voulue, nom: Mv.nom(voulue), ambiance: "Musique choisie par Lili pour ce montage", bpm: Mv.bpm(voulue), genre: "lili" }]; }
      var durees = {}; vus.forEach(function (x) { if (x.duree) durees[x.id] = x.duree; });
      p.options = Object.assign({}, p.options, { durees: durees });
      etape(p.type === "photo" ? "Je prépare la retouche…" : "Je monte la vidéo…");
      var echanges = (p.echanges || []).concat(demande ? [{ de: "lili", texte: demande, le: new Date().toISOString() }] : []);
      var appel = St.X.demo ? new Promise(function (r) { setTimeout(r, 1100); }).then(function () { return { recette: imposerMusique(recetteDemo(p, vus, demande), voulue), cout: 0 }; })
        : St.appel("laboratoire", { action: "monter", type: p.type, espace_id: p.espace_id, consigne: p.consigne, options: optionsAgent(p), inspirations: inspirationsDe(p), medias: vus, musiques: musiques, bruitages: bruitages, recette: demande ? p.recette : null, echanges: demande ? echanges : [] });
      return appel.then(function (rep) {
        // Deuxième passe (vidéo, vrai agent) : il regarde des images de son montage et le corrige avant de le montrer
        if (St.X.demo || p.type !== "reel" || reglageLabo().relecture === false) return rep;
        var brouillon = calerSurMusique(normaliser(imposerMusique(Object.assign(JSON.parse(JSON.stringify(rep.recette)), { type: "reel" }), voulue), durees), durees);
        if (!brouillon.plans.length) return rep;
        etape("Je relis mon montage…");
        return apercusMontage(brouillon, St.foncee((St.espace(p.espace_id) || {}).couleur || "#A9553A")).then(function (ap) {
          if (!ap.length) return rep;
          return St.appel("laboratoire", { action: "monter", type: "reel", espace_id: p.espace_id, consigne: p.consigne, options: optionsAgent(p), inspirations: inspirationsDe(p), medias: vus, musiques: musiques, bruitages: bruitages, recette: brouillon, echanges: echanges, relecture: true, apercus: ap })
            .then(function (rep2) { return rep2 && rep2.recette ? rep2 : rep; }, function () { return rep; });
        }, function () { return rep; });
      }).then(function (rep) {
        var r = normaliser(imposerMusique(Object.assign(rep.recette, { type: p.type }), voulue), durees);
        if (p.type === "reel" && !demande) calerSurMusique(r, durees);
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
        texte: i === 0 ? "La nouveauté de la semaine" : "", style: "titre", position: "bas", note: "Lumière redressée, un peu plus chaud, sujet recentré." };
    }), legende: "", hashtags: [], explication: "Démonstration : j'ai recadré chaque photo au format portrait du fil, réchauffé légèrement la lumière et gardé le même rendu sur toute la série. En ligne, l'agent regarde vraiment chaque image.", conseils: ["Publiez la série en carrousel, la plus forte en premier."], manque: [] };
    var mv = ["zoom-avant", "vers-la-droite", "zoom-arriere", "vers-la-gauche"], plans = [], n = 0;
    var cible = voulu || Math.max(8, Math.min(20, vus.length * 2));
    while (dureeTotale({ plans: plans }) < cible - .5 && n < 24) {
      var x = vus[n % vus.length], tour = Math.floor(n / vus.length);
      if (x.type === "video") { var seg = Math.min(2.2, Math.max(.8, x.duree / 3)), deb = Math.min(Math.max(0, x.duree - seg), tour * seg * 1.3 + (n ? x.duree * .2 : 0)); plans.push({ media: x.id, debut: deb, fin: deb + seg, vitesse: 1, mouvement: "fixe", x: .5, y: .5, zoom: 1, transition: n && n % 4 === 0 ? "fouette" : "coupe", effet: n % 3 === 0 ? "impact" : "aucun", rampe: n % 4 === 2 ? "accelere" : "aucune", bruit: n && n % 4 === 0 ? "bruit:souffle" : "", son: true, note: "" }); }
      else plans.push({ media: x.id, debut: 0, fin: n === 0 ? 2.2 : [1.4, 1.7, 1.2, 1.9][n % 4], vitesse: 1, mouvement: mv[n % 4], x: .5, y: .45, zoom: 1 + tour * .15, transition: n ? ["coupe", "fouette", "coupe", "traverse", "coupe", "flou"][n % 6] : "coupe", effet: n === 0 ? "impact" : n % 4 === 2 ? "pulsation" : "aucun", bruit: n === 0 ? "bruit:impact" : ["", "bruit:souffle", "", "bruit:souffle-long", "", ""][n % 6], son: false, note: "" });
      n++;
    }
    var tot = dureeTotale({ plans: plans }), refait = demande ? " Vous avez demandé : « " + demande + " » ; en ligne, l'agent ne changera que cela." : "";
    return { type: "reel", titre: "Réel pour " + e.nom, format: (p.options || {}).format || "9:16", plans: plans,
      textes: [{ de: 0, a: Math.min(2.4, tot), texte: demande && /accroche/i.test(demande) ? "Vous ne devinerez jamais la suite" : "Ce qui vous attend *cette semaine*", style: "impact", position: "centre", animation: "zoom" },
        { de: Math.min(tot - 1, 2.8), a: Math.min(tot, 5.6), texte: "Fait main, chez *" + e.nom + "*", style: "sous-titre", position: "bas", animation: "karaoke" },
        { de: Math.min(tot - 1, 6), a: Math.min(tot, 8.4), texte: "Nouveau", style: "surligne", position: "haut", animation: "balayage" },
        { de: Math.max(0, tot - 2.2), a: tot, texte: "*" + e.nom + "*\nEnregistrez pour plus tard", style: "carton", position: "centre", animation: "pop" }],
      look: { exposition: 4, contraste: 10, saturation: 8, chaleur: 6, vignette: 10, grain: 0, ambiance: "dore" }, habillage: { bandes: false, progression: true },
      musique: { ambiance: "Lumineuse et entraînante, sans paroles", tempo: "110 battements par minute", idees: ["Audio tendance « acoustic upbeat » dans Instagram", "Piano léger et claquements de doigts"], conseil: "La musique posée ici est libre de droits. Pour un audio tendance, coupez-la à l'export et posez le son dans Instagram.", bibliotheque: St.laboMusique && St.laboMusique.fiche("pop-coeur") ? "pop-coeur" : "lumineux" },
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
      var script = p.type === "reel" ? ["Monté au Laboratoire (" + sec(dureeTotale(r)) + ", " + r.format + ")."].concat(r.musique.piste ? ["Musique libre de droits posée dans la vidéo."] : r.musique.ambiance ? ["Son conseillé : " + r.musique.ambiance + (r.musique.tempo ? " (" + r.musique.tempo + ")" : "") + "."] : [])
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
  function supprimerProjet(p, question) {
    if (!confirm(question || "Supprimer cette création du Laboratoire ? Les fichiers déjà rangés dans la médiathèque y restent.")) return;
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
      var tous = function () { return S.medias.filter(function (m) { return m.espace_id === espaceId && !m.corbeille_le && (m.type === "image" || (m.type === "video" && type !== "photo")); }).sort(function (a, b) { return String(b.cree_le || "").localeCompare(String(a.cree_le || "")); }); };
      var peindre = function () {
        var l = tous(); puces.textContent = ""; zone.textContent = "";
        if (type !== "photo") [["", "Tout"], ["video", "Vidéos"], ["image", "Photos"]].forEach(function (g) {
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
    if (photoSeule() && b.type !== "photo") { b.type = "photo"; b.medias = b.medias.filter(function (id) { var m = St.media(id); return m && m.type === "image"; }); }
    b.medias = b.medias.filter(function (id) { var m = St.media(id); return m && m.espace_id === b.espace; });
    var page = el("div", { class: "vue-labo pile" });
    page.appendChild(St.entete(null, "Laboratoire", photoSeule() ? "Choisissez des photos, écrivez ce que vous voulez changer : " + (parChatGPT() ? "ChatGPT" : "l'agent") + " les retouche. Vous pouvez ensuite enchaîner les demandes, ajouter un texte ou un sticker, puis télécharger ou en faire une publication. Rien n'est publié sans vous."
      : "Écrivez ce que vous voulez : l'agent monte le réel, retouche les photos ou prépare des semaines entières de stories et de publications, à partir de la médiathèque de la cliente. Vous corrigez, puis vous décidez. Rien n'est publié sans vous."));
    var redessiner = function () { L.cle = null; rafraichir(); };
    var serie = b.type === "serie", video = b.type === "reel" || serie;
    if (!b.inspis) b.inspis = [];
    if (L.travail.serie) {
      page.appendChild(el("section", { class: "labo-attente", role: "status" }, [el("span", { class: "labo-pouls" }), el("b", { text: L.travail.serie }), el("p", { class: "aide", text: "Comptez 30 secondes à une minute. Vous pouvez rester ici : la série s'ouvre toute seule." }),
        el("div", { class: "labo-bande" }, b.medias.map(St.media).filter(Boolean).map(vignette))]));
      return page;
    }
    var consigne = el("textarea", { rows: 4, "aria-label": "Votre consigne", "data-auto": "1", placeholder: serie ? "Par exemple : une série « 5 raisons de venir au marché de Noël », une raison par vidéo, dans le style de mon exemple, avec les heures de la page en lien." : b.type === "reel" ? "Par exemple : un réel de 15 secondes sur l'arrivée des pivoines, dynamique, avec une accroche et un appel à venir en boutique samedi." : "Par exemple : lumière naturelle, un peu plus chaud, cadré pour le fil Instagram, même rendu sur toute la série.",
      oninput: function () { b.consigne = consigne.value; } });
    consigne.value = b.consigne;
    var importer = el("input", { type: "file", multiple: true, hidden: true, accept: video ? "video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp" : "image/jpeg,image/png,image/webp",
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
    // Exemples d'inspiration : des captures que l'agent regarde pour le style. Gardées à part, jamais dans la médiathèque ni dans le montage.
    var ajouterInspis = function (fichiers) {
      var fs = Array.prototype.slice.call(fichiers || []).filter(function (f) { return /^image\//.test(f.type); }), place = 3 - b.inspis.length;
      if (!fs.length) return;
      if (place <= 0) return St.signaler("Trois exemples au plus : retirez-en un pour en ajouter un autre.", true);
      Promise.all(fs.slice(0, place).map(function (f) {
        var u = URL.createObjectURL(f);
        return chargerImage(u).then(function (i) { var t = reduire(i, i.naturalWidth, i.naturalHeight, 768); URL.revokeObjectURL(u); return { data: versBase64(t, .72), nom: f.name || "capture" }; });
      })).then(function (l) { b.inspis = b.inspis.concat(l); if (fs.length > place) St.signaler("Trois exemples au plus : les autres n'ont pas été ajoutés."); redessiner(); }, function () { St.signaler("Cette image n'a pas pu être lue.", true); });
    };
    var inspiFichier = el("input", { type: "file", multiple: true, hidden: true, accept: "image/jpeg,image/png,image/webp", onchange: function () { ajouterInspis(inspiFichier.files); } });
    var inspis = el("div", { class: "labo-bande labo-inspis", ondragover: function (ev) { ev.preventDefault(); inspis.classList.add("survol"); }, ondragleave: function () { inspis.classList.remove("survol"); },
      ondrop: function (ev) { ev.preventDefault(); inspis.classList.remove("survol"); ajouterInspis(ev.dataTransfer && ev.dataTransfer.files); } }, b.inspis.map(function (x, i) {
      return el("span", { class: "labo-pris labo-inspi" }, [el("span", { class: "labo-vig" }, [el("img", { src: "data:image/jpeg;base64," + x.data, alt: "Exemple " + (i + 1) })]), el("b", { text: "Modèle" }),
        el("button", { type: "button", "aria-label": "Retirer cet exemple", title: "Retirer", onclick: function () { b.inspis.splice(i, 1); redessiner(); } }, [St.icone("fermer")])]);
    }).concat(b.inspis.length < 3 ? [el("button", { type: "button", class: "labo-ajout", onclick: function () { inspiFichier.click(); } }, [St.icone("deposer"), b.inspis.length ? "Ajouter un exemple" : "Déposer une capture d'exemple"])] : []).concat([inspiFichier]));
    page.addEventListener("paste", function (ev) { var fs = ev.clipboardData && ev.clipboardData.files; if (b.type !== "campagne" && fs && fs.length && /^image\//.test(fs[0].type)) { ev.preventDefault(); ajouterInspis(fs); } });
    var lien = el("input", { type: "url", inputmode: "url", "aria-label": "Lien de l'actualité", "data-auto": "1", placeholder: "https://… la page du site qui annonce l'actualité", oninput: function () { b.lien = lien.value; } });
    lien.value = b.lien || "";
    var champ = function (nom, c) { return el("label", { class: "labo-champ" }, [el("span", { text: nom }), c]); };
    var cliente = el("select", { "aria-label": "Cliente", onchange: function () { b.espace = cliente.value; b.medias = []; redessiner(); } }, actifs.map(function (e) { return el("option", { value: e.id, selected: e.id === b.espace, text: e.nom }); }));
    var format = el("select", { onchange: function () { b.format = format.value; } }, [el("option", { value: "", text: "Au choix de l'agent" })].concat(Object.keys(FORMATS).map(function (k) { return el("option", { value: k, selected: b.format === k, text: k + " · " + FORMATS[k][2] }); })));
    var duree = el("select", { onchange: function () { b.duree = duree.value; } }, [["", "Au choix de l'agent"], ["8", "Très court, 8 s"], ["15", "15 s"], ["30", "30 s"], ["60", "1 min"]].map(function (d) { return el("option", { value: d[0], selected: b.duree === d[0], text: d[1] }); }));
    // Le son de CE montage : au choix de l'agent, un son de Lili (médiathèque), un morceau du studio, ou un fichier déposé ici
    var Mu = St.laboMusique, sonsLili = Mu.biblio(b.espace), choisi = b.musique || "";
    if (/^media:/.test(choisi) && !St.media(choisi.slice(6))) choisi = b.musique = "";
    var option = function (id, texte) { return el("option", { value: id, selected: choisi === id, text: texte }); };
    var horsListe = /^media:/.test(choisi) && !sonsLili.some(function (m) { return "media:" + m.id === choisi; });
    var ecoute = el("button", { type: "button", class: "puce", onclick: function () {
      if (!b.musique || b.musique === "aucune") return;
      var p = Mu.ecouter(b.musique, peindreEcoute); peindreEcoute(); if (p && p.then) p.then(peindreEcoute, peindreEcoute);
    } });
    var peindreEcoute = function () { var joue = Mu.enEcoute() && Mu.enEcoute() === b.musique; ecoute.textContent = ""; ecoute.appendChild(St.icone(joue ? "pause" : "lecture")); ecoute.appendChild(document.createTextNode(joue ? "Arrêter" : "Écouter")); ecoute.hidden = !b.musique || b.musique === "aucune"; };
    var musique = el("select", { "aria-label": "Musique de ce montage", onchange: function () { Mu.taire(); b.musique = musique.value; peindreEcoute(); } }, [option("", "Au choix de l'agent"), option("aucune", "Sans musique")]
      .concat(sonsLili.length || horsListe ? [el("optgroup", { label: "Vos sons (médiathèque)" }, (horsListe ? [option(choisi, Mu.nom(choisi))] : []).concat(sonsLili.map(function (m) { return option("media:" + m.id, Mu.nom("media:" + m.id)); })))] : [])
      .concat([el("optgroup", { label: "Musiques du studio, libres de droits" }, Mu.liste.map(function (d) { return option(d.id, d.nom + (d.ambiance ? " · " + d.ambiance : "")); }))]));
    var sonFichier = el("input", { type: "file", accept: "audio/*,.mp3,.m4a,.wav", hidden: true, onchange: function () {
      var f = (sonFichier.files || [])[0]; if (!f) return;
      if (St.X.demo) return St.signaler("Démonstration : rien n'est enregistré.");
      St.signaler("Import du son…");
      Mu.importer([f], b.espace).then(function (x) { if (x.dernier) b.musique = "media:" + x.dernier.id; St.signaler("Son ajouté : il sera posé sur ce montage."); }, function (e) { St.signaler("Import impossible : " + e.message, true); }).then(redessiner);
    } });
    var deposerSon = el("button", { type: "button", class: "puce", onclick: function () { sonFichier.click(); } }, [St.icone("deposer"), "Déposer un son depuis l'ordinateur"]);
    peindreEcoute();
    // Les vrais morceaux arrivent avec le catalogue : la liste est complétée dès qu'il est lu
    if (!L.catalogueLu) Mu.pret.then(function () { if (!L.catalogueLu) { L.catalogueLu = true; if (b.type === "reel" && L.racine && L.racine.querySelector(".labo-musique")) redessiner(); } }, function () {});
    var lancer = el("button", { type: "button", class: "btn-plein grand", onclick: function () {
      if (!b.espace) return St.signaler("Choisissez une cliente.", true);
      if (!b.medias.length) return St.signaler(b.type === "photo" ? "Choisissez au moins une photo." : "Choisissez au moins une photo ou une vidéo.", true);
      if (b.type === "photo" && parChatGPT() && !b.consigne.trim()) return St.signaler("Écrivez ce que l'IA doit changer.", true);
      var adresse = String(b.lien || "").trim();
      if (adresse && !/^https:\/\/[^\s]+\.[^\s]+$/i.test(adresse)) return St.signaler("Le lien doit commencer par https://", true);
      if (St.laboMusique) St.laboMusique.taire();
      if (serie) return St.laboSerie.lancer(b, redessiner);
      lancer.disabled = true;
      var o = {}; if (adresse && video) o.lien = adresse; if (b.inspis.length) o.inspirations = b.inspis.map(function (x) { return x.data; }); if (b.format) o.format = b.format; if (b.duree && b.type === "reel") o.duree = +b.duree; if (b.musique && b.type === "reel") o.musique = b.musique; if (b.type === "photo" && b.moteur === "mai") o.moteur = "mai";
      if (St.laboMusique) St.laboMusique.taire();
      St.creer("labo_projets", { espace_id: b.espace, type: b.type, titre: "", consigne: b.consigne.trim(), media_ids: b.medias.slice(), options: o, echanges: b.consigne.trim() ? [{ de: "lili", texte: b.consigne.trim(), le: new Date().toISOString() }] : [], modifie_le: new Date().toISOString() })
        .then(function (p) { L.brouillon = { type: b.type, espace: b.espace, medias: [], consigne: "", format: "", duree: "", musique: "", inspis: [], lien: "", moteur: b.moteur }; St.aller("laboratoire?projet=" + p.id); if (p.type === "photo" && parChatGPT()) retoucherProjet(p); else demander(p, null); }, function () { lancer.disabled = false; });
    } }, [St.icone("etincelle"), serie ? "Préparer la série" : b.type === "reel" ? "Monter la vidéo" : parChatGPT() ? "Retoucher avec " + (b.moteur === "mai" ? "MAI-Image" : "ChatGPT") : "Retoucher les photos"]);
    page.appendChild(el("section", { class: "labo-compo" }, [
      photoSeule() ? ongletsLabo("photo") : el("div", { class: "labo-types", role: "tablist" }, [["reel", "Monter un réel", "lecture"], ["serie", "Série de stories", "copier"], ["photo", "Retoucher des photos", "publications"], ["campagne", "Programmer des semaines", "calendrier"]].map(function (t) {
        return el("button", { type: "button", role: "tab", "aria-selected": b.type === t[0] ? "true" : "false", class: "labo-type" + (b.type === t[0] ? " actif" : ""), onclick: function () { b.type = t[0]; b.medias = b.medias.filter(function (id) { return t[0] !== "photo" || St.media(id).type === "image"; }); redessiner(); } }, [St.icone(t[2]), t[1]]);
      }).concat([el("a", { href: "#reels", role: "tab", "aria-selected": "false", class: "labo-type", text: "" }, [St.icone("lecture"), "Reels IA"])])),
      b.type === "campagne" ? el("div", { class: "labo-rangee" }, [champ("Cliente", cliente)]) : null].concat(b.type === "campagne" ? St.laboSemaines.compo(b, redessiner, micro) : [
      el("div", { class: "labo-rangee" }, [champ("Cliente", cliente), serie || (b.type === "photo" && parChatGPT()) ? null : champ("Format", format), b.type === "reel" ? champ("Durée", duree) : null, video ? el("label", { class: "labo-champ labo-champ-lien" }, [el("span", { text: "Lien de l'actualité (facultatif)" }), lien]) : null]),
      el("div", {}, [el("p", { class: "labo-etiquette", text: serie ? "Vidéos et photos : une story pour chacune, dans cet ordre" : b.type === "reel" ? "Vidéos et photos à monter" : "Photos à retoucher" }), bande]),
      el("div", {}, [el("p", { class: "labo-etiquette", text: "Exemples d'inspiration (facultatif)" }), inspis,
        el("p", { class: "aide", text: b.type === "photo" && parChatGPT() ? "Une photo dont vous aimez l'ambiance : déposez-la ici, ou collez-la (Cmd+V). L'IA en reprend la lumière et les couleurs. Elle n'est jamais mise dans la médiathèque ni dans une publication." : "Une capture d'une story ou d'un réel dont vous aimez le style : déposez-la ici, ou collez-la (Cmd+V). L'agent la regarde pour reprendre les couleurs, la place du texte et le ton. Elle n'est jamais mise dans le montage, ni dans la médiathèque, ni dans une publication." })]),
      el("div", {}, [el("p", { class: "labo-etiquette" }, ["Votre consigne", micro(consigne, function (v) { b.consigne = v; }), b.type === "photo" && St.laboReformuler ? St.laboReformuler(consigne, function (v) { b.consigne = v; }, function () { return { espace: b.espace }; }, { genre: "retouche", libelle: "Transformer mon prompt" }) : null]), consigne,
        el("div", { class: "labo-idees" }, IDEES[b.type].map(function (t) { return el("button", { type: "button", class: "puce", text: t, onclick: function () { b.consigne = t; consigne.value = t; consigne.focus(); } }); }))]),
      b.type === "photo" && parChatGPT() ? el("div", {}, [el("p", { class: "labo-etiquette", text: "Modèle de retouche" }),
        el("div", { class: "labo-idees labo-moteur", role: "radiogroup" }, [["", "ChatGPT", "environ 0,09 $ la photo"], ["mai", "MAI-Image (Microsoft)", "environ 0,05 $ la photo"]].map(function (x) {
          var pris = (b.moteur || "") === x[0];
          return el("button", { type: "button", role: "radio", "aria-checked": pris ? "true" : "false", class: "puce" + (pris ? " active" : ""), text: x[1] + " · " + x[2], onclick: function () { b.moteur = x[0]; redessiner(); } });
        })),
        el("p", { class: "aide", text: "Les deux sont parmi les meilleurs du moment. Pour comparer, retouchez la même photo avec l'un puis l'autre : dans l'atelier, l'outil Retouche IA permet aussi de changer de modèle." })]) : null,
      b.type === "reel" ? el("div", {}, [el("p", { class: "labo-etiquette", text: "Musique de ce montage" }),
        el("div", { class: "labo-musique" }, [musique, ecoute, deposerSon, sonFichier]),
        el("p", { class: "aide", text: "Le son choisi ici est posé sur ce montage, et les coupes se calent sur son rythme. Vous pourrez encore le changer dans la table de montage. Vos autres sons se rangent dans la médiathèque, onglet Sons." })]) : null,
      el("div", { class: "labo-lancer" }, [lancer, b.type === "photo" && parChatGPT() ? budgetRetouche() : budget()])
    ])));
    var liste = St.laboSerie.groupes(projets().filter(function (p) { return !photoSeule() || p.type === "photo"; }).slice().sort(function (a, c) { return String(c.modifie_le || c.cree_le || "").localeCompare(String(a.modifie_le || a.cree_le || "")); }));
    page.appendChild(St.bloc("Vos créations", liste.length || null, liste.length ? el("div", { class: "labo-grille" }, liste.map(function (p) {
      var e = St.espace(p.espace_id) || {}, m = p.type === "campagne" ? St.laboSemaines.media(p) : St.media((p.media_ids || [])[0]), r = p.recette, sr = (p.options || {}).serie;
      if (sr) return el("a", { class: "labo-carte", href: "#laboratoire?serie=" + sr.id, style: { "--c": e.couleur || "#A9553A" } }, [
        el("span", { class: "labo-carte-visuel" }, [m ? vignette(m) : null, el("span", { class: "labo-carte-type", text: St.laboSerie.membres(sr.id).length + " stories" })]),
        el("b", { text: sr.nom || "Série de stories" }), el("small", { text: e.nom + " · " + St.ilya(p.modifie_le || p.cree_le) })]);
      return el("a", { class: "labo-carte", href: "#laboratoire?projet=" + p.id, style: { "--c": e.couleur || "#A9553A" } }, [
        el("span", { class: "labo-carte-visuel" }, [m ? vignette(m) : null, el("span", { class: "labo-carte-type", text: p.type === "campagne" ? St.laboSemaines.resume(p) : p.type === "photo" ? "Photos" : r ? sec(dureeTotale(r)) : "Réel" })]),
        el("b", { text: p.type === "campagne" ? p.titre || "Semaines programmées" : (r && r.titre) || p.titre || (L.travail[p.id] ? "En préparation…" : "Sans titre") }), el("small", { text: e.nom + " · " + St.ilya(p.modifie_le || p.cree_le) })]);
    })) : St.vide("Vos montages et retouches apparaîtront ici.")));
    page.appendChild(el("details", { class: "labo-savoir" }, [el("summary", { text: "Ce que le Laboratoire sait faire, et ce qu'il ne fait pas" }),
      el("div", { class: "labo-savoir-corps" }, [
        el("div", {}, [el("h3", { text: "Il sait" }), el("ul", {}, ["Préparer une série de stories : une story par vidéo, dans le style de votre capture d'exemple, avec les informations de la page donnée en lien.", "Choisir les meilleurs passages de vos vidéos et les monter au bon rythme.", "Recadrer en vertical, portrait ou carré autour du sujet.", "Écrire l'accroche des trois premières secondes et les textes à l'écran, dans les marges des réseaux.",
          "Harmoniser la lumière et les couleurs, sans effet voyant.", "Faire vivre des photos dans une vidéo (mouvements lents).", "Poser une vraie musique libre de droits et caler chaque coupe sur le rythme.", "Varier les transitions, les effets, la vitesse et les styles de texte, et poser un bruitage sur les coupes qui comptent.", "Proposer l'image de couverture, la légende et les hashtags.", "Retoucher et recadrer des photos pour chaque réseau.", "Préparer une semaine complète sur un thème (stories chaque jour, publications du fil), ou un plan de campagne d'un thème par semaine."].map(function (t) { return el("li", { text: t }); }))]),
        el("div", {}, [el("h3", { text: "Il ne fait pas" }), el("ul", {}, ["Fournir les musiques du commerce ni les sons en tendance : ils se posent dans Instagram ou TikTok au moment de publier, c'est là que les droits sont compris. Les musiques du studio, elles, sont libres de droits ; vous pouvez aussi importer les vôtres.",
          "Écouter les vidéos : pour sous-titrer quelqu'un qui parle, donnez-lui le texte dans la consigne.", "Effacer un objet, changer un fond ou lisser une peau.", "Publier : il prépare, vous décidez."].map(function (t) { return el("li", { text: t }); }))])])]));
    return page;
  }
  // Budget des retouches ChatGPT : reglages.agents.retouche.plafond (4 $ par défaut), dépense lue par {action: etat}
  function budgetRetouche() {
    if (St.X.demo) return el("p", { class: "aide labo-budget", text: "Démonstration : la retouche est imitée sur place, rien ne part chez OpenAI ni chez fal.ai." });
    var reg0 = ((S.reglages.filter(function (r) { return r.cle === "agents"; })[0] || {}).valeur) || {}, plafond = borne((reg0.retouche || {}).plafond, 0, 50, 4), bu = L.budgetRetouche;
    if (!bu && !L.attentes.budgetRetouche) { L.attentes.budgetRetouche = true; St.appel("retouche", { action: "etat" }).then(function (x) { L.budgetRetouche = x; var p = L.racine && L.racine.querySelector(".labo-budget"); if (p) p.replaceWith(budgetRetouche()); }, function () { /* fonction pas encore en ligne */ }); }
    var changer = el("button", { type: "button", class: "btn-texte petit", text: "Modifier", onclick: function () {
      var v = prompt("Budget des retouches par IA par mois, en dollars (une photo coûte environ 0,05 à 0,09 $) :", String(plafond)); if (v == null) return;
      v = Math.round(borne(String(v).replace(",", "."), 0, 50, plafond) * 100) / 100;
      var reg = Object.assign({}, reg0); reg.retouche = Object.assign({}, reg.retouche || {}, { plafond: v });
      St.enregistrer("reglages", { cle: "agents", valeur: reg, modifie_le: new Date().toISOString() }).then(function () { if (L.budgetRetouche) L.budgetRetouche.plafond = v; St.signaler("Budget des retouches : " + v + " $ par mois"); L.cle = null; rafraichir(); }, function () {});
    } });
    return el("p", { class: "aide labo-budget" }, [bu && (L.brouillon || {}).moteur === "mai" && bu.pret_mai === false ? "MAI-Image n'est pas encore relié au studio (clé fal.ai à poser). " : bu && (L.brouillon || {}).moteur !== "mai" && bu.pret === false ? "ChatGPT n'est pas encore relié au studio (clé OpenAI à poser). " : bu ? "Ce mois-ci : " + bu.retouches + (bu.retouches > 1 ? " retouches" : " retouche") + ", environ " + String(bu.depense.toFixed(2)).replace(".", ",") + " $ sur " + plafond + " $. " : "Budget : " + plafond + " $ par mois, environ 0,09 $ la photo. ", changer]);
  }
  function budget() {
    if (St.X.demo) return el("p", { class: "aide", text: "Démonstration : le montage est fabriqué sur place, sans agent, et rien n'est enregistré." });
    var plafond = borne(reglageLabo().plafond, 0, 50, 6), bu = L.budget;
    if (!bu && !L.attentes.budget) { L.attentes.budget = true; St.appel("laboratoire", { action: "budget" }).then(function (x) { L.budget = x; var p = L.racine && L.racine.querySelector(".labo-budget"); if (p) p.replaceWith(budget()); }, function () { /* fonction pas encore en ligne */ }); }
    var changer = el("button", { type: "button", class: "btn-texte petit", text: "Modifier", onclick: function () {
      var v = prompt("Budget du Laboratoire par mois, en dollars (un montage coûte environ 0,70 $, une série de stories 0,25 $, une retouche 0,05 $) :", String(plafond)); if (v == null) return;
      v = Math.round(borne(String(v).replace(",", "."), 0, 50, plafond) * 100) / 100;
      var reg = Object.assign({}, ((S.reglages.filter(function (r) { return r.cle === "agents"; })[0] || {}).valeur) || {}); reg.laboratoire = Object.assign({}, reg.laboratoire || {}, { plafond: v });
      St.enregistrer("reglages", { cle: "agents", valeur: reg, modifie_le: new Date().toISOString() }).then(function () { if (L.budget) L.budget.plafond = v; St.signaler("Budget du Laboratoire : " + v + " $ par mois"); L.cle = null; rafraichir(); }, function () {});
    } });
    return el("p", { class: "aide labo-budget" }, [bu ? "Ce mois-ci : " + bu.demandes + (bu.demandes > 1 ? " demandes" : " demande") + ", environ " + String(bu.depense.toFixed(2)).replace(".", ",") + " $ sur " + plafond + " $. " : "Budget : " + plafond + " $ par mois, un montage coûte environ 0,70 $. ", changer]);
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
  function vueProjet(p) {
    if (p.type === "campagne") return St.laboSemaines.vue(p, supprimerProjet);
    var e = St.espace(p.espace_id) || {}, r = p.recette, page = el("div", { class: "vue-labo pile", style: { "--c": e.couleur || "#A9553A" } });
    page.appendChild(St.entete(e.nom + " · " + (p.type === "photo" ? "retouche" : "montage"), (r && r.titre) || p.titre || "Laboratoire", p.consigne ? "« " + p.consigne + " »" : null, [
      el("a", { class: "btn-texte", href: "#laboratoire" }, [St.icone("gauche"), "Laboratoire"]),
      el("button", { type: "button", class: "btn-texte danger", text: "Supprimer", onclick: function () { supprimerProjet(p); } })]));
    var enCours = L.travail[p.id];
    if (enCours && enCours !== "export") {
      if (L.moteur) { L.moteur.detruire(); L.moteur = null; }
      page.appendChild(el("section", { class: "labo-attente", role: "status" }, [el("span", { class: "labo-pouls" }), el("b", { text: enCours }), el("p", { class: "aide", text: p.type === "photo" && parChatGPT() ? "Comptez 30 secondes à une minute par photo. Vous pouvez rester ici." : "Comptez 30 secondes à une minute. Vous pouvez rester ici." }),
        el("div", { class: "labo-bande" }, (p.media_ids || []).map(St.media).filter(Boolean).map(vignette))]));
      return page;
    }
    if (!r) {
      page.appendChild(el("section", { class: "labo-attente" }, [el("b", { text: "Ce projet n'a pas encore de montage." }), el("div", { class: "labo-bande" }, (p.media_ids || []).map(St.media).filter(Boolean).map(vignette)),
        el("button", { type: "button", class: "btn-plein", onclick: function () { if (p.type === "photo" && parChatGPT()) retoucherProjet(p); else demander(p, null); } }, [St.icone("etincelle"), p.type === "photo" && parChatGPT() ? "Retoucher avec ChatGPT" : "Lancer l'agent"])]));
      return page;
    }
    if (!(r.plans || r.photos || []).length) { page.appendChild(St.vide("Les médias de ce projet ne sont plus dans la médiathèque.")); return page; }
    // Les deux ateliers plein écran : labo-photo.js et labo-montage.js
    var atelier = p.type === "photo" ? St.laboPhoto : St.laboMontage;
    return atelier(p);
  }

  // La page garde son lecteur tant que rien n'a changé : le studio peut se redessiner sans couper la lecture ni l'export
  function rafraichir() { if (S.route && S.route.nom === "laboratoire" && St.X.demarre) { if (L.racine && L.racine.isConnected) { var n = construire(S.route); if (n !== L.racine) { L.racine.replaceWith(n); L.racine = n; } plein(); } else St.dessiner(false); } }
  function construire(r) {
    var sid = (r.query || {}).serie || "";
    if (sid) {   // une série de stories : labo-serie.js garde ses lecteurs tant que la série n'a pas changé
      projets(); var cs = "serie|" + sid + "|" + St.laboSerie.cle(sid);
      if (L.racine && L.cle === cs) return L.racine;
      if (L.moteur) { L.moteur.detruire(); L.moteur = null; }
      L.cle = cs; return St.laboSerie.vue(sid);
    }
    var id = (r.query || {}).projet || "", p = id ? projet(id) : null;
    var agent = p && L.travail[p.id] && L.travail[p.id] !== "export" ? L.travail[p.id] : "";
    var cle = id + "|" + agent + "|" + (p && p.recette ? "r" : "");
    if (L.racine && L.cle === cle && p && p.recette && !agent && p.type !== "campagne") return L.racine;
    if (!id && L.moteur) { L.moteur.detruire(); L.moteur = null; }
    if (p && p.recette && p.type !== "campagne") p.recette = normaliser(p.recette, (p.options || {}).durees);
    L.cle = cle;
    return id && !p ? el("div", { class: "vue-labo pile" }, [St.entete(null, "Laboratoire", "Cette création n'existe plus."), el("a", { class: "btn-texte", href: "#laboratoire", text: "Revenir au Laboratoire" })]) : p ? vueProjet(p) : accueil();
  }
  function plein() { var id = /^#laboratoire\?projet=([^&]+)/.exec(location.hash), p = id && S.route && S.route.nom === "laboratoire" ? projet(decodeURIComponent(id[1])) : null; document.documentElement.classList.toggle("labo-plein", !!(p && p.recette && p.type !== "campagne" && !(L.travail[p.id] && L.travail[p.id] !== "export"))); }
  // Reels IA rangés dans le Laboratoire (10/12/2026, demande d'Antonin : « je ne veux pas un onglet de plus ») :
  // onglets Retoucher des photos / Reels IA, en tête du Laboratoire et de la page #reels.
  function ongletsLabo(actif) {
    return el("nav", { class: "labo-types", "aria-label": "Laboratoire" }, [["photo", "#laboratoire", "Retoucher des photos", "publications"], ["reels", "#reels", "Reels IA", "lecture"]].map(function (t) {
      return el("a", { href: t[1], class: "labo-type" + (actif === t[0] ? " actif" : ""), "aria-current": actif === t[0] ? "page" : null }, [St.icone(t[3]), t[2]]);
    }));
  }
  St.laboOnglets = ongletsLabo;
  V.laboratoire = function (r) { L.racine = construire(r); plein(); return L.racine; };
  window.addEventListener("hashchange", function () { if (!/^#laboratoire\?projet=/.test(location.hash)) document.documentElement.classList.remove("labo-plein"); if (L.moteur && !/^#laboratoire\?projet=/.test(location.hash)) { if (L.annulerExport) L.annulerExport(); L.moteur.detruire(); L.moteur = null; L.cle = null; } });
  document.addEventListener("visibilitychange", function () { if (document.hidden && L.moteur && L.moteur.etat.export) St.signaler("L'export s'arrête quand la page est cachée : revenez dessus.", true); });
  St.laboratoire = { normaliser: normaliser, creerMoteur: creerMoteur, rendrePhoto: rendrePhoto, dureeTotale: dureeTotale, etat: L,
    FORMATS: FORMATS, STYLES: STYLES, POSITIONS: POSITIONS, MOUVEMENTS: MOUVEMENTS, TRANSITIONS: TRANSITIONS, ANIMATIONS: ANIMATIONS, REGLAGES: REGLAGES, EFFETS: EFFETS, RAMPES: RAMPES, AMBIANCES: AMBIANCES, sourceA: sourceA, tracerTexte: tracerTexte,
    borne: borne, arr: arr, sec: sec, chrono: chrono, dims: dims, dureePlan: dureePlan, urlPleine: urlPleine, urlLegere: urlLegere, nomMedia: nomMedia, micro: micro, apercusMontage: apercusMontage, chargerImage: chargerImage,
    cadre: cadre, filtre: filtre, finitions: finitions, couper: couper, arrondi: arrondi, vignette: vignette, choisirMedias: choisirMedias, champNombre: champNombre, choix: choix, curseurs: curseurs,
    garder: garder, demander: demander, telecharger: telecharger, nomFichier: nomFichier, ranger: ranger, exporter: exporter, sortie: sortie, versPublication: versPublication,
    supprimerProjet: supprimerProjet, rafraichir: rafraichir, extraire: extraire };
})(window.Studio);

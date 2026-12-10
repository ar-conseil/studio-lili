/* L'éditeur des visuels d'une publication, façon Instagram (06/12/2026, demande d'Antonin : « tout faire pour la
   publication, comme toutes les options de l'appli Instagram, pour les stories, les carrousels, etc. »).
   Ouvert depuis les Visuels de la fiche (bouton crayon) : le visuel en grand, au format du réseau, et les outils ronds
   d'Instagram à droite : Texte (13 styles du Laboratoire), Stickers (pastilles, formes, logo), Interactifs (lien,
   mention, sondage, quiz, questions, compte à rebours, curseur, « À vous », musique), Dessiner, Filtres, Réglages,
   Cadrer, Texte prévu (le contenu écrit par l'agent posé sur le visuel), Télécharger.
   Tout est gardé dans publication_medias.cadrage.habillage = { calques: [...], reglages: {...} } : l'original de la
   médiathèque n'est jamais modifié. Positions en fractions du visuel cadré.
   - Le texte, les stickers dessinés, le dessin, les filtres et les réglages sont COLLÉS dans l'image publiée
     (St.imageHabillee, utilisé par diffusion.js et la page « À publier »). Pour une vidéo, « Graver les textes dans la
     vidéo » enregistre une nouvelle vidéo (en temps réel, dans le navigateur) qui remplace l'originale dans la publication.
   - Les stickers interactifs ne sont jamais collés : Instagram ne les accepte pas des logiciels, sauf la mention
     (identification) et, hors stories, le sondage et l'invitation à commenter (fonction meta). Les autres restent
     dessinés sur l'aperçu, et Lili les ajoute dans Instagram au moment de publier : rappel sur son téléphone
     (rappels_publications) et page « À publier » (#publier?id=…). */
(function (St) {
  "use strict";
  var el = St.el, S = St.S, V = St.V, Lb = St.laboratoire, borne = Lb.borne;
  var COULEURS = ["#ffffff", "#1E1A17", "#F4D35E", "#F28482", "#E76F51", "#84A59D", "#5B8DEF", "#B388EB"];
  var ACCENTS = ["#FFD84A", "#FF5C5C", "#FF8A3D", "#6EE7B7", "#7CC4FF", "#F5A8FF", "#ffffff"];
  var PASTILLES = { lieu: "Lieu", mention: "Mention", hashtag: "Hashtag", date: "Date du jour", nouveau: "Nouveau", lien: "Lien en bio", promo: "Offre" };
  var FORMES = { fleche: "Flèche", coeur: "Cœur", etoile: "Étoile", cercle: "Entourer", trait: "Souligner" };
  // Les stickers interactifs d'Instagram. api : publié par le studio pour ces formats ; sinon depuis le téléphone.
  var INTER = {
    mention: { nom: "Mention", champs: [["texte", "Compte à mentionner", "@compte"]], formats: ["story", "reel"], api: ["story", "reel"] },
    lien: { nom: "Lien", champs: [["url", "Adresse du lien", "https://…"], ["texte", "Texte du sticker (facultatif)", "Réserver"]], formats: ["story"] },
    sondage: { nom: "Sondage", champs: [["question", "Question", "Vous préférez ?"], ["options", "Réponses, une par ligne (2 à 4)", "Oui\nNon"]], formats: ["story", "reel", "post", "carrousel"], api: ["reel", "post", "carrousel"] },
    quiz: { nom: "Quiz", champs: [["question", "Question", "En quelle année… ?"], ["options", "Réponses, une par ligne (2 à 4)", "2013\n2015"], ["bonne", "Numéro de la bonne réponse", "1"]], formats: ["story", "reel"] },
    question: { nom: "Questions", champs: [["question", "Invitation", "Posez-moi vos questions"]], formats: ["story"] },
    curseur: { nom: "Curseur", champs: [["question", "Question", "Vous aimez ?"]], formats: ["story", "reel"] },
    compte: { nom: "Compte à rebours", champs: [["question", "Nom", "Ouverture"], ["date", "Date et heure", ""]], formats: ["story"] },
    avous: { nom: "À vous", champs: [["question", "Invitation", "Montrez-nous votre…"]], formats: ["story", "reel"] },
    lieu: { nom: "Lieu", champs: [["texte", "Lieu", "Lille"]], formats: ["story", "reel"] },
    hashtag: { nom: "Hashtag", champs: [["texte", "Hashtag", "#lille"]], formats: ["story", "reel"] },
    musique: { nom: "Musique", champs: [["texte", "Morceau (titre, artiste)", "Titre · Artiste"]], formats: ["story", "reel"] },
    commenter: { nom: "Invitation à commenter", champs: [], formats: ["reel", "post", "carrousel"], api: ["reel", "post", "carrousel"] }
  };
  var OUTILS = [["texte", "Texte", "aa"], ["stickers", "Stickers", "sticker"], ["interactifs", "Interactifs", "lien"], ["dessiner", "Dessiner", "crayon"], ["filtres", "Filtres", "filtres"],
    ["reglages", "Réglages", "reglage"], ["cadrer", "Cadrer", "cadrage"], ["prevu", "Texte prévu", "etincelle"], ["telecharger", "Télécharger", "telecharger"], ["plus", "Plus", "points"]];
  var STYLES = Lb.STYLES, W0 = 1080;

  // ======================================================================
  // Lecture du rangement
  // ======================================================================
  function vide() { return { calques: [], reglages: {} }; }
  St.habillageDe = function (pubId, mediaId) {
    var h = (St.cadrageDe(pubId, mediaId) || {}).habillage;
    return h && Array.isArray(h.calques) ? { calques: h.calques, reglages: h.reglages || {}, source: h.source || null, grave: !!h.grave } : vide();
  };
  function colles(h) { return (h.calques || []).filter(function (c) { return c && c.t !== "interactif" && !(c.t === "texte" && !String(c.texte || "").trim()); }); }
  function aReglages(h) { var r = h.reglages || {}; return !!(r.noir_blanc || Lb.REGLAGES.some(function (k) { return r[k[0]]; })); }
  St.habillageVisible = function (h) { return !!(h && ((h.calques || []).length || aReglages(h))); };
  // Ce qui doit être collé dans le fichier (texte, stickers dessinés, réglages)
  St.aColler = function (pubId, mediaId) { var h = St.habillageDe(pubId, mediaId); return colles(h).length > 0 || aReglages(h); };
  function formatDe(p) { return p.format === "carrousel" ? "carrousel" : p.format || "post"; }
  St.interPossible = function (p, genre) { var d = INTER[genre]; return !!d && d.formats.indexOf(formatDe(p)) >= 0; };
  function parApi(p, genre) { var d = INTER[genre]; return !!(d && d.api && d.api.indexOf(formatDe(p)) >= 0); }
  // Les stickers interactifs d'une publication : { m, c, api } ; api = publié par le studio
  St.interactifsDe = function (p) {
    var l = [];
    St.mediasDe(p.id).forEach(function (m) { St.habillageDe(p.id, m.id).calques.forEach(function (c) { if (c && c.t === "interactif") l.push({ m: m, c: c, api: parApi(p, c.genre) }); }); });
    return l;
  };
  St.aPublierTelephone = function (p) { return St.interactifsDe(p).some(function (x) { return !x.api; }); };
  St.nomInteractif = function (g) { return (INTER[g] || {}).nom || g; };

  // ======================================================================
  // Dessin
  // ======================================================================
  function police(ctx, graisse, px) { ctx.font = graisse + " " + px + "px Geist, system-ui, sans-serif"; }
  St.polices = function () {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all(["600 40px Geist", "700 40px Geist", "800 40px Geist", "900 40px Geist", "500 40px Geist", "italic 500 40px 'Bodoni Moda'"].map(function (f) { return document.fonts.load(f).catch(function () {}); }));
  };
  function lignesDe(ctx, texte, large, max) { var l = Lb.couper(ctx, texte, large); return l.slice(0, max || 4); }
  function degrade(ctx, x0, x1, a, b) { var g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  function domaine(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return String(u || "").replace(/^https?:\/\//, "").split("/")[0]; } }
  // Un sticker interactif, centré en (0, 0). Renvoie sa taille [l, h].
  function dessinerInteractif(ctx, W, c, marque) {
    var k = borne(c.taille, .4, 3, 1), u = W * .028 * k, g = c.genre, accent = marque || "#A9553A";
    ctx.textBaseline = "middle"; ctx.textAlign = "center";
    var ombre = function () { ctx.shadowColor = "rgba(0,0,0,.28)"; ctx.shadowBlur = u * .9; ctx.shadowOffsetY = u * .15; };
    var sans = function () { ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };
    if (["lien", "mention", "lieu", "hashtag", "musique"].indexOf(g) >= 0) {
      var txt = String(g === "lien" ? (c.texte || domaine(c.url) || "Lien") : c.texte || INTER[g].nom);
      if (g === "mention" && txt[0] !== "@") txt = "@" + txt; if (g === "hashtag" && txt[0] !== "#") txt = "#" + txt;
      if (g !== "musique") txt = txt.toUpperCase();
      police(ctx, "800", u * 1.2); var tl = Math.min(ctx.measureText(txt).width, W * .7), picto = g === "lien" || g === "lieu" || g === "musique" ? u * 1.5 : 0, l = tl + picto + u * 2, h = u * 2.7;
      ombre(); ctx.fillStyle = "#fff"; Lb.arrondi(ctx, -l / 2, -h / 2, l, h, u * .75); ctx.fill(); sans();
      var couleur = g === "lien" ? "#3478F6" : g === "musique" ? "#1E1A17" : degrade(ctx, -l / 2, l / 2, "#F58529", "#DD2A7B"), gx = -l / 2 + u + picto / 2 - u * .15;
      ctx.fillStyle = ctx.strokeStyle = couleur;
      if (g === "lien") { ctx.lineWidth = u * .2; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(gx - u * .22, u * .12, u * .32, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(gx + u * .22, -u * .12, u * .32, 0, 7); ctx.stroke(); }
      if (g === "lieu") { ctx.beginPath(); ctx.arc(gx, -u * .15, u * .45, Math.PI, 0); ctx.lineTo(gx, u * .7); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(gx, -u * .15, u * .17, 0, 7); ctx.fill(); ctx.fillStyle = couleur; }
      if (g === "musique") { ctx.fillRect(gx + u * .1, -u * .55, u * .14, u * .95); ctx.beginPath(); ctx.ellipse(gx - u * .1, u * .42, u * .3, u * .22, -.4, 0, 7); ctx.fill(); ctx.fillRect(gx + u * .1, -u * .55, u * .45, u * .18); }
      ctx.fillText(txt, picto / 2, u * .05, W * .7);
      return [l, h];
    }
    var cl = W * .58 * k, pad = u * 1.1, y, i, options = String(c.options || "").split(/\n+/).map(function (o) { return o.trim(); }).filter(Boolean).slice(0, 4);
    if (g === "commenter") { options = []; }
    police(ctx, "800", u * 1.25);
    var question = String(c.question || (INTER[g] || {}).nom || ""), lq = lignesDe(ctx, question, cl - pad * 2, 3), iq = u * 1.55;
    var haut, corps = 0;
    if (g === "sondage") corps = Math.max(2, options.length) * u * 3.1;
    else if (g === "quiz") corps = Math.max(2, options.length) * u * 3.1;
    else if (g === "question" || g === "avous") corps = u * 3.4;
    else if (g === "curseur") corps = u * 2.6;
    else if (g === "compte") corps = u * 4;
    else if (g === "commenter") { lq = lignesDe(ctx, "Laissez un commentaire", cl - pad * 2, 2); corps = u * 2.6; }
    var tete = lq.length * iq + pad * 1.4;
    haut = tete + corps + pad * .6;
    var x0 = -cl / 2, y0 = -haut / 2, couleurTete = g === "quiz" ? degrade(ctx, x0, -x0, "#7B5CFF", "#C04BE8") : g === "question" || g === "avous" ? accent : g === "compte" ? degrade(ctx, x0, -x0, "#1E1A17", "#3A332E") : null;
    ombre(); ctx.fillStyle = g === "compte" ? couleurTete : "#fff"; Lb.arrondi(ctx, x0, y0, cl, haut, u * 1.1); ctx.fill(); sans();
    if (couleurTete && g !== "compte") { ctx.save(); Lb.arrondi(ctx, x0, y0, cl, haut, u * 1.1); ctx.clip(); ctx.fillStyle = couleurTete; ctx.fillRect(x0, y0, cl, tete); ctx.restore(); }
    police(ctx, "800", u * 1.25); ctx.fillStyle = couleurTete ? "#fff" : "#1E1A17";
    lq.forEach(function (l, n) { ctx.fillText(l, 0, y0 + pad * .7 + iq * n + iq / 2); });
    y = y0 + tete;
    if (g === "sondage" || g === "quiz") {
      var liste = options.length ? options : ["Réponse 1", "Réponse 2"], bonne = Math.round(borne(c.bonne, 1, 4, 1)) - 1;
      police(ctx, "700", u * 1.1);
      for (i = 0; i < liste.length; i++) {
        var ly = y + u * .3 + i * u * 3.1;
        ctx.fillStyle = "#F1EFEC"; Lb.arrondi(ctx, x0 + pad, ly, cl - pad * 2, u * 2.5, u * 1.25); ctx.fill();
        if (g === "quiz") {
          ctx.fillStyle = c.guide && i === bonne ? "#2FAF62" : "#fff"; ctx.beginPath(); ctx.arc(x0 + pad + u * 1.3, ly + u * 1.25, u * .75, 0, 7); ctx.fill();
          ctx.fillStyle = c.guide && i === bonne ? "#fff" : "#1E1A17"; police(ctx, "700", u * .85); ctx.fillText("ABCD"[i], x0 + pad + u * 1.3, ly + u * 1.27);
          police(ctx, "700", u * 1.1); ctx.textAlign = "left"; ctx.fillStyle = "#1E1A17"; ctx.fillText(liste[i], x0 + pad + u * 2.5, ly + u * 1.27, cl - pad * 2 - u * 3); ctx.textAlign = "center";
        } else { ctx.fillStyle = degrade(ctx, x0, -x0, "#3478F6", "#7B5CFF"); ctx.fillText(liste[i], 0, ly + u * 1.27, cl - pad * 3); }
      }
    } else if (g === "question" || g === "avous" || g === "commenter") {
      ctx.fillStyle = "#F1EFEC"; Lb.arrondi(ctx, x0 + pad, y + u * .45, cl - pad * 2, u * 2.3, u * .8); ctx.fill();
      police(ctx, "500", u * 1.05); ctx.fillStyle = "#8C857E"; ctx.fillText(g === "avous" ? "Participer" : g === "commenter" ? "Commenter…" : "Écrivez quelque chose…", 0, y + u * 1.62);
    } else if (g === "curseur") {
      var ty = y + u * 1.2; ctx.fillStyle = "#E7E3DE"; Lb.arrondi(ctx, x0 + pad, ty - u * .3, cl - pad * 2, u * .6, u * .3); ctx.fill();
      ctx.fillStyle = degrade(ctx, x0, -x0, "#F58529", "#DD2A7B"); Lb.arrondi(ctx, x0 + pad, ty - u * .3, (cl - pad * 2) * .45, u * .6, u * .3); ctx.fill();
      var kx = x0 + pad + (cl - pad * 2) * .45; ctx.fillStyle = "#E1306C"; ctx.beginPath(); ctx.moveTo(kx, ty + u * .85); ctx.bezierCurveTo(kx - u * 1.6, ty - u * .1, kx - u * .6, ty - u * 1.25, kx, ty - u * .4); ctx.bezierCurveTo(kx + u * .6, ty - u * 1.25, kx + u * 1.6, ty - u * .1, kx, ty + u * .85); ctx.fill();
    } else if (g === "compte") {
      var dt = c.date ? new Date(c.date) : null, txt2 = dt && !isNaN(dt) ? dt.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " · " + dt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "Date à choisir";
      ctx.fillStyle = "#fff"; ctx.font = "600 " + (u * 1.9) + "px 'Geist Mono', ui-monospace, monospace"; ctx.fillText(txt2, 0, y + u * 1.8, cl - pad * 2);
    }
    return [cl, haut];
  }
  // Tous les calques sur un canvas transparent ou déjà peint. o : { marque, interactifs, guides, sel, logos }
  St.peindreCalques = function (ctx, W, H, calques, o) {
    o = o || {}; var boites = [];
    (calques || []).forEach(function (c, i) {
      if (!c || !c.t) return;
      var cx = borne(c.x, 0, 1, .5) * W, cy = borne(c.y, 0, 1, .5) * H, b = null;
      if (c.t === "interactif") {
        if (!o.interactifs || !INTER[c.genre]) return;
        ctx.save(); ctx.translate(cx, cy); if (c.rot) ctx.rotate(c.rot * Math.PI / 180);
        var t = dessinerInteractif(ctx, W, Object.assign({}, c, { guide: o.guides }), o.marque);
        if (o.guides && !c.api) {   // repère : à poser dans Instagram
          ctx.setLineDash([W * .012, W * .009]); ctx.lineWidth = Math.max(2, W * .0035); ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = W * .006;
          Lb.arrondi(ctx, -t[0] / 2 - W * .012, -t[1] / 2 - W * .012, t[0] + W * .024, t[1] + W * .024, W * .02); ctx.stroke(); ctx.setLineDash([]);
          police(ctx, "700", W * .021); ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillStyle = "#fff"; ctx.shadowBlur = W * .008;
          ctx.fillText(c.parApi ? "Publié par le studio" : "À poser dans Instagram", 0, -t[1] / 2 - W * .02);
        }
        ctx.restore();
        b = [(cx - t[0] / 2) / W, (cy - t[1] / 2) / H, t[0] / W, t[1] / H];
      } else if (c.t === "texte" && c.style) {
        var vide = !String(c.texte || "").trim(); if (vide && o.sel !== i) return;
        ctx.save(); ctx.translate(cx, cy); if (c.rot) ctx.rotate(c.rot * Math.PI / 180); ctx.translate(-cx, -cy);
        if (vide) ctx.globalAlpha = .5;
        b = Lb.tracerTexte(ctx, W, H, { texte: vide ? "Votre texte" : c.texte, style: c.style, taille: c.taille, couleur: c.couleur, accent: c.accent, px: c.x, py: c.y, animation: "apparait" }, .5, 100, o.marque);
        ctx.restore();
      } else {
        if (c.t === "texte" && !String(c.texte || "").trim()) return;
        var r = St.laboCalques(ctx, W, H, [c], o.marque); b = r[0] ? r[0].b : null;
      }
      if (b) boites.push({ i: i, b: b });
    });
    return boites;
  };
  // La photo ou l'image de la vidéo, cadrée, avec ses réglages
  function peindreBase(ctx, W, H, source, d, cad, reglages) {
    St.peindreCadre(ctx, W, H, source, d, cad, Lb.filtre(reglages, (reglages || {}).noir_blanc));
    Lb.finitions(ctx, W, H, reglages || {});
  }
  function dimsDe(s) { return { l: s.videoWidth || s.naturalWidth || s.width, h: s.videoHeight || s.naturalHeight || s.height }; }
  // L'image publiée : cadrée au format r, réglages et calques collés (jamais les interactifs). Polices : St.polices() avant.
  St.imageHabillee = function (img, p, m, r, largeurMax) {
    var d = dimsDe(img), cad = St.cadre(p.id, m, r, d), h = St.habillageDe(p.id, m.id);
    var sw = cad.l * d.l, k = Math.min(1, (largeurMax || 1440) / sw), W = Math.round(sw * k), H = Math.round(cad.h * d.h * k);
    var t = document.createElement("canvas"); t.width = W; t.height = H; var ctx = t.getContext("2d");
    peindreBase(ctx, W, H, img, d, cad, h.reglages);
    St.peindreCalques(ctx, W, H, colles(h), { marque: marqueDe(p) });
    return t;
  };
  function marqueDe(p) { var e = St.espace(p.espace_id) || {}; return St.foncee(e.couleur || "#A9553A"); }
  function avecApi(p, calques) { return calques.map(function (c) { return c && c.t === "interactif" ? Object.assign({}, c, { parApi: parApi(p, c.genre), api: false }) : c; }); }

  // ---------- Dans les aperçus (communs.js) : réglages en filtre CSS, calques sur un canvas posé dessus ----------
  St.habillerApercu = function (zone, p, m, r) {
    var h = St.habillageDe(p.id, m.id); if (!St.habillageVisible(h) || h.grave && !h.calques.length) return;
    var media = zone.querySelector("img, video");
    if (media && aReglages(h)) {
      var c = (h.reglages || {}).chaleur || 0;
      media.style.filter = Lb.filtre(h.reglages, h.reglages.noir_blanc) + (c > 0 ? " sepia(" + (c / 260).toFixed(2) + ")" : c < 0 ? " hue-rotate(" + (c / 6).toFixed(0) + "deg)" : "");
    }
    var W = 720, H = Math.round(W / r), toile = el("canvas", { class: "ap-habillage", width: W, height: H, "aria-hidden": "true" });
    var peindre = function () {
      var ctx = toile.getContext("2d"); ctx.clearRect(0, 0, W, H);
      if ((h.reglages || {}).vignette > 0) Lb.finitions(ctx, W, H, { vignette: h.reglages.vignette });
      St.peindreCalques(ctx, W, H, avecApi(p, h.calques), { marque: marqueDe(p), interactifs: true, guides: St.estLili() });
    };
    peindre(); zone.appendChild(toile);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (toile.isConnected) peindre(); });
    St.polices().then(function () { if (toile.isConnected) peindre(); });
  };

  // ======================================================================
  // Le contenu écrit par l'agent (« Texte et sticker de la story », « Visuel 1 : … ») posé sur le visuel
  // ======================================================================
  function morceau(p, index) {
    var s = String(p.script || "").trim(); if (!s) return "";
    var parts = s.split(/(?:^|\n|[,;]\s*)\s*(?:visuel|slide|image|diapo|écran|ecran)\s*(\d+)\s*[:\-–]\s*/i);
    if (parts.length > 2) { for (var i = 1; i < parts.length; i += 2) if (+parts[i] === index + 1) return parts[i + 1].trim(); return ""; }
    return index === 0 || p.format !== "carrousel" ? s : "";
  }
  function guillemets(t) { var m = /[«"“]\s*([^»"”]+?)\s*[»"”]/.exec(t); return m ? m[1] : ""; }
  function stickerDepuis(ligne, p) {
    var t = ligne.replace(/^\s*stickers?\s*:?\s*/i, "").trim(), b = t.toLowerCase(), q = guillemets(t), apres = q ? t.slice(t.indexOf(q) + q.length).replace(/^\s*[»"”]\s*/, "") : t;
    var options = apres.replace(/\(.*?\)/g, "").split(/\s*\/\s*|\s+ou\s+/).map(function (o) { return o.replace(/^[\s:,-]+|[\s.]+$/g, ""); }).filter(function (o) { return o && o.length <= 40; }).slice(0, 4);
    var url = (/(https?:\/\/\S+)/.exec(t) || [])[1];
    if (/quiz/.test(b)) {
      var br = (/bonne\s+r[ée]ponse\s*:?\s*([^)]+)/i.exec(t) || [])[1], k = -1;
      if (br) options.forEach(function (o, i) { if (k < 0 && br.trim().toLowerCase().indexOf(o.toLowerCase()) === 0) k = i; });
      return { genre: "quiz", question: q || t.replace(/quiz\s*:?/i, "").trim(), options: options.join("\n"), bonne: k >= 0 ? k + 1 : 1 };
    }
    if (/sondage|vote/.test(b)) return { genre: "sondage", question: q || "", options: options.join("\n") };
    if (/compte\s*à\s*rebours|countdown/.test(b)) return { genre: "compte", question: q || "Bientôt" };
    if (/curseur|slider/.test(b)) return { genre: "curseur", question: q || "" };
    if (/lien|link/.test(b)) return { genre: "lien", url: url || p.lien || "", texte: q || "" };
    if (/musique|son\b/.test(b)) return { genre: "musique", texte: q || apres };
    if (/@[\w.]+/.test(t) && /mention/.test(b)) return { genre: "mention", texte: (/@[\w.]+/.exec(t) || [""])[0] };
    if (/à vous|a vous|add yours/.test(b)) return { genre: "avous", question: q || "" };
    return { genre: "question", question: q || t };
  }
  St.calquesPrevus = function (p, index) {
    var texte = morceau(p, index); if (!texte) return [];
    var lignes = texte.split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean), mots = [], stickers = [];
    lignes.forEach(function (l) { if (/^\s*stickers?\b/i.test(l)) stickers.push(stickerDepuis(l, p)); else mots.push(l.replace(/^texte\s*(sur l'image|à l'écran)?\s*:\s*/i, "")); });
    var r = [], vertical = St.formatVisuel(p, (p.reseaux || [])[0] || "instagram").r < .7;
    if (mots.length) r.push({ t: "texte", texte: mots.join("\n").slice(0, 220), style: "accroche", x: .5, y: vertical ? .3 : .22, taille: 1, couleur: "#ffffff" });
    stickers.forEach(function (s, i) { if (St.interPossible(p, s.genre)) r.push(Object.assign({ t: "interactif", x: .5, y: (vertical ? .62 : .7) + i * .14, taille: 1 }, s)); });
    return r;
  };

  // ======================================================================
  // L'éditeur
  // ======================================================================
  var E = null;   // { p, ms, i, h, r, ... }
  function courant() { return E.ms[E.i]; }
  function calque() { return E.sel >= 0 ? E.h.calques[E.sel] : null; }
  function memoriser() { E.pile.push(JSON.stringify([E.i, E.h])); if (E.pile.length > 80) E.pile.shift(); E.avenir = []; }
  function revenir(de, vers) {
    if (!de.length) return; vers.push(JSON.stringify([E.i, E.h])); var x = JSON.parse(de.pop());
    if (x[0] !== E.i) { garderMaintenant(); E.i = x[0]; } E.h = x[1]; E.sel = -1; charger(true); garder();
  }
  var minut = null;
  function garder() { clearTimeout(minut); minut = setTimeout(garderMaintenant, 450); if (E && courant().type === "video") basVideo(); }
  function garderMaintenant() {
    clearTimeout(minut); if (!E) return;
    var m = courant(), cad = Object.assign({}, St.cadrageDe(E.p.id, m.id)), h = E.h;
    var propre = { calques: h.calques.filter(function (c) { return c && !(c.t === "texte" && !String(c.texte || "").trim()); }), reglages: h.reglages || {} };
    if (h.source) propre.source = h.source; if (h.grave) propre.grave = true;
    if (!propre.calques.length && !aReglages(propre) && !propre.source) delete cad.habillage; else cad.habillage = propre;
    if (JSON.stringify(cad.habillage || null) === JSON.stringify((St.cadrageDe(E.p.id, m.id) || {}).habillage || null)) return;
    St.ecrireCadrage(E.p.id, m.id, cad);
  }
  function ajouter(c, outil) {
    memoriser(); E.h.calques.push(Object.assign({ x: .5, y: .5, taille: 1 }, c)); E.sel = E.h.calques.length - 1; if (outil !== undefined) E.outil = outil; peindre(); tiroir(); garder();
  }
  function retirer() { if (E.sel < 0) return; memoriser(); E.h.calques.splice(E.sel, 1); E.sel = -1; E.outil = ""; peindre(); tiroir(); garder(); }

  function peindre() {
    if (!E || !E.source) return;
    var ctx = E.base.getContext("2d"), W = E.base.width, H = E.base.height;
    if (E.video || E.baseCle !== JSON.stringify([E.cad, E.h.reglages, E.avant])) { peindreBase(ctx, W, H, E.source, E.d, E.cad, E.avant ? {} : E.h.reglages); E.baseCle = JSON.stringify([E.cad, E.h.reglages, E.avant]); }
    var x = E.dessus.getContext("2d"); x.clearRect(0, 0, W, H);
    E.boites = E.avant ? [] : St.peindreCalques(x, W, H, avecApi(E.p, E.h.calques), { marque: E.marque, interactifs: true, guides: true, sel: E.sel });
    var b = E.boites.filter(function (y) { return y.i === E.sel; })[0];
    E.cadre.style.display = b ? "block" : "none";
    if (b) { E.cadre.style.left = b.b[0] * 100 + "%"; E.cadre.style.top = b.b[1] * 100 + "%"; E.cadre.style.width = b.b[2] * 100 + "%"; E.cadre.style.height = b.b[3] * 100 + "%"; }
  }
  function boucleVideo() { if (!E || !E.video) return; peindre(); E.raf = requestAnimationFrame(boucleVideo); }
  function charger(garderOutil) {
    var m = courant(), num = ++E.num;
    if (!garderOutil) { E.h = JSON.parse(JSON.stringify(St.habillageDe(E.p.id, m.id))); E.sel = -1; }
    E.h.calques = E.h.calques || []; E.h.reglages = E.h.reglages || {};
    E.source = null; cancelAnimationFrame(E.raf); if (E.video) { E.video.pause(); E.video.removeAttribute("src"); E.video.load(); } E.video = null;
    E.racine.querySelectorAll(".lp-vignette").forEach(function (b, j) { b.classList.toggle("actif", j === E.i); });
    E.info.textContent = (E.ms.length > 1 ? "Visuel " + (E.i + 1) + " sur " + E.ms.length + " · " : "") + ((St.FORMATS || {})[E.p.format] || "Publication") + " " + E.fmt.nom + (m.type === "video" ? " · vidéo" : "");
    var pret = function (src) {
      if (!E || E.num !== num) return;
      E.source = src; E.d = dimsDe(src); E.cad = St.cadre(E.p.id, m, E.r, E.d); E.baseCle = "";
      peindre(); E.miniatures = null; if (E.outil === "filtres") tiroir();
      if (src.tagName === "VIDEO") { E.video = src; src.play().catch(function () {}); boucleVideo(); }
      basVideo();
    };
    if (m.type === "video") {
      var v = el("video", { muted: true, playsinline: true, loop: true, crossorigin: "anonymous", preload: "auto" }); v.muted = true;
      v.addEventListener("loadeddata", function () { pret(v); }, { once: true }); v.addEventListener("error", function () { St.signaler("Vidéo illisible.", true); }, { once: true });
      v.src = Lb.urlPleine(m);
    } else Lb.chargerImage(Lb.urlPleine(m)).catch(function () { return Lb.chargerImage(Lb.urlLegere(m)); }).then(pret, function () { St.signaler("Image illisible.", true); });
    tiroir();
  }
  function basVideo() {
    E.boutonsVideo.textContent = ""; var m = courant();
    if (m.type !== "video") return;
    E.boutonsVideo.appendChild(el("button", { type: "button", class: "lp-pilule", onclick: function () { if (!E.video) return; if (E.video.paused) E.video.play(); else E.video.pause(); } }, [St.icone("lecture"), "Lecture"]));
    if (E.h.source) E.boutonsVideo.appendChild(el("button", { type: "button", class: "lp-pilule", title: "Remettre la vidéo d'origine pour changer les textes", onclick: reprendreOrigine }, [St.icone("retour"), "Modifier les textes"]));
    else if (colles(E.h).length || aReglages(E.h)) E.boutonsVideo.appendChild(el("button", { type: "button", class: "lp-pilule ev-graver", onclick: graver }, [St.icone("valider"), "Graver dans la vidéo"]));
  }

  // ---------- Le tiroir ----------
  function puce(t, actif, f) { return el("button", { type: "button", class: "lp-puce" + (actif ? " actif" : ""), text: t, onclick: f }); }
  function pastillesCouleur(liste, cour, sur) { return el("div", { class: "lp-couleurs" }, liste.map(function (c) { return el("button", { type: "button", class: "lp-couleur" + (cour === c ? " actif" : ""), style: { background: c }, "aria-label": "Couleur " + c, onclick: function () { sur(c); } }); })); }
  function glissiere(nom, v, min, max, pas, sur) {
    var c = el("input", { type: "range", min: String(min), max: String(max), step: String(pas), "aria-label": nom, "data-auto": "1", onpointerdown: memoriser, oninput: function () { sur(+c.value); peindre(); }, onchange: garder });
    c.value = String(v); return el("label", { class: "lp-glissiere" }, [el("span", { text: nom }), c]);
  }
  function champ(c, cle, label, ph) {
    var multi = cle === "options", type = cle === "date" ? "datetime-local" : cle === "bonne" ? "number" : cle === "url" ? "url" : "text";
    var x = el(multi ? "textarea" : "input", { type: multi ? null : type, rows: multi ? 3 : null, class: "lp-saisie", placeholder: ph, "aria-label": label, "data-auto": "1", min: cle === "bonne" ? "1" : null, max: cle === "bonne" ? "4" : null,
      onfocus: memoriser, oninput: function () { c[cle] = cle === "bonne" ? +x.value : x.value; peindre(); }, onchange: garder });
    x.value = c[cle] != null ? String(c[cle]) : "";
    return el("label", { class: "ev-champ" }, [el("span", { text: label }), x]);
  }
  function miniatures() {
    if (E.miniatures || !E.source || E.video) return E.miniatures || {};
    var r = {}, petit = document.createElement("canvas"); petit.width = 88; petit.height = Math.round(88 / E.r);
    Lb.FILTRES.forEach(function (f) { var ctx = petit.getContext("2d"); peindreBase(ctx, petit.width, petit.height, E.source, E.d, E.cad, Object.assign({}, f[2])); r[f[0]] = petit.toDataURL("image/jpeg", .7); });
    return (E.miniatures = r);
  }
  function tiroir() {
    if (!E) return;
    var z = E.tiroir, c = calque(), o = E.outil, p = E.p; z.textContent = "";
    E.racine.querySelectorAll(".lp-outil").forEach(function (b) { b.classList.toggle("actif", b.dataset.outil === o); });
    E.photo.classList.toggle("dessine", o === "dessiner");
    var corps = [];
    if (c && ["", "texte", "stickers", "interactifs", "calque"].indexOf(o) >= 0) {
      if (c.t === "texte") {
        var saisie = el("textarea", { rows: 2, class: "lp-saisie", placeholder: "Écrivez votre texte", "aria-label": "Texte", "data-auto": "1", maxlength: "220", onfocus: memoriser, oninput: function () { c.texte = saisie.value; peindre(); }, onchange: garder });
        saisie.value = c.texte || ""; corps.push(saisie); E.aSaisir = saisie;
        if (c.style) {
          corps.push(el("div", { class: "lp-rangee ev-styles" }, Object.keys(STYLES).map(function (s) { return puce(STYLES[s].replace(/ \(.*\)$/, ""), c.style === s, function () { memoriser(); c.style = s; peindre(); tiroir(); garder(); }); })));
          corps.push(el("p", { class: "lp-aide", text: "Un mot entre *étoiles* prend la couleur d'accent." }));
          corps.push(pastillesCouleur(COULEURS, c.couleur || "#ffffff", function (v) { memoriser(); c.couleur = v; peindre(); tiroir(); garder(); }));
          corps.push(el("div", { class: "ev-accent" }, [el("span", { class: "lp-aide", text: "Accent" }), pastillesCouleur(ACCENTS, c.accent || "", function (v) { memoriser(); c.accent = v; peindre(); tiroir(); garder(); })]));
        }
      } else if (c.t === "pastille") {
        var s2 = el("input", { type: "text", class: "lp-saisie", "aria-label": "Texte", "data-auto": "1", maxlength: "80", onfocus: memoriser, oninput: function () { c.texte = s2.value; peindre(); }, onchange: garder });
        s2.value = c.texte || ""; corps.push(s2);
        if (c.genre === "nouveau" || c.genre === "promo") corps.push(pastillesCouleur([E.marque].concat(COULEURS.slice(1)), c.couleur, function (v) { memoriser(); c.couleur = v; peindre(); tiroir(); garder(); }));
      } else if (c.t === "forme") corps.push(pastillesCouleur(COULEURS, c.couleur || "#ffffff", function (v) { memoriser(); c.couleur = v; peindre(); tiroir(); garder(); }));
      else if (c.t === "interactif") {
        var d = INTER[c.genre] || { champs: [] };
        corps.push(el("p", { class: "ev-statut" + (parApi(p, c.genre) ? " ok" : "") }, [el("b", { text: d.nom }), " · ", parApi(p, c.genre)
          ? (c.genre === "mention" ? "publié par le studio (identification du compte)" : "publié par le studio, sous la légende")
          : "à poser dans Instagram au moment de publier : rien n'est collé sur l'image."]));
        d.champs.forEach(function (f) { corps.push(champ(c, f[0], f[1], f[2])); });
      }
      corps.push(el("div", { class: "lp-rangee" }, [glissiere("Taille", c.taille || 1, .3, 3.5, .02, function (v) { c.taille = v; }), glissiere("Rotation", c.rot || 0, -180, 180, 1, function (v) { c.rot = Math.abs(v) < 3 ? 0 : v; })]));
      corps.push(el("div", { class: "lp-rangee" }, [puce("Dupliquer", false, function () { ajouter(Object.assign({}, c, { x: Math.min(.9, c.x + .05), y: Math.min(.92, c.y + .05) })); }),
        puce("Au premier plan", false, function () { memoriser(); E.h.calques.splice(E.sel, 1); E.h.calques.push(c); E.sel = E.h.calques.length - 1; peindre(); garder(); }),
        puce("Supprimer", false, retirer), puce("Terminé", false, function () { E.sel = -1; E.outil = ""; peindre(); tiroir(); })]));
    } else if (o === "stickers") {
      var e = St.espace(p.espace_id) || {}, compte = (S.comptes || []).filter(function (x) { return x.espace_id === e.id && x.reseau === "instagram"; })[0];
      var jour = p.date_prevue ? new Date(p.date_prevue).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
      var defauts = { lieu: "Lille", mention: compte ? String(compte.identifiant || "").replace(/^@/, "") : (e.slug || "compte"), hashtag: (e.slug || "nouveaute").replace(/-/g, ""), date: jour, nouveau: "Nouveau", lien: "Lien en bio", promo: "-20 %" };
      corps.push(el("p", { class: "lp-aide", text: "Dessinés sur l'image : ils partent avec elle." }));
      corps.push(el("div", { class: "lp-stickers" }, Object.keys(PASTILLES).map(function (g) { return el("button", { type: "button", class: "lp-sticker p-" + g, text: g === "mention" ? "@" + defauts.mention : g === "hashtag" ? "#" + defauts.hashtag : defauts[g], title: PASTILLES[g], onclick: function () { ajouter({ t: "pastille", genre: g, texte: defauts[g], y: .3, couleur: E.marque }, "calque"); } }); })));
      var logos = St.laboCalques.logos || {};
      corps.push(el("div", { class: "lp-stickers" }, Object.keys(FORMES).map(function (g) { return el("button", { type: "button", class: "lp-sticker forme", text: FORMES[g], onclick: function () { ajouter({ t: "forme", genre: g, y: .42, couleur: "#ffffff" }, "calque"); } }); })
        .concat(logos[e.id] ? [el("button", { type: "button", class: "lp-sticker forme", text: "Logo de " + e.nom, onclick: function () { ajouter({ t: "logo", espace: e.id, x: .8, y: .1, taille: .8 }, "calque"); } })] : [])));
    } else if (o === "interactifs") {
      var possibles = Object.keys(INTER).filter(function (g) { return St.interPossible(p, g); });
      corps.push(el("p", {}, [p.format === "story" ? "Les stickers qu'on touche dans une story. Instagram ne laisse aucun logiciel les publier, sauf la mention : ils restent à leur place sur l'aperçu, et vous les ajoutez dans Instagram au moment de publier (rappel sur votre téléphone)."
        : p.format === "reel" ? "Pour un réel : la mention et le sondage sont publiés par le studio (le sondage sous la légende). Les autres sont à ajouter dans Instagram au moment de publier."
        : "Pour un post ou un carrousel, Instagram accepte un sondage ou une invitation à commenter, sous la légende : le studio les publie."]));
      corps.push(el("div", { class: "lp-stickers" }, possibles.map(function (g) {
        return el("button", { type: "button", class: "lp-sticker ev-inter" + (parApi(p, g) ? " api" : ""), title: parApi(p, g) ? "Publié par le studio" : "À poser dans Instagram", onclick: function () {
          if ((g === "sondage" || g === "commenter") && p.format !== "story" && St.interactifsDe(p).some(function (x) { return x.c.genre === "sondage" || x.c.genre === "commenter"; }))
            return St.signaler("Instagram n'accepte qu'un sondage ou une invitation à commenter par publication.", true);
          var c0 = { t: "interactif", genre: g, y: .62 };
          if (g === "lien") c0.url = p.lien || ""; if (g === "mention") c0.texte = (St.espace(p.espace_id) || {}).slug ? "" : "";
          if (g === "lieu") c0.texte = "Lille"; if (g === "compte" && p.date_prevue) c0.date = St.iso(p.date_prevue) + "T18:00";
          ajouter(c0, "calque"); if (E.aSaisir) E.aSaisir.focus();
        } }, [INTER[g].nom]);
      })));
    } else if (o === "dessiner") {
      corps.push(pastillesCouleur(COULEURS, E.trait.couleur, function (v) { E.trait.couleur = v; tiroir(); }));
      corps.push(el("div", { class: "lp-rangee" }, [[4, "Fin"], [8, "Moyen"], [16, "Épais"], [30, "Feutre"]].map(function (t) { return puce(t[1], E.trait.ep === t[0], function () { E.trait.ep = t[0]; tiroir(); }); })
        .concat([puce("Effacer le dernier", false, function () { var k = -1; E.h.calques.forEach(function (x, i) { if (x.t === "trait") k = i; }); if (k < 0) return; memoriser(); E.h.calques.splice(k, 1); peindre(); garder(); }), puce("Terminé", false, function () { E.outil = ""; tiroir(); })])));
    } else if (o === "filtres") {
      var mini = miniatures(), regl = E.h.reglages;
      corps.push(el("div", { class: "lp-filtres" }, Lb.FILTRES.map(function (f) {
        return el("button", { type: "button", class: "lp-filtre" + ((regl.filtre || (aReglages(E.h) ? "" : "naturel")) === f[0] ? " actif" : ""), onclick: function () { memoriser(); Lb.appliquerFiltre(regl, f[0]); peindre(); tiroir(); garder(); } },
          [mini[f[0]] ? el("img", { src: mini[f[0]], alt: "" }) : el("i"), el("span", { text: f[1] })]);
      })));
    } else if (o === "reglages") {
      var cu = Lb.curseurs(E.h.reglages, function (fin) { delete E.h.reglages.filtre; peindre(); if (fin) { garder(); basVideo(); } }); cu.addEventListener("pointerdown", memoriser);
      corps.push(cu, el("div", { class: "lp-rangee" }, [puce("Noir et blanc", E.h.reglages.noir_blanc, function () { memoriser(); E.h.reglages.noir_blanc = !E.h.reglages.noir_blanc; peindre(); tiroir(); garder(); }),
        puce("Tout remettre à zéro", false, function () { memoriser(); E.h.reglages = {}; peindre(); tiroir(); garder(); })]));
    } else if (o === "prevu") {
      var prevus = St.calquesPrevus(p, E.i);
      corps.push(el("p", { text: prevus.length ? "Le contenu prévu pour ce visuel :" : "Aucun contenu prévu pour ce visuel. Écrivez-le dans le champ « Contenu » de la fiche, ou demandez-le à l'agent." }));
      if (prevus.length) {
        corps.push(el("ul", { class: "ev-prevus" }, prevus.map(function (c) { return el("li", { text: c.t === "texte" ? "Texte : " + c.texte.replace(/\n/g, " / ") : St.nomInteractif(c.genre) + (c.question ? " : " + c.question : c.texte ? " : " + c.texte : "") }); })));
        corps.push(el("div", { class: "lp-rangee" }, [el("button", { type: "button", class: "lp-puce actif", onclick: function () { memoriser(); prevus.forEach(function (c) { E.h.calques.push(c); }); E.sel = -1; E.outil = ""; peindre(); tiroir(); garder(); St.signaler("Posé sur le visuel : déplacez et modifiez à votre goût"); } }, [St.icone("etincelle"), "Poser sur le visuel"])]));
      }
    } else if (o === "plus") {
      var avant = el("button", { type: "button", class: "lp-puce", text: "Maintenir pour voir l'original", onpointerdown: function () { E.avant = true; peindre(); }, onpointerup: function () { E.avant = false; peindre(); }, onpointerleave: function () { if (E.avant) { E.avant = false; peindre(); } } });
      corps.push(el("div", { class: "lp-rangee" }, [avant, puce("Annuler", false, function () { revenir(E.pile, E.avenir); }), puce("Rétablir", false, function () { revenir(E.avenir, E.pile); }),
        puce("Tout effacer sur ce visuel", false, function () { memoriser(); E.h.calques = []; E.h.reglages = {}; E.sel = -1; peindre(); tiroir(); garder(); basVideo(); })]),
        el("p", { class: "lp-aide", text: "L'original reste intact dans la médiathèque. Rien n'est publié depuis cet écran." }));
    }
    if (corps.length) z.appendChild(el("div", { class: "lp-feuille" }, corps));
    if (E.aSaisir && E.focus) { E.focus = false; E.aSaisir.focus(); }
    E.aSaisir = null;
  }
  function outil(id) {
    if (id === "texte") { ajouter({ t: "texte", texte: "", style: "accroche", y: .4, couleur: "#ffffff" }, "texte"); E.focus = true; return tiroir(); }
    if (id === "telecharger") return telecharger();
    if (id === "cadrer") { garderMaintenant(); var m = courant(); if (m.type !== "image") return St.signaler("Le cadrage à la main se règle sur les photos ; une vidéo est cadrée au centre.", true); return St.ouvrirCadrage(E.p, m, function () { if (E) { E.cad = St.cadre(E.p.id, m, E.r, E.d); E.baseCle = ""; E.miniatures = null; peindre(); } }); }
    E.outil = E.outil === id ? "" : id; E.sel = -1; peindre(); tiroir();
  }
  function telecharger() {
    var m = courant(); garderMaintenant();
    if (m.type === "video") return St.signaler("Pour une vidéo : « Graver dans la vidéo », puis téléchargez-la depuis la médiathèque.", true);
    St.polices().then(function () {
      E.sel = -1; peindre();
      St.imageHabillee(E.source, E.p, m, E.r, 1440).toBlob(function (b) { Lb.telecharger(b, nomFichier(E.p, E.i) + ".jpg"); }, "image/jpeg", .92);
    });
  }
  function nomFichier(p, i) { return ((p.titre || "visuel").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 50) || "visuel") + "-" + (i + 1); }

  // ---------- Graver les textes dans une vidéo (enregistrement en temps réel) ----------
  function typeVideo() {
    if (!window.MediaRecorder) return null;
    return ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0] || null;
  }
  function graver() {
    var m = courant(), p = E.p, type = typeVideo(), toile = document.createElement("canvas");
    if (!type || !toile.captureStream) return St.signaler("Ce navigateur ne sait pas enregistrer une vidéo : utilisez Chrome sur ordinateur.", true);
    if (St.X.demo) return St.signaler("Démonstration : la vidéo n'est pas enregistrée.", true);
    garderMaintenant();
    var W = 1080, H = Math.round(W / E.r / 2) * 2; toile.width = W; toile.height = H;
    var v = el("video", { playsinline: true, crossorigin: "anonymous", preload: "auto" }), h = JSON.parse(JSON.stringify(E.h)), marque = E.marque, annule = false;
    var barre = el("i"), fen = St.fenetre({ titre: "Gravure des textes dans la vidéo", sous: "La vidéo est rejouée une fois en entier, avec les textes : gardez cette page affichée.", corps: [el("div", { class: "labo-export-barre" }, [barre])],
      actions: [{ texte: "Annuler", action: function (f) { annule = true; try { v.pause(); } catch (e) { /* rien */ } f(); } }] });
    St.polices().then(function () {
      return new Promise(function (ok, ko) { v.addEventListener("loadeddata", ok, { once: true }); v.addEventListener("error", function () { ko(new Error("vidéo illisible")); }, { once: true }); v.src = Lb.urlPleine(m); });
    }).then(function () {
      var d = dimsDe(v), cad = St.cadre(p.id, m, E.r, d), ctx = toile.getContext("2d"), flux = toile.captureStream(30), morceaux = [], ac = null;
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); var src = ac.createMediaElementSource(v), dest = ac.createMediaStreamDestination(); src.connect(dest); dest.stream.getAudioTracks().forEach(function (t) { flux.addTrack(t); }); } catch (e) { ac = null; }
      var rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: 9000000, audioBitsPerSecond: 160000 });
      rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) morceaux.push(ev.data); };
      var dessiner = function () {
        if (annule) return;
        peindreBase(ctx, W, H, v, d, cad, h.reglages); St.peindreCalques(ctx, W, H, colles(h), { marque: marque });
        barre.style.width = Math.min(100, v.currentTime / (v.duration || 1) * 100) + "%";
        if (!v.ended) requestAnimationFrame(dessiner);
      };
      return new Promise(function (ok, ko) {
        rec.onstop = function () { if (ac) ac.close(); if (annule) return ko(new Error("annulé")); ok(new Blob(morceaux, { type: type.split(";")[0] })); };
        v.onended = function () { setTimeout(function () { if (rec.state !== "inactive") rec.stop(); }, 150); };
        rec.start(500); v.currentTime = 0; v.play().then(dessiner, ko);
        var garde = setInterval(function () { if (annule) { clearInterval(garde); if (rec.state !== "inactive") rec.stop(); } if (v.ended) clearInterval(garde); }, 300);
      });
    }).then(function (blob) {
      var ext = /mp4/.test(blob.type) ? "mp4" : "webm", f = new File([blob], nomFichier(p, E ? E.i : 0) + "-avec-textes." + ext, { type: blob.type });
      St.signaler("Envoi de la vidéo gravée…");
      return St.televerser(f, p.espace_id, "Publications", { visibilite: m.visibilite || "partage" });
    }).then(function (nouveau) {
      // La vidéo gravée remplace l'originale dans la publication ; l'originale et ses calques restent pour y revenir
      var ids = St.mediasDe(p.id).map(function (x) { return x.id === m.id ? nouveau.id : x.id; });
      return St.lierMedias(p, ids).then(function () {
        var inter = h.calques.filter(function (c) { return c.t === "interactif"; });
        return St.ecrireCadrage(p.id, nouveau.id, { habillage: { calques: inter, reglages: {}, grave: true, source: { media: m.id, calques: h.calques, reglages: h.reglages } } });
      }).then(function () { fen.close(); St.signaler("Textes gravés : la nouvelle vidéo remplace l'originale dans la publication"); if (E) { E.ms = St.mediasDe(p.id); charger(); bande(); } St.dessiner(false); });
    }).catch(function (e) { fen.close(); if (e.message !== "annulé") St.signaler("Gravure impossible : " + e.message, true); });
  }
  function reprendreOrigine() {
    var m = courant(), src = E.h.source, p = E.p; if (!src || !St.media(src.media)) return St.signaler("La vidéo d'origine n'est plus dans la médiathèque.", true);
    var ids = St.mediasDe(p.id).map(function (x) { return x.id === m.id ? src.media : x.id; });
    St.lierMedias(p, ids).then(function () { return St.ecrireCadrage(p.id, src.media, Object.assign({}, St.cadrageDe(p.id, src.media), { habillage: { calques: src.calques || [], reglages: src.reglages || {} } })); })
      .then(function () { E.ms = St.mediasDe(p.id); charger(); bande(); St.dessiner(false); St.signaler("Vidéo d'origine remise : modifiez les textes, puis gravez à nouveau"); });
  }

  function bande() {
    E.bande.textContent = "";
    if (E.ms.length < 2) { E.bande.appendChild(el("span", { class: "lp-client", text: (St.espace(E.p.espace_id) || {}).nom || "" })); return; }
    E.ms.forEach(function (m, i) {
      E.bande.appendChild(el("button", { type: "button", class: "lp-vignette" + (i === E.i ? " actif" : ""), "aria-label": "Visuel " + (i + 1), onclick: function () { garderMaintenant(); E.i = i; charger(); } }, [St.image(m), el("b", { text: String(i + 1) })]));
    });
  }
  function fermer() {
    if (!E) return; garderMaintenant(); cancelAnimationFrame(E.raf); if (E.video) E.video.pause();
    var apres = E.apres; E.racine.remove(); document.documentElement.classList.remove("editeur-ouvert"); E = null;
    if (apres) apres(); else St.dessiner(false);
  }

  // Outils proposés pour une publication : « Texte » seulement pour une story ou un reel (demande d'Antonin, 10/12/2026 :
  // pas de texte à poser sur le visuel d'une publication) ; « Texte prévu » seulement s'il y a un contenu écrit
  function outilsDe(p) {
    var texte = p.format === "story" || p.format === "reel";
    return OUTILS.filter(function (x) { return (x[0] !== "prevu" || p.script) && (x[0] !== "texte" || texte); });
  }
  // La barre d'outils de l'éditeur, posée à côté de l'aperçu d'une publication : un outil = l'éditeur ouvert sur cet outil
  St.outilsEditeur = function (p, index, apres) {
    return el("nav", { class: "ev-barre", "aria-label": "Éditer le visuel" }, outilsDe(p).map(function (x) {
      return el("button", { type: "button", class: "lp-outil", title: x[1], onclick: function () {
        if (x[0] === "cadrer") { var m = St.mediasDe(p.id)[index || 0]; if (m && m.type === "image") return St.ouvrirCadrage(p, m, apres); }
        St.editeurVisuel(p, index || 0, ["texte", "telecharger"].indexOf(x[0]) >= 0 ? { lancer: x[0], apres: apres } : { outil: x[0] === "plus" ? "plus" : x[0], apres: apres });
      } }, [el("span", { text: x[1] }), el("i", { class: "lp-rond" }, [x[2] === "aa" ? el("b", { text: "Aa" }) : St.icone(x[2])])]);
    }));
  };
  St.editeurVisuel = function (p, index, o) {
    o = o || {};
    if (E) fermer();
    var ms = St.mediasDe(p.id); if (!ms.length) return St.signaler("Ajoutez d'abord un visuel.", true);
    var reseau = (p.reseaux || [])[0] || "instagram", fmt = St.formatVisuel(p, reseau), e = St.espace(p.espace_id) || {};
    var W = W0, H = Math.round(W / fmt.r);
    var base = el("canvas", { class: "lp-toile", width: W, height: H }), dessus = el("canvas", { class: "ev-dessus", width: W, height: H, "aria-label": "Le visuel : touchez un texte ou un sticker pour le modifier" });
    var cadre = el("i", { class: "lp-cadre" }), photo = el("div", { class: "lp-photo ev-photo" }, [base, dessus, cadre]);
    photo.style.aspectRatio = W + " / " + H;
    var info = el("span", { class: "ev-info" }), tiroirEl = el("div", { class: "lp-tiroir" }), bandeEl = el("div", { class: "lp-bande" }), boutonsVideo = el("span", { class: "ev-video" });
    var racine = el("div", { class: "lp ev", role: "dialog", "aria-modal": "true", "aria-label": "Éditer les visuels", style: { "--c": e.couleur || "#A9553A" } }, [
      el("div", { class: "lp-scene" }, [
        el("button", { type: "button", class: "lp-rond lp-fermer", "aria-label": "Fermer", title: "Fermer (Échap)", onclick: fermer }, [St.icone("fermer")]),
        el("div", { class: "lp-centre" }, [photo, info]),
        el("nav", { class: "lp-outils", "aria-label": "Outils" }, outilsDe(p).map(function (x) {
          return el("button", { type: "button", class: "lp-outil", "data-outil": x[0], onclick: function () { outil(x[0]); } }, [el("span", { text: x[1] }), el("i", { class: "lp-rond" }, [x[2] === "aa" ? el("b", { text: "Aa" }) : St.icone(x[2])])]);
        })),
        tiroirEl]),
      el("footer", { class: "lp-bas" }, [bandeEl, el("span", { class: "lp-espace" }), boutonsVideo,
        el("button", { type: "button", class: "lp-pilule", onclick: telecharger, title: "Télécharger l'image telle qu'elle sera publiée" }, [St.icone("telecharger"), "Télécharger"]),
        el("button", { type: "button", class: "lp-envoi", "aria-label": "Terminé", title: "Terminé", onclick: fermer }, [St.icone("valider")])])]);
    E = { p: p, ms: ms, i: Math.max(0, Math.min(ms.length - 1, index || 0)), r: fmt.r, fmt: fmt, racine: racine, base: base, dessus: dessus, cadre: cadre, photo: photo, info: info, tiroir: tiroirEl, bande: bandeEl, boutonsVideo: boutonsVideo,
      marque: marqueDe(p), outil: o.outil || "", sel: -1, pile: [], avenir: [], trait: { couleur: "#ffffff", ep: 8 }, num: 0, h: vide(), apres: o.apres || null };
    document.body.appendChild(racine); document.documentElement.classList.add("editeur-ouvert");
    // Le logo de la cliente, pour le sticker « Logo »
    var logos = St.laboCalques.logos, ul = St.urlEspace ? St.urlEspace(e, "logo_path") : "";
    if (logos && ul && !logos[e.id]) Lb.chargerImage(ul).then(function (im) { logos[e.id] = im; if (E) { peindre(); if (E.outil === "stickers") tiroir(); } }, function () {});
    bande(); charger();
    St.polices().then(function () { if (E) peindre(); });
    // Lancé depuis la barre d'outils posée à côté de l'aperçu (publication.js) : l'outil choisi s'ouvre tout de suite
    if (o.lancer) { var lancer = o.lancer, essais = 0; (function go() { if (!E) return; if (!E.source && lancer !== "texte" && essais++ < 60) return setTimeout(go, 100); outil(lancer); })(); }

    // Toucher, glisser, dessiner
    photo.addEventListener("pointerdown", function (ev) {
      if (!E || !E.source) return;
      var bo = dessus.getBoundingClientRect(), fx = (ev.clientX - bo.left) / bo.width, fy = (ev.clientY - bo.top) / bo.height, x0 = ev.clientX, y0 = ev.clientY, bouge = false;
      try { photo.setPointerCapture(ev.pointerId); } catch (x) { /* relâché */ }
      var mouv = function () {}, apres = function () {};
      if (E.outil === "dessiner") {
        memoriser(); var tr = { t: "trait", pts: [[+fx.toFixed(4), +fy.toFixed(4)]], couleur: E.trait.couleur, ep: E.trait.ep }; E.h.calques.push(tr); peindre();
        mouv = function (e2) { var nx = (e2.clientX - bo.left) / bo.width, ny = (e2.clientY - bo.top) / bo.height, d = tr.pts[tr.pts.length - 1]; if (Math.hypot(nx - d[0], ny - d[1]) > .004 && tr.pts.length < 1500) { tr.pts.push([+nx.toFixed(4), +ny.toFixed(4)]); peindre(); } };
        apres = function () { garder(); basVideo(); };
      } else {
        var touche = (E.boites || []).slice().reverse().filter(function (x) { return fx >= x.b[0] && fx <= x.b[0] + x.b[2] && fy >= x.b[1] && fy <= x.b[1] + x.b[3]; })[0];
        if (!touche) { if (E.sel >= 0) { E.sel = -1; if (["calque", "texte"].indexOf(E.outil) >= 0) E.outil = ""; peindre(); tiroir(); } return; }
        var c = E.h.calques[touche.i], cx0 = c.x == null ? .5 : c.x, cy0 = c.y == null ? .5 : c.y, change = E.sel !== touche.i; E.sel = touche.i;
        if (["texte", "stickers", "interactifs", "calque", ""].indexOf(E.outil) < 0) E.outil = "calque"; peindre(); if (change) tiroir();
        mouv = function (e2) {
          if (!bouge && Math.hypot(e2.clientX - x0, e2.clientY - y0) < 4) return; if (!bouge) { memoriser(); bouge = true; }
          var nx = borne(cx0 + (e2.clientX - x0) / bo.width, .02, .98, .5), ny = borne(cy0 + (e2.clientY - y0) / bo.height, .02, .98, .5); if (Math.abs(nx - .5) < .012) nx = .5;
          c.x = +nx.toFixed(4); c.y = +ny.toFixed(4); photo.classList.toggle("centre", nx === .5); peindre();
        };
        apres = function () { photo.classList.remove("centre"); if (bouge) garder(); };
      }
      var fin = function () { photo.removeEventListener("pointermove", mouv); photo.removeEventListener("pointerup", fin); photo.removeEventListener("pointercancel", fin); apres(); };
      photo.addEventListener("pointermove", mouv); photo.addEventListener("pointerup", fin); photo.addEventListener("pointercancel", fin);
    });
  };
  document.addEventListener("keydown", function (ev) {
    if (!E || document.querySelector("dialog[open]")) return;
    var c = document.activeElement, saisie = c && /^(INPUT|TEXTAREA|SELECT)$/.test(c.tagName) && c.type !== "range", k = ev.key, cmd = ev.metaKey || ev.ctrlKey, fait = true;
    if (saisie) { if (k === "Escape") { c.blur(); E.sel = -1; E.outil = ""; peindre(); tiroir(); ev.preventDefault(); ev.stopPropagation(); } return; }
    if (cmd && (k === "z" || k === "Z")) { if (ev.shiftKey) revenir(E.avenir, E.pile); else revenir(E.pile, E.avenir); }
    else if (cmd || ev.altKey) fait = false;
    else if ((k === "Delete" || k === "Backspace") && E.sel >= 0) retirer();
    else if (k === "Escape") { if (E.sel >= 0 || E.outil) { E.sel = -1; E.outil = ""; peindre(); tiroir(); } else fermer(); }
    else if (k === "ArrowLeft" && E.ms.length > 1 && E.i > 0) { garderMaintenant(); E.i--; charger(); }
    else if (k === "ArrowRight" && E.ms.length > 1 && E.i < E.ms.length - 1) { garderMaintenant(); E.i++; charger(); }
    else fait = false;
    ev.stopPropagation(); if (fait) ev.preventDefault();
  }, true);
  window.addEventListener("hashchange", function () { if (E) fermer(); });

  // ======================================================================
  // Page « À publier » (#publier?id=…) : ouverte par la notification, sur le téléphone de Lili
  // ======================================================================
  function ratioInstagram(p) { var r = St.formatVisuel(p, "instagram").r; if (p.format !== "story" && p.format !== "reel") r = Math.max(.8, Math.min(1.91, r)); return r; }
  function copier(texte, quoi) { return el("button", { type: "button", class: "btn-texte petit", onclick: function () { navigator.clipboard.writeText(texte).then(function () { St.signaler((quoi || "Texte") + " copié"); }, function () { St.signaler("Copie impossible : sélectionnez le texte", true); }); } }, [St.icone("copier"), "Copier"]); }
  function legendeComplete(p) { var tags = (p.hashtags || []).map(function (h) { return "#" + String(h).replace(/^#/, ""); }).join(" "); return [String(p.legende || "").trim(), tags].filter(Boolean).join("\n\n"); }
  V.publier = function (r) {
    var p = St.publication(r.query.id || ""); if (!p) return el("section", { class: "vide-page" }, [el("h1", { class: "titre-page", text: "Publication introuvable" }), el("a", { class: "btn-plein", href: "#", text: "Revenir à l'accueil" })]);
    var e = St.espace(p.espace_id) || {}, ms = St.mediasDe(p.id), inter = St.interactifsDe(p), aMain = inter.filter(function (x) { return !x.api; }), ratio = ratioInstagram(p), fichiers = [];
    var telephone = /iPhone|iPad|Android/i.test(navigator.userAgent);
    var grille = el("div", { class: "pub-a-publier-visuels" }), enregistrer = el("button", { type: "button", class: "btn-plein", disabled: true }, [St.icone("telecharger"), "Préparation des visuels…"]);
    var guide = el("div", { class: "pub-a-publier-guide" });
    var premier = aMain.filter(function (x) { return x.c.genre === "lien" && x.c.url; })[0] || aMain[0] || null;
    var principal = function () { if (!premier) return p.format !== "story" ? legendeComplete(p) : ""; var c = premier.c; return c.genre === "lien" ? c.url || "" : c.question || c.texte || ""; };
    var page = el("div", { class: "vue-a-publier pile", style: { "--c": e.couleur || "#A9553A" } }, [
      St.entete(null, "À publier sur Instagram", (e.nom ? e.nom + " · " : "") + (p.titre || "") + (p.date_prevue ? " · " + St.fmt(p.date_prevue, { weekday: "long", day: "numeric", month: "long" }) + " à " + St.hm(p.date_prevue) : "")),
      el("p", { class: "aide", text: aMain.length ? "Instagram n'accepte pas ces stickers depuis un logiciel : publiez cette " + (p.format === "story" ? "story" : "publication") + " depuis votre téléphone, en quelques gestes." : "Tout est prêt : enregistrez les visuels, copiez la légende, publiez depuis Instagram." }),
      el("section", { class: "bloc etape-publier" }, [el("h2", { text: "1. Ouvrir dans Instagram" }), grille, el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [enregistrer]),
        el("p", { class: "aide", text: telephone ? "Le menu de partage s'ouvre : touchez Instagram, puis « Story » (ou « Publication »). Les textes sont déjà sur l'image" + (premier ? ", et " + (premier.c.genre === "lien" ? "le lien du sticker" : "le texte du sticker") + " est copié : il suffit de le coller." : p.format !== "story" ? ", et la légende est copiée : il suffit de la coller." : ".") : "Ouvrez plutôt cette page sur votre téléphone (lien de la notification) : un seul bouton ouvre Instagram avec le visuel prêt." })]),
      p.format !== "story" && legendeComplete(p) ? el("section", { class: "bloc etape-publier" }, [el("h2", { text: "2. Copier la légende" }), el("pre", { class: "pub-a-publier-legende", text: legendeComplete(p) }), copier(legendeComplete(p), "Légende")]) : null,
      aMain.length ? el("section", { class: "bloc etape-publier" }, [el("h2", { text: (p.format !== "story" ? "3" : "2") + ". Ajouter les stickers dans Instagram" }),
        el("ul", { class: "liste-stickers-main" }, aMain.map(function (x) {
          var c = x.c, d = [], aCopier = c.genre === "lien" ? c.url : c.genre === "quiz" || c.genre === "sondage" ? [c.question].concat(String(c.options || "").split(/\n+/)).filter(Boolean).join("\n") : c.question || c.texte || "";
          if (c.genre === "lien") d.push(c.url || "adresse à compléter", c.texte ? " · texte : " + c.texte : "");
          else if (c.genre === "quiz") d.push("« " + (c.question || "") + " » : " + String(c.options || "").split(/\n+/).filter(Boolean).join(" / ") + " (bonne réponse : " + (String(c.options || "").split(/\n+/).filter(Boolean)[(c.bonne || 1) - 1] || "?") + ")");
          else if (c.genre === "sondage") d.push("« " + (c.question || "") + " » : " + String(c.options || "").split(/\n+/).filter(Boolean).join(" / "));
          else if (c.genre === "compte") d.push((c.question || "") + (c.date ? " · " + new Date(c.date).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : ""));
          else d.push(c.question || c.texte || "");
          return el("li", {}, [el("b", { text: St.nomInteractif(c.genre) + (ms.length > 1 ? " (visuel " + (ms.indexOf(x.m) + 1) + ")" : "") }), el("span", { text: d.join("") }), aCopier ? copier(aCopier, St.nomInteractif(c.genre)) : null]);
        })), el("p", { class: "aide", text: "Où les placer : comme sur l'image ci-dessous (cadres en pointillés)." }), guide]) : null,
      el("section", { class: "bloc etape-publier" }, [el("h2", { text: "Publier" }), el("div", { class: "actions-ligne", style: { "justify-content": "flex-start" } }, [
        telephone ? el("a", { class: "btn-texte", href: p.format === "story" ? "instagram://story-camera" : "instagram://library", text: "Ouvrir Instagram" }) : null,
        p.statut === "publie" ? el("span", { class: "ok-texte", text: "Marquée publiée" }) : el("button", { type: "button", class: "btn-plein", onclick: function () { St.maj("publications", p.id, { statut: "publie" }).then(function () { St.signaler("Bravo : marquée publiée"); St.aller("p/" + p.id); }); } }, [St.icone("valider"), "C'est publié"])])])
    ]);
    // Visuels prêts (textes collés), et l'image guide avec les stickers à poser
    St.polices().then(function () {
      return Promise.all(ms.map(function (m, i) {
        if (m.type === "video") return St.fichierBlob({ media: m }).then(function (b) { return { m: m, blob: b, nom: nomFichier(p, i) + "." + ((m.nom_fichier || "").split(".").pop() || "mp4") }; });
        return Lb.chargerImage(Lb.urlPleine(m)).then(function (img) {
          var t = St.imageHabillee(img, p, m, ratio, 1440);
          if (i === 0 || aMain.some(function (x) { return x.m === m; })) {   // l'image guide : les stickers à poser, en place
            var g = document.createElement("canvas"); g.width = t.width; g.height = t.height; var gx = g.getContext("2d"); gx.drawImage(t, 0, 0);
            St.peindreCalques(gx, g.width, g.height, avecApi(p, St.habillageDe(p.id, m.id).calques.filter(function (c) { return c.t === "interactif" && !parApi(p, c.genre); })), { marque: marqueDe(p), interactifs: true, guides: true });
            if (aMain.some(function (x) { return x.m === m; })) guide.appendChild(el("img", { src: g.toDataURL("image/jpeg", .8), alt: "Où placer les stickers" }));
          }
          return new Promise(function (ok) { t.toBlob(function (b) { ok({ m: m, blob: b, nom: nomFichier(p, i) + ".jpg", apercu: t }); }, "image/jpeg", .92); });
        });
      }));
    }).then(function (liste) {
      fichiers = liste.map(function (x) { return new File([x.blob], x.nom, { type: x.blob.type || "image/jpeg" }); });
      liste.forEach(function (x, i) {
        var u = URL.createObjectURL(x.blob);
        grille.appendChild(el("figure", {}, [x.m.type === "video" ? el("video", { src: u, muted: true, playsinline: true, controls: true }) : el("img", { src: u, alt: "Visuel " + (i + 1) }),
          el("a", { class: "btn-texte petit", href: u, download: x.nom }, [St.icone("telecharger"), "Télécharger"])]));
        if (x.m.type === "video" && St.aColler(p.id, x.m.id) && !St.habillageDe(p.id, x.m.id).grave) grille.appendChild(el("p", { class: "alerte-texte", text: "Les textes de cette vidéo ne sont pas encore gravés : ouvrez l'éditeur et « Graver dans la vidéo »." }));
      });
      enregistrer.disabled = false; enregistrer.textContent = ""; enregistrer.appendChild(St.icone("telecharger"));
      var partage = navigator.canShare && navigator.canShare({ files: fichiers });
      enregistrer.appendChild(document.createTextNode(partage ? "Ouvrir dans Instagram" : "Tout télécharger"));
      enregistrer.onclick = function () {
        // Un seul geste : le texte utile part dans le presse-papiers (lien du sticker, sinon la légende), puis le menu de
        // partage du téléphone s'ouvre avec les visuels prêts : choisir Instagram, puis Story ou Publication.
        var aColler = principal();
        if (aColler && navigator.clipboard) navigator.clipboard.writeText(aColler).then(function () { St.signaler((premier && premier.c.genre === "lien" ? "Lien" : premier ? "Texte du sticker" : "Légende") + " copié : collez-le dans Instagram"); }, function () {});
        if (partage) return navigator.share({ files: fichiers }).catch(function () {});
        fichiers.forEach(function (f) { Lb.telecharger(f, f.name); });
      };
    }).catch(function (x) { enregistrer.textContent = "Visuels illisibles : " + x.message; });
    return page;
  };
})(window.Studio);

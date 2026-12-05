/* Les musiques du Laboratoire (04/12/2026, demande d'Antonin : « des musiques à ajouter, libres de droits si possible »).
   Une petite bibliothèque d'ambiances FABRIQUÉES DANS LE NAVIGATEUR (synthèse WebAudio, OfflineAudioContext) : aucune
   œuvre existante, aucun fichier, donc aucun droit à payer ni auteur à citer, sur aucun réseau. Chaque ambiance est une
   boucle de 8 mesures à un tempo connu : la table de montage peut caler les coupes sur les temps.
   Lili peut aussi importer un fichier audio (MP3, M4A, WAV) dont elle a les droits : rangé dans la médiathèque de la
   cliente, dossier « Musiques », interne ; identifiant « media:<id> ». Tempo d'un fichier importé : estimé (bpmDe).
   St.laboMusique = { liste, nom(id), tampon(id, ctx), cretes(tampon, n), bpmDe(tampon), ecouter(id), taire() }. */
(function (St) {
  "use strict";
  // Accords en demi-tons MIDI. « arp » : rangs dans l'accord, un par demi-temps (croche) ou quart de temps (double), null = silence.
  var MORCEAUX = [
    { id: "lumineux", nom: "Lumineuse", ambiance: "Entraînante et claire, pour une annonce ou une nouveauté", bpm: 110, accords: [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]],
      nappe: .035, arp: [0, 2, 1, 2, 3, 2, 1, 2], pas: 2, timbre: "pince", grosse: [0, 2], clap: [1, 3], charley: 2, basse: [[0, 1.5], [2, 1], [3.5, .5]] },
    { id: "doux", nom: "Douce", ambiance: "Piano calme, pour des coulisses ou un portrait", bpm: 78, accords: [[53, 57, 60, 64], [50, 53, 57, 60], [46, 50, 53, 57], [48, 52, 55, 60]],
      nappe: .03, arp: [0, 1, 2, 3, 2, 1, 2, null], pas: 2, timbre: "piano", basse: [[0, 3.5]] },
    { id: "energique", nom: "Énergique", ambiance: "Rythme soutenu, pour un réel dynamique ou du sport", bpm: 124, accords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
      nappe: .02, arp: [0, null, 2, 1, null, 2, 0, 1], pas: 2, timbre: "scie", grosse: [0, 1, 2, 3], clap: [1, 3], charley: 2, contretemps: true, basse: [[0, .5], [.5, .5], [1, .5], [1.5, .5], [2, .5], [2.5, .5], [3, .5], [3.5, .5]] },
    { id: "lofi", nom: "Lo-fi tranquille", ambiance: "Détendue, pour un moment du quotidien ou un atelier", bpm: 84, accords: [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [45, 48, 52, 55]],
      nappe: 0, arp: [0, null, 3, null, 2, 1, null, 2], pas: 2, timbre: "epiano", grosse: [0, 2.5], clap: [1, 3], charley: 2, balance: .16, sourd: 2600, basse: [[0, 1.5], [2.5, 1]] },
    { id: "elegant", nom: "Élégante", ambiance: "Fine et posée, pour une marque soignée ou une collection", bpm: 96, accords: [[52, 55, 59, 64], [48, 52, 55, 60], [55, 59, 62, 67], [50, 54, 57, 62]],
      nappe: .04, arp: [0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 1, 2, 3], pas: 4, timbre: "pince", grosse: [0], charley: 0, basse: [[0, 3]] },
    { id: "festif", nom: "Festive", ambiance: "Joyeuse, pour un événement, une ouverture, un concours", bpm: 128, accords: [[55, 59, 62, 67], [50, 54, 57, 62], [52, 55, 59, 64], [48, 52, 55, 60]],
      nappe: .02, arp: [3, 2, 3, 1, 3, 2, 0, 2], pas: 2, timbre: "cloche", grosse: [0, 1, 2, 3], clap: [1, 3], charley: 4, contretemps: true, basse: [[0, .75], [1, .75], [2, .75], [3, .5], [3.5, .5]] },
    { id: "minimal", nom: "Minimale", ambiance: "Discrète, pour laisser parler l'image ou une voix", bpm: 100, accords: [[50, 53, 57], [50, 53, 57], [46, 50, 53], [48, 52, 55]],
      nappe: .025, arp: [0, null, null, 2, null, 1, null, null], pas: 2, timbre: "pince", grosse: [0, 2], charley: 2, basse: [[0, .5], [1.5, .5], [2, .5], [3, .5]] },
    { id: "cinema", nom: "Cinéma", ambiance: "Lente et ample, pour une belle image ou une émotion", bpm: 70, accords: [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [48, 55, 60, 64, 67], [40, 47, 52, 55, 59]],
      nappe: .07, arp: [null, null, 3, null, null, null, 4, null], pas: 2, timbre: "cloche", coup: true, basse: [[0, 4]] }
  ];
  var cache = {}, ecoute = { ctx: null, source: null, id: "" };
  // Les vrais morceaux (05/12/2026) : fichiers du domaine public (CC0) rangés dans assets/musiques/, décrits par catalogue.json
  // (titre, auteur, page d'origine, tempo mesuré, « decalage » = seconde du premier temps). Ils passent devant les boucles.
  var VRAIS = [], liste = MORCEAUX.map(function (d) { return { id: d.id, nom: d.nom, ambiance: d.ambiance, bpm: d.bpm, decalage: 0 }; });
  var pret = fetch("assets/musiques/catalogue.json?v=20261207a").then(function (r) { return r.ok ? r.json() : []; }).then(function (c) {
    VRAIS = (Array.isArray(c) ? c : []).filter(function (m) { return m && /^[a-z0-9-]{2,40}$/.test(m.id || ""); });
    VRAIS.slice().reverse().forEach(function (m) { liste.unshift({ id: m.id, nom: m.nom || m.titre, ambiance: m.ambiance || "", bpm: +m.bpm || 0, decalage: +m.decalage || 0, vrai: true, titre: m.titre, auteur: m.auteur, source: m.source }); });
  }).catch(function () { /* hors ligne : il reste les boucles du studio */ });
  function fiche(id) { return liste.filter(function (x) { return x.id === id; })[0] || null; }
  // Tempo estimé des musiques importées, gardé sur l'appareil pour le redonner à l'agent
  function connus() { try { return JSON.parse(localStorage.getItem("studio-labo-bpm") || "{}"); } catch (e) { return {}; } }
  function noterBpm(id, v) { try { var c = connus(); c[id] = v; localStorage.setItem("studio-labo-bpm", JSON.stringify(c)); } catch (e) { /* stockage refusé */ } }
  // « Ma bibliothèque » : les musiques que Lili a déposées (Pixabay, achats…), rangées dans son propre espace, dossier
  // « Musiques » : privées, proposées pour toutes les clientes et à l'agent.
  function espaceBiblio() { var es = St.S.espaces || []; return es.filter(function (e) { return e.slug === "lili-rouzier"; })[0] || es[0] || null; }
  function biblio(espace_id) {
    var eb = espaceBiblio();
    return (St.S.medias || []).filter(function (m) { return !m.corbeille_le && (m.mime || "").indexOf("audio/") === 0 && m.dossier !== "Bruitages" && (m.espace_id === espace_id || (eb && m.espace_id === eb.id)); });
  }
  function bruitsBiblio(espace_id) {
    var eb = espaceBiblio();
    return (St.S.medias || []).filter(function (m) { return !m.corbeille_le && (m.mime || "").indexOf("audio/") === 0 && m.dossier === "Bruitages" && (m.espace_id === espace_id || (eb && m.espace_id === eb.id)); });
  }
  // Import de plusieurs sons : un son court (16 s au plus) est rangé comme bruitage, un son long comme musique
  function dureeFichier(f) { return new Promise(function (ok) { var a = new Audio(), u = URL.createObjectURL(f), fait = false, fin = function (d) { if (fait) return; fait = true; URL.revokeObjectURL(u); ok(d); }; a.preload = "metadata"; a.onloadedmetadata = function () { fin(isFinite(a.duration) ? a.duration : 60); }; a.onerror = function () { fin(60); }; setTimeout(function () { fin(60); }, 5000); a.src = u; }); }
  function importer(fichiers, repli) {
    var fs = [].slice.call(fichiers || []), eb = espaceBiblio(), res = { musiques: 0, bruitages: 0, dernier: null, texte: "" };
    return fs.reduce(function (pr, f) { return pr.then(function () { return dureeFichier(f); }).then(function (d) { var bruit = d <= 16; return St.televerser(f, (eb || {}).id || repli, bruit ? "Bruitages" : "Musiques", { visibilite: "interne" }).then(function (m) { if (bruit) res.bruitages++; else { res.musiques++; res.dernier = m; } }); }); }, Promise.resolve())
      .then(function () { res.texte = [res.musiques ? res.musiques + (res.musiques > 1 ? " musiques" : " musique") : "", res.bruitages ? res.bruitages + (res.bruitages > 1 ? " bruitages" : " bruitage") : ""].filter(Boolean).join(" et ") + " dans votre bibliothèque"; return res; });
  }
  // Les bruitages du studio : fabriqués sur place eux aussi (souffles de transition, impacts, petits sons d'habillage)
  var BRUITS = [["bruit:souffle", "Souffle (transition rapide)"], ["bruit:souffle-long", "Souffle long"], ["bruit:impact", "Impact grave"], ["bruit:montee", "Montée avant la coupe"],
    ["bruit:pop", "Pop"], ["bruit:clic", "Déclic d'appareil photo"], ["bruit:cloche", "Clochette"], ["bruit:scintille", "Scintillement"]];
  function fabriquerBruit(id) {
    var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return Promise.reject(new Error("Ce navigateur ne sait pas fabriquer ce son."));
    var genre = id.slice(6), duree = ({ souffle: .55, "souffle-long": 1.1, impact: 1.3, montee: 1.5, pop: .22, clic: .25, cloche: 1.4, scintille: .9 })[genre]; if (!duree) return Promise.reject(new Error("Bruitage inconnu"));
    var sr = 44100, c = new OC(2, Math.ceil(duree * sr), sr), blanc = c.createBuffer(1, sr * 2, sr), d = blanc.getChannelData(0), g0 = 11;
    for (var i = 0; i < d.length; i++) { g0 = (g0 * 16807) % 2147483647; d[i] = g0 / 1073741823.5 - 1; }
    function souffle(t, dur, f0, f1, f2, vol, q) {
      var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : null; s.buffer = blanc; s.loop = true;
      f.type = "bandpass"; f.Q.value = q || 1.2; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * .55); f.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .55); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      s.connect(f); f.connect(g); if (pan) { pan.pan.setValueAtTime(-.7, t); pan.pan.linearRampToValueAtTime(.7, t + dur); g.connect(pan); pan.connect(c.destination); } else g.connect(c.destination);
      s.start(t); s.stop(t + dur + .02);
    }
    function note(type, f0, f1, t, dur, vol) { var o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * .8); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0002, t + dur); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + .02); }
    function claque(t, dur, f, vol) { var s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = blanc; fl.type = "highpass"; fl.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0002, t + dur); s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(t, t * 3.1 % 1); s.stop(t + dur + .02); }
    if (genre === "souffle") souffle(0, duree, 300, 3800, 700, .8);
    else if (genre === "souffle-long") { souffle(0, duree, 180, 2600, 400, .7, .9); souffle(.1, duree - .15, 900, 6000, 1500, .25, 2); }
    else if (genre === "impact") { note("sine", 130, 34, 0, 1.2, .95); note("triangle", 70, 40, 0, .5, .4); claque(0, .18, 900, .5); souffle(0, .5, 1200, 300, 120, .3, .7); }
    else if (genre === "montee") { souffle(0, duree, 250, 5200, 9000, .0001, 1.5); var s2 = c.createBufferSource(), f2 = c.createBiquadFilter(), g2 = c.createGain(); s2.buffer = blanc; f2.type = "bandpass"; f2.Q.value = 1.6; f2.frequency.setValueAtTime(250, 0); f2.frequency.exponentialRampToValueAtTime(7000, duree - .06); g2.gain.setValueAtTime(.0001, 0); g2.gain.exponentialRampToValueAtTime(.75, duree - .06); g2.gain.linearRampToValueAtTime(.0001, duree); s2.connect(f2); f2.connect(g2); g2.connect(c.destination); s2.start(0); note("sine", 220, 880, 0, duree - .05, .12); }
    else if (genre === "pop") note("sine", 380, 900, 0, .16, .7);
    else if (genre === "clic") { claque(0, .03, 2500, .7); claque(.07, .05, 1800, .55); note("square", 1200, 600, .07, .03, .1); }
    else if (genre === "cloche") { note("sine", 1318, 1318, 0, 1.3, .4); note("sine", 2637, 2637, 0, .8, .16); note("sine", 3951, 3951, 0, .5, .07); }
    else { [1568, 1976, 2349, 3136, 2637, 3520].forEach(function (f, k) { note("sine", f, f, k * .07, .5, .2); }); }
    return c.startRendering();
  }
  // Seconde où le son est le plus fort : c'est elle que le montage pose sur la coupe
  function sommet(b) {
    if (b._sommet != null) return b._sommet;
    var d = b.getChannelData(0), pas = Math.floor(b.sampleRate / 50), mx = 0, ou = 0;
    for (var i = 0; i + pas < d.length; i += pas) { var e = 0; for (var k = i; k < i + pas; k += 4) e += d[k] * d[k]; if (e > mx * 1.05) { mx = e; ou = i; } }
    return (b._sommet = ou / b.sampleRate);
  }
  function freq(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  // Une boucle de 8 mesures rendue hors ligne (moins d'une seconde de calcul)
  function fabriquer(def) {
    var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return Promise.reject(new Error("Ce navigateur ne sait pas fabriquer la musique."));
    var temps = 60 / def.bpm, mesures = 8, duree = mesures * 4 * temps, sr = 44100, c = new OC(2, Math.ceil(duree * sr), sr);
    var sortie = c.createGain(); sortie.gain.value = .85;
    var comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.5;
    var voile = c.createBiquadFilter(); voile.type = "lowpass"; voile.frequency.value = def.sourd || 15000;
    sortie.connect(voile); voile.connect(comp); comp.connect(c.destination);
    var souffle = c.createBuffer(1, sr, sr), ds = souffle.getChannelData(0), graine = 7; for (var i = 0; i < sr; i++) { graine = (graine * 16807) % 2147483647; ds[i] = graine / 1073741823.5 - 1; }
    function voix(type, f, t, d, vol, o) {
      o = o || {}; if (t >= duree) return;
      var osc = c.createOscillator(), g = c.createGain(), fin = Math.min(duree, t + d);
      osc.type = type; osc.frequency.value = f; if (o.desaccord) osc.detune.value = o.desaccord;
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.attaque || .006));
      if (o.tenue) { g.gain.setValueAtTime(vol, Math.max(t + (o.attaque || .006), fin - (o.relache || .1))); g.gain.linearRampToValueAtTime(.0001, fin); } else g.gain.exponentialRampToValueAtTime(.0002, fin);
      var dernier = g;
      if (o.coupe) { var fl = c.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = o.coupe; fl.Q.value = o.q || .7; g.connect(fl); dernier = fl; }
      if (o.cote && c.createStereoPanner) { var pan = c.createStereoPanner(); pan.pan.value = o.cote; dernier.connect(pan); dernier = pan; }
      osc.connect(g); dernier.connect(sortie); osc.start(t); osc.stop(fin + .02);
    }
    function grain(t, d, vol, type, f) {
      if (t >= duree) return;
      var s = c.createBufferSource(), g = c.createGain(), fl = c.createBiquadFilter(); s.buffer = souffle; s.loop = true; fl.type = type; fl.frequency.value = f;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0002, Math.min(duree, t + d));
      s.connect(fl); fl.connect(g); g.connect(sortie); s.start(t, (t * 7.3) % .9); s.stop(Math.min(duree, t + d + .02));
    }
    function grosse(t, vol) {
      if (t >= duree) return;
      var osc = c.createOscillator(), g = c.createGain(); osc.type = "sine";
      osc.frequency.setValueAtTime(150, t); osc.frequency.exponentialRampToValueAtTime(46, t + .11);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0003, t + .3);
      osc.connect(g); g.connect(sortie); osc.start(t); osc.stop(t + .32);
    }
    function touche(n, t, d, vol, cote) {
      var f = freq(n);
      if (def.timbre === "piano") { voix("triangle", f, t, d * 2.2, vol, { cote: cote }); voix("sine", f * 2, t, d * 1.2, vol * .28, { cote: cote }); }
      else if (def.timbre === "epiano") { voix("sine", f, t, d * 2, vol * 1.1, { cote: cote }); voix("triangle", f * 2, t, d * .6, vol * .18, { cote: cote }); }
      else if (def.timbre === "scie") voix("sawtooth", f, t, d * .9, vol * .5, { coupe: 2400, q: 2, cote: cote });
      else if (def.timbre === "cloche") { voix("sine", f * 2, t, d * 3, vol * .7, { cote: cote }); voix("sine", f * 4.01, t, d * 1.2, vol * .16, { cote: cote }); }
      else { voix("triangle", f, t, d * 1.3, vol, { cote: cote }); voix("square", f, t, d * .5, vol * .12, { coupe: 1800, cote: cote }); }
    }
    for (var m = 0; m < mesures; m++) {
      var t0 = m * 4 * temps, accord = def.accords[m % def.accords.length], fond = accord[0], second = m >= 4;
      if (def.nappe) accord.forEach(function (n, k) { voix("sawtooth", freq(n), t0, 4 * temps, def.nappe, { attaque: .5, tenue: true, relache: .6, coupe: 900 + k * 120, desaccord: k % 2 ? 7 : -7, cote: k % 2 ? .35 : -.35 }); });
      (def.basse || []).forEach(function (b) { voix("triangle", freq(fond - 12), t0 + b[0] * temps, b[1] * temps, .2, { attaque: .01, tenue: b[1] > 1, relache: .12 }); voix("sine", freq(fond - 24), t0 + b[0] * temps, b[1] * temps, .16, { attaque: .01, tenue: b[1] > 1, relache: .12 }); });
      var pasParMesure = 4 * def.pas, long = temps / def.pas;
      for (var s = 0; s < pasParMesure; s++) {
        var rang = def.arp[s % def.arp.length]; if (rang == null) continue;
        var decale = def.balance && s % 2 ? def.balance * long : 0, n = accord[rang % accord.length] + 12 + (second && s % 8 === 6 ? 12 : 0);
        touche(n, t0 + s * long + decale, long, s % def.pas === 0 ? .11 : .08, s % 2 ? .25 : -.25);
      }
      (def.grosse || []).forEach(function (b) { grosse(t0 + b * temps, .7); });
      (def.clap || []).forEach(function (b) { grain(t0 + b * temps, .16, .22, "bandpass", 1700); grain(t0 + b * temps + .012, .1, .14, "highpass", 3000); });
      if (def.charley) for (var h = 0; h < 4 * def.charley; h++) {
        var th = t0 + h * temps / def.charley + (def.balance && h % 2 ? def.balance * temps / def.charley : 0), fort = def.contretemps ? h % def.charley === def.charley / 2 : h % def.charley === 0;
        grain(th, fort ? .07 : .035, fort ? .1 : .05, "highpass", 7500);
      }
      if (def.coup && m % 2 === 0) { grosse(t0, .5); grain(t0, 1.6, .05, "lowpass", 500); }
      if (second && m === mesures - 1 && def.clap) for (var r = 0; r < 4; r++) grain(t0 + (3 + r / 4) * temps, .07, .1 + r * .03, "bandpass", 1900);
    }
    return c.startRendering().then(function (b) {
      // Deux millièmes de fondu aux bords : la boucle se referme sans claquement
      for (var ch = 0; ch < b.numberOfChannels; ch++) { var d = b.getChannelData(ch), nf = 96; for (var k = 0; k < nf; k++) { d[k] *= k / nf; d[d.length - 1 - k] *= k / nf; } }
      return b;
    });
  }
  function decoder(ctx, donnees) { return new Promise(function (ok, ko) { var p = ctx.decodeAudioData(donnees, ok, function () { ko(new Error("Fichier audio illisible")); }); if (p && p.catch) p.catch(function () {}); }); }
  function tampon(id, ctx) {
    if (cache[id]) return cache[id];
    var p;
    if (/^media:/.test(id)) {
      var m = St.media(id.slice(6)); if (!m) return Promise.reject(new Error("Musique introuvable"));
      p = St.fichierBlob({ media: m }).then(function (b) { return b.arrayBuffer(); }).then(function (a) { return decoder(ctx || contexte(), a); });
    } else if (id.indexOf("bruit:") === 0) p = fabriquerBruit(id);
    else {
      var def = MORCEAUX.filter(function (x) { return x.id === id; })[0];
      if (def) p = fabriquer(def);
      else p = pret.then(function () {
        if (!VRAIS.some(function (x) { return x.id === id; })) throw new Error("Musique inconnue");
        return fetch("assets/musiques/" + id + ".mp3").then(function (r) { if (!r.ok) throw new Error("Musique introuvable"); return r.arrayBuffer(); }).then(function (a) { return decoder(ctx || contexte(), a); });
      });
    }
    cache[id] = p; p.catch(function () { delete cache[id]; });
    return p;
  }
  function contexte() { if (!ecoute.ctx) { var AC = window.AudioContext || window.webkitAudioContext; ecoute.ctx = new AC(); } if (ecoute.ctx.state === "suspended") ecoute.ctx.resume(); return ecoute.ctx; }
  function taire() { if (ecoute.source) { try { ecoute.source.stop(); } catch (e) { /* déjà arrêtée */ } ecoute.source = null; } ecoute.id = ""; }
  function ecouter(id, fin) {
    var deja = ecoute.id === id; taire(); if (deja) return Promise.resolve(false);
    var c = contexte(); ecoute.id = id;
    return tampon(id, c).then(function (b) {
      if (ecoute.id !== id) return false;
      var s = c.createBufferSource(), g = c.createGain(); g.gain.value = .8; s.buffer = b; s.connect(g); g.connect(c.destination);
      s.onended = function () { if (ecoute.source === s) { ecoute.source = null; ecoute.id = ""; if (fin) fin(); } };
      s.start(0, 0, Math.min(b.duration, 20)); ecoute.source = s; return true;
    }, function (e) { ecoute.id = ""; throw e; });
  }
  // Les crêtes du son, pour dessiner la forme d'onde d'une piste
  function cretes(b, n) {
    var d = b.getChannelData(0), pas = Math.max(1, Math.floor(d.length / n)), r = [], mx = 0;
    for (var i = 0; i < n; i++) { var v = 0, deb = i * pas, saut = Math.max(1, Math.floor(pas / 40)); for (var k = deb; k < deb + pas && k < d.length; k += saut) { var a = Math.abs(d[k]); if (a > v) v = a; } r.push(v); if (v > mx) mx = v; }
    return r.map(function (v) { return mx ? v / mx : 0; });
  }
  // Tempo estimé d'un fichier importé : énergie par tranches de 10 ms, puis l'écart qui se répète le mieux (70 à 170 par minute)
  function bpmDe(b) {
    try {
      var d = b.getChannelData(0), sr = b.sampleRate, tr = Math.floor(sr / 100), n = Math.min(Math.floor(d.length / tr), 4500), e = [], i, k;
      if (n < 600) return 0;
      for (i = 0; i < n; i++) { var s = 0; for (k = i * tr; k < (i + 1) * tr; k += 4) s += d[k] * d[k]; e.push(s); }
      var on = [0]; for (i = 1; i < n; i++) on.push(Math.max(0, e[i] - e[i - 1]));
      var meilleur = 0, score = 0;
      for (var bpm = 70; bpm <= 170; bpm++) { var ecart = 6000 / bpm, sc = 0; for (i = 0; i + ecart * 2 < n; i++) sc += on[i] * (on[Math.round(i + ecart)] + .5 * on[Math.round(i + ecart * 2)]); if (sc > score) { score = sc; meilleur = bpm; } }
      return meilleur;
    } catch (x) { return 0; }
  }
  function nom(id) {
    if (/^media:/.test(id || "")) { var m = St.media(id.slice(6)); return m ? (m.nom_fichier || "Musique importée").replace(/\.[a-z0-9]+$/i, "") : "Musique importée"; }
    var br = BRUITS.filter(function (x) { return x[0] === id; })[0]; if (br) return br[1];
    var d = fiche(id); return d ? d.nom : "";
  }
  St.laboMusique = { liste: liste, pret: pret, fiche: fiche, nom: nom, tampon: tampon, cretes: cretes, bpmDe: bpmDe, ecouter: ecouter, taire: taire, noterBpm: noterBpm, biblio: biblio, espaceBiblio: espaceBiblio, importer: importer, bruitsBiblio: bruitsBiblio, sommet: sommet,
    bruits: BRUITS.map(function (x) { return { id: x[0], nom: x[1] }; }),
    bpm: function (id) { var d = fiche(id); return d ? d.bpm : (connus()[id] || 0); }, decalage: function (id) { var d = fiche(id); return d ? d.decalage || 0 : 0; }, enEcoute: function () { return ecoute.id; } };
})(window.Studio);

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
    } else {
      var def = MORCEAUX.filter(function (x) { return x.id === id; })[0]; if (!def) return Promise.reject(new Error("Musique inconnue"));
      p = fabriquer(def);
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
    var d = MORCEAUX.filter(function (x) { return x.id === id; })[0]; return d ? d.nom : "";
  }
  St.laboMusique = { liste: MORCEAUX.map(function (d) { return { id: d.id, nom: d.nom, ambiance: d.ambiance, bpm: d.bpm }; }), nom: nom, tampon: tampon, cretes: cretes, bpmDe: bpmDe, ecouter: ecouter, taire: taire,
    bpm: function (id) { var d = MORCEAUX.filter(function (x) { return x.id === id; })[0]; return d ? d.bpm : 0; }, enEcoute: function () { return ecoute.id; } };
})(window.Studio);

/* Aperçu des fichiers (09/12/2026) : voir un document sans le télécharger, dans le studio, sans bibliothèque ni site
   tiers. PDF par le lecteur du navigateur ; Word (docx), Excel (xlsx), PowerPoint (pptx), OpenDocument, CSV et texte
   lus ici même (ces fichiers sont des archives zip : DecompressionStream du navigateur) ; Pages, Numbers et Keynote par
   l'image d'aperçu qu'ils contiennent ; photos, vidéos et sons comme d'habitude. Rien n'est envoyé nulle part.
   St.apercuFichier(m, {liste}) : fenêtre en grand (flèches pour passer d'un fichier à l'autre) ;
   St.apercuZone(m) : la même zone, posée dans une autre fenêtre (fiche d'un média) ;
   St.vignetteDocument(m, o) : carte d'un document, remplie d'un extrait quand elle devient visible. */
(function (St) {
  "use strict";
  var el = St.el, S = St.S;

  var FAMILLES = {
    pdf: ["pdf"],
    word: ["docx", "docm", "dotx", "doc", "odt", "rtf", "pages"],
    excel: ["xlsx", "xlsm", "xltx", "xls", "ods", "csv", "tsv", "numbers"],
    ppt: ["pptx", "ppsx", "ppt", "odp", "key"],
    texte: ["txt", "md", "json", "xml", "log", "vcf", "ics", "srt", "vtt"],
    image: ["jpg", "jpeg", "png", "webp", "gif", "avif", "svg", "heic", "bmp"],
    video: ["mp4", "mov", "m4v", "webm"],
    son: ["mp3", "wav", "m4a", "aac", "ogg", "flac"]
  };
  var MIMES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml",
    tif: "image/tiff", tiff: "image/tiff", emf: "image/emf", wmf: "image/wmf", avif: "image/avif", heic: "image/heic",
    mp4: "video/mp4", mov: "video/quicktime", m4v: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4",
    aac: "audio/aac", ogg: "audio/ogg", flac: "audio/flac", pdf: "application/pdf" };
  var ANCIENS = { doc: "Word", xls: "Excel", ppt: "PowerPoint", rtf: "Word" };

  function ext(m) { return String((m && (m.nom_fichier || m.chemin)) || "").split(".").pop().toLowerCase().slice(0, 5); }
  function famille(m) {
    var x = ext(m);
    for (var k in FAMILLES) if (FAMILLES[k].indexOf(x) >= 0) return k;
    var mime = (m && m.mime) || "";
    return mime.indexOf("image/") === 0 ? "image" : mime.indexOf("video/") === 0 ? "video" : mime.indexOf("audio/") === 0 ? "son" : mime.indexOf("text/") === 0 ? "texte" : "autre";
  }
  St.familleFichier = famille;
  function nom(m) { return St.nomMedia ? St.nomMedia(m) : (m.nom_fichier || "Document"); }
  function charger(m) { return St.fichierBlob({ media: m }); }

  // ======================================================================
  // Lecture d'une archive zip (docx, xlsx, pptx, odt, pages…) : répertoire central, puis « deflate » du navigateur
  // ======================================================================
  function lireZip(buf) {
    var u = new Uint8Array(buf), dv = new DataView(buf), i = u.length - 22, fin = Math.max(0, u.length - 65557);
    while (i >= fin && dv.getUint32(i, true) !== 0x06054b50) i--;
    if (i < fin) throw new Error("archive illisible");
    var n = dv.getUint16(i + 10, true), p = dv.getUint32(i + 16, true), ent = {}, td = new TextDecoder();
    for (var k = 0; k < n && p + 46 <= u.length; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      var nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      ent[td.decode(u.subarray(p + 46, p + 46 + nl))] = { meth: dv.getUint16(p + 10, true), taille: dv.getUint32(p + 20, true), off: dv.getUint32(p + 42, true) };
      p += 46 + nl + xl + cl;
    }
    var noms = Object.keys(ent);
    var z = {
      noms: noms,
      trouver: function (n) { if (ent[n]) return n; var b = n.toLowerCase(); return noms.filter(function (x) { return x.toLowerCase() === b; })[0] || null; },
      lire: function (n) {
        n = z.trouver(n); var e = n && ent[n]; if (!e) return Promise.resolve(null);
        var d = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true), brut = u.subarray(d, d + e.taille);
        if (e.meth === 0) return Promise.resolve(brut);
        if (e.meth !== 8 || typeof DecompressionStream === "undefined") return Promise.reject(new Error("navigateur trop ancien pour cet aperçu"));
        return new Response(new Blob([brut]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
      },
      texte: function (n) { return z.lire(n).then(function (b) { return b ? new TextDecoder().decode(b) : null; }); },
      xml: function (n) { return z.texte(n).then(function (t) { return t ? new DOMParser().parseFromString(t, "application/xml") : null; }); },
      image: function (n, urls) {
        return z.lire(n).then(function (b) {
          if (!b) return null;
          var u2 = URL.createObjectURL(new Blob([b], { type: MIMES[n.split(".").pop().toLowerCase()] || "image/png" })); urls.push(u2); return u2;
        });
      }
    };
    return z;
  }

  // Petits outils XML : on ne regarde que le nom local des balises (w:p, a:t, table:table-cell…)
  function enfants(n, nomLocal) { var r = []; if (!n) return r; for (var c = n.firstElementChild; c; c = c.nextElementSibling) if (!nomLocal || c.localName === nomLocal) r.push(c); return r; }
  function enfant(n, nomLocal) { return enfants(n, nomLocal)[0] || null; }
  function tous(n, nomLocal) { return n ? Array.prototype.slice.call(n.getElementsByTagNameNS("*", nomLocal)) : []; }
  function attr(n, nomLocal) {
    if (!n || !n.attributes) return null;
    for (var i = 0; i < n.attributes.length; i++) if (n.attributes[i].localName === nomLocal) return n.attributes[i].value;
    return null;
  }
  function relations(doc, dossier) {
    var r = {};
    tous(doc, "Relationship").forEach(function (x) {
      var t = attr(x, "Target") || "", mode = attr(x, "TargetMode");
      if (mode === "External") return;
      r[attr(x, "Id")] = t.charAt(0) === "/" ? t.slice(1) : normaliser(dossier + t);
    });
    return r;
  }
  function normaliser(chemin) {
    var r = [];
    chemin.split("/").forEach(function (s) { if (s === "..") r.pop(); else if (s && s !== ".") r.push(s); });
    return r.join("/");
  }

  // ======================================================================
  // Word (docx) : titres, paragraphes, gras / italique / souligné, listes, tableaux, images
  // ======================================================================
  function lireDocx(z, urls) {
    return Promise.all([z.xml("word/document.xml"), z.xml("word/_rels/document.xml.rels")]).then(function (r) {
      var doc = r[0]; if (!doc) throw new Error("document Word illisible");
      var rels = relations(r[1], "word/"), corps = enfant(doc.documentElement, "body"), images = [];
      var page = el("div", { class: "apf-page apf-word" });
      function runs(n, cible) {
        enfants(n).forEach(function (c) {
          var l = c.localName;
          if (l === "r") return cible.appendChild(run(c));
          if (l === "del" || l === "pPr" || l === "rPr") return;
          if (["hyperlink", "ins", "smartTag", "sdt", "sdtContent", "fldSimple", "customXml", "moveTo"].indexOf(l) >= 0) runs(c, cible);
        });
      }
      function vrai(x) { if (!x) return false; var v = attr(x, "val"); return v === null || ["0", "false", "none"].indexOf(v) < 0; }
      function run(r) {
        var pr = enfant(r, "rPr"), s = el("span");
        if (pr) {
          if (vrai(enfant(pr, "b"))) s.style.fontWeight = "650";
          if (vrai(enfant(pr, "i"))) s.style.fontStyle = "italic";
          if (vrai(enfant(pr, "u"))) s.style.textDecoration = "underline";
          if (vrai(enfant(pr, "strike"))) s.style.textDecoration = "line-through";
          var va = attr(enfant(pr, "vertAlign"), "val"); if (va === "superscript" || va === "subscript") s.style.verticalAlign = va === "superscript" ? "super" : "sub";
        }
        enfants(r).forEach(function (c) {
          var l = c.localName;
          if (l === "t") s.appendChild(document.createTextNode(c.textContent));
          else if (l === "tab") s.appendChild(document.createTextNode(" "));
          else if (l === "br" || l === "cr") s.appendChild(el("br"));
          else if (l === "noBreakHyphen") s.appendChild(document.createTextNode("-"));
          else if (l === "drawing" || l === "pict" || l === "object") {
            tous(c, "blip").concat(tous(c, "imagedata")).forEach(function (b) {
              var cible = rels[attr(b, "embed") || attr(b, "id")]; if (!cible) return;
              var img = el("img", { class: "apf-img", alt: "" }); s.appendChild(img); images.push([img, cible]);
            });
          }
        });
        return s;
      }
      function paragraphe(p) {
        var pr = enfant(p, "pPr"), style = attr(enfant(pr, "pStyle"), "val") || "", num = enfant(pr, "numPr");
        var t = /^(title|titre)$/i.test(style) ? "h1" : /^(subtitle|sous-?titre)$/i.test(style) ? "p" : null;
        var m = style.match(/^(?:heading|titre|berschrift|titolo)\s*([1-6])$/i); if (m) t = "h" + Math.min(6, +m[1] + 1);
        var n = el(t || "p", { class: [num ? "apf-puce" : "", /^(subtitle|sous-?titre)$/i.test(style) ? "apf-sous" : "", /quote|citation/i.test(style) ? "apf-citation" : ""].filter(Boolean).join(" ") || null });
        if (num) n.style.marginLeft = (1.2 + 1.2 * (+attr(enfant(num, "ilvl"), "val") || 0)) + "em";
        var j = attr(enfant(pr, "jc"), "val"); if (j === "center" || j === "right") n.style.textAlign = j; else if (j === "both") n.style.textAlign = "justify";
        runs(p, n);
        if (!n.textContent.trim() && !n.querySelector("img")) n.classList.add("apf-vide");
        return n;
      }
      function tableau(tb) {
        var t = el("table", { class: "apf-table" });
        enfants(tb, "tr").forEach(function (tr) {
          var ligne = el("tr");
          enfants(tr, "tc").forEach(function (tc) {
            var span = +attr(enfant(enfant(tc, "tcPr"), "gridSpan"), "val") || 1, td = el("td", span > 1 ? { colspan: String(span) } : {});
            bloc(tc, td); ligne.appendChild(td);
          });
          t.appendChild(ligne);
        });
        return el("div", { class: "apf-table-cadre" }, [t]);
      }
      function bloc(n, cible) {
        enfants(n).forEach(function (c) {
          if (c.localName === "p") cible.appendChild(paragraphe(c));
          else if (c.localName === "tbl") cible.appendChild(tableau(c));
          else if (c.localName === "sdt") bloc(enfant(c, "sdtContent"), cible);
          else if (c.localName === "customXml") bloc(c, cible);
        });
      }
      bloc(corps, page);
      return Promise.all(images.map(function (x) { return z.image(x[1], urls).then(function (u) { if (u) x[0].src = u; else x[0].remove(); }, function () { x[0].remove(); }); })).then(function () { return page; });
    });
  }
  function texteDocx(z) {
    return z.xml("word/document.xml").then(function (doc) {
      return tous(doc, "p").slice(0, 40).map(function (p) { return tous(p, "t").map(function (t) { return t.textContent; }).join(""); }).filter(function (x) { return x.trim(); });
    });
  }

  // ======================================================================
  // Excel (xlsx) : chaque feuille en tableau, avec ses lettres de colonnes, dates et nombres à la française
  // ======================================================================
  var MAX_LIGNES = 1000, MAX_COLONNES = 60;
  function colonne(ref) { var c = 0, m = String(ref).match(/^[A-Z]+/); if (!m) return -1; for (var i = 0; i < m[0].length; i++) c = c * 26 + m[0].charCodeAt(i) - 64; return c - 1; }
  function lettres(i) { var s = ""; i++; while (i > 0) { var r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; }
  function nombreFr(v, d) { return v.toLocaleString("fr-FR", { maximumFractionDigits: d === undefined ? 6 : d }); }
  function lireClasseur(z) {
    return Promise.all([z.xml("xl/workbook.xml"), z.xml("xl/_rels/workbook.xml.rels"), z.xml("xl/sharedStrings.xml"), z.xml("xl/styles.xml")]).then(function (r) {
      if (!r[0]) throw new Error("classeur Excel illisible");
      var rels = relations(r[1], "xl/"), partages = tous(r[2], "si").map(function (si) { return tous(si, "t").map(function (t) { return t.textContent; }).join(""); });
      var formats = {}; tous(r[3], "numFmt").forEach(function (f) { formats[attr(f, "numFmtId")] = attr(f, "formatCode") || ""; });
      var xfs = enfants(enfant(r[3] && r[3].documentElement, "cellXfs"), "xf").map(function (x) { return attr(x, "numFmtId"); });
      var date1904 = attr(enfant(r[0].documentElement, "workbookPr"), "date1904") === "1";
      function formater(v, s) {
        var n = parseFloat(v); if (isNaN(n)) return v;
        var id = xfs[+s || 0], code = formats[id] || "";
        var estDate = id && ((+id >= 14 && +id <= 22) || (+id >= 45 && +id <= 47) || /[dy]|m{3,}/i.test(code.replace(/"[^"]*"|\[[^\]]*\]/g, "")));
        if (estDate) {
          var d = new Date(Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : 30) + Math.round(n * 86400000));
          var heure = n % 1 !== 0, jour = n >= 1;
          return [jour ? d.toLocaleDateString("fr-FR", { timeZone: "UTC" }) : null, heure ? d.toLocaleTimeString("fr-FR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }) : null].filter(Boolean).join(" ");
        }
        if (id === "9" || id === "10" || /%/.test(code)) return nombreFr(n * 100, 2) + " %";
        if (/€/.test(code)) return nombreFr(n, 2) + " €";
        if (id === "2" || id === "4" || /0[.,]00/.test(code)) return n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return nombreFr(n);
      }
      var feuilles = tous(r[0], "sheet").map(function (f) { return { nom: attr(f, "name") || "Feuille", chemin: rels[attr(f, "id")] }; }).filter(function (f) { return f.chemin; });
      return {
        feuilles: feuilles,
        lire: function (f, maxL) {
          return z.xml(f.chemin).then(function (doc) {
            var lignes = [], tronque = false;
            tous(doc, "row").some(function (row, k) {
              var ri = (+attr(row, "r") || k + 1) - 1;
              if (ri >= (maxL || MAX_LIGNES)) { tronque = true; return true; }
              var cells = lignes[ri] = [];
              enfants(row, "c").forEach(function (c, j) {
                var ci = attr(c, "r") ? colonne(attr(c, "r")) : j; if (ci < 0 || ci >= MAX_COLONNES) { if (ci >= MAX_COLONNES) tronque = true; return; }
                var t = attr(c, "t"), v = enfant(c, "v"), val = v ? v.textContent : "";
                if (t === "s") val = partages[+val] || "";
                else if (t === "inlineStr") val = tous(c, "t").map(function (x) { return x.textContent; }).join("");
                else if (t === "b") val = val === "1" ? "VRAI" : "FAUX";
                else if (t !== "str" && t !== "e" && val !== "") val = formater(val, attr(c, "s"));
                cells[ci] = val;
              });
            });
            return { lignes: lignes, tronque: tronque };
          });
        }
      };
    });
  }
  function grille(lignes, o) {
    o = o || {};
    var nbC = 0; lignes.forEach(function (l) { if (l) nbC = Math.max(nbC, l.length); });
    while (nbC > 1 && !lignes.some(function (l) { return l && l[nbC - 1] !== undefined && l[nbC - 1] !== ""; })) nbC--;
    var n = lignes.length; while (n > 0 && !(lignes[n - 1] || []).some(function (x) { return x !== undefined && x !== ""; })) n--;
    var t = el("table", { class: "apf-grille" });
    if (o.entetes !== false) t.appendChild(el("tr", {}, [el("th", { class: "apf-coin" })].concat(Array.from({ length: nbC }, function (_, i) { return el("th", { text: lettres(i) }); }))));
    for (var i = 0; i < n; i++) {
      var l = lignes[i] || [], tr = el("tr", {}, o.entetes !== false ? [el("th", { text: String(i + 1) })] : []);
      for (var j = 0; j < nbC; j++) { var v = l[j] === undefined ? "" : String(l[j]); tr.appendChild(el("td", { text: v, class: /^-?[\d\s .,]+( %| €)?$/.test(v) && v.trim() ? "nb" : null })); }
      t.appendChild(tr);
    }
    return t;
  }
  function vueClasseur(c) {
    var zone = el("div", { class: "apf-classeur" }), feuille = el("div", { class: "apf-feuille" }), onglets = el("nav", { class: "apf-onglets", "aria-label": "Feuilles" });
    function montrer(i) {
      Array.prototype.forEach.call(onglets.children, function (b, k) { b.classList.toggle("actif", k === i); });
      feuille.textContent = ""; feuille.appendChild(el("p", { class: "aide", text: "Lecture de la feuille…" }));
      c.lire(c.feuilles[i]).then(function (r) {
        feuille.textContent = "";
        feuille.appendChild(r.lignes.length ? grille(r.lignes) : el("p", { class: "aide", text: "Feuille vide." }));
        if (r.tronque) feuille.appendChild(el("p", { class: "aide", text: "Aperçu limité aux " + MAX_LIGNES + " premières lignes et " + MAX_COLONNES + " premières colonnes : téléchargez le fichier pour tout voir." }));
      }).catch(function (e) { feuille.textContent = ""; feuille.appendChild(el("p", { class: "aide", text: "Feuille illisible : " + e.message })); });
    }
    c.feuilles.forEach(function (f, i) { onglets.appendChild(el("button", { type: "button", text: f.nom, onclick: function () { montrer(i); } })); });
    zone.appendChild(feuille); if (c.feuilles.length > 1) zone.appendChild(onglets);
    if (c.feuilles.length) montrer(0); else feuille.appendChild(el("p", { class: "aide", text: "Aucune feuille." }));
    return zone;
  }

  // ======================================================================
  // PowerPoint (pptx) : une carte par diapositive, avec son texte et sa première image
  // ======================================================================
  function lireDiapos(z, urls, max) {
    var diapos = z.noms.filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/i.test(n); })
      .sort(function (a, b) { return +a.match(/(\d+)\.xml$/)[1] - +b.match(/(\d+)\.xml$/)[1]; }).slice(0, max || 200);
    return Promise.all(diapos.map(function (d) {
      var rel = d.replace(/slides\/(slide\d+\.xml)$/i, "slides/_rels/$1.rels");
      return Promise.all([z.xml(d), z.xml(rel)]).then(function (r) {
        var paras = tous(r[0], "p").map(function (p) { return tous(p, "t").map(function (t) { return t.textContent; }).join(""); }).filter(function (x) { return x.trim(); });
        var blip = tous(r[0], "blip")[0], rels = relations(r[1], d.replace(/[^/]+$/, ""));
        var cible = blip && rels[attr(blip, "embed")];
        return (urls && cible ? z.image(cible, urls).catch(function () { return null; }) : Promise.resolve(null)).then(function (u) { return { textes: paras, image: u }; });
      });
    }));
  }
  function vueDiapos(l) {
    return el("div", { class: "apf-diapos" }, l.map(function (d, i) {
      return el("section", { class: "apf-diapo" }, [el("span", { class: "apf-diapo-n", text: String(i + 1) }),
        d.image ? el("img", { src: d.image, alt: "" }) : null,
        d.textes[0] ? el("h3", { text: d.textes[0] }) : null].concat(d.textes.slice(1, 14).map(function (t) { return el("p", { text: t }); })));
    }));
  }

  // ======================================================================
  // OpenDocument (odt, ods, odp) : texte pour odt, image d'aperçu pour les autres ; Pages, Numbers, Keynote : image d'aperçu
  // ======================================================================
  function lireOdt(z) {
    return z.xml("content.xml").then(function (doc) {
      var page = el("div", { class: "apf-page apf-word" }), texte = enfant(enfant(doc && doc.documentElement, "body"), "text");
      if (!texte) throw new Error("document illisible");
      (function parcourir(n) {
        enfants(n).forEach(function (c) {
          if (c.localName === "h") page.appendChild(el("h" + Math.min(6, (+attr(c, "outline-level") || 1) + 1), { text: c.textContent }));
          else if (c.localName === "p") page.appendChild(/^(title|titre)$/i.test(attr(c, "style-name") || "") ? el("h1", { text: c.textContent }) : el("p", { text: c.textContent, class: c.textContent.trim() ? null : "apf-vide" }));
          else if (c.localName === "list") tous(c, "p").forEach(function (p) { page.appendChild(el("p", { class: "apf-puce", text: p.textContent, style: { "margin-left": "1.2em" } })); });
          else if (c.localName === "table") page.appendChild(el("div", { class: "apf-table-cadre" }, [el("table", { class: "apf-table" }, tous(c, "table-row").map(function (r) { return el("tr", {}, enfants(r, "table-cell").map(function (td) { return el("td", { text: td.textContent }); })); }))]));
          else if (c.localName === "section") parcourir(c);
        });
      })(texte);
      return page;
    });
  }
  function imageInterne(z, urls) {
    var n = z.noms.filter(function (x) { return /(^|\/)(preview|preview-web|thumbnail)\.(jpe?g|png)$/i.test(x) || /^thumbnails\/thumbnail\.png$/i.test(x) || /^quicklook\/thumbnail\.(jpe?g|png)$/i.test(x); })
      .sort(function (a, b) { return (/preview\.jpg$/i.test(b) ? 1 : 0) - (/preview\.jpg$/i.test(a) ? 1 : 0); })[0];
    return n ? z.image(n, urls) : Promise.resolve(null);
  }

  // ======================================================================
  // Texte et CSV
  // ======================================================================
  function decoder(buf) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { return new TextDecoder("windows-1252").decode(buf); }
  }
  function lireCsv(t, sep) {
    t = t.replace(/^﻿/, "");
    if (!sep) { var l1 = t.split(/\r?\n/)[0] || "", c = { ";": l1.split(";").length, ",": l1.split(",").length, "\t": l1.split("\t").length }; sep = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0]; }
    var lignes = [], ligne = [], champ = "", guil = false;
    for (var i = 0; i < t.length && lignes.length < MAX_LIGNES; i++) {
      var ch = t[i];
      if (guil) { if (ch === '"') { if (t[i + 1] === '"') { champ += '"'; i++; } else guil = false; } else champ += ch; }
      else if (ch === '"') guil = true;
      else if (ch === sep) { ligne.push(champ); champ = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; ligne.push(champ); lignes.push(ligne.slice(0, MAX_COLONNES)); ligne = []; champ = ""; }
      else champ += ch;
    }
    if (champ || ligne.length) { ligne.push(champ); lignes.push(ligne.slice(0, MAX_COLONNES)); }
    return lignes;
  }

  // ======================================================================
  // La zone d'aperçu (fenêtre en grand ou fiche d'un média)
  // ======================================================================
  function message(texte, m, plus) {
    return el("div", { class: "apf-message" }, [St.vignetteDocument(m, { sansExtrait: true, sansNom: true }), el("p", { text: texte }), plus || null]);
  }
  St.apercuZone = function (m) {
    var urls = [], zone = el("div", { class: "apercu-zone", "data-famille": famille(m) }, [el("p", { class: "apf-attente", text: "Préparation de l'aperçu…" })]);
    zone.liberer = function () { urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = []; };
    var f = famille(m), x = ext(m);
    function poser(n) { zone.textContent = ""; zone.appendChild(n); }
    if (ANCIENS[x]) { poser(message("Ce fichier est à l'ancien format " + ANCIENS[x] + " (." + x + "), que le navigateur ne sait pas afficher. Téléchargez-le pour l'ouvrir sur l'ordinateur (Word, Excel, Pages, Numbers…).", m)); return zone; }
    if (f === "autre" && !/^(odt|ods|odp)$/.test(x)) { poser(message("Pas d'aperçu possible pour ce type de fichier (." + (x || "?") + "). Téléchargez-le pour l'ouvrir.", m)); return zone; }
    if (m.taille && m.taille > 80e6 && ["video", "son", "pdf"].indexOf(f) < 0) { poser(message("Fichier trop lourd pour un aperçu (" + St.tailleFichier(m.taille) + "). Téléchargez-le pour l'ouvrir.", m)); return zone; }
    charger(m).then(function (b) {
      var typeVoulu = MIMES[x] || b.type;
      function url(bl) { var u = URL.createObjectURL(bl); urls.push(u); return u; }
      if (f === "pdf") {
        var u = url(new Blob([b], { type: "application/pdf" }));
        if (navigator.pdfViewerEnabled === false) return poser(message("Ce navigateur n'affiche pas les PDF dans une page.", m, el("a", { class: "btn-plein", href: u, target: "_blank", rel: "noopener" }, [St.icone("externe"), "Ouvrir le PDF"])));
        return poser(el("iframe", { class: "apf-pdf", src: u + "#view=FitH", title: nom(m) }));
      }
      if (f === "image") return poser(el("img", { class: "apf-photo", src: url(new Blob([b], { type: typeVoulu })), alt: nom(m) }));
      if (f === "video") return poser(el("video", { class: "apf-video", src: url(new Blob([b], { type: typeVoulu })), controls: true, playsinline: true, preload: "metadata" }));
      if (f === "son") return poser(el("div", { class: "apf-son" }, [St.icone("musique"), el("b", { text: nom(m) }), el("audio", { src: url(new Blob([b], { type: typeVoulu })), controls: true, preload: "metadata" })]));
      return b.arrayBuffer().then(function (buf) {
        if (f === "texte" || x === "csv" || x === "tsv") {
          var t = decoder(buf);
          if (x === "csv" || x === "tsv") return poser(el("div", { class: "apf-classeur" }, [el("div", { class: "apf-feuille" }, [grille(lireCsv(t, x === "tsv" ? "\t" : null))])]));
          if (x === "json") try { t = JSON.stringify(JSON.parse(t), null, 2); } catch (e) {}
          return poser(el("pre", { class: "apf-texte", text: t.length > 400000 ? t.slice(0, 400000) + "\n…" : t }));
        }
        var z = lireZip(buf);
        if (x === "docx" || x === "docm" || x === "dotx") return lireDocx(z, urls).then(poser);
        if (/^xls[xm]$|^xltx$/.test(x)) return lireClasseur(z).then(function (c) { poser(vueClasseur(c)); });
        if (x === "pptx" || x === "ppsx") return lireDiapos(z, urls).then(function (l) { poser(l.length ? vueDiapos(l) : message("Présentation vide.", m)); });
        if (x === "odt") return lireOdt(z).then(poser);
        return imageInterne(z, urls).then(function (u) {
          poser(u ? el("div", { class: "apf-interne" }, [el("img", { class: "apf-photo", src: u, alt: nom(m) }), el("p", { class: "aide", text: "Aperçu de la première page, tel que le fichier l'enregistre. Téléchargez-le pour tout voir." })])
            : message("Ce fichier ne contient pas d'aperçu. Téléchargez-le pour l'ouvrir.", m));
        });
      });
    }).catch(function (e) { poser(message("Aperçu impossible : " + (e && e.message || "fichier illisible") + ". Vous pouvez le télécharger.", m)); });
    return zone;
  };

  // Télécharger (ou ouvrir dans un onglet) le fichier tel quel
  St.telechargerFichier = function (m, onglet) {
    var w = onglet ? window.open("", "_blank") : null;
    charger(m).then(function (b) {
      var u = URL.createObjectURL(MIMES[ext(m)] && onglet ? new Blob([b], { type: MIMES[ext(m)] }) : b);
      if (w) w.location = u; else { var a = el("a", { href: u, download: nom(m) }); document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(function () { URL.revokeObjectURL(u); }, 120000);
    }).catch(function (e) { if (w) w.close(); St.signaler(e.message, true); });
  };

  // Fenêtre d'aperçu en grand ; o.liste = les fichiers voisins (flèches ← → et boutons pour passer de l'un à l'autre)
  St.apercuFichier = function (m, o) {
    o = o || {};
    var liste = (o.liste || [m]).filter(function (x) { return x && !x.corbeille_le; }), i = Math.max(0, liste.indexOf(m));
    if (liste.indexOf(m) < 0) { liste = [m]; i = 0; }
    var zone = null, cadre = el("div", { class: "apf-cadre" }), titre = el("h2"), sous = el("p", { class: "fenetre-sous" });
    var prec = el("button", { type: "button", class: "btn-icone", title: "Fichier précédent (←)", "aria-label": "Fichier précédent", onclick: function () { aller(-1); } }, [St.icone("gauche")]);
    var suiv = el("button", { type: "button", class: "btn-icone", title: "Fichier suivant (→)", "aria-label": "Fichier suivant", onclick: function () { aller(1); } }, [St.icone("droite")]);
    var position = el("span", { class: "apf-position" });
    var ongletBtn = el("button", { type: "button", class: "btn-texte", onclick: function () { St.telechargerFichier(liste[i], true); } }, [St.icone("externe"), "Ouvrir dans un onglet"]);
    var outils = el("div", { class: "apf-outils" }, [
      liste.length > 1 ? el("span", { class: "apf-nav" }, [prec, position, suiv]) : null,
      el("span", { class: "espace" }), ongletBtn,
      el("button", { type: "button", class: "btn-texte", onclick: function () { St.telechargerFichier(liste[i]); } }, [St.icone("telecharger"), "Télécharger"]),
      St.estLili() && St.envoyerParMail ? el("button", { type: "button", class: "btn-texte", onclick: function () { d.close(); St.envoyerParMail(liste[i]); } }, [St.icone("mail"), "Envoyer par mail"]) : null,
      o.details !== false && St.ouvrirMedia ? el("button", { type: "button", class: "btn-texte", title: "Dossier, étiquettes, partage, corbeille", onclick: function () { d.close(); St.ouvrirMedia(liste[i], { sansApercu: true }); } }, [St.icone("plume"), "Détails"]) : null]);
    function montrer() {
      var x = liste[i], e = St.espace(x.espace_id);
      if (zone) zone.liberer();
      zone = St.apercuZone(x); cadre.textContent = ""; cadre.appendChild(zone);
      titre.textContent = nom(x);
      sous.textContent = [St.estLili() && e ? e.nom : null, x.dossier, St.tailleFichier(x.taille), x.cree_le ? St.fmt(x.cree_le, { day: "numeric", month: "long", year: "numeric" }) : null].filter(Boolean).join(" · ");
      position.textContent = (i + 1) + " / " + liste.length;
      ongletBtn.hidden = ["pdf", "image", "video", "texte"].indexOf(famille(x)) < 0;
    }
    function aller(k) { if (liste.length < 2) return; i = (i + k + liste.length) % liste.length; montrer(); }
    var d = St.fenetre({ classe: "large apercu-fenetre", corps: [titre, sous, outils, cadre], fermerDehors: true });
    d.addEventListener("keydown", function (ev) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((ev.target || {}).tagName || "")) return;
      if (ev.key === "ArrowLeft") { ev.preventDefault(); aller(-1); } else if (ev.key === "ArrowRight") { ev.preventDefault(); aller(1); }
    });
    d.addEventListener("close", function () { if (zone) zone.liberer(); });
    montrer();
    return d;
  };

  // ======================================================================
  // Vignette d'un document : carte de couleur selon le genre, puis extrait du contenu dès qu'elle est visible
  // ======================================================================
  var EXTRAITS = {}, file = [], enCours = 0, observateur = null;
  function extrait(m) {
    if (EXTRAITS[m.id]) return EXTRAITS[m.id];
    var x = ext(m), f = famille(m);
    var p = charger(m).then(function (b) {
      if (f === "image") return { image: URL.createObjectURL(new Blob([b], { type: MIMES[x] || b.type })) };
      return b.arrayBuffer().then(function (buf) {
        if (x === "csv" || x === "tsv") return { grille: lireCsv(decoder(buf.slice(0, 20000)), x === "tsv" ? "\t" : null).slice(0, 10) };
        if (f === "texte") return { lignes: decoder(buf.slice(0, 4000)).split(/\r?\n/).filter(function (l) { return l.trim(); }).slice(0, 14) };
        var z = lireZip(buf), urls = [];
        if (/^doc[xm]$|^dotx$/.test(x)) return texteDocx(z).then(function (l) { return { lignes: l.slice(0, 14) }; });
        if (/^xls[xm]$|^xltx$/.test(x)) return lireClasseur(z).then(function (c) { return c.feuilles.length ? c.lire(c.feuilles[0], 12).then(function (r) { return { grille: r.lignes.slice(0, 12).map(function (l) { return (l || []).slice(0, 6); }) }; }) : null; });
        if (x === "pptx" || x === "ppsx") return lireDiapos(z, null, 1).then(function (l) { return l[0] ? { diapo: l[0].textes.slice(0, 5) } : null; });
        return imageInterne(z, urls).then(function (u) { return u ? { image: u } : null; });
      });
    }).catch(function () { return null; });
    EXTRAITS[m.id] = p;
    return p;
  }
  function peutExtraire(m) {
    var x = ext(m), f = famille(m);
    if (ANCIENS[x] || f === "pdf" || f === "video" || f === "son" || (f === "autre" && !/^(odt|ods|odp)$/.test(x))) return false;
    return !m.taille || m.taille < 8e6;
  }
  function suivant() {
    while (enCours < 3 && file.length) {
      var t = file.shift(); if (!t.n.isConnected) continue;
      enCours++;
      extrait(t.m).then(function (t) { return function (r) { enCours--; remplir(t.n, r); suivant(); }; }(t));
    }
  }
  function remplir(n, r) {
    if (!r || !n.isConnected) return;
    var mini = el("div", { class: "doc-mini" + (r.image ? " doc-mini-image" : r.grille ? " doc-mini-grille" : r.diapo ? " doc-mini-diapo" : "") });
    if (r.image) mini.appendChild(el("img", { src: r.image, alt: "", loading: "lazy" }));
    else if (r.grille) mini.appendChild(grille(r.grille, { entetes: false }));
    else if (r.diapo) r.diapo.forEach(function (t, i) { mini.appendChild(el(i ? "p" : "b", { text: t })); });
    else if (r.lignes && r.lignes.length) r.lignes.forEach(function (t, i) { mini.appendChild(el("p", { text: t, class: i ? null : "doc-mini-titre" })); });
    else return;
    n.classList.add("avec-extrait");
    n.insertBefore(mini, n.firstChild);
  }
  function surveiller(n, m) {
    if (!("IntersectionObserver" in window)) return;
    if (!observateur) observateur = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (!e.isIntersecting) return; observateur.unobserve(e.target); file.push({ n: e.target, m: e.target._media }); });
      suivant();
    }, { rootMargin: "200px" });
    n._media = m; observateur.observe(n);
  }
  St.vignetteDocument = function (m, o) {
    o = o || {};
    var x = ext(m), f = famille(m);
    var n = el("div", { class: "doc-vignette " + (o.classe || ""), "data-famille": f }, [
      St.icone(f === "excel" ? "colonnes" : f === "image" ? "mediatheque" : f === "video" ? "lecture" : f === "son" ? "musique" : "brief"),
      el("b", { text: (x || "doc").toUpperCase() }),
      o.sansNom ? null : el("small", { text: nom(m) })]);
    if (!o.sansExtrait && peutExtraire(m)) surveiller(n, m);
    return n;
  };
})(window.Studio);

/* Données de démonstration (?demo, ou site sans base) : quatre marques FICTIVES, photos libres d'Unsplash.
   Les dates sont calculées autour d'aujourd'hui pour que la démonstration reste vivante. Rien n'est enregistré. */
window.DEMO_DONNEES = function () {
  "use strict";
  var J = 86400000, auj = new Date(); auj.setHours(0, 0, 0, 0);
  function jour(n, h, m) { var d = new Date(auj.getTime() + n * J); d.setHours(h || 12, m || 0, 0, 0); return d.toISOString(); }
  function u(id, w, h) { return "https://images.unsplash.com/photo-" + id + "?w=" + (w || 900) + "&h=" + (h || 1125) + "&fit=crop&q=72&auto=format"; }
  var LILI = "d0000000-0000-4000-a000-000000000001";
  var P = {
    ines: "d0000000-0000-4000-a000-0000000000a1", claire: "d0000000-0000-4000-a000-0000000000b1",
    hugo: "d0000000-0000-4000-a000-0000000000c1", sarah: "d0000000-0000-4000-a000-0000000000e1"
  };
  var E = {
    ondine: "e0000000-0000-4000-a000-00000000000a", lumiere: "e0000000-0000-4000-a000-00000000000b",
    sable: "e0000000-0000-4000-a000-00000000000c", ecrin: "e0000000-0000-4000-a000-00000000000e"
  };
  var PHOTOS = {
    bouquet: "1487530811176-3780de880c2d", tulipes: "1490750967868-88aa4486c946", fleur: "1525310072745-f49212b5ac6d",
    cafes: "1495474472287-4d71bcdd2085", latte: "1509042239860-f550ce710b93", cafe: "1501339847302-ac426a4a7cbb",
    poterie: "1493106641515-6b5631de4bb9", cadres: "1513519245088-0e12902e5a38",
    ongles: "1604654894610-df63bc536371", serum: "1515377905703-c4788e51af15", cheveux: "1522337360788-8b13dee7a37e",
    boutique: "1441986300917-64674bd600d8", portants: "1470309864661-68328b2cd0a5"
  };
  var espaces = [
    { id: E.ondine, slug: "maison-ondine", nom: "Maison Ondine", statut: "actif", couleur: "#3E5B4A", reseaux: ["instagram", "facebook"], ordre: 1, couverture_url: u(PHOTOS.tulipes, 900, 386), metier: "Fleuriste", stats_cliente: true },
    { id: E.lumiere, slug: "cafe-lumiere", nom: "Café Lumière", statut: "actif", vue_client: "planning", couleur: "#8A5A3C", reseaux: ["instagram", "facebook"], ordre: 2, couverture_url: u(PHOTOS.cafe, 900, 386), metier: "Café" },
    { id: E.sable, slug: "atelier-sable", nom: "Atelier Sable", statut: "actif", couleur: "#2F4A6B", reseaux: ["linkedin", "instagram"], ordre: 3, couverture_url: u(PHOTOS.cadres, 900, 386), metier: "Céramiste" },
    { id: E.ecrin, slug: "studio-ecrin", nom: "Studio Écrin", statut: "actif", couleur: "#9C4660", reseaux: ["instagram", "tiktok"], ordre: 4, couverture_url: u(PHOTOS.serum, 900, 386), metier: "Onglerie" }
  ];
  var prives = [
    { espace_id: E.ondine, raison_sociale: "Ondine SARL (fictive)", forfait_mensuel_ht: 650, heures_forfait: 12, facture_auto: true, email_facturation: "compta@ondine.exemple" },
    { espace_id: E.lumiere, raison_sociale: "Lumière & Co (fictive)", forfait_mensuel_ht: 500, heures_forfait: 10, facture_auto: true, email_facturation: "compta@lumiere.exemple" },
    { espace_id: E.sable, raison_sociale: "Atelier Sable (fictive)", forfait_mensuel_ht: 420, heures_forfait: 8, facture_auto: true, email_facturation: "compta@atelier.exemple" },
    { espace_id: E.ecrin, raison_sociale: "Écrin Beauté (fictive)", forfait_mensuel_ht: 480, heures_forfait: 9 }
  ];
  var comptes = [
    { id: "c1", espace_id: E.ondine, reseau: "instagram", nom_affiche: "maisonondine", identifiant: "maisonondine", rang: 0 },
    { id: "c2", espace_id: E.ondine, reseau: "facebook", nom_affiche: "Maison Ondine", rang: 1 },
    { id: "c3", espace_id: E.lumiere, reseau: "instagram", nom_affiche: "cafe.lumiere", rang: 0 },
    { id: "c4", espace_id: E.lumiere, reseau: "facebook", nom_affiche: "Café Lumière", rang: 1 },
    { id: "c5", espace_id: E.sable, reseau: "linkedin", nom_affiche: "Atelier Sable", rang: 0 },
    { id: "c6", espace_id: E.sable, reseau: "instagram", nom_affiche: "atelier.sable", rang: 1 },
    { id: "c7", espace_id: E.ecrin, reseau: "instagram", nom_affiche: "studio.ecrin", rang: 0 },
    { id: "c8", espace_id: E.ecrin, reseau: "tiktok", nom_affiche: "studio.ecrin", rang: 1 }
  ];
  var personnes = [
    { id: LILI, nom: "Lili Rouzier", role: "proprietaire" },
    { id: P.ines, nom: "Inès Morel", role: "client" }, { id: P.claire, nom: "Claire Dubois", role: "client" },
    { id: P.hugo, nom: "Hugo Lemaire", role: "client" }, { id: P.sarah, nom: "Sarah Benali", role: "client" }
  ];
  var membres = [
    { espace_id: E.ondine, personne_id: P.ines, role: "client", fonction: "Gérante" },
    { espace_id: E.lumiere, personne_id: P.claire, role: "client", fonction: "Responsable communication" },
    { espace_id: E.sable, personne_id: P.hugo, role: "client", fonction: "Fondateur" },
    { espace_id: E.ecrin, personne_id: P.sarah, role: "client", fonction: "Gérante" }
  ];
  // Médias : un par photo et par espace où elle sert
  var medias = [], n = 0;
  function media(espace, photo, dossier) {
    var id = "a0000000-0000-4000-a000-" + String(++n).padStart(12, "0");
    medias.push({ id: id, espace_id: espace, chemin: espace + "/" + id + ".jpg", type: "image", nom_fichier: photo + ".jpg", dossier: dossier || "Photos",
      etiquettes: [], visibilite: "partage", depose_par: LILI, cree_le: jour(-30 + n), url: u(PHOTOS[photo]), apercu_url: u(PHOTOS[photo], 480, 600) });
    return id;
  }
  var M = {
    bouquet: media(E.ondine, "bouquet", "Bouquets"), tulipes: media(E.ondine, "tulipes", "Saison"), fleur: media(E.ondine, "fleur", "Saison"),
    boutique: media(E.ondine, "boutique", "Boutique"),
    cafes: media(E.lumiere, "cafes", "Comptoir"), latte: media(E.lumiere, "latte", "Comptoir"), cafe: media(E.lumiere, "cafe", "Salle"),
    poterie: media(E.sable, "poterie", "Atelier"), cadres: media(E.sable, "cadres", "Exposition"),
    ongles: media(E.ecrin, "ongles", "Poses"), serum: media(E.ecrin, "serum", "Soins"), cheveux: media(E.ecrin, "cheveux", "Ambiance"),
    portants: media(E.ecrin, "portants", "Ambiance")
  };
  // Photos déposées par la cliente de Café Lumière, pas encore rattachées (« Vos dépôts » du planning)
  ["latte", "cafes", "cafe"].forEach(function (ph, i) { var id = media(E.lumiere, ph, "Déposé par le client"); var m = medias[medias.length - 1]; m.id = "a1000000-0000-4000-a000-00000000000" + (i + 1); m.chemin = E.lumiere + "/" + m.id + ".jpg"; m.depose_par = P.claire; m.nom_fichier = ["atelier-samedi", "comptoir-noel", "salle-decoree"][i] + ".jpg"; m.cree_le = jour(-i); });
  var operations = [
    { id: "o1", espace_id: E.ondine, libelle: "Couronnes de l'Avent", debut: jour(2).slice(0, 10), fin: jour(20).slice(0, 10), couleur: "#3E5B4A", visibilite: "partage" },
    { id: "o2", espace_id: E.lumiere, libelle: "Carte cadeau de Noël", debut: jour(-5).slice(0, 10), fin: jour(30).slice(0, 10), couleur: "#8A5A3C", visibilite: "partage",
      description: "La carte cadeau en vente au comptoir et en ligne, dès 15 €. Un chocolat chaud offert pour toute carte de 30 € ou plus, jusqu'au 31 décembre." },
    { id: "o3", espace_id: E.lumiere, libelle: "Ateliers latte art", debut: jour(2).slice(0, 10), fin: jour(16).slice(0, 10), couleur: "#4F6B5C", visibilite: "partage",
      description: "Trois samedis matin, 9 h - 10 h 30 : huit places par atelier, inscription au comptoir. Les photos des ateliers servent aux stories du jour." },
    { id: "o4", espace_id: E.lumiere, libelle: "Brunch du Nouvel An", debut: jour(24).slice(0, 10), fin: jour(26).slice(0, 10), couleur: "#A0573E", visibilite: "partage",
      description: "Brunch sur réservation le 1er janvier, de 11 h à 15 h. Menu dévoilé le 26 décembre." },
    { id: "o6", espace_id: E.lumiere, libelle: "Jeu concours brunch", debut: jour(5).slice(0, 10), fin: jour(9).slice(0, 10), couleur: "#B0703C", visibilite: "partage" },
    { id: "o5", espace_id: E.lumiere, libelle: "Anniversaire du café", debut: jour(-40).slice(0, 10), fin: jour(-33).slice(0, 10), couleur: "#7A6A4F", visibilite: "partage" }
  ];
  var tempsForts = [
    { id: "t1", espace_id: E.lumiere, libelle: "Fermeture annuelle", debut: jour(33).slice(0, 10), fin: jour(40).slice(0, 10), type: "absence", visibilite: "partage" }
  ];
  var pubs = [], pm = [];
  function pub(o, visuels) {
    var id = "b0000000-0000-4000-a000-" + String(pubs.length + 1).padStart(12, "0");
    var p = Object.assign({ id: id, titre: "", reseaux: ["instagram"], format: "post", legende: "", hashtags: [], mentions: [], etapes: [], etiquettes: [],
      statut: "idee", visibilite: "interne", version_courante: 0, auteur_id: LILI, cree_le: jour(-25) }, o);
    if (["idee", "en-creation"].indexOf(p.statut) < 0) p.visibilite = "partage";
    if (p.statut !== "idee" && p.statut !== "en-creation") p.version_courante = p.version_courante || 1;
    pubs.push(p);
    (visuels || []).forEach(function (m, i) { pm.push({ publication_id: id, media_id: m, rang: i }); });
    return id;
  }
  // Maison Ondine
  pub({ espace_id: E.ondine, titre: "Le bouquet de saison", format: "carrousel", reseaux: ["instagram", "facebook"], date_prevue: jour(4, 12, 30), statut: "a-valider", envoye_le: jour(-1, 9),
    legende: "Le bouquet de saison est arrivé : renoncules, eucalyptus et une touche de cuivre pour accompagner les premiers froids. À composer en boutique ou à commander jusqu'à vendredi.", hashtags: ["fleuristelille", "bouquetdesaison", "maisonondine"], operation_id: null }, [M.bouquet, M.fleur, M.boutique]);
  pub({ espace_id: E.ondine, titre: "Atelier couronnes de l'Avent", format: "post", date_prevue: jour(6, 18), statut: "a-valider", envoye_le: jour(-2, 10), operation_id: "o1",
    legende: "Samedi, on fabrique ensemble sa couronne de l'Avent : sapin, baies et rubans. Six places par séance, réservation en boutique.", hashtags: ["atelierfloral", "couronnedelavent"] }, [M.tulipes]);
  pub({ espace_id: E.ondine, titre: "Coulisses du matin", format: "story", date_prevue: jour(0, 9), statut: "programme", legende: "6 h 30, arrivage du marché." }, [M.boutique]);
  pub({ espace_id: E.ondine, titre: "La fleur du mois", format: "post", date_prevue: jour(-6, 12, 30), statut: "publie", legende: "La renoncule, star de novembre.", hashtags: ["fleurdumois"] }, [M.fleur]);
  pub({ espace_id: E.ondine, titre: "Idée : vidéo composition en accéléré", format: "reel", statut: "idee", etapes: ["tourner", "monter"] }, []);
  pub({ espace_id: E.ondine, titre: "Tirage au sort de l'Avent", format: "post", date_prevue: jour(9, 12), statut: "en-creation", etapes: ["visuel"], operation_id: "o1",
    legende: "Pour fêter l'Avent, un bouquet à gagner chaque semaine." }, []);
  // Café Lumière
  pub({ espace_id: E.lumiere, titre: "Deux cafés, un samedi", format: "post", reseaux: ["instagram", "facebook"], date_prevue: jour(0, 12, 30), statut: "publie", legende: "Le samedi a le goût d'un flat white à deux.", hashtags: ["cafelille", "brunch"] }, [M.cafes]);
  pub({ espace_id: E.lumiere, titre: "Carte de Noël", format: "carrousel", date_prevue: jour(3, 12, 30), statut: "a-valider", envoye_le: jour(0, 8, 40), operation_id: "o2",
    legende: "Pain d'épices, chaï à la cannelle et chocolat chaud à l'ancienne : la carte de Noël arrive lundi.", hashtags: ["cartedenoel", "cafelumiere"] }, [M.latte, M.cafes]);
  pub({ espace_id: E.lumiere, titre: "Reel latte art", format: "reel", date_prevue: jour(1, 18), statut: "modifs-demandees", envoye_le: jour(-2), version_courante: 2,
    legende: "Trois gestes pour un cœur parfait.", script: "Plan serré sur la tasse, verser lentement, révéler le cœur." }, [M.latte]);
  pub({ espace_id: E.lumiere, titre: "La carte cadeau", format: "post", date_prevue: jour(7, 12, 30), statut: "valide", operation_id: "o2", legende: "Offrez une pause : la carte cadeau Café Lumière, dès 15 €." }, [M.cafe]);
  pub({ espace_id: E.lumiere, titre: "Nouvelle salle", format: "post", date_prevue: jour(-9, 12, 30), statut: "publie", legende: "Plus de place, même lumière." }, [M.cafe]);
  pub({ espace_id: E.lumiere, titre: "Brunch du dimanche", format: "story", date_prevue: jour(5, 9), statut: "programme", legende: "Réservez avant samedi midi." }, [M.cafes]);
  pub({ espace_id: E.lumiere, titre: "Offrez une pause", format: "story", date_prevue: jour(2, 9), statut: "en-creation", visibilite: "partage", operation_id: "o2", legende: "La carte cadeau, au comptoir et en ligne." }, []);
  pub({ espace_id: E.lumiere, titre: "Dernière ligne droite", format: "story", date_prevue: jour(12, 9), statut: "en-creation", visibilite: "partage", operation_id: "o2" }, []);
  pub({ espace_id: E.lumiere, titre: "Premier atelier : on s'inscrit", format: "post", date_prevue: jour(1, 12, 30), statut: "valide", operation_id: "o3", legende: "Huit places, un samedi matin, une tasse parfaite." }, [M.latte]);
  pub({ espace_id: E.lumiere, titre: "Atelier en direct", format: "story", date_prevue: jour(3, 9, 30), statut: "en-creation", visibilite: "partage", operation_id: "o3" }, []);
  pub({ espace_id: E.lumiere, titre: "Les cœurs des participants", format: "carrousel", date_prevue: jour(4, 12, 30), statut: "en-creation", visibilite: "partage", operation_id: "o3" }, []);
  pub({ espace_id: E.lumiere, titre: "Deuxième atelier", format: "story", date_prevue: jour(10, 9, 30), statut: "en-creation", visibilite: "partage", operation_id: "o3" }, []);
  pub({ espace_id: E.lumiere, titre: "Le menu du brunch", format: "carrousel", date_prevue: jour(17, 12, 30), statut: "en-creation", visibilite: "partage", operation_id: "o4" }, []);
  pub({ espace_id: E.lumiere, titre: "Réservez votre table", format: "post", date_prevue: jour(20, 12, 30), statut: "en-creation", visibilite: "partage", operation_id: "o4" }, []);
  pub({ espace_id: E.lumiere, titre: "Un an déjà", format: "post", date_prevue: jour(-38, 12, 30), statut: "publie", operation_id: "o5", legende: "Merci pour cette première année." }, [M.cafe]);
  pub({ espace_id: E.lumiere, titre: "Le gâteau d'anniversaire", format: "story", date_prevue: jour(-36, 9), statut: "publie", operation_id: "o5" }, [M.cafes]);
  // Café Lumière publie 3 à 5 stories par jour, sur Instagram et Facebook (pour montrer les stories regroupées du calendrier)
  var SUJETS = ["Le café du jour", "Coulisses du comptoir", "Sondage : chaud ou glacé ?", "La pâtisserie du jour", "Ouverture des portes", "Le sourire de l'équipe", "Quiz : d'où vient ce grain ?", "Dernières places", "Rappel de l'atelier", "Merci pour vos messages"];
  for (var dj = -12; dj <= 24; dj++) {
    var nb = 3 + ((dj + 40) * 7) % 3;
    for (var s = 0; s < nb; s++) {
      var fut = dj > 0, prog = dj <= 2 || (dj <= 9 && (s + dj) % 4 !== 0);
      pub({ espace_id: E.lumiere, titre: SUJETS[(dj + 30 + s * 3) % SUJETS.length], format: "story", reseaux: [s % 3 === 2 ? "facebook" : "instagram"], date_prevue: jour(dj, 8 + s * 2, 15),
        statut: !fut ? "publie" : prog ? "programme" : "en-creation", visibilite: "partage",
        operation_id: s === 0 && dj >= 2 && dj <= 16 ? "o3" : s === 1 && dj >= 5 && dj <= 9 ? "o6" : s === 2 && dj >= -5 ? "o2" : null }, (s + dj) % 2 ? [M.cafes] : [M.latte]);
    }
  }
  pub({ espace_id: E.lumiere, titre: "Jeu concours : un brunch pour deux", format: "post", reseaux: ["facebook"], date_prevue: jour(6, 18), statut: "programme", legende: "Commentez et identifiez la personne qui vous accompagne." }, [M.cafe]);
  // Demandes « Attendu » de la cliente (10/12/2026), rattachées à une actualité
  pub({ espace_id: E.lumiere, titre: "Les coulisses de l'atelier", format: "story", date_prevue: jour(9, 9, 30), statut: "idee", visibilite: "partage", auteur_id: P.claire, etiquettes: ["attendu"], operation_id: "o3", legende: "Montrer la préparation de la salle avant l'arrivée des participants." }, []);
  pub({ espace_id: E.lumiere, titre: "Le gagnant du jeu concours", format: "post", reseaux: ["facebook"], date_prevue: jour(9, 18), statut: "idee", visibilite: "partage", auteur_id: P.claire, etiquettes: ["attendu"], operation_id: "o6" }, []);
  pub({ espace_id: E.lumiere, titre: "Les horaires des fêtes", format: "post", reseaux: ["facebook"], date_prevue: jour(13, 12), statut: "en-creation", visibilite: "partage" }, []);
  // Atelier Sable
  pub({ espace_id: E.sable, titre: "Les mains dans la terre", format: "article", reseaux: ["linkedin"], compte_id: "c5", date_prevue: jour(0, 8, 30), statut: "en-creation", etapes: ["rediger"],
    legende: "Vingt ans de tournage : ce que la terre m'a appris sur la patience et sur le métier." }, [M.poterie]);
  pub({ espace_id: E.sable, titre: "Exposition de décembre", format: "post", reseaux: ["instagram", "linkedin"], date_prevue: jour(2, 12, 30), statut: "programme", legende: "Douze pièces, une seule cuisson au bois. Vernissage jeudi 18 h." }, [M.cadres, M.poterie]);
  pub({ espace_id: E.sable, titre: "Portrait d'artisan", format: "article", reseaux: ["linkedin"], date_prevue: jour(-4, 8, 30), statut: "publie", legende: "Ce que j'ai appris en ouvrant mon atelier." }, [M.poterie]);
  // Studio Écrin
  pub({ espace_id: E.ecrin, titre: "Tendance noir laqué", format: "reel", reseaux: ["instagram", "tiktok"], date_prevue: jour(0, 19), statut: "a-valider", envoye_le: jour(-4, 11),
    legende: "Noir laqué et reflets dorés : la pose qui va tout changer cet hiver.", hashtags: ["nailart", "ongles", "studioecrin"] }, [M.ongles]);
  pub({ espace_id: E.ecrin, titre: "Soin du mois", format: "post", date_prevue: jour(8, 12, 30), statut: "en-creation", etapes: ["visuel"], legende: "Le soin hydratant qui sauve les mains en décembre." }, [M.serum]);
  pub({ espace_id: E.ecrin, titre: "Nos plus belles poses de novembre", format: "carrousel", date_prevue: jour(-2, 12, 30), statut: "publie", legende: "Merci pour ce mois de novembre !" }, [M.ongles, M.cheveux]);
  pub({ espace_id: E.ecrin, titre: "Idée de la cliente : avant / après", format: "reel", statut: "idee", auteur_id: P.sarah, visibilite: "partage" }, []);

  var commentaires = [
    { id: "k1", publication_id: pubs[0].id, auteur_id: LILI, cible: "visuel", media_id: M.bouquet, x: .58, y: .34, numero: 1, version: 1,
      contenu: "On garde ce cadrage serré pour la première image ? Les deux suivantes montrent la boutique.", resolu: false, visibilite: "partage", cree_le: jour(0, 8, 10) },
    { id: "k2", publication_id: pubs[7].id, auteur_id: P.claire, cible: "visuel", media_id: M.latte, x: .3, y: .62, numero: 1, version: 1,
      contenu: "On peut garder la tasse en premier plan, mais sans le pot de fleurs ?", resolu: false, visibilite: "partage", cree_le: jour(0, 14, 20) },
    { id: "k3", publication_id: pubs[8].id, auteur_id: P.claire, cible: "general", version: 1,
      contenu: "Plus court au début, et la musique plus douce s'il te plaît.", resolu: false, visibilite: "partage", cree_le: jour(-1, 17) },
    { id: "k4", publication_id: pubs[1].id, auteur_id: P.ines, cible: "legende", version: 1,
      contenu: "Parfait pour moi, on peut programmer.", resolu: false, visibilite: "partage", cree_le: jour(-1, 19) },
    { id: "k5", publication_id: pubs[0].id, auteur_id: LILI, cible: "general", version: 1,
      contenu: "Penser à recadrer la 3e image pour Facebook.", resolu: false, visibilite: "interne", cree_le: jour(0, 8, 15) }
  ];
  var versions = [
    { id: "v1", publication_id: pubs[8].id, numero: 1, titre: "Reel latte art", legende: "Trois gestes pour un cœur parfait, et une tasse qui fait du bien.", medias: [M.latte], cree_le: jour(-3) },
    { id: "v2", publication_id: pubs[8].id, numero: 2, titre: "Reel latte art", legende: "Trois gestes pour un cœur parfait.", medias: [M.latte], cree_le: jour(-2) },
    { id: "v3", publication_id: pubs[0].id, numero: 1, titre: "Le bouquet de saison", legende: pubs[0].legende, medias: [M.bouquet, M.fleur, M.boutique], cree_le: jour(-1, 9) }
  ];
  var taches = [
    { id: "t-1", titre: "Reporting de novembre", espace_id: E.lumiere, statut: "a-faire", echeance: jour(-1).slice(0, 10), priorite: "haute", categorie: "Autre" },
    { id: "t-2", titre: "Planning de décembre à positionner", espace_id: null, statut: "a-faire", echeance: jour(0).slice(0, 10), priorite: "moyenne", categorie: "Programmation" },
    { id: "t-3", titre: "Tirage au sort de l'Avent", espace_id: E.ondine, statut: "a-faire", echeance: jour(2).slice(0, 10), priorite: "moyenne", categorie: "Programmation" },
    { id: "t-4", titre: "Monter le reel de l'équipe", espace_id: E.ecrin, statut: "en-cours", echeance: null, priorite: "moyenne", categorie: "Créations" },
    { id: "t-5", titre: "Payer la CFE", espace_id: null, statut: "a-faire", echeance: jour(5).slice(0, 10), priorite: "haute", categorie: "Autre" }
  ];
  // Rendez-vous de Lili (démonstration)
  var rendezVous = [
    { id: "rdv-1", espace_id: E.ondine, titre: "Point mensuel avec Inès", debut: jour(2, 15), fin: jour(2, 16), lieu: "Visio", notes: "Bilan de novembre, idées pour les fêtes.", partage: true },
    { id: "rdv-2", espace_id: E.lumiere, titre: "Shooting latte art", debut: jour(1, 9), fin: jour(1, 11), lieu: "Café Lumière, Lille", notes: "" },
    { id: "rdv-3", espace_id: null, titre: "Rendez-vous comptable", debut: jour(3, 14), fin: jour(3, 15), lieu: "Hem", notes: "" }
  ];
  var journal = [
    { id: 1, espace_id: E.lumiere, acteur_id: P.claire, action: "publication.statut", objet_id: pubs[8].id, details: { de: "a-valider", vers: "modifs-demandees", titre: "Reel latte art" }, visibilite: "partage", cree_le: jour(-1, 17) },
    { id: 2, espace_id: E.ondine, acteur_id: P.ines, action: "commentaire.ajoute", objet_id: pubs[1].id, details: { titre: pubs[1].titre }, visibilite: "partage", cree_le: jour(-1, 19) },
    { id: 3, espace_id: E.ecrin, acteur_id: P.sarah, action: "publication.idee", objet_id: pubs[pubs.length - 1].id, details: { titre: "Idée de la cliente : avant / après" }, visibilite: "partage", cree_le: jour(-1, 11) }
  ];
  // Étape 7 : brief, messages, rapports, veille, partenariats, temps, factures, devis, prospects (tout est fictif)
  function moisIso(n) { var d = new Date(auj); d.setDate(1); d.setMonth(d.getMonth() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-01"; }
  function jourIso(n) { var d = new Date(auj.getTime() + n * J); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  var briefs = [
    { espace_id: E.ondine, cible: "Femmes et hommes de 28 à 55 ans du quartier, qui offrent des fleurs pour une occasion ou pour eux-mêmes.", ton: "Chaleureux, poétique sans en faire trop, toujours de saison.",
      piliers: ["Le bouquet de la semaine", "Coulisses de l'atelier", "Conseils pour faire durer les fleurs", "Événements et mariages"], mots_oui: ["de saison", "cueilli", "atelier", "local"], mots_non: ["pas cher", "promo"],
      concurrents: ["@fleuriste_voisin (fictif)"], objectifs: "Faire connaître les ateliers du samedi et doubler les commandes pour la fête des mères.", visibilite: "partage", modifie_le: jour(-6) },
    { espace_id: E.lumiere, cible: "Étudiants et télétravailleurs du centre-ville.", ton: "Complice, simple, avec une pointe d'humour.", piliers: ["La boisson du moment", "L'équipe", "Le lieu"],
      mots_oui: ["fait maison", "torréfié"], mots_non: ["industriel"], concurrents: [], objectifs: "Remplir les après-midi en semaine.", visibilite: "interne", modifie_le: jour(-20) }
  ];
  var messages = [
    { id: "m1", espace_id: E.ondine, auteur_id: P.ines, contenu: "Bonjour Lili, on reçoit les pivoines jeudi : on peut les mettre en avant ce week-end ?", cree_le: jour(-1, 9, 12) },
    { id: "m2", espace_id: E.ondine, auteur_id: LILI, contenu: "Oui ! Je prépare un carrousel pour samedi matin, je vous l'envoie à valider demain.", cree_le: jour(-1, 10, 3) },
    { id: "m3", espace_id: E.lumiere, auteur_id: P.claire, contenu: "La carte de Noël est prête, je vous dépose les photos dans la médiathèque.", cree_le: jour(-2, 16, 40) }
  ];
  var rapports = [];
  // Rapports PDF du mois préparés par l'agent : le dernier attend la relecture de Lili, l'avant-dernier a été envoyé
  var rapportsMois = [
    { id: "rm1", espace_id: E.ondine, mois: moisIso(-1), mot: "Un très beau mois : les carrousels de coulisses ont porté la portée, et le reel de l'atelier a été le plus partagé. Les stories du vendredi ont moins pris : je propose de les déplacer au jeudi soir, quand vos abonnés sont le plus en ligne.", mot_agent: true, visibilite: "interne", prepare_le: jour(-2, 7), envoye_le: null, donnees: null },
    { id: "rm2", espace_id: E.ondine, mois: moisIso(-2), mot: "Un mois de rentrée solide : la communauté continue de grandir et les publications de bouquets restent vos meilleures.", mot_agent: false, visibilite: "partage", prepare_le: jour(-33, 7), envoye_le: jour(-31, 10), donnees: null }
  ];
  [[E.ondine, "instagram", 2140, 60], [E.ondine, "facebook", 880, 12], [E.lumiere, "instagram", 3510, 90], [E.sable, "linkedin", 640, 25]].forEach(function (x, k) {
    for (var i = -6; i <= -1; i++) {
      var n = i + 7;
      rapports.push({ id: "r" + k + "-" + n, espace_id: x[0], mois: moisIso(i), reseau: x[1], abonnes: x[2] + x[3] * n + (n % 2 ? 7 : -3), portee: Math.round((x[2] * 2.4) + n * 140), impressions: Math.round(x[2] * 4.1 + n * 260),
        interactions: Math.round(x[2] * .09 + n * 11), engagement: Math.round((3.1 + (n % 3) * .4) * 10) / 10, commentaire: i === -1 && x[1] !== "facebook" ? "Les carrousels de coulisses ont le mieux marché ; on continue en décembre avec deux par semaine." : null,
        visibilite: i >= -2 ? (i === -1 && k === 0 ? "interne" : "partage") : "partage", meilleures: [], source: i >= -2 ? "meta" : "saisie" });
    }
  });
  var veille = [
    { id: "v1", espace_id: E.ondine, compte: "@atelier_floral (fictif)", lien: "https://www.instagram.com/", note: "Format « avant / après » d'un bouquet en vidéo de 7 s : à tester pour les mariages.", visibilite: "interne", cree_le: jour(-3) },
    { id: "v2", espace_id: E.lumiere, compte: "@cafe_du_port (fictif)", lien: null, note: "Série « une tasse, une histoire » avec les clients habitués.", visibilite: "interne", cree_le: jour(-9) },
    // Proposés par l'agent de veille (liens et sources fictifs, adresses qui ne mènent nulle part)
    // Actus des réseaux (sans cliente, pour Lili) : fictives
    { id: "v-actus-1", espace_id: null, source: "agent", statut: "proposee", categorie: "secteur", compte: "Podcast des réseaux (fictif)", lien: "https://exemple.invalid/instagram-nouveaute",
      titre: "Instagram teste un nouvel ordre du fil pour les comptes professionnels", resume: "Instagram · Le test donne plus de place aux carrousels enregistrés : la portée vers les non-abonnés dépend davantage des enregistrements.",
      idee: "Finir les carrousels par un visuel « Enregistrez ce post » et suivre les enregistrements dans les statistiques pendant un mois. Pour : Maison Ondine, Café Lumière.", visibilite: "interne", cree_le: jour(-2, 4, 20) },
    { id: "v-actus-2", espace_id: null, source: "agent", statut: "proposee", categorie: "tendance", compte: "Magazine des créateurs (fictif)", lien: "https://exemple.invalid/tendance-tiktok",
      titre: "Le format « une journée en 10 plans » revient sur TikTok et en reels", resume: "TikTok · Des vidéos de 10 plans très courts, sur un son doux, racontent une journée de travail du matin au soir.",
      idee: "Le proposer aux commerces : la journée vue de derrière le comptoir, sans parler, texte à l'écran. Pour : Café Lumière.", visibilite: "interne", cree_le: jour(-2, 4, 20) },
    { id: "v3", espace_id: E.ondine, source: "agent", statut: "proposee", categorie: "tendance", compte: "Magazine des fleuristes (fictif)", lien: "https://exemple.invalid/fleurs-sechees-hiver",
      titre: "Les fleurs séchées reviennent pour les tables d'hiver", resume: "L'article note un retour des bouquets secs et des tons chauds pour les fêtes : pile la gamme d'hiver de l'atelier.",
      idee: "Un reel de 15 s : un bouquet sec composé en accéléré, avec « Il dure tout l'hiver » à l'écran.", visibilite: "interne", cree_le: jour(-1, 4, 20) },
    { id: "v4", espace_id: E.ondine, source: "agent", statut: "proposee", categorie: "local", compte: "Journal de la ville (fictif)", lien: "https://exemple.invalid/marche-de-noel",
      titre: "Le marché de Noël ouvre ses chalets aux artisans du quartier", resume: "Inscriptions ouvertes jusqu'à la fin du mois pour les commerçants locaux : une occasion de visibilité.",
      idee: "Une story sondage « On vous retrouve au marché de Noël ? », puis un post si l'atelier y participe.", visibilite: "interne", cree_le: jour(-1, 4, 20) },
    { id: "v5", espace_id: E.ondine, source: "agent", statut: "proposee", categorie: "inspiration", compte: "@fleuriste_exemple (fictif)", lien: "https://exemple.invalid/carrousel-entretien",
      titre: "Un carrousel « 5 gestes pour faire durer vos roses » très partagé", resume: "Format pratique, enregistré des centaines de fois : le public aime les conseils d'entretien.",
      idee: "Adapter en carrousel de 6 visuels avec les fleurs de saison de l'atelier, dernier visuel « Enregistrez ce post ».", visibilite: "interne", cree_le: jour(-1, 4, 20) },
    { id: "v6", espace_id: E.lumiere, source: "agent", statut: "proposee", categorie: "secteur", compte: "Revue des cafés (fictive)", lien: "https://exemple.invalid/boissons-hiver",
      titre: "Boissons d'hiver : les épices douces en tête des ventes", resume: "Cannelle, cardamome et chocolat chaud maison sont les plus demandés en décembre selon l'enquête.",
      idee: "Une publication « La boisson de la semaine » chaque lundi de décembre, photo de la tasse en vitrine.", visibilite: "interne", cree_le: jour(-1, 4, 20) },
    { id: "v7", espace_id: E.lumiere, source: "agent", statut: "gardee", categorie: "evenement", compte: "Office de tourisme (fictif)", lien: "https://exemple.invalid/fete-des-lumieres",
      titre: "Balade des lumières dans le centre-ville le 13 décembre", resume: "Parcours illuminé qui passe devant le port : beaucoup de passage attendu en soirée.",
      idee: "Annoncer une ouverture tardive ce soir-là, en story le jour même.", visibilite: "interne", cree_le: jour(-8, 4, 20), traitee_le: jour(-7) }
  ];
  var partenaires = [
    { id: "pa1", espace_id: E.ondine, nom: "Chloé, créatrice de bougies (fictive)", compte: "@chloe.bougies", reseau: "instagram", audience: 12400, statut: "en-discussion", contreparties: "Coffret fleurs et bougie pour la fête des mères, jeu concours commun.", visibilite: "interne", echanges: [], publications: [], cree_le: jour(-12) },
    { id: "pa2", espace_id: E.ondine, nom: "Librairie du coin (fictive)", compte: "@librairie.coin", reseau: "instagram", audience: 3100, statut: "repere", contreparties: null, visibilite: "interne", echanges: [], publications: [], cree_le: jour(-4) }
  ];
  var temps = [
    { id: "t1", espace_id: E.ondine, jour: jourIso(-1), minutes: 90, note: "Carrousel pivoines" }, { id: "t2", espace_id: E.ondine, jour: jourIso(-3), minutes: 150, note: "Shooting atelier" },
    { id: "t3", espace_id: E.ondine, jour: jourIso(-8), minutes: 60, note: "Planning de décembre" }, { id: "t4", espace_id: E.lumiere, jour: jourIso(-2), minutes: 120, note: "Reels de la carte de Noël" }
  ];
  var factures = [
    { id: "f1", espace_id: E.ondine, numero: 90, objet: "Community management", periode: "Mois précédent", lignes: [{ libelle: "Gestion des réseaux sociaux · Maison Ondine", quantite: 1, prix_ht: 650, tva: 20 }],
      total_ht: 650, total_tva: 130, total_ttc: 780, statut: "payee", date_facture: jourIso(-35), echeance: jourIso(-5), payee_le: jourIso(-12), cree_le: jour(-35) },
    { id: "f2", espace_id: E.ondine, numero: 91, objet: "Community management", periode: "Ce mois-ci", lignes: [{ libelle: "Gestion des réseaux sociaux · Maison Ondine", quantite: 1, prix_ht: 650, tva: 20 }],
      total_ht: 650, total_tva: 130, total_ttc: 780, statut: "emise", date_facture: jourIso(-4), echeance: jourIso(26), cree_le: jour(-4) },
    { id: "f3", espace_id: E.lumiere, numero: null, objet: "Community management", periode: "Ce mois-ci", lignes: [{ libelle: "Gestion des réseaux sociaux · Café Lumière", quantite: 1, prix_ht: 500, tva: 20 }],
      total_ht: 500, total_tva: 100, total_ttc: 600, statut: "brouillon", cree_le: jour(-1) }
  ];
  // Démarchage (10/12/2026) : prospects fictifs, à toutes les étapes
  var H = function (n, texte, type, canal) { return { le: jourIso(n), type: type || "envoi", canal: canal || null, texte: texte }; };
  var prospects = [
    { id: "pr1", nom: "Boulangerie Fournil (fictive)", contact: "Marc", email: "marc@fournil.exemple", source: "Recommandation d'une cliente", canal: "recommandation", priorite: "A", etape: "proposition", montant_mensuel: 450, metier: "Boulangerie", ville: "Lille",
      prochaine_action: "Relancer après la proposition", prochaine_action_le: jourIso(2), contacts: 2, dernier_contact_le: jourIso(-5), historique: [H(-15, "Ajouté (recommandation)", "ajout"), H(-14, "Premier contact envoyé par Lili (Recommandation)"), H(-9, "Étape : Rendez-vous", "etape"), H(-5, "Étape : Proposition", "etape")], cree_le: jour(-15) },
    { id: "pr2", nom: "Yoga Rivage (fictif)", contact: "Nadia", source: "Instagram", canal: "instagram", instagram: "@yoga.rivage", priorite: "B", etape: "premier-echange", montant_mensuel: 380, metier: "Studio de yoga", ville: "Villeneuve-d'Ascq",
      prochaine_action: "Proposer deux créneaux de rendez-vous", prochaine_action_le: jourIso(-1), contacts: 1, dernier_contact_le: jourIso(-6), historique: [H(-6, "Premier contact envoyé par Lili (Instagram)"), { le: jourIso(-3), type: "etape", vers: "premier-echange", texte: "Étape : En discussion" }], cree_le: jour(-6) },
    { id: "pr3", nom: "Garage Vintage (fictif)", contact: "Paul", source: "Salon", canal: "reseau", priorite: "C", etape: "pas-maintenant", metier: "Garage", ville: "Roubaix", prochaine_action: "Recontacter", prochaine_action_le: jourIso(80), contacts: 4, cree_le: jour(-40) },
    { id: "pr4", nom: "Atelier Félicie (fictif)", contact: "Félicie", canal: "instagram", instagram: "@atelier.felicie", facebook: "https://www.facebook.com/atelier.felicie.fictif", priorite: "A", etape: "contact", metier: "Institut de beauté", ville: "Marcq-en-Barœul", source: "Compte Instagram public",
      accroche: "Avant / après des poses de cils très réussis, mais dernière publication il y a 5 semaines", prochaine_action: "Relance 1", prochaine_action_le: jourIso(0), contacts: 1, dernier_contact_le: jourIso(-3),
      message: "Bonjour Félicie, je reviens vers vous après mon message de la semaine dernière. En passant devant l'institut, j'ai pensé à une idée pour la Saint-Valentin : une série de trois stories « avant / après », avec une offre à montrer en cabine. Je vous l'envoie en quelques lignes ?",
      historique: [H(-3, "Premier contact envoyé par Lili (Instagram)")], cree_le: jour(-8) },
    { id: "pr5", nom: "Galerie du Canal (fictive)", contact: "Direction du centre", canal: "linkedin", linkedin: "https://www.linkedin.com/company/exemple", priorite: "A", etape: "contact", metier: "Centre commercial", ville: "Roubaix", source: "Page LinkedIn du centre",
      accroche: "Page LinkedIn active, Instagram du centre sans stories depuis la rentrée", prochaine_action: "Message après acceptation", prochaine_action_le: jourIso(0), contacts: 1, dernier_contact_le: jourIso(-4), historique: [H(-4, "Invitation LinkedIn envoyée par Lili (LinkedIn)")], cree_le: jour(-9) },
    { id: "pr6", nom: "Maison Brunelle (fictive)", canal: "terrain", priorite: "A", etape: "a-contacter", metier: "Boulangerie qui ouvre en janvier", ville: "Lambersart", source: "Vitrine en travaux",
      accroche: "Vitrine en travaux, compte Instagram créé il y a 10 jours, aucune publication", historique: [H(-1, "Ajouté", "ajout")], cree_le: jour(-1) },
    { id: "pr7", nom: "Studio Nuance (fictif)", canal: "telephone", telephone: "03 20 00 00 00", priorite: "B", etape: "contact", metier: "Salon de coiffure", ville: "Croix", source: "Fiche Google",
      accroche: "4,8 sur Google avec plus de 200 avis, Instagram à 380 abonnés", prochaine_action: "Relance 1", prochaine_action_le: jourIso(-1), contacts: 1, dernier_contact_le: jourIso(-4), historique: [H(-4, "Premier contact envoyé par Lili (Téléphone)")], cree_le: jour(-10) },
    { id: "pr8", nom: "Fleurs de Cour (fictive)", canal: "instagram", instagram: "@fleursdecour", facebook: "https://www.facebook.com/fleursdecour.fictive", priorite: "B", etape: "a-contacter", metier: "Fleuriste", ville: "Lille", source: "Compte Instagram public", accroche: "Très belles compositions, publications irrégulières", cree_le: jour(-2) },
    { id: "pr9", nom: "Le Comptoir Neuf (fictif)", canal: "email", email: "contact@comptoir.exemple", site: "https://comptoir.exemple", priorite: "C", etape: "a-contacter", metier: "Restaurant", ville: "Hem", source: "Site du restaurant", accroche: "Nouvelle carte d'hiver annoncée sur le site, rien sur Instagram", cree_le: jour(-2) },
    { id: "pr10", nom: "Atelier Rosée (fictif)", canal: "terrain", priorite: "A", etape: "rendez-vous", metier: "Onglerie", ville: "Lille", prochaine_action: "Rendez-vous au salon, 10 h", prochaine_action_le: jourIso(3), contacts: 1, source: "Visite en boutique",
      diagnostic: "Ce qui marche déjà\nDes photos de poses soignées, un ton chaleureux.\n\nTrois choses à changer\n1. Publier deux fois par semaine.\n2. Montrer l'équipe.\n3. [à vérifier sur Instagram : la bio]\n\nUne idée offerte\nUne série « La pose de la semaine » chaque mardi.\n\nCe que je propose\nUn accompagnement mensuel sur Instagram.",
      historique: [H(-7, "Premier contact envoyé par Lili (Terrain)"), { le: jourIso(-2), type: "etape", vers: "rendez-vous", texte: "Étape : Rendez-vous" }], cree_le: jour(-12) },
    { id: "pr11", nom: "Cave Exemple (fictive)", canal: "email", priorite: "C", etape: "ne-plus-contacter", metier: "Caviste", ville: "Lille", source: "Site", historique: [H(-20, "Premier contact envoyé par Lili (E-mail)"), { le: jourIso(-18), type: "etape", vers: "ne-plus-contacter", texte: "Étape : Ne plus contacter" }], contacts: 1, cree_le: jour(-25) }
  ];
  var devis = [{ id: "dv1", prospect_id: "pr1", espace_id: null, numero: "D" + auj.getFullYear() + "-004", objet: "Accompagnement réseaux sociaux", lignes: [{ libelle: "Gestion des réseaux sociaux (mensuel)", quantite: 1, prix_ht: 450, tva: 20 }],
    total_ht: 450, total_tva: 90, total_ttc: 540, statut: "envoye", date_devis: jourIso(-5), valable_jusque: jourIso(25), cree_le: jour(-5) }];
  devis.push({ id: "dv2", prospect_id: null, espace_id: E.ondine, numero: "D" + auj.getFullYear() + "-005", objet: "Shooting et reels de la fête des mères", lignes: [
    { libelle: "Shooting photo en boutique (demi-journée)", quantite: 1, prix_ht: 350, tva: 20 }, { libelle: "Montage de 4 reels", quantite: 4, prix_ht: 60, tva: 20 }],
    total_ht: 590, total_tva: 118, total_ttc: 708, statut: "envoye", date_devis: jourIso(-1), valable_jusque: jourIso(29), cree_le: jour(-1) });
  var reglages = [{ cle: "entreprise", valeur: { nom: "Lili Rouzier", activite: "Community manager", adresse: "Adresse de démonstration", siret: "000 000 000 00000 (démonstration)", conditions: "Paiement à 30 jours par virement." } },
    // Les vraies signatures de mail de Lili (son identité, déjà publique ; aucune donnée client)
    { cle: "signatures", valeur: {"liste":[{"id":"s-complete","nom":"Signature complète","html":"<div style=\"padding:0 0 12px 2px\"><img class=\"sig-clair\" src=\"https://studio.lilirouzier.com/assets/marque/signature-manuscrite.png?v=3\" width=\"200\" height=\"58\" alt=\"Lili Rouzier\" style=\"display:block;width:200px;height:58px;border:0\"><div class=\"sig-sombre\" style=\"display:none;max-height:0;overflow:hidden;mso-hide:all\"><img src=\"https://studio.lilirouzier.com/assets/marque/signature-manuscrite-blanche.png?v=1\" width=\"200\" height=\"58\" alt=\"Lili Rouzier\" style=\"display:block;width:200px;height:58px;border:0\"></div></div><table cellpadding=\"0\" cellspacing=\"0\" border=\"0\" role=\"presentation\" style=\"border-collapse:collapse;color:#1E1A17\"><tr><td style=\"padding:0 18px 0 0;vertical-align:top\"><img src=\"https://studio.lilirouzier.com/assets/marque/signature-portrait.png\" width=\"88\" height=\"88\" alt=\"Lili Rouzier\" style=\"display:block;width:88px;height:88px;border:0;border-radius:50%\"></td><td style=\"padding:9px 0 0 18px;vertical-align:top;border-left:1px solid #D9C9B6\"><div style=\"font-family:Arial,Helvetica,sans-serif;font-size:10px;line-height:14px;letter-spacing:2.4px;text-transform:uppercase;color:#A9553A\">Community manager</div><div style=\"font-size:12px;line-height:12px\">&nbsp;</div><div style=\"font-family:Arial,Helvetica,sans-serif;font-size:12.5px;line-height:19px;color:#5F574F\"><a href=\"mailto:lilivergote@gmail.com\" style=\"color:#5F574F;text-decoration:none\">lilivergote@gmail.com</a><br>Hem &middot; M&eacute;tropole lilloise</div><div style=\"padding-top:9px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px\"><a href=\"https://studio.lilirouzier.com/\" style=\"color:#A9553A;text-decoration:none;font-weight:bold;letter-spacing:.3px\">Espace clients&nbsp;&rarr;</a></div></td></tr><tr><td colspan=\"2\" style=\"padding:16px 0 0 0\"><div style=\"font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:13px;line-height:18px;color:#8B8178\">Vos r&eacute;seaux, racont&eacute;s avec soin.</div></td></tr></table>"},{"id":"s-courte","nom":"Signature courte","html":"<div style=\"padding:0 0 8px 1px\"><img class=\"sig-clair\" src=\"https://studio.lilirouzier.com/assets/marque/signature-manuscrite.png?v=3\" width=\"120\" height=\"35\" alt=\"Lili Rouzier\" style=\"display:block;width:120px;height:35px;border:0\"><div class=\"sig-sombre\" style=\"display:none;max-height:0;overflow:hidden;mso-hide:all\"><img src=\"https://studio.lilirouzier.com/assets/marque/signature-manuscrite-blanche.png?v=1\" width=\"120\" height=\"35\" alt=\"Lili Rouzier\" style=\"display:block;width:120px;height:35px;border:0\"></div></div><table cellpadding=\"0\" cellspacing=\"0\" border=\"0\" role=\"presentation\" style=\"border-collapse:collapse\"><tr><td style=\"padding:0 10px 0 0;vertical-align:middle\"><img src=\"https://studio.lilirouzier.com/assets/marque/signature-portrait.png\" width=\"40\" height=\"40\" alt=\"Lili Rouzier\" style=\"display:block;width:40px;height:40px;border:0;border-radius:50%\"></td><td style=\"vertical-align:middle;border-left:1px solid #D9C9B6;padding-left:10px\"><div style=\"font-family:Arial,Helvetica,sans-serif;font-size:9.5px;line-height:13px;letter-spacing:2px;text-transform:uppercase;color:#A9553A\">Community manager</div></td></tr></table>"}],"nouveau":"s-complete","reponse":"s-courte"} }];

  return { lili: LILI, personnesDemo: P, espaces: espaces, espaces_prive: prives, comptes: comptes, personnes: personnes, membres: membres,
    medias: medias, publications: pubs, publication_medias: pm, commentaires: commentaires, versions: versions, operations: operations,
    temps_forts: tempsForts, taches: taches, rendez_vous: rendezVous, journal: journal, notes_internes: [{ id: "n1", espace_id: E.ondine, publication_id: pubs[0].id, contenu: "Inès préfère les visuels sans texte." }],
    // « Attendu » : consignes de la cliente sur ses actualités (marque fictive)
    actualite_notes: [
      { id: "an1", operation_id: "o4", espace_id: E.lumiere, auteur_id: P.claire, cree_le: jour(-3, 10, 12), contenu: "Lancement de la communication le 26 décembre.\nFACEBOOK : événement le 26/12, post le 26/12, relance le 30/12.\nINSTAGRAM : story 3 fois par semaine jusqu'au 01/01, identifier le compte du chef." },
      { id: "an2", operation_id: "o4", espace_id: E.lumiere, auteur_id: LILI, cree_le: jour(-3, 11, 40), contenu: "Bien noté. Je prépare l'événement Facebook et le post pour le 26 ; envoyez-moi le menu dès qu'il est prêt." },
      { id: "an3", operation_id: "o3", espace_id: E.lumiere, auteur_id: P.claire, cree_le: jour(-1, 17, 5), contenu: "Une story le matin de chaque atelier avec le nombre de places restantes, puis les photos des participants le midi." }],
    liens_utiles: [
      { id: "lu1", espace_id: E.ondine, titre: "Site de la boutique", adresse: "https://maison-ondine.exemple/", note: "Fictif. Horaires et adresse de la boutique.", ordre: 0, cree_le: "2026-11-02T09:00:00Z" },
      { id: "lu2", espace_id: E.ondine, titre: "Règlement du jeu de Noël", adresse: "https://maison-ondine.exemple/jeu-noel", note: "Tirage le 20 décembre. Un bouquet à gagner par semaine. Abonnement et commentaire obligatoires.", ordre: 1, cree_le: "2026-11-20T09:00:00Z" },
      { id: "lu3", espace_id: E.ondine, titre: "Dossier photos partagé", adresse: "https://drive.exemple/ondine-photos", note: null, ordre: 2, cree_le: "2026-11-25T09:00:00Z" }],
    briefs: briefs, messages: messages, rapports: rapports, rapports_mois: rapportsMois, veille: veille, partenaires: partenaires, temps: temps, factures: factures, devis: devis, prospects: prospects, reglages: reglages,
    // Compte pro de démonstration (opérations fictives)
    // Comptes Instagram et Facebook de démonstration (fictifs), déjà associés aux marques
    meta_liaison: [{ id: "m0", nom: "Lili (démonstration)", expire_le: jour(50) }],
    meta_comptes: [
      { id: "mc1", reseau: "instagram", meta_id: "1", nom: "Maison Ondine", identifiant: "maisonondine", espace_id: E.ondine },
      { id: "mc2", reseau: "facebook", meta_id: "2", nom: "Maison Ondine", espace_id: E.ondine },
      { id: "mc3", reseau: "instagram", meta_id: "3", nom: "Café Lumière", identifiant: "cafelumiere", espace_id: E.lumiere },
      { id: "mc4", reseau: "instagram", meta_id: "4", nom: "Compte à associer", identifiant: "nouvelle_cliente", espace_id: null },
      { id: "mc5", reseau: "instagram", meta_id: "5", nom: "Atelier Sans Page", identifiant: "atelier_sanspage", espace_id: null, connexion: "instagram", jeton_expire_le: jour(55) }],
    meta_application: [{ id: true, app_id: "1234567890", config_id: "987654321", ig_app_id: "1122334455" }],
    diffusions: [],
    banque_liaisons: [{ id: "b1", fournisseur: "revolut", nom: "Compte pro (démonstration)", derniere_synchro: jour(0) }],
    banque_operations: [
      { id: "o1", date: jour(-2), montant: 600, contrepartie: "Lumière & Co", reference: "Facture", libelle: "Virement reçu" },
      { id: "o2", date: jour(-4), montant: -389, contrepartie: "URSSAF", libelle: "Prélèvement URSSAF" },
      { id: "o3", date: jour(-6), montant: -23.99, contrepartie: "Logiciel de création", libelle: "Carte" },
      { id: "o4", date: jour(-9), montant: 780, contrepartie: "Ondine SARL", reference: "Facture novembre", libelle: "Virement reçu", facture_id: null },
      { id: "o5", date: jour(-11), montant: -12.5, contrepartie: "Café", libelle: "Carte" }] };
};

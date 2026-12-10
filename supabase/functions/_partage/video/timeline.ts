// Studio vidéo Reels : la timeline Shotstack d'un Reel 1080 x 1920 (10/12/2026).
// Pistes, de haut en bas (dans Shotstack, tracks[0] est au-dessus) : logo, sous-titres, carton final (texte), plans
// vidéo et fond du carton, musique. Les sous-titres et le logo restent dans les zones sûres des Reels et TikTok :
// Meta conseille de laisser libres environ 14 % en haut, 35 % en bas et 6 % sur les côtés (boutons, légende, profil).
// Propriétés reprises de la doc Shotstack (Clip, VideoAsset, ImageAsset, AudioAsset, RichTextAsset), lue le 10/12/2026 :
// https://shotstack.io/docs/guide/architecting-an-application/rich-text/ et https://shotstack.io/docs/api/api.edit.json

export const LARGEUR = 1080, HAUTEUR = 1920;
export const ZONES_SURES = { haut: 0.14, bas: 0.35, cotes: 0.06 };

export type ModeleMarque = {
  couleur: string;              // couleur d'accent de la marque (fond des sous-titres, carton)
  texte: string;                // couleur du texte des sous-titres
  police: { famille: string; url?: string | null; media_id?: string | null };
  graisse: number;
  sous_titres: { actif: boolean; position: "haut" | "milieu" | "bas"; taille: number; majuscules: boolean; fond: boolean; animation: string };
  logo: { actif: boolean; position: "haut-droite" | "haut-gauche"; taille: number; opacite: number };
  carton: { actif: boolean; titre: string; sous_titre: string; duree: number; fond: string; couleur_texte: string };
  transitions: boolean;
  volume_clips: number;         // son natif des clips (0 à 1)
  volume_musique: number;       // musique (0 à 1)
};

const COULEUR = /^#[0-9a-f]{6}$/i;
const ANIMATIONS = ["aucune", "fadeIn", "slideIn", "typewriter", "ascend", "shift"];
const borne = (x: unknown, min: number, max: number, d: number) => { const n = Number(x); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const couleur = (x: unknown, d: string) => (typeof x === "string" && COULEUR.test(x) ? x : d);
const texte = (x: unknown, max: number, d = "") => (typeof x === "string" ? x.trim().slice(0, max) : d);
// Texte affiché à l'écran : les crochets d'un « [à préciser] » ne doivent jamais apparaître dans la vidéo
// (10/12/2026 : « [Ouvert le dimanche 21 décembre] » montré tel quel). On garde le contenu, sans « à préciser : ».
export const sansCrochets = (x: string) => x.replace(/\[\s*(?:à|a) préciser\s*:?\s*/gi, "").replace(/[\[\]]/g, "").replace(/\s{2,}/g, " ").trim();

/** Modèle de départ d'une marque : sa couleur, un texte blanc, police Roboto (police par défaut de Shotstack). */
export function modeleParDefaut(couleurMarque = "#A9553A", nomMarque = ""): ModeleMarque {
  const c = couleur(couleurMarque, "#A9553A");
  return {
    couleur: c, texte: "#FFFFFF", police: { famille: "Roboto", url: null, media_id: null }, graisse: 700,
    sous_titres: { actif: true, position: "bas", taille: 62, majuscules: false, fond: true, animation: "fadeIn" },
    logo: { actif: true, position: "haut-droite", taille: 190, opacite: 0.95 },
    carton: { actif: true, titre: nomMarque || "", sous_titre: "", duree: 2.5, fond: c, couleur_texte: "#FFFFFF" },
    transitions: true, volume_clips: 1, volume_musique: 0.6,
  };
}

/** Le modèle enregistré, complété et borné (une valeur absurde reprend celle par défaut). */
export function normaliserModele(m: any, defaut: ModeleMarque): ModeleMarque {
  const x = m && typeof m === "object" ? m : {};
  const st = x.sous_titres ?? {}, lg = x.logo ?? {}, ct = x.carton ?? {}, pl = x.police ?? {};
  return {
    couleur: couleur(x.couleur, defaut.couleur),
    texte: couleur(x.texte, defaut.texte),
    police: { famille: texte(pl.famille, 80, defaut.police.famille) || defaut.police.famille, url: typeof pl.url === "string" && /^https:\/\//.test(pl.url) ? pl.url : null, media_id: typeof pl.media_id === "string" ? pl.media_id : null },
    graisse: Math.round(borne(x.graisse, 100, 900, defaut.graisse) / 100) * 100,
    sous_titres: {
      actif: st.actif !== false, position: ["haut", "milieu", "bas"].includes(st.position) ? st.position : defaut.sous_titres.position,
      taille: borne(st.taille, 28, 120, defaut.sous_titres.taille), majuscules: !!st.majuscules, fond: st.fond !== false,
      animation: ANIMATIONS.includes(st.animation) ? st.animation : defaut.sous_titres.animation,
    },
    logo: { actif: lg.actif !== false, position: lg.position === "haut-gauche" ? "haut-gauche" : "haut-droite", taille: borne(lg.taille, 80, 400, defaut.logo.taille), opacite: borne(lg.opacite, 0.2, 1, defaut.logo.opacite) },
    carton: {
      actif: ct.actif !== false, titre: texte(ct.titre, 80, defaut.carton.titre), sous_titre: texte(ct.sous_titre, 120, defaut.carton.sous_titre),
      duree: borne(ct.duree, 1, 6, defaut.carton.duree), fond: couleur(ct.fond, defaut.carton.fond), couleur_texte: couleur(ct.couleur_texte, defaut.carton.couleur_texte),
    },
    transitions: x.transitions !== false,
    volume_clips: borne(x.volume_clips, 0, 1, defaut.volume_clips),
    volume_musique: borne(x.volume_musique, 0, 1, defaut.volume_musique),
  };
}

export type PlanMonte = { url: string; duree: number; texte?: string | null; image?: boolean };   // image : brouillon en images fixes animées
export type DemandeMontage = {
  plans: PlanMonte[];
  modele: ModeleMarque;
  logoUrl?: string | null;
  musiqueUrl?: string | null;
  policeUrl?: string | null;   // adresse signée d'une police déposée dans la médiathèque (TTF ou OTF)
  brouillon: boolean;          // brouillon : 720 x 1280, plus rapide (et gratuit en environnement stage)
  callback?: string | null;
};

/** Décalage vertical (Shotstack : fraction de la hauteur, positif vers le haut) du centre des sous-titres. */
export function decalageSousTitres(position: "haut" | "milieu" | "bas"): number {
  // Centres choisis dans la zone sûre (14 % à 65 % de la hauteur) : haut à 22 %, milieu à 45 %, bas à 57 %
  const centre = position === "haut" ? 0.22 : position === "milieu" ? 0.45 : 0.57;
  return Math.round((0.5 - centre) * 1000) / 1000;
}

export function dureeTotale(d: { plans: PlanMonte[]; modele: ModeleMarque }) {
  const plans = d.plans.reduce((s, p) => s + Math.max(0.5, +p.duree || 0), 0);
  return Math.round((plans + (d.modele.carton.actif ? d.modele.carton.duree : 0)) * 100) / 100;
}

// Brouillon en images : un léger mouvement de caméra par image (Ken Burns de Shotstack), pour juger le rythme
const EFFETS_IMAGE = ["zoomInSlow", "slideLeftSlow", "zoomOutSlow", "slideRightSlow"];
export function construireEdit(d: DemandeMontage) {
  if (!d.plans.length) throw new Error("aucun plan à monter");
  const m = d.modele, plans: any[] = [], sousTitres: any[] = [], fondCarton: any[] = [], texteCarton: any[] = [], logo: any[] = [], musique: any[] = [];
  let t = 0;
  d.plans.forEach((p, i) => {
    const longueur = Math.round(Math.max(0.5, +p.duree || 0) * 100) / 100;
    const clip: any = p.image
      ? { asset: { type: "image", src: p.url }, start: t, length: longueur, fit: "cover", effect: EFFETS_IMAGE[i % EFFETS_IMAGE.length] }
      : { asset: { type: "video", src: p.url, volume: m.volume_clips }, start: t, length: longueur, fit: "cover" };
    if (m.transitions && i > 0) clip.transition = { in: "fadeFast" };
    plans.push(clip);
    const ecrit = sansCrochets(texte(p.texte, 160));
    if (m.sous_titres.actif && ecrit) {
      const st = m.sous_titres, largeur = Math.round(LARGEUR * (1 - 2 * ZONES_SURES.cotes - 0.04));
      const asset: any = {
        type: "rich-text", text: ecrit,
        font: { family: m.police.famille, size: st.taille, weight: m.graisse, color: m.texte },
        style: { lineHeight: 1.2, textTransform: st.majuscules ? "uppercase" : "none" },
        align: { horizontal: "center", vertical: "middle" },
      };
      if (st.fond) { asset.background = { color: m.couleur, opacity: 0.92, borderRadius: 18, wrap: true }; asset.padding = 22; }
      else asset.stroke = { width: 3, color: "#000000", opacity: 0.8 };
      if (st.animation !== "aucune") asset.animation = { preset: st.animation, duration: Math.min(0.6, longueur / 2) };
      sousTitres.push({ asset, start: t, length: longueur, width: largeur, height: Math.round(st.taille * 4.2), position: "center", offset: { x: 0, y: decalageSousTitres(st.position) } });
    }
    t = Math.round((t + longueur) * 100) / 100;
  });
  const finPlans = t;
  if (d.logoUrl && m.logo.actif) {
    const l = m.logo, x = (ZONES_SURES.cotes + 0.01) * (l.position === "haut-gauche" ? 1 : -1);
    logo.push({ asset: { type: "image", src: d.logoUrl }, start: 0, length: finPlans, width: l.taille, height: l.taille, fit: "contain", opacity: l.opacite,
      position: l.position === "haut-gauche" ? "topLeft" : "topRight", offset: { x: Math.round(x * 1000) / 1000, y: -(ZONES_SURES.haut - 0.04) } });
  }
  if (m.carton.actif) {
    const c = { ...m.carton };
    // Le fond : un texte vide dont le fond remplit tout le cadre (sans « wrap », le fond prend toute la boîte du clip)
    fondCarton.push({ asset: { type: "rich-text", text: " ", font: { family: m.police.famille, size: 20, color: c.fond }, background: { color: c.fond, opacity: 1 } }, start: finPlans, length: c.duree, width: LARGEUR, height: HAUTEUR, position: "center", transition: m.transitions ? { in: "fade" } : undefined });
    c.titre = sansCrochets(c.titre || ""); c.sous_titre = sansCrochets(c.sous_titre || "");
    const lignes = [c.titre, c.sous_titre].filter(Boolean);
    if (lignes.length) texteCarton.push({
      asset: { type: "rich-text", text: c.titre || c.sous_titre, font: { family: m.police.famille, size: 84, weight: m.graisse, color: c.couleur_texte }, align: { horizontal: "center", vertical: "middle" }, animation: { preset: "fadeIn", duration: 0.6 } },
      start: finPlans, length: c.duree, width: Math.round(LARGEUR * 0.84), height: 420, position: "center", offset: { x: 0, y: -0.02 },
    });
    if (c.titre && c.sous_titre) texteCarton.push({
      asset: { type: "rich-text", text: c.sous_titre, font: { family: m.police.famille, size: 46, weight: 400, color: c.couleur_texte }, align: { horizontal: "center", vertical: "top" } },
      start: finPlans, length: c.duree, width: Math.round(LARGEUR * 0.84), height: 260, position: "center", offset: { x: 0, y: -0.14 },
    });
    if (d.logoUrl) logo.push({ asset: { type: "image", src: d.logoUrl }, start: finPlans, length: c.duree, width: 360, height: 360, fit: "contain", position: "center", offset: { x: 0, y: 0.17 } });
    t = Math.round((t + c.duree) * 100) / 100;
  }
  if (d.musiqueUrl) musique.push({ asset: { type: "audio", src: d.musiqueUrl, volume: m.volume_musique, effect: "fadeInFadeOut" }, start: 0, length: t });
  // Une piste vide est refusée : on ne garde que les pistes qui ont des clips
  const tracks = [logo, sousTitres, texteCarton, plans.concat(fondCarton), musique].filter((c) => c.length).map((clips) => ({ clips: clips.map(sansVide) }));
  const policeSrc = d.policeUrl || m.police.url;
  const edit: any = {
    timeline: { background: "#000000", tracks, ...(policeSrc ? { fonts: [{ src: policeSrc }] } : {}) },
    // Brouillon et final au même format : positions et tailles sont en pixels 1080 x 1920 ; un rendu en 720 x 1280
    // coupait les textes et le titre du carton (10/12/2026, premier essai réel)
    output: { format: "mp4", size: { width: LARGEUR, height: HAUTEUR }, fps: 30, poster: { capture: Math.min(1, finPlans / 2) } },
  };
  if (d.callback) edit.callback = d.callback;
  return { edit, duree: t };
}

// Retire les clés « undefined » (Shotstack refuse une valeur nulle là où il attend un objet)
function sansVide(o: any): any {
  const r: any = {};
  for (const k of Object.keys(o)) if (o[k] !== undefined) r[k] = o[k];
  return r;
}

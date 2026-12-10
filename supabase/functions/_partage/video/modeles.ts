// Studio vidéo Reels : lecture du registre des modèles (registre.json) et traduction d'une demande du studio en
// paramètres du modèle choisi. Rien n'est écrit en dur ici : noms de champs, durées permises, résolutions et prix
// viennent du registre.
import registre from "./registre.json" with { type: "json" };
import type { DemandeVideo, ModeleImage, ModeleVideo, Qualite } from "./fournisseur.ts";

type Registre = { defauts: { brouillon: string; final: string; image: string }; videos: ModeleVideo[]; images: ModeleImage[] };
const R = registre as unknown as Registre;

export const REGISTRE = R;
export const modelesVideo = (): ModeleVideo[] => R.videos;
export const modelesImage = (): ModeleImage[] => R.images;

/** Le modèle demandé, sinon celui par défaut du mode (brouillon ou final). */
export function modeleVideo(id: string | null | undefined, mode: "brouillon" | "final" = "brouillon"): ModeleVideo {
  const m = R.videos.find((x) => x.id === id) ?? R.videos.find((x) => x.id === R.defauts[mode]) ?? R.videos[0];
  if (!m) throw new Error("registre des modèles vide");
  return m;
}
export function modeleImage(id?: string | null): ModeleImage {
  const m = R.images.find((x) => x.id === id) ?? R.images.find((x) => x.id === R.defauts.image) ?? R.images[0];
  if (!m) throw new Error("aucun modèle d'image dans le registre");
  return m;
}

/** La durée permise la plus proche de celle voulue (jamais en dessous du minimum du modèle). */
export function dureePour(m: ModeleVideo, voulue: number): number {
  const v = Number.isFinite(voulue) && voulue > 0 ? voulue : 5;
  if (m.duree.valeurs?.length) {
    const tri = [...m.duree.valeurs].sort((a, b) => a - b);
    return tri.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best), tri[0]);
  }
  const min = m.duree.min ?? 1, max = m.duree.max ?? 10;
  const d = Math.min(max, Math.max(min, v));
  return m.duree.type === "decimal" ? Math.round(d * 10) / 10 : Math.round(d);
}

export function resolutionPour(m: ModeleVideo, q: Qualite): string | null {
  return m.resolutions ? m.resolutions[q] ?? m.resolutions.final : null;
}

/** Le son sera-t-il là ? (« toujours » : oui, même si on ne l'a pas demandé ; on le coupe alors au montage) */
export const avecSon = (m: ModeleVideo, voulu: boolean) => m.son === "toujours" || (m.son === "option" && voulu);

function valeurDuree(m: ModeleVideo, d: number): unknown {
  switch (m.duree.type) {
    case "texte": return String(d);
    case "texte_s": return d + "s";
    default: return d;
  }
}

/** Le point d'accès à appeler : image vers vidéo si une image de départ est donnée et que le modèle le sait. */
export function pointPour(m: ModeleVideo, avecImage: boolean): string {
  const p = avecImage ? m.points.image ?? null : m.points.texte ?? null;
  if (!p) throw new Error(`${m.nom} ne sait pas faire ${avecImage ? "une vidéo à partir d'une image" : "une vidéo à partir d'un texte seul"}`);
  return p;
}

/** Les paramètres exacts envoyés au modèle. */
export function entreeVideo(d: DemandeVideo): Record<string, unknown> {
  const m = d.modele, c = m.champs, image = !!d.imageUrl, e: Record<string, unknown> = {};
  e[c.prompt] = d.prompt;
  if (image) {
    if (!c.image) throw new Error(`${m.nom} ne prend pas d'image de départ`);
    e[c.image] = d.imageUrl;
  }
  if (c.duree) e[c.duree] = valeurDuree(m, dureePour(m, d.duree));
  if (c.ratio && (!image || c.ratio_avec_image)) e[c.ratio] = d.ratio ?? "9:16";
  const res = resolutionPour(m, d.qualite);
  if (c.resolution && res) e[c.resolution] = res;
  if (c.son && m.son === "option") e[c.son] = !!d.son;
  if (c.seed && Number.isFinite(d.seed as number)) e[c.seed] = Math.trunc(d.seed as number);
  if (c.negatif && d.negatif) e[c.negatif] = d.negatif;
  return e;
}

export function entreeImage(m: ModeleImage, prompt: string): Record<string, unknown> {
  const e: Record<string, unknown> = { ...(m.extras ?? {}) };
  e[m.champs.prompt] = prompt;
  if (m.champs.taille && m.taille) e[m.champs.taille] = m.taille;
  return e;
}

/** Ce que la page affiche du registre (sans les noms de champs). */
export function catalogue() {
  return {
    defauts: R.defauts,
    videos: R.videos.map((m) => ({
      id: m.id, nom: m.nom, usage: m.usage, conseil: m.conseil ?? "", statut: m.statut ?? "", doc: m.doc ?? "",
      image: !!m.points.image, texte: !!m.points.texte, son: m.son, duree: m.duree, resolutions: m.resolutions, prix: m.prix,
    })),
    images: R.images.map((m) => ({ id: m.id, nom: m.nom, prix_image: m.prix_image, conseil: m.conseil ?? "", statut: m.statut ?? "" })),
  };
}

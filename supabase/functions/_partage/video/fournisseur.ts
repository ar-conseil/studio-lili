// Studio vidéo Reels : ce que tout fournisseur de vidéo IA doit savoir faire (10/12/2026).
// Le reste du studio ne parle qu'à cette interface : changer de fournisseur (fal aujourd'hui, un autre demain) ou de
// modèle ne touche ni la fonction « video » ni la page. Leçon de 2026 : l'API Sora a fermé, aucun fournisseur unique.
//
// Ce fichier et ses voisins (modeles.ts, couts.ts, fal.ts, shotstack.ts, timeline.ts) n'utilisent que fetch et
// WebCrypto : ils tournent dans les fonctions Supabase (Deno) comme dans les tests (node --test, outils/tests-video/).

/** Une entrée du registre (registre.json, liste « videos »). */
export type ModeleVideo = {
  id: string;
  nom: string;
  fournisseur: string;
  points: { texte?: string | null; image?: string | null };
  duree: { min?: number; max?: number; valeurs?: number[]; type: "entier" | "decimal" | "texte" | "texte_s" };
  champs: {
    prompt: string; image?: string; duree?: string; ratio?: string; ratio_avec_image?: boolean;
    resolution?: string; son?: string; seed?: string; negatif?: string;
  };
  resolutions: { brouillon: string; final: string; haute: string } | null;
  son: "toujours" | "option" | "non";
  prix: Record<string, { sans_son: number; avec_son: number }>;
  usage: string;
  conseil?: string;
  statut?: string;
  doc?: string;
};

/** Une entrée du registre (liste « images ») : l'image de départ d'un plan. */
export type ModeleImage = {
  id: string; nom: string; fournisseur: string; point: string;
  champs: { prompt: string; taille?: string };
  taille?: Record<string, unknown>;
  extras?: Record<string, unknown>;
  prix_image: number;
  statut?: string; doc?: string; conseil?: string;
};

/** « brouillon » : résolution réduite ; « final » : résolution normale ; « haute » : la meilleure du modèle. */
export type Qualite = "brouillon" | "final" | "haute";

/** Ce que le studio demande, quel que soit le fournisseur. */
export type DemandeVideo = {
  modele: ModeleVideo;
  prompt: string;
  duree: number;            // secondes voulues (ajustées aux durées permises par dureePour)
  imageUrl?: string | null; // image de départ : image vers vidéo
  son: boolean;             // son natif voulu (sans effet sur un modèle dont le son est « toujours » là)
  qualite: Qualite;
  seed?: number | null;
  negatif?: string | null;
  ratio?: string;           // 9:16 par défaut
};

export type DemandeImage = { modele: ModeleImage; prompt: string };

/** Une demande partie chez le fournisseur : de quoi la suivre, l'annuler et la reprendre. */
export type Soumission = {
  requeteId: string;
  point: string;
  statusUrl?: string | null;
  responseUrl?: string | null;
  cancelUrl?: string | null;
};

export type Etat = {
  etat: "en-file" | "en-cours" | "fini" | "echec";
  position?: number | null;
  erreur?: string | null;
};

export type Resultat = {
  url: string;              // adresse du fichier chez le fournisseur (elle expire : à rapatrier tout de suite)
  type?: string | null;
  taille?: number | null;
  seed?: number | null;
  brut?: unknown;
};

export interface VideoGenerationProvider {
  readonly nom: string;
  submit(d: DemandeVideo, o?: { webhook?: string | null }): Promise<Soumission>;
  submitImage(d: DemandeImage, o?: { webhook?: string | null }): Promise<Soumission>;
  getStatus(s: Soumission): Promise<Etat>;
  getResult(s: Soumission): Promise<Resultat>;
  cancel(s: Soumission): Promise<boolean>;
  estimateCost(d: DemandeVideo): number;
}

/** Erreur d'un fournisseur : `definitive` = inutile de réessayer (clé refusée, demande invalide, refus de contenu). */
export class ErreurFournisseur extends Error {
  statut: number;
  definitive: boolean;
  constructor(message: string, statut = 0, definitive = false) {
    super(message);
    this.statut = statut;
    this.definitive = definitive;
  }
}

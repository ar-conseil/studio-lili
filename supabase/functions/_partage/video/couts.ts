// Studio vidéo Reels : coûts estimés AVANT chaque lancement et plafonds de dépense (10/12/2026).
// fal et Shotstack ne renvoient pas le prix d'une demande : le coût noté est calculé d'après le tarif du registre
// (prix par seconde produite) et le tarif public de Shotstack. Le vrai montant facturé se lit dans leurs consoles.
import type { ModeleImage, ModeleVideo, Qualite } from "./fournisseur.ts";
import { avecSon, dureePour, resolutionPour } from "./modeles.ts";

/** Prix d'une seconde de vidéo pour ce modèle, cette qualité et ce choix de son. */
export function prixSeconde(m: ModeleVideo, q: Qualite, son: boolean): number {
  const res = resolutionPour(m, q);
  const grille = (res && m.prix[res]) || m.prix.tout || Object.values(m.prix)[0];
  if (!grille) throw new Error(`pas de prix pour ${m.nom}`);
  return avecSon(m, son) ? grille.avec_son : grille.sans_son;
}

export function estimerClip(m: ModeleVideo, duree: number, q: Qualite, son: boolean): number {
  return arrondi(prixSeconde(m, q, son) * dureePour(m, duree));
}
export const estimerImage = (m: ModeleImage) => arrondi(m.prix_image);

// Shotstack (tarif public, décembre 2026) : environnement « stage » gratuit avec filigrane ; « v1 » : 0,20 $ la minute
// en paiement à l'usage (moins cher avec un abonnement). Arrondi à la minute entamée, par prudence.
export const SHOTSTACK_MINUTE = 0.20;
export function estimerMontage(dureeSecondes: number, environnement: "stage" | "v1", prixMinute = SHOTSTACK_MINUTE): number {
  if (environnement === "stage") return 0;
  return arrondi(Math.max(1, Math.ceil(dureeSecondes / 60)) * prixMinute);
}

export const arrondi = (x: number) => Math.round((Number(x) || 0) * 10000) / 10000;

export type Plafonds = { reel: number; jour: number; mois: number };
export const PLAFONDS_DEFAUT: Plafonds = { reel: 5, jour: 10, mois: 20 };

/** Plafonds lus dans reglages.agents.video, bornés (une valeur absurde reprend celle par défaut). */
export function lirePlafonds(r: unknown): Plafonds {
  const v = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
  const lire = (x: unknown, d: number, max: number) => { const n = Number(x); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : d; };
  return { reel: lire(v.plafond_reel, PLAFONDS_DEFAUT.reel, 100), jour: lire(v.plafond_jour, PLAFONDS_DEFAUT.jour, 200), mois: lire(v.plafond_mois, PLAFONDS_DEFAUT.mois, 1000) };
}

export type Depenses = { reel: number; jour: number; mois: number };

/** null si la dépense prévue passe sous les trois plafonds ; sinon la phrase qui explique le blocage. */
export function depassement(d: Depenses, ajout: number, p: Plafonds): string | null {
  const f = (x: number) => x.toFixed(2).replace(".", ",") + " $";
  if (d.reel + ajout > p.reel + 1e-9) return `Plafond par Reel atteint : ${f(d.reel)} déjà dépensés sur ce Reel, ${f(ajout)} prévus, pour ${f(p.reel)} au plus. Relevez-le dans Réglages › Agents, carte « Les Reels IA ».`;
  if (d.jour + ajout > p.jour + 1e-9) return `Plafond du jour atteint : ${f(d.jour)} dépensés aujourd'hui, ${f(ajout)} prévus, pour ${f(p.jour)} au plus. Il repart demain, ou relevez-le dans Réglages › Agents.`;
  if (d.mois + ajout > p.mois + 1e-9) return `Plafond du mois atteint : ${f(d.mois)} dépensés ce mois-ci, ${f(ajout)} prévus, pour ${f(p.mois)} au plus. Il repart le 1er, ou relevez-le dans Réglages › Agents.`;
  return null;
}

/** Début du jour et du mois, heure de Paris, en ISO (UTC) : bornes des plafonds du jour et du mois. */
export function bornesParis(maintenant = new Date()): { jour: string; mois: string } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(maintenant).map((p) => [p.type, p.value]));
  // Décalage de Paris à cet instant (1 ou 2 heures)
  const local = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour);
  const decalage = Math.round((local - Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate(), maintenant.getUTCHours())) / 3600000);
  const jour = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day) - decalage * 3600000).toISOString();
  const mois = new Date(Date.UTC(+parts.year, +parts.month - 1, 1) - decalage * 3600000).toISOString();
  return { jour, mois };
}

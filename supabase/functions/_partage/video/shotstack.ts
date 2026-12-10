// Studio vidéo Reels : le montage par Shotstack (Edit API), 10/12/2026.
// Documentation suivie (lue le 10/12/2026) : https://shotstack.io/docs/guide/llms-full.txt et https://shotstack.io/docs/api/
//  · https://api.shotstack.io/edit/stage (gratuit, avec filigrane) et https://api.shotstack.io/edit/v1 (payant)
//  · POST {base}/render avec l'edit en JSON, puis GET {base}/render/{id} ; clé dans l'en-tête x-api-key
//  · états : queued, fetching, preprocessing, generating, rendering, saving, done, failed
//  · l'adresse rendue (url) est temporaire : la fonction « video » rapatrie le MP4 aussitôt.
import { ErreurFournisseur } from "./fournisseur.ts";

export type Environnement = "stage" | "v1";
export const SHOTSTACK = "https://api.shotstack.io/edit/";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export type EtatRendu = { etat: "en-file" | "en-cours" | "fini" | "echec"; url?: string | null; poster?: string | null; miniature?: string | null; erreur?: string | null; duree?: number | null };

export class Shotstack {
  private cle: string;
  private env: Environnement;
  private f: Fetch;
  constructor(cle: string, env: Environnement, o: { fetch?: Fetch } = {}) {
    if (!cle) throw new ErreurFournisseur("Clé Shotstack absente (SHOTSTACK_API_KEY)", 0, true);
    this.cle = cle;
    this.env = env === "v1" ? "v1" : "stage";
    this.f = o.fetch ?? ((u, i) => fetch(u, i));
  }
  get environnement() { return this.env; }

  private async appel(chemin: string, init: RequestInit = {}): Promise<any> {
    const r = await this.f(SHOTSTACK + this.env + chemin, { ...init, headers: { "x-api-key": this.cle, "Content-Type": "application/json", Accept: "application/json", ...(init.headers ?? {}) }, signal: AbortSignal.timeout(30_000) });
    const texte = await r.text();
    let j: any = null;
    try { j = texte ? JSON.parse(texte) : null; } catch { j = null; }
    if (!r.ok || j?.success === false) {
      const m = String(j?.response?.error ?? j?.message ?? texte ?? r.statusText).slice(0, 300);
      const definitive = r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429;
      throw new ErreurFournisseur(r.status === 401 || r.status === 403 ? `Shotstack refuse la clé (environnement ${this.env}) : vérifiez ${this.env === "stage" ? "SHOTSTACK_STAGE_KEY (clé Sandbox)" : "SHOTSTACK_API_KEY (clé Production)"}.` : r.status === 402 ? "Shotstack : crédit épuisé." : "Shotstack : " + m, r.status, definitive);
    }
    return j;
  }

  /** Lance le rendu ; rend l'identifiant Shotstack. */
  async rendre(edit: unknown): Promise<string> {
    const j = await this.appel("/render", { method: "POST", body: JSON.stringify(edit) });
    const id = j?.response?.id ?? j?.id;
    if (!id) throw new ErreurFournisseur("Shotstack n'a pas rendu d'identifiant de rendu", 0, false);
    return String(id);
  }

  async etat(id: string): Promise<EtatRendu> {
    const j = await this.appel("/render/" + encodeURIComponent(id));
    return lireRendu(j?.response ?? j);
  }
}

export function lireRendu(r: any): EtatRendu {
  const st = String(r?.status ?? "");
  if (st === "done") return { etat: "fini", url: r.url ?? null, poster: r.poster ?? null, miniature: r.thumbnail ?? null, duree: Number.isFinite(+r.duration) ? +r.duration : null };
  if (st === "failed") return { etat: "echec", erreur: String(r.error ?? "rendu refusé par Shotstack").slice(0, 300) };
  if (st === "queued") return { etat: "en-file" };
  if (["fetching", "preprocessing", "generating", "rendering", "saving"].includes(st)) return { etat: "en-cours" };
  return { etat: "echec", erreur: "état inconnu chez Shotstack : " + (st || "vide") };
}

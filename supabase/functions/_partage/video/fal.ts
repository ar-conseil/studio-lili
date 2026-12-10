// Studio vidéo Reels : l'adaptateur fal.ai (10/12/2026). Une seule API pour tous les modèles du registre.
// Documentation suivie (lue le 10/12/2026) :
//  · file d'attente : https://fal.ai/docs/documentation/model-apis/inference/queue.md
//      envoi  POST https://queue.fal.run/{point}            (en-tête Authorization: Key <FAL_KEY>)
//      suivi  GET  …/{propriétaire}/{appli}/requests/{id}/status, résultat GET …/requests/{id}, annulation PUT …/cancel
//      (utiliser de préférence les adresses rendues à l'envoi : status_url, response_url, cancel_url)
//      états : IN_QUEUE, IN_PROGRESS, COMPLETED (avec `error` en cas d'échec)
//  · webhooks : https://fal.ai/docs/documentation/model-apis/inference/webhooks.md
//      paramètre fal_webhook à l'envoi ; signature Ed25519, clés publiques https://rest.fal.ai/.well-known/jwks.json
//  · les fichiers rendus (https://v3.fal.media/…) expirent : la fonction « video » les rapatrie aussitôt.
import type { DemandeImage, DemandeVideo, Etat, Resultat, Soumission, VideoGenerationProvider } from "./fournisseur.ts";
import { ErreurFournisseur } from "./fournisseur.ts";
import { entreeImage, entreeVideo, pointPour } from "./modeles.ts";
import { estimerClip } from "./couts.ts";

export const FAL_FILE = "https://queue.fal.run";
export const FAL_JWKS = "https://rest.fal.ai/.well-known/jwks.json";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

// Le suivi se fait sur « propriétaire/appli » seulement (ex. fal-ai/kling-video pour fal-ai/kling-video/v3/…) :
// la doc précise que le chemin complet renvoie 405.
export const appliDe = (point: string) => point.split("/").slice(0, 2).join("/");

export class FalProvider implements VideoGenerationProvider {
  readonly nom = "fal";
  private cle: string;
  private f: Fetch;
  private delai: number;
  constructor(cle: string, o: { fetch?: Fetch; delaiMs?: number } = {}) {
    if (!cle) throw new ErreurFournisseur("Clé fal absente (FAL_KEY)", 0, true);
    this.cle = cle;
    this.f = o.fetch ?? ((u, i) => fetch(u, i));
    this.delai = o.delaiMs ?? 60_000;
  }

  private async appel(url: string, init: RequestInit = {}): Promise<any> {
    const r = await this.f(url, { ...init, headers: { Authorization: "Key " + this.cle, "Content-Type": "application/json", ...(init.headers ?? {}) }, signal: AbortSignal.timeout(this.delai) });
    const texte = await r.text();
    let j: any = null;
    try { j = texte ? JSON.parse(texte) : null; } catch { j = null; }
    if (!r.ok) {
      const m = String(j?.detail?.[0]?.msg ?? j?.detail ?? j?.error ?? j?.message ?? texte ?? r.statusText).slice(0, 300);
      // 4xx (sauf 408 et 429) : demande refusée, inutile de recommencer à l'identique
      const definitive = r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429;
      throw new ErreurFournisseur(r.status === 401 || r.status === 403 ? (/balance|locked|credit|billing/i.test(m) ? "fal : plus de crédit sur le compte (" + m + ")." : "fal refuse la clé (FAL_KEY) : vérifiez-la (" + m + ").") : r.status === 402 ? "fal : crédit épuisé sur le compte." : "fal : " + m, r.status, definitive);
    }
    return j;
  }

  private async envoyer(point: string, entree: Record<string, unknown>, webhook?: string | null): Promise<Soumission> {
    const url = FAL_FILE + "/" + point + (webhook ? "?fal_webhook=" + encodeURIComponent(webhook) : "");
    const j = await this.appel(url, { method: "POST", body: JSON.stringify(entree) });
    if (!j?.request_id) throw new ErreurFournisseur("fal n'a pas rendu d'identifiant de demande", 0, false);
    return { requeteId: String(j.request_id), point, statusUrl: j.status_url ?? null, responseUrl: j.response_url ?? null, cancelUrl: j.cancel_url ?? null };
  }

  submit(d: DemandeVideo, o: { webhook?: string | null } = {}) {
    return this.envoyer(pointPour(d.modele, !!d.imageUrl), entreeVideo(d), o.webhook);
  }
  submitImage(d: DemandeImage, o: { webhook?: string | null } = {}) {
    return this.envoyer(d.modele.point, entreeImage(d.modele, d.prompt), o.webhook);
  }

  private base(s: Soumission) { return FAL_FILE + "/" + appliDe(s.point) + "/requests/" + encodeURIComponent(s.requeteId); }

  async getStatus(s: Soumission): Promise<Etat> {
    const j = await this.appel(s.statusUrl || this.base(s) + "/status");
    return lireEtat(j);
  }

  async getResult(s: Soumission): Promise<Resultat> {
    const j = await this.appel(s.responseUrl || this.base(s));
    return lireResultat(j);
  }

  async cancel(s: Soumission): Promise<boolean> {
    try {
      await this.appel(s.cancelUrl || this.base(s) + "/cancel", { method: "PUT" });
      return true;
    } catch (e) {
      // 400 ALREADY_COMPLETED ou 404 : rien à annuler
      if (e instanceof ErreurFournisseur && (e.statut === 400 || e.statut === 404)) return false;
      throw e;
    }
  }

  estimateCost(d: DemandeVideo) { return estimerClip(d.modele, d.duree, d.qualite, d.son); }
}

export function lireEtat(j: any): Etat {
  const st = String(j?.status ?? "");
  if (j?.error) return { etat: "echec", erreur: String(j.error_type ? j.error_type + " : " + j.error : j.error).slice(0, 300) };
  if (st === "IN_QUEUE") return { etat: "en-file", position: Number.isFinite(+j.queue_position) ? +j.queue_position : null };
  if (st === "IN_PROGRESS") return { etat: "en-cours" };
  if (st === "COMPLETED") return { etat: "fini" };
  return { etat: "echec", erreur: "état inconnu chez fal : " + (st || "vide") };
}

/** Le fichier rendu : vidéo (video.url) ou image (images[0].url), selon le modèle. */
export function lireResultat(j: any): Resultat {
  const v = j?.video ?? (Array.isArray(j?.images) ? j.images[0] : null) ?? j?.image ?? null;
  const url = typeof v === "string" ? v : v?.url;
  if (!url || !/^https:\/\//.test(url)) throw new ErreurFournisseur("fal n'a pas rendu de fichier" + (j?.detail ? " : " + String(JSON.stringify(j.detail)).slice(0, 200) : ""), 0, false);
  return { url, type: v?.content_type ?? null, taille: Number.isFinite(+v?.file_size) ? +v.file_size : null, seed: Number.isFinite(+j?.seed) ? +j.seed : null, brut: j };
}

// ---------- Webhook : vérification de la signature (doc fal, « Signature verification ») ----------
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
const deHex = (h: string) => { const t = h.match(/../g) ?? []; return new Uint8Array(t.map((x) => parseInt(x, 16))); };

/**
 * Vrai si le corps reçu vient bien de fal. `cles` = liste « keys » du JWKS de fal (Ed25519, champ x en base64url).
 * Message signé : request_id, user_id, horodatage et empreinte SHA-256 (hex) du corps brut, séparés par des retours à
 * la ligne ; horodatage à plus ou moins 5 minutes.
 */
export async function verifierWebhookFal(entetes: Headers, corpsBrut: Uint8Array, cles: { x?: string; kty?: string; crv?: string }[], maintenant = Date.now()): Promise<boolean> {
  const id = entetes.get("x-fal-webhook-request-id"), user = entetes.get("x-fal-webhook-user-id"),
    ts = entetes.get("x-fal-webhook-timestamp"), sig = entetes.get("x-fal-webhook-signature");
  if (!id || !user || !ts || !sig || !/^[0-9a-f]+$/i.test(sig)) return false;
  if (!Number.isFinite(+ts) || Math.abs(maintenant / 1000 - +ts) > 300) return false;
  const empreinte = hex(await crypto.subtle.digest("SHA-256", corpsBrut));
  const message = new TextEncoder().encode([id, user, ts, empreinte].join("\n"));
  const signature = deHex(sig);
  for (const k of cles ?? []) {
    if (!k?.x) continue;
    try {
      const cle = await crypto.subtle.importKey("jwk", { kty: "OKP", crv: "Ed25519", x: k.x }, { name: "Ed25519" }, false, ["verify"]);
      if (await crypto.subtle.verify({ name: "Ed25519" }, cle, signature, message)) return true;
    } catch { /* clé illisible : on essaie la suivante */ }
  }
  return false;
}

// Clés publiques de fal, gardées 12 heures au plus (la doc demande 24 h au plus)
let jwks: { cles: any[]; lu: number } | null = null;
export async function clesFal(f: Fetch = (u, i) => fetch(u, i), maintenant = Date.now()): Promise<any[]> {
  if (jwks && maintenant - jwks.lu < 12 * 3600_000) return jwks.cles;
  const r = await f(FAL_JWKS, { signal: AbortSignal.timeout(10_000) });
  const j = await r.json().catch(() => ({}));
  const cles = Array.isArray(j?.keys) ? j.keys : [];
  if (cles.length) jwks = { cles, lu: maintenant };
  return cles;
}

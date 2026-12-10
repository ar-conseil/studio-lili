// deno-lint-ignore-file no-explicit-any
// Studio vidéo Reels (10/12/2026, demande d'Antonin) : brief -> storyboard -> un clip IA par plan -> montage aux
// couleurs de la marque -> MP4 prêt à publier. Voir docs/studio-video.md.
//  · Storyboard : Claude (agent « video », Sonnet, dans le plafond IA de 20 $ du studio). Sans clé, Lili écrit les
//    prompts à la main.
//  · Clips et images de départ : fal.ai, derrière l'interface VideoGenerationProvider (_partage/video/fournisseur.ts) ;
//    modèles et prix dans le registre (_partage/video/registre.json).
//  · Montage : Shotstack (environnement « stage » gratuit avec filigrane pour les brouillons ; SHOTSTACK_ENV pour le final).
//  · Tout fichier rendu par un fournisseur est rapatrié aussitôt dans la médiathèque de la cliente (dossier « Reels IA »,
//    Lili seule) : leurs adresses expirent.
//  · Suivi : webhook de fal (signature Ed25519 vérifiée) et retour de Shotstack, plus une relève chaque minute (tâche
//    planifiée « video ») qui sert de filet : délai maximal par demande, essais limités, jamais de demande bloquée.
//  · Plafonds (reglages.agents.video) : par Reel, par jour, par mois, vérifiés AVANT chaque envoi payant ; chaque
//    dépense est notée au lancement dans video_depenses (coût calculé d'après le tarif du registre).
//  · Clés : FAL_KEY, SHOTSTACK_API_KEY, SHOTSTACK_ENV (stage | v1) : secrets Supabase posés par outils/deployer.sh
//    depuis ~/.lili/fal.env et ~/.lili/shotstack.env, jamais dans le dépôt ni dans le navigateur.
//
//  Appels de Lili (avec son code) : { action, ... }
//    etat | creer | storyboard | modifier | estimer | image | lancer | regenerer | annuler | relever | monter | supprimer
//    brouillon (tout d'un clic : plans, clips, montage) | corriger (une correction écrite) | finaliser (version finale)
//  Mode automatique (brief.auto, 10/12/2026, demande d'Antonin : « je ne veux pas faire de montage moi-même ») : dès que
//  tous les clips sont faits, le Reel se monte seul (montage), avec la musique choisie (brief.musique).
//  Brouillon en images (brief.esquisse, même jour : « combien pour un Reel ? ») : une image fixe par plan (Seedream,
//  0,03 $) montée avec un léger mouvement ; la version finale anime chaque image validée (image vers vidéo).
//  Tâche planifiée (clé de synchro) : { action: "relever" }
//  Retours : POST ?retour=fal (webhook signé de fal), POST ?retour=shotstack&rendu=<id>&j=<jeton>
import { appelant, base, cors, estLili, json, noterPassage, parCron, SITE } from "../_partage/commun.ts";
import { BudgetAtteint, claude } from "../_partage/ia.ts";
import { ErreurFournisseur, type ModeleVideo, type Qualite, type Soumission, type VideoGenerationProvider } from "../_partage/video/fournisseur.ts";
import { catalogue, dureePour, modeleImage, modeleVideo } from "../_partage/video/modeles.ts";
import { arrondi, bornesParis, depassement, estimerClip, estimerImage, estimerMontage, lirePlafonds } from "../_partage/video/couts.ts";
import { clesFal, FalProvider, verifierWebhookFal } from "../_partage/video/fal.ts";
import { type Environnement, Shotstack } from "../_partage/video/shotstack.ts";
import { construireEdit, dureeTotale, modeleParDefaut, normaliserModele } from "../_partage/video/timeline.ts";

const AGENT = "video";
const DOSSIER = "Reels IA";
const MAX_ESSAIS = 3;                       // un premier envoi + 2 nouveaux essais automatiques au plus
const DELAI_CLIP = 15 * 60_000;             // au-delà, la demande est annulée (puis réessayée ou marquée en échec)
const DELAI_IMAGE = 5 * 60_000;
const DELAI_RAPATRIEMENT = 10 * 60_000;
const DELAI_RENDU = 15 * 60_000;
const MAX_OCTETS = 300 * 1024 * 1024;
const EN_COURS = ["image", "en-file", "en-cours", "rapatriement"];
const URL_BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const estId = (x: unknown) => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x);

// ---------- Fournisseurs (un seul aujourd'hui : fal) ----------
function fournisseur(nom = "fal"): VideoGenerationProvider {
  if (nom !== "fal") throw new ErreurFournisseur("fournisseur inconnu : " + nom, 0, true);
  const cle = Deno.env.get("FAL_KEY");
  if (!cle) throw new ErreurFournisseur("fal.ai n'est pas encore relié au studio : la clé FAL_KEY n'est pas posée côté serveur.", 503, true);
  return new FalProvider(cle);
}
function shotstack(env: Environnement) {
  // Shotstack donne une clé par environnement : SHOTSTACK_STAGE_KEY (essais) si elle existe, sinon SHOTSTACK_API_KEY
  const cle = (env === "stage" && Deno.env.get("SHOTSTACK_STAGE_KEY")) || Deno.env.get("SHOTSTACK_API_KEY");
  if (!cle) throw new ErreurFournisseur("Shotstack n'est pas encore relié au studio : la clé SHOTSTACK_API_KEY n'est pas posée côté serveur.", 503, true);
  return new Shotstack(cle, env);
}
// Final : l'environnement réglé (v1 = sans filigrane, payant) ; brouillon : toujours stage (gratuit)
const envFinal = (): Environnement => (Deno.env.get("SHOTSTACK_ENV") === "v1" ? "v1" : "stage");
const webhookFal = () => (Deno.env.get("VIDEO_WEBHOOK") === "non" || !URL_BASE ? null : URL_BASE + "/functions/v1/video?retour=fal");

async function jeton(id: string) {
  const cle = new TextEncoder().encode(Deno.env.get("CLE_SYNCHRO") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "");
  const k = await crypto.subtle.importKey("raw", cle, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("shotstack:" + id)));
  return Array.from(s.slice(0, 16)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

// ---------- Réglages et plafonds ----------
async function reglage(db: any) {
  const { data } = await db.from("reglages").select("valeur").eq("cle", "agents").maybeSingle();
  return data?.valeur?.video ?? {};
}
async function depenses(db: any, projetId: string | null) {
  const b = bornesParis();
  const [{ data: mois }, { data: reel }] = await Promise.all([
    db.from("video_depenses").select("cout, cree_le").gte("cree_le", b.mois).limit(20000),
    projetId ? db.from("video_depenses").select("cout").eq("projet_id", projetId).limit(5000) : Promise.resolve({ data: [] }),
  ]);
  const somme = (l: any[]) => arrondi((l ?? []).reduce((s, x) => s + (+x.cout || 0), 0));
  return { reel: somme(reel ?? []), jour: somme((mois ?? []).filter((x: any) => x.cree_le >= b.jour)), mois: somme(mois ?? []) };
}
async function autoriser(db: any, projetId: string | null, ajout: number) {
  const r = await reglage(db);
  if (r.actif === false) throw new ErreurFournisseur("Les Reels IA sont éteints dans Réglages › Agents.", 409, true);
  const p = lirePlafonds(r), d = await depenses(db, projetId);
  const m = depassement(d, ajout, p);
  if (m) throw new BudgetAtteint(d.mois, p.mois, m);
  return { plafonds: p, depenses: d };
}
async function noterDepense(db: any, l: { projet_id: string; plan_id?: string | null; rendu_id?: string | null; fournisseur: string; modele: string; quoi: string; cout: number }) {
  await db.from("video_depenses").insert({ ...l, cout: arrondi(l.cout) });
  const { data } = await db.from("video_depenses").select("cout").eq("projet_id", l.projet_id).limit(5000);
  await db.from("video_projets").update({ cout_total: arrondi((data ?? []).reduce((s: number, x: any) => s + (+x.cout || 0), 0)) }).eq("id", l.projet_id);
}

// ---------- Lecture ----------
async function projet(db: any, id: string) {
  const { data } = await db.from("video_projets").select("*").eq("id", id).maybeSingle();
  if (!data) throw new ErreurFournisseur("Ce Reel n'existe plus.", 404, true);
  return data;
}
async function plansDe(db: any, projetId: string) {
  const { data } = await db.from("video_plans").select("*").eq("projet_id", projetId).order("ordre");
  return data ?? [];
}
const qualiteDe = (p: any): Qualite => (p.mode === "final" ? (p.brief?.qualite === "haute" ? "haute" : "final") : "brouillon");
const modeleDuPlan = (pl: any, p: any): ModeleVideo => modeleVideo(pl.modele, p.mode === "final" ? "final" : "brouillon");
async function urlSignee(db: any, chemin: string | null | undefined, secondes = 7200) {
  if (!chemin) return null;
  const { data } = await db.storage.from("medias").createSignedUrl(chemin, secondes);
  return data?.signedUrl ?? null;
}
async function mediaChemin(db: any, id: string | null | undefined) {
  if (!estId(id)) return null;
  const { data } = await db.from("medias").select("id, chemin, espace_id, type, mime").eq("id", id).maybeSingle();
  return data;
}

// ---------- Rapatriement : fichier du fournisseur -> médiathèque de la cliente ----------
async function rapatrier(db: any, url: string, espaceId: string, nom: string, genre: "video" | "image", extra: Record<string, unknown> = {}) {
  const r = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new ErreurFournisseur("fichier du fournisseur illisible (" + r.status + ")", r.status, r.status === 404 || r.status === 410);
  const octets = new Uint8Array(await r.arrayBuffer());
  if (!octets.length || octets.length > MAX_OCTETS) throw new ErreurFournisseur("fichier vide ou trop lourd", 0, true);
  const mime = (r.headers.get("content-type") || (genre === "video" ? "video/mp4" : "image/jpeg")).split(";")[0];
  const ext = genre === "video" ? "mp4" : /png/.test(mime) ? "png" : /webp/.test(mime) ? "webp" : "jpg";
  const id = crypto.randomUUID(), chemin = `${espaceId}/${id}.${ext}`;
  const { error } = await db.storage.from("medias").upload(chemin, octets, { contentType: mime, upsert: false });
  if (error) throw new Error("dépôt dans la médiathèque : " + error.message);
  const empreinte = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", octets))).map((x) => x.toString(16).padStart(2, "0")).join("");
  const { error: e2 } = await db.from("medias").insert({ id, espace_id: espaceId, chemin, type: genre, mime, nom_fichier: nom.slice(0, 120) + "." + ext, taille: octets.length,
    dossier: DOSSIER, etiquettes: ["reels-ia"], visibilite: "interne", empreinte, ...extra });
  if (e2) { await db.storage.from("medias").remove([chemin]); throw new Error("médiathèque : " + e2.message); }
  return { id, chemin };
}
const nomFichier = (p: any, pl: any, quoi: string) => `${(p.titre || "reel").replace(/[^\p{L}\p{N} -]/gu, "").trim().slice(0, 50) || "reel"} - plan ${pl.ordre} - ${quoi}`;

// ---------- Envoi d'un plan (clip) ou de son image de départ ----------
async function envoyerClip(db: any, p: any, pl: any) {
  const m = modeleDuPlan(pl, p), q = qualiteDe(p), son = p.brief?.son !== false;
  const img = await mediaChemin(db, pl.image_media_id);
  if (pl.image_media_id && !img) throw new ErreurFournisseur("L'image de départ de ce plan n'est plus dans la médiathèque.", 400, true);
  if (img && !m.points.image) throw new ErreurFournisseur(`${m.nom} ne part pas d'une image : retirez l'image ou changez de modèle.`, 400, true);
  if (!img && !m.points.texte) throw new ErreurFournisseur(`${m.nom} a besoin d'une image de départ.`, 400, true);
  if (!String(pl.prompt || "").trim()) throw new ErreurFournisseur(`Le plan ${pl.ordre} n'a pas de consigne.`, 400, true);
  const duree = dureePour(m, +pl.duree), cout = estimerClip(m, duree, q, son);
  await autoriser(db, p.id, cout);
  const imageUrl = img ? await urlSignee(db, img.chemin, 6 * 3600) : null;
  const four = fournisseur(m.fournisseur);
  const demande = { modele: m, prompt: String(pl.prompt).slice(0, 3000), duree, imageUrl, son, qualite: q, seed: pl.seed ?? null, negatif: p.brief?.negatif || null };
  const s = await four.submit(demande, { webhook: webhookFal() });
  await noterDepense(db, { projet_id: p.id, plan_id: pl.id, fournisseur: m.fournisseur, modele: m.id, quoi: "clip", cout });
  const details = { ...(pl.details ?? {}), suivi: { statusUrl: s.statusUrl, responseUrl: s.responseUrl, cancelUrl: s.cancelUrl }, qualite: q, son, duree_envoyee: duree, image: !!img };
  await db.from("video_plans").update({ statut: "en-file", fournisseur: m.fournisseur, point: s.point, requete_id: s.requeteId, modele: m.id, details, erreur: null,
    tentatives: (+pl.tentatives || 0) + 1, cout: arrondi((+pl.cout || 0) + cout), lance_le: new Date().toISOString(), fini_le: null }).eq("id", pl.id);
  return cout;
}
async function envoyerImage(db: any, p: any, pl: any) {
  const mi = modeleImage(p.brief?.modele_image), cout = estimerImage(mi);
  const consigne = String(pl.prompt_image || pl.prompt || "").trim();
  if (!consigne) throw new ErreurFournisseur(`Le plan ${pl.ordre} n'a pas de description d'image.`, 400, true);
  await autoriser(db, p.id, cout);
  const s = await fournisseur(mi.fournisseur).submitImage({ modele: mi, prompt: consigne.slice(0, 3000) + ". Vertical 9:16 photograph, no text, no watermark." }, { webhook: webhookFal() });
  await noterDepense(db, { projet_id: p.id, plan_id: pl.id, fournisseur: mi.fournisseur, modele: mi.id, quoi: "image", cout });
  await db.from("video_plans").update({ statut: "image", fournisseur: mi.fournisseur, point: s.point, requete_id: s.requeteId, erreur: null,
    details: { ...(pl.details ?? {}), suivi: { statusUrl: s.statusUrl, responseUrl: s.responseUrl, cancelUrl: s.cancelUrl } },
    cout: arrondi((+pl.cout || 0) + cout), lance_le: new Date().toISOString() }).eq("id", pl.id);
  return cout;
}
const soumission = (pl: any): Soumission => ({ requeteId: pl.requete_id, point: pl.point, statusUrl: pl.details?.suivi?.statusUrl ?? null, responseUrl: pl.details?.suivi?.responseUrl ?? null, cancelUrl: pl.details?.suivi?.cancelUrl ?? null });

// Un plan qui a échoué : nouvel essai automatique si l'erreur n'est pas définitive et qu'il reste des essais
async function echecPlan(db: any, pl: any, erreur: string, definitive = false) {
  const p = await projet(db, pl.projet_id);
  const image = pl.statut === "image";
  if (!definitive && !image && (+pl.tentatives || 0) < MAX_ESSAIS) {
    try { await envoyerClip(db, p, { ...pl, erreur }); return "relance"; }
    catch (e) { erreur = erreur + " ; nouvel essai impossible : " + (e as Error).message; }
  }
  await db.from("video_plans").update({ statut: image ? "a-faire" : "echec", erreur: (image ? "Image de départ : " : "") + erreur.slice(0, 400), fini_le: new Date().toISOString() }).eq("id", pl.id);
  await majProjet(db, pl.projet_id);
  return "echec";
}

// Résultat arrivé (webhook ou relève) : on le prend d'un seul geste (statut « rapatriement ») pour ne pas le traiter deux fois
async function finirPlan(db: any, pl: any, resultat?: { url: string; seed?: number | null } | null) {
  const { data: pris } = await db.from("video_plans").update({ statut: "rapatriement", details: { ...(pl.details ?? {}), etape_avant: pl.statut } })
    .eq("id", pl.id).in("statut", ["image", "en-file", "en-cours"]).eq("requete_id", pl.requete_id).select("*");
  if (!pris?.length) return "deja";
  const image = pl.statut === "image";
  try {
    const p = await projet(db, pl.projet_id);
    const r = resultat ?? await fournisseur(pl.fournisseur || "fal").getResult(soumission(pl));
    const m = await rapatrier(db, r.url, p.espace_id, nomFichier(p, pl, image ? "image" : "clip"), image ? "image" : "video",
      image ? { largeur: 1080, hauteur: 1920 } : { duree: +pl.details?.duree_envoyee || +pl.duree || null });
    const maj: any = image
      ? { statut: "a-faire", image_media_id: m.id, erreur: null, fini_le: new Date().toISOString() }
      : { statut: "fini", media_id: m.id, seed: Number.isFinite(r.seed as number) ? r.seed : pl.seed, erreur: null, fini_le: new Date().toISOString(),
          details: { ...(pl.details ?? {}), anciens: [...(pl.details?.anciens ?? []), ...(pl.media_id ? [pl.media_id] : [])].slice(-10) } };
    await db.from("video_plans").update(maj).eq("id", pl.id);
    await majProjet(db, pl.projet_id);
    return "fini";
  } catch (e) {
    const d = e instanceof ErreurFournisseur && e.definitive;
    await db.from("video_plans").update({ statut: image ? "image" : "en-cours" }).eq("id", pl.id);
    if (d) return await echecPlan(db, { ...pl }, (e as Error).message, true);
    console.error("rapatriement", (e as Error).message);
    return "plus-tard";
  }
}

async function majProjet(db: any, projetId: string) {
  const [{ data: pls }, { data: p }] = await Promise.all([db.from("video_plans").select("statut, ordre, erreur, image_media_id").eq("projet_id", projetId), db.from("video_projets").select("*").eq("id", projetId).maybeSingle()]);
  if (!p || ["montage", "livre"].includes(p.statut)) return;
  const l = pls ?? [];
  const esquisse = enEsquisse(p);
  const pret = (x: any) => (esquisse ? !!x.image_media_id : x.statut === "fini");
  const statut = l.some((x: any) => EN_COURS.includes(x.statut)) ? "generation" : l.length && l.every(pret) ? "plans-prets" : l.length ? "storyboard" : "brief";
  if (statut !== p.statut) {
    // On ne prend la main qu'une fois : deux retours de fal simultanés ne lancent pas deux montages
    const { data: pris } = await db.from("video_projets").update({ statut }).eq("id", projetId).eq("statut", p.statut).select("id");
    if (!pris?.length) return;
  }
  if (!p.brief?.auto || statut === "generation") return;
  if (statut === "plans-prets") {
    try { await monter(db, { ...p, statut }, {}); }
    catch (e) { await db.from("video_projets").update({ erreur: "Montage automatique : " + (e as Error).message.slice(0, 250) }).eq("id", projetId); }
  } else if (statut === "storyboard") {
    const rate = l.filter((x: any) => !pret(x) && (x.statut === "echec" || x.erreur)).map((x: any) => `plan ${x.ordre}${x.erreur ? " (" + String(x.erreur).slice(0, 120) + ")" : ""}`);
    if (rate.length) await db.from("video_projets").update({ erreur: "Le Reel n'a pas pu être monté : " + rate.join(", ") + ". Écrivez une correction ou relancez ce plan." }).eq("id", projetId);
  }
}

// ---------- La relève : suit les demandes en cours, rapatrie, applique les délais ----------
async function relever(db: any, projetId: string | null = null, max = 12) {
  let q = db.from("video_plans").select("*").in("statut", EN_COURS).order("lance_le").limit(60);
  if (projetId) q = q.eq("projet_id", projetId);
  const { data: plans } = await q;
  const bilan: Record<string, number> = {};
  const compter = (k: string) => (bilan[k] = (bilan[k] || 0) + 1);
  let traites = 0;
  for (const pl of plans ?? []) {
    if (traites >= max) break;
    const age = Date.now() - Date.parse(pl.lance_le || pl.modifie_le || pl.cree_le);
    try {
      if (pl.statut === "rapatriement") {
        // Rapatriement interrompu (fonction coupée) : on le reprend
        if (Date.now() - Date.parse(pl.modifie_le) > DELAI_RAPATRIEMENT) await db.from("video_plans").update({ statut: pl.details?.etape_avant || "en-cours" }).eq("id", pl.id);
        continue;
      }
      if (!pl.requete_id) { await echecPlan(db, pl, "demande perdue", false); compter("echec"); continue; }
      const four = fournisseur(pl.fournisseur || "fal"), s = soumission(pl);
      const e = await four.getStatus(s);
      if (e.etat === "fini") { traites++; compter(await finirPlan(db, pl)); continue; }
      if (e.etat === "echec") { traites++; compter(await echecPlan(db, pl, e.erreur || "échec chez le fournisseur")); continue; }
      if (age > (pl.statut === "image" ? DELAI_IMAGE : DELAI_CLIP)) {
        try { await four.cancel(s); } catch { /* déjà fini ou injoignable */ }
        traites++; compter(await echecPlan(db, pl, "délai dépassé (" + Math.round(age / 60000) + " min)")); continue;
      }
      if (e.etat === "en-cours" && pl.statut === "en-file") await db.from("video_plans").update({ statut: "en-cours" }).eq("id", pl.id).eq("statut", "en-file");
      compter(e.etat);
    } catch (e) {
      // Fournisseur injoignable : on réessaie à la relève suivante, jusqu'au délai
      if (e instanceof ErreurFournisseur && e.definitive) { await echecPlan(db, pl, e.message, true); compter("echec"); }
      else if (age > DELAI_CLIP + 10 * 60_000) { await echecPlan(db, pl, "fournisseur injoignable : " + (e as Error).message, true); compter("echec"); }
      else compter("injoignable");
    }
  }
  // Les rendus Shotstack
  let qr = db.from("video_rendus").select("*").in("statut", ["en-file", "en-cours", "rapatriement"]).order("lance_le").limit(20);
  if (projetId) qr = qr.eq("projet_id", projetId);
  const { data: rendus } = await qr;
  for (const r of rendus ?? []) compter("rendu-" + await releverRendu(db, r));
  return bilan;
}

async function releverRendu(db: any, r: any) {
  const age = Date.now() - Date.parse(r.lance_le || r.cree_le);
  if (r.statut === "rapatriement") {
    if (age > DELAI_RENDU + DELAI_RAPATRIEMENT) await db.from("video_rendus").update({ statut: "en-cours" }).eq("id", r.id).eq("statut", "rapatriement");
    return "rapatriement";
  }
  try {
    const e = await shotstack(r.environnement).etat(r.rendu_id);
    if (e.etat === "fini" && e.url) {
      const { data: pris } = await db.from("video_rendus").update({ statut: "rapatriement" }).eq("id", r.id).in("statut", ["en-file", "en-cours"]).select("id");
      if (!pris?.length) return "deja";
      const p = await projet(db, r.projet_id);
      try {
        const m = await rapatrier(db, e.url, p.espace_id, `${(p.titre || "reel").slice(0, 60)} - Reel ${r.environnement === "stage" ? "brouillon" : "final"}`, "video",
          { largeur: 1080, hauteur: 1920, duree: r.duree });
        // Miniature : l'image d'aperçu de Shotstack, rangée comme vignette du MP4 (apercu_chemin)
        if (e.poster) {
          try {
            const pr = await fetch(e.poster, { signal: AbortSignal.timeout(30_000) });
            if (pr.ok) {
              const ap = `${p.espace_id}/${m.id}-apercu.jpg`;
              const { error } = await db.storage.from("medias").upload(ap, new Uint8Array(await pr.arrayBuffer()), { contentType: "image/jpeg" });
              if (!error) await db.from("medias").update({ apercu_chemin: ap }).eq("id", m.id);
            }
          } catch { /* pas de miniature : le MP4 suffit */ }
        }
        await db.from("video_rendus").update({ statut: "fini", media_id: m.id, fini_le: new Date().toISOString(), erreur: null }).eq("id", r.id);
        await db.from("video_projets").update({ statut: "livre", erreur: null }).eq("id", r.projet_id);
        await noterPassage(db, AGENT, new Date(r.lance_le || r.cree_le), `Reel monté (${r.environnement === "v1" ? "final" : "brouillon"})`, { projet: r.projet_id, cout: r.cout, duree: r.duree });
        return "fini";
      } catch (er) {
        await db.from("video_rendus").update({ statut: "en-cours" }).eq("id", r.id);
        throw er;
      }
    }
    if (e.etat === "echec") {
      await db.from("video_rendus").update({ statut: "echec", erreur: e.erreur, fini_le: new Date().toISOString() }).eq("id", r.id);
      await db.from("video_projets").update({ statut: "plans-prets", erreur: "Montage : " + e.erreur }).eq("id", r.projet_id);
      await noterPassage(db, AGENT, new Date(r.lance_le || r.cree_le), "Montage refusé par Shotstack", { projet: r.projet_id }, e.erreur);
      return "echec";
    }
    if (age > DELAI_RENDU) {
      await db.from("video_rendus").update({ statut: "echec", erreur: "délai dépassé", fini_le: new Date().toISOString() }).eq("id", r.id);
      await db.from("video_projets").update({ statut: "plans-prets", erreur: "Montage : délai dépassé, relancez-le." }).eq("id", r.projet_id);
      return "echec";
    }
    if (e.etat === "en-cours" && r.statut === "en-file") await db.from("video_rendus").update({ statut: "en-cours" }).eq("id", r.id).eq("statut", "en-file");
    return e.etat;
  } catch (e) {
    console.error("rendu", (e as Error).message);
    if (age > DELAI_RENDU + 10 * 60_000) {
      await db.from("video_rendus").update({ statut: "echec", erreur: (e as Error).message.slice(0, 300), fini_le: new Date().toISOString() }).eq("id", r.id);
      await db.from("video_projets").update({ statut: "plans-prets", erreur: "Montage : " + (e as Error).message.slice(0, 200) }).eq("id", r.projet_id);
    }
    return "injoignable";
  }
}

// ---------- Storyboard par Claude ----------
const CONSIGNES = `Tu es réalisateur de Reels Instagram et TikTok pour une community manager française. À partir du brief,
tu découpes le Reel en plans. Pour chaque plan :
- "prompt" : la consigne vidéo, EN ANGLAIS, pour un modèle de génération vidéo (une seule scène continue) : sujet, action
  précise, mouvement de caméra, lumière, ambiance, style (photoréaliste sauf demande contraire), cadrage vertical 9:16.
  Jamais de texte, de logo ni de sous-titre dans l'image (ils sont ajoutés au montage). Pas de marque réelle ni de
  personne célèbre. 40 à 90 mots.
- "prompt_image" : la même scène en image fixe (première image du plan), EN ANGLAIS, 25 à 60 mots.
- "texte_ecran" : le sous-titre incrusté, EN FRANÇAIS, 8 mots au plus, ou "" si le plan n'en a pas besoin.
- "duree" : en secondes, parmi les durées permises du modèle ; le total des plans doit approcher la durée visée
  (le carton final de fin, environ 2,5 s, s'ajoute).
Le premier plan accroche dans la première seconde. Les plans s'enchaînent (même lumière, même palette, mêmes personnes).
Donne aussi "titre" (court, en français) et "carton" : { "titre", "sous_titre" } pour le carton final (appel à l'action).
"musique" : l'identifiant d'un morceau de la liste "musiques" qui va avec le sujet et le ton, ou "aucune" si le son des
clips suffit (ou si le brief demande pas de musique).
Réponds seulement par l'objet JSON.`;
const SCHEMA = {
  type: "object", additionalProperties: false, required: ["titre", "plans", "carton", "musique"],
  properties: {
    titre: { type: "string" }, musique: { type: "string" },
    carton: { type: "object", additionalProperties: false, required: ["titre", "sous_titre"], properties: { titre: { type: "string" }, sous_titre: { type: "string" } } },
    plans: { type: "array", items: { type: "object", additionalProperties: false, required: ["prompt", "prompt_image", "texte_ecran", "duree"],
      properties: { prompt: { type: "string" }, prompt_image: { type: "string" }, texte_ecran: { type: "string" }, duree: { type: "number" } } } },
  },
};

async function storyboard(db: any, p: any) {
  if (!Deno.env.get("ANTHROPIC_API_KEY")) throw new ErreurFournisseur("Claude n'est pas relié : écrivez les prompts à la main (bouton « Ajouter un plan »).", 503, true);
  const debut = new Date();
  const [{ data: e }, { data: br }] = await Promise.all([
    db.from("espaces").select("nom, metier").eq("id", p.espace_id).maybeSingle(),
    db.from("briefs").select("cible, ton, piliers, mots_oui, mots_non, objectifs").eq("espace_id", p.espace_id).maybeSingle(),
  ]);
  const m = modeleVideo(p.brief?.modele, p.mode === "final" ? "final" : "brouillon");
  const nb = Math.min(10, Math.max(1, Math.round(+p.brief?.nb_plans || 5)));
  const donnees = {
    marque: { nom: e?.nom, metier: e?.metier, brief: br ?? null },
    brief: { sujet: p.brief?.sujet, ton: p.brief?.ton, duree_visee_s: +p.brief?.duree || 30, nombre_de_plans: nb, son_natif: p.brief?.son !== false, appel_a_l_action: p.brief?.cta || null, precisions: p.brief?.details || null },
    modele_video: { nom: m.nom, durees_permises: m.duree.valeurs ?? { min: m.duree.min, max: m.duree.max }, conseil: m.conseil },
    musiques: (await musiques(db)).map((x) => ({ id: x.id, nom: x.nom, ambiance: x.ambiance })),
  };
  const appel = (format: boolean) => claude(db, AGENT, {
    max_tokens: 6000, system: CONSIGNES, output_config: { effort: "medium", ...(format ? { format: { type: "json_schema", schema: SCHEMA } } : {}) },
    messages: [{ role: "user", content: JSON.stringify(donnees) }],
  });
  let r: any;
  try { r = await appel(true); }
  catch (er) { if (!/output_config|format|schema/i.test((er as Error).message)) throw er; r = await appel(false); }
  const t = (r.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  let s: any = null;
  try { s = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { /* illisible */ }
  const plans = (Array.isArray(s?.plans) ? s.plans : []).slice(0, 10);
  if (!plans.length) { await noterPassage(db, AGENT, debut, "Storyboard illisible", { projet: p.id }, "réponse vide"); throw new ErreurFournisseur("Claude n'a pas rendu de storyboard lisible. Réessayez.", 502, false); }
  // Les plans pas encore lancés sont remplacés ; ceux qui ont un clip ou qui tournent restent
  const anciens = await plansDe(db, p.id);
  const gardes = anciens.filter((x: any) => x.media_id || EN_COURS.includes(x.statut));
  const aRetirer = anciens.filter((x: any) => !gardes.includes(x)).map((x: any) => x.id);
  if (aRetirer.length) await db.from("video_plans").delete().in("id", aRetirer);
  const depart = gardes.reduce((mx: number, x: any) => Math.max(mx, +x.ordre || 0), 0);
  await db.from("video_plans").insert(plans.map((x: any, i: number) => ({
    projet_id: p.id, ordre: depart + i + 1, prompt: String(x.prompt ?? "").slice(0, 3000), prompt_image: String(x.prompt_image ?? "").slice(0, 2000),
    texte_ecran: String(x.texte_ecran ?? "").slice(0, 160), duree: dureePour(m, +x.duree || 5), modele: m.id,
  })));
  const brief: any = { ...(p.brief ?? {}), carton: { titre: String(s?.carton?.titre ?? "").slice(0, 80), sous_titre: String(s?.carton?.sous_titre ?? "").slice(0, 120) } };
  if (!p.brief?.musique && typeof s?.musique === "string") brief.musique = await musiqueValide(db, s.musique) ?? "aucune";
  await db.from("video_projets").update({ titre: p.titre || String(s?.titre ?? "").slice(0, 120), brief, statut: "storyboard", erreur: null }).eq("id", p.id);
  await noterPassage(db, AGENT, debut, "Storyboard écrit", { projet: p.id, plans: plans.length, cout: Math.round((r._cout ?? 0) * 10000) / 10000 });
  return { plans: plans.length, cout: r._cout ?? 0 };
}

// ---------- Montage ----------
async function modeleMarque(db: any, espaceId: string) {
  const [{ data: e }, { data: vm }] = await Promise.all([
    db.from("espaces").select("nom, couleur, logo_path").eq("id", espaceId).maybeSingle(),
    db.from("video_modeles").select("modele").eq("espace_id", espaceId).maybeSingle(),
  ]);
  return { e, modele: normaliserModele(vm?.modele, modeleParDefaut(e?.couleur, e?.nom)) };
}
async function monter(db: any, p: any, b: any) {
  const esquisse = enEsquisse(p);
  const plans = (await plansDe(db, p.id)).filter((x: any) => (esquisse ? !!x.image_media_id : x.statut === "fini" && x.media_id));
  if (!plans.length) throw new ErreurFournisseur("Aucun plan prêt à monter.", 400, true);
  const { e, modele } = await modeleMarque(db, p.espace_id);
  if (p.brief?.carton) {
    if (p.brief.carton.titre) modele.carton.titre = p.brief.carton.titre;
    if (p.brief.carton.sous_titre) modele.carton.sous_titre = p.brief.carton.sous_titre;
  }
  const env: Environnement = p.mode === "final" ? envFinal() : "stage";
  const ids = plans.map((x: any) => (esquisse ? x.image_media_id : x.media_id));
  const { data: medias } = await db.from("medias").select("id, chemin, duree").in("id", ids);
  const cheminDe = new Map((medias ?? []).map((m: any) => [m.id, m]));
  const montes = [];
  for (const pl of plans) {
    const m: any = cheminDe.get(esquisse ? pl.image_media_id : pl.media_id);
    if (!m) continue;
    const url = await urlSignee(db, m.chemin, 6 * 3600);
    if (url) montes.push(esquisse ? { url, duree: +pl.duree || 5, texte: pl.texte_ecran, image: true } : { url, duree: +m.duree || +pl.details?.duree_envoyee || +pl.duree || 5, texte: pl.texte_ecran });
  }
  if (!montes.length) throw new ErreurFournisseur("Les clips de ce Reel ne sont plus dans la médiathèque.", 400, true);
  const choix = estId(b.musique_media_id) ? "media:" + b.musique_media_id : (typeof b.musique === "string" ? b.musique : p.brief?.musique);
  const musiqueUrl = await urlMusique(db, choix);
  const police = modele.police.media_id ? await mediaChemin(db, modele.police.media_id) : null;
  if (musiqueUrl && p.brief?.son === false) modele.volume_clips = 0;
  else if (musiqueUrl) modele.volume_clips = Math.min(modele.volume_clips, 0.35);   // le son des clips reste, sous la musique
  const duree = dureeTotale({ plans: montes, modele }), cout = estimerMontage(duree, env);
  await autoriser(db, p.id, cout);
  const id = crypto.randomUUID();
  const { edit } = construireEdit({
    plans: montes, modele, brouillon: p.mode !== "final",
    logoUrl: await urlSignee(db, e?.logo_path, 6 * 3600), musiqueUrl,
    policeUrl: police ? await urlSignee(db, police.chemin, 6 * 3600) : null,
    callback: URL_BASE ? `${URL_BASE}/functions/v1/video?retour=shotstack&rendu=${id}&j=${await jeton(id)}` : null,
  });
  const renduId = await shotstack(env).rendre(edit);
  await db.from("video_rendus").insert({ id, projet_id: p.id, environnement: env, statut: "en-file", rendu_id: renduId, modele, timeline: edit, duree, cout, lance_le: new Date().toISOString() });
  if (cout > 0) await noterDepense(db, { projet_id: p.id, rendu_id: id, fournisseur: "shotstack", modele: env, quoi: "montage", cout });
  await db.from("video_projets").update({ statut: "montage", erreur: null }).eq("id", p.id);
  return { rendu: id, environnement: env, cout, duree };
}

// ---------- Musiques : morceaux libres de droits du studio (assets/musiques) et sons déposés par Lili ----------
let catalogueMusiques: { id: string; nom: string; ambiance: string }[] | null = null;
async function musiques(db: any) {
  if (!catalogueMusiques) {
    try {
      const r = await fetch(SITE.replace(/\/?$/, "/") + "assets/musiques/catalogue.json", { signal: AbortSignal.timeout(8000) });
      catalogueMusiques = r.ok ? (await r.json()).map((x: any) => ({ id: String(x.id), nom: String(x.nom ?? x.titre ?? x.id), ambiance: String(x.ambiance ?? "") })) : [];
    } catch { catalogueMusiques = []; }
  }
  const { data: sons } = await db.from("medias").select("id, nom_fichier, dossier").like("mime", "audio/%").eq("dossier", "Musiques").is("corbeille_le", null).limit(40);
  return [...(catalogueMusiques ?? []), ...(sons ?? []).map((m: any) => ({ id: "media:" + m.id, nom: String(m.nom_fichier ?? "").replace(/\.[a-z0-9]+$/i, ""), ambiance: "son déposé par Lili" }))];
}
async function musiqueValide(db: any, v: unknown) {
  const x = String(v ?? "").trim();
  if (!x) return null;
  if (x === "aucune") return "aucune";
  return (await musiques(db)).some((m) => m.id === x) ? x : null;
}
async function urlMusique(db: any, v: unknown) {
  const x = String(v ?? "");
  if (!x || x === "aucune") return null;
  if (x.startsWith("media:")) { const m = await mediaChemin(db, x.slice(6)); return m ? await urlSignee(db, m.chemin, 6 * 3600) : null; }
  return /^[a-z0-9-]{2,40}$/.test(x) ? SITE.replace(/\/?$/, "/") + "assets/musiques/" + x + ".mp3" : null;
}

// ---------- Tout d'un clic, corrections écrites, version finale ----------
async function lancerPlans(db: any, p: any, vises: any[], debut: Date) {
  const q = qualiteDe(p), son = p.brief?.son !== false;
  const total = vises.reduce((s: number, pl: any) => s + estimerClip(modeleDuPlan(pl, p), +pl.duree, q, son), 0);
  await autoriser(db, p.id, total);
  let cout = 0; const erreurs: string[] = [];
  for (const pl of vises) {
    try { cout += await envoyerClip(db, p, { ...pl, tentatives: 0 }); }
    catch (e) { if (e instanceof BudgetAtteint) throw e; erreurs.push(`Plan ${pl.ordre} : ${(e as Error).message}`); await db.from("video_plans").update({ statut: "echec", erreur: (e as Error).message.slice(0, 400) }).eq("id", pl.id); }
  }
  await noterPassage(db, AGENT, debut, `${vises.length - erreurs.length} plan(s) envoyé(s) à générer`, { projet: p.id, cout: arrondi(cout), mode: p.mode }, erreurs[0] ?? null);
  return { lances: vises.length - erreurs.length, cout: arrondi(cout), erreurs };
}
const enEsquisse = (p: any) => p?.mode !== "final" && p?.brief?.esquisse === true;
async function lancerImages(db: any, p: any, vises: any[], debut: Date) {
  const mi = modeleImage(p.brief?.modele_image);
  await autoriser(db, p.id, vises.length * estimerImage(mi));
  let cout = 0; const erreurs: string[] = [];
  for (const pl of vises) {
    try { cout += await envoyerImage(db, p, pl); }
    catch (e) { if (e instanceof BudgetAtteint) throw e; erreurs.push(`Plan ${pl.ordre} : ${(e as Error).message}`); await db.from("video_plans").update({ erreur: "Image de départ : " + (e as Error).message.slice(0, 380) }).eq("id", pl.id); }
  }
  await noterPassage(db, AGENT, debut, `${vises.length - erreurs.length} image(s) de brouillon envoyée(s)`, { projet: p.id, cout: arrondi(cout) }, erreurs[0] ?? null);
  return { lances: vises.length - erreurs.length, cout: arrondi(cout), erreurs };
}
// Repasse le projet en fabrication (après un montage livré, majProjet ne touche plus au statut)
async function relancerProjet(db: any, p: any, maj: any = {}) {
  await db.from("video_projets").update({ ...maj, statut: "generation", erreur: null }).eq("id", p.id);
  return { ...p, ...maj, statut: "generation" };
}
async function coutBrouillon(db: any, p: any) {
  const plans = await plansDe(db, p.id), son = p.brief?.son !== false;
  const { modele } = await modeleMarque(db, p.espace_id);
  let cout = 0;
  for (const pl of plans) if (!pl.image_media_id && !EN_COURS.includes(pl.statut)) cout += estimerImage(modeleImage(p.brief?.modele_image));
  void son;
  return arrondi(cout + estimerMontage(dureeTotale({ plans: plans.map((x: any) => ({ url: "", duree: +x.duree })), modele }), "stage"));
}
async function brouillon(db: any, b: any) {
  const debut = new Date();
  let p: any;
  if (estId(b.projet_id)) p = await projet(db, b.projet_id);
  else {
    if (!estId(b.espace_id)) throw new ErreurFournisseur("Choisissez une cliente.", 400, true);
    const brief = lireBrief(b.brief);
    if (!brief.sujet) throw new ErreurFournisseur("Écrivez ce que vous voulez dans ce Reel.", 400, true);
    const { data, error } = await db.from("video_projets").insert({ espace_id: b.espace_id, titre: "", brief: { ...brief, auto: true, esquisse: true }, mode: "brouillon" }).select("*").single();
    if (error) throw new Error(error.message);
    p = data;
  }
  if ((await reglage(db)).actif === false) throw new ErreurFournisseur("Les Reels IA sont éteints dans Réglages › Agents.", 409, true);
  if (!(await plansDe(db, p.id)).length) { await storyboard(db, p); p = await projet(db, p.id); }
  p = await relancerProjet(db, p, { mode: "brouillon", brief: { ...(p.brief ?? {}), auto: true, esquisse: true } });
  const vises = (await plansDe(db, p.id)).filter((x: any) => !x.image_media_id && !EN_COURS.includes(x.statut));
  const r = vises.length ? await lancerImages(db, p, vises, debut) : { lances: 0, cout: 0, erreurs: [] };
  await majProjet(db, p.id);
  return { projet: await projet(db, p.id), ...r };
}

const CONSIGNES_CORRECTION = `Tu es le réalisateur d'un Reel déjà monté pour une community manager française. Elle écrit une correction.
Tu reçois le Reel actuel (plans numérotés avec leur consigne vidéo en anglais, leur texte à l'écran en français et leur
durée), le carton final, la musique et la liste des musiques possibles. Tu ne changes QUE ce que la correction demande :
chaque plan refait coûte de l'argent, un texte ou une musique presque rien.
Pour chaque plan existant, rends une entrée dans "plans" : "n" (son numéro), "texte_ecran" (nouveau texte, ou le même),
"prompt" ("" si l'image ne change pas ; sinon la nouvelle consigne vidéo complète, en anglais, 40 à 90 mots, sans texte
dans l'image), "prompt_image" ("" si l'image ne change pas ; sinon la même scène en image fixe, en anglais, 25 à 60 mots),
"duree" (0 si elle ne change pas), "retirer" (vrai pour supprimer le plan).
"nouveaux_plans" : les plans à ajouter (souvent aucun), avec "apres" (numéro du plan qu'il suit, 0 = au début),
"prompt", "prompt_image", "texte_ecran", "duree". "carton" : titre et sous-titre du carton final (les mêmes si rien ne change).
"musique" : "" si elle ne change pas, sinon un identifiant de la liste ou "aucune".
"reponse" : une ou deux phrases en français simple qui disent ce que tu as changé. Réponds seulement par l'objet JSON.`;
const SCHEMA_CORRECTION = {
  type: "object", additionalProperties: false, required: ["reponse", "plans", "nouveaux_plans", "carton", "musique"],
  properties: {
    reponse: { type: "string" }, musique: { type: "string" },
    carton: { type: "object", additionalProperties: false, required: ["titre", "sous_titre"], properties: { titre: { type: "string" }, sous_titre: { type: "string" } } },
    plans: { type: "array", items: { type: "object", additionalProperties: false, required: ["n", "texte_ecran", "prompt", "prompt_image", "duree", "retirer"],
      properties: { n: { type: "number" }, texte_ecran: { type: "string" }, prompt: { type: "string" }, prompt_image: { type: "string" }, duree: { type: "number" }, retirer: { type: "boolean" } } } },
    nouveaux_plans: { type: "array", items: { type: "object", additionalProperties: false, required: ["apres", "prompt", "prompt_image", "texte_ecran", "duree"],
      properties: { apres: { type: "number" }, prompt: { type: "string" }, prompt_image: { type: "string" }, texte_ecran: { type: "string" }, duree: { type: "number" } } } },
  },
};
async function corriger(db: any, b: any) {
  const debut = new Date();
  const p = await projet(db, b.projet_id), texte = String(b.texte ?? "").trim().slice(0, 2000);
  if (!texte) throw new ErreurFournisseur("Écrivez ce qu'il faut changer.", 400, true);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) throw new ErreurFournisseur("Claude n'est pas relié au studio.", 503, true);
  const plans = await plansDe(db, p.id);
  if (p.statut === "montage" || plans.some((x: any) => EN_COURS.includes(x.statut))) throw new ErreurFournisseur("Le Reel est encore en fabrication : attendez la fin, puis corrigez.", 409, true);
  const m = modeleVideo(p.brief?.modele, p.mode === "final" ? "final" : "brouillon"), esquisse = enEsquisse(p);
  const donnees = {
    correction: texte, sujet: p.brief?.sujet, carton: p.brief?.carton ?? null, musique: p.brief?.musique ?? "aucune",
    musiques: (await musiques(db)).map((x) => ({ id: x.id, nom: x.nom, ambiance: x.ambiance })),
    durees_permises: m.duree.valeurs ?? { min: m.duree.min, max: m.duree.max },
    plans: plans.map((x: any, i: number) => ({ n: i + 1, prompt: x.prompt, prompt_image: x.prompt_image, texte_ecran: x.texte_ecran, duree: +x.duree })),
    corrections_precedentes: (p.brief?.corrections ?? []).slice(-5).map((c: any) => c.texte),
  };
  const appel = (format: boolean) => claude(db, AGENT, {
    max_tokens: 5000, system: CONSIGNES_CORRECTION, output_config: { effort: "medium", ...(format ? { format: { type: "json_schema", schema: SCHEMA_CORRECTION } } : {}) },
    messages: [{ role: "user", content: JSON.stringify(donnees) }],
  });
  let r: any;
  try { r = await appel(true); }
  catch (er) { if (!/output_config|format|schema/i.test((er as Error).message)) throw er; r = await appel(false); }
  const t = (r.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  let c: any = null;
  try { c = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { /* illisible */ }
  if (!c || !Array.isArray(c.plans)) throw new ErreurFournisseur("Claude n'a pas compris la correction. Reformulez-la.", 502, false);
  // Appliquer
  const aRefaire: string[] = [], retires: string[] = [];
  for (const x of c.plans) {
    const pl = plans[Math.round(+x.n) - 1];
    if (!pl) continue;
    if (x.retirer) { retires.push(pl.id); continue; }
    const champs: any = {};
    if (typeof x.texte_ecran === "string" && x.texte_ecran !== pl.texte_ecran) champs.texte_ecran = x.texte_ecran.slice(0, 160);
    const nouveauPrompt = typeof x.prompt === "string" && x.prompt.trim() && x.prompt.trim() !== String(pl.prompt).trim();
    const nouvelleDuree = +x.duree > 0 && dureePour(m, +x.duree) !== +pl.duree;
    const nouvelleImage = typeof x.prompt_image === "string" && x.prompt_image.trim() && x.prompt_image.trim() !== String(pl.prompt_image ?? "").trim();
    if (nouveauPrompt) champs.prompt = x.prompt.trim().slice(0, 3000);
    if (nouvelleImage) champs.prompt_image = x.prompt_image.trim().slice(0, 2000);
    if (nouvelleDuree) champs.duree = dureePour(m, +x.duree);
    if (esquisse) {
      // En brouillon d'images, une durée qui change ne coûte rien ; une scène qui change = une image refaite (0,03 $)
      if (nouveauPrompt || nouvelleImage) { champs.image_media_id = null; champs.seed = null; if (!nouvelleImage) champs.prompt_image = ""; aRefaire.push(pl.id); }
    } else if (nouveauPrompt || nouvelleDuree) { champs.seed = null; champs.image_media_id = null; aRefaire.push(pl.id); }
    if (Object.keys(champs).length) await db.from("video_plans").update(champs).eq("id", pl.id);
  }
  if (retires.length && retires.length < plans.length) await db.from("video_plans").delete().in("id", retires);
  const ajouts = (Array.isArray(c.nouveaux_plans) ? c.nouveaux_plans : []).slice(0, 4).filter((x: any) => String(x.prompt ?? "").trim());
  if (ajouts.length) {
    // Renumérotation : chaque nouveau plan se glisse après le plan indiqué
    const ordre: any[] = plans.filter((x: any) => !retires.includes(x.id)).map((x: any) => ({ id: x.id, n: plans.indexOf(x) + 1 }));
    for (const a of ajouts) {
      const { data: neuf } = await db.from("video_plans").insert({ projet_id: p.id, ordre: 0, prompt: String(a.prompt).slice(0, 3000), prompt_image: String(a.prompt_image ?? "").slice(0, 2000), texte_ecran: String(a.texte_ecran ?? "").slice(0, 160), duree: dureePour(m, +a.duree || 5), modele: m.id }).select("id").single();
      if (!neuf) continue;
      aRefaire.push(neuf.id);
      const i = ordre.findIndex((o) => o.n === Math.round(+a.apres));
      ordre.splice(i < 0 ? (+a.apres <= 0 ? 0 : ordre.length) : i + 1, 0, { id: neuf.id, n: -1 });
    }
    for (let i = 0; i < ordre.length; i++) await db.from("video_plans").update({ ordre: i + 1 }).eq("id", ordre[i].id);
  }
  const brief: any = { ...(p.brief ?? {}), auto: true };
  if (c.carton && typeof c.carton === "object") brief.carton = { titre: String(c.carton.titre ?? "").slice(0, 80), sous_titre: String(c.carton.sous_titre ?? "").slice(0, 120) };
  const mu = await musiqueValide(db, c.musique);
  if (mu) brief.musique = mu;
  const reponse = String(c.reponse ?? "").slice(0, 600);
  brief.corrections = [...(brief.corrections ?? []), { texte, reponse, le: new Date().toISOString(), refaits: aRefaire.length }].slice(-20);
  const p2 = await relancerProjet(db, p, { brief });
  let cout = arrondi(r._cout ?? 0), lances = 0;
  if (aRefaire.length) {
    const vises = (await plansDe(db, p.id)).filter((x: any) => aRefaire.includes(x.id));
    const l = esquisse ? await lancerImages(db, p2, vises, debut) : await lancerPlans(db, p2, vises, debut);
    cout += l.cout; lances = l.lances;
  }
  await majProjet(db, p.id);
  await noterPassage(db, AGENT, debut, "Correction écrite appliquée", { projet: p.id, refaits: aRefaire.length, cout });
  return { reponse, refaits: lances, cout: arrondi(cout) };
}

async function finaliser(db: any, b: any) {
  const debut = new Date();
  const p = await projet(db, b.projet_id), plans = await plansDe(db, p.id);
  if (!plans.length) throw new ErreurFournisseur("Ce Reel n'a pas encore de plans.", 400, true);
  if (p.statut === "montage" || plans.some((x: any) => EN_COURS.includes(x.statut))) throw new ErreurFournisseur("Le Reel est encore en fabrication : attendez la fin.", 409, true);
  // Qualité choisie au clic (10/12/2026) : « haute » = 2K, « standard » = 768p ; sinon celle du brief
  const qualite = b.qualite === "haute" || b.qualite === "standard" ? b.qualite : (p.brief?.qualite === "haute" ? "haute" : "standard");
  const pf = { ...p, mode: "final", brief: { ...(p.brief ?? {}), qualite } }, son = p.brief?.son !== false;
  if (enEsquisse(p) && plans.some((x: any) => !x.image_media_id)) throw new ErreurFournisseur("Toutes les images du brouillon ne sont pas encore faites : corrigez ou attendez la fin.", 409, true);
  const { modele } = await modeleMarque(db, p.espace_id);
  const cout = arrondi(plans.reduce((s: number, pl: any) => s + estimerClip(modeleDuPlan(pl, pf), +pl.duree, qualiteDe(pf), son), 0)
    + estimerMontage(dureeTotale({ plans: plans.map((x: any) => ({ url: "", duree: +x.duree })), modele }), envFinal()));
  if (b.simuler) return { cout, qualite, filigrane: envFinal() === "stage" };
  const p2 = await relancerProjet(db, p, { mode: "final", brief: { ...(p.brief ?? {}), qualite, auto: true } });
  // Chaque image validée devient la première image de son clip : la vidéo reprend ce qui a été vu au brouillon
  const l = await lancerPlans(db, p2, plans, debut);
  await majProjet(db, p.id);
  return { ...l, filigrane: envFinal() === "stage" };
}

// ---------- Actions de Lili ----------
function lireBrief(x: any) {
  const b = x && typeof x === "object" ? x : {};
  return {
    sujet: String(b.sujet ?? "").trim().slice(0, 1500), ton: String(b.ton ?? "").trim().slice(0, 200),
    duree: [10, 15, 20, 30, 45, 60].includes(+b.duree) ? +b.duree : 15, nb_plans: Math.min(10, Math.max(1, Math.round(+b.nb_plans || 5))),
    son: b.son !== false, cta: String(b.cta ?? "").trim().slice(0, 200), details: String(b.details ?? "").trim().slice(0, 2000),
    modele: typeof b.modele === "string" ? b.modele.slice(0, 60) : null, qualite: b.qualite === "haute" ? "haute" : "standard",
    negatif: String(b.negatif ?? "").trim().slice(0, 300), ...(b.carton && typeof b.carton === "object" ? { carton: { titre: String(b.carton.titre ?? "").slice(0, 80), sous_titre: String(b.carton.sous_titre ?? "").slice(0, 120) } } : {}),
    ...(b.auto === true ? { auto: true } : {}),
    ...(b.esquisse === true ? { esquisse: true } : {}),
    ...(typeof b.musique === "string" && /^(aucune|[a-z0-9-]{2,40}|media:[0-9a-f-]{36})$/.test(b.musique) ? { musique: b.musique } : {}),
    ...(Array.isArray(b.corrections) ? { corrections: b.corrections.slice(-20) } : {}),
  };
}

async function estimer(db: any, p: any, quoi: string, ids: string[] | null) {
  const plans = await plansDe(db, p.id), q = qualiteDe(p), son = p.brief?.son !== false;
  let cout = 0;
  if (quoi === "montage") {
    const { modele } = await modeleMarque(db, p.espace_id);
    const prets = plans.filter((x: any) => x.statut === "fini");
    cout = estimerMontage(dureeTotale({ plans: prets.map((x: any) => ({ url: "", duree: +x.details?.duree_envoyee || +x.duree })), modele }), p.mode === "final" ? envFinal() : "stage");
  } else {
    const vises = plans.filter((x: any) => (ids ? ids.includes(x.id) : quoi === "images" ? !x.image_media_id : !["fini", ...EN_COURS].includes(x.statut)));
    for (const pl of vises) cout += quoi === "images" ? estimerImage(modeleImage(p.brief?.modele_image)) : estimerClip(modeleDuPlan(pl, p), +pl.duree, q, son);
  }
  const r = await reglage(db), pf = lirePlafonds(r), d = await depenses(db, p.id);
  return { cout: arrondi(cout), plafonds: pf, depenses: d, bloque: depassement(d, cout, pf) };
}

async function action(db: any, b: any) {
  const debut = new Date();
  switch (b.action) {
    case "etat": {
      const r = await reglage(db), d = await depenses(db, estId(b.projet_id) ? b.projet_id : null);
      return { pret: { fal: !!Deno.env.get("FAL_KEY"), shotstack: !!(Deno.env.get("SHOTSTACK_API_KEY") || Deno.env.get("SHOTSTACK_STAGE_KEY")), claude: !!Deno.env.get("ANTHROPIC_API_KEY") },
        shotstack_final: envFinal(), webhook: !!webhookFal(), actif: r.actif !== false, plafonds: lirePlafonds(r), depenses: d, catalogue: catalogue() };
    }
    case "creer": {
      if (!estId(b.espace_id)) throw new ErreurFournisseur("Choisissez une cliente.", 400, true);
      const brief = lireBrief(b.brief);
      if (!brief.sujet) throw new ErreurFournisseur("Écrivez le sujet du Reel.", 400, true);
      const { data, error } = await db.from("video_projets").insert({ espace_id: b.espace_id, titre: String(b.titre ?? "").slice(0, 120), brief, mode: b.mode === "final" ? "final" : "brouillon" }).select("*").single();
      if (error) throw new Error(error.message);
      return { projet: data };
    }
    case "storyboard": return await storyboard(db, await projet(db, b.projet_id));
    case "modifier": {
      const p = await projet(db, b.projet_id), maj: any = {};
      if (typeof b.titre === "string") maj.titre = b.titre.slice(0, 120);
      if (b.brief) maj.brief = { ...lireBrief({ ...p.brief, ...b.brief }), ...(p.brief?.carton && !b.brief.carton ? { carton: p.brief.carton } : {}) };
      if (b.mode === "final" || b.mode === "brouillon") maj.mode = b.mode;
      if (Object.keys(maj).length) await db.from("video_projets").update(maj).eq("id", p.id);
      const plans = await plansDe(db, p.id), parId = new Map(plans.map((x: any) => [x.id, x]));
      for (const x of Array.isArray(b.plans) ? b.plans.slice(0, 12) : []) {
        const champs: any = {};
        if (typeof x.prompt === "string") champs.prompt = x.prompt.slice(0, 3000);
        if (typeof x.prompt_image === "string") champs.prompt_image = x.prompt_image.slice(0, 2000);
        if (typeof x.texte_ecran === "string") champs.texte_ecran = x.texte_ecran.slice(0, 160);
        if (Number.isFinite(+x.duree) && +x.duree > 0) champs.duree = Math.min(20, +x.duree);
        if (Number.isFinite(+x.ordre)) champs.ordre = Math.round(+x.ordre);
        if (x.modele === null || (typeof x.modele === "string" && catalogue().videos.some((m) => m.id === x.modele))) champs.modele = x.modele;
        if (x.image_media_id === null) champs.image_media_id = null;
        else if (estId(x.image_media_id)) {
          const m = await mediaChemin(db, x.image_media_id);
          if (!m || m.espace_id !== p.espace_id || m.type !== "image") throw new ErreurFournisseur("Cette image n'est pas dans la médiathèque de la cliente.", 400, true);
          champs.image_media_id = m.id;
        }
        if (x.id && parId.has(x.id)) {
          if (EN_COURS.includes((parId.get(x.id) as any).statut)) continue;   // un plan en cours ne change pas
          if (Object.keys(champs).length) await db.from("video_plans").update(champs).eq("id", x.id);
        } else if (!x.id) {
          await db.from("video_plans").insert({ projet_id: p.id, ordre: champs.ordre ?? plans.length + 1, prompt: champs.prompt ?? "", prompt_image: champs.prompt_image ?? "", texte_ecran: champs.texte_ecran ?? "", duree: champs.duree ?? 5, modele: champs.modele ?? null, image_media_id: champs.image_media_id ?? null });
        }
      }
      const retirer = (Array.isArray(b.supprimer) ? b.supprimer : []).filter((id: string) => parId.has(id) && !EN_COURS.includes((parId.get(id) as any).statut));
      if (retirer.length) await db.from("video_plans").delete().in("id", retirer);
      await majProjet(db, p.id);
      return { ok: true };
    }
    case "estimer": return await estimer(db, await projet(db, b.projet_id), b.quoi === "montage" ? "montage" : b.quoi === "images" ? "images" : "clips", Array.isArray(b.plan_ids) ? b.plan_ids.filter(estId) : null);
    case "image": {
      const p = await projet(db, b.projet_id), plans = await plansDe(db, p.id);
      const vises = plans.filter((x: any) => (Array.isArray(b.plan_ids) ? b.plan_ids.includes(x.id) : !x.image_media_id) && !EN_COURS.includes(x.statut));
      if (!vises.length) throw new ErreurFournisseur("Aucun plan à illustrer.", 400, true);
      // Tout le lot doit passer sous les plafonds avant le premier envoi
      await autoriser(db, p.id, vises.length * estimerImage(modeleImage(p.brief?.modele_image)));
      let cout = 0;
      for (const pl of vises) cout += await envoyerImage(db, p, pl);
      await majProjet(db, p.id);
      return { lances: vises.length, cout: arrondi(cout) };
    }
    case "lancer": {
      const p = await projet(db, b.projet_id), plans = await plansDe(db, p.id);
      const vises = plans.filter((x: any) => (Array.isArray(b.plan_ids) ? b.plan_ids.includes(x.id) : true) && !["fini", ...EN_COURS].includes(x.statut));
      if (!vises.length) throw new ErreurFournisseur("Tous les plans sont déjà faits ou en cours.", 400, true);
      const r = await lancerPlans(db, ["montage", "livre"].includes(p.statut) ? await relancerProjet(db, p) : p, vises, debut);
      await majProjet(db, p.id);
      return r;
    }
    case "brouillon": return await brouillon(db, b);
    case "cout-brouillon": {
      // Estimation avant le clic : sans projet, d'après la durée et le nombre de plans visés
      if (estId(b.projet_id)) return { cout: await coutBrouillon(db, await projet(db, b.projet_id)) };
      const br = lireBrief(b.brief), mv = modeleVideo(br.modele, "brouillon"), dp = dureePour(mv, Math.max(1, br.duree / br.nb_plans));
      return { cout: arrondi(br.nb_plans * estimerImage(modeleImage(null)) + estimerMontage(br.nb_plans * dp + 3, "stage")),
        final: arrondi(br.nb_plans * estimerClip(modeleVideo(br.modele, "final"), dp, "final", br.son) + estimerMontage(br.nb_plans * dp + 3, envFinal())) };
    }
    case "corriger": return await corriger(db, b);
    case "finaliser": return await finaliser(db, b);
    case "regenerer": {
      if (!estId(b.plan_id)) throw new ErreurFournisseur("plan inconnu", 400, true);
      const { data: pl } = await db.from("video_plans").select("*").eq("id", b.plan_id).maybeSingle();
      if (!pl) throw new ErreurFournisseur("Ce plan n'existe plus.", 404, true);
      if (EN_COURS.includes(pl.statut)) throw new ErreurFournisseur("Ce plan est déjà en cours.", 409, true);
      const p = await projet(db, pl.projet_id), champs: any = {};
      if (typeof b.prompt === "string" && b.prompt.trim()) champs.prompt = b.prompt.slice(0, 3000);
      if (typeof b.modele === "string" && catalogue().videos.some((m) => m.id === b.modele)) champs.modele = b.modele;
      if (Number.isFinite(+b.duree) && +b.duree > 0) champs.duree = Math.min(20, +b.duree);
      if (b.nouvelle_graine !== false) champs.seed = null;
      const neuf = { ...pl, ...champs, tentatives: 0 };
      if (Object.keys(champs).length) await db.from("video_plans").update(champs).eq("id", pl.id);
      const cout = await envoyerClip(db, ["montage", "livre"].includes(p.statut) ? await relancerProjet(db, p) : p, neuf);
      await majProjet(db, p.id);
      return { cout };
    }
    case "annuler": {
      const { data: pl } = await db.from("video_plans").select("*").eq("id", b.plan_id).maybeSingle();
      if (!pl || !EN_COURS.includes(pl.statut)) return { ok: false };
      try { await fournisseur(pl.fournisseur || "fal").cancel(soumission(pl)); } catch { /* déjà fini */ }
      await db.from("video_plans").update({ statut: pl.statut === "image" ? "a-faire" : "annule", erreur: "annulé par Lili" }).eq("id", pl.id).in("statut", EN_COURS);
      await majProjet(db, pl.projet_id);
      return { ok: true };
    }
    case "relever": return await relever(db, estId(b.projet_id) ? b.projet_id : null, 6);
    case "monter": return await monter(db, await projet(db, b.projet_id), b);
    case "supprimer": {
      const p = await projet(db, b.projet_id);
      for (const pl of await plansDe(db, p.id)) if (EN_COURS.includes(pl.statut) && pl.requete_id) { try { await fournisseur(pl.fournisseur || "fal").cancel(soumission(pl)); } catch { /* rien */ } }
      await db.from("video_projets").delete().eq("id", p.id);
      return { ok: true };   // les clips restent dans la médiathèque (dossier « Reels IA ») ; les dépenses restent comptées
    }
  }
  throw new ErreurFournisseur("action inconnue", 400, true);
}

// ---------- Retours des fournisseurs ----------
async function retourFal(db: any, req: Request) {
  const brut = new Uint8Array(await req.arrayBuffer());
  const ok = await verifierWebhookFal(req.headers, brut, await clesFal());
  if (!ok) return json({ erreur: "signature invalide" }, 401);
  let c: any = {};
  try { c = JSON.parse(new TextDecoder().decode(brut)); } catch { return json({ ok: true }); }
  const id = String(c.request_id ?? c.gateway_request_id ?? "");
  const { data: pl } = await db.from("video_plans").select("*").eq("requete_id", id).maybeSingle();
  if (!pl || !["image", "en-file", "en-cours"].includes(pl.statut)) return json({ ok: true });   // déjà traité : rien à faire
  const travail = (async () => {
    if (c.status === "OK") {
      const v = c.payload?.video ?? c.payload?.images?.[0] ?? null;
      const url = typeof v === "string" ? v : v?.url;
      await finirPlan(db, pl, url ? { url, seed: Number.isFinite(+c.payload?.seed) ? +c.payload.seed : null } : null);
    } else await echecPlan(db, pl, String(c.error ?? c.payload?.detail ?? "échec chez fal").slice(0, 300));
  })().catch((e) => console.error("webhook fal", (e as Error).message));
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(travail); else await travail;
  return json({ ok: true });
}
async function retourShotstack(db: any, url: URL) {
  const id = url.searchParams.get("rendu") ?? "";
  if (!estId(id) || url.searchParams.get("j") !== await jeton(id)) return json({ erreur: "retour inconnu" }, 401);
  const { data: r } = await db.from("video_rendus").select("*").eq("id", id).maybeSingle();
  if (r && ["en-file", "en-cours"].includes(r.statut)) {
    const travail = releverRendu(db, r).catch((e) => console.error("retour shotstack", (e as Error).message));
    const rt = (globalThis as any).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(travail); else await travail;
  }
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = base(), url = new URL(req.url);
  try {
    if (url.searchParams.get("retour") === "fal") return await retourFal(db, req);
    if (url.searchParams.get("retour") === "shotstack") return await retourShotstack(db, url);
    const b = await req.json().catch(() => ({}));
    if (parCron(req)) {
      const travail = relever(db).catch((e) => { console.error("video", (e as Error).message); return {}; });
      const rt = (globalThis as any).EdgeRuntime;
      if (rt?.waitUntil) { rt.waitUntil(travail); return json({ lance: true }, 202); }
      return json(await travail);
    }
    const a = await appelant(db, req);
    if (!estLili(a)) return json({ erreur: "réservé à Lili, avec son code à 6 chiffres" }, 403);
    return json(await action(db, b));
  } catch (e) {
    if (e instanceof BudgetAtteint) return json({ erreur: e.message, plafond: true }, 402);
    if (e instanceof ErreurFournisseur) return json({ erreur: e.message }, e.statut >= 400 && e.statut < 600 ? (e.statut === 401 || e.statut === 403 ? 502 : e.statut) : 502);
    console.error("video", (e as Error).message);
    return json({ erreur: (e as Error).message.slice(0, 300) }, 500);
  }
});

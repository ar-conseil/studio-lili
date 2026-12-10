// Essai RÉEL du studio vidéo Reels, à lancer par Antonin sur le Mac mini (jamais par une session automatique) :
//   node outils/essai-video.mjs                      montre ce qui serait fait et son coût, n'envoie RIEN
//   node outils/essai-video.mjs --oui                1 plan de 5 s en brouillon (MiniMax H3 480p, environ 0,25 $) + 1 montage Shotstack « stage » (gratuit, filigrane)
//   node outils/essai-video.mjs --oui --modele minimax-h3 --qualite final     même essai avec le modèle de la version finale (768p)
//   node outils/essai-video.mjs --verifier        GRATUIT : demande à fal si chaque modèle du registre existe (aucune génération)
//   options : --modele <id du registre>  --qualite brouillon|final|haute  --duree <s>  --sans-montage  --image (part d'une image Seedream générée d'abord)
// Clés lues dans ~/.lili/fal.env (FAL_KEY) et ~/.lili/shotstack.env (SHOTSTACK_STAGE_KEY ou SHOTSTACK_API_KEY), ou dans l'environnement.
// Résultats téléchargés dans ~/.lili/essais-video/ (hors dépôt). Le script ne touche ni à la base ni à la médiathèque.
// Il sert à vérifier pour de vrai les identifiants de modèles et les paramètres notés « a-verifier » dans registre.json.
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { modeleVideo, modeleImage, dureePour, entreeVideo, pointPour, REGISTRE } from "../supabase/functions/_partage/video/modeles.ts";
import { estimerClip, estimerImage, estimerMontage } from "../supabase/functions/_partage/video/couts.ts";
import { FalProvider } from "../supabase/functions/_partage/video/fal.ts";
import { Shotstack } from "../supabase/functions/_partage/video/shotstack.ts";
import { construireEdit, modeleParDefaut } from "../supabase/functions/_partage/video/timeline.ts";

const args = process.argv.slice(2);
const opt = (n, d = null) => { const i = args.indexOf("--" + n); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d; };
const drapeau = (n) => args.includes("--" + n);
const lire = (fichier, cle) => {
  if (process.env[cle]) return process.env[cle];
  const f = join(homedir(), ".lili", fichier);
  if (!existsSync(f)) return null;
  const l = readFileSync(f, "utf8").split("\n").find((x) => x.startsWith(cle + "="));
  return l ? l.slice(cle.length + 1).trim().replace(/^["']|["']$/g, "") : null;
};
const dollars = (v) => v.toFixed(3).replace(".", ",") + " $";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Vérification gratuite (API publique des modèles de fal, GET https://api.fal.ai/v1/models) : chaque identifiant du
// registre existe-t-il, est-il actif, et accepte-t-il les paramètres que le studio lui envoie ? Rien n'est généré.
if (drapeau("verifier")) {
  const cle = lire("fal.env", "FAL_KEY");
  const modeles = [...REGISTRE.videos.flatMap((m) => Object.values(m.points).map((p) => ({ p, nom: m.nom, champs: Object.entries(m.champs ?? {}).filter(([k, v]) => typeof v === "string" && (k !== "image" || p === m.points.image) && (k !== "ratio" || p !== m.points.image || m.champs.ratio_avec_image !== false || m.points.texte === m.points.image)).map(([, v]) => v) }))),
    ...REGISTRE.images.map((m) => ({ p: m.point, nom: m.nom, champs: [...Object.values(m.champs ?? {}), ...Object.keys(m.extras ?? {})] }))];
  const uniques = [...new Map(modeles.map((x) => [x.p, x])).values()];
  // Un modèle par demande : fal répond 404 pour tout le paquet dès qu'un seul identifiant est inconnu
  const trouves = new Map();
  for (const x of uniques) {
    const r = await fetch("https://api.fal.ai/v1/models?endpoint_id=" + encodeURIComponent(x.p) + "&expand=openapi-3.0&limit=1", { headers: cle ? { Authorization: "Key " + cle } : {} });
    if (r.status === 404) continue;
    if (!r.ok) { console.error("fal ne répond pas (" + r.status + ") : " + (await r.text()).slice(0, 200)); process.exit(1); }
    for (const m of (await r.json()).models ?? []) trouves.set(m.endpoint_id, m);
  }
  let ko = 0;
  for (const x of uniques) {
    const m = trouves.get(x.p);
    if (!m) {
      ko++;
      // Noms proches dans le catalogue de fal, pour corriger le registre
      const mot = x.nom.replace(/\(.*?\)/g, "").trim();
      const r = await fetch("https://api.fal.ai/v1/models?q=" + encodeURIComponent(mot) + "&limit=8", { headers: cle ? { Authorization: "Key " + cle } : {} });
      const proches = r.ok ? ((await r.json()).models ?? []).map((y) => y.endpoint_id + (y.metadata?.status === "deprecated" ? " (ancien)" : "")) : [];
      console.log(`ABSENT   ${x.p}${proches.length ? "\n         proches : " + proches.join(", ") : ""}`);
      continue;
    }
    const schemas = m.openapi?.components?.schemas ?? {};
    const props = new Set(Object.entries(schemas).filter(([n]) => /input/i.test(n)).flatMap(([, s]) => Object.keys(s.properties ?? {})));
    const manquants = props.size ? x.champs.filter((c) => !props.has(c)) : [];
    if (manquants.length || m.metadata?.status === "deprecated") ko++;
    console.log(`${manquants.length ? "PARAM?  " : m.metadata?.status === "deprecated" ? "ANCIEN  " : "ok      "} ${x.p}  [${m.metadata?.status ?? "?"}]${manquants.length ? "  paramètres inconnus : " + manquants.join(", ") + "  (acceptés : " + [...props].join(", ") + ")" : props.size ? "" : "  (paramètres non lus)"}`);
  }
  console.log(ko ? `\n${ko} point(s) à corriger : envoyez cette liste à Claude.` : "\nTous les modèles du registre existent chez fal et acceptent les paramètres du studio.");
  process.exit(0);
}

const qualite = ["brouillon", "final", "haute"].includes(opt("qualite")) ? opt("qualite") : "brouillon";
const m = modeleVideo(opt("modele"), qualite === "brouillon" ? "brouillon" : "final");
const duree = dureePour(m, +opt("duree", 5));
const avecImage = drapeau("image"), sansMontage = drapeau("sans-montage");
const mi = modeleImage(null);
const prompt = "Slow dolly-in on a cozy French boutique window at dusk, warm fairy lights, a woman in a beige coat smiles and pushes the door, photorealistic, vertical 9:16, no text.";
const coutClip = estimerClip(m, duree, qualite, true), coutImage = avecImage ? estimerImage(mi) : 0, coutMontage = sansMontage ? 0 : estimerMontage(duree + 2.5, "stage");

console.log(`Essai du studio vidéo Reels
  Clip      : ${m.nom} (${pointPour(m, avecImage)}), ${duree} s, qualité ${qualite} -> ${dollars(coutClip)}
  Image     : ${avecImage ? `${mi.nom} (${mi.point}) -> ${dollars(coutImage)}` : "non (texte vers vidéo)"}
  Montage   : ${sansMontage ? "non" : "Shotstack stage (gratuit, filigrane)"}
  Total estimé : ${dollars(coutClip + coutImage + coutMontage)} (un essai qui échoue peut être facturé quand même)
  Paramètres envoyés au modèle :`, JSON.stringify(entreeVideo({ modele: m, prompt, duree, imageUrl: avecImage ? "<image générée>" : null, son: true, qualite }), null, 2));

if (!drapeau("oui")) { console.log("\nRien n'a été envoyé. Ajoutez --oui pour lancer l'essai (appel payant)."); process.exit(0); }

const FAL_KEY = lire("fal.env", "FAL_KEY");
if (!FAL_KEY) { console.error("FAL_KEY introuvable (~/.lili/fal.env)."); process.exit(1); }
const dossier = join(homedir(), ".lili", "essais-video");
mkdirSync(dossier, { recursive: true });
const fal = new FalProvider(FAL_KEY);
const horodatage = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

async function attendre(s, quoi, maxMin) {
  const fin = Date.now() + maxMin * 60_000;
  let dernier = "";
  while (Date.now() < fin) {
    const e = await fal.getStatus(s);
    if (e.etat !== dernier) { console.log(`  ${quoi} : ${e.etat}${e.position != null ? " (place " + e.position + ")" : ""}`); dernier = e.etat; }
    if (e.etat === "fini") return await fal.getResult(s);
    if (e.etat === "echec") throw new Error(quoi + " : " + (e.erreur || "échec"));
    await pause(5000);
  }
  try { await fal.cancel(s); } catch { /* rien */ }
  throw new Error(quoi + " : délai de " + maxMin + " min dépassé (demande annulée)");
}
async function telecharger(url, nom) {
  const r = await fetch(url);
  if (!r.ok) throw new Error("téléchargement " + r.status);
  const f = join(dossier, nom);
  writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  return f;
}

try {
  const debut = Date.now();
  let imageUrl = null;
  if (avecImage) {
    console.log("\n1. Image de départ…");
    const si = await fal.submitImage({ modele: mi, prompt });
    const ri = await attendre(si, "image", 5);
    imageUrl = ri.url;
    console.log("  Image :", await telecharger(ri.url, `${horodatage}-image.jpg`));
  }
  console.log(`\n${avecImage ? 2 : 1}. Clip…`);
  const s = await fal.submit({ modele: m, prompt, duree, imageUrl, son: true, qualite });
  console.log("  Demande :", s.requeteId);
  const r = await attendre(s, "clip", 15);
  console.log("  Clip :", await telecharger(r.url, `${horodatage}-clip-${m.id}.mp4`), `(${Math.round((Date.now() - debut) / 1000)} s)`);
  if (!sansMontage) {
    const SHOTSTACK_API_KEY = lire("shotstack.env", "SHOTSTACK_STAGE_KEY") || lire("shotstack.env", "SHOTSTACK_API_KEY");
    if (!SHOTSTACK_API_KEY) { console.log("\nSHOTSTACK_API_KEY introuvable (~/.lili/shotstack.env) : montage sauté."); process.exit(0); }
    console.log("\nMontage Shotstack (stage)…");
    const modele = modeleParDefaut("#A9553A", "Essai");
    modele.carton.titre = "Studio Lili"; modele.carton.sous_titre = "Essai du montage";
    const { edit } = construireEdit({ plans: [{ url: r.url, duree, texte: "Essai du studio vidéo" }], modele, brouillon: true, logoUrl: null, musiqueUrl: null, policeUrl: null, callback: null });
    const st = new Shotstack(SHOTSTACK_API_KEY, "stage");
    const id = await st.rendre(edit);
    console.log("  Rendu :", id);
    const fin = Date.now() + 10 * 60_000;
    let dernier = "";
    while (Date.now() < fin) {
      const e = await st.etat(id);
      if (e.etat !== dernier) { console.log("  montage :", e.etat); dernier = e.etat; }
      if (e.etat === "fini" && e.url) { console.log("  Reel :", await telecharger(e.url, `${horodatage}-reel.mp4`)); break; }
      if (e.etat === "echec") throw new Error("montage : " + e.erreur);
      await pause(5000);
    }
  }
  console.log(`\nEssai réussi en ${Math.round((Date.now() - debut) / 1000)} s. Coût estimé : ${dollars(coutClip + coutImage)} (à comparer au relevé de fal.ai). Fichiers dans ${dossier}`);
  console.log(`Le modèle « ${m.id} » peut passer de « a-verifier » à « verifie » dans registre.json.`);
} catch (e) {
  console.error("\nÉchec :", e.message);
  process.exit(1);
}

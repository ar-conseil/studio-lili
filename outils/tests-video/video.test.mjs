// Tests du cœur du studio vidéo Reels, fournisseurs simulés : AUCUN appel réseau, aucun appel payant.
// Lancer : npm run test:video (node --test ; Node 22.18 ou plus lit le TypeScript sans étape de construction).
import { test } from "node:test";
import assert from "node:assert/strict";
import { modeleVideo, modeleImage, dureePour, entreeVideo, entreeImage, pointPour, REGISTRE, catalogue } from "../../supabase/functions/_partage/video/modeles.ts";
import { prixSeconde, estimerClip, estimerMontage, depassement, lirePlafonds, bornesParis, PLAFONDS_DEFAUT } from "../../supabase/functions/_partage/video/couts.ts";
import { FalProvider, lireEtat, lireResultat, verifierWebhookFal, appliDe } from "../../supabase/functions/_partage/video/fal.ts";
import { Shotstack, lireRendu } from "../../supabase/functions/_partage/video/shotstack.ts";
import { construireEdit, modeleParDefaut, normaliserModele, decalageSousTitres, ZONES_SURES, dureeTotale } from "../../supabase/functions/_partage/video/timeline.ts";
import { ErreurFournisseur } from "../../supabase/functions/_partage/video/fournisseur.ts";

// ---------- Faux fetch : enregistre les appels, rend les réponses prévues ----------
function fauxFetch(reponses) {
  const appels = [];
  const f = async (url, init = {}) => {
    appels.push({ url, init, corps: init.body ? JSON.parse(init.body) : null });
    const r = reponses.shift();
    if (!r) throw new Error("appel imprévu : " + url);
    return new Response(typeof r.corps === "string" ? r.corps : JSON.stringify(r.corps ?? {}), { status: r.statut ?? 200 });
  };
  return { f, appels };
}

// ---------- Registre ----------
test("le registre est complet et cohérent", () => {
  assert.ok(REGISTRE.videos.length >= 5);
  for (const m of REGISTRE.videos) {
    assert.ok(m.points.texte || m.points.image, m.id + " : aucun point d'accès");
    assert.ok(m.champs.prompt, m.id + " : champ prompt");
    assert.ok(Object.keys(m.prix).length, m.id + " : prix");
    assert.ok(m.doc?.startsWith("https://"), m.id + " : page de doc citée");
    if (m.resolutions) for (const q of ["brouillon", "final", "haute"]) assert.ok(m.prix[m.resolutions[q]] || m.prix.tout, `${m.id} : pas de prix pour ${m.resolutions[q]}`);
  }
  for (const k of ["brouillon", "final"]) assert.ok(REGISTRE.videos.some((m) => m.id === REGISTRE.defauts[k]), "défaut " + k);
  assert.ok(REGISTRE.images.some((m) => m.id === REGISTRE.defauts.image));
  assert.equal(catalogue().videos.length, REGISTRE.videos.length);
});

test("modèle par défaut selon le mode, et modèle inconnu", () => {
  assert.equal(modeleVideo(null, "final").id, "minimax-h3");
  assert.equal(modeleVideo(null, "brouillon").id, "minimax-h3");
  assert.equal(modeleVideo("inconnu", "final").id, "minimax-h3");
  assert.equal(modeleVideo("kling-3").id, "kling-3");
  assert.equal(modeleImage().id, "seedream-5.5");
});

test("durées ajustées à ce que le modèle permet", () => {
  const h3 = modeleVideo("minimax-h3"), veo = modeleVideo("veo-3.1-fast"), ltx = modeleVideo("ltx-2.3-fast");
  assert.equal(dureePour(h3, 3), 5);        // minimum 5
  assert.equal(dureePour(h3, 20), 15);      // maximum 15
  assert.equal(dureePour(h3, 7.4), 7);
  assert.equal(dureePour(veo, 5), 4);       // valeurs 4, 6, 8 : la plus proche (égalité : la première)
  assert.equal(dureePour(veo, 7), 6);
  assert.equal(dureePour(ltx, 3), 6);
});

test("paramètres envoyés : MiniMax H3 texte vers vidéo, 9:16, 768P en final", () => {
  const m = modeleVideo("minimax-h3");
  const e = entreeVideo({ modele: m, prompt: "A florist arranging peonies", duree: 5, son: true, qualite: "final", seed: 42 });
  assert.deepEqual(e, { prompt: "A florist arranging peonies", duration: 5, aspect_ratio: "9:16", resolution: "768P", seed: 42 });
  assert.equal(pointPour(m, false), "minimax/h3/text-to-video");
});

test("paramètres envoyés : MiniMax H3 image vers vidéo, le format suit l'image", () => {
  const m = modeleVideo("minimax-h3");
  const e = entreeVideo({ modele: m, prompt: "slow push in", duree: 6, son: false, qualite: "haute", imageUrl: "https://exemple.test/a.jpg" });
  assert.equal(e.image_url, "https://exemple.test/a.jpg");
  assert.equal(e.aspect_ratio, undefined);
  assert.equal(e.resolution, "2K");
  assert.equal(pointPour(m, true), "minimax/h3/image-to-video");
});

test("paramètres envoyés : Kling (start_image_url, durée en texte, son en option)", () => {
  const m = modeleVideo("kling-3");
  const e = entreeVideo({ modele: m, prompt: "p", duree: 5, son: false, qualite: "brouillon", imageUrl: "https://x.test/i.png", negatif: "blur" });
  assert.deepEqual(e, { prompt: "p", start_image_url: "https://x.test/i.png", duration: "5", generate_audio: false, negative_prompt: "blur" });
});

test("paramètres envoyés : Veo (durée « 6s », format aussi en image vers vidéo)", () => {
  const m = modeleVideo("veo-3.1-fast");
  const e = entreeVideo({ modele: m, prompt: "p", duree: 6, son: true, qualite: "final", imageUrl: "https://x.test/i.png" });
  assert.equal(e.duration, "6s");
  assert.equal(e.aspect_ratio, "9:16");
  assert.equal(e.resolution, "1080p");
  assert.equal(e.generate_audio, true);
});

test("image de départ : Seedream en 1080 x 1920", () => {
  const e = entreeImage(modeleImage(), "a bakery window at dawn");
  assert.deepEqual(e, { num_images: 1, output_format: "jpeg", prompt: "a bakery window at dawn", image_size: { width: 1080, height: 1920 } });
});

// ---------- Coûts et plafonds ----------
test("coût estimé d'un clip", () => {
  const h3 = modeleVideo("minimax-h3"), kling = modeleVideo("kling-3");
  assert.equal(prixSeconde(h3, "final", false), 0.06);
  assert.equal(estimerClip(h3, 5, "final", true), 0.3);
  assert.equal(estimerClip(h3, 5, "haute", true), 0.65);
  assert.equal(estimerClip(kling, 5, "final", true), 0.63);
  assert.equal(estimerClip(kling, 5, "final", false), 0.42);
  assert.equal(estimerClip(h3, 5, "brouillon", true), 0.25);   // brouillon : 480P
  // Un Reel de 30 s en 6 plans, MiniMax H3 final : 1,80 $ de clips
  assert.equal(Math.round(6 * estimerClip(h3, 5, "final", true) * 100) / 100, 1.8);
});

test("coût du montage : gratuit en stage, minute entamée en v1", () => {
  assert.equal(estimerMontage(32, "stage"), 0);
  assert.equal(estimerMontage(32, "v1"), 0.2);
  assert.equal(estimerMontage(61, "v1"), 0.4);
});

test("plafonds : bornés et bloquants", () => {
  assert.deepEqual(lirePlafonds(null), PLAFONDS_DEFAUT);
  assert.deepEqual(lirePlafonds({ plafond_reel: 5, plafond_jour: "abc", plafond_mois: 99999 }), { reel: 5, jour: 10, mois: 1000 });
  assert.equal(depassement({ reel: 1, jour: 1, mois: 1 }, 1.5, PLAFONDS_DEFAUT), null);
  assert.match(depassement({ reel: 4.5, jour: 1, mois: 1 }, 0.6, PLAFONDS_DEFAUT), /Plafond par Reel/);
  assert.match(depassement({ reel: 0, jour: 9.9, mois: 1 }, 0.3, PLAFONDS_DEFAUT), /Plafond du jour/);
  assert.match(depassement({ reel: 0, jour: 0, mois: 19.9 }, 0.3, PLAFONDS_DEFAUT), /Plafond du mois/);
  assert.equal(depassement({ reel: 4.7, jour: 0, mois: 0 }, 0.3, PLAFONDS_DEFAUT), null); // pile au plafond : accepté
});

test("jour et mois comptés à l'heure de Paris", () => {
  assert.deepEqual(bornesParis(new Date("2026-12-10T04:00:00Z")), { jour: "2026-12-09T23:00:00.000Z", mois: "2026-11-30T23:00:00.000Z" });
  assert.deepEqual(bornesParis(new Date("2026-07-01T22:30:00Z")), { jour: "2026-07-01T22:00:00.000Z", mois: "2026-06-30T22:00:00.000Z" });
});

// ---------- fal, fournisseur simulé ----------
test("fal : envoi dans la file d'attente avec la clé et le webhook", async () => {
  const { f, appels } = fauxFetch([{ corps: { request_id: "req-1", status_url: "https://queue.fal.run/minimax/h3/requests/req-1/status", response_url: "https://queue.fal.run/minimax/h3/requests/req-1", cancel_url: "https://queue.fal.run/minimax/h3/requests/req-1/cancel", queue_position: 0 } }]);
  const fal = new FalProvider("cle-essai", { fetch: f });
  const s = await fal.submit({ modele: modeleVideo("minimax-h3"), prompt: "p", duree: 5, son: true, qualite: "final" }, { webhook: "https://ex.test/functions/v1/video?retour=fal" });
  assert.equal(appels[0].url, "https://queue.fal.run/minimax/h3/text-to-video?fal_webhook=" + encodeURIComponent("https://ex.test/functions/v1/video?retour=fal"));
  assert.equal(appels[0].init.method, "POST");
  assert.equal(appels[0].init.headers.Authorization, "Key cle-essai");
  assert.equal(appels[0].corps.aspect_ratio, "9:16");
  assert.equal(s.requeteId, "req-1");
  assert.equal(s.point, "minimax/h3/text-to-video");
});

test("fal : suivi, résultat et annulation par les adresses rendues à l'envoi", async () => {
  const s = { requeteId: "req-1", point: "fal-ai/kling-video/v3/standard/text-to-video", statusUrl: "https://queue.fal.run/fal-ai/kling-video/requests/req-1/status", responseUrl: "https://queue.fal.run/fal-ai/kling-video/requests/req-1", cancelUrl: null };
  const { f, appels } = fauxFetch([
    { corps: { status: "IN_QUEUE", queue_position: 3 } },
    { corps: { status: "COMPLETED" } },
    { corps: { video: { url: "https://v3.fal.media/files/x.mp4", content_type: "video/mp4", file_size: 123 } } },
    { statut: 400, corps: { detail: "ALREADY_COMPLETED" } },
  ]);
  const fal = new FalProvider("k", { fetch: f });
  assert.deepEqual(await fal.getStatus(s), { etat: "en-file", position: 3 });
  assert.deepEqual(await fal.getStatus(s), { etat: "fini" });
  const r = await fal.getResult(s);
  assert.equal(r.url, "https://v3.fal.media/files/x.mp4");
  assert.equal(r.taille, 123);
  assert.equal(await fal.cancel(s), false);
  // Sans adresse d'annulation : propriétaire/appli seulement (le chemin complet renvoie 405)
  assert.equal(appels[3].url, "https://queue.fal.run/fal-ai/kling-video/requests/req-1/cancel");
  assert.equal(appels[3].init.method, "PUT");
  assert.equal(appliDe("bytedance/seedance-2.0/fast/text-to-video"), "bytedance/seedance-2.0");
});

test("fal : états et erreurs", async () => {
  assert.deepEqual(lireEtat({ status: "IN_PROGRESS" }), { etat: "en-cours" });
  assert.equal(lireEtat({ status: "COMPLETED", error: "content blocked", error_type: "moderation" }).etat, "echec");
  assert.equal(lireResultat({ images: [{ url: "https://v3.fal.media/i.jpg" }] }).url, "https://v3.fal.media/i.jpg");
  assert.throws(() => lireResultat({ detail: "nope" }), ErreurFournisseur);
  const { f } = fauxFetch([{ statut: 401, corps: { detail: "bad key" } }]);
  await assert.rejects(new FalProvider("k", { fetch: f }).submit({ modele: modeleVideo("minimax-h3"), prompt: "p", duree: 5, son: true, qualite: "brouillon" }),
    (e) => e instanceof ErreurFournisseur && e.definitive && /clé/.test(e.message));
  const { f: f2 } = fauxFetch([{ statut: 503, corps: "indisponible" }]);
  await assert.rejects(new FalProvider("k", { fetch: f2 }).getStatus({ requeteId: "r", point: "a/b/c" }), (e) => e instanceof ErreurFournisseur && !e.definitive);
  assert.throws(() => new FalProvider(""), ErreurFournisseur);
});

test("fal : coût estimé par le fournisseur", () => {
  const fal = new FalProvider("k", { fetch: async () => new Response("{}") });
  assert.equal(fal.estimateCost({ modele: modeleVideo("minimax-h3"), prompt: "p", duree: 10, son: true, qualite: "final" }), 0.6);
});

// ---------- Webhook signé (Ed25519) ----------
test("webhook fal : signature vérifiée, corps modifié ou trop vieux refusé", async () => {
  const paire = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", paire.publicKey);
  const corps = new TextEncoder().encode(JSON.stringify({ request_id: "req-9", status: "OK", payload: { video: { url: "https://v3.fal.media/v.mp4" } } }));
  const ts = String(Math.floor(Date.now() / 1000));
  const empreinte = Buffer.from(await crypto.subtle.digest("SHA-256", corps)).toString("hex");
  const sig = Buffer.from(await crypto.subtle.sign({ name: "Ed25519" }, paire.privateKey, new TextEncoder().encode(["req-9", "user-1", ts, empreinte].join("\n")))).toString("hex");
  const entetes = (t = ts, s = sig) => new Headers({ "x-fal-webhook-request-id": "req-9", "x-fal-webhook-user-id": "user-1", "x-fal-webhook-timestamp": t, "x-fal-webhook-signature": s });
  const autre = await crypto.subtle.exportKey("jwk", (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])).publicKey);
  assert.equal(await verifierWebhookFal(entetes(), corps, [autre, jwk]), true);
  assert.equal(await verifierWebhookFal(entetes(), new TextEncoder().encode("{}"), [jwk]), false);
  assert.equal(await verifierWebhookFal(entetes(String(+ts - 600)), corps, [jwk]), false);
  assert.equal(await verifierWebhookFal(entetes(ts, "zz"), corps, [jwk]), false);
  assert.equal(await verifierWebhookFal(new Headers(), corps, [jwk]), false);
  assert.equal(await verifierWebhookFal(entetes(), corps, [autre]), false);
});

// ---------- Shotstack, simulé ----------
test("Shotstack : rendu lancé sur stage, état lu", async () => {
  const { f, appels } = fauxFetch([
    { statut: 201, corps: { success: true, message: "Created", response: { message: "Render Successfully Queued", id: "rendu-1" } } },
    { corps: { success: true, response: { id: "rendu-1", status: "rendering" } } },
    { corps: { success: true, response: { id: "rendu-1", status: "done", url: "https://cdn.shotstack.io/au/stage/x.mp4", poster: "https://cdn.shotstack.io/au/stage/x-poster.jpg" } } },
  ]);
  const s = new Shotstack("cle-s", "stage", { fetch: f });
  assert.equal(await s.rendre({ timeline: {}, output: {} }), "rendu-1");
  assert.equal(appels[0].url, "https://api.shotstack.io/edit/stage/render");
  assert.equal(appels[0].init.headers["x-api-key"], "cle-s");
  assert.deepEqual(await s.etat("rendu-1"), { etat: "en-cours" });
  const fin = await s.etat("rendu-1");
  assert.equal(fin.etat, "fini");
  assert.equal(fin.poster, "https://cdn.shotstack.io/au/stage/x-poster.jpg");
  assert.equal(appels[1].url, "https://api.shotstack.io/edit/stage/render/rendu-1");
  assert.equal(new Shotstack("k", "autre").environnement, "stage");
  assert.equal(lireRendu({ status: "failed", error: "bad src" }).erreur, "bad src");
  assert.equal(lireRendu({ status: "queued" }).etat, "en-file");
});

test("Shotstack : clé refusée = erreur définitive", async () => {
  const { f } = fauxFetch([{ statut: 403, corps: { message: "Forbidden" } }]);
  await assert.rejects(new Shotstack("k", "v1", { fetch: f }).rendre({}), (e) => e instanceof ErreurFournisseur && e.definitive && /v1/.test(e.message));
});

// ---------- Timeline ----------
const plans = [
  { url: "https://s.test/1.mp4", duree: 5, texte: "Les pivoines sont arrivées" },
  { url: "https://s.test/2.mp4", duree: 5, texte: "" },
  { url: "https://s.test/3.mp4", duree: 6, texte: "Samedi en boutique" },
];

test("timeline : pistes dans l'ordre, durées, carton final et musique", () => {
  const modele = modeleParDefaut("#A9553A", "Maison Ondine");
  modele.carton.sous_titre = "12 rue des Fleurs";
  const { edit, duree } = construireEdit({ plans, modele, logoUrl: "https://s.test/logo.png", musiqueUrl: "https://s.test/m.mp3", brouillon: false, callback: "https://ex.test/cb" });
  assert.equal(duree, 18.5);
  assert.equal(dureeTotale({ plans, modele }), 18.5);
  const [logo, st, carton, videos, musique] = edit.timeline.tracks;
  assert.equal(edit.timeline.tracks.length, 5);
  assert.equal(logo.clips[0].asset.type, "image");
  assert.equal(logo.clips[0].position, "topRight");
  assert.equal(st.clips.length, 2);                          // le plan sans texte n'a pas de sous-titre
  assert.equal(st.clips[1].start, 10);
  assert.equal(carton.clips.length, 2);                      // titre et sous-titre
  assert.deepEqual(videos.clips.map((c) => [c.start, c.length, c.asset.type]), [[0, 5, "video"], [5, 5, "video"], [10, 6, "video"], [16, 2.5, "rich-text"]]);
  assert.equal(videos.clips[0].fit, "cover");
  assert.equal(videos.clips[0].transition, undefined);
  assert.deepEqual(videos.clips[1].transition, { in: "fadeFast" });
  assert.equal(musique.clips[0].length, 18.5);
  assert.deepEqual(edit.output.size, { width: 1080, height: 1920 });
  assert.equal(edit.output.format, "mp4");
  assert.equal(edit.callback, "https://ex.test/cb");
  assert.ok(!JSON.stringify(edit).includes("undefined"));
});

test("timeline : sous-titres et logo dans les zones sûres des Reels", () => {
  for (const p of ["haut", "milieu", "bas"]) {
    const centre = 0.5 - decalageSousTitres(p), hauteur = 62 * 4.2 / 1920;
    assert.ok(centre - hauteur / 2 >= ZONES_SURES.haut - 1e-9, p + " : trop haut");
    assert.ok(centre + hauteur / 2 <= 1 - ZONES_SURES.bas + 1e-9, p + " : trop bas");
  }
  const { edit } = construireEdit({ plans, modele: modeleParDefaut(), logoUrl: "https://s.test/l.png", brouillon: true });
  const st = edit.timeline.tracks[1].clips[0];
  assert.ok(st.width <= 1080 * (1 - 2 * ZONES_SURES.cotes));
  assert.deepEqual(edit.output.size, { width: 1080, height: 1920 });
});

test("timeline : sans logo, sans carton, sans musique", () => {
  const m = modeleParDefaut();
  m.carton.actif = false; m.sous_titres.actif = false;
  const { edit, duree } = construireEdit({ plans, modele: m, brouillon: true });
  assert.equal(duree, 16);
  assert.equal(edit.timeline.tracks.length, 1);
  assert.throws(() => construireEdit({ plans: [], modele: m, brouillon: true }));
});

test("modèle de marque : valeurs absurdes remplacées", () => {
  const d = modeleParDefaut("#123456", "X");
  const m = normaliserModele({ couleur: "rouge", graisse: 1234, sous_titres: { position: "dehors", taille: 5000, animation: "explosion" }, logo: { taille: 2 }, carton: { duree: 60, titre: "  Venez !  " }, police: { url: "http://pas-https.test/p.ttf" } }, d);
  assert.equal(m.couleur, "#123456");
  assert.equal(m.graisse, 900);
  assert.equal(m.sous_titres.position, "bas");
  assert.equal(m.sous_titres.taille, 120);
  assert.equal(m.sous_titres.animation, "fadeIn");
  assert.equal(m.logo.taille, 80);
  assert.equal(m.carton.duree, 6);
  assert.equal(m.carton.titre, "Venez !");
  assert.equal(m.police.url, null);
});

test("brouillon en images : un plan image devient une image animée, sans volume", () => {
  const { edit } = construireEdit({ plans: [{ url: "https://s.test/a.jpg", duree: 4, texte: "Bonjour", image: true }, { url: "https://s.test/b.jpg", duree: 3, image: true }], modele: modeleParDefaut(), brouillon: true });
  const clips = edit.timeline.tracks.flatMap((t) => t.clips).filter((c) => c.asset.type === "image" && /a\.jpg|b\.jpg/.test(c.asset.src));
  assert.equal(clips.length, 2);
  assert.ok(clips.every((c) => typeof c.effect === "string" && !("volume" in c.asset)));
  assert.notEqual(clips[0].effect, clips[1].effect);
});

test("timeline : jamais de crochets « [à préciser] » à l'écran", async () => {
  const { sansCrochets } = await import("../../supabase/functions/_partage/video/timeline.ts");
  assert.equal(sansCrochets("[Ouvert le dimanche 21 décembre]"), "Ouvert le dimanche 21 décembre");
  assert.equal(sansCrochets("Venez [à préciser : samedi]"), "Venez samedi");
  const m = modeleParDefaut(); m.carton.sous_titre = "[Rendez-vous ce week-end]";
  const { edit } = construireEdit({ plans: [{ url: "https://s.test/a.png", duree: 5, texte: "[Noël]", image: true }], modele: m, brouillon: true });
  const textes = JSON.stringify(edit);
  assert.ok(!/\[Noël\]|\[Rendez/.test(textes));
});

// Publication directe sur Instagram et Facebook (API officielle de Meta).
//  POST { action: "connecter" }                         (Lili avec son code) -> { url } de la page d'accord Facebook
//  GET  ?code=…&state=…                                  retour de Facebook : jeton longue durée, comptes trouvés, retour aux Réglages
//  POST { action: "actualiser" }                         (Lili) relit ses Pages et comptes Instagram
//  POST { action: "programmer", publication_id, reseaux, quand: "maintenant"|"prevu", medias: [chemins] }   (Lili)
//  POST { action: "annuler", publication_id, reseau }     (Lili)
//  POST { action: "file" }                               (pg_cron, clé de synchro) publie ce que Lili a programmé et qui est arrivé à l'heure
// Instagram sans Page Facebook (10/12/2026) : « connexion unifiée » de Meta (Facebook Login for Business, configuration
// à jeton d'utilisateur système), dans la MÊME application. La « connexion Instagram » (graph.instagram.com) n'est plus
// offerte aux applications créées en 2026 (constaté le 10/12/2026 dans le tableau de bord de Meta).
//  POST { action: "identifiants_instagram", config_id }     (Lili) identifiant de la configuration « connexion unifiée »
//  POST { action: "connecter_instagram" }                 (Lili) -> { url } de la fenêtre de Meta (on s'y connecte avec Instagram ou Facebook,
//                                                        on choisit le portefeuille et le compte Instagram de la cliente)
//  GET  ?code=…&state=ig.…                                retour de Meta : jeton sans échéance, compte(s) ajouté(s) à meta_comptes
//  POST { action: "retirer_instagram", compte_id }        (Lili) efface l'autorisation (historique des statistiques gardé)
// Aucun mot de passe ne passe par le studio : on se connecte chez Meta, le studio ne reçoit qu'une autorisation.
// Rien ne part sans un geste de Lili : une diffusion n'existe que si elle l'a créée.
// Secrets : META_APP_ID, META_APP_SECRET (et META_CONFIG_ID si l'application utilise « Facebook Login for Business »).
import { appelant, base, cors, estLili, json, parCron, SITE } from "../_partage/commun.ts";
import { lireEtat, signerEtat } from "../_partage/google.ts";
import { hoteGraph } from "../_partage/meta.ts";

const V = Deno.env.get("META_GRAPH_VERSION") ?? "v27.0";
const GRAPH = `https://graph.facebook.com/${V}`;
const RETOUR = `${Deno.env.get("SUPABASE_URL")}/functions/v1/meta`;
const PERMISSIONS = ["pages_show_list", "pages_read_engagement", "pages_read_user_content", "pages_manage_posts", "business_management",
  "instagram_basic", "instagram_content_publish", "instagram_manage_insights", "read_insights", "publish_video", "ads_read",
  // Agent des réponses (04/12/2026) : lire et répondre aux commentaires et messages privés
  "instagram_manage_comments", "pages_manage_engagement", "instagram_manage_messages", "pages_messaging"];
const retourSite = (m: string) => Response.redirect(`${SITE}#reglages?onglet=reseaux&meta=${encodeURIComponent(m)}`, 302);
// Lu par le navigateur (qui ne voit pas le jeton) pour montrer un compte déconnecté
const DECONNECTE = "Compte déconnecté : reliez-le à nouveau pour publier.";
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Identifiants de l'application : collés par Lili dans les Réglages (table meta_application), ou secrets Supabase
let appli: { id: string; secret: string; config: string; igConfig: string } | null = null;
async function application(db: any) {
  if (appli) return appli;
  // ig_app_id garde l'identifiant de la configuration « connexion unifiée » (colonne créée pour la seconde application,
  // abandonnée le 10/12/2026 : Meta ne l'offre plus aux applications récentes) ; ig_app_secret ne sert plus.
  const { data } = await db.from("meta_application").select("app_id, app_secret, config_id, ig_app_id").maybeSingle();
  appli = { id: data?.app_id || Deno.env.get("META_APP_ID") || "", secret: data?.app_secret || Deno.env.get("META_APP_SECRET") || "", config: data?.config_id || Deno.env.get("META_CONFIG_ID") || "",
    igConfig: data?.ig_app_id || Deno.env.get("META_IG_CONFIG_ID") || "" };
  return appli;
}

async function graph(chemin: string, o: { method?: string; params?: Record<string, string>; jeton?: string } = {}) {
  const p = new URLSearchParams(o.params ?? {});
  if (o.jeton) p.set("access_token", o.jeton);
  const post = (o.method ?? "GET") === "POST";
  // Jeton Instagram (connexion sans Facebook) -> graph.instagram.com, sinon graph.facebook.com
  const r = await fetch(`${o.jeton ? hoteGraph(o.jeton) : GRAPH}${chemin}${post ? "" : `?${p}`}`, post ? { method: "POST", body: p } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = j.error ?? {};
    throw new Error(e.error_user_msg || e.message || j.error_message || `Meta a refusé (${r.status})`);
  }
  return j;
}

// ---------- Connexion unifiée (Instagram sans Page Facebook) ----------
// Comptes Instagram partagés avec l'application par ce jeton : liste de Meta, sinon les cibles de instagram_basic
async function comptesPartages(ap: any, jeton: string) {
  try {
    const j = await graph("/me/assigned_instagram_accounts", { params: { fields: "id,username,name,profile_picture_url", limit: "50" }, jeton });
    if (Array.isArray(j.data) && j.data.length) return j.data;
  } catch (e) { console.error("assigned_instagram_accounts", (e as Error).message); }
  const d = (await graph("/debug_token", { params: { input_token: jeton, access_token: `${ap.id}|${ap.secret}` } })).data ?? {};
  const ids: string[] = (d.granular_scopes ?? []).find((g: any) => g.scope === "instagram_basic")?.target_ids ?? [];
  const out: any[] = [];
  for (const id of ids) out.push(await graph(`/${id}`, { params: { fields: "id,username,name,profile_picture_url" }, jeton }));
  return out;
}
async function relierInstagram(db: any, code: string) {
  const ap = await application(db);
  if (!ap.id || !ap.secret) throw new Error("identifiants de l'application Meta manquants");
  const j = await graph("/oauth/access_token", { params: { client_id: ap.id, client_secret: ap.secret, redirect_uri: RETOUR, code } });
  if (!j.access_token) throw new Error("Meta n'a pas donné d'autorisation");
  const comptes = await comptesPartages(ap, j.access_token);
  if (!comptes.length) throw new Error("aucun compte Instagram partagé : choisissez le compte de la cliente dans la fenêtre de Meta");
  const expire = j.expires_in ? new Date(Date.now() + Number(j.expires_in) * 1000).toISOString() : null;   // jeton système : sans échéance
  const relies: string[] = [], deja: string[] = [];
  for (const c of comptes) {
    // Un compte déjà relié par Facebook le reste : cette connexion-là donne plus (concurrents, messages par la Page)
    const { data: avant } = await db.from("meta_comptes").select("id, connexion, jeton_page").eq("reseau", "instagram").eq("meta_id", String(c.id)).maybeSingle();
    if (avant?.connexion === "facebook" && avant.jeton_page) { deja.push(c.username); continue; }
    const ligne = { reseau: "instagram", meta_id: String(c.id), connexion: "instagram", liaison_id: null, page_id: null, nom: c.name || c.username, identifiant: c.username ?? null,
      photo_url: c.profile_picture_url ?? null, jeton_page: j.access_token, jeton_expire_le: expire, jeton_renouvele_le: new Date().toISOString(), jeton_erreur: null, modifie_le: new Date().toISOString() };
    const { error } = await db.from("meta_comptes").upsert(ligne, { onConflict: "reseau,meta_id" });
    if (error) throw new Error(error.message);
    relies.push(c.username ?? "");
  }
  if (!relies.length) return `@${deja.join(", @")} est déjà relié par Facebook`;
  return `ok-instagram:${relies.join(", ")}`;
}

// Relit les Pages de Lili et leurs comptes Instagram professionnels ; garde les associations déjà faites
async function actualiser(db: any, li: any) {
  const pages: any[] = [];
  let suite = `/me/accounts`;
  let params: Record<string, string> = { fields: "id,name,access_token,picture{url},instagram_business_account{id,username,name,profile_picture_url}", limit: "100" };
  for (let i = 0; i < 10 && suite; i++) {
    const j = await graph(suite, { params, jeton: li.jeton });
    pages.push(...(j.data ?? []));
    const n = j.paging?.next ? new URL(j.paging.next) : null;
    suite = n ? n.pathname.replace(`/${V}`, "") : ""; params = n ? Object.fromEntries(n.searchParams) : {};
    if (n) delete params.access_token;
  }
  const lignes: any[] = [];
  for (const p of pages) {
    lignes.push({ liaison_id: li.id, reseau: "facebook", meta_id: p.id, page_id: p.id, nom: p.name, identifiant: null, photo_url: p.picture?.data?.url ?? null, jeton_page: p.access_token, modifie_le: new Date().toISOString() });
    const ig = p.instagram_business_account;
    if (ig) lignes.push({ liaison_id: li.id, reseau: "instagram", connexion: "facebook", jeton_expire_le: null, jeton_erreur: null, meta_id: ig.id, page_id: p.id, nom: ig.name || ig.username, identifiant: ig.username, photo_url: ig.profile_picture_url ?? null, jeton_page: p.access_token, modifie_le: new Date().toISOString() });
  }
  if (lignes.length) {
    const { error } = await db.from("meta_comptes").upsert(lignes, { onConflict: "reseau,meta_id" });
    if (error) throw new Error(error.message);
  }
  return lignes.length;
}

// ---------- Publier ----------
function legendeDe(p: any) {
  const tags = (p.hashtags ?? []).map((h: string) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
  return [String(p.legende ?? "").trim(), tags].filter(Boolean).join("\n\n").slice(0, 2200);
}
async function urlsSignees(db: any, chemins: string[]) {
  if (!chemins.length) return [];
  const { data, error } = await db.storage.from("medias").createSignedUrls(chemins, 3600);
  if (error) throw new Error(error.message);
  return (data ?? []).map((x: any) => x.signedUrl);
}
async function attendreConteneur(id: string, jeton: string, essais: number) {
  for (let i = 0; i < essais; i++) {
    const j = await graph(`/${id}`, { params: { fields: "status_code,status" }, jeton });
    if (j.status_code === "FINISHED") return true;
    if (j.status_code === "ERROR" || j.status_code === "EXPIRED") throw new Error(`Instagram n'a pas pu préparer le média (${j.status || j.status_code})`);
    await attendre(3000);
  }
  return false;   // encore en préparation (vidéo) : on reprendra au prochain passage
}
// Stickers posés dans l'éditeur des visuels (publication_medias.cadrage.habillage.calques, t = "interactif") que
// l'API de Meta accepte (06/12/2026) : les mentions deviennent des identifications (user_tags, stories, réels, photos),
// le sondage ou l'invitation à commenter d'un réel ou d'un post deviennent un « caption add-on » (poll_attachment,
// is_comment_prompt_used ; pas dans les stories). Le reste (lien, quiz, questions…) se pose depuis le téléphone de Lili.
async function extrasInstagram(db: any, p: any) {
  const { data: liens } = await db.from("publication_medias").select("rang, cadrage").eq("publication_id", p.id).order("rang");
  const parVisuel = (liens ?? []).map((l: any) => (Array.isArray(l.cadrage?.habillage?.calques) ? l.cadrage.habillage.calques : []).filter((c: any) => c?.t === "interactif"));
  const nom = (t: string) => String(t || "").trim().replace(/^@/, "").replace(/[^\w.]/g, "").slice(0, 30);
  const borne = (v: any) => Math.min(1, Math.max(0, Number(v) || 0.5));
  const tags = (i: number, avecPlace: boolean) => (parVisuel[i] ?? []).filter((c: any) => c.genre === "mention" && nom(c.texte))
    .slice(0, 20).map((c: any) => avecPlace ? { username: nom(c.texte), x: borne(c.x), y: borne(c.y) } : { username: nom(c.texte) });
  const tous = parVisuel.flat();
  const ajout: Record<string, string> = {};
  if (p.format !== "story") {
    const sondage = tous.find((c: any) => c.genre === "sondage");
    const options = sondage ? String(sondage.options || "").split(/\n+/).map((o) => o.trim().slice(0, 25)).filter(Boolean).slice(0, 4) : [];
    if (options.length >= 2) ajout.poll_attachment = JSON.stringify(Object.fromEntries(options.map((o, k) => ["option_" + "abcd"[k], o])));
    else if (tous.some((c: any) => c.genre === "commenter")) ajout.is_comment_prompt_used = "true";
  }
  return { tags, ajout };
}
// Crée un conteneur avec les extras ; si Meta les refuse, recommence sans eux et le dit (la publication part quand même)
async function conteneurAvec(ig: string, jeton: string, params: Record<string, string>, extras: Record<string, string>, avert: string[]) {
  if (!Object.keys(extras).length) return (await graph(`/${ig}/media`, { method: "POST", jeton, params })).id;
  try { return (await graph(`/${ig}/media`, { method: "POST", jeton, params: { ...params, ...extras } })).id; }
  catch (e) {
    avert.push(`publiée sans ${Object.keys(extras).map((k) => k === "user_tags" ? "les identifications" : k === "poll_attachment" ? "le sondage" : k === "cover_url" || k === "thumb_offset" ? "la couverture choisie" : "l'invitation à commenter").join(" ni ")} (Meta : ${(e as Error).message.slice(0, 160)})`);
    return (await graph(`/${ig}/media`, { method: "POST", jeton, params })).id;
  }
}
// Story à plusieurs visuels : Instagram ne prend qu'un visuel par story, donc une story par visuel, publiées dans l'ordre
// (10/12/2026 : seule la première partait, la vidéo de la 2e slide était oubliée). L'avancement est gardé dans
// diffusions.conteneur (JSON {i, c, ids}) : une vidéo encore en préparation reprend au passage suivant, une erreur
// ne republie jamais une story déjà en ligne.
function etatStories(v: any) {
  if (typeof v === "string" && v.startsWith("{")) { try { const j = JSON.parse(v); if (Array.isArray(j.ids)) return { i: Number(j.i) || 0, c: j.c ?? null, ids: j.ids as string[] }; } catch { /* ancien format */ } }
  return { i: 0, c: (v as string | null) ?? null, ids: [] as string[] };
}
async function publierStories(db: any, d: any, urls: string[], types: string[], ex: any, jeton: string, ig: string) {
  if (!urls.length) throw new Error("Instagram demande au moins un visuel");
  const et = etatStories(d.conteneur), avert: string[] = [];
  const garder = async () => { d.conteneur = JSON.stringify(et); await db.from("diffusions").update({ conteneur: d.conteneur }).eq("id", d.id); };
  const n = Math.min(urls.length, 20);
  while (et.i < n) {
    const video = types[et.i] === "video";
    if (!et.c) {
      et.c = await conteneurAvec(ig, jeton, { media_type: "STORIES", [video ? "video_url" : "image_url"]: urls[et.i] }, (() => { const t = ex.tags(et.i, true); return t.length ? { user_tags: JSON.stringify(t) } : {}; })(), avert);
      await garder();
    }
    try {
      if (!(await attendreConteneur(et.c!, jeton, video ? 15 : 10))) return { enCours: true };   // vidéo en préparation
    } catch (e) { et.c = null; await garder(); throw new Error(`story ${et.i + 1} sur ${n} : ${(e as Error).message}`); }
    const pub = await graph(`/${ig}/media_publish`, { method: "POST", jeton, params: { creation_id: et.c! } });
    et.ids.push(pub.id); et.i++; et.c = null; await garder();
  }
  const info = await graph(`/${et.ids[0]}`, { params: { fields: "permalink" }, jeton }).catch(() => ({}));
  return { id: et.ids.join(","), lien: (info as any).permalink ?? null, avert: avert.length ? avert.join(" ; ").slice(0, 400) : null };
}
async function publierInstagram(db: any, d: any, p: any, c: any) {
  const jeton = c.jeton_page, ig = c.meta_id, legende = legendeDe(p);
  // Couverture d'un Reel (10/12/2026) : photo préparée en JPEG 9:16 ({ type: "couverture" }) -> cover_url, ou image de
  // la vidéo ({ offset_ms } sur la vidéo) -> thumb_offset. Meta : cover_url l'emporte sur thumb_offset.
  const tous = (d.medias ?? []) as any[], couv = tous.find((m) => m.type === "couverture");
  const medias = tous.filter((m) => m.type !== "couverture");
  const urls = await urlsSignees(db, medias.map((m: any) => m.chemin));
  const types = medias.map((m: any) => m.type);
  const couverture: Record<string, string> = {};
  if (couv) couverture.cover_url = (await urlsSignees(db, [couv.chemin]))[0];
  else if (Number.isFinite(Number(medias[0]?.offset_ms)) && Number(medias[0].offset_ms) > 0) couverture.thumb_offset = String(Math.round(Number(medias[0].offset_ms)));
  const ex = await extrasInstagram(db, p), avert: string[] = [];
  const avecTags = (t: any[]) => t.length ? { user_tags: JSON.stringify(t) } : {};
  if (p.format === "story") return await publierStories(db, d, urls, types, ex, jeton, ig);
  let conteneur = d.conteneur as string | null;
  if (!conteneur) {
    if (!urls.length) throw new Error("Instagram demande au moins un visuel");
    if (types[0] === "video" && urls.length === 1) {
      conteneur = await conteneurAvec(ig, jeton, { media_type: "REELS", video_url: urls[0], caption: legende, share_to_feed: "true" }, { ...avecTags(ex.tags(0, false)), ...ex.ajout, ...couverture }, avert);
    } else if (urls.length === 1) {
      conteneur = await conteneurAvec(ig, jeton, { image_url: urls[0], caption: legende }, { ...avecTags(ex.tags(0, true)), ...ex.ajout }, avert);
    } else {
      const enfants: string[] = [];
      for (let i = 0; i < Math.min(urls.length, 20); i++) {
        const params: Record<string, string> = types[i] === "video" ? { media_type: "VIDEO", video_url: urls[i], is_carousel_item: "true" } : { image_url: urls[i], is_carousel_item: "true" };
        const id = await conteneurAvec(ig, jeton, params, avecTags(ex.tags(i, types[i] !== "video")), avert);
        if (types[i] === "video") await attendreConteneur(id, jeton, 40);
        enfants.push(id);
      }
      conteneur = await conteneurAvec(ig, jeton, { media_type: "CAROUSEL", children: enfants.join(","), caption: legende }, ex.ajout, avert);
    }
    await db.from("diffusions").update({ conteneur, erreur: avert.length ? avert.join(" ; ").slice(0, 400) : null }).eq("id", d.id);
  }
  const pret = await attendreConteneur(conteneur!, jeton, types.includes("video") ? 15 : 10);
  if (!pret) return { enCours: true };
  const pub = await graph(`/${ig}/media_publish`, { method: "POST", jeton, params: { creation_id: conteneur! } });
  const info = await graph(`/${pub.id}`, { params: { fields: "permalink" }, jeton }).catch(() => ({}));
  return { id: pub.id, lien: info.permalink ?? null, avert: avert.length ? avert.join(" ; ").slice(0, 400) : (d.erreur && /^publiée sans/.test(d.erreur) ? d.erreur : null) };
}
async function publierFacebook(db: any, d: any, p: any, c: any) {
  const jeton = c.jeton_page, page = c.meta_id, message = legendeDe(p);
  const medias = ((d.medias ?? []) as any[]).filter((m) => m.type !== "couverture");   // couverture : Instagram seulement
  const urls = await urlsSignees(db, medias.map((m: any) => m.chemin));
  const types = medias.map((m: any) => m.type);
  let id: string;
  if (types[0] === "video") {
    id = (await graph(`/${page}/videos`, { method: "POST", jeton, params: { file_url: urls[0], description: message } })).id;
  } else if (urls.length === 1) {
    const r = await graph(`/${page}/photos`, { method: "POST", jeton, params: { url: urls[0], caption: message } });
    id = r.post_id || r.id;
  } else if (urls.length > 1) {
    const photos: string[] = [];
    for (const u of urls.slice(0, 10)) photos.push((await graph(`/${page}/photos`, { method: "POST", jeton, params: { url: u, published: "false" } })).id);
    const params: Record<string, string> = { message };
    photos.forEach((ph, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: ph }); });
    id = (await graph(`/${page}/feed`, { method: "POST", jeton, params })).id;
  } else {
    const params: Record<string, string> = { message };
    if (p.lien) params.link = p.lien;
    id = (await graph(`/${page}/feed`, { method: "POST", jeton, params })).id;
  }
  const info = await graph(`/${id}`, { params: { fields: "permalink_url" }, jeton }).catch(() => ({}));
  return { id, lien: info.permalink_url ?? `https://www.facebook.com/${id}` };
}
async function executer(db: any, d: any) {
  const { data: p } = await db.from("publications").select("id, espace_id, titre, legende, hashtags, lien, format, statut, corbeille_le").eq("id", d.publication_id).single();
  if (!p || p.corbeille_le) { await db.from("diffusions").update({ etat: "annulee", erreur: "publication à la corbeille" }).eq("id", d.id); return; }
  const { data: c } = await db.from("meta_comptes").select("*").eq("id", d.compte_id).maybeSingle();
  if (!c?.jeton_page) { await db.from("diffusions").update({ etat: "erreur", erreur: "compte non relié : Réglages › Réseaux sociaux" }).eq("id", d.id); return; }
  await db.from("diffusions").update({ etat: "en-cours", tentatives: (d.tentatives ?? 0) + 1 }).eq("id", d.id);
  try {
    const r: any = d.reseau === "instagram" ? await publierInstagram(db, d, p, c) : await publierFacebook(db, d, p, c);
    if (r.enCours) { await db.from("diffusions").update({ etat: "en-cours" }).eq("id", d.id); return; }   // vidéo en préparation : prochain passage
    await db.from("diffusions").update({ etat: "publiee", meta_media_id: r.id, lien: r.lien, erreur: r.avert ?? null, publiee_le: new Date().toISOString() }).eq("id", d.id);
    // Toutes les diffusions demandées sont en ligne : la publication passe « publiée » (le client voit le lien)
    const { data: reste } = await db.from("diffusions").select("id").eq("publication_id", p.id).in("etat", ["programmee", "en-cours", "erreur"]);
    if (!reste?.length) {
      const { data: toutes } = await db.from("diffusions").select("reseau, lien").eq("publication_id", p.id).eq("etat", "publiee");
      const lien = (toutes ?? []).find((x: any) => x.reseau === "instagram")?.lien ?? (toutes ?? [])[0]?.lien ?? null;
      await db.from("publications").update({ statut: "publie", lien_en_ligne: lien }).eq("id", p.id);
    }
  } catch (e) {
    const msg = (e as Error).message.slice(0, 400);
    // Une erreur passagère est retentée (3 fois au plus) ; ensuite Lili voit l'erreur et choisit
    const definitif = /permission|autoris|token|jeton|expired|invalid|session|\(#?190\)|#10\b|#200\b/i.test(msg);
    if (definitif) {
      if (c.connexion === "instagram") await db.from("meta_comptes").update({ jeton_erreur: msg }).eq("id", c.id);   // compte relié sans Facebook
      else await db.from("meta_liaison").update({ derniere_erreur: msg }).not("id", "is", null);
    }
    await db.from("diffusions").update({ etat: (d.tentatives ?? 0) + 1 < 3 && !definitif ? "programmee" : "erreur", erreur: msg,
      prevue_le: new Date(Date.now() + 10 * 60_000).toISOString(),
      // Stories déjà en ligne gardées : le nouvel essai reprend à la suivante au lieu de tout republier
      conteneur: etatStories(d.conteneur).ids.length ? JSON.stringify({ ...etatStories(d.conteneur), c: null }) : null }).eq("id", d.id);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = base();

  // Retour de Facebook après l'accord de Lili
  if (req.method === "GET") {
    const q = new URL(req.url).searchParams;
    if (q.get("error")) return retourSite(q.get("error_description") || "accord refusé");
    const brut = q.get("state") ?? "", parInstagram = brut.startsWith("ig.");
    const etat = await lireEtat(parInstagram ? brut.slice(3) : brut), code = q.get("code");
    if (parInstagram) {
      if (!etat || !code) return retourSite("lien expiré : recommencez");
      try { return retourSite(await relierInstagram(db, code)); } catch (e) { return retourSite((e as Error).message); }
    }
    if (!etat || !code) return retourSite("lien expiré : recommencez");
    try {
      const ap = await application(db);
      const court = await graph("/oauth/access_token", { params: { client_id: ap.id, client_secret: ap.secret, redirect_uri: RETOUR, code } });
      const long = await graph("/oauth/access_token", { params: { grant_type: "fb_exchange_token", client_id: ap.id, client_secret: ap.secret, fb_exchange_token: court.access_token } });
      const moi = await graph("/me", { params: { fields: "id,name" }, jeton: long.access_token });
      const expire = long.expires_in ? new Date(Date.now() + long.expires_in * 1000).toISOString() : null;
      const { data: avant } = await db.from("meta_liaison").select("id").eq("personne_id", etat.p).maybeSingle();
      const ligne = { personne_id: etat.p, meta_user_id: moi.id, nom: moi.name, jeton: long.access_token, expire_le: expire, derniere_erreur: null, modifie_le: new Date().toISOString() };
      const { data: li, error } = avant ? await db.from("meta_liaison").update(ligne).eq("id", avant.id).select("*").single() : await db.from("meta_liaison").insert(ligne).select("*").single();
      if (error) throw new Error(error.message);
      const n = await actualiser(db, li);
      return retourSite(n ? "ok" : "aucun compte trouvé : vérifiez vos accès aux Pages");
    } catch (e) {
      return retourSite((e as Error).message);
    }
  }

  const b = await req.json().catch(() => ({}));
  if (parCron(req)) {
    const { data: file } = await db.from("diffusions").select("*").in("etat", ["programmee", "en-cours"]).lte("prevue_le", new Date().toISOString()).order("prevue_le").limit(10);
    for (const d of file ?? []) await executer(db, d);
    return json({ ok: true, traitees: (file ?? []).length });
  }
  const a = await appelant(db, req);
  if (!estLili(a)) return json({ erreur: "réservé à Lili, avec son code à 6 chiffres" }, 403);
  try {
    switch (b.action) {
      case "identifiants": {
        const id = String(b.app_id ?? "").trim(), secret = String(b.app_secret ?? "").trim(), config = String(b.config_id ?? "").trim();
        if (!/^\d{6,20}$/.test(id)) return json({ erreur: "App ID invalide (que des chiffres)" }, 400);
        if (secret && !/^[0-9a-f]{20,64}$/i.test(secret)) return json({ erreur: "clé secrète invalide" }, 400);
        if (config && !/^\d{6,20}$/.test(config)) return json({ erreur: "identifiant de configuration invalide (que des chiffres)" }, 400);
        const { data: avant } = await db.from("meta_application").select("app_secret").maybeSingle();
        if (!secret && !avant?.app_secret) return json({ erreur: "collez la clé secrète" }, 400);
        // Vérifie le couple App ID / clé secrète auprès de Meta avant de le garder
        await graph(`/${id}`, { params: { fields: "id,name", access_token: `${id}|${secret || avant!.app_secret}` } });
        const { error } = await db.from("meta_application").upsert({ id: true, app_id: id, app_secret: secret || avant!.app_secret, config_id: config || null, modifie_le: new Date().toISOString() });
        if (error) throw new Error(error.message);
        appli = null;
        return json({ ok: true });
      }
      case "identifiants_instagram": {
        const config = String(b.config_id ?? "").trim();
        if (!/^\d{6,20}$/.test(config)) return json({ erreur: "identifiant de configuration invalide (que des chiffres)" }, 400);
        const { error } = await db.from("meta_application").upsert({ id: true, ig_app_id: config, modifie_le: new Date().toISOString() });
        if (error) throw new Error(error.message);
        appli = null;
        return json({ ok: true });
      }
      case "connecter_instagram": {
        const ap = await application(db);
        if (!ap.id || !ap.igConfig) return json({ erreur: "collez d'abord l'identifiant de la configuration Instagram (Réglages › Réseaux sociaux)" }, 400);
        // prompt=login : Meta redemande la connexion à chaque fois, pour relier un compte de cliente après l'autre
        const p = new URLSearchParams({ client_id: ap.id, config_id: ap.igConfig, response_type: "code", override_default_response_type: "true",
          redirect_uri: RETOUR, prompt: "login", state: "ig." + await signerEtat(a!.id) });
        return json({ url: `https://www.facebook.com/${V}/dialog/oauth?${p}` });
      }
      case "retirer_instagram": {
        const { error } = await db.from("meta_comptes").update({ jeton_page: null, jeton_expire_le: null, jeton_erreur: DECONNECTE, modifie_le: new Date().toISOString() })
          .eq("id", b.compte_id).eq("connexion", "instagram");
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      case "connecter": {
        const ap = await application(db);
        if (!ap.id || !ap.secret) return json({ erreur: "collez d'abord les identifiants de l'application Meta (Réglages › Réseaux sociaux)" }, 400);
        const p = new URLSearchParams({ client_id: ap.id, redirect_uri: RETOUR, state: await signerEtat(a!.id), response_type: "code" });
        if (ap.config) p.set("config_id", ap.config); else p.set("scope", PERMISSIONS.join(","));
        return json({ url: `https://www.facebook.com/${V}/dialog/oauth?${p}` });
      }
      case "actualiser": {
        const { data: li } = await db.from("meta_liaison").select("*").order("cree_le").limit(1).maybeSingle();
        if (!li?.jeton) return json({ erreur: "compte Facebook pas encore relié" }, 400);
        try { return json({ ok: true, comptes: await actualiser(db, li) }); }
        catch (e) { await db.from("meta_liaison").update({ derniere_erreur: (e as Error).message }).eq("id", li.id); throw e; }
      }
      case "programmer": {
        const reseaux: string[] = (Array.isArray(b.reseaux) ? b.reseaux : []).filter((r: string) => r === "instagram" || r === "facebook");
        const { data: p } = await db.from("publications").select("id, espace_id, date_prevue").eq("id", b.publication_id).single();
        if (!p || !reseaux.length) return json({ erreur: "publication ou réseau manquant" }, 400);
        const medias = (Array.isArray(b.medias) ? b.medias : []).filter((m: any) => typeof m?.chemin === "string" && m.chemin.startsWith(`${p.espace_id}/`)).slice(0, 20);
        const quand = b.quand === "maintenant" || !p.date_prevue || new Date(p.date_prevue) < new Date() ? new Date().toISOString() : p.date_prevue;
        const resultats: Record<string, string> = {};
        for (const r of reseaux) {
          const { data: c } = await db.from("meta_comptes").select("id").eq("espace_id", p.espace_id).eq("reseau", r).limit(1).maybeSingle();
          if (!c) { resultats[r] = "aucun compte " + r + " associé à ce client"; continue; }
          const { error } = await db.from("diffusions").upsert({ publication_id: p.id, reseau: r, compte_id: c.id, etat: "programmee", prevue_le: quand, medias, conteneur: null, erreur: null, tentatives: 0, cree_par: a!.id },
            { onConflict: "publication_id,reseau" });
          resultats[r] = error ? error.message : "programmee";
        }
        // Statut « programmée » côté studio ; publication tout de suite si demandé
        await db.from("publications").update({ statut: "programme" }).eq("id", p.id).in("statut", ["valide", "a-valider", "modifs-demandees", "en-creation", "idee"]);
        if (b.quand === "maintenant") {
          const { data: ds } = await db.from("diffusions").select("*").eq("publication_id", p.id).eq("etat", "programmee");
          for (const d of ds ?? []) await executer(db, d);
        }
        const { data: etat } = await db.from("diffusions").select("reseau, etat, lien, erreur, prevue_le").eq("publication_id", p.id);
        return json({ ok: true, resultats, diffusions: etat });
      }
      case "annuler": {
        await db.from("diffusions").update({ etat: "annulee" }).eq("publication_id", b.publication_id).eq("reseau", b.reseau).in("etat", ["programmee", "erreur"]);
        return json({ ok: true });
      }
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    return json({ erreur: (e as Error).message }, 502);
  }
});

// Statistiques Instagram et Facebook des clientes de Lili (03/12/2026), par l'API officielle de Meta.
//  POST (pg_cron, clé de synchro), toutes les heures : relève chaque compte associé à une cliente.
//  Session de Lili (avec son code) :
//    { action: "actualiser", espace_id? }            -> relève tout de suite (une cliente, ou toutes)
//    { action: "concurrent", espace_id, identifiant } -> relève un compte Instagram public suivi par Lili
//    { action: "rapport", espace_id?, mois? }        -> prépare le rapport du mois (table rapports, interne)
//    { action: "couverture", espace_id }             -> reprend tout de suite la couverture de sa Page Facebook
//  Le 1er du mois, le passage de 7 h (Paris) prépare les rapports du mois écoulé, sans rien partager : chiffres par
//    réseau (table rapports) et, par cliente, le rapport PDF du mois (table rapports_mois) avec le mot de Lili proposé
//    par Claude. Lili relit, puis l'envoie à la cliente d'un clic depuis la rubrique Rapports (jamais automatiquement).
// Ce qui est relevé (chaque appel à Meta est tenté seul en cas de refus : une mesure retirée par Meta n'arrête rien) :
//  Instagram : abonnés, portée, vues, comptes engagés, interactions, j'aime, commentaires, partages, enregistrements,
//    clics sur les liens, abonnements gagnés et perdus (par jour) ; chaque publication des 60 derniers jours ;
//    stories (24 h chez Meta) ; public (âge, genre, villes, pays) et heures en ligne, une fois par jour.
//  Facebook : abonnés, vues, vues uniques, engagements, abonnements gagnés et perdus ; 25 dernières publications.
//    Et la photo de couverture de la Page, reprise en couverture de l'espace quand elle change (couverture_facebook).
//  Historique (rattrapage) : à chaque passage horaire, un peu plus du passé que Meta garde (jours jusqu'à 2 ans,
//    anciennes publications), jusqu'à ce que tout soit récupéré ; colonnes meta_comptes.rattrapage_*.
//  Concurrents : business_discovery (abonnés, publications, j'aime et commentaires des 12 dernières publications).
// deno-lint-ignore-file no-explicit-any
import { claude } from "../_partage/ia.ts";
import { appelant, base, cors, estLili, json, noterPassage, parCron } from "../_partage/commun.ts";
import { hoteGraph } from "../_partage/meta.ts";


async function graph(chemin: string, params: Record<string, string>, jeton: string) {
  const p = new URLSearchParams({ ...params, access_token: jeton });
  const r = await fetch(`${hoteGraph(jeton)}${chemin}?${p}`);   // graph.instagram.com pour un compte relié sans Facebook
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = new Error(j.error?.error_user_msg || j.error?.message || `Meta a refusé (${r.status})`) as Error & { code?: number };
    e.code = j.error?.code;
    throw e;
  }
  return j;
}
// Refus passager de Meta : limite d'appels (4, 17, 32, 613, 80001…), erreur temporaire (1, 2), panne ou réseau (pas de
// code). On réessaiera plus tard, sans le prendre pour « pas de chiffre ». Les autres refus (mesure retirée #100, droit
// manquant) veulent dire que ce chiffre n'existe pas pour ce compte.
const passager = (e: unknown) => { const c = (e as { code?: number })?.code; return c == null || [1, 2, 4, 17, 32, 341, 613].includes(c) || (c >= 80000 && c < 80100); };

// Jour à Paris (AAAA-MM-JJ) et bornes en secondes UNIX
const jourParis = (d = new Date()) => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(d);
const heureParis = () => +new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "numeric", hourCycle: "h23" }).format(new Date());
function bornes(jour: string) {
  // minuit à Paris -> UTC : on prend l'écart du moment (heure d'été ou d'hiver)
  const midi = new Date(jour + "T12:00:00Z");
  const decalage = +new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "numeric", hourCycle: "h23" }).format(midi) - 12;
  const debut = Date.parse(jour + "T00:00:00Z") / 1000 - decalage * 3600;
  return { since: String(debut), until: String(debut + 86400) };
}
const moinsJours = (jour: string, n: number) => new Date(Date.parse(jour + "T12:00:00Z") - n * 86400000).toISOString().slice(0, 10);

// Lit des mesures « total_value » ; si Meta refuse le lot (une mesure retirée), on les tente une par une
async function totaux(chemin: string, mesures: string[], params: Record<string, string>, jeton: string) {
  const lire = (j: any) => {
    const o: Record<string, any> = {};
    for (const d of j.data ?? []) {
      const tv = d.total_value;
      if (tv?.breakdowns?.length) {
        const r: Record<string, number> = {};
        for (const x of tv.breakdowns[0].results ?? []) r[(x.dimension_values ?? []).join("|").toLowerCase()] = x.value;
        o[d.name] = r;
        if (tv.value != null) o[d.name + "_total"] = tv.value;
      } else if (tv && tv.value != null) o[d.name] = tv.value;
      else if (d.values?.length) o[d.name] = d.values.reduce((s: number, v: any) => s + (typeof v.value === "number" ? v.value : 0), 0);
    }
    return o;
  };
  try { return lire(await graph(chemin, { ...params, metric: mesures.join(",") }, jeton)); }
  catch (e) {
    if (passager(e)) throw e;
    const o: Record<string, any> = {};
    for (const m of mesures) {
      try { Object.assign(o, lire(await graph(chemin, { ...params, metric: m }, jeton))); }
      catch (x) { if (passager(x)) throw x; /* mesure indisponible */ }
    }
    return o;
  }
}

async function enregistrerJour(db: any, compte_id: string, jour: string, valeurs: Record<string, any>) {
  const { data: avant } = await db.from("stats_jours").select("valeurs").eq("compte_id", compte_id).eq("jour", jour).maybeSingle();
  await db.from("stats_jours").upsert({ compte_id, jour, valeurs: { ...(avant?.valeurs ?? {}), ...valeurs }, maj_le: new Date().toISOString() });
}

// ---------- Instagram ----------
const IG_JOUR = ["reach", "views", "accounts_engaged", "total_interactions", "likes", "comments", "shares", "saves", "replies", "profile_links_taps"];
const IG_POST = ["reach", "views", "likes", "comments", "saved", "shares", "total_interactions", "profile_visits", "follows"];
const IG_REEL = ["reach", "views", "likes", "comments", "saved", "shares", "total_interactions", "ig_reels_avg_watch_time"];
const IG_STORY = ["reach", "views", "replies", "shares", "total_interactions", "follows", "profile_visits"];

function genreIg(m: any) {
  if (m.media_product_type === "STORY") return "story";
  if (m.media_product_type === "REELS") return "reel";
  if (m.media_type === "CAROUSEL_ALBUM") return "carrousel";
  if (m.media_type === "VIDEO") return "video";
  return "post";
}

async function jourInstagram(c: any, jour: string): Promise<Record<string, any>> {
  const b = bornes(jour), j = c.jeton_page;
  const v = await totaux(`/${c.meta_id}/insights`, IG_JOUR, { period: "day", metric_type: "total_value", ...b }, j);
  const f = await totaux(`/${c.meta_id}/insights`, ["follows_and_unfollows"], { period: "day", metric_type: "total_value", breakdown: "follow_type", ...b }, j);
  const fu = f.follows_and_unfollows ?? {};
  return { ...v, gagnes: fu.follower ?? null, perdus: fu.non_follower ?? null };
}

// Une publication Instagram et ses chiffres (vie entière)
async function mediaInstagram(db: any, c: any, m: any) {
  const genre = genreIg(m);
  const v = await totaux(`/${m.id}/insights`, genre === "reel" ? IG_REEL : IG_POST, {}, c.jeton_page);
  v.likes ??= m.like_count; v.comments ??= m.comments_count;
  await db.from("stats_medias").upsert({ media_id: m.id, compte_id: c.id, espace_id: c.espace_id, reseau: "instagram", genre, publie_le: m.timestamp, lien: m.permalink,
    apercu: m.thumbnail_url || m.media_url || null, legende: String(m.caption ?? "").slice(0, 2200), valeurs: v, maj_le: new Date().toISOString() });
}
const CHAMPS_IG = "id,caption,media_type,media_product_type,timestamp,permalink,thumbnail_url,media_url,like_count,comments_count";

async function releverInstagram(db: any, c: any, complet: boolean) {
  const j = c.jeton_page, aujourdhui = jourParis();
  const profil = await graph(`/${c.meta_id}`, { fields: "followers_count,follows_count,media_count" }, j);
  const jours = complet ? [aujourdhui, moinsJours(aujourdhui, 1), moinsJours(aujourdhui, 2)] : [aujourdhui];
  for (const jour of jours) {
    const valeurs = await jourInstagram(c, jour);
    if (jour === aujourdhui) Object.assign(valeurs, { abonnes: profil.followers_count, abonnements: profil.follows_count, publications: profil.media_count });
    await enregistrerJour(db, c.id, jour, valeurs);
  }

  // Publications des 60 derniers jours : chaque heure pour celles de moins de 7 jours, une fois par jour ensuite
  const { data: connus } = await db.from("stats_medias").select("media_id, maj_le").eq("compte_id", c.id);
  const majDe = new Map((connus ?? []).map((x: any) => [x.media_id, Date.parse(x.maj_le)]));
  const liste = await graph(`/${c.meta_id}/media`, { fields: CHAMPS_IG, limit: "50" }, j);
  const maintenant = Date.now();
  for (const m of liste.data ?? []) {
    const age = maintenant - Date.parse(m.timestamp);
    if (age > 60 * 86400000 && majDe.has(m.id)) continue;
    if (age > 7 * 86400000 && maintenant - ((majDe.get(m.id) as number) ?? 0) < 20 * 3600000) continue;
    await mediaInstagram(db, c, m);
  }

  // Stories en cours (lisibles 24 heures seulement)
  try {
    const st = await graph(`/${c.meta_id}/stories`, { fields: "id,media_type,timestamp,permalink,thumbnail_url,media_url" }, j);
    for (const s of st.data ?? []) {
      let v: Record<string, any> = {};
      try { v = await totaux(`/${s.id}/insights`, IG_STORY, {}, j); } catch { /* moins de 5 vues : Meta ne donne rien */ }
      try {
        const n = await totaux(`/${s.id}/insights`, ["navigation"], { breakdown: "story_navigation_action_type" }, j);
        if (n.navigation) v.navigation = n.navigation;
      } catch { /* idem */ }
      await db.from("stats_medias").upsert({ media_id: s.id, compte_id: c.id, espace_id: c.espace_id, reseau: "instagram", genre: "story", publie_le: s.timestamp, lien: s.permalink,
        apercu: s.thumbnail_url || s.media_url || null, legende: null, valeurs: v, maj_le: new Date().toISOString() });
    }
  } catch { /* pas de story */ }

  // Public et heures en ligne : une fois par jour
  const { data: au } = await db.from("stats_audience").select("maj_le").eq("compte_id", c.id).maybeSingle();
  if (!au || maintenant - Date.parse(au.maj_le) > 20 * 3600000) {
    const public_: Record<string, any> = {};
    for (const br of ["age", "gender", "city", "country"]) {
      for (const tf of ["this_month", "last_30_days"]) {
        try {
          const r = await totaux(`/${c.meta_id}/insights`, ["follower_demographics"], { period: "lifetime", metric_type: "total_value", timeframe: tf, breakdown: br }, j);
          if (r.follower_demographics) { public_[br] = r.follower_demographics; break; }
        } catch { /* moins de 100 abonnés */ }
      }
    }
    try {
      const b = bornes(moinsJours(jourParis(), 1));
      const o = await graph(`/${c.meta_id}/insights`, { metric: "online_followers", period: "lifetime", ...b }, j);
      const heures = o.data?.[0]?.values?.[0]?.value;
      if (heures && typeof heures === "object") public_.en_ligne = { jour: moinsJours(jourParis(), 1), heures };
    } catch { /* indisponible */ }
    const { data: avant } = await db.from("stats_audience").select("valeurs").eq("compte_id", c.id).maybeSingle();
    // Heures en ligne gardées par jour de la semaine (moyenne glissante) pour « meilleurs moments pour publier »
    const semaine = (avant?.valeurs?.semaine ?? {}) as Record<string, Record<string, number>>;
    if (public_.en_ligne) {
      const js = String(new Date(public_.en_ligne.jour + "T12:00:00Z").getUTCDay());
      const ancien = semaine[js] ?? {};
      const nouveau: Record<string, number> = {};
      for (const [h, n] of Object.entries(public_.en_ligne.heures as Record<string, number>)) nouveau[h] = ancien[h] != null ? Math.round(ancien[h] * 0.6 + n * 0.4) : n;
      semaine[js] = nouveau;
    }
    await db.from("stats_audience").upsert({ compte_id: c.id, valeurs: { ...(avant?.valeurs ?? {}), ...public_, semaine }, maj_le: new Date().toISOString() });
  }
}

// ---------- Facebook ----------
const FB_JOUR = ["page_media_view", "page_total_media_view_unique", "page_post_engagements", "page_daily_follows_unique", "page_daily_unfollows_unique", "page_views_total", "page_follows"];
async function releverFacebook(db: any, c: any, complet: boolean) {
  const j = c.jeton_page, aujourdhui = jourParis();
  let page: any;
  try { page = await graph(`/${c.meta_id}`, { fields: "followers_count,fan_count,cover{id,source}" }, j); }
  catch (e) { if (passager(e)) throw e; page = await graph(`/${c.meta_id}`, { fields: "followers_count,fan_count" }, j); }   // couverture refusée : les chiffres d'abord
  try { await couvertureFacebook(db, c, page.cover); } catch (e) { console.error("couverture", (e as Error).message); }   // jamais bloquant
  const jours = complet ? [aujourdhui, moinsJours(aujourdhui, 1), moinsJours(aujourdhui, 2)] : [aujourdhui];
  for (const jour of jours) {
    const valeurs = await jourFacebook(c, jour);
    if (jour === aujourdhui) valeurs.abonnes = page.followers_count ?? page.fan_count ?? null;
    await enregistrerJour(db, c.id, jour, valeurs);
  }
  const posts = await postsFacebook(c, { limit: "25" });
  for (const p of posts.data ?? []) await postFacebook(db, c, p);
}
// Couverture de la Page reprise en couverture de l'espace (09/12/2026) : seulement si elle a changé et si Lili n'a pas
// posé la sienne (espaces.couverture_facebook). Copiée dans le stockage : l'adresse du CDN de Meta expire.
async function couvertureFacebook(db: any, c: any, cover: any, forcer = false) {
  if (!c.espace_id || !cover?.id || !cover?.source) return false;
  const { data: e } = await db.from("espaces").select("id, couverture_path, couverture_facebook, couverture_fb_id").eq("id", c.espace_id).single();
  if (!e || e.couverture_facebook === false) return false;
  if (!forcer && e.couverture_fb_id === String(cover.id) && e.couverture_path) return false;
  const r = await fetch(cover.source);
  if (!r.ok) throw new Error(`couverture illisible (${r.status})`);
  const type = r.headers.get("content-type") ?? "image/jpeg";
  if (!/^image\/(jpeg|png|webp)/.test(type)) throw new Error("couverture : type " + type);
  const octets = new Uint8Array(await r.arrayBuffer());
  const chemin = `${e.id}/couverture-facebook-${String(cover.id).replace(/[^0-9a-z_]/gi, "")}.${type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg"}`;
  const { error } = await db.storage.from("medias").upload(chemin, octets, { contentType: type, upsert: true });
  if (error) throw new Error(error.message);
  await db.from("espaces").update({ couverture_path: chemin, couverture_fb_id: String(cover.id) }).eq("id", e.id);
  // L'ancienne couverture reprise de Facebook n'est plus utilisée nulle part : on la retire (jamais une couverture de Lili)
  if (e.couverture_path && e.couverture_path !== chemin && e.couverture_path.startsWith(`${e.id}/couverture-facebook-`)) await db.storage.from("medias").remove([e.couverture_path]);
  return true;
}
async function couvertures(db: any, espace_id: string) {
  const { data: comptes } = await db.from("meta_comptes").select("*").eq("espace_id", espace_id).eq("reseau", "facebook");
  for (const c of comptes ?? []) {
    const page = await graph(`/${c.meta_id}`, { fields: "cover{id,source}" }, c.jeton_page);
    if (page.cover?.source) return { couverture: await couvertureFacebook(db, c, page.cover, true) };
  }
  return { couverture: false, erreur: "Aucune Page Facebook associée avec une photo de couverture" };
}

const CHAMPS_FB = "id,message,created_time,permalink_url,full_picture,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)";
// Lire le nombre de commentaires d'une Page demande la permission « pages_read_user_content » (erreur #10 sinon).
// Tant que l'appli ne l'a pas, on relit les publications sans les commentaires plutôt que de tout bloquer.
const CHAMPS_FB_SANS_COMMENTAIRES = CHAMPS_FB.replace(",comments.summary(total_count).limit(0)", "");
const refusContenu = (e: unknown) => /pages_read_user_content|Page Public Content Access|\(#10\)/.test((e as Error)?.message ?? "");
async function postsFacebook(c: any, params: Record<string, string>) {
  if (!c.sans_commentaires) {
    try { return await graph(`/${c.meta_id}/posts`, { ...params, fields: CHAMPS_FB }, c.jeton_page); }
    catch (e) { if (!refusContenu(e)) throw e; c.sans_commentaires = true; }
  }
  return await graph(`/${c.meta_id}/posts`, { ...params, fields: CHAMPS_FB_SANS_COMMENTAIRES }, c.jeton_page);
}
async function jourFacebook(c: any, jour: string): Promise<Record<string, any>> {
  const v = await totaux(`/${c.meta_id}/insights`, FB_JOUR, { period: "day", ...bornes(jour) }, c.jeton_page);
  return { views: v.page_media_view ?? null, reach: v.page_total_media_view_unique ?? null, total_interactions: v.page_post_engagements ?? null,
    gagnes: v.page_daily_follows_unique ?? null, perdus: v.page_daily_unfollows_unique ?? null, visites: v.page_views_total ?? null,
    abonnes: typeof v.page_follows === "number" ? v.page_follows : null };
}
async function postFacebook(db: any, c: any, p: any) {
  const v = { likes: p.reactions?.summary?.total_count ?? 0, shares: p.shares?.count ?? 0 } as Record<string, number>;
  if (p.comments) v.comments = p.comments.summary?.total_count ?? 0;
  v.total_interactions = v.likes + (v.comments ?? 0) + v.shares;
  await db.from("stats_medias").upsert({ media_id: p.id, compte_id: c.id, espace_id: c.espace_id, reseau: "facebook", genre: "post", publie_le: p.created_time, lien: p.permalink_url,
    apercu: p.full_picture ?? null, legende: String(p.message ?? "").slice(0, 2200), valeurs: v, maj_le: new Date().toISOString() });
}

// ---------- Rattrapage de l'historique ----------
// À chaque passage, pour chaque compte pas encore rattrapé : quelques jours de plus vers le passé (du plus récent au
// plus ancien), puis une page d'anciennes publications. Arrêt des jours après 3 semaines de suite sans aucun chiffre
// (Meta n'a plus rien) ou 2 ans en arrière. Le nombre d'abonnés d'un jour passé est recalculé à rebours depuis le
// lendemain (abonnés - gagnés + perdus) et marqué « estimé ».
const RATTRAPAGE_JOURS = 20, RATTRAPAGE_MAX = 730, RATTRAPAGE_VIDES = 21;
async function rattraper(db: any, c: any, avant: number) {
  const aujourdhui = jourParis();
  let jour = c.rattrapage_jour ? moinsJours(c.rattrapage_jour, 1) : moinsJours(aujourdhui, 1), vides = c.rattrapage_vides ?? 0;
  const limite = moinsJours(aujourdhui, RATTRAPAGE_MAX);
  let joursFinis = vides >= RATTRAPAGE_VIDES || jour < limite;
  if (!joursFinis) {
    const { data: lendemain } = await db.from("stats_jours").select("valeurs").eq("compte_id", c.id).eq("jour", moinsJours(jour, -1)).maybeSingle();
    let suivant: Record<string, any> = lendemain?.valeurs ?? {};
    for (let i = 0; i < RATTRAPAGE_JOURS && Date.now() < avant && jour >= limite; i++) {
      let v: Record<string, any> = {};
      try { v = c.reseau === "instagram" ? await jourInstagram(c, jour) : await jourFacebook(c, jour); }
      catch (e) {
        // Refus passager (souvent la limite d'appels de Meta) : on s'arrête là, sans compter ce jour comme vide ; le
        // passage suivant reprendra au même jour. Avant le 05/12/2026, ces refus arrêtaient la remontée pour de bon.
        console.error("rattrapage", c.id, jour, (e as Error).message);
        break;
      }
      if (v.abonnes == null) delete v.abonnes;
      const plein = Object.values(v).some((x) => typeof x === "number");
      vides = plein ? 0 : vides + 1;
      const { data: deja } = await db.from("stats_jours").select("valeurs").eq("compte_id", c.id).eq("jour", jour).maybeSingle();
      const valeurs: Record<string, any> = { ...v };
      if (valeurs.abonnes == null && deja?.valeurs?.abonnes == null && suivant.abonnes != null && suivant.gagnes != null) {
        valeurs.abonnes = Math.max(0, +suivant.abonnes - (+suivant.gagnes || 0) + (+suivant.perdus || 0));
        valeurs.abonnes_estime = true;
      }
      if (plein || valeurs.abonnes != null) await enregistrerJour(db, c.id, jour, valeurs);
      suivant = { ...(deja?.valeurs ?? {}), ...valeurs };
      await db.from("meta_comptes").update({ rattrapage_jour: jour, rattrapage_vides: vides }).eq("id", c.id);
      if (vides >= RATTRAPAGE_VIDES) break;
      jour = moinsJours(jour, 1);
    }
    joursFinis = vides >= RATTRAPAGE_VIDES || jour < limite;
  }
  // Anciennes publications, une page par passage (celles déjà connues ne sont pas relues)
  let curseur = c.rattrapage_medias as string | null;
  if (curseur !== "fini" && Date.now() < avant) {
    const ig = c.reseau === "instagram";
    const params: Record<string, string> = { limit: "25" };
    if (curseur) params.after = curseur;
    const r = ig ? await graph(`/${c.meta_id}/media`, { ...params, fields: CHAMPS_IG }, c.jeton_page) : await postsFacebook(c, params);
    const { data: connus } = await db.from("stats_medias").select("media_id").eq("compte_id", c.id).in("media_id", (r.data ?? []).map((m: any) => m.id));
    const vus = new Set((connus ?? []).map((x: any) => x.media_id));
    for (const m of r.data ?? []) {
      if (vus.has(m.id) || Date.now() > avant) continue;
      try { if (ig) await mediaInstagram(db, c, m); else await postFacebook(db, c, m); } catch { /* publication sans chiffres */ }
    }
    curseur = r.paging?.next && r.paging?.cursors?.after ? r.paging.cursors.after : "fini";
    await db.from("meta_comptes").update({ rattrapage_medias: curseur }).eq("id", c.id);
  }
  if (joursFinis && curseur === "fini") await db.from("meta_comptes").update({ rattrapage_fini: true }).eq("id", c.id);
}

async function relever(db: any, espace_id?: string) {
  let q = db.from("meta_comptes").select("*").not("espace_id", "is", null);
  if (espace_id) q = q.eq("espace_id", espace_id);
  const { data: comptes } = await q;
  const complet = heureParis() === 6 || !!espace_id;           // une fois par jour, on reprend les 2 jours d'avant (Meta corrige jusqu'à 48 h)
  let n = 0;
  for (const c of comptes ?? []) {
    try {
      if (c.reseau === "instagram") await releverInstagram(db, c, complet); else await releverFacebook(db, c, complet);
      await db.from("meta_comptes").update({ stats_le: new Date().toISOString(), stats_erreur: null }).eq("id", c.id);
      n++;
    } catch (e) {
      await db.from("meta_comptes").update({ stats_erreur: (e as Error).message.slice(0, 300) }).eq("id", c.id);
    }
  }
  return n;
}

// Remontée de l'historique, dans son propre passage (tâche « statistiques-historique », à la 40e minute) : le relevé du
// jour de 7 comptes prenait déjà 77 s sur les 150 d'une fonction, il ne restait rien pour le passé (05/12/2026). Le
// temps est partagé entre les comptes et l'ordre tourne chaque heure, pour que chacun avance.
async function historique(db: any) {
  const debut = Date.now(), fin = debut + 120000;
  const { data: comptes } = await db.from("meta_comptes").select("*").not("espace_id", "is", null).eq("rattrapage_fini", false).order("id");
  const liste = comptes ?? [];
  const depart = liste.length ? new Date().getUTCHours() % liste.length : 0;
  const ordre = [...liste.slice(depart), ...liste.slice(0, depart)];
  let faits = 0;
  for (let i = 0; i < ordre.length; i++) {
    const reste = fin - Date.now();
    if (reste < 8000) break;
    try { await rattraper(db, ordre[i], Date.now() + reste / (ordre.length - i)); faits++; } catch (e) { console.error("rattrapage", ordre[i].id, (e as Error).message); }
  }
  return { comptes: ordre.length, faits };
}

// ---------- Concurrents (comptes Instagram publics) ----------
async function releverConcurrent(db: any, k: any) {
  // business_discovery n'existe que par la connexion Facebook : on interroge depuis un compte relié par Facebook
  const { data: c } = await db.from("meta_comptes").select("meta_id, jeton_page").eq("reseau", "instagram").eq("connexion", "facebook").not("jeton_page", "is", null)
    .order("espace_id", { ascending: true, nullsFirst: false }).limit(1).maybeSingle();
  if (!c) throw new Error("aucun compte Instagram relié pour interroger Meta");
  const r = await graph(`/${c.meta_id}`, { fields: `business_discovery.username(${k.identifiant}){username,name,profile_picture_url,followers_count,media_count,media.limit(12){like_count,comments_count,timestamp,media_product_type}}` }, c.jeton_page);
  const d = r.business_discovery ?? {}, ms = d.media?.data ?? [];
  const moy = (f: (m: any) => number) => ms.length ? Math.round(ms.reduce((s: number, m: any) => s + f(m), 0) / ms.length) : null;
  const valeurs = { abonnes: d.followers_count ?? null, publications: d.media_count ?? null, jaime_moyen: moy((m) => m.like_count ?? 0), commentaires_moyen: moy((m) => m.comments_count ?? 0),
    engagement: d.followers_count && ms.length ? Math.round(((moy((m) => (m.like_count ?? 0) + (m.comments_count ?? 0)) ?? 0) / d.followers_count) * 1000) / 10 : null,
    derniere_publication: ms[0]?.timestamp ?? null, par_semaine: ms.length > 1 ? Math.round((ms.length - 1) / Math.max(1, (Date.parse(ms[0].timestamp) - Date.parse(ms[ms.length - 1].timestamp)) / (7 * 86400000)) * 10) / 10 : null };
  const jour = jourParis(), h = (k.historique ?? []).filter((x: any) => x.jour !== jour).concat([{ jour, abonnes: valeurs.abonnes }]).slice(-400);
  await db.from("stats_concurrents").update({ nom: d.name ?? null, photo_url: d.profile_picture_url ?? null, valeurs, historique: h, erreur: null, maj_le: new Date().toISOString() }).eq("id", k.id);
}
async function concurrents(db: any, espace_id?: string, forcer = false) {
  let q = db.from("stats_concurrents").select("*");
  if (espace_id) q = q.eq("espace_id", espace_id);
  const { data } = await q;
  for (const k of data ?? []) {
    if (!forcer && k.maj_le && Date.now() - Date.parse(k.maj_le) < 20 * 3600000) continue;
    try { await releverConcurrent(db, k); }
    catch (e) { await db.from("stats_concurrents").update({ erreur: (e as Error).message.slice(0, 300), maj_le: new Date().toISOString() }).eq("id", k.id); }
  }
}

// ---------- Rapport du mois (table rapports, interne jusqu'au clic de Lili) ----------
async function rapport(db: any, mois: string, espace_id?: string) {
  const debut = mois.slice(0, 7) + "-01";
  const fin = new Date(Date.parse(debut + "T12:00:00Z")); fin.setUTCMonth(fin.getUTCMonth() + 1);
  let q = db.from("meta_comptes").select("id, reseau, espace_id").not("espace_id", "is", null);
  if (espace_id) q = q.eq("espace_id", espace_id);
  const { data: comptes } = await q;
  let n = 0;
  for (const c of comptes ?? []) {
    const { data: js } = await db.from("stats_jours").select("jour, valeurs").eq("compte_id", c.id).gte("jour", debut).lt("jour", fin.toISOString().slice(0, 10)).order("jour");
    if (!js?.length) continue;
    const somme = (k: string) => js.reduce((s: number, x: any) => s + (+x.valeurs?.[k] || 0), 0);
    const abonnes = [...js].reverse().find((x: any) => x.valeurs?.abonnes != null)?.valeurs?.abonnes ?? null;
    const portee = somme("reach"), vues = somme("views"), inter = somme("total_interactions");
    const { data: ms } = await db.from("stats_medias").select("valeurs").eq("compte_id", c.id).neq("genre", "story").gte("publie_le", debut).lt("publie_le", fin.toISOString());
    const reachPubs = (ms ?? []).reduce((s: number, m: any) => s + (+m.valeurs?.reach || 0), 0), interPubs = (ms ?? []).reduce((s: number, m: any) => s + (+m.valeurs?.total_interactions || 0), 0);
    const engagement = reachPubs ? Math.round((interPubs / reachPubs) * 1000) / 10 : portee ? Math.round((inter / portee) * 1000) / 10 : null;
    const { data: existant } = await db.from("rapports").select("id, source").eq("espace_id", c.espace_id).eq("mois", debut).eq("reseau", c.reseau).maybeSingle();
    if (existant && existant.source === "saisie") continue;           // Lili a saisi ses chiffres elle-même : on n'y touche pas
    const ligne = { espace_id: c.espace_id, mois: debut, reseau: c.reseau, abonnes, portee: portee || null, impressions: vues || null, interactions: inter || null, engagement, source: "meta" };
    if (existant) await db.from("rapports").update(ligne).eq("id", existant.id);
    else await db.from("rapports").insert({ ...ligne, visibilite: "interne" });
    n++;
  }
  return n;
}

// ---------- Rapport PDF du mois : une ligne par cliente, mot de Lili proposé par Claude (interne) ----------
const MOIS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const nomMois = (d: string) => MOIS_FR[+d.slice(5, 7) - 1] + " " + d.slice(0, 4);
const MOT_CONSIGNES = `Tu es Lili Rouzier, community manager freelance. Tu écris le court mot personnel qui ouvre le rapport mensuel
des réseaux sociaux d'une de tes clientes. Tu reçois les chiffres du mois et du mois d'avant, par réseau, et les meilleures
publications du mois. Écris en français, au vouvoiement, à la première personne, avec chaleur et simplicité : 3 à 5 phrases,
600 signes au plus. Dis ce qui a bien marché (avec un ou deux chiffres parlants), ce qui a moins marché sans dramatiser, et une
piste concrète pour le mois prochain. N'invente aucun chiffre ni fait qui ne soit dans les données. Pas d'émoticônes, pas de
listes, pas de titre, pas de formule de politesse finale ni de signature. Réponds avec le mot seul.`;

async function motDuMois(db: any, espace: any, mois: string, chiffres: any) {
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return null;
  const r = await claude(db, "statistiques", {
    max_tokens: 1200, system: MOT_CONSIGNES, output_config: { effort: "low" },
    messages: [{ role: "user", content: JSON.stringify({ cliente: espace.nom, metier: espace.metier ?? null, mois: nomMois(mois), ...chiffres }) }],
    betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
  } as any);
  if (r.stop_reason === "refusal") return null;
  const t = r.content.filter((c: any) => c.type === "text").map((c: any) => c.text).join("").trim();
  return t ? t.slice(0, 1500) : null;
}

async function rapportsPdf(db: any, mois: string, espace_id?: string) {
  const debut = mois.slice(0, 7) + "-01";
  const fin = new Date(Date.parse(debut + "T12:00:00Z")); fin.setUTCMonth(fin.getUTCMonth() + 1);
  const avant = new Date(Date.parse(debut + "T12:00:00Z")); avant.setUTCMonth(avant.getUTCMonth() - 1);
  const avantIso = avant.toISOString().slice(0, 10);
  let q = db.from("rapports").select("*").in("mois", [debut, avantIso]);
  if (espace_id) q = q.eq("espace_id", espace_id);
  const { data: lignes } = await q;
  const espaces = [...new Set((lignes ?? []).filter((l: any) => l.mois === debut).map((l: any) => l.espace_id))] as string[];
  let n = 0;
  const erreurs: string[] = [];
  for (const id of espaces) {
    const { data: existant } = await db.from("rapports_mois").select("id, mot, mot_agent, visibilite").eq("espace_id", id).eq("mois", debut).maybeSingle();
    if (existant && (existant.visibilite === "partage" || (existant.mot && !existant.mot_agent))) continue;   // déjà envoyé, ou mot écrit par Lili
    const { data: e } = await db.from("espaces").select("id, nom, metier, statut").eq("id", id).maybeSingle();
    if (!e || e.statut === "archive") continue;
    const { data: comptes } = await db.from("meta_comptes").select("id, reseau").eq("espace_id", id);
    const { data: top } = await db.from("stats_medias").select("genre, publie_le, legende, valeurs").in("compte_id", (comptes ?? []).map((c: any) => c.id))
      .gte("publie_le", debut).lt("publie_le", fin.toISOString()).neq("genre", "story").order("publie_le").limit(500);
    const meill = (top ?? []).sort((a: any, b: any) => (+b.valeurs?.total_interactions || 0) - (+a.valeurs?.total_interactions || 0)).slice(0, 3)
      .map((m: any) => ({ format: m.genre, le: String(m.publie_le).slice(0, 10), interactions: +m.valeurs?.total_interactions || 0, portee: +m.valeurs?.reach || null, legende: String(m.legende ?? "").slice(0, 160) }));
    const parReseau = (l: any) => ({ reseau: l.reseau, abonnes: l.abonnes, portee: l.portee, vues: l.impressions, interactions: l.interactions, engagement_pourcent: l.engagement });
    const chiffres = { ce_mois: (lignes ?? []).filter((l: any) => l.espace_id === id && l.mois === debut).map(parReseau),
      mois_precedent: (lignes ?? []).filter((l: any) => l.espace_id === id && l.mois === avantIso).map(parReseau), publications_du_mois: (top ?? []).length, meilleures_publications: meill };
    let mot: string | null = null;
    try { mot = await motDuMois(db, e, debut, chiffres); } catch (x) { erreurs.push(e.nom + " : " + (x as Error).message.slice(0, 120)); }
    const ligne = { espace_id: id, mois: debut, mot, mot_agent: !!mot, prepare_le: new Date().toISOString() };
    const { error } = existant ? await db.from("rapports_mois").update(ligne).eq("id", existant.id) : await db.from("rapports_mois").insert({ ...ligne, visibilite: "interne" });
    if (error) erreurs.push(e.nom + " : " + error.message); else n++;
  }
  // Une notification à Lili : les rapports du mois sont prêts à relire et envoyer
  if (n && !espace_id) {
    const { data: lili } = await db.from("personnes").select("id").eq("role", "proprietaire").order("cree_le").limit(1).maybeSingle();
    const { data: j } = await db.from("journal").insert({ espace_id: null, acteur_id: null, action: "agent.rapports", objet_type: null, visibilite: "interne",
      details: { texte: (n > 1 ? n + " rapports" : "Le rapport") + (/^[ao]/.test(nomMois(debut)) ? " d'" : " de ") + nomMois(debut) + (n > 1 ? " sont prêts" : " est prêt") + " : à relire et envoyer à vos clientes", mois: debut } }).select("id").single();
    if (lili && j) await db.from("notifications").insert({ personne_id: lili.id, journal_id: j.id });
  }
  return { rapports: n, erreurs };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = base(), b = await req.json().catch(() => ({}));
  try {
    if (parCron(req) && b.action === "historique") return json(await historique(db));
    if (parCron(req)) {
      const debut = new Date();
      try {
        const n = await relever(db);
        await concurrents(db);
        const jour = jourParis();
        let rapports = 0;
        let pdf = { rapports: 0, erreurs: [] as string[] };
        if (jour.endsWith("-01") && heureParis() === 7) { rapports = await rapport(db, moinsJours(jour, 1)); pdf = await rapportsPdf(db, moinsJours(jour, 1)); }
        // Une trace par jour (6 h) et à chaque rapport du mois : la page Agents n'a pas besoin des 24 relevés
        if (heureParis() === 6 || rapports) await noterPassage(db, "statistiques", debut, n + " compte" + (n > 1 ? "s" : "") + " relevé" + (n > 1 ? "s" : "") + (rapports ? ", rapport du mois préparé" : "") + (pdf.rapports ? ", " + pdf.rapports + " rapport" + (pdf.rapports > 1 ? "s" : "") + " PDF à envoyer" : ""), { comptes: n, rapports, rapports_pdf: pdf.rapports }, pdf.erreurs.length ? pdf.erreurs.join(" · ") : null);
        return json({ comptes: n });
      } catch (e) { await noterPassage(db, "statistiques", debut, "Relevé interrompu", {}, (e as Error).message); throw e; }
    }
    const a = await appelant(db, req);
    if (!estLili(a)) return json({ erreur: "réservé à Lili, avec son code à 6 chiffres" }, 403);
    const espace = typeof b.espace_id === "string" && /^[0-9a-f-]{36}$/.test(b.espace_id) ? b.espace_id : undefined;
    if (b.action === "actualiser") { const n = await relever(db, espace); await concurrents(db, espace, true); return json({ comptes: n }); }
    if (b.action === "couverture") { if (!espace) return json({ erreur: "cliente manquante" }, 400); return json(await couvertures(db, espace)); }
    if (b.action === "concurrent") {
      const id = String(b.identifiant ?? "").trim().replace(/^@/, "").toLowerCase();
      if (!espace || !/^[a-z0-9._]{1,30}$/.test(id)) return json({ erreur: "nom de compte Instagram invalide" }, 400);
      const { data: k, error } = await db.from("stats_concurrents").upsert({ espace_id: espace, identifiant: id }, { onConflict: "espace_id,identifiant" }).select().single();
      if (error) throw new Error(error.message);
      try { await releverConcurrent(db, k); } catch (e) { await db.from("stats_concurrents").update({ erreur: (e as Error).message.slice(0, 300) }).eq("id", k.id); return json({ erreur: (e as Error).message }, 502); }
      return json({ ok: true });
    }
    if (b.action === "rapport") {
      const mois = /^\d{4}-\d{2}/.test(String(b.mois ?? "")) ? String(b.mois) : moinsJours(jourParis().slice(0, 8) + "01", 1);
      const n = await rapport(db, mois, espace);
      const pdf = await rapportsPdf(db, mois, espace);
      return json({ rapports: n, rapports_pdf: pdf.rapports, erreurs: pdf.erreurs });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    console.error("statistiques", (e as Error).message);
    return json({ erreur: (e as Error).message.slice(0, 300) }, 500);
  }
});

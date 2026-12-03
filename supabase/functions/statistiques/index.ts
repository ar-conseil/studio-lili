// Statistiques Instagram et Facebook des clientes de Lili (03/12/2026), par l'API officielle de Meta.
//  POST (pg_cron, clé de synchro), toutes les heures : relève chaque compte associé à une cliente.
//  Session de Lili (avec son code) :
//    { action: "actualiser", espace_id? }            -> relève tout de suite (une cliente, ou toutes)
//    { action: "concurrent", espace_id, identifiant } -> relève un compte Instagram public suivi par Lili
//    { action: "rapport", espace_id?, mois? }        -> prépare le rapport du mois (table rapports, interne)
//  Le 1er du mois, le passage de 7 h (Paris) prépare les rapports du mois écoulé, sans rien partager.
// Ce qui est relevé (chaque appel à Meta est tenté seul en cas de refus : une mesure retirée par Meta n'arrête rien) :
//  Instagram : abonnés, portée, vues, comptes engagés, interactions, j'aime, commentaires, partages, enregistrements,
//    clics sur les liens, abonnements gagnés et perdus (par jour) ; chaque publication des 60 derniers jours ;
//    stories (24 h chez Meta) ; public (âge, genre, villes, pays) et heures en ligne, une fois par jour.
//  Facebook : abonnés, vues, vues uniques, engagements, abonnements gagnés et perdus ; 25 dernières publications.
//  Concurrents : business_discovery (abonnés, publications, j'aime et commentaires des 12 dernières publications).
// deno-lint-ignore-file no-explicit-any
import { appelant, base, cors, estLili, json, parCron } from "../_partage/commun.ts";

const V = Deno.env.get("META_GRAPH_VERSION") ?? "v27.0";
const GRAPH = `https://graph.facebook.com/${V}`;

async function graph(chemin: string, params: Record<string, string>, jeton: string) {
  const p = new URLSearchParams({ ...params, access_token: jeton });
  const r = await fetch(`${GRAPH}${chemin}?${p}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.error_user_msg || j.error?.message || `Meta a refusé (${r.status})`);
  return j;
}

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
  catch {
    const o: Record<string, any> = {};
    for (const m of mesures) { try { Object.assign(o, lire(await graph(chemin, { ...params, metric: m }, jeton))); } catch { /* mesure indisponible */ } }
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

async function releverInstagram(db: any, c: any, complet: boolean) {
  const j = c.jeton_page, aujourdhui = jourParis();
  const profil = await graph(`/${c.meta_id}`, { fields: "followers_count,follows_count,media_count" }, j);
  const jours = complet ? [aujourdhui, moinsJours(aujourdhui, 1), moinsJours(aujourdhui, 2)] : [aujourdhui];
  for (const jour of jours) {
    const b = bornes(jour);
    const v = await totaux(`/${c.meta_id}/insights`, IG_JOUR, { period: "day", metric_type: "total_value", ...b }, j);
    const f = await totaux(`/${c.meta_id}/insights`, ["follows_and_unfollows"], { period: "day", metric_type: "total_value", breakdown: "follow_type", ...b }, j);
    const fu = f.follows_and_unfollows ?? {};
    const valeurs: Record<string, any> = { ...v, gagnes: fu.follower ?? null, perdus: fu.non_follower ?? null };
    if (jour === aujourdhui) Object.assign(valeurs, { abonnes: profil.followers_count, abonnements: profil.follows_count, publications: profil.media_count });
    await enregistrerJour(db, c.id, jour, valeurs);
  }

  // Publications des 60 derniers jours : chaque heure pour celles de moins de 7 jours, une fois par jour ensuite
  const { data: connus } = await db.from("stats_medias").select("media_id, maj_le").eq("compte_id", c.id);
  const majDe = new Map((connus ?? []).map((x: any) => [x.media_id, Date.parse(x.maj_le)]));
  const liste = await graph(`/${c.meta_id}/media`, { fields: "id,caption,media_type,media_product_type,timestamp,permalink,thumbnail_url,media_url,like_count,comments_count", limit: "50" }, j);
  const maintenant = Date.now();
  for (const m of liste.data ?? []) {
    const age = maintenant - Date.parse(m.timestamp);
    if (age > 60 * 86400000 && majDe.has(m.id)) continue;
    if (age > 7 * 86400000 && maintenant - ((majDe.get(m.id) as number) ?? 0) < 20 * 3600000) continue;
    const genre = genreIg(m);
    const v = await totaux(`/${m.id}/insights`, genre === "reel" ? IG_REEL : IG_POST, {}, j);
    v.likes ??= m.like_count; v.comments ??= m.comments_count;
    await db.from("stats_medias").upsert({ media_id: m.id, compte_id: c.id, espace_id: c.espace_id, reseau: "instagram", genre, publie_le: m.timestamp, lien: m.permalink,
      apercu: m.thumbnail_url || m.media_url || null, legende: String(m.caption ?? "").slice(0, 300), valeurs: v, maj_le: new Date().toISOString() });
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
const FB_JOUR = ["page_media_view", "page_total_media_view_unique", "page_post_engagements", "page_daily_follows_unique", "page_daily_unfollows_unique", "page_views_total"];
async function releverFacebook(db: any, c: any, complet: boolean) {
  const j = c.jeton_page, aujourdhui = jourParis();
  const page = await graph(`/${c.meta_id}`, { fields: "followers_count,fan_count" }, j);
  const jours = complet ? [aujourdhui, moinsJours(aujourdhui, 1), moinsJours(aujourdhui, 2)] : [aujourdhui];
  for (const jour of jours) {
    const v = await totaux(`/${c.meta_id}/insights`, FB_JOUR, { period: "day", ...bornes(jour) }, j);
    const valeurs: Record<string, any> = { views: v.page_media_view ?? null, reach: v.page_total_media_view_unique ?? null, total_interactions: v.page_post_engagements ?? null,
      gagnes: v.page_daily_follows_unique ?? null, perdus: v.page_daily_unfollows_unique ?? null, visites: v.page_views_total ?? null };
    if (jour === aujourdhui) valeurs.abonnes = page.followers_count ?? page.fan_count ?? null;
    await enregistrerJour(db, c.id, jour, valeurs);
  }
  const posts = await graph(`/${c.meta_id}/posts`, { fields: "id,message,created_time,permalink_url,full_picture,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)", limit: "25" }, j);
  for (const p of posts.data ?? []) {
    const v = { likes: p.reactions?.summary?.total_count ?? 0, comments: p.comments?.summary?.total_count ?? 0, shares: p.shares?.count ?? 0 } as Record<string, number>;
    v.total_interactions = v.likes + v.comments + v.shares;
    await db.from("stats_medias").upsert({ media_id: p.id, compte_id: c.id, espace_id: c.espace_id, reseau: "facebook", genre: "post", publie_le: p.created_time, lien: p.permalink_url,
      apercu: p.full_picture ?? null, legende: String(p.message ?? "").slice(0, 300), valeurs: v, maj_le: new Date().toISOString() });
  }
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

// ---------- Concurrents (comptes Instagram publics) ----------
async function releverConcurrent(db: any, k: any) {
  const { data: c } = await db.from("meta_comptes").select("meta_id, jeton_page").eq("reseau", "instagram").not("jeton_page", "is", null)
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = base(), b = await req.json().catch(() => ({}));
  try {
    if (parCron(req)) {
      const n = await relever(db);
      await concurrents(db);
      const jour = jourParis();
      if (jour.endsWith("-01") && heureParis() === 7) await rapport(db, moinsJours(jour, 1));
      return json({ comptes: n });
    }
    const a = await appelant(db, req);
    if (!estLili(a)) return json({ erreur: "réservé à Lili, avec son code à 6 chiffres" }, 403);
    const espace = typeof b.espace_id === "string" && /^[0-9a-f-]{36}$/.test(b.espace_id) ? b.espace_id : undefined;
    if (b.action === "actualiser") { const n = await relever(db, espace); await concurrents(db, espace, true); return json({ comptes: n }); }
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
      return json({ rapports: await rapport(db, mois, espace) });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    console.error("statistiques", (e as Error).message);
    return json({ erreur: (e as Error).message.slice(0, 300) }, 500);
  }
});

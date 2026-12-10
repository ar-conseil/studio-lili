// Synchronisation du Notion de Lili vers le studio (09/12/2026, demande d'Antonin : « Lili utilise encore Notion, lie son
// Notion », « avec une option dans les réglages pour l'arrêter », « je ne veux pas de doublon de photo »).
// Notion -> studio toujours ; studio -> Notion seulement si Lili allume le renvoi (notion_liaison.vers_notion, 09/12/2026) :
// l'intégration doit alors pouvoir modifier et insérer du contenu. En cas de conflit, le studio fait foi.
//
//  POST { action: "relier", cle }    (Lili avec son code) -> vérifie la clé auprès de Notion, la garde, relève les bases
//  POST { action: "apercu" }         (Lili) -> ce que la synchronisation changerait, sans rien écrire ni télécharger
//  POST { action: "synchro" }        (Lili, ou pg_cron avec la clé de synchro si la synchronisation est allumée)
//  POST { action: "delier" }         (Lili) -> oublie la clé, coupe la synchronisation (ce qui a été repris reste)
//
// Ce qui est repris : les calendriers éditoriaux (publications, légendes, dates, formats, statuts, visuels, notes,
// opérations), la base « Deadlines » et les cases de « NOTES & TO DO » (tâches), les factures (et leur PDF), la base
// des clients (facturation), les absences. Règles :
//  - chaque page Notion est reliée à sa ligne du studio (table notion_pages) avec les valeurs Notion déjà reprises :
//    au passage suivant, seul ce qui a CHANGÉ dans Notion remplace le studio ; une retouche faite dans le studio reste ;
//  - au premier rapprochement d'une publication, Notion fait foi (le studio avait pris du retard) ; pour la facturation
//    d'une cliente, le studio n'est complété que là où il est vide ;
//  - un statut n'est jamais ramené en arrière d'une publication déjà publiée ;
//  - réseaux, étiquettes et visuels ne font que s'ajouter (rien n'est retiré du studio) ;
//  - photos et vidéos SANS DOUBLON : empreinte SHA-256 du contenu comparée à tous les fichiers de la cliente (et
//    identifiant du fichier Notion) ; un fichier déjà présent est seulement rattaché ;
//  - une page mise à la corbeille dans Notion met la publication à la corbeille du studio (30 jours pour la récupérer).
import { appelant, base, cors, estLili, json, noterPassage, parCron } from "../_partage/commun.ts";

const API = "https://api.notion.com/v1", VERSION = "2025-09-03";
const LIMITE_MS = 110_000;                  // pg_cron attend 150 s : on s'arrête avant, la suite au passage suivant
const TROP_GROS = 60 * 1024 * 1024;         // au-delà, comparaison par taille et nom (le fichier n'est pas chargé en mémoire)

// ---------- Outils ----------
const norme = (t: unknown) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim().toUpperCase();
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jourParis = (d: Date | string) => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(new Date(d));
function parisVersIso(date: string, heure: string): string {
  const approx = new Date(`${date}T${heure}:00Z`);
  const vu = approx.toLocaleString("sv-SE", { timeZone: "Europe/Paris" }).replace(" ", "T") + "Z";
  return new Date(approx.getTime() - (Date.parse(vu) - approx.getTime())).toISOString();
}
const egal = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// Dates renvoyées par la base (« +00:00 ») et par Notion : comparées en ISO
const isoOuNul = (v: unknown) => v ? new Date(String(v)).toISOString() : null;
// La base renvoie « 2026-04-15T15:44:00+00:00 », Notion « 2026-04-15T15:44:00.000Z » : même instant
const memeDate = (a: unknown, b: unknown) => !!a && !!b && Date.parse(String(a)) === Date.parse(String(b));
const vide = (v: unknown) => v == null || v === "" || (Array.isArray(v) && !v.length);
async function sha256(octets: ArrayBuffer) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", octets))].map((x) => x.toString(16).padStart(2, "0")).join(""); }

// Appel à Notion : 3 demandes par seconde au plus, nouvel essai sur 429 et 5xx
let dernierAppel = 0;
async function notion(cle: string, chemin: string, corps?: unknown, methode?: string): Promise<any> {
  for (let essai = 0; essai < 4; essai++) {
    const att = 350 - (Date.now() - dernierAppel); if (att > 0) await attendre(att);
    dernierAppel = Date.now();
    const r = await fetch(API + chemin, { method: methode ?? (corps ? "POST" : "GET"),
      headers: { Authorization: `Bearer ${cle}`, "Notion-Version": VERSION, "Content-Type": "application/json" }, body: corps ? JSON.stringify(corps) : undefined });
    if (r.status === 429 || r.status >= 500) { await attendre((+(r.headers.get("retry-after") ?? 0) || 2 ** essai) * 1000); continue; }
    if (r.status === 401) throw new Error("Notion refuse la clé (intégration supprimée ou clé changée)");
    if (!r.ok) { const t = await r.text(); const e = new Error(`Notion ${chemin.split("?")[0]} : ${r.status} ${t.slice(0, 200)}`); (e as any).statut = r.status; throw e; }
    return r.json();
  }
  throw new Error("Notion ne répond pas (trop de demandes)");
}
async function tout(cle: string, chemin: string, corps: Record<string, unknown> = {}) {
  const res: any[] = []; let curseur: string | undefined;
  for (let i = 0; i < 50; i++) {
    const r = await notion(cle, chemin, { ...corps, page_size: 100, ...(curseur ? { start_cursor: curseur } : {}) });
    res.push(...(r.results ?? [])); if (!r.has_more) break; curseur = r.next_cursor;
  }
  return res;
}
async function enfants(cle: string, bloc: string) {
  const res: any[] = []; let curseur: string | undefined;
  for (let i = 0; i < 20; i++) {
    const r = await notion(cle, `/blocks/${bloc}/children?page_size=100${curseur ? "&start_cursor=" + curseur : ""}`);
    res.push(...(r.results ?? [])); if (!r.has_more) break; curseur = r.next_cursor;
  }
  return res;
}
const texteRiche = (l: any[] | undefined) => (l ?? []).map((x) => x.plain_text ?? "").join("");
// Valeur lisible d'une propriété Notion
function valeur(p: any): any {
  if (!p) return null;
  switch (p.type) {
    case "title": case "rich_text": return texteRiche(p[p.type]).trim();
    case "select": case "status": return p[p.type]?.name ?? null;
    case "multi_select": return (p.multi_select ?? []).map((x: any) => x.name);
    case "date": return p.date ? { debut: p.date.start, fin: p.date.end } : null;
    case "checkbox": return !!p.checkbox;
    case "number": return p.number;
    case "url": return p.url; case "email": return p.email; case "phone_number": return p.phone_number;
    case "files": return (p.files ?? []).map((f: any) => ({ nom: f.name, url: f.file?.url ?? f.external?.url ?? null, externe: f.type === "external" }));
    case "created_by": case "last_edited_by": return p[p.type]?.name ?? null;
    case "people": return (p.people ?? []).map((x: any) => x.name).join(", ");
    case "formula": return p.formula?.[p.formula?.type] ?? null;
    default: return null;
  }
}
// Propriété d'une page par nom (sans accents, émojis ni espaces de fin)
function prop(props: Record<string, any>, ...noms: string[]) {
  for (const n of noms) for (const [k, v] of Object.entries(props)) if (norme(k) === norme(n)) return valeur(v);
  return null;
}
const titreDe = (props: Record<string, any>) => { for (const v of Object.values(props)) if (v?.type === "title") return valeur(v); return ""; };
const enTexte = (v: any) => Array.isArray(v) ? v.join(" ") : (v ?? "");
// Identifiant stable d'un fichier hébergé par Notion (adresse sans la signature qui expire)
const idFichier = (url: string) => { try { const u = new URL(url); return u.hostname + u.pathname; } catch { return url; } };

// ---------- Contexte d'un passage ----------
type Ctx = { db: any; cle: string; ecrire: boolean; debut: number; lili: string | null; espaces: any[]; comptes: any[];
  changements: any[]; compte: Record<string, number>; empreintesPretes: Set<string>; arret: boolean;
  versNotion?: boolean; versDepuis?: string | null; refus?: string | null; liesNotion?: Map<string, Set<string>>; blocsVus?: Set<string> | null };
const plus = (c: Ctx, k: string, n = 1) => { c.compte[k] = (c.compte[k] ?? 0) + n; };
const note = (c: Ctx, quoi: string, client: string | null, titre: string, detail = "") => { if (c.changements.length < 600) c.changements.push({ quoi, client, titre, detail }); };
const temps = (c: Ctx) => Date.now() - c.debut > LIMITE_MS;
const nomEsp = (c: Ctx, id: string | null) => c.espaces.find((e) => e.id === id)?.nom ?? null;
// Cliente d'après un texte (nom de page, colonne Client) : un mot d'au moins 4 lettres en commun, ou le nom entier
function espaceDe(c: Ctx, texte: string) {
  const n = norme(texte).replace(/ /g, ""); if (!n) return null;
  const exact = c.espaces.find((e) => { const x = norme(e.nom).replace(/ /g, ""); return x && (n === x || n.startsWith(x) || x.startsWith(n)); });
  if (exact) return exact;
  const mots = norme(texte).split(" ").filter((m) => m.length >= 4);
  return c.espaces.find((e) => norme(e.nom).split(" ").some((m) => m.length >= 4 && mots.includes(m))) ?? null;
}

// ---------- 1. Les bases de Notion ----------
const titres = new Map<string, { titre: string; parent: any }>();
async function remonter(c: Ctx, parent: any): Promise<string[]> {
  const chemin: string[] = [];
  for (let i = 0; i < 6 && parent; i++) {
    let id = parent.page_id ?? parent.block_id ?? parent.database_id ?? null; if (!id) break;
    if (!titres.has(id)) {
      try {
        if (parent.type === "page_id") { const p = await notion(c.cle, `/pages/${id}`); titres.set(id, { titre: titreDe(p.properties ?? {}), parent: p.parent }); }
        else if (parent.type === "block_id") { const b = await notion(c.cle, `/blocks/${id}`); titres.set(id, { titre: "", parent: b.parent }); }
        else if (parent.type === "database_id") { const d = await notion(c.cle, `/databases/${id}`); titres.set(id, { titre: texteRiche(d.title), parent: d.parent }); }
        else break;
      } catch { break; }   // page au-dessus non partagée avec l'intégration
    }
    const t = titres.get(id)!; if (t.titre) chemin.unshift(t.titre); parent = t.parent; id = null;
  }
  return chemin;
}
function genreDe(props: Record<string, any>) {
  const n = Object.keys(props).map(norme);
  if (n.includes("N FACTURE")) return "factures";
  if (n.includes("TARIF MENSUEL HT") || n.includes("SIRET")) return "clients";
  if (n.includes("ABSENCES VACANCES")) return "absences";
  if (n.includes("TACHE") && n.some((x) => x.startsWith("DATE D ECHEANCE"))) return "taches";
  if (n.some((x) => x.startsWith("PUBLICATIONS")) || (n.some((x) => x.startsWith("DATES")) && n.some((x) => /^(LEGENDE|FORMAT)/.test(x)))) return "calendrier";
  return "autre";
}
async function relever(c: Ctx) {
  const sources = await tout(c.cle, "/search", { filter: { property: "object", value: "data_source" } });
  const { data: deja } = await c.db.from("notion_bases").select("*");
  const bases: any[] = [];
  for (const s of sources) {
    if (s.in_trash || s.archived) continue;
    const titre = texteRiche(s.title).trim();
    const chemin = await remonter(c, s.database_parent ?? s.parent);
    const genre = genreDe(s.properties ?? {});
    const avant = (deja ?? []).find((b: any) => b.id === s.id);
    let espace_id = avant?.espace_id ?? null, reseau = avant?.reseau ?? null;
    if (!avant && (genre === "calendrier" || genre === "absences")) {
      for (const seg of [...chemin].reverse()) { const e = espaceDe(c, seg); if (e) { espace_id = e.id; break; } }
      const tout_ = norme(chemin.join(" ") + " " + titre);
      reseau = /FACEBOOK/.test(tout_) ? "facebook" : /INSTAGRAM/.test(tout_) ? "instagram" : /LINKEDIN/.test(tout_) ? "linkedin" : null;
    }
    const b = { id: s.id, titre, chemin: chemin.join(" / "), genre, espace_id, reseau, suivie: avant ? avant.suivie : genre !== "autre", vue_le: new Date().toISOString(), regles: avant?.regles ?? null };
    bases.push(b);
    if (!avant) note(c, "Nouvelle base", nomEsp(c, espace_id), `${b.chemin ? b.chemin + " / " : ""}${titre}`, genre);
  }
  if (c.ecrire && bases.length) {
    const { error } = await c.db.from("notion_bases").upsert(bases.map(({ regles: _r, ...x }) => x), { onConflict: "id" });
    if (error) throw new Error("bases : " + error.message);
  }
  return bases;
}

// ---------- 2. Photos et vidéos sans doublon ----------
// Empreinte des fichiers déjà dans le studio pour une cliente (une fois pour toutes, puis seulement les nouveaux)
async function empreintesCliente(c: Ctx, espaceId: string) {
  if (c.empreintesPretes.has(espaceId)) return true;
  const { data: sans } = await c.db.from("medias").select("id, chemin, taille").eq("espace_id", espaceId).is("empreinte", null).limit(200);
  for (const m of sans ?? []) {
    if (temps(c)) return false;
    let emp: string;
    if ((m.taille ?? 0) > TROP_GROS) emp = "taille:" + m.taille;
    else {
      const { data: blob, error } = await c.db.storage.from("medias").download(m.chemin);
      if (error || !blob) { emp = "absent"; } else emp = await sha256(await blob.arrayBuffer());
    }
    await c.db.from("medias").update({ empreinte: emp }).eq("id", m.id);
  }
  if ((sans ?? []).length === 200) return false;
  c.empreintesPretes.add(espaceId); return true;
}
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "video/mp4": "mp4", "video/quicktime": "mov", "application/pdf": "pdf" };
// Rattache un fichier Notion à une publication : média existant (même fichier Notion, ou même contenu) ou nouveau média
async function fichierVersMedia(c: Ctx, f: any, pub: any, rang: number): Promise<"lie" | "nouveau" | "ignore" | "attente"> {
  if (!f.url || f.externe) return "ignore";
  const idf = idFichier(f.url);
  let { data: m } = await c.db.from("medias").select("id").eq("espace_id", pub.espace_id).eq("notion_fichier", idf).is("corbeille_le", null).limit(1).maybeSingle();
  if (!m) {
    if (!(await empreintesCliente(c, pub.espace_id))) return "attente";
    const r = await fetch(f.url);
    if (!r.ok) return "ignore";
    const taille = +(r.headers.get("content-length") ?? 0), mime = (r.headers.get("content-type") ?? "").split(";")[0];
    let emp: string, octets: ArrayBuffer | null = null;
    if (taille > TROP_GROS) { await r.body?.cancel(); emp = "taille:" + taille; plus(c, "fichiers trop lourds (à déposer à la main)"); note(c, "Vidéo trop lourde", nomEsp(c, pub.espace_id), pub.titre, f.nom); return "ignore"; }
    octets = await r.arrayBuffer(); emp = await sha256(octets);
    ({ data: m } = await c.db.from("medias").select("id").eq("espace_id", pub.espace_id).eq("empreinte", emp).is("corbeille_le", null).limit(1).maybeSingle());
    if (m) { await c.db.from("medias").update({ notion_fichier: idf }).eq("id", m.id); plus(c, "photos déjà présentes (non dupliquées)"); }
    else {
      const id = crypto.randomUUID(), ext = EXT[mime] ?? (f.nom?.split(".").pop() ?? "bin").toLowerCase().slice(0, 5);
      const type = mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : "document";
      const chemin = `${pub.espace_id}/${id}.${ext}`;
      const up = await c.db.storage.from("medias").upload(chemin, octets, { contentType: mime || "application/octet-stream", upsert: false });
      if (up.error) throw new Error("dépôt d'un visuel : " + up.error.message);
      const visibilite = ["idee", "en-creation"].includes(pub.statut) ? "interne" : "partage";
      const ins = await c.db.from("medias").insert({ id, espace_id: pub.espace_id, chemin, type, mime, nom_fichier: f.nom, taille: octets.byteLength,
        dossier: "Notion", visibilite, depose_par: c.lili, empreinte: emp, notion_fichier: idf }).select("id").single();
      if (ins.error) throw new Error("média : " + ins.error.message);
      m = ins.data; plus(c, "photos et vidéos ajoutées");
    }
  }
  const { data: lien } = await c.db.from("publication_medias").select("media_id").eq("publication_id", pub.id).eq("media_id", m!.id).maybeSingle();
  if (!lien) await c.db.from("publication_medias").insert({ publication_id: pub.id, media_id: m!.id, rang });
  if (c.liesNotion) { if (!c.liesNotion.has(pub.id)) c.liesNotion.set(pub.id, new Set()); c.liesNotion.get(pub.id)!.add(m!.id); }
  return "lie";
}

// ---------- 3. Calendriers -> publications ----------
const FORMATS: [RegExp, string][] = [[/REEL/, "reel"], [/CARR?OUSS?EL/, "carrousel"], [/STORY/, "story"], [/COUVERTURE/, "couverture"], [/ARTICLE/, "article"], [/POST|TIRAGE|JEU CONCOURS/, "post"]];
const RANG: Record<string, number> = { "idee": 0, "en-creation": 1, "modifs-demandees": 1, "a-valider": 2, "valide": 3, "programme": 4, "publie": 5 };
function statutDe(textes: string, fait: boolean, jour: string | null, aDuContenu: boolean) {
  const t = norme(textes), auj = jourParis(new Date());
  const etapes: string[] = [];
  if (/A REDIGER/.test(t)) etapes.push("rediger"); if (/A TOURNER/.test(t)) etapes.push("tourner"); if (/A MONTER/.test(t)) etapes.push("monter"); if (/VISUELS? A CREER/.test(t)) etapes.push("visuel");
  if (/POSTE\b|EN LIGNE/.test(t) || (fait && jour && jour < auj)) return { statut: "publie", etapes: [] };
  if (/(^| )PROGRAMME( |$)/.test(t) || (fait && (!jour || jour >= auj))) return { statut: "programme", etapes: [] };
  if (/A PROGRAMMER|A POSTER/.test(t)) return { statut: "valide", etapes: [] };
  if (etapes.length) return { statut: "en-creation", etapes };
  if (jour && aDuContenu) return { statut: "en-creation", etapes: [] };
  return { statut: "idee", etapes: [] };
}
// Texte de la page, et photos ou vidéos collées dans la page (blocs image / vidéo, pas seulement la colonne VISUEL)
async function corpsPage(c: Ctx, pageId: string): Promise<{ texte: string; fichiers: any[] }> {
  try {
    const bl = await enfants(c.cle, pageId);
    const texte = bl.map((b) => { const v = b[b.type]; if (!v?.rich_text) return ""; const t = texteRiche(v.rich_text).trim(); return b.type === "to_do" ? `[${v.checked ? "x" : " "}] ${t}` : b.type.startsWith("bulleted") || b.type.startsWith("numbered") ? "- " + t : t; })
      .filter(Boolean).join("\n").trim();
    const fichiers = bl.filter((b) => (b.type === "image" || b.type === "video") && b[b.type]?.type === "file" && b[b.type].file?.url).map((b) => {
      const url = b[b.type].file.url; let nom = ""; try { nom = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? ""); } catch { /* nom vide */ }
      return { nom: nom || (b.type === "image" ? "photo" : "video"), url, externe: false, id: idFichier(url) };
    });
    return { texte, fichiers };
  } catch { return { texte: "", fichiers: [] }; }
}
function lirePublication(c: Ctx, base: any, page: any) {
  const P = page.properties ?? {};
  const titre = titreDe(P) || "";
  const d = prop(P, "DATES 📆", "DATES", "Date") as any;
  const jour = d?.debut ? String(d.debut).slice(0, 10) : null;
  let legende = String(prop(P, "LÉGENDE", "LEGENDE", "Texte") ?? ""), lien_en_ligne: string | null = null;
  if (/^https?:\/\/\S+$/.test(legende.trim())) { lien_en_ligne = legende.trim(); legende = ""; }
  const fichiers = ([...(prop(P, "VISUEL 📸", "VISUEL") ?? []), ...(prop(P, "Fichiers et médias") ?? [])] as any[]).filter((f) => f.url);
  const fmt = norme(enTexte(prop(P, "FORMAT", "FORMAT ")));
  const format = (FORMATS.find((x) => x[0].test(fmt)) ?? [null, "post"])[1];
  const etiquettes: string[] = [];
  if (/TIRAGE|JEU CONCOURS/.test(fmt) || /JEU CONCOURS/.test(norme(prop(P, "CATÉGORIE")))) etiquettes.push("jeu concours");
  const esp = c.espaces.find((e) => e.id === base.espace_id);
  const resCol = prop(P, "RÉSEAU", "RESEAU");
  let reseaux: string[] = resCol ? [/LINKEDIN/i.test(resCol) ? "linkedin" : /FACEBOOK/i.test(resCol) ? "facebook" : "instagram"] : base.reseau ? [base.reseau] : (esp?.reseaux ?? []).slice(0, 1);
  let compte: string | null = null;
  if (Array.isArray(base.regles)) {
    const cl = norme(prop(P, "CLIENT")), r = base.regles.find((x: any) => !x.motif || cl.includes(x.motif));
    if (r) { compte = r.compte ?? null; if (r.reseau && (r.forcer || !resCol)) reseaux = [r.reseau]; (r.etiquettes ?? []).forEach(([m, t]: [string, string]) => { if (cl.includes(m)) etiquettes.push(t); }); }
  }
  const auteur = prop(P, "Created by"); if (auteur && !/lili/i.test(auteur)) etiquettes.push("proposé par " + String(auteur).split(" ")[0]);
  const fait = !!(prop(P, "Done !", "Done!", "Done"));
  const textes = [enTexte(prop(P, "STATUT")), enTexte(prop(P, "CATÉGORIE")), fmt].join(" ");
  const { statut, etapes } = statutDe(textes, fait, jour, !!(legende || fichiers.length));
  // Heure : celle de Notion si elle est donnée, sinon l'heure habituelle (story 9 h, LinkedIn 8 h 30, sinon 12 h 30)
  const heure = (j: string | null, brut: string | null) => !j ? null : brut && brut.length > 10 ? new Date(brut).toISOString()
    : parisVersIso(j, format === "story" ? "09:00" : reseaux[0] === "linkedin" ? "08:30" : "12:30");
  return {
    titre: titre || "Sans titre", date_prevue: heure(jour, d?.debut ?? null), fin: d?.fin ? heure(String(d.fin).slice(0, 10), d.fin) : null,
    legende, lien_en_ligne, format, reseaux, statut, etapes, etiquettes, compte,
    operation: prop(P, "ACTUALITÉ 📢", "ACTUALITE") || null, script: prop(P, "VOIX OFF") || null, lien: prop(P, "cont@ct") || null,
    notes: [prop(P, "NOTES"), prop(P, "BROUILLONS")].filter(Boolean).join("\n\n"),
    fichiers: fichiers.map((f) => ({ ...f, id: idFichier(f.url) })),
  };
}
async function operationDe(c: Ctx, espaceId: string, libelle: string, jour: string | null) {
  const { data: ops } = await c.db.from("operations").select("id, libelle").eq("espace_id", espaceId);
  const o = (ops ?? []).find((x: any) => norme(x.libelle) === norme(libelle));
  if (o) return o.id;
  if (!c.ecrire) return null;
  const { data } = await c.db.from("operations").insert({ espace_id: espaceId, libelle: libelle.replace(/[^\p{L}\p{N}\s'&+:.-]/gu, "").trim(), debut: jour, fin: jour, visibilite: "partage" }).select("id").single();
  return data?.id ?? null;
}
const CHAMPS_PUB = ["titre", "date_prevue", "fin", "legende", "lien_en_ligne", "format", "script", "lien"] as const;
async function synchroCalendrier(c: Ctx, base: any, pages: any[], liens: Map<string, any>) {
  if (!base.espace_id) { note(c, "Base sans cliente", null, base.chemin + " / " + base.titre, "à rattacher dans Réglages › Notion"); return null; }
  const espace = c.espaces.find((e) => e.id === base.espace_id);
  const { data: pubs } = await c.db.from("publications").select("id, titre, date_prevue, fin, legende, lien_en_ligne, format, script, lien, statut, etapes, etiquettes, reseaux, compte_id, operation_id, notion_id, corbeille_le, espace_id, cree_le").eq("espace_id", base.espace_id);
  const liste: any[] = pubs ?? [];
  for (const page of pages) {
    if (temps(c)) { c.arret = true; return liste; }
    const lien = liens.get(page.id);
    const n = lirePublication(c, base, page);
    const enAttente = (lien?.valeurs?.fichiers_restants ?? 0) > 0;
    // Notion arrondit l'heure de modification à la minute : une page lue pendant sa minute de modification est relue
    const relue = lien?.valeurs?.lu_le && Date.parse(lien.valeurs.lu_le) - Date.parse(page.last_edited_time) < 70_000;
    if (lien && memeDate(lien.edite_le, page.last_edited_time) && !enAttente && !relue) continue;
    if (!n.titre && !n.legende && !n.fichiers.length) continue;
    // Retrouver la publication : déjà reliée, sinon même titre le même jour, sinon même titre seul (date changée dans Notion)
    let pub = lien?.cible_id ? liste.find((p) => p.id === lien.cible_id) : null;
    const premier = !pub;
    if (!pub) {
      const jour = n.date_prevue ? jourParis(n.date_prevue) : null;
      const memes = liste.filter((p) => !p.corbeille_le && norme(p.titre) === norme(n.titre));
      pub = memes.find((p) => (p.date_prevue ? jourParis(p.date_prevue) : null) === jour) ?? null;
      if (!pub && memes.length === 1 && norme(n.titre).length >= 6 && ![...liens.values()].some((l) => l.cible_id === memes[0].id)) pub = memes[0];
      // Page renommée dans Notion avant d'être reliée : publication du premier import du même jour et du même format, seule candidate
      if (!pub && jour) {
        const libres = liste.filter((p) => !p.corbeille_le && String(p.notion_id ?? "").startsWith("pub:") && p.format === n.format
          && (p.date_prevue ? jourParis(p.date_prevue) : null) === jour && ![...liens.values()].some((l) => l.cible_id === p.id));
        if (libres.length === 1) pub = libres[0];
      }
    }
    const avant = lien?.valeurs ?? null, maj: Record<string, unknown> = {}, quoi: string[] = [];
    // Renvoi vers Notion allumé : un champ changé dans le studio depuis le dernier passage n'est pas écrasé (le studio fait foi)
    const avS = avant?.studio ?? null;
    const studioAChange = (k: string) => !!(c.versNotion && avS && pub && k in avS && !egal(studioDe(pub, [])[k as keyof ReturnType<typeof studioDe>], avS[k]));
    // Même publication dans deux calendriers (Instagram et Facebook) : la seconde page ne fait que compléter
    const seconde = !!pub && !avant && [...liens.values()].some((l) => l.cible_id === pub.id && l.page_id !== page.id);
    if (!pub) {
      // Nouvelle publication
      const operation_id = n.operation ? await operationDe(c, base.espace_id, n.operation, n.date_prevue ? jourParis(n.date_prevue) : null) : null;
      const compte_id = n.compte ? (c.comptes.find((x) => x.espace_id === base.espace_id && x.identifiant === n.compte)?.id ?? null) : null;
      note(c, "Nouvelle publication", espace?.nom, n.titre, [n.date_prevue ? jourParis(n.date_prevue) : "sans date", n.format, n.statut].join(" · "));
      plus(c, "publications créées");
      if (!c.ecrire) continue;
      const { data, error } = await c.db.from("publications").insert({ espace_id: base.espace_id, titre: n.titre, reseaux: n.reseaux, format: n.format, date_prevue: n.date_prevue, fin: n.fin,
        legende: n.legende, lien_en_ligne: n.lien_en_ligne, script: n.script, lien: n.lien, statut: n.statut, etapes: n.etapes, etiquettes: n.etiquettes, operation_id, compte_id, auteur_id: c.lili }).select("*").single();
      if (error) throw new Error("publication : " + error.message);
      pub = data; liste.push(pub);
    } else {
      for (const k of CHAMPS_PUB) {
        const nv = (n as any)[k], sv = k === "date_prevue" || k === "fin" ? isoOuNul((pub as any)[k]) : (pub as any)[k];
        const change = avant ? !egal(nv, avant[k]) : !vide(nv) && (!seconde || vide(sv));
        if (!change || egal(nv, sv)) continue;
        if (studioAChange(k)) { note(c, "Conflit : le studio garde sa version", espace?.nom, n.titre, k); continue; }
        if (k === "date_prevue" && !avant && nv && sv && jourParis(nv) === jourParis(sv)) continue;   // même jour : l'heure du studio reste
        if (k === "titre" && !nv) continue;
        maj[k] = nv; quoi.push(k);
      }
      const rangN = RANG[n.statut] ?? 0, rangS = RANG[pub.statut] ?? 0;
      const statutChange = avant ? n.statut !== avant.statut : rangN > rangS && !seconde;
      if (statutChange && n.statut !== pub.statut && !(pub.statut === "publie" && rangN < rangS) && !studioAChange("statut")) { maj.statut = n.statut; maj.etapes = n.etapes; quoi.push("statut"); }
      const reseaux = [...new Set([...(pub.reseaux ?? []), ...n.reseaux])]; if (reseaux.length !== (pub.reseaux ?? []).length) { maj.reseaux = reseaux; quoi.push("réseaux"); }
      const etiq = [...new Set([...(pub.etiquettes ?? []), ...n.etiquettes])]; if (etiq.length !== (pub.etiquettes ?? []).length) { maj.etiquettes = etiq; }
      if (n.operation && !pub.operation_id) { const op = await operationDe(c, base.espace_id, n.operation, n.date_prevue ? jourParis(n.date_prevue) : null); if (op) maj.operation_id = op; }
      if (quoi.length) {
        const LIB: Record<string, string> = { titre: "titre", date_prevue: "date", fin: "fin", legende: "légende", lien_en_ligne: "lien en ligne", format: "format", script: "voix off", lien: "lien", statut: "statut" };
        note(c, premier ? "Corrigée d'après Notion" : "Mise à jour", espace?.nom, n.titre, quoi.map((x) => LIB[x] ?? x).join(", ") + (maj.date_prevue ? ` (${jourParis(maj.date_prevue as string)})` : "") + (maj.statut ? ` (${maj.statut})` : ""));
        plus(c, "publications mises à jour");
      }
      if (c.ecrire && Object.keys(maj).length) {
        const { error } = await c.db.from("publications").update(maj).eq("id", pub.id);
        if (error) throw new Error("publication : " + error.message);
        Object.assign(pub, maj);
      }
    }
    // Notes de la fiche Notion (colonnes NOTES, BROUILLONS et texte de la page) -> note interne « Depuis Notion »
    let notes = n.notes, collees: any[] = [];
    if (c.ecrire) {
      const corps = await corpsPage(c, page.id);
      collees = corps.fichiers;
      notes = [n.notes, corps.texte].filter(Boolean).join("\n\n").trim();
      if (notes && notes !== (avant?.notes_texte ?? null)) {
        const { data: ex } = await c.db.from("notes_internes").select("id, contenu").eq("publication_id", pub.id).like("contenu", "Depuis Notion :%").limit(1).maybeSingle();
        const contenu = "Depuis Notion :\n" + notes;
        if (ex && ex.contenu !== contenu) await c.db.from("notes_internes").update({ contenu }).eq("id", ex.id);
        else if (!ex) await c.db.from("notes_internes").insert({ espace_id: pub.espace_id, publication_id: pub.id, contenu });
      }
    }
    // Visuels : ajoutés sans doublon
    const faits: string[] = avant?.fichiers_faits ?? [];
    const aFaire = [...n.fichiers, ...collees].filter((f) => !faits.includes(f.id));
    if (aFaire.length) plus(c, "fichiers Notion à vérifier", aFaire.length);
    let restants = 0;
    if (c.ecrire) {
      let rang = 0;
      { const { count } = await c.db.from("publication_medias").select("media_id", { count: "exact", head: true }).eq("publication_id", pub.id); rang = count ?? 0; }
      for (const f of aFaire) {
        if (temps(c)) { restants++; continue; }
        const r = await fichierVersMedia(c, f, pub, rang);
        if (r === "attente") { restants++; continue; }
        faits.push(f.id); if (r === "lie") rang++;
      }
      // Photo du studio : ce que Notion vient de changer n'est pas à renvoyer ; le reste attend le renvoi vers Notion
      let studio = avS ? { ...avS } : null;
      if (studio) {
        const sNow = studioDe(pub, []) as Record<string, unknown>;
        for (const k of Object.keys(maj)) if (k in sNow) studio[k] = sNow[k];
        const lies = c.liesNotion?.get(pub.id); if (lies?.size) studio.medias = [...new Set([...(studio.medias ?? []), ...lies])].sort();
      }
      const valeurs = { ...Object.fromEntries(CHAMPS_PUB.map((k) => [k, (n as any)[k]])), statut: n.statut, notes_texte: notes || null, fichiers_faits: faits, fichiers_restants: restants, studio, lu_le: new Date().toISOString() };
      await c.db.from("notion_pages").upsert({ page_id: page.id, base_id: base.id, cible: "publication", cible_id: pub.id, edite_le: page.last_edited_time, valeurs }, { onConflict: "page_id" });
      liens.set(page.id, { page_id: page.id, base_id: base.id, cible: "publication", cible_id: pub.id, edite_le: page.last_edited_time, valeurs });
    }
  }
  return liste;
}

// ---------- 3 bis. Studio -> Notion (renvoi, interrupteur « vers_notion ») ----------
// Chaque lien garde une « photo » du studio (valeurs.studio) prise au passage précédent : ce qui a changé depuis dans le
// studio est renvoyé dans la page Notion, puis la photo est reprise. Interrupteur éteint : la photo suit le studio sans
// rien renvoyer (en l'allumant, seules les retouches faites ensuite partent). Photos : seulement ajoutées dans Notion,
// jamais retirées ; un média du studio venu de Notion (notion_fichier) n'y repart pas.
const ETIQ_AGENTS = ["agent-calendrier", "agent-semaine", "laboratoire", "assistant"];
const NOTION_MAX = 20 * 1024 * 1024;        // envoi d'un fichier en une fois
function studioDe(pub: any, medias: string[]) {
  return { titre: pub.titre ?? "", date_prevue: isoOuNul(pub.date_prevue), legende: pub.legende ?? "", script: pub.script ?? null,
    format: pub.format ?? null, statut: pub.statut, corbeille: !!pub.corbeille_le, medias: [...medias].sort() };
}
const riche = (t: string | null) => { const r: any[] = []; const x = t ?? ""; for (let i = 0; i < x.length && r.length < 100; i += 2000) r.push({ type: "text", text: { content: x.slice(i, i + 2000) } }); return r; };
// Nom de la propriété Notion (sans accents ni émojis), du bon type
function nomProp(props: Record<string, any>, types: string[], ...noms: string[]) {
  for (const n of noms) for (const [k, v] of Object.entries(props)) if (norme(k) === norme(n) && types.includes(v?.type)) return k;
  return null;
}
const schemas = new Map<string, Record<string, any>>();
async function schemaDe(c: Ctx, baseId: string) {
  if (!schemas.has(baseId)) schemas.set(baseId, (await notion(c.cle, `/data_sources/${baseId}`)).properties ?? {});
  return schemas.get(baseId)!;
}
// Statut du studio -> option de la colonne STATUT de Notion (motifs sur le nom de l'option, sans accents)
const MOTIFS_STATUT: Record<string, RegExp[]> = {
  "publie": [/(^| )POSTEE?S?( |$)|EN LIGNE|(^| )PUBLIEE?S?( |$)/],
  "programme": [/(^| )PROGRAMMEE?S?( |$)/],
  "valide": [/A PROGRAMMER|A POSTER/, /(^| )VALIDEE?S?( |$)/],
  "a-valider": [/A VALIDER|EN VALIDATION/],
  "modifs-demandees": [/MODIF/, /EN COURS/, /A REDIGER/],
  "en-creation": [/EN COURS/, /A REDIGER/],
  "idee": [/IDEE/, /BROUILLON/, /A FAIRE/],
};
const ETAPE_MOTIF: Record<string, RegExp> = { rediger: /A REDIGER/, tourner: /A TOURNER/, monter: /A MONTER/, visuel: /VISUELS? A CREER/ };
const estStatut = (nom: string) => Object.values(MOTIFS_STATUT).flat().concat(Object.values(ETAPE_MOTIF)).some((r) => r.test(norme(nom)));
function optionStatut(options: string[], pub: any) {
  const motifs = [...(["en-creation", "modifs-demandees"].includes(pub.statut) ? (pub.etapes ?? []).map((e: string) => ETAPE_MOTIF[e]).filter(Boolean) : []), ...(MOTIFS_STATUT[pub.statut] ?? [])];
  for (const m of motifs) { const o = options.find((x) => m.test(norme(x))); if (o) return o; }
  return null;
}
const FORMAT_MOTIF: Record<string, RegExp> = { reel: /REEL/, carrousel: /CARR?OUSS?EL/, story: /STORY/, couverture: /COUVERTURE/, article: /ARTICLE/, post: /(^| )POST( |$)/ };
const heureParis = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Paris" }).replace(" ", "T").slice(0, 19);
const heureDefaut = (pub: any) => pub.format === "story" ? "09:00" : (pub.reseaux ?? [])[0] === "linkedin" ? "08:30" : "12:30";

// Propriétés Notion à écrire pour les champs changés (schema = colonnes de la base ; page = valeurs actuelles, ou null)
async function proprietesNotion(c: Ctx, baseId: string, page: any, pub: any, champs: string[]) {
  const schema = await schemaDe(c, baseId), P = page?.properties ?? {}, out: Record<string, unknown> = {}, manque: string[] = [];
  for (const k of champs) {
    if (k === "titre") { const t = Object.entries(schema).find(([, v]) => v?.type === "title")?.[0]; if (t) out[t] = { title: riche(pub.titre || "Sans titre") }; }
    else if (k === "legende") { const n = nomProp(schema, ["rich_text"], "LÉGENDE", "LEGENDE", "Texte"); if (n) out[n] = { rich_text: riche(pub.legende || (pub.lien_en_ligne ?? "")) }; else manque.push("légende"); }
    else if (k === "script") { const n = nomProp(schema, ["rich_text"], "VOIX OFF"); if (n) out[n] = { rich_text: riche(pub.script) }; }
    else if (k === "date_prevue") {
      const n = nomProp(schema, ["date"], "DATES 📆", "DATES", "Date"); if (!n) { manque.push("date"); continue; }
      if (!pub.date_prevue) { out[n] = { date: null }; continue; }
      const ancien = P[n]?.date ?? null;
      const seuleDate = ancien ? String(ancien.start ?? "").length <= 10 : heureParis(pub.date_prevue).slice(11, 16) === heureDefaut(pub);
      const fin = pub.fin ? (seuleDate ? jourParis(pub.fin) : heureParis(pub.fin)) : null;
      out[n] = { date: seuleDate ? { start: jourParis(pub.date_prevue), end: fin && fin > jourParis(pub.date_prevue) ? fin : null }
        : { start: heureParis(pub.date_prevue), end: fin, time_zone: "Europe/Paris" } };
    }
    else if (k === "format") {
      const n = nomProp(schema, ["select", "multi_select"], "FORMAT", "FORMAT "); const m = FORMAT_MOTIF[pub.format]; if (!n || !m) continue;
      const opts: string[] = (schema[n][schema[n].type]?.options ?? []).map((o: any) => o.name); const o = opts.find((x) => m.test(norme(x))); if (!o) continue;
      out[n] = schema[n].type === "select" ? { select: { name: o } } : { multi_select: [{ name: o }] };
    }
    else if (k === "statut") {
      const n = nomProp(schema, ["select", "status", "multi_select"], "STATUT"), fait = nomProp(schema, ["checkbox"], "Done !", "Done!", "Done");
      let ecrit = false;
      if (n) {
        const type = schema[n].type, opts: string[] = (schema[n][type]?.options ?? []).map((o: any) => o.name), o = optionStatut(opts, pub);
        if (type === "multi_select") {   // les étiquettes qui ne sont pas des statuts restent ; sans option qui convienne, l'ancien statut part
          const garde = (P[n]?.multi_select ?? []).map((x: any) => x.name).filter((x: string) => !estStatut(x));
          out[n] = { multi_select: [...garde, ...(o ? [o] : [])].map((name) => ({ name })) }; ecrit = !!o;
        } else if (o) { out[n] = { [type]: { name: o } }; ecrit = true; }
      }
      if (fait) { out[fait] = { checkbox: ["publie", "programme"].includes(pub.statut) }; ecrit = true; }
      if (!ecrit) manque.push("statut");
    }
  }
  return { proprietes: out, manque };
}

// Envoi d'un fichier du studio dans Notion (en une fois, 20 Mo au plus) -> identifiant de l'envoi
async function envoyerFichier(c: Ctx, m: any): Promise<string | null> {
  if ((m.taille ?? 0) > NOTION_MAX) { note(c, "Fichier trop lourd pour Notion", nomEsp(c, m.espace_id), m.nom_fichier ?? "", "plus de 20 Mo : à déposer à la main"); return null; }
  const { data: blob } = await c.db.storage.from("medias").download(m.chemin); if (!blob) return null;
  const nom = (m.nom_fichier || m.chemin.split("/").pop()).slice(0, 90);
  const up = await notion(c.cle, "/file_uploads", { filename: nom, content_type: m.mime || blob.type || "application/octet-stream" });
  const fd = new FormData(); fd.append("file", new File([blob], nom, { type: m.mime || blob.type || "application/octet-stream" }));
  const att = 350 - (Date.now() - dernierAppel); if (att > 0) await attendre(att); dernierAppel = Date.now();
  const r = await fetch(`${API}/file_uploads/${up.id}/send`, { method: "POST", headers: { Authorization: `Bearer ${c.cle}`, "Notion-Version": VERSION }, body: fd });
  if (!r.ok) throw Object.assign(new Error(`Notion envoi de fichier : ${r.status} ${(await r.text()).slice(0, 200)}`), { statut: r.status });
  return up.id;
}
// Notion refuse d'écrire (intégration en lecture seule) : on s'arrête et on le dit une fois
function refus(c: Ctx, e: any) {
  if (e?.statut === 403 || /insufficient|restricted|permission/i.test(String(e?.message))) {
    c.refus = "Notion refuse d'écrire : dans Notion, Paramètres › Connexions › l'intégration du studio, cocher « Modifier le contenu » et « Insérer du contenu »";
    note(c, "Renvoi vers Notion arrêté", null, "", c.refus); return true;
  }
  return false;
}
// Médias rattachés aux publications (hors corbeille)
async function mediasDes(c: Ctx, ids: string[]) {
  const par = new Map<string, any[]>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await c.db.from("publication_medias").select("publication_id, rang, medias(id, espace_id, chemin, mime, type, taille, nom_fichier, notion_fichier, corbeille_le)").in("publication_id", ids.slice(i, i + 150));
    for (const l of data ?? []) { if (!l.medias || l.medias.corbeille_le) continue; if (!par.has(l.publication_id)) par.set(l.publication_id, []); par.get(l.publication_id)!.push({ ...l.medias, rang: l.rang }); }
  }
  for (const l of par.values()) l.sort((a, b) => (a.rang ?? 0) - (b.rang ?? 0));
  return par;
}
// Ajoute des photos du studio à la propriété fichiers d'une page (celles déjà là sont renvoyées telles quelles)
async function proprieteFichiers(c: Ctx, schema: Record<string, any>, page: any, nouveaux: any[]) {
  const n = nomProp(schema, ["files"], "VISUEL 📸", "VISUEL", "Fichiers et médias"); if (!n || !nouveaux.length) return null;
  const deja = (page?.properties?.[n]?.files ?? []).map((f: any) => f.type === "external" ? { name: f.name, type: "external", external: { url: f.external.url } } : { name: f.name, type: "file", file: { url: f.file.url } });
  const envois: { media: any; id: string }[] = [];
  for (const m of nouveaux) { if (temps(c)) break; const id = await envoyerFichier(c, m); if (id) envois.push({ media: m, id }); }
  if (!envois.length) return null;
  return { nom: n, avant: deja.length, envois, valeur: { files: [...deja, ...envois.map((e) => ({ type: "file_upload", file_upload: { id: e.id }, name: (e.media.nom_fichier || "visuel").slice(0, 90) }))] } };
}
// Après l'écriture : les fichiers envoyés sont reconnus comme venus de Notion (ni repris, ni renvoyés)
async function marquerFichiers(c: Ctx, f: any, rep: any, faits: string[]) {
  const liste = rep?.properties?.[f.nom]?.files ?? [];
  if (liste.length < f.avant + f.envois.length) note(c, "Attention : photos de Notion à vérifier", null, titreDe(rep?.properties ?? {}), "Notion a renvoyé moins de fichiers qu'attendu");
  const neufs = liste.slice(-f.envois.length);
  for (let i = 0; i < f.envois.length && i < neufs.length; i++) {
    const url = neufs[i]?.file?.url; if (!url) continue;
    const idf = idFichier(url); faits.push(idf);
    await c.db.from("medias").update({ notion_fichier: idf }).eq("id", f.envois[i].media.id);
  }
}

async function versNotionCalendrier(c: Ctx, base: any, pages: any[], liens: Map<string, any>, liste: any[]) {
  const espace = nomEsp(c, base.espace_id);
  const aVoir = pages.map((p) => ({ page: p, lien: liens.get(p.id) })).filter((x) => x.lien?.cible_id && liste.some((p) => p.id === x.lien.cible_id));
  if (!aVoir.length) return;
  const medias = await mediasDes(c, [...new Set(aVoir.map((x) => x.lien.cible_id as string))]);
  const photos: any[] = [];   // photos du studio à reprendre sans rien renvoyer
  for (const { page, lien } of aVoir) {
    const pub = liste.find((p) => p.id === lien.cible_id);
    const ms = medias.get(pub.id) ?? [];
    const S = studioDe(pub, ms.map((m) => m.id)) as Record<string, any>, avS = lien.valeurs?.studio ?? null;
    if (!avS || !c.versNotion || c.refus) {
      if (!avS || (!c.versNotion && !egal(S, avS))) photos.push({ ...lien, page_id: page.id, base_id: base.id, valeurs: { ...lien.valeurs, studio: S } });
      continue;
    }
    if (egal(S, avS)) continue;
    if (temps(c)) { c.arret = true; break; }
    // Mise à la corbeille dans le studio : la page part à la corbeille de Notion (30 jours pour la récupérer)
    if (S.corbeille && !avS.corbeille) {
      note(c, "Vers Notion : mise à la corbeille", espace, pub.titre); plus(c, "pages Notion mises à la corbeille");
      if (!c.ecrire) continue;
      try { await notion(c.cle, `/pages/${page.id}`, { in_trash: true }, "PATCH"); await c.db.from("notion_pages").delete().eq("page_id", page.id); liens.delete(page.id); }
      catch (e) { if (refus(c, e)) continue; note(c, "Vers Notion en échec", espace, pub.titre, (e as Error).message); }
      continue;
    }
    if (S.corbeille) continue;
    const champs = ["titre", "date_prevue", "legende", "script", "format", "statut"].filter((k) => !egal(S[k], avS[k]));
    const anciens = new Set(avS.medias ?? []);
    const nouveaux = ms.filter((m) => !anciens.has(m.id) && !m.notion_fichier && ["image", "video"].includes(m.type));
    if (!champs.length && !nouveaux.length) { photos.push({ ...lien, page_id: page.id, base_id: base.id, valeurs: { ...lien.valeurs, studio: S } }); continue; }
    const LIB: Record<string, string> = { titre: "titre", date_prevue: "date", legende: "légende", script: "voix off", format: "format", statut: "statut" };
    note(c, "Renvoyée vers Notion", espace, pub.titre, [...champs.map((k) => LIB[k]), ...(nouveaux.length ? [`${nouveaux.length} photo(s)`] : [])].join(", "));
    plus(c, "pages Notion mises à jour");
    if (!c.ecrire) continue;
    try {
      const { proprietes, manque } = await proprietesNotion(c, base.id, page, pub, champs);
      if (manque.length) note(c, "Pas de colonne dans Notion", espace, pub.titre, manque.join(", "));
      const fich = await proprieteFichiers(c, await schemaDe(c, base.id), page, nouveaux);
      if (fich) proprietes[fich.nom] = fich.valeur;
      let rep = page;
      if (Object.keys(proprietes).length) rep = await notion(c.cle, `/pages/${page.id}`, { properties: proprietes }, "PATCH");
      const faits: string[] = [...(lien.valeurs?.fichiers_faits ?? [])];
      if (fich) await marquerFichiers(c, fich, rep, faits);
      const n = lirePublication(c, base, rep);
      const valeurs = { ...lien.valeurs, ...Object.fromEntries(CHAMPS_PUB.map((k) => [k, (n as any)[k]])), statut: n.statut, fichiers_faits: [...new Set([...faits, ...n.fichiers.map((f: any) => f.id)])], studio: S, lu_le: new Date().toISOString() };
      await c.db.from("notion_pages").upsert({ page_id: page.id, base_id: base.id, cible: "publication", cible_id: pub.id, edite_le: rep.last_edited_time, valeurs }, { onConflict: "page_id" });
      liens.set(page.id, { ...lien, edite_le: rep.last_edited_time, valeurs });
    } catch (e) {
      if (refus(c, e)) continue;
      note(c, "Vers Notion en échec", espace, pub.titre, (e as Error).message);
    }
  }
  if (c.ecrire && photos.length) {
    for (let i = 0; i < photos.length; i += 200) {
      const { error } = await c.db.from("notion_pages").upsert(photos.slice(i, i + 200).map((l) => ({ page_id: l.page_id, base_id: l.base_id, cible: "publication", cible_id: l.cible_id, edite_le: l.edite_le, valeurs: l.valeurs })), { onConflict: "page_id" });
      if (error) throw new Error("liens Notion : " + error.message);
    }
    for (const l of photos) liens.set(l.page_id, l);
  }
}

// Publications créées dans le studio après l'allumage du renvoi : une page dans le calendrier Notion de la cliente
async function creerDansNotion(c: Ctx, bases: any[], liens: Map<string, any>, ids?: string[]) {
  if (!c.versDepuis || c.refus) return;
  const cal = bases.filter((b) => b.suivie && b.genre === "calendrier" && b.espace_id);
  if (!cal.length) return;
  let q = c.db.from("publications").select("id, titre, date_prevue, fin, legende, lien_en_ligne, format, script, statut, etapes, etiquettes, reseaux, corbeille_le, espace_id, cree_le")
    .gte("cree_le", c.versDepuis).is("corbeille_le", null).in("espace_id", [...new Set(cal.map((b) => b.espace_id))]);
  if (ids) q = q.in("id", ids);
  const { data: pubs } = await q;
  const relies = new Set([...liens.values()].map((l) => l.cible_id));
  const neuves = (pubs ?? []).filter((p: any) => !relies.has(p.id) && !(p.etiquettes ?? []).some((e: string) => ETIQ_AGENTS.includes(e)));
  if (!neuves.length) return;
  const medias = await mediasDes(c, neuves.map((p: any) => p.id));
  for (const pub of neuves) {
    if (temps(c) || c.refus) { c.arret = true; return; }
    const siennes = cal.filter((b) => b.espace_id === pub.espace_id);
    const base = siennes.length === 1 ? siennes[0] : siennes.find((b) => b.reseau && b.reseau === (pub.reseaux ?? [])[0]) ?? siennes.find((b) => !b.reseau) ?? siennes[0];
    note(c, "Créée dans Notion", nomEsp(c, pub.espace_id), pub.titre, base.titre); plus(c, "pages Notion créées");
    if (!c.ecrire) continue;
    try {
      const ms = medias.get(pub.id) ?? [];
      const { proprietes } = await proprietesNotion(c, base.id, null, pub, ["titre", "date_prevue", "legende", "script", "format", "statut"]);
      const fich = await proprieteFichiers(c, await schemaDe(c, base.id), null, ms.filter((m) => !m.notion_fichier && ["image", "video"].includes(m.type)));
      if (fich) proprietes[fich.nom] = fich.valeur;
      const rep = await notion(c.cle, "/pages", { parent: { type: "data_source_id", data_source_id: base.id }, properties: proprietes });
      const faits: string[] = []; if (fich) await marquerFichiers(c, fich, rep, faits);
      const n = lirePublication(c, base, rep);
      const valeurs = { ...Object.fromEntries(CHAMPS_PUB.map((k) => [k, (n as any)[k]])), statut: n.statut, notes_texte: null, fichiers_faits: [...new Set([...faits, ...n.fichiers.map((f: any) => f.id)])], fichiers_restants: 0, studio: studioDe(pub, ms.map((m) => m.id)) };
      await c.db.from("notion_pages").upsert({ page_id: rep.id, base_id: base.id, cible: "publication", cible_id: pub.id, edite_le: rep.last_edited_time, valeurs }, { onConflict: "page_id" });
      liens.set(rep.id, { page_id: rep.id, base_id: base.id, cible: "publication", cible_id: pub.id, edite_le: rep.last_edited_time, valeurs });
    } catch (e) {
      if (refus(c, e)) return;
      note(c, "Création dans Notion en échec", nomEsp(c, pub.espace_id), pub.titre, (e as Error).message);
    }
  }
}

// ---------- 4. Tâches, factures, clients, absences ----------
async function relierPage(c: Ctx, page: any, base: any, cible: string, cibleId: string, valeurs: any, liens: Map<string, any>) {
  if (!c.ecrire) return;
  await c.db.from("notion_pages").upsert({ page_id: page.id, base_id: base?.id ?? null, cible, cible_id: cibleId, edite_le: page.last_edited_time ?? null, valeurs }, { onConflict: "page_id" });
  liens.set(page.id, { page_id: page.id, cible, cible_id: cibleId, edite_le: page.last_edited_time, valeurs });
}
// Applique les champs changés dans Notion (ou, au premier rapprochement, selon « premier »)
function differences(n: Record<string, any>, studio: Record<string, any>, avant: Record<string, any> | null, premier: "notion" | "vides") {
  const maj: Record<string, any> = {};
  for (const [k, nv] of Object.entries(n)) {
    if (k.startsWith("_")) continue;
    const sv = studio[k];
    if (egal(nv, sv)) continue;
    if (avant) { if (!egal(nv, avant[k])) maj[k] = nv; }
    else if (!vide(nv) && (premier === "notion" || vide(sv))) maj[k] = nv;
  }
  return maj;
}
async function synchroTaches(c: Ctx, base: any, pages: any[], liens: Map<string, any>) {
  const { data: taches } = await c.db.from("taches").select("id, titre, echeance, statut, priorite, categorie, espace_id, notes, notion_id");
  for (const page of pages) {
    if (temps(c)) { c.arret = true; return; }
    const lien = liens.get(page.id); if (lien && memeDate(lien.edite_le, page.last_edited_time)) continue;
    const P = page.properties ?? {};
    const titre = String(prop(P, "Tâche") || titreDe(P) || "").trim(); if (!titre) continue;
    const st = norme(prop(P, "Statut")), fait = /TERMIN/.test(st) || prop(P, "Case à cocher") === true;
    const client = prop(P, "Client");
    const pr = norme(prop(P, "Priorité"));
    const n = { titre, echeance: (prop(P, "Date d'échéance") as any)?.debut?.slice(0, 10) ?? null, statut: fait ? "fait" : /EN COURS/.test(st) ? "en-cours" : "a-faire",
      priorite: pr === "HAUTE" ? "haute" : pr === "BASSE" ? "basse" : "moyenne", categorie: prop(P, "Catégorie") || null, notes: prop(P, "Notes") || null,
      espace_id: client ? espaceDe(c, client)?.id ?? null : null };
    let t = lien?.cible_id ? (taches ?? []).find((x: any) => x.id === lien.cible_id) : null;
    if (!t) t = (taches ?? []).find((x: any) => norme(x.titre) === norme(titre) && (x.echeance ?? null) === n.echeance && ![...liens.values()].some((l) => l.cible_id === x.id)) ?? null;
    if (!t) {
      note(c, "Nouvelle tâche", nomEsp(c, n.espace_id), titre, n.echeance ?? ""); plus(c, "tâches créées");
      if (!c.ecrire) continue;
      const { data, error } = await c.db.from("taches").insert({ ...n, fait_le: fait ? new Date().toISOString() : null }).select("id").single();
      if (error) throw new Error("tâche : " + error.message);
      await relierPage(c, page, base, "tache", data.id, n, liens); continue;
    }
    const maj = differences(n, t, lien?.valeurs ?? null, "notion");
    if (maj.espace_id === null) delete maj.espace_id;
    if (Object.keys(maj).length) { note(c, "Tâche mise à jour", nomEsp(c, t.espace_id), titre, Object.keys(maj).join(", ")); plus(c, "tâches mises à jour"); if (maj.statut === "fait") maj.fait_le = new Date().toISOString(); }
    if (c.ecrire) { if (Object.keys(maj).length) await c.db.from("taches").update(maj).eq("id", t.id); await relierPage(c, page, base, "tache", t.id, n, liens); }
  }
}
// Cases à cocher de la page « NOTES & TO DO »
async function synchroListe(c: Ctx, liens: Map<string, any>) {
  const pages = await tout(c.cle, "/search", { query: "NOTES & TO DO", filter: { property: "object", value: "page" } });
  const page = pages.find((p) => norme(titreDe(p.properties ?? {})) === "NOTES TO DO"); if (!page) return;
  const blocs: any[] = [];
  const parcourir = async (id: string, prof: number) => { for (const b of await enfants(c.cle, id)) { blocs.push(b); if (b.has_children && prof < 2 && !["child_page", "child_database"].includes(b.type)) await parcourir(b.id, prof + 1); } };
  await parcourir(page.id, 0);
  c.blocsVus = new Set(blocs.map((b) => b.id));
  const { data: taches } = await c.db.from("taches").select("id, titre, statut, categorie");
  let categorie = "Autre";
  for (const b of blocs) {
    if (/^heading_/.test(b.type)) { const h = texteRiche(b[b.type].rich_text); categorie = /CREATION/.test(norme(h)) ? "Créations" : /PROGRAMMATION/.test(norme(h)) ? "Programmation" : "Autre"; continue; }
    if (b.type !== "to_do") continue;
    const titre = texteRiche(b.to_do.rich_text).trim(); if (!titre) continue;
    const n = { titre, statut: b.to_do.checked ? "fait" : "a-faire", categorie };
    const lien = liens.get(b.id);
    if (lien && memeDate(lien.edite_le, b.last_edited_time)) continue;
    let t = lien?.cible_id ? (taches ?? []).find((x: any) => x.id === lien.cible_id) : (taches ?? []).find((x: any) => norme(x.titre) === norme(titre));
    if (!t) {
      note(c, "Nouvelle tâche (liste)", espaceDe(c, titre)?.nom ?? null, titre, categorie); plus(c, "tâches créées");
      if (!c.ecrire) continue;
      const { data } = await c.db.from("taches").insert({ ...n, espace_id: null, priorite: "moyenne" }).select("id").single();
      if (data) await relierPage(c, b, null, "tache", data.id, n, liens); continue;
    }
    const maj = differences({ statut: n.statut }, t, lien?.valeurs ?? null, "notion");
    if (Object.keys(maj).length) { note(c, "Tâche cochée ou décochée", null, titre, maj.statut === "fait" ? "faite" : "à faire"); plus(c, "tâches mises à jour"); if (maj.statut === "fait") maj.fait_le = new Date().toISOString(); }
    if (c.ecrire) { if (Object.keys(maj).length) await c.db.from("taches").update(maj).eq("id", t.id); await relierPage(c, b, null, "tache", t.id, n, liens); }
  }
}
// Factures. Notion -> studio : montants, statut, payée le, viré, date. Les colonnes que le studio n'a pas (nom du client
// tel qu'écrit dans Notion, Période, Statut exact, Notes, nom du PDF) sont gardées dans la photo du lien (clés « _… »,
// jamais comparées) : le tableau Facturation de la Comptabilité les affiche comme Notion. Studio -> Notion (renvoi
// allumé, 10/12/2026) : Viré, Statut et Payée le changés dans le studio repartent dans la page ; le studio gagne en cas
// de conflit, comme pour les publications.
// Facture arrivée avec son PDF (Tiime -> Notion) : Lili est prévenue qu'un mail est prêt (10/12/2026). Seulement pour les
// factures datées de ce jour ou après : les plus anciennes sont déjà parties depuis Tiime.
const FACTURES_PRETES_DEPUIS = "2026-12-10";
async function facturePrete(c: Ctx, f: { id: string; numero: number; date_facture?: string | null; espace_id?: string | null }, client: string) {
  if (!c.ecrire || !c.lili || String(f.date_facture ?? "") < FACTURES_PRETES_DEPUIS) return;
  const cle = "facture-prete-" + f.id;
  const { data: deja } = await c.db.from("journal").select("id").eq("action", "compta.rappel").eq("details->>cle", cle).limit(1);
  if (deja?.length) return;
  const { data: j } = await c.db.from("journal").insert({ espace_id: null, acteur_id: null, action: "compta.rappel", objet_type: "compta", visibilite: "interne",
    details: { cle, texte: `Facture n° ${f.numero} prête à envoyer à ${nomEsp(c, f.espace_id ?? null) ?? client} : relisez le mail dans la Comptabilité`, facture_id: f.id } }).select("id").single();
  if (j) await c.db.from("notifications").insert({ personne_id: c.lili, journal_id: j.id });
}
async function copierPdf(c: Ctx, pdf: any, espace_id: string | null, numero: number) {
  const r = await fetch(pdf.url); if (!r.ok) return null;
  const chemin = `${espace_id ?? "sans-espace"}/factures/${numero}.pdf`;
  const { error } = await c.db.storage.from("livrables").upload(chemin, await r.arrayBuffer(), { contentType: "application/pdf", upsert: true });
  return error ? null : chemin;
}
const STATUTS_NOTION: Record<string, string> = { payee: "Acquittée", emise: "En attente", brouillon: "Brouillon" };
const studioFacture = (f: any) => ({ statut: f.statut, payee_le: f.payee_le ?? null, viree: !!f.viree });
async function synchroFactures(c: Ctx, base: any, pages: any[], liens: Map<string, any>) {
  const { data: factures } = await c.db.from("factures").select("id, numero, statut, payee_le, viree, total_ht, total_ttc, total_tva, date_facture, notion_id, espace_id, pdf_path");
  const { data: prives } = await c.db.from("espaces_prive").select("espace_id, raison_sociale");
  const montant = (v: any) => v == null || v === "" ? null : Math.round(+v * 100) / 100;
  for (const page of pages) {
    if (temps(c)) { c.arret = true; return; }
    const lien = liens.get(page.id);
    const P = page.properties ?? {};
    const numero = parseInt(String(prop(P, "N. Facture") ?? ""), 10); if (!numero) continue;
    const f = (factures ?? []).find((x: any) => lien?.cible_id ? x.id === lien.cible_id : x.numero === numero);
    const avS = lien?.valeurs?.studio ?? null, S = f ? studioFacture(f) : null;
    const studioChange = !!(c.versNotion && !c.refus && f && avS && !egal(S, avS));
    // Page inchangée, colonnes de Notion déjà gardées et rien de neuf dans le studio : rien à faire
    if (lien && memeDate(lien.edite_le, page.last_edited_time) && lien.valeurs && "_client" in lien.valeurs && !studioChange) continue;
    const client = String(titreDe(P) || prop(P, "Client") || "");
    const fichiers = ((prop(P, "Facture PDF") ?? []) as any[]);
    const ht = montant(prop(P, "Montant HT")), ttc = montant(prop(P, "Montant TTC"));
    const statutNotion = prop(P, "Statut") as string | null;
    const n: Record<string, any> = { total_ht: ht, total_ttc: ttc, total_tva: ht != null && ttc != null ? Math.round((ttc - ht) * 100) / 100 : montant(prop(P, "TVA Collectée (20%)")),
      statut: /ACQUITT/.test(norme(statutNotion)) ? "payee" : /BROUILLON/.test(norme(statutNotion)) ? "brouillon" : "emise",
      payee_le: (prop(P, "Payée le") as any)?.debut?.slice(0, 10) ?? null, viree: prop(P, "Viré") === true,
      date_facture: (prop(P, "Date Facture") as any)?.debut?.slice(0, 10) ?? null,
      _client: client.trim(), _periode: prop(P, "Période") ?? null, _statut: statutNotion, _notes: prop(P, "Notes") || null, _pdf: fichiers[0]?.nom ?? null };
    if (f && !lien && !String(f.notion_id ?? "").startsWith("facture:")) { note(c, "Facture en double", nomEsp(c, f.espace_id), `n° ${numero}`, "ce numéro existe déjà dans le studio (facture faite dans le studio) : rien n'est changé"); plus(c, "factures en conflit"); continue; }
    if (!f) {
      const e = (prives ?? []).find((p: any) => norme(p.raison_sociale) === norme(client)) ?? null;
      const espace_id = e?.espace_id ?? espaceDe(c, client)?.id ?? null;
      const d = n.date_facture, periode = n._periode ? `${n._periode} ${d ? d.slice(0, 4) : ""}`.trim() : null;
      note(c, "Nouvelle facture", nomEsp(c, espace_id) ?? client, `n° ${numero}`, `${ttc ?? "?"} € TTC · ${n.statut === "payee" ? "payée" : "à encaisser"}`); plus(c, "factures créées");
      if (!c.ecrire) continue;
      const pdf = fichiers.find((x) => x.url && !x.externe);
      const pdf_path = pdf ? await copierPdf(c, pdf, espace_id, numero) : null;
      const champs = Object.fromEntries(Object.entries(n).filter(([k]) => !k.startsWith("_")));
      const { data, error } = await c.db.from("factures").insert({ ...champs, numero, espace_id, objet: "Community management" + (espace_id ? "" : " · " + client), periode,
        lignes: [{ libelle: "Community management" + (periode ? " · " + periode : ""), quantite: 1, prix_ht: ht, tva: 20 }], pdf_path, notion_id: "facture:" + numero }).select("id, statut, payee_le, viree").single();
      if (error) throw new Error("facture : " + error.message);
      if (pdf_path && n.statut !== "brouillon") await facturePrete(c, { id: data.id, numero, date_facture: n.date_facture, espace_id }, client);
      await relierPage(c, page, base, "facture", data.id, { ...n, studio: studioFacture(data) }, liens); continue;
    }
    // Ce que le studio a changé depuis le dernier passage l'emporte sur Notion
    const aRenvoyer: string[] = studioChange ? Object.keys(S as Record<string, unknown>).filter((k) => !egal((S as Record<string, unknown>)[k], avS[k])) : [];
    const maj = differences(n, f, lien?.valeurs ?? null, "notion");
    for (const k of aRenvoyer) delete maj[k];
    if (Object.keys(maj).length) { note(c, "Facture mise à jour", nomEsp(c, f.espace_id), `n° ${numero}`, Object.keys(maj).join(", ")); plus(c, "factures mises à jour"); }
    let rep = page;
    if (aRenvoyer.length) {
      const proprietes: Record<string, any> = {}, noms = Object.keys(P), nomDe = (x: string) => noms.find((k) => norme(k) === norme(x));
      if (aRenvoyer.includes("viree") && nomDe("Viré")) proprietes[nomDe("Viré")!] = { checkbox: !!f.viree };
      if (aRenvoyer.includes("payee_le") && nomDe("Payée le")) proprietes[nomDe("Payée le")!] = { date: f.payee_le ? { start: String(f.payee_le).slice(0, 10) } : null };
      if (aRenvoyer.includes("statut") && nomDe("Statut") && STATUTS_NOTION[f.statut]) {
        // « En retard » est un choix de Notion : une facture encore due le garde
        const voulu = f.statut === "emise" && /RETARD/.test(norme(statutNotion)) ? statutNotion : STATUTS_NOTION[f.statut];
        if (voulu !== statutNotion) proprietes[nomDe("Statut")!] = { select: { name: voulu } };
      }
      if (Object.keys(proprietes).length) {
        note(c, "Facture renvoyée vers Notion", nomEsp(c, f.espace_id), `n° ${numero}`, aRenvoyer.join(", ")); plus(c, "factures renvoyées vers Notion");
        if (c.ecrire) {
          try { rep = await notion(c.cle, `/pages/${page.id}`, { properties: proprietes }, "PATCH"); }
          catch (e) { if (!refus(c, e)) note(c, "Vers Notion en échec", nomEsp(c, f.espace_id), `n° ${numero}`, (e as Error).message); continue; }
          const Q = rep.properties ?? P;
          n._statut = prop(Q, "Statut"); n.viree = prop(Q, "Viré") === true; n.payee_le = (prop(Q, "Payée le") as any)?.debut?.slice(0, 10) ?? null;
          n.statut = /ACQUITT/.test(norme(n._statut)) ? "payee" : /BROUILLON/.test(norme(n._statut)) ? "brouillon" : "emise";
        }
      }
    }
    // PDF joint plus tard dans Notion : copié dans le studio, puis Lili est prévenue que le mail est prêt
    const pdfTard = !f.pdf_path ? fichiers.find((x) => x.url && !x.externe) : null;
    if (pdfTard) { note(c, "PDF de facture repris", nomEsp(c, f.espace_id), `n° ${numero}`); plus(c, "PDF de factures repris"); }
    if (c.ecrire) {
      if (pdfTard) { const chemin = await copierPdf(c, pdfTard, f.espace_id, numero); if (chemin) { maj.pdf_path = chemin; if ((maj.statut ?? f.statut) !== "brouillon") await facturePrete(c, { ...f, ...maj }, client); } }
      if (Object.keys(maj).length) await c.db.from("factures").update(maj).eq("id", f.id);
      await relierPage(c, rep, base, "facture", f.id, { ...n, studio: studioFacture({ ...f, ...maj }) }, liens);
    }
  }
}
async function synchroClients(c: Ctx, base: any, pages: any[], liens: Map<string, any>) {
  const { data: prives } = await c.db.from("espaces_prive").select("*");
  for (const page of pages) {
    const lien = liens.get(page.id); if (lien && memeDate(lien.edite_le, page.last_edited_time)) continue;
    const P = page.properties ?? {};
    const nom = String(titreDe(P) || prop(P, "Nom") || ""); if (!nom) continue;
    const p = (prives ?? []).find((x: any) => lien?.cible_id ? x.espace_id === lien.cible_id : norme(x.raison_sociale) === norme(nom)) ?? (() => { const e = espaceDe(c, nom); return e ? (prives ?? []).find((x: any) => x.espace_id === e.id) : null; })();
    if (!p) { note(c, "Client facturé sans espace", null, nom, "à créer dans le studio si c'est une nouvelle cliente"); continue; }
    const siret = prop(P, "SIRET");
    const n = { raison_sociale: nom, adresse: prop(P, "Adresse") || null, email_facturation: prop(P, "Email") || null, siret: siret != null && siret !== "" ? String(siret) : null,
      forfait_mensuel_ht: prop(P, "Tarif mensuel HT"), type_contrat: prop(P, "Type de contrat") || null };
    const maj = differences(n, p, lien?.valeurs ?? null, "vides");
    const ecarts = Object.entries(n).filter(([k, v]) => !vide(v) && !vide(p[k]) && !egal(v, p[k]) && !(k in maj)).map(([k]) => k);
    if (Object.keys(maj).length) { note(c, "Facturation complétée", nomEsp(c, p.espace_id), nom, Object.keys(maj).join(", ")); plus(c, "fiches clientes complétées"); }
    if (ecarts.length && !lien) note(c, "Différence gardée (studio)", nomEsp(c, p.espace_id), nom, ecarts.join(", ") + " : Notion dit autre chose, la fiche du studio est gardée");
    if (c.ecrire) { if (Object.keys(maj).length) await c.db.from("espaces_prive").update(maj).eq("espace_id", p.espace_id); await relierPage(c, page, base, "client", p.espace_id, n, liens); }
  }
}
async function synchroAbsences(c: Ctx, base: any, pages: any[], liens: Map<string, any>) {
  const { data: tf } = await c.db.from("temps_forts").select("id, libelle, debut, fin, espace_id").eq("type", "absence");
  for (const page of pages) {
    const lien = liens.get(page.id); if (lien && memeDate(lien.edite_le, page.last_edited_time)) continue;
    const P = page.properties ?? {};
    const d = prop(P, "Date") as any; if (!d?.debut) continue;
    const n = { libelle: `${prop(P, "Type") || "Absence"} · ${titreDe(P)}`, debut: String(d.debut).slice(0, 10), fin: String(d.fin ?? d.debut).slice(0, 10) };
    let t = lien?.cible_id ? (tf ?? []).find((x: any) => x.id === lien.cible_id) : (tf ?? []).find((x: any) => x.debut === n.debut && norme(x.libelle) === norme(n.libelle));
    if (!t) {
      note(c, "Nouvelle absence", nomEsp(c, base.espace_id), n.libelle, `${n.debut} → ${n.fin}`); plus(c, "absences créées");
      if (!c.ecrire) continue;
      const { data } = await c.db.from("temps_forts").insert({ ...n, espace_id: base.espace_id, type: "absence", visibilite: "partage" }).select("id").single();
      if (data) await relierPage(c, page, base, "absence", data.id, n, liens); continue;
    }
    const maj = differences(n, t, lien?.valeurs ?? null, "notion");
    if (Object.keys(maj).length) { note(c, "Absence mise à jour", nomEsp(c, base.espace_id), n.libelle, Object.keys(maj).join(", ")); plus(c, "absences mises à jour"); }
    if (c.ecrire) { if (Object.keys(maj).length) await c.db.from("temps_forts").update(maj).eq("id", t.id); await relierPage(c, page, base, "absence", t.id, n, liens); }
  }
}

// Une publication déjà en ligne reste dans le studio (historique) quand sa page quitte Notion : choix du 10/12/2026
const GARDER_PUBLIEES = true;

// ---------- 5 bis. Verrou : un seul envoi vers Notion à la fois (aucune photo envoyée deux fois) ----------
async function prendreVerrou(db: any, attenteMs: number) {
  const fin = Date.now() + attenteMs;
  for (;;) {
    const maintenant = new Date().toISOString();
    const { data } = await db.from("notion_liaison").update({ verrou: new Date(Date.now() + 150_000).toISOString() })
      .eq("id", true).or(`verrou.is.null,verrou.lt.${maintenant}`).select("id");
    if (data?.length) return true;
    if (Date.now() > fin) return false;
    await attendre(2000);
  }
}
const rendreVerrou = (db: any) => db.from("notion_liaison").update({ verrou: null }).eq("id", true);

// ---------- 5 ter. Envoi immédiat : publications mises en file par la base quand Lili enregistre ----------
// La base appelle {action: "file"} à chaque enregistrement ; on attend que la saisie se calme (4 s), puis on prend ce qui
// n'a pas bougé depuis 3 s. Ce qui échoue ici est rattrapé par le passage des 15 minutes (la photo du studio fait foi).
async function traiterFile(db: any, cle: string) {
  await attendre(4000);
  if (!(await prendreVerrou(db, 30_000))) return { occupe: true };
  const debut = new Date();
  try {
    const { data: rows } = await db.from("notion_a_pousser").delete().lte("demande_le", new Date(Date.now() - 3000).toISOString()).select("publication_id");
    const ids: string[] = (rows ?? []).map((r: any) => r.publication_id);
    if (!ids.length) return { rien: true };
    const { data: li } = await db.from("notion_liaison").select("vers_notion, vers_notion_depuis, actif").maybeSingle();
    if (!li?.vers_notion || !li.actif) return { rien: true };
    const c: Ctx = { db, cle, ecrire: true, debut: Date.now(), lili: null, espaces: [], comptes: [], changements: [], compte: {}, empreintesPretes: new Set(), arret: false,
      liesNotion: new Map(), versNotion: true, versDepuis: li.vers_notion_depuis };
    c.lili = (await db.from("personnes").select("id").eq("role", "proprietaire").order("cree_le").limit(1).maybeSingle()).data?.id ?? null;
    c.espaces = (await db.from("espaces").select("id, slug, nom, reseaux, statut")).data ?? [];
    c.comptes = (await db.from("comptes").select("id, espace_id, identifiant")).data ?? [];
    const bases = ((await db.from("notion_bases").select("*")).data ?? []) as any[];
    const { data: pubs } = await db.from("publications").select("id, titre, date_prevue, fin, legende, lien_en_ligne, format, script, lien, statut, etapes, etiquettes, reseaux, compte_id, operation_id, notion_id, corbeille_le, espace_id, cree_le").in("id", ids);
    const { data: lp } = await db.from("notion_pages").select("page_id, base_id, cible, cible_id, edite_le, valeurs").eq("cible", "publication").in("cible_id", ids);
    const liens = new Map<string, any>((lp ?? []).map((l: any) => [l.page_id, l]));
    for (const l of lp ?? []) {
      const base = bases.find((b) => b.id === l.base_id && b.suivie && b.espace_id); if (!base) continue;
      let page: any;
      try { page = await notion(cle, `/pages/${l.page_id}`); } catch { continue; }
      if (page.in_trash || page.archived) continue;
      await versNotionCalendrier(c, base, [page], liens, (pubs ?? []).filter((p: any) => p.id === l.cible_id));
      if (c.refus) break;
    }
    if (!c.refus) await creerDansNotion(c, bases, liens, ids).catch((e) => note(c, "Création dans Notion en échec", null, "", (e as Error).message));
    const total = Object.values(c.compte).reduce((a, b) => a + b, 0);
    if (total || c.refus) await noterPassage(db, "notion", debut, c.refus ? "Envoi vers Notion refusé" : `${total} envoi(s) vers Notion, aussitôt enregistré`, c.compte, c.refus ?? null);
    if (c.refus) await db.from("notion_liaison").update({ derniere_erreur: c.refus }).eq("id", true);
    return { compte: c.compte };
  } finally { await rendreVerrou(db); }
}

// ---------- 5. Un passage complet ----------
async function passage(db: any, cle: string, ecrire: boolean) {
  if (ecrire && !(await prendreVerrou(db, 60_000))) return { changements: [], compte: {}, bases: 0, inacheve: true, refus: null };
  try {
    if (ecrire) await db.from("notion_liaison").update({ relire: false }).eq("id", true);
    const r = await passageVerrouille(db, cle, ecrire);
    // Notion a prévenu d'un changement pendant le passage : un second passage, tout de suite (une fois)
    if (ecrire && !r.inacheve && (await db.from("notion_liaison").select("relire").maybeSingle()).data?.relire) {
      await db.from("notion_liaison").update({ relire: false }).eq("id", true);
      const r2 = await passageVerrouille(db, cle, ecrire);
      for (const [k, v] of Object.entries(r2.compte)) r.compte[k] = (r.compte[k] ?? 0) + v;
      r.changements.push(...r2.changements); r.inacheve = r2.inacheve; r.refus = r.refus ?? r2.refus;
    }
    return r;
  } finally { if (ecrire) await rendreVerrou(db); }
}
async function passageVerrouille(db: any, cle: string, ecrire: boolean) {
  const debutPassage = new Date().toISOString();
  const c: Ctx = { db, cle, ecrire, debut: Date.now(), lili: null, espaces: [], comptes: [], changements: [], compte: {}, empreintesPretes: new Set(), arret: false, liesNotion: new Map() };
  const { data: li } = await db.from("notion_liaison").select("vers_notion, vers_notion_depuis").maybeSingle();
  c.versNotion = !!li?.vers_notion; c.versDepuis = li?.vers_notion_depuis ?? null;
  const { data: lili } = await db.from("personnes").select("id").eq("role", "proprietaire").order("cree_le").limit(1).maybeSingle();
  c.lili = lili?.id ?? null;
  c.espaces = ((await db.from("espaces").select("id, slug, nom, reseaux, statut")).data ?? []).sort((a: any, b: any) => (a.statut === "archive" ? 1 : 0) - (b.statut === "archive" ? 1 : 0));
  c.comptes = (await db.from("comptes").select("id, espace_id, identifiant")).data ?? [];
  const bases = await relever(c);
  const { data: lp } = await db.from("notion_pages").select("page_id, cible, cible_id, edite_le, valeurs");
  const liens = new Map<string, any>((lp ?? []).map((l: any) => [l.page_id, l]));
  const vues = new Set<string>();
  const ordre = ["clients", "factures", "taches", "absences", "calendrier"];
  for (const b of bases.filter((x) => x.suivie && x.genre !== "autre").sort((a, b) => ordre.indexOf(a.genre) - ordre.indexOf(b.genre))) {
    if (temps(c)) { c.arret = true; break; }
    const pages = (await tout(cle, `/data_sources/${b.id}/query`)).filter((p) => !p.in_trash && !p.archived);
    pages.forEach((p) => vues.add(p.id));
    if (ecrire) await db.from("notion_bases").update({ lignes: pages.length }).eq("id", b.id);
    if (b.genre === "calendrier") {
      const liste = await synchroCalendrier(c, b, pages, liens);
      if (liste && !temps(c)) await versNotionCalendrier(c, b, pages, liens, liste);
    }
    else if (b.genre === "taches") await synchroTaches(c, b, pages, liens);
    else if (b.genre === "factures") await synchroFactures(c, b, pages, liens);
    else if (b.genre === "clients") await synchroClients(c, b, pages, liens);
    else if (b.genre === "absences") await synchroAbsences(c, b, pages, liens);
  }
  if (!c.arret && !temps(c) && c.versNotion) await creerDansNotion(c, bases, liens).catch((e) => note(c, "Création dans Notion en échec", null, "", (e as Error).message));
  if (!c.arret && !temps(c)) await synchroListe(c, liens).catch((e) => note(c, "Liste NOTES & TO DO non lue", null, "", (e as Error).message));
  // Pages de calendrier disparues (corbeille de Notion) : la publication va à la corbeille du studio, si le passage a tout vu
  if (!c.arret) {
    const suivies = new Set(bases.filter((x) => x.suivie && x.genre === "calendrier").map((x) => x.id));
    const { data: pl } = await db.from("notion_pages").select("page_id, base_id, cible_id").eq("cible", "publication");
    for (const l of pl ?? []) {
      if (vues.has(l.page_id) || !suivies.has(l.base_id) || temps(c)) continue;
      let corbeille = false;
      // Supprimée, ou archivée (« Archiver » de Notion : la page sort des vues et de l'API des bases)
      try { const p = await notion(cle, `/pages/${l.page_id}`); corbeille = !!(p.in_trash || p.archived || p.is_archived); } catch (e) { corbeille = (e as any).statut === 404; }
      if (!corbeille) continue;
      const { data: pub } = await db.from("publications").select("titre, espace_id, corbeille_le, statut").eq("id", l.cible_id).maybeSingle();
      if (!pub || pub.corbeille_le || (pub.statut === "publie" && GARDER_PUBLIEES)) continue;
      note(c, "Supprimée dans Notion", nomEsp(c, pub.espace_id), pub.titre, "mise à la corbeille du studio (30 jours pour la récupérer)"); plus(c, "publications mises à la corbeille");
      if (ecrire) { await db.from("publications").update({ corbeille_le: new Date().toISOString() }).eq("id", l.cible_id); await db.from("notion_pages").delete().eq("page_id", l.page_id); }
    }
  }
  // Publications du premier import (21/11/2026) jamais reliées : aucune page de Notion ne leur correspond, elles ont été
  // supprimées, archivées ou renommées dans Notion avant la synchro. Elles suivent Notion (corbeille du studio, 30 jours).
  if (!c.arret && !temps(c)) {
    const espacesCal = [...new Set(bases.filter((x) => x.suivie && x.genre === "calendrier" && x.espace_id).map((x) => x.espace_id))];
    const reliees = new Set<string>();
    for (let i = 0; ; i += 1000) { const { data } = await db.from("notion_pages").select("cible_id").eq("cible", "publication").range(i, i + 999); (data ?? []).forEach((l: any) => reliees.add(l.cible_id)); if ((data ?? []).length < 1000) break; }
    for (const e of espacesCal) {
      const { data: orph } = await db.from("publications").select("id, titre, statut").eq("espace_id", e).is("corbeille_le", null).like("notion_id", "pub:%");
      for (const p of (orph ?? []).filter((p: any) => !reliees.has(p.id))) {
        if (p.statut === "publie" && GARDER_PUBLIEES) continue;
        note(c, "Absente de Notion", nomEsp(c, e), p.titre, "mise à la corbeille du studio (30 jours pour la récupérer)"); plus(c, "publications mises à la corbeille");
        if (ecrire) await db.from("publications").update({ corbeille_le: new Date().toISOString() }).eq("id", p.id);
      }
    }
  }
  // Tâches supprimées dans Notion (page de Deadlines ou case de NOTES & TO DO disparue) : supprimées du studio aussi
  // (09/12/2026, Antonin : « supprimer celles qui ne sont plus dans mon Notion, c'est que je les ai faites »)
  if (!c.arret && c.blocsVus) {
    const suiviesT = new Set(bases.filter((x) => x.suivie && x.genre === "taches").map((x) => x.id));
    const { data: lt } = await db.from("notion_pages").select("page_id, base_id, cible_id").eq("cible", "tache");
    for (const l of lt ?? []) {
      if (temps(c)) break;
      if (l.base_id ? (vues.has(l.page_id) || !suiviesT.has(l.base_id)) : c.blocsVus.has(l.page_id)) continue;
      let partie = false;
      try { const o = await notion(cle, l.base_id ? `/pages/${l.page_id}` : `/blocks/${l.page_id}`); partie = !!(o.in_trash || o.archived); } catch (e) { partie = (e as any).statut === 404; }
      if (!partie) continue;
      const { data: t } = await db.from("taches").select("titre, statut, espace_id").eq("id", l.cible_id).maybeSingle();
      if (t) {
        note(c, "Tâche supprimée dans Notion", nomEsp(c, t.espace_id), t.titre, "supprimée du studio aussi"); plus(c, "tâches supprimées");
        if (ecrire) await db.from("taches").delete().eq("id", l.cible_id);
      }
      if (ecrire) await db.from("notion_pages").delete().eq("page_id", l.page_id);
    }
  }
  // Ce qui était en file avant ce passage complet vient d'être vu
  if (ecrire && !c.arret) await db.from("notion_a_pousser").delete().lt("demande_le", debutPassage);
  return { changements: c.changements, compte: c.compte, bases: bases.length, inacheve: c.arret, refus: c.refus ?? null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erreur: "méthode" }, 405);
  const db = base();
  const { data: li } = await db.from("notion_liaison").select("*").maybeSingle();
  const requete = req.clone();
  const b = await req.json().catch(() => ({}));
  const debut = new Date();
  const synchro = async () => {
    try {
      const r = await passage(db, li!.cle, true);
      const resume = { ...r.compte, bases: r.bases, inacheve: r.inacheve, lignes: r.changements.slice(0, 200) };
      await db.from("notion_liaison").update({ derniere_synchro: new Date().toISOString(), derniere_erreur: r.refus ?? null, resume }).eq("id", true);
      const somme = (f: (k: string) => boolean) => Object.entries(r.compte).filter(([k]) => !/vérifier/.test(k) && f(k)).reduce((s, [, v]) => s + v, 0);
      const vers = somme((k) => k.startsWith("pages Notion")), depuis = somme((k) => !k.startsWith("pages Notion"));
      const morceaux = [depuis ? `${depuis} changement(s) repris de Notion` : "", vers ? `${vers} envoi(s) vers Notion` : ""].filter(Boolean);
      await noterPassage(db, "notion", debut, morceaux.length ? morceaux.join(", ") + (r.inacheve ? " (suite au prochain passage)" : "") : "Rien de nouveau dans Notion", r.compte);
      return r;
    } catch (e) {
      await db.from("notion_liaison").update({ derniere_erreur: (e as Error).message.slice(0, 300) }).eq("id", true);
      await noterPassage(db, "notion", debut, "Synchronisation Notion en échec", {}, (e as Error).message);
      throw e;
    }
  };
  // Webhook de Notion (onglet Webhooks de l'intégration) : vérification de l'abonnement, puis un passage à chaque changement
  const signature = req.headers.get("x-notion-signature");
  if (signature || (req.headers.get("user-agent") ?? "").startsWith("notion-api")) {
    const brut = await requete.text();
    let corps: any = {}; try { corps = JSON.parse(brut); } catch { /* corps vide */ }
    if (corps.verification_token && !signature) {
      // Premier message de Notion : le jeton est gardé une seule fois (puis recopié dans Notion pour activer l'abonnement)
      if (li && !li.webhook_jeton) await db.from("notion_liaison").update({ webhook_jeton: String(corps.verification_token).slice(0, 200) }).eq("id", true);
      return json({ ok: true });
    }
    if (!li?.webhook_jeton || !signature) return json({ erreur: "signature" }, 401);
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(li.webhook_jeton), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const attendu = "sha256=" + [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(brut)))].map((x) => x.toString(16).padStart(2, "0")).join("");
    let diff = attendu.length ^ signature.length; for (let i = 0; i < Math.min(attendu.length, signature.length); i++) diff |= attendu.charCodeAt(i) ^ signature.charCodeAt(i);
    if (diff) return json({ erreur: "signature" }, 401);
    if (!li.cle || !li.actif) return json({ ok: true, rien: true });
    // Passage en arrière-plan ; si un passage tourne déjà, il repassera à la fin (« relire »)
    const tache = (async () => {
      const libre = (await db.from("notion_liaison").select("verrou").maybeSingle()).data?.verrou;
      if (libre && new Date(libre) > new Date()) { await db.from("notion_liaison").update({ relire: true }).eq("id", true); return; }
      await synchro().catch(() => {});
    })();
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil?.(tache);
    return json({ ok: true });
  }
  if (parCron(req)) {
    if (!li?.cle || !li.actif) return json({ ok: true, rien: true });
    if (b.action === "file") {
      if (!li.vers_notion) return json({ ok: true, rien: true });
      try { return json({ ok: true, ...(await traiterFile(db, li.cle)) }); } catch (e) { return json({ erreur: (e as Error).message }, 502); }
    }
    try { const r = await synchro(); return json({ ok: true, compte: r.compte }); } catch (e) { return json({ erreur: (e as Error).message }, 502); }
  }
  const a = await appelant(db, req);
  if (!estLili(a)) return json({ erreur: "réservé à Lili, avec son code à 6 chiffres" }, 403);
  try {
    switch (b.action) {
      case "relier": {
        const cle = String(b.cle ?? "").trim();
        if (!/^(ntn_|secret_)[\w-]{20,200}$/.test(cle)) return json({ erreur: "clé Notion invalide (elle commence par « ntn_ »)" }, 400);
        const moi = await notion(cle, "/users/me");
        const espace = moi?.bot?.workspace_name ?? "Notion";
        await db.from("notion_liaison").upsert({ id: true, cle, espace_notion: espace, derniere_erreur: null, modifie_le: new Date().toISOString() }, { onConflict: "id" });
        const c: Ctx = { db, cle, ecrire: true, debut: Date.now(), lili: null, espaces: (await db.from("espaces").select("id, slug, nom, reseaux, statut")).data ?? [], comptes: [], changements: [], compte: {}, empreintesPretes: new Set(), arret: false };
        const bases = await relever(c);
        return json({ ok: true, espace, bases: bases.length });
      }
      case "apercu": {
        if (!li?.cle) return json({ erreur: "Notion pas encore relié" }, 400);
        const r = await passage(db, li.cle, false);
        return json({ ok: true, ...r });
      }
      case "synchro": {
        if (!li?.cle) return json({ erreur: "Notion pas encore relié" }, 400);
        const r = await synchro();
        return json({ ok: true, compte: r.compte, inacheve: r.inacheve, changements: r.changements.slice(0, 200) });
      }
      // Tableau Facturation de la Comptabilité (10/12/2026) : après un changement de Viré, Statut ou Payée le, seules les
      // factures sont relues et renvoyées, tout de suite (le passage des 15 minutes reste le filet)
      case "factures": {
        if (!li?.cle || !li.actif) return json({ ok: true, rien: true });
        if (!(await prendreVerrou(db, 20_000))) return json({ ok: true, occupe: true });
        try {
          const c: Ctx = { db, cle: li.cle, ecrire: true, debut: Date.now(), lili: null, espaces: (await db.from("espaces").select("id, slug, nom, reseaux, statut")).data ?? [],
            comptes: [], changements: [], compte: {}, empreintesPretes: new Set(), arret: false, versNotion: !!li.vers_notion, versDepuis: li.vers_notion_depuis ?? null };
          c.lili = (await db.from("personnes").select("id").eq("role", "proprietaire").order("cree_le").limit(1).maybeSingle()).data?.id ?? null;
          const { data: bs } = await db.from("notion_bases").select("*").eq("genre", "factures").eq("suivie", true);
          const { data: lp } = await db.from("notion_pages").select("page_id, base_id, cible, cible_id, edite_le, valeurs").eq("cible", "facture");
          const liens = new Map<string, any>((lp ?? []).map((l: any) => [l.page_id, l]));
          for (const base of bs ?? []) {
            const pages = (await tout(li.cle, `/data_sources/${base.id}/query`)).filter((p) => !p.in_trash && !p.archived);
            await synchroFactures(c, base, pages, liens);
          }
          if (c.refus) await db.from("notion_liaison").update({ derniere_erreur: c.refus }).eq("id", true);
          const total = Object.values(c.compte).reduce((x, y) => x + y, 0);
          if (total) await noterPassage(db, "notion", debut, `${total} changement(s) de factures`, c.compte, c.refus ?? null);
          return json({ ok: true, compte: c.compte, refus: c.refus ?? null });
        } finally { await rendreVerrou(db); }
      }
      case "delier":
        await db.from("notion_liaison").update({ cle: null, actif: false, derniere_erreur: null }).eq("id", true);
        return json({ ok: true });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    return json({ erreur: (e as Error).message }, 502);
  }
});

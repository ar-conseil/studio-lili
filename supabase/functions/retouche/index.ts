// deno-lint-ignore-file no-explicit-any
// Retouche d'une photo par ChatGPT (OpenAI, modèle GPT Image), 09/12/2026, demande d'Antonin : « pour les retouches
// photo, ChatGPT est bien meilleur que Claude ».
//  · Claude, dans l'atelier photo, ne touche pas aux pixels : il propose des réglages (lumière, couleur, cadrage, texte).
//    ChatGPT, lui, redessine l'image d'après la consigne de Lili (retirer un objet, changer le fond, redresser la
//    lumière d'un visage…). Les deux restent : l'outil « Agent » (Claude) et l'outil « ChatGPT » de l'atelier.
//  · Le navigateur envoie la photo réduite (1 536 px au plus, JPEG) et la consigne ; la fonction rend l'image retouchée
//    en JPEG (base64). Le navigateur la range dans la médiathèque (dossier « Laboratoire », Lili seule) : l'original
//    n'est jamais modifié, ni dans le stockage ni dans OpenAI.
//  · Clé OPENAI_API_KEY : secret Supabase seulement (posé par outils/deployer.sh depuis ~/.lili/openai.env), jamais
//    dans le dépôt ni dans le navigateur.
//  · Coût : chaque retouche est notée dans ia_depenses (agent « retouche ») et compte dans le plafond IA du mois de tout
//    le studio (_partage/ia.ts) ; en plus, un plafond propre reglages.agents.retouche.plafond (4 $ par défaut).
//    Coût réel calculé sur les jetons rendus par OpenAI (environ 0,05 à 0,08 $ la retouche en qualité « medium »).
//  · Données : OpenAI ne se sert pas des données de l'API pour entraîner ses modèles (par défaut) ; il garde les
//    demandes 30 jours au plus pour détecter les abus. Annoncé dans le registre des traitements.
//
//  POST (Lili avec code) :
//    { action: "retoucher", espace_id, image: "data:image/jpeg;base64,…", consigne, qualite?: "medium" | "high",
//      largeur, hauteur, exemples?: ["data:image/jpeg;base64,…"] (3 au plus : style à reprendre, jamais retouchés) }
//      -> { image: "data:image/jpeg;base64,…", cout, modele, mois: { depense, plafond } }
//    { action: "etat" } -> { pret: bool (clé posée), depense, plafond }
import { appelant, base, cors, estLili, json, noterPassage } from "../_partage/commun.ts";
import { budgetIa, BudgetAtteint, noterDepense, verifierBudget } from "../_partage/ia.ts";

const AGENT = "retouche";
const MODELE = Deno.env.get("MODELE_RETOUCHE") || "gpt-image-2.6-sunburst"; // « pour les retouches précises » selon OpenAI
const PLAFOND = 4; // dollars par mois pour les retouches ChatGPT, dans le plafond IA du studio
// Dollars par million de jetons (tarifs publics d'OpenAI, décembre 2026, GPT Image 2.6) : texte, image en entrée, image en sortie
const PRIX = { texte: 5, image: 8, sortie: 30 };
// Repli si OpenAI ne rend pas les jetons : prix moyens constatés par image (portrait ou carré)
const ESTIME: Record<string, number> = { low: 0.03, medium: 0.06, high: 0.09 };

// Le moins de consignes possible autour de celle de Lili, pour un rendu aussi proche que dans l'application ChatGPT
const CONSIGNES = `Retouche cette photo pour les réseaux sociaux d'une marque, selon la demande ci-dessous. Garde ce que la
demande ne touche pas (personnes, visages, mains, produits, textes et logos existants) fidèle à l'original, sans le déformer.

Consigne : `;

const debutMois = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString(); };
async function etat(db: any) {
  const [{ data: rg }, { data: ds }, ia] = await Promise.all([
    db.from("reglages").select("valeur").eq("cle", "agents").maybeSingle(),
    db.from("ia_depenses").select("cout").eq("agent", AGENT).gte("cree_le", debutMois()).limit(5000),
    budgetIa(db),
  ]);
  const p = +(rg?.valeur?.retouche?.plafond ?? PLAFOND);
  const depense = (ds ?? []).reduce((s: number, x: any) => s + (+x.cout || 0), 0);
  return { pret: !!Deno.env.get("OPENAI_API_KEY"), actif: rg?.valeur?.retouche?.actif !== false, depense: Math.round(depense * 100) / 100,
    plafond: Number.isFinite(p) && p >= 0 ? Math.min(p, 50) : PLAFOND, retouches: (ds ?? []).length, mois: ia };
}

// Format de sortie le plus proche de la photo (OpenAI ne rend que ces trois tailles)
function taille(l: number, h: number) {
  const r = l > 0 && h > 0 ? l / h : 1;
  return r >= 1.2 ? "1536x1024" : r <= 0.84 ? "1024x1536" : "1024x1024";
}

function cout(u: any, qualite: string) {
  const d = u?.input_tokens_details ?? {};
  const entree = +u?.input_tokens || 0, img = +d.image_tokens || 0, txt = +d.text_tokens || Math.max(0, entree - img), sortie = +u?.output_tokens || 0;
  if (!entree && !sortie) return ESTIME[qualite] ?? ESTIME.medium;
  return (txt * PRIX.texte + img * PRIX.image + sortie * PRIX.sortie) / 1e6;
}

async function retoucher(db: any, b: any) {
  const debut = new Date();
  const cle = Deno.env.get("OPENAI_API_KEY");
  if (!cle) return json({ erreur: "ChatGPT n'est pas encore relié au studio : la clé OpenAI n'est pas posée côté serveur." }, 503);
  const image = String(b.image ?? "");
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) return json({ erreur: "photo illisible" }, 400);
  if (image.length > 12_000_000) return json({ erreur: "photo trop lourde" }, 413);
  const consigne = String(b.consigne ?? "").trim().slice(0, 2000);
  if (!consigne) return json({ erreur: "Écrivez ce qu'il faut changer sur la photo." }, 400);
  const qualite = ["low", "medium", "high"].includes(b.qualite) ? b.qualite : "high";
  const exemples = (Array.isArray(b.exemples) ? b.exemples : []).map(String)
    .filter((x: string) => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x) && x.length < 4_000_000).slice(0, 3);

  // Plafonds : celui de tout le studio (avec la réserve des agents du quotidien), puis celui des retouches
  await verifierBudget(db, AGENT);
  const e = await etat(db);
  if (!e.actif) return json({ erreur: "La retouche par ChatGPT est éteinte dans Réglages › Agents." }, 403);
  if (e.depense >= e.plafond) throw new BudgetAtteint(e.depense, e.plafond, `Retouches ChatGPT : ${e.depense.toFixed(2)} $ dépensés sur ${e.plafond} $ ce mois-ci. Elles reprennent le 1er du mois, ou relevez leur plafond dans Réglages › Agents.`);

  const corps: any = {
    model: MODELE, images: [image].concat(exemples).map((u) => ({ image_url: u })),
    prompt: CONSIGNES + consigne + (exemples.length ? `\n\nLa première image est la photo à retoucher. Les ${exemples.length > 1 ? exemples.length + " suivantes sont des exemples" : "suivante est un exemple"} de style choisi${exemples.length > 1 ? "s" : ""} par la community manager : reprends-en l'ambiance, la lumière et les couleurs, sans en copier le contenu.` : ""),
    size: taille(+b.largeur, +b.hauteur), quality: qualite, output_format: "jpeg", output_compression: 92, n: 1,
    safety_identifier: "studio-lili",
  };
  // input_fidelity n'existe que sur gpt-image-1 : les modèles 2.x gardent seuls les détails (refusé sinon, 09/12/2026).
  if (/^gpt-image-1/.test(MODELE)) corps.input_fidelity = "high";
  // Un réglage facultatif refusé par le modèle (« does not support the 'x' parameter ») est retiré, puis on réessaie.
  const FACULTATIFS = ["input_fidelity", "output_compression", "safety_identifier", "output_format", "quality"];
  let r: Response, rep: any;
  for (let essai = 0; ; essai++) {
    r = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST", headers: { Authorization: "Bearer " + cle, "Content-Type": "application/json" }, body: JSON.stringify(corps),
      signal: AbortSignal.timeout(140_000),
    });
    rep = await r.json().catch(() => ({}));
    const p = String(rep?.error?.message ?? "").match(/support(?:ed)?[^']*'([a-z_]+)'|unknown parameter[^']*'([a-z_]+)'/i);
    const nom = p && (p[1] || p[2]);
    if (r.ok || r.status !== 400 || essai >= 3 || !nom || !FACULTATIFS.includes(nom) || !(nom in corps)) break;
    delete corps[nom];
  }
  if (!r.ok) {
    const m = String(rep?.error?.message ?? r.statusText).slice(0, 300);
    await noterPassage(db, AGENT, debut, "Retouche refusée par OpenAI", { modele: MODELE }, m);
    const refus = rep?.error?.code === "moderation_blocked" || /safety|moderation/i.test(m);
    return json({ erreur: refus ? "OpenAI a refusé cette retouche (règles de contenu). Reformulez la consigne." : r.status === 401 ? "La clé OpenAI est refusée : vérifiez-la." : r.status === 429 ? "OpenAI : limite atteinte ou crédit épuisé sur le compte OpenAI." : "OpenAI : " + m }, 502);
  }
  const b64 = rep?.data?.[0]?.b64_json;
  if (!b64) return json({ erreur: "OpenAI n'a pas rendu d'image. Réessayez." }, 502);
  const vrai = String(rep.model || MODELE), u = rep.usage ?? {}, c = cout(u, qualite);
  await noterDepense(db, AGENT, vrai, { input_tokens: +u.input_tokens || 0, output_tokens: +u.output_tokens || 0 }, c);
  await noterPassage(db, AGENT, debut, "Photo retouchée par ChatGPT", { modele: vrai, qualite, cout: Math.round(c * 1e4) / 1e4 });
  return json({ image: "data:image/jpeg;base64," + b64, cout: Math.round(c * 1000) / 1000, modele: vrai, mois: await budgetIa(db) });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = base(), b = await req.json().catch(() => ({}));
  try {
    const a = await appelant(db, req);
    if (!estLili(a)) return json({ erreur: "réservé à Lili, avec son code à 6 chiffres" }, 403);
    if (b.action === "etat") return json(await etat(db));
    if (b.action === "retoucher") return await retoucher(db, b);
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    if (e instanceof BudgetAtteint) return json({ erreur: e.message }, 402);
    console.error("retouche", (e as Error).message);
    return json({ erreur: (e as Error).message.slice(0, 300) }, 500);
  }
});

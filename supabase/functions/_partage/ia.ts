// deno-lint-ignore-file no-explicit-any
// Appels à Claude (Anthropic) de tous les agents du studio, au même endroit (audit du 07/12/2026) :
//  · le modèle de chaque agent : le moins cher qui suffit (Haiku pour trier et résumer, Sonnet pour écrire et
//    chercher). Un secret Supabase MODELE_<AGENT> (ex. MODELE_LEGENDES=claude-opus-5-5) le change sans toucher au code ;
//  · chaque appel est noté dans la table ia_depenses (jetons, recherches web, coût estimé en dollars) ;
//  · un plafond du mois pour tout le studio (reglages.agents.ia.plafond, 20 $ par défaut : choix d'Antonin
//    du 09/12/2026, après un essai à 14 $) : au-delà, les agents s'arrêtent jusqu'au 1er du mois suivant (erreur BudgetAtteint), Lili le voit
//    dans la page Agents ;
//  · une réserve pour le quotidien : les agents « confort » (légendes, calendrier, veille, rapport, Laboratoire,
//    semaines) s'arrêtent à 80 % du plafond, et ceux de la nuit ne peuvent pas dépenser plus vite que le mois
//    n'avance (part du mois écoulée + 1 $). Le tri des mails, le résumé du matin, les réponses et l'assistant gardent
//    ainsi de quoi tourner jusqu'au dernier jour ;
//  · le traitement différé (07/12/2026) : les agents de la nuit lancés par leur tâche planifiée (légendes, calendrier,
//    veille) passent par les lots d'Anthropic (Message Batches), 50 % moins cher. `differer` envoie, la table
//    ia_differes garde le contexte, `releverDifferes` rapporte les réponses arrivées (en général en moins d'une heure)
//    et chaque agent finit son travail dans son action « suite » (tâche planifiée toutes les 15 minutes).
import Anthropic from "npm:@anthropic-ai/sdk@1.4.0";

export const OPUS = "claude-opus-5-5", SONNET = "claude-sonnet-5-5", HAIKU = "claude-haiku-5-5";
const MODELES: Record<string, string> = {
  "tri-mails": HAIKU,        // ranger un mail : une étiquette parmi six
  "brief-du-jour": HAIKU,    // résumé du matin en 3 à 5 phrases
  "reponses": HAIKU,         // brouillon de réponse, toujours relu par Lili
  "whatsapp": HAIKU,         // réponse WhatsApp proposée sur le clic de Lili, toujours relue (10/12/2026)
  "legendes": HAIKU,         // légendes et contenus proposés la nuit, relus par Lili
  // Passés de Sonnet à Haiku le 07/12/2026 (20 fois moins cher ; MODELE_<AGENT>=claude-sonnet-5-5 pour revenir) :
  "calendrier": HAIKU,       // plan de 3 semaines de publications, relu par Lili (Garder / Écarter)
  "statistiques": HAIKU,     // mot du rapport du mois, relu par Lili avant l'envoi
  "veille": HAIKU,           // recherche web et tri des liens, relus par Lili
  "semaine": SONNET,         // semaine programmée par thème
  "video": SONNET,           // storyboard des Reels IA
  "attendu": HAIKU,          // consignes « Attendu » de la cliente -> liste d'étiquettes, relue et cochée par Lili (10/12/2026)
  "demarchage": HAIKU,       // message de démarchage préparé pour un prospect, relu et envoyé par Lili (10/12/2026)
  "diagnostic": SONNET,      // diagnostic offert d'un prospect (avant rendez-vous), relu par Lili (10/12/2026)
  "reformuler": HAIKU,       // consigne d'une campagne reformulée avant les semaines programmées (bouton de Lili)
  "prompt-pro": SONNET,      // « Transformer mon prompt » du Laboratoire (Reel IA, retouche photo) : environ 1 centime
  "assistant": SONNET,       // assistant de la recherche (touche /)
  "laboratoire": OPUS,       // montage, séries de stories, retouche : ce que Lili compare à Claude (07/12/2026 : Sonnet ne suffisait pas)
};
// Dollars par million de jetons (tarifs publics d'Anthropic, novembre 2026) ; recherche web : 10 $ les 1 000
const PRIX: Record<string, { e: number; s: number; l: number }> = {
  [OPUS]: { e: 4, s: 20, l: 0.2 }, [SONNET]: { e: 2, s: 10, l: 0.1 }, [HAIKU]: { e: 0.1, s: 0.5, l: 0.01 },
  "claude-opus-5": { e: 5, s: 25, l: 0.5 }, "claude-sonnet-5": { e: 2, s: 10, l: 0.2 }, "claude-opus-4-8": { e: 5, s: 25, l: 0.5 },
};
export const PLAFOND_MOIS = 20;
// Agents du quotidien : jusqu'au plafond. Les autres : jusqu'à RESERVE du plafond.
const PRIORITAIRES = new Set(["tri-mails", "brief-du-jour", "reponses", "assistant", "whatsapp"]);
// Agents de la nuit : en plus, au rythme du mois
const NUIT = new Set(["legendes", "calendrier", "veille", "statistiques"]);
const RESERVE = 0.8;

export class BudgetAtteint extends Error {
  constructor(public depense: number, public plafond: number, raison = "") { super(raison || `Le budget IA du mois est atteint (${depense.toFixed(2)} $ sur ${plafond} $) : les agents reprennent le 1er du mois, ou relevez le plafond dans la page Agents.`); }
}

export function modele(agent: string) {
  return Deno.env.get("MODELE_" + agent.toUpperCase().replace(/-/g, "_")) || MODELES[agent] || HAIKU;
}

export function coutDe(m: string, u: any, differe = false) {
  const p = PRIX[m] ?? PRIX[OPUS];
  const jetons = (differe ? 0.5 : 1) * ((+u?.input_tokens || 0) * p.e + (+u?.cache_creation_input_tokens || 0) * p.e * 1.25 + (+u?.cache_read_input_tokens || 0) * p.l + (+u?.output_tokens || 0) * p.s);
  return jetons / 1e6 + (+u?.server_tool_use?.web_search_requests || 0) * 0.01;
}

const debutMois = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString(); };
export async function budgetIa(db: any) {
  const [{ data: rg }, { data: ds }] = await Promise.all([
    db.from("reglages").select("valeur").eq("cle", "agents").maybeSingle(),
    db.from("ia_depenses").select("cout").gte("cree_le", debutMois()).limit(20000),
  ]);
  const p = +(rg?.valeur?.ia?.plafond ?? PLAFOND_MOIS);
  const depense = (ds ?? []).reduce((s: number, x: any) => s + (+x.cout || 0), 0);
  return { depense: Math.round(depense * 100) / 100, plafond: Number.isFinite(p) && p >= 0 ? Math.min(p, 200) : PLAFOND_MOIS, appels: (ds ?? []).length };
}

// Ce qu'un agent peut dépenser au plus ce mois-ci (tout compris, dépenses des autres agents incluses)
export function limiteAgent(agent: string, plafond: number, maintenant = new Date()) {
  if (PRIORITAIRES.has(agent)) return plafond;
  const reserve = plafond * RESERVE;
  if (!NUIT.has(agent)) return reserve;
  const jours = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth() + 1, 0)).getUTCDate();
  return Math.min(reserve, reserve * (maintenant.getUTCDate() / jours) + 1);
}

// Refuse l'appel si le plafond du mois (ou la part de cet agent) est atteint
export async function verifierBudget(db: any, agent: string) {
  const b = await budgetIa(db);
  if (b.depense >= b.plafond) throw new BudgetAtteint(b.depense, b.plafond);
  const lim = limiteAgent(agent, b.plafond);
  if (b.depense >= lim) throw new BudgetAtteint(b.depense, b.plafond,
    `Budget IA : ${b.depense.toFixed(2)} $ dépensés sur ${b.plafond} $ ce mois-ci. Pour garder de quoi trier les mails, préparer le résumé du matin et les réponses jusqu'à la fin du mois, cet agent attend ${NUIT.has(agent) ? "les jours suivants" : "le 1er du mois"} (ou relevez le plafond dans la page Agents).`);
}

// Un appel à Claude pour un agent : vérifie le plafond, choisit le modèle, note la dépense. `flux` = en streaming
// (obligatoire pour une longue réponse). Les paramètres sont ceux de messages.create, sans `model`.
export async function claude(db: any, agent: string, params: any, o: { flux?: boolean; sansPlafond?: boolean } = {}): Promise<any> {
  if (!o.sansPlafond) await verifierBudget(db, agent);
  const m = modele(agent);
  const p: any = { ...params, model: m };
  // Haiku n'a pas de modèle de repli côté serveur : on retire le repli et son en-tête
  if (m === HAIKU || m.startsWith("claude-haiku")) { delete p.fallbacks; delete p.betas; }
  const client = new Anthropic();
  const api: any = p.betas ? client.beta.messages : client.messages;
  const r = o.flux ? await api.stream(p).finalMessage() : await api.create(p);
  const vrai = r.model || m, u = r.usage ?? {};
  const cout = coutDe(vrai, u);
  await noterDepense(db, agent, vrai, u, cout);
  r._cout = cout;
  return r;
}

export async function noterDepense(db: any, agent: string, vrai: string, u: any, cout: number, differe = false) {
  try {
    await db.from("ia_depenses").insert({ agent, modele: vrai, differe, entree: +u.input_tokens || 0, sortie: +u.output_tokens || 0,
      cache_ecriture: +u.cache_creation_input_tokens || 0, cache_lecture: +u.cache_read_input_tokens || 0,
      recherches: +u.server_tool_use?.web_search_requests || 0, cout: Math.round(cout * 1e5) / 1e5 });
  } catch (e) { console.error("ia_depenses", (e as Error).message); }
}

// ---------- Traitement différé (Message Batches) ----------
// Envoie une ou plusieurs demandes d'un agent en un lot. `contexte` = ce dont l'agent aura besoin à l'arrivée de la
// réponse (identifiants, petites données ; jamais d'image). Le lot n'accepte ni streaming ni repli de modèle.
export async function differer(db: any, agent: string, demandes: { params: any; contexte: any }[]) {
  if (!demandes.length) return 0;
  await verifierBudget(db, agent);
  const m = modele(agent);
  const requests = demandes.map((d) => {
    const p: any = { ...d.params, model: m };
    delete p.fallbacks; delete p.betas; delete p.stream;
    return { custom_id: crypto.randomUUID(), params: p };
  });
  const lot = await new Anthropic().messages.batches.create({ requests } as any);
  const { error } = await db.from("ia_differes").insert(requests.map((r, i) => ({ id: r.custom_id, agent, lot: lot.id, contexte: demandes[i].contexte ?? {} })));
  if (error) throw new Error("ia_differes : " + error.message);
  return requests.length;
}

// Relève les lots terminés des agents donnés : chaque réponse arrivée est notée (dépense à moitié prix) et rangée
// dans ia_differes (statut « fini »). Renvoie les lignes « fini » à traiter par l'agent (au plus 40).
export async function releverDifferes(db: any, agents: string[]): Promise<any[]> {
  const { data: enCours } = await db.from("ia_differes").select("lot, cree_le").in("agent", agents).eq("statut", "envoye").order("cree_le").limit(500);
  const lots = [...new Map((enCours ?? []).map((x: any) => [x.lot, x.cree_le])).entries()].slice(0, 10);
  if (lots.length) {
    const client = new Anthropic();
    for (const [lot, cree] of lots) {
      try {
        const b: any = await client.messages.batches.retrieve(lot as string);
        if (b.processing_status !== "ended") {
          // Au-delà de 25 h, Anthropic l'a abandonné : on l'arrête et on le marque en erreur
          if (Date.now() - Date.parse(cree as string) > 25 * 3600000) {
            try { await client.messages.batches.cancel(lot as string); } catch { /* déjà fini */ }
            await db.from("ia_differes").update({ statut: "erreur", erreur: "lot trop long (plus de 25 h)", fini_le: new Date().toISOString() }).eq("lot", lot).eq("statut", "envoye");
          }
          continue;
        }
        const { data: lignes } = await db.from("ia_differes").select("id, agent").eq("lot", lot);
        const agentDe = new Map((lignes ?? []).map((l: any) => [l.id, l.agent]));
        for await (const x of await client.messages.batches.results(lot as string) as any) {
          const res = x.result;
          if (res?.type === "succeeded") {
            const msg = res.message, vrai = msg.model || "";
            await noterDepense(db, (agentDe.get(x.custom_id) as string) ?? agents[0], vrai, msg.usage ?? {}, coutDe(vrai, msg.usage ?? {}, true), true);
            await db.from("ia_differes").update({ statut: "fini", fini_le: new Date().toISOString(),
              resultat: { content: msg.content, stop_reason: msg.stop_reason, model: vrai } }).eq("id", x.custom_id).eq("statut", "envoye");
          } else {
            await db.from("ia_differes").update({ statut: "erreur", fini_le: new Date().toISOString(),
              erreur: (res?.type ?? "inconnu") + (res?.error?.error?.message ? " : " + String(res.error.error.message).slice(0, 200) : "") }).eq("id", x.custom_id).eq("statut", "envoye");
          }
        }
        // Une demande absente des résultats ne reviendra plus
        await db.from("ia_differes").update({ statut: "erreur", erreur: "absente du lot", fini_le: new Date().toISOString() }).eq("lot", lot).eq("statut", "envoye");
      } catch (e) { console.error("lot " + lot, (e as Error).message); }
    }
  }
  // Ménage : les lignes de plus de 30 jours
  await db.from("ia_differes").delete().lt("cree_le", new Date(Date.now() - 30 * 86400000).toISOString());
  const { data: finis } = await db.from("ia_differes").select("id, agent, contexte, resultat").in("agent", agents).eq("statut", "fini").order("cree_le").limit(40);
  return finis ?? [];
}

// Marque une réponse différée comme traitée (la réponse est effacée : elle n'est plus utile)
export async function differeTraite(db: any, id: string, erreur: string | null = null) {
  await db.from("ia_differes").update({ statut: erreur ? "erreur" : "traite", erreur, resultat: null }).eq("id", id);
}

// Appels à Claude (Anthropic) de tous les agents du studio, au même endroit (audit du 07/12/2026) :
//  · le modèle de chaque agent : le moins cher qui suffit (Haiku pour trier et résumer, Sonnet pour écrire et
//    chercher). Un secret Supabase MODELE_<AGENT> (ex. MODELE_LEGENDES=claude-opus-5-5) le change sans toucher au code ;
//  · chaque appel est noté dans la table ia_depenses (jetons, recherches web, coût estimé en dollars) ;
//  · un plafond du mois pour tout le studio (reglages.agents.ia.plafond, 15 $ par défaut) : au-delà, les agents
//    s'arrêtent jusqu'au 1er du mois suivant (erreur BudgetAtteint), Lili le voit dans la page Agents.
import Anthropic from "npm:@anthropic-ai/sdk@1.4.0";

export const OPUS = "claude-opus-5-5", SONNET = "claude-sonnet-5-5", HAIKU = "claude-haiku-5-5";
const MODELES: Record<string, string> = {
  "tri-mails": HAIKU,        // ranger un mail : une étiquette parmi six
  "brief-du-jour": HAIKU,    // résumé du matin en 3 à 5 phrases
  "reponses": HAIKU,         // brouillon de réponse, toujours relu par Lili
  "legendes": HAIKU,         // légendes et contenus proposés la nuit, relus par Lili
  "calendrier": SONNET,      // plan de 3 semaines de publications
  "statistiques": SONNET,    // mot du rapport du mois envoyé aux clientes (une fois par mois)
  "veille": SONNET,          // recherche web et tri des liens
  "semaine": SONNET,         // semaine programmée par thème
  "assistant": SONNET,       // assistant de la recherche (touche /)
  "laboratoire": SONNET,     // montage des réels et retouche des photos
};
// Dollars par million de jetons (tarifs publics d'Anthropic, novembre 2026) ; recherche web : 10 $ les 1 000
const PRIX: Record<string, { e: number; s: number; l: number }> = {
  [OPUS]: { e: 4, s: 20, l: 0.2 }, [SONNET]: { e: 2, s: 10, l: 0.1 }, [HAIKU]: { e: 0.1, s: 0.5, l: 0.01 },
  "claude-opus-5": { e: 5, s: 25, l: 0.5 }, "claude-sonnet-5": { e: 2, s: 10, l: 0.2 }, "claude-opus-4-8": { e: 5, s: 25, l: 0.5 },
};
export const PLAFOND_MOIS = 15;

export class BudgetAtteint extends Error {
  constructor(public depense: number, public plafond: number) { super(`Le budget IA du mois est atteint (${depense.toFixed(2)} $ sur ${plafond} $) : les agents reprennent le 1er du mois, ou relevez le plafond dans la page Agents.`); }
}

export function modele(agent: string) {
  return Deno.env.get("MODELE_" + agent.toUpperCase().replace(/-/g, "_")) || MODELES[agent] || HAIKU;
}

export function coutDe(m: string, u: any) {
  const p = PRIX[m] ?? PRIX[OPUS];
  const jetons = (+u?.input_tokens || 0) * p.e + (+u?.cache_creation_input_tokens || 0) * p.e * 1.25 + (+u?.cache_read_input_tokens || 0) * p.l + (+u?.output_tokens || 0) * p.s;
  return jetons / 1e6 + (+u?.server_tool_use?.web_search_requests || 0) * 0.01;
}

const debutMois = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString(); };
// deno-lint-ignore no-explicit-any
export async function budgetIa(db: any) {
  const [{ data: rg }, { data: ds }] = await Promise.all([
    db.from("reglages").select("valeur").eq("cle", "agents").maybeSingle(),
    db.from("ia_depenses").select("cout").gte("cree_le", debutMois()).limit(20000),
  ]);
  const p = +(rg?.valeur?.ia?.plafond ?? PLAFOND_MOIS);
  const depense = (ds ?? []).reduce((s: number, x: any) => s + (+x.cout || 0), 0);
  return { depense: Math.round(depense * 100) / 100, plafond: Number.isFinite(p) && p >= 0 ? Math.min(p, 200) : PLAFOND_MOIS, appels: (ds ?? []).length };
}

// Un appel à Claude pour un agent : vérifie le plafond, choisit le modèle, note la dépense. `flux` = en streaming
// (obligatoire pour une longue réponse). Les paramètres sont ceux de messages.create, sans `model`.
// deno-lint-ignore no-explicit-any
export async function claude(db: any, agent: string, params: any, o: { flux?: boolean; sansPlafond?: boolean } = {}): Promise<any> {
  if (!o.sansPlafond) {
    const b = await budgetIa(db);
    if (b.depense >= b.plafond) throw new BudgetAtteint(b.depense, b.plafond);
  }
  const m = modele(agent);
  const p: any = { ...params, model: m };
  // Haiku n'a pas de modèle de repli côté serveur : on retire le repli et son en-tête
  if (m === HAIKU || m.startsWith("claude-haiku")) { delete p.fallbacks; delete p.betas; }
  const client = new Anthropic();
  const api: any = p.betas ? client.beta.messages : client.messages;
  const r = o.flux ? await api.stream(p).finalMessage() : await api.create(p);
  const vrai = r.model || m, u = r.usage ?? {};
  const cout = coutDe(vrai, u);
  try {
    await db.from("ia_depenses").insert({ agent, modele: vrai, entree: +u.input_tokens || 0, sortie: +u.output_tokens || 0,
      cache_ecriture: +u.cache_creation_input_tokens || 0, cache_lecture: +u.cache_read_input_tokens || 0,
      recherches: +u.server_tool_use?.web_search_requests || 0, cout: Math.round(cout * 1e5) / 1e5 });
  } catch (e) { console.error("ia_depenses", (e as Error).message); }
  r._cout = cout;
  return r;
}

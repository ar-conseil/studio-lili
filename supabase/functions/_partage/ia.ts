// Appels à Claude (Anthropic) de tous les agents du studio, au même endroit (audit du 07/12/2026) :
//  · le modèle de chaque agent : le moins cher qui suffit (Haiku pour trier et résumer, Sonnet pour écrire et
//    chercher). Un secret Supabase MODELE_<AGENT> (ex. MODELE_LEGENDES=claude-opus-5-5) le change sans toucher au code ;
//  · chaque appel est noté dans la table ia_depenses (jetons, recherches web, coût estimé en dollars) ;
//  · un plafond du mois pour tout le studio (reglages.agents.ia.plafond, 14 $ par défaut : objectif « moins de 15 $ par
//    mois » d'Antonin, 07/12/2026, avec 1 $ de marge sous la limite de l'espace Anthropic) : au-delà, les agents s'arrêtent jusqu'au 1er du mois suivant (erreur BudgetAtteint), Lili le voit
//    dans la page Agents ;
//  · une réserve pour le quotidien : les agents « confort » (légendes, calendrier, veille, rapport, Laboratoire,
//    semaines) s'arrêtent à 80 % du plafond, et ceux de la nuit ne peuvent pas dépenser plus vite que le mois
//    n'avance (part du mois écoulée + 1 $). Le tri des mails, le résumé du matin, les réponses et l'assistant gardent
//    ainsi de quoi tourner jusqu'au dernier jour.
import Anthropic from "npm:@anthropic-ai/sdk@1.4.0";

export const OPUS = "claude-opus-5-5", SONNET = "claude-sonnet-5-5", HAIKU = "claude-haiku-5-5";
const MODELES: Record<string, string> = {
  "tri-mails": HAIKU,        // ranger un mail : une étiquette parmi six
  "brief-du-jour": HAIKU,    // résumé du matin en 3 à 5 phrases
  "reponses": HAIKU,         // brouillon de réponse, toujours relu par Lili
  "legendes": HAIKU,         // légendes et contenus proposés la nuit, relus par Lili
  // Passés de Sonnet à Haiku le 07/12/2026 (20 fois moins cher ; MODELE_<AGENT>=claude-sonnet-5-5 pour revenir) :
  "calendrier": HAIKU,       // plan de 3 semaines de publications, relu par Lili (Garder / Écarter)
  "statistiques": HAIKU,     // mot du rapport du mois, relu par Lili avant l'envoi
  "veille": HAIKU,           // recherche web et tri des liens, relus par Lili
  "semaine": SONNET,         // semaine programmée par thème
  "reformuler": HAIKU,       // consigne d'une campagne reformulée avant les semaines programmées (bouton de Lili)
  "assistant": SONNET,       // assistant de la recherche (touche /)
  "laboratoire": SONNET,     // montage des réels et retouche des photos
};
// Dollars par million de jetons (tarifs publics d'Anthropic, novembre 2026) ; recherche web : 10 $ les 1 000
const PRIX: Record<string, { e: number; s: number; l: number }> = {
  [OPUS]: { e: 4, s: 20, l: 0.2 }, [SONNET]: { e: 2, s: 10, l: 0.1 }, [HAIKU]: { e: 0.1, s: 0.5, l: 0.01 },
  "claude-opus-5": { e: 5, s: 25, l: 0.5 }, "claude-sonnet-5": { e: 2, s: 10, l: 0.2 }, "claude-opus-4-8": { e: 5, s: 25, l: 0.5 },
};
export const PLAFOND_MOIS = 14;
// Agents du quotidien : jusqu'au plafond. Les autres : jusqu'à RESERVE du plafond.
const PRIORITAIRES = new Set(["tri-mails", "brief-du-jour", "reponses", "assistant"]);
// Agents de la nuit : en plus, au rythme du mois
const NUIT = new Set(["legendes", "calendrier", "veille", "statistiques"]);
const RESERVE = 0.8;

export class BudgetAtteint extends Error {
  constructor(public depense: number, public plafond: number, raison = "") { super(raison || `Le budget IA du mois est atteint (${depense.toFixed(2)} $ sur ${plafond} $) : les agents reprennent le 1er du mois, ou relevez le plafond dans la page Agents.`); }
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

// Ce qu'un agent peut dépenser au plus ce mois-ci (tout compris, dépenses des autres agents incluses)
export function limiteAgent(agent: string, plafond: number, maintenant = new Date()) {
  if (PRIORITAIRES.has(agent)) return plafond;
  const reserve = plafond * RESERVE;
  if (!NUIT.has(agent)) return reserve;
  const jours = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth() + 1, 0)).getUTCDate();
  return Math.min(reserve, reserve * (maintenant.getUTCDate() / jours) + 1);
}

// Un appel à Claude pour un agent : vérifie le plafond, choisit le modèle, note la dépense. `flux` = en streaming
// (obligatoire pour une longue réponse). Les paramètres sont ceux de messages.create, sans `model`.
// deno-lint-ignore no-explicit-any
export async function claude(db: any, agent: string, params: any, o: { flux?: boolean; sansPlafond?: boolean } = {}): Promise<any> {
  if (!o.sansPlafond) {
    const b = await budgetIa(db);
    if (b.depense >= b.plafond) throw new BudgetAtteint(b.depense, b.plafond);
    const lim = limiteAgent(agent, b.plafond);
    if (b.depense >= lim) throw new BudgetAtteint(b.depense, b.plafond,
      `Budget IA : ${b.depense.toFixed(2)} $ dépensés sur ${b.plafond} $ ce mois-ci. Pour garder de quoi trier les mails, préparer le résumé du matin et les réponses jusqu'à la fin du mois, cet agent attend ${NUIT.has(agent) ? "les jours suivants" : "le 1er du mois"} (ou relevez le plafond dans la page Agents).`);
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

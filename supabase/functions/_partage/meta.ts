// Adresse de l'API de Meta selon le jeton (10/12/2026, Instagram sans Page Facebook).
// Les comptes reliés par Facebook passent par graph.facebook.com avec le jeton de leur Page (« EAA… »). Les comptes
// reliés par la connexion Instagram passent par graph.instagram.com avec un jeton d'utilisateur Instagram (« IG… ») :
// mêmes chemins et mêmes champs pour la publication, les statistiques et les commentaires.
export const VERSION_GRAPH = Deno.env.get("META_GRAPH_VERSION") ?? "v27.0";
export const estJetonInstagram = (jeton?: string | null) => /^IG/.test(String(jeton ?? ""));
export const hoteGraph = (jeton?: string | null) =>
  estJetonInstagram(jeton) ? `https://graph.instagram.com/${VERSION_GRAPH}` : `https://graph.facebook.com/${VERSION_GRAPH}`;

// Lecture d'une page publique donnée par Lili (site de la cliente, page d'une actualité) : partagé par les fonctions
// « semaine » et « laboratoire ».
// Texte d'une page publique du site de la cliente (adresse donnée par Lili) : https seulement, pas d'adresse locale,
// 6 s, 800 Ko, balises retirées, 9 000 signes gardés. Le texte est une donnée pour l'agent, jamais une instruction.
export async function texteSite(adresse: unknown): Promise<string | null> {
  if (typeof adresse !== "string" || !adresse.trim()) return null;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(adresse.trim()) ? adresse.trim() : "https://" + adresse.trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  u.protocol = "https:";
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || /(^|\.)(localhost|local|internal|supabase\.co)$/.test(h)) return null;
  try {
    const r = await fetch(u.toString(), { redirect: "follow", signal: AbortSignal.timeout(6000), headers: { "User-Agent": "Mozilla/5.0 (studio; lecture du site de la cliente)", "Accept": "text/html" } });
    if (!r.ok || !/text\/html/i.test(r.headers.get("content-type") ?? "")) return null;
    const html = (await r.text()).slice(0, 800_000);
    const t = html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|h\d|li|div|section)>/gi, "\n")
      .replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&rsquo;|&#8217;/g, "’").replace(/&eacute;/g, "é").replace(/&egrave;/g, "è").replace(/&agrave;/g, "à")
      .replace(/&[a-z#0-9]+;/gi, " ").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
    return t ? t.slice(0, 9000) : null;
  } catch { return null; }
}

// Aperçu d'un lien pour les Actualités (04/12/2026, plan des besoins de Lili, point 6) : titre, site et résumé de la
// page, lus dans ses balises (og:title, og:site_name, og:description, <title>). Lili seule, avec son code.
//  POST { lien } -> { titre, site, resume }
// Prudence : seulement http(s) vers une adresse publique (ni localhost, ni adresse IP privée), 3 redirections au
// plus (chacune revérifiée), 6 secondes, 600 Ko lus au plus. Aucune image n'est rapportée (le studio n'affiche rien
// qui vienne d'un autre site que le sien et Supabase).
// deno-lint-ignore-file no-explicit-any
import { appelant, base, cors, estLili, json } from "../_partage/commun.ts";

function adressePublique(u: URL) {
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return false;
  if (u.port && !["80", "443"].includes(u.port)) return false;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h.includes(".") || /(^|\.)(localhost|local|internal|lan|home|corp)$/.test(h)) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return false;
  }
  if (h.includes(":")) return false;                                   // pas d'IPv6 littérale
  return true;
}

const entites: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const propre = (s: string | null | undefined, max: number) => s ? s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : entites[e.toLowerCase()] ?? m)
  .replace(/\s+/g, " ").trim().slice(0, max) || null : null;

function balise(html: string, nom: string) {
  for (const re of [new RegExp(`<meta[^>]+(?:property|name)=["']${nom}["'][^>]*content=["']([^"']*)["']`, "i"), new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${nom}["']`, "i")]) {
    const m = html.match(re); if (m) return m[1];
  }
  return null;
}

async function lire(lien: string) {
  let u = new URL(lien);
  for (let i = 0; i < 4; i++) {
    if (!adressePublique(u)) throw new Error("adresse refusée");
    const r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(6000), headers: { "User-Agent": "Mozilla/5.0 (compatible; StudioLili/1.0; apercu de lien)", "Accept": "text/html,application/xhtml+xml", "Accept-Language": "fr,en;q=0.8" } });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { await r.body?.cancel(); u = new URL(r.headers.get("location")!, u); continue; }
    if (!r.ok || !/html/i.test(r.headers.get("content-type") ?? "")) { await r.body?.cancel(); return { titre: null, site: u.hostname.replace(/^www\./, ""), resume: null }; }
    const lecteur = r.body!.getReader(), morceaux: Uint8Array[] = []; let n = 0;
    while (n < 600_000) { const { done, value } = await lecteur.read(); if (done) break; morceaux.push(value); n += value.length; }
    await lecteur.cancel().catch(() => {});
    const tout = new Uint8Array(n); let o = 0; for (const m of morceaux) { tout.set(m.subarray(0, Math.min(m.length, n - o)), o); o += m.length; if (o >= n) break; }
    const html = new TextDecoder().decode(tout);
    const titre = propre(balise(html, "og:title") ?? balise(html, "twitter:title") ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1], 200);
    return { titre, site: propre(balise(html, "og:site_name"), 80) ?? u.hostname.replace(/^www\./, ""), resume: propre(balise(html, "og:description") ?? balise(html, "description"), 300) };
  }
  throw new Error("trop de redirections");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = base(), b = await req.json().catch(() => ({}));
  try {
    if (!estLili(await appelant(db, req))) return json({ erreur: "réservé à Lili, avec son code à 6 chiffres" }, 403);
    const lien = String(b.lien ?? "").trim();
    if (!/^https?:\/\//i.test(lien) || lien.length > 2000) return json({ erreur: "lien invalide" }, 400);
    return json(await lire(lien));
  } catch (e) {
    return json({ titre: null, site: null, resume: null, erreur: (e as Error).message.slice(0, 120) });
  }
});

#!/usr/bin/env node
// Empreinte SHA-256 de chaque fichier de la médiathèque (09/12/2026, « je ne veux pas de doublon de photo ») : la
// synchronisation Notion compare chaque photo ou vidéo de Notion à ces empreintes avant d'ajouter quoi que ce soit.
// La fonction « notion » calcule aussi celles qui manquent, mais par petits lots : ce script fait tout d'un coup.
//   node outils/empreintes-medias.mjs            compte ce qui manque, n'écrit rien
//   node outils/empreintes-medias.mjs --ecrire   calcule et enregistre (relançable : ne refait que ce qui manque)
//   ... --doublons                               liste les doublons déjà présents (même contenu, même cliente), sans rien changer
// Lit ~/.lili/supabase.env ; la clé service_role est demandée à l'API d'administration et reste en mémoire.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ECRIRE = process.argv.includes("--ecrire"), DOUBLONS = process.argv.includes("--doublons");
const TROP_GROS = 60 * 1024 * 1024;   // même seuil que la fonction : au-delà, « taille:<octets> »
const env = Object.fromEntries(readFileSync(join(homedir(), ".lili", "supabase.env"), "utf8").split("\n").filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const cles = await (await fetch(`https://api.supabase.com/v1/projects/${env.SUPABASE_PROJECT_REF}/api-keys`, { headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}` } })).json();
const db = createClient(`https://${env.SUPABASE_PROJECT_REF}.supabase.co`, cles.find((k) => k.name === "service_role").api_key, { auth: { persistSession: false } });

async function tous(colonnes, filtre) {
  const res = [];
  for (let de = 0; ; de += 1000) {
    let q = db.from("medias").select(colonnes).order("id").range(de, de + 999);
    if (filtre) q = filtre(q);
    const { data, error } = await q; if (error) throw error;
    res.push(...data); if (data.length < 1000) break;
  }
  return res;
}

if (DOUBLONS) {
  const m = await tous("id, espace_id, empreinte, nom_fichier, corbeille_le", (q) => q.not("empreinte", "is", null).is("corbeille_le", null));
  const groupes = new Map();
  for (const x of m) { if (x.empreinte === "absent") continue; const k = x.espace_id + "|" + x.empreinte; groupes.set(k, [...(groupes.get(k) ?? []), x]); }
  const d = [...groupes.values()].filter((g) => g.length > 1);
  console.log(`${d.length} fichiers présents en plusieurs exemplaires (${d.reduce((s, g) => s + g.length - 1, 0)} copies en trop). Identifiants seulement :`);
  for (const g of d) console.log("  " + g.map((x) => x.id).join(" = "));
  process.exit(0);
}

const manquants = await tous("id, chemin, taille", (q) => q.is("empreinte", null));
console.log(`${manquants.length} fichiers sans empreinte (${(manquants.reduce((s, x) => s + (x.taille ?? 0), 0) / 1048576).toFixed(0)} Mo).`);
if (!ECRIRE) { console.log("Rien n'est écrit. Pour calculer : --ecrire"); process.exit(0); }
let n = 0, absents = 0;
const lot = async (m) => {
  let emp;
  if ((m.taille ?? 0) > TROP_GROS) emp = "taille:" + m.taille;
  else {
    const { data, error } = await db.storage.from("medias").download(m.chemin);
    if (error || !data) { emp = "absent"; absents++; }
    else emp = createHash("sha256").update(Buffer.from(await data.arrayBuffer())).digest("hex");
  }
  const { error } = await db.from("medias").update({ empreinte: emp }).eq("id", m.id);
  if (error) throw error;
  if (++n % 50 === 0) console.log(`   ${n}/${manquants.length}`);
};
for (let i = 0; i < manquants.length; i += 6) await Promise.all(manquants.slice(i, i + 6).map(lot));
console.log(`Terminé : ${n} empreintes${absents ? `, ${absents} fichiers introuvables dans le stockage` : ""}.`);

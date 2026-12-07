// La corbeille : chaque nuit (pg_cron « corbeille »), efface pour de bon ce qui est à la corbeille depuis plus de 30 jours,
// comme le promet la page de confidentialité.
//  · publications : la ligne est effacée ; ses visuels liés, commentaires, versions et diffusions partent avec elle
//    (clés en cascade). Les fichiers de la médiathèque restent : ils ne sont effacés que s'ils sont eux-mêmes à la corbeille.
//  · médias : le fichier et sa vignette sont retirés du stockage, puis la ligne est effacée. Un média encore rattaché à une
//    publication qui n'est pas à la corbeille est gardé ; un fichier partagé par une autre ligne de média aussi.
//  POST (x-cle-synchro) -> passage complet ; POST { essai: true } (Lili, avec son code) -> compte sans rien effacer.
// deno-lint-ignore-file no-explicit-any
import { appelant, base, cors, estLili, json, noterPassage, parCron } from "../_partage/commun.ts";

const JOURS = 30, LOT = 300;

async function passage(db: any, essai: boolean) {
  const debut = new Date(), limite = new Date(Date.now() - JOURS * 86400000).toISOString();

  // 1. Publications
  const { data: pubs, error: e1 } = await db.from("publications").select("id").lt("corbeille_le", limite).limit(LOT);
  if (e1) throw new Error("publications : " + e1.message);
  const idsPubs = (pubs ?? []).map((p: any) => p.id);
  if (!essai && idsPubs.length) {
    const { error } = await db.from("publications").delete().in("id", idsPubs);
    if (error) throw new Error("effacement des publications : " + error.message);
  }

  // 2. Médias
  const { data: meds, error: e2 } = await db.from("medias").select("id, chemin, apercu_chemin").lt("corbeille_le", limite).limit(LOT);
  if (e2) throw new Error("médias : " + e2.message);
  const candidats = meds ?? [];
  let gardes = 0;
  const aEffacer: any[] = [];
  if (candidats.length) {
    const ids = candidats.map((m: any) => m.id);
    // Rattachés à une publication encore vivante : gardés
    const { data: liens } = await db.from("publication_medias").select("media_id, publications!inner(corbeille_le)").in("media_id", ids).is("publications.corbeille_le", null);
    const lies = new Set((liens ?? []).map((l: any) => l.media_id));
    for (const m of candidats) (lies.has(m.id) ? gardes++ : aEffacer.push(m));
  }
  // Un fichier encore utilisé par une autre ligne de média n'est pas retiré du stockage
  const chemins = [...new Set(aEffacer.flatMap((m: any) => [m.chemin, m.apercu_chemin]).filter(Boolean))] as string[];
  const partages = new Set<string>();
  const idsEff = new Set(aEffacer.map((m: any) => m.id));
  for (let i = 0; i < chemins.length; i += 100) {
    const tranche = chemins.slice(i, i + 100);
    const { data: a } = await db.from("medias").select("id, chemin").in("chemin", tranche);
    const { data: b } = await db.from("medias").select("id, apercu_chemin").in("apercu_chemin", tranche);
    for (const x of a ?? []) if (!idsEff.has(x.id)) partages.add(x.chemin);
    for (const x of b ?? []) if (!idsEff.has(x.id)) partages.add(x.apercu_chemin);
  }
  const fichiers = chemins.filter((c) => !partages.has(c));
  let fichiersEffaces = 0;
  if (!essai && aEffacer.length) {
    for (let i = 0; i < fichiers.length; i += 100) {
      const { data, error } = await db.storage.from("medias").remove(fichiers.slice(i, i + 100));
      if (error) throw new Error("stockage : " + error.message);
      fichiersEffaces += (data ?? []).length;
    }
    const { error } = await db.from("medias").delete().in("id", aEffacer.map((m: any) => m.id));
    if (error) throw new Error("effacement des médias : " + error.message);
  }

  const res = { essai, publications: idsPubs.length, medias: aEffacer.length, fichiers: essai ? fichiers.length : fichiersEffaces, medias_gardes: gardes };
  if (!essai && (idsPubs.length || aEffacer.length)) {
    await noterPassage(db, "corbeille", debut,
      `${idsPubs.length} publication${idsPubs.length > 1 ? "s" : ""} et ${aEffacer.length} fichier${aEffacer.length > 1 ? "s" : ""} effacés (corbeille de plus de ${JOURS} jours)`, res);
  }
  return res;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = base();
  const cron = parCron(req);
  if (!cron && !estLili(await appelant(db, req))) return json({ erreur: "non autorisé" }, 401);
  const corps = await req.json().catch(() => ({}));
  try { return json(await passage(db, !cron || corps?.essai === true)); }
  catch (e) {
    await noterPassage(db, "corbeille", new Date(), "Échec du vidage de la corbeille", {}, (e as Error).message);
    return json({ erreur: (e as Error).message }, 500);
  }
});
